import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { firebaseService } from '../services/firebase.js';

const router = express.Router();

// Get all post-mortems
router.get('/', async (req, res) => {
  try {
    const { status, limit = 50 } = req.query;
    
    const filters = [];
    if (status) filters.push({ field: 'status', operator: '==', value: status });
    
    const postMortems = await firebaseService.queryDocuments('post_mortems', filters);
    
    postMortems.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    
    res.json(postMortems.slice(0, parseInt(limit)));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single post-mortem
router.get('/:id', async (req, res) => {
  try {
    const postMortem = await firebaseService.getDocument('post_mortems', req.params.id);
    
    if (!postMortem) {
      return res.status(404).json({ error: 'Post-mortem not found' });
    }
    
    res.json(postMortem);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create post-mortem from incident
router.post('/', async (req, res) => {
  try {
    const { incidentId, title, summary, impact, rootCause, timeline, actionItems, contributors } = req.body;
    
    const postMortemId = await firebaseService.createDocument('post_mortems', {
      incidentId,
      title,
      summary: summary || '',
      impact: impact || {
        duration: '',
        affectedUsers: 0,
        revenue: 0,
        services: [],
      },
      rootCause: rootCause || '',
      contributingFactors: [],
      timeline: timeline || [],
      actionItems: actionItems || [],
      contributors: contributors || [],
      status: 'draft',
      version: 1,
    });
    
    res.status(201).json({ id: postMortemId });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update post-mortem
router.patch('/:id', async (req, res) => {
  try {
    const updates = req.body;
    
    // Increment version on each update
    const postMortem = await firebaseService.getDocument('post_mortems', req.params.id);
    updates.version = (postMortem.version || 1) + 1;
    
    await firebaseService.updateDocument('post_mortems', req.params.id, updates);
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Add action item
router.post('/:id/action-items', async (req, res) => {
  try {
    const { title, description, assignee, priority, dueDate } = req.body;
    
    const postMortem = await firebaseService.getDocument('post_mortems', req.params.id);
    
    if (!postMortem) {
      return res.status(404).json({ error: 'Post-mortem not found' });
    }
    
    const actionItems = postMortem.actionItems || [];
    const actionItem = {
      id: uuidv4(),
      title,
      description,
      assignee,
      priority: priority || 'medium',
      status: 'pending',
      dueDate,
      createdAt: new Date().toISOString(),
    };
    
    actionItems.push(actionItem);
    
    await firebaseService.updateDocument('post_mortems', req.params.id, { actionItems });
    
    res.json({ success: true, actionItem });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update action item status
router.patch('/:id/action-items/:itemId', async (req, res) => {
  try {
    const { status, completedBy } = req.body;
    
    const postMortem = await firebaseService.getDocument('post_mortems', req.params.id);
    
    if (!postMortem) {
      return res.status(404).json({ error: 'Post-mortem not found' });
    }
    
    const actionItems = postMortem.actionItems || [];
    const itemIndex = actionItems.findIndex(item => item.id === req.params.itemId);
    
    if (itemIndex === -1) {
      return res.status(404).json({ error: 'Action item not found' });
    }
    
    actionItems[itemIndex].status = status;
    if (status === 'completed') {
      actionItems[itemIndex].completedAt = new Date().toISOString();
      actionItems[itemIndex].completedBy = completedBy;
    }
    
    await firebaseService.updateDocument('post_mortems', req.params.id, { actionItems });
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Publish post-mortem
router.post('/:id/publish', async (req, res) => {
  try {
    await firebaseService.updateDocument('post_mortems', req.params.id, {
      status: 'published',
      publishedAt: new Date().toISOString(),
    });
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
