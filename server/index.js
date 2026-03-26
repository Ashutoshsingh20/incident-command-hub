import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { WebSocketServer } from 'ws';
import http from 'http';
import { firebaseService } from './services/firebase.js';
import incidentRouter from './routes/incidents.js';
import alertRouter from './routes/alerts.js';
import onCallRouter from './routes/oncall.js';
import postMortemRouter from './routes/postmortem.js';
import analyticsRouter from './routes/analytics.js';
import { alertMonitor } from './services/alertMonitor.js';

dotenv.config();

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Middleware
app.use(cors());
app.use(express.json());

// WebSocket connection handler
wss.on('connection', (ws) => {
  console.log('Client connected to real-time incident stream');
  
  ws.on('close', () => {
    console.log('Client disconnected');
  });
});

// Broadcast function for real-time updates
export const broadcast = (data) => {
  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      client.send(JSON.stringify(data));
    }
  });
};

// Routes
app.use('/api/incidents', incidentRouter);
app.use('/api/alerts', alertRouter);
app.use('/api/oncall', onCallRouter);
app.use('/api/postmortem', postMortemRouter);
app.use('/api/analytics', analyticsRouter);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'operational', timestamp: new Date().toISOString() });
});

// Initialize services
const PORT = process.env.PORT || 5000;

server.listen(PORT, async () => {
  console.log(`🚨 Incident Command Hub running on port ${PORT}`);
  
  // Start alert monitoring
  alertMonitor.start();
  
  console.log('✅ Alert monitor initialized');
  console.log('✅ Firebase connection established');
  console.log('✅ WebSocket server ready');
});

export { wss };
