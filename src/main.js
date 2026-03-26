const API_URL = 'http://localhost:5000/api';
let ws = null;
let currentFilter = 'all';

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
  initWebSocket();
  fetchDashboardData();
  setupEventListeners();
  updateClock();
  setInterval(updateClock, 1000);
  setInterval(fetchDashboardData, 30000); // Refresh every 30s
});

// WebSocket connection
function initWebSocket() {
  ws = new WebSocket('ws://localhost:5000');

  ws.onopen = () => {
    console.log('✅ Connected to real-time incident stream');
  };

  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    handleRealtimeUpdate(message);
  };

  ws.onclose = () => {
    console.log('❌ Disconnected from incident stream. Reconnecting...');
    setTimeout(initWebSocket, 3000);
  };

  ws.onerror = (error) => {
    console.error('WebSocket error:', error);
  };
}

// Handle real-time updates
function handleRealtimeUpdate(message) {
  console.log('Real-time update:', message);

  switch (message.type) {
    case 'incident_created':
    case 'incident_acknowledged':
    case 'incident_status_changed':
    case 'timeline_updated':
      fetchDashboardData();
      break;
    case 'metrics_update':
      updateStats(message.data);
      break;
  }
}

// Fetch dashboard data
async function fetchDashboardData() {
  try {
    const [incidents, analytics] = await Promise.all([
      fetch(`${API_URL}/incidents?limit=20`).then(r => r.json()),
      fetch(`${API_URL}/analytics/dashboard?timeRange=24h`).then(r => r.json())
    ]);

    updateStats(analytics);
    renderIncidents(incidents);
  } catch (error) {
    console.error('Failed to fetch dashboard data:', error);
    document.getElementById('incident-list').innerHTML = `
      <div class="loading">
        <span style="color: var(--accent-primary)">⚠️</span>
        Failed to connect to server. Make sure the backend is running on port 5000.
      </div>
    `;
  }
}

// Update stats
function updateStats(analytics) {
  document.getElementById('stat-active').textContent = analytics.activeIncidents || 0;
  document.getElementById('stat-critical').textContent = analytics.bySeverity?.critical || 0;
  document.getElementById('stat-mttr').textContent = `${analytics.mttr || 0}m`;
  document.getElementById('stat-resolved').textContent = analytics.resolvedIncidents || 0;
}

// Render incidents
function renderIncidents(incidents) {
  const container = document.getElementById('incident-list');

  // Filter incidents
  const filtered = currentFilter === 'all' 
    ? incidents 
    : incidents.filter(i => i.status === currentFilter);

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="loading">
        <span style="font-size: 32px">✅</span>
        <div style="margin-left: 16px">
          <div style="font-weight: 600; color: var(--text-primary)">All clear!</div>
          <div style="color: var(--text-muted); font-size: 13px">No ${currentFilter === 'all' ? '' : currentFilter} incidents found.</div>
        </div>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(incident => {
    const detectedTime = formatRelativeTime(incident.detectedAt);
    const isPulse = incident.status === 'triggered' || incident.status === 'acknowledged';

    return `
      <div class="incident-card">
        <div class="severity-badge severity-${incident.severity} ${isPulse ? 'pulse' : ''}"></div>
        <div class="incident-info">
          <div class="incident-title">${escapeHtml(incident.title)}</div>
          <div class="incident-meta">
            ${incident.source || 'Unknown source'} • Detected ${detectedTime}
            ${incident.assignedTo ? `• Assigned to ${incident.assignedTo}` : ''}
          </div>
        </div>
        <div class="status-badge status-${incident.status}">
          ${incident.status}
        </div>
      </div>
    `;
  }).join('');
}

// Event listeners
function setupEventListeners() {
  // Filter buttons
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.dataset.status;
      fetchDashboardData();
    });
  });

  // Navigation
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => {
      document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
      item.classList.add('active');
      // In a real app, this would change views
      console.log('Navigate to:', item.dataset.view);
    });
  });
}

// Utility: Format relative time
function formatRelativeTime(timestamp) {
  const seconds = Math.floor((Date.now() - new Date(timestamp)) / 1000);

  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

// Utility: Escape HTML
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Update clock
function updateClock() {
  const now = new Date();
  const options = { 
    weekday: 'long', 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  };
  document.getElementById('current-time').textContent = now.toLocaleDateString('en-US', options);
}

// Export for testing
window.app = {
  fetchDashboardData,
  updateStats,
  renderIncidents,
};
