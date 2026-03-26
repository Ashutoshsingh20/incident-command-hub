import express from 'express';
import { firebaseService } from '../services/firebase.js';

const router = express.Router();

// Get current on-call schedules
router.get('/current', async (req, res) => {
  try {
    const schedules = await firebaseService.queryDocuments('oncall_schedules', [
      { field: 'isActive', operator: '==', value: true },
    ]);
    
    // Populate user details
    const populatedSchedules = await Promise.all(
      schedules.map(async (schedule) => {
        const user = await firebaseService.getDocument('users', schedule.userId);
        return {
          ...schedule,
          user,
        };
      })
    );
    
    res.json(populatedSchedules);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get all schedules
router.get('/', async (req, res) => {
  try {
    const schedules = await firebaseService.queryDocuments('oncall_schedules', []);
    
    schedules.sort((a, b) => new Date(b.startDate) - new Date(a.startDate));
    
    res.json(schedules);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create on-call schedule
router.post('/', async (req, res) => {
  try {
    const { userId, level, startDate, endDate } = req.body;
    
    const scheduleId = await firebaseService.createDocument('oncall_schedules', {
      userId,
      level,
      startDate,
      endDate,
      isActive: new Date(startDate) <= new Date() && new Date() <= new Date(endDate),
    });
    
    res.status(201).json({ id: scheduleId });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update on-call schedule
router.patch('/:id', async (req, res) => {
  try {
    const updates = req.body;
    
    if (updates.startDate && updates.endDate) {
      updates.isActive = new Date(updates.startDate) <= new Date() && new Date() <= new Date(updates.endDate);
    }
    
    await firebaseService.updateDocument('oncall_schedules', req.params.id, updates);
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete on-call schedule
router.delete('/:id', async (req, res) => {
  try {
    await firebaseService.deleteDocument('oncall_schedules', req.params.id);
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
