import cron from 'node-cron';
import axios from 'axios';
import { firebaseService } from './firebase.js';
import { escalationEngine } from './escalation.js';
import { broadcast } from '../index.js';

class AlertMonitor {
  constructor() {
    this.activeAlerts = new Map();
    this.thresholds = {
      errorRate: 5, // errors per minute
      latency: 2000, // milliseconds
      downtime: 60, // seconds
    };
  }

  start() {
    // Monitor for new alerts every 30 seconds
    cron.schedule('*/30 * * * * *', async () => {
      await this.checkAlerts();
    });

    // Aggregate metrics every 5 minutes
    cron.schedule('*/5 * * * *', async () => {
      await this.aggregateMetrics();
    });
  }

  async checkAlerts() {
    try {
      // Fetch pending alerts from Firebase
      const alerts = await firebaseService.queryDocuments('alerts', [
        { field: 'status', operator: '==', value: 'active' },
      ]);

      for (const alert of alerts) {
        await this.processAlert(alert);
      }
    } catch (error) {
      console.error('Alert monitoring error:', error);
    }
  }

  async processAlert(alert) {
    const { id, severity, type, metadata, source } = alert;

    // Check if this alert should trigger an incident
    const shouldEscalate = this.evaluateEscalation(alert);

    if (shouldEscalate && !this.activeAlerts.has(id)) {
      this.activeAlerts.set(id, true);

      // Create incident
      const incidentId = await firebaseService.createDocument('incidents', {
        title: `${type.toUpperCase()}: ${metadata.message || 'Automated detection'}`,
        severity,
        status: 'triggered',
        source,
        alertId: id,
        detectedAt: new Date().toISOString(),
        metrics: {
          errorCount: metadata.errorCount || 0,
          affectedUsers: metadata.affectedUsers || 0,
          latency: metadata.latency || 0,
        },
      });

      // Trigger escalation
      await escalationEngine.escalate(incidentId, severity);

      // Broadcast real-time update
      broadcast({
        type: 'incident_created',
        data: { incidentId, alertId: id, severity },
      });

      console.log(`🚨 Incident ${incidentId} created from alert ${id}`);
    }
  }

  evaluateEscalation(alert) {
    const { severity, metadata, triggeredCount } = alert;

    // Critical alerts always escalate
    if (severity === 'critical') return true;

    // High severity escalates after 2 occurrences
    if (severity === 'high' && triggeredCount >= 2) return true;

    // Check threshold breaches
    if (metadata.errorRate > this.thresholds.errorRate) return true;
    if (metadata.latency > this.thresholds.latency) return true;
    if (metadata.downtime > this.thresholds.downtime) return true;

    return false;
  }

  async aggregateMetrics() {
    try {
      const incidents = await firebaseService.queryDocuments('incidents', [
        { field: 'status', operator: '!=', value: 'resolved' },
      ]);

      const metrics = {
        totalActiveIncidents: incidents.length,
        criticalCount: incidents.filter(i => i.severity === 'critical').length,
        highCount: incidents.filter(i => i.severity === 'high').length,
        mediumCount: incidents.filter(i => i.severity === 'medium').length,
        lowCount: incidents.filter(i => i.severity === 'low').length,
        timestamp: new Date().toISOString(),
      };

      await firebaseService.createDocument('metrics', metrics);

      broadcast({
        type: 'metrics_update',
        data: metrics,
      });
    } catch (error) {
      console.error('Metrics aggregation error:', error);
    }
  }
}

export const alertMonitor = new AlertMonitor();
