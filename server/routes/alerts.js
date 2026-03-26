import express from 'express';
import { firebaseService } from '../services/firebase.js';

const router = express.Router();

// Get all alerts
router.get('/', async (req, res) => {
  try {
    const { status, severity, limit = 100 } = req.query;
    
    const filters = [];
    if (status) filters.push({ field: 'status', operator: '==', value: status });
    if (severity) filters.push({ field: 'severity', operator: '==', value: severity });
    
    const alerts = await firebaseService.queryDocuments('alerts', filters);
    
    alerts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    
    res.json(alerts.slice(0, parseInt(limit)));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create alert (webhook endpoint for external monitoring tools)
router.post('/', async (req, res) => {
  try {
    const { type, severity, source, message, metadata } = req.body;
    
    const alertId = await firebaseService.createDocument('alerts', {
      type,
      severity: severity || 'medium',
      source: source || 'external',
      status: 'active',
      metadata: {
        message: message || 'No message provided',
        ...metadata,
      },
      triggeredCount: 1,
      triggeredAt: new Date().toISOString(),
    });
    
    res.status(201).json({ id: alertId });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Acknowledge alert
router.post('/:id/acknowledge', async (req, res) => {
  try {
    await firebaseService.updateDocument('alerts', req.params.id, {
      status: 'acknowledged',
      acknowledgedAt: new Date().toISOString(),
    });
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Resolve alert
router.post('/:id/resolve', async (req, res) => {
  try {
    await firebaseService.updateDocument('alerts', req.params.id, {
      status: 'resolved',
      resolvedAt: new Date().toISOString(),
    });
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
