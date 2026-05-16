const api = window.electronAPI;

/* ==============================
   SIDEBAR NAVIGATION
   ============================== */

const pageTitles = {
  dashboard: 'Dashboard',
  configuration: 'Configuration',
  logs: 'Live Logs',
  maintenance: 'Maintenance',
};

document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', e => {
    e.preventDefault();
    const page = item.getAttribute('data-page');
    if (!page) return;
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    item.classList.add('active');
    const target = document.getElementById(`page-${page}`);
    if (target) target.classList.add('active');
    const titleEl = document.getElementById('pageTitle');
    if (titleEl) titleEl.textContent = pageTitles[page] || page;
  });
});

/* ==============================
   CLOCK
   ============================== */

function updateClock() {
  const el = document.getElementById('topbarTime');
  if (el) el.textContent = new Date().toLocaleString('en-GB', { hour12: false });
}
setInterval(updateClock, 1000);
updateClock();

/* ==============================
   CONFIG LOAD / SAVE
   ============================== */

async function loadConfig() {
  const config = await api.getConfig();
  document.getElementById('sqlConnectionString').value = config.sqlConnectionString || '';
  document.getElementById('databaseName').value = config.databaseName || '';
  document.getElementById('r2AccessKey').value = config.r2AccessKey || '';
  document.getElementById('r2SecretKey').value = config.r2SecretKey || '';
  document.getElementById('r2Bucket').value = config.r2Bucket || '';
  document.getElementById('r2Endpoint').value = config.r2Endpoint || '';
  document.getElementById('backupRoot').value = config.backupRoot || '';
  document.getElementById('retentionDays').value = String(config.retentionDays || 2);
  document.getElementById('fullBackupIntervalHours').value = String(config.fullBackupIntervalHours || 24);
  document.getElementById('diffBackupIntervalHours').value = String(config.diffBackupIntervalHours || 1);
  document.getElementById('logBackupIntervalMinutes').value = String(config.logBackupIntervalMinutes || 5);
  document.getElementById('dashSql').textContent = config.sqlConnectionString ? 'Connected' : 'Not configured';
  document.getElementById('dashDb').textContent = config.databaseName || '--';
  document.getElementById('dashR2').textContent = config.r2Bucket ? 'Configured' : 'Not configured';
  document.getElementById('dashRetention').textContent = `${config.retentionDays || 2} days`;
  document.getElementById('dashRoot').textContent = config.backupRoot || '--';
  document.getElementById('dashFullInterval').textContent = `Every ${config.fullBackupIntervalHours || 24}h`;
  document.getElementById('dashDiffInterval').textContent = `Every ${config.diffBackupIntervalHours || 1}h`;
  document.getElementById('dashLogInterval').textContent = `Every ${config.logBackupIntervalMinutes || 5}min`;
  return config;
}

document.getElementById('saveConfig').addEventListener('click', async () => {
  const config = {
    sqlConnectionString: document.getElementById('sqlConnectionString').value,
    databaseName: document.getElementById('databaseName').value,
    r2AccessKey: document.getElementById('r2AccessKey').value,
    r2SecretKey: document.getElementById('r2SecretKey').value,
    r2Bucket: document.getElementById('r2Bucket').value,
    r2Endpoint: document.getElementById('r2Endpoint').value,
    backupRoot: document.getElementById('backupRoot').value,
    retentionDays: parseInt(document.getElementById('retentionDays').value) || 2,
    fullBackupIntervalHours: parseInt(document.getElementById('fullBackupIntervalHours').value) || 24,
    diffBackupIntervalHours: parseInt(document.getElementById('diffBackupIntervalHours').value) || 1,
    logBackupIntervalMinutes: parseInt(document.getElementById('logBackupIntervalMinutes').value) || 5,
  };
  await api.setConfig(config);
  updateStatus(true);
  appendLog('Configuration saved. Services restarted.');
  await loadConfig();
});

document.getElementById('testConnection').addEventListener('click', () => {
  appendLog('SQL Server connection test requested (check logs)');
});

document.getElementById('runFull').addEventListener('click', () => {
  appendLog('Manual full backup triggered...');
  api.runBackup('full');
});
document.getElementById('runDiff').addEventListener('click', () => {
  appendLog('Manual diff backup triggered...');
  api.runBackup('diff');
});
document.getElementById('runLog').addEventListener('click', () => {
  appendLog('Manual log backup triggered...');
  api.runBackup('log');
});

document.getElementById('registerStartup').addEventListener('click', async () => {
  const result = await api.registerStartup();
  appendLog(result.success ? 'Auto-start registered.' : `Failed: ${result.error}`);
});
document.getElementById('unregisterStartup').addEventListener('click', async () => {
  const result = await api.unregisterStartup();
  appendLog(result.success ? 'Auto-start removed.' : `Failed: ${result.error}`);
});

document.getElementById('clearLogs').addEventListener('click', () => {
  document.getElementById('logOutput').textContent = '';
});

document.getElementById('dismissErrors').addEventListener('click', () => {
  document.getElementById('dashErrors').style.display = 'none';
});

/* ==============================
   STATUS
   ============================== */

let lastActivityMsg = '';

function updateStatus(running) {
  const dot = document.getElementById('sidebarDot');
  const label = document.getElementById('sidebarStatusLabel');
  const badge = document.getElementById('dashServiceStatus');
  if (dot) dot.className = 'status-dot ' + (running ? 'running' : 'stopped');
  if (label) label.textContent = running ? 'Running' : 'Stopped';
  if (badge) {
    badge.textContent = running ? 'Active' : 'Inactive';
    badge.className = 'dash-badge' + (running ? ' active' : '');
  }
}

function formatTime(iso) {
  if (!iso) return '--';
  return new Date(iso).toLocaleTimeString();
}

function formatUptime(ms) {
  if (!ms) return '--';
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${m}m ${sec}s`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

function pushActivity(msg, type) {
  if (msg === lastActivityMsg && type !== 'fail' && type !== 'success') return;
  lastActivityMsg = msg;

  const body = document.getElementById('dashActivityBody');
  if (!body) return;

  // Remove idle placeholder
  const idle = body.querySelector('.activity-idle');
  if (idle) idle.remove();

  const item = document.createElement('div');
  item.className = 'activity-item';

  const iconMap = {
    backup: '<svg class="activity-icon activity-spin" viewBox="0 0 24 24" fill="none" stroke="#0078d7" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
    upload: '<svg class="activity-icon activity-spin" viewBox="0 0 24 24" fill="none" stroke="#107c10" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    success: '<svg class="activity-icon" viewBox="0 0 24 24" fill="none" stroke="#107c10" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>',
    fail: '<svg class="activity-icon" viewBox="0 0 24 24" fill="none" stroke="#d32f2f" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
  };
  item.innerHTML = (iconMap[type] || '') + `<span class="activity-msg">${msg}</span><span class="activity-time">${new Date().toLocaleTimeString()}</span>`;
  body.appendChild(item);

  while (body.children.length > 5) body.removeChild(body.firstChild);
  body.scrollTop = body.scrollHeight;
}

let seenErrors = new Set();

function showErrors(errors) {
  const container = document.getElementById('dashErrors');
  const list = document.getElementById('errorsList');
  if (!container || !list) return;

  if (!errors || errors.length === 0) {
    container.style.display = 'none';
    return;
  }

  const newErrors = errors.filter(e => !seenErrors.has(e.time + e.message));
  if (newErrors.length === 0) return;

  for (const err of newErrors) {
    seenErrors.add(err.time + err.message);
    const row = document.createElement('div');
    row.className = 'activity-item';
    row.innerHTML = `<svg class="activity-icon" viewBox="0 0 24 24" fill="none" stroke="#d32f2f" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg><span class="activity-msg">${err.message}</span><span class="activity-time">${formatTime(err.time)}</span>`;
    list.appendChild(row);
  }

  container.style.display = 'block';
}

function handleStatusPush(status) {
  if (!status) return;
  const b = status.backup;
  const u = status.upload;

  if (b) {
    document.getElementById('kpiFull').textContent = formatTime(b.lastBackups?.full?.time);
    document.getElementById('kpiDiff').textContent = formatTime(b.lastBackups?.diff?.time);
    document.getElementById('kpiLog').textContent = formatTime(b.lastBackups?.log?.time);
    document.getElementById('todayFull').textContent = String(b.todayCount?.full ?? 0);
    document.getElementById('todayDiff').textContent = String(b.todayCount?.diff ?? 0);
    document.getElementById('todayLog').textContent = String(b.todayCount?.log ?? 0);
    document.getElementById('todayTotal').textContent = String(
      (b.todayCount?.full ?? 0) + (b.todayCount?.diff ?? 0) + (b.todayCount?.log ?? 0)
    );
  }

  if (u) {
    document.getElementById('kpiQueue').textContent = String(u.queueLength || 0);
    document.getElementById('uploadQueueBadge').textContent = String(u.queueLength || 0);
    document.getElementById('uploadCurrent').textContent = u.currentUpload || '--';
    document.getElementById('uploadDone').textContent = String(u.totalUploaded || 0);
    document.getElementById('uploadFailed').textContent = String(u.totalFailed || 0);
  }

  document.getElementById('dashUptime').textContent = formatUptime(status.uptime);
  updateStatus(status.running);

  // Activity feed (only new state changes)
  if (b && b.currentBackup) {
    pushActivity(`Running ${b.currentBackup.toUpperCase()} backup...`, 'backup');
  } else {
    lastActivityMsg = '';
  }
  if (u && u.currentUpload) {
    pushActivity(`Uploading ${u.currentUpload}`, 'upload');
  }

  // Errors
  showErrors(status.errors || []);
}

/* ==============================
   IPC EVENTS
   ============================== */

api.onLog(msg => appendLog(msg));

api.onBackupResult(result => {
  appendLog(`Backup ${result.type}: ${result.success ? 'SUCCEEDED' : 'FAILED'}`);
  if (result.success) {
    pushActivity(`${result.type.toUpperCase()} backup completed`, 'success');
  } else {
    pushActivity(`${result.type.toUpperCase()} backup FAILED`, 'fail');
  }
});

api.onStatusPush(status => handleStatusPush(status));

/* ==============================
   APPEND LOG
   ============================== */

function appendLog(msg) {
  const el = document.getElementById('logOutput');
  if (!el) return;
  const ts = new Date().toLocaleTimeString();
  el.textContent += `[${ts}] ${msg}\n`;
  el.scrollTop = el.scrollHeight;
}

/* ==============================
   INIT
   ============================== */

(async () => {
  const config = await loadConfig();
  const configured = await api.isConfigured();
  updateStatus(configured);
  if (configured) {
    appendLog('Agent configured and running.');
  } else {
    appendLog('Not configured. Open Configuration tab to set up.');
  }
  try {
    const status = await api.getStatus();
    handleStatusPush(status);
  } catch {}
})();
