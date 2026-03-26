import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { firebaseService } from '../services/firebase.js';
import { broadcast } from '../index.js';

const router = express.Router();

// Get all incidents with filters
router.get('/', async (req, res) => {
  try {
    const { status, severity, limit = 50 } = req.query;
    
    const filters = [];
    if (status) filters.push({ field: 'status', operator: '==', value: status });
    if (severity) filters.push({ field: 'severity', operator: '==', value: severity });
    
    const incidents = await firebaseService.queryDocuments('incidents', filters);
    
    // Sort by created date descending
    incidents.sort((a, b) => new Date(b.detectedAt) - new Date(a.detectedAt));
    
    res.json(incidents.slice(0, parseInt(limit)));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single incident
router.get('/:id', async (req, res) => {
  try {
    const incident = await firebaseService.getDocument('incidents', req.params.id);
    
    if (!incident) {
      return res.status(404).json({ error: 'Incident not found' });
    }
    
    res.json(incident);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create incident manually
router.post('/', async (req, res) => {
  try {
    const { title, description, severity, source, metadata } = req.body;
    
    const incidentId = await firebaseService.createDocument('incidents', {
      title,
      description,
      severity: severity || 'medium',
      status: 'triggered',
      source: source || 'manual',
      metadata: metadata || {},
      detectedAt: new Date().toISOString(),
      escalationHistory: [],
      timeline: [
        {
          id: uuidv4(),
          timestamp: new Date().toISOString(),
          event: 'incident_created',
          user: 'System',
          message: 'Incident manually created',
        },
      ],
    });
    
    broadcast({
      type: 'incident_created',
      data: { incidentId, severity },
    });
    
    res.status(201).json({ id: incidentId });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Acknowledge incident
router.post('/:id/acknowledge', async (req, res) => {
  try {
    const { userId, userName } = req.body;
    
    const incident = await firebaseService.getDocument('incidents', req.params.id);
    
    if (!incident) {
      return res.status(404).json({ error: 'Incident not found' });
    }
    
    const timeline = incident.timeline || [];
    timeline.push({
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      event: 'acknowledged',
      user: userName,
      userId,
      message: `Incident acknowledged by ${userName}`,
    });
    
    await firebaseService.updateDocument('incidents', req.params.id, {
      status: 'acknowledged',
      acknowledgedBy: userName,
      acknowledgedAt: new Date().toISOString(),
      timeline,
    });
    
    broadcast({
      type: 'incident_acknowledged',
      data: { incidentId: req.params.id, acknowledgedBy: userName },
    });
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update incident status
router.patch('/:id/status', async (req, res) => {
  try {
    const { status, userId, userName, message } = req.body;
    
    const incident = await firebaseService.getDocument('incidents', req.params.id);
    
    if (!incident) {
      return res.status(404).json({ error: 'Incident not found' });
    }
    
    const timeline = incident.timeline || [];
    timeline.push({
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      event: 'status_changed',
      user: userName,
      userId,
      message: message || `Status changed to ${status}`,
    });
    
    const updates = { status, timeline };
    
    if (status === 'resolved') {
      updates.resolvedAt = new Date().toISOString();
      updates.resolvedBy = userName;
    }
    
    await firebaseService.updateDocument('incidents', req.params.id, updates);
    
    broadcast({
      type: 'incident_status_changed',
      data: { incidentId: req.params.id, status, userName },
    });
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Add timeline event
router.post('/:id/timeline', async (req, res) => {
  try {
    const { userId, userName, message, event } = req.body;
    
    const incident = await firebaseService.getDocument('incidents', req.params.id);
    
    if (!incident) {
      return res.status(404).json({ error: 'Incident not found' });
    }
    
    const timeline = incident.timeline || [];
    const timelineEntry = {
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      event: event || 'comment',
      user: userName,
      userId,
      message,
    };
    
    timeline.push(timelineEntry);
    
    await firebaseService.updateDocument('incidents', req.params.id, { timeline });
    
    broadcast({
      type: 'timeline_updated',
      data: { incidentId: req.params.id, entry: timelineEntry },
    });
    
    res.json({ success: true, entry: timelineEntry });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Assign incident
router.post('/:id/assign', async (req, res) => {
  try {
    const { userId, userName, assignedBy } = req.body;
    
    const incident = await firebaseService.getDocument('incidents', req.params.id);
    
    if (!incident) {
      return res.status(404).json({ error: 'Incident not found' });
    }
    
    const timeline = incident.timeline || [];
    timeline.push({
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      event: 'assigned',
      user: assignedBy,
      message: `Incident assigned to ${userName}`,
    });
    
    await firebaseService.updateDocument('incidents', req.params.id, {
      assignedTo: userName,
      assignedToId: userId,
      assignedAt: new Date().toISOString(),
      timeline,
    });
    
    broadcast({
      type: 'incident_assigned',
      data: { incidentId: req.params.id, assignedTo: userName },
    });
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
