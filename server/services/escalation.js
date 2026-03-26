import { firebaseService } from './firebase.js';
import { broadcast } from '../index.js';

class EscalationEngine {
  constructor() {
    this.escalationPolicies = {
      critical: {
        delay: 0, // immediate
        levels: ['oncall-primary', 'oncall-secondary', 'engineering-lead', 'director'],
      },
      high: {
        delay: 300000, // 5 minutes
        levels: ['oncall-primary', 'oncall-secondary', 'engineering-lead'],
      },
      medium: {
        delay: 900000, // 15 minutes
        levels: ['oncall-primary', 'oncall-secondary'],
      },
      low: {
        delay: 1800000, // 30 minutes
        levels: ['oncall-primary'],
      },
    };
  }

  async escalate(incidentId, severity) {
    const policy = this.escalationPolicies[severity];
    
    if (!policy) {
      console.error(`Unknown severity level: ${severity}`);
      return;
    }

    // Get incident details
    const incident = await firebaseService.getDocument('incidents', incidentId);
    
    if (!incident) {
      console.error(`Incident ${incidentId} not found`);
      return;
    }

    // Start escalation chain
    await this.notifyLevel(incidentId, policy.levels[0], 0);

    // Schedule subsequent escalations if incident remains unacknowledged
    this.scheduleEscalationChain(incidentId, policy, 1);
  }

  async notifyLevel(incidentId, level, levelIndex) {
    try {
      // Get on-call person for this level
      const oncallPerson = await this.getOncallPerson(level);

      if (!oncallPerson) {
        console.warn(`No on-call person found for level: ${level}`);
        return;
      }

      // Create notification record
      await firebaseService.createDocument('notifications', {
        incidentId,
        recipientId: oncallPerson.id,
        recipientName: oncallPerson.name,
        recipientEmail: oncallPerson.email,
        recipientPhone: oncallPerson.phone,
        level,
        levelIndex,
        status: 'sent',
        channels: ['email', 'sms', 'push'],
        sentAt: new Date().toISOString(),
      });

      // Simulate notification sending (integrate with real services: Twilio, SendGrid, PagerDuty)
      console.log(`📢 Notified ${oncallPerson.name} (${level}) for incident ${incidentId}`);

      // Broadcast notification event
      broadcast({
        type: 'escalation_notification',
        data: {
          incidentId,
          level,
          recipient: oncallPerson.name,
        },
      });

      // Update incident with escalation record
      const incident = await firebaseService.getDocument('incidents', incidentId);
      const escalationHistory = incident.escalationHistory || [];
      
      escalationHistory.push({
        level,
        levelIndex,
        notifiedAt: new Date().toISOString(),
        recipient: oncallPerson.name,
      });

      await firebaseService.updateDocument('incidents', incidentId, {
        escalationHistory,
        currentEscalationLevel: level,
      });

    } catch (error) {
      console.error('Notification error:', error);
    }
  }

  scheduleEscalationChain(incidentId, policy, nextLevelIndex) {
    if (nextLevelIndex >= policy.levels.length) {
      // All levels exhausted
      console.warn(`Incident ${incidentId} escalated through all levels`);
      return;
    }

    setTimeout(async () => {
      // Check if incident is still unacknowledged
      const incident = await firebaseService.getDocument('incidents', incidentId);
      
      if (incident && incident.status === 'triggered') {
        // Escalate to next level
        await this.notifyLevel(incidentId, policy.levels[nextLevelIndex], nextLevelIndex);
        
        // Schedule next level
        this.scheduleEscalationChain(incidentId, policy, nextLevelIndex + 1);
      }
    }, policy.delay);
  }

  async getOncallPerson(level) {
    // Fetch current on-call schedule
    const schedules = await firebaseService.queryDocuments('oncall_schedules', [
      { field: 'level', operator: '==', value: level },
      { field: 'isActive', operator: '==', value: true },
    ]);

    if (schedules.length === 0) {
      // Fallback: return first user with this role
      const users = await firebaseService.queryDocuments('users', [
        { field: 'role', operator: '==', value: level },
      ]);
      
      return users.length > 0 ? users[0] : null;
    }

    // Get current on-call user
    const schedule = schedules[0];
    const user = await firebaseService.getDocument('users', schedule.userId);
    
    return user;
  }
}

export const escalationEngine = new EscalationEngine();
