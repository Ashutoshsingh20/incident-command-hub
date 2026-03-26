import express from 'express';
import { firebaseService } from '../services/firebase.js';

const router = express.Router();

// Get dashboard metrics
router.get('/dashboard', async (req, res) => {
  try {
    const { timeRange = '24h' } = req.query;
    
    // Calculate time filter
    const now = new Date();
    const timeRangeMs = {
      '1h': 3600000,
      '24h': 86400000,
      '7d': 604800000,
      '30d': 2592000000,
    };
    
    const startTime = new Date(now - (timeRangeMs[timeRange] || timeRangeMs['24h']));
    
    // Fetch incidents within time range
    const incidents = await firebaseService.queryDocuments('incidents', []);
    const filteredIncidents = incidents.filter(inc => 
      new Date(inc.detectedAt) >= startTime
    );
    
    // Calculate metrics
    const metrics = {
      totalIncidents: filteredIncidents.length,
      activeIncidents: filteredIncidents.filter(i => i.status !== 'resolved').length,
      resolvedIncidents: filteredIncidents.filter(i => i.status === 'resolved').length,
      bySeverity: {
        critical: filteredIncidents.filter(i => i.severity === 'critical').length,
        high: filteredIncidents.filter(i => i.severity === 'high').length,
        medium: filteredIncidents.filter(i => i.severity === 'medium').length,
        low: filteredIncidents.filter(i => i.severity === 'low').length,
      },
      byStatus: {
        triggered: filteredIncidents.filter(i => i.status === 'triggered').length,
        acknowledged: filteredIncidents.filter(i => i.status === 'acknowledged').length,
        investigating: filteredIncidents.filter(i => i.status === 'investigating').length,
        resolved: filteredIncidents.filter(i => i.status === 'resolved').length,
      },
      mttr: calculateMTTR(filteredIncidents.filter(i => i.status === 'resolved')),
      mtta: calculateMTTA(filteredIncidents),
    };
    
    res.json(metrics);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get incident trends over time
router.get('/trends', async (req, res) => {
  try {
    const { interval = 'hour', range = '24h' } = req.query;
    
    const now = new Date();
    const timeRangeMs = {
      '24h': 86400000,
      '7d': 604800000,
      '30d': 2592000000,
    };
    
    const startTime = new Date(now - (timeRangeMs[range] || timeRangeMs['24h']));
    
    const incidents = await firebaseService.queryDocuments('incidents', []);
    const filteredIncidents = incidents.filter(inc => 
      new Date(inc.detectedAt) >= startTime
    );
    
    // Group by time interval
    const intervalMs = interval === 'hour' ? 3600000 : 86400000;
    const buckets = {};
    
    filteredIncidents.forEach(incident => {
      const timestamp = new Date(incident.detectedAt).getTime();
      const bucketKey = Math.floor(timestamp / intervalMs) * intervalMs;
      
      if (!buckets[bucketKey]) {
        buckets[bucketKey] = {
          timestamp: new Date(bucketKey).toISOString(),
          count: 0,
          critical: 0,
          high: 0,
          medium: 0,
          low: 0,
        };
      }
      
      buckets[bucketKey].count++;
      buckets[bucketKey][incident.severity]++;
    });
    
    const trends = Object.values(buckets).sort((a, b) => 
      new Date(a.timestamp) - new Date(b.timestamp)
    );
    
    res.json(trends);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get top incident sources
router.get('/sources', async (req, res) => {
  try {
    const incidents = await firebaseService.queryDocuments('incidents', []);
    
    const sources = {};
    
    incidents.forEach(incident => {
      const source = incident.source || 'unknown';
      if (!sources[source]) {
        sources[source] = { name: source, count: 0 };
      }
      sources[source].count++;
    });
    
    const sortedSources = Object.values(sources).sort((a, b) => b.count - a.count);
    
    res.json(sortedSources);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Helper: Calculate Mean Time To Resolution
function calculateMTTR(resolvedIncidents) {
  if (resolvedIncidents.length === 0) return 0;
  
  const totalResolutionTime = resolvedIncidents.reduce((sum, incident) => {
    const detected = new Date(incident.detectedAt);
    const resolved = new Date(incident.resolvedAt);
    return sum + (resolved - detected);
  }, 0);
  
  return Math.round(totalResolutionTime / resolvedIncidents.length / 60000); // minutes
}

// Helper: Calculate Mean Time To Acknowledgement
function calculateMTTA(incidents) {
  const acknowledgedIncidents = incidents.filter(i => i.acknowledgedAt);
  
  if (acknowledgedIncidents.length === 0) return 0;
  
  const totalAckTime = acknowledgedIncidents.reduce((sum, incident) => {
    const detected = new Date(incident.detectedAt);
    const acknowledged = new Date(incident.acknowledgedAt);
    return sum + (acknowledged - detected);
  }, 0);
  
  return Math.round(totalAckTime / acknowledgedIncidents.length / 60000); // minutes
}

export default router;
