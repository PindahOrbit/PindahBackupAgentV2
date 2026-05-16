import { app, BrowserWindow, ipcMain } from 'electron';
import * as path from 'path';
import { getConfig, setConfig, isConfigured, AppConfig } from './config';
import { LoggingService } from './services/loggingService';
import { SqlService } from './services/sqlService';
import { R2Service, R2Config } from './services/r2Service';
import { UploadService } from './services/uploadService';
import { BackupService, BackupSnapshot } from './services/backupService';
import { CleanupService } from './services/cleanupService';
import { SchedulerService } from './services/schedulerService';
import { createTray } from './tray';

let isQuitting = false;
let mainWindow: BrowserWindow | null = null;
let logger: LoggingService | null = null;
let sqlService: SqlService | null = null;
let r2Service: R2Service | null = null;
let uploadService: UploadService | null = null;
let backupService: BackupService | null = null;
let cleanupService: CleanupService | null = null;
let schedulerService: SchedulerService | null = null;
const startTime = Date.now();
let statusInterval: NodeJS.Timeout | null = null;

function pushStatus(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const backupSnap = backupService?.snapshot() ?? null;
  const uploadSnap = uploadService?.snapshot() ?? null;
  const errors: { time: string; message: string }[] = [];
  if (backupSnap?.lastError) errors.push(backupSnap.lastError);
  if (uploadSnap?.lastError) errors.push(uploadSnap.lastError);
  mainWindow.webContents.send('status-push', {
    running: isConfigured(),
    uptime: Date.now() - startTime,
    backup: backupSnap,
    upload: uploadSnap,
    errors,
  });
}

function createWindow(): void {
  const appIconPath = app.isPackaged
    ? path.join(process.resourcesPath, 'icon.ico')
    : path.join(app.getAppPath(), 'build', 'icon.ico');

  mainWindow = new BrowserWindow({
    width: 960,
    height: 720,
    title: 'Pindah Backup Agent',
    icon: appIconPath,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
    show: false,
  });

  mainWindow.loadFile(path.join(__dirname, '..', '..', 'renderer', 'index.html'));

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function initializeServices(config: AppConfig): void {
  if (logger) logger.dispose();

  const logDir = config.backupRoot
    ? path.join(config.backupRoot, 'logs_app')
    : path.join(app.getPath('userData'), 'logs');
  logger = new LoggingService(logDir);

  sqlService = new SqlService(config.sqlConnectionString);

  if (config.r2AccessKey && config.r2SecretKey && config.r2Endpoint) {
    const r2Config: R2Config = {
      accessKey: config.r2AccessKey,
      secretKey: config.r2SecretKey,
      bucket: config.r2Bucket,
      endpoint: config.r2Endpoint,
    };
    r2Service = new R2Service(r2Config);
  } else {
    r2Service = null;
  }

  uploadService = new UploadService(r2Service, logger);
  backupService = new BackupService(sqlService, uploadService, logger, config.backupRoot, config.databaseName);
  cleanupService = new CleanupService(r2Service, logger, config.backupRoot, config.databaseName, config.retentionDays);
  schedulerService = new SchedulerService(backupService, logger);

  // Wire up live status callbacks
  backupService.onStatusChange = () => pushStatus();
  uploadService.onStatusChange = () => pushStatus();
}

function startScheduling(runInitial: boolean): void {
  if (!schedulerService || !cleanupService) return;
  schedulerService.start(runInitial);
  schedulerService.startCleanup(async () => {
    cleanupService!.cleanupLocal();
    await cleanupService!.cleanupRemote();
  }, 6 * 60 * 60 * 1000);
}

function registerIpcHandlers(): void {
  ipcMain.handle('get-config', () => getConfig());

  let savePending = false;
  ipcMain.handle('set-config', async (_event, partial: Partial<AppConfig>) => {
    if (savePending) return { success: true };
    savePending = true;
    setConfig(partial);
    const config = getConfig();
    if (config.sqlConnectionString && config.backupRoot) {
      if (schedulerService) schedulerService.stop();
      initializeServices(config);
      startScheduling(false);
    }
    pushStatus();
    setTimeout(() => { savePending = false; }, 1000);
    return { success: true };
  });

  ipcMain.handle('is-configured', () => isConfigured());

  ipcMain.handle('get-logs', () => {
    return '';
  });

  ipcMain.handle('get-status', () => {
    const backupSnap = backupService?.snapshot() ?? null;
    const uploadSnap = uploadService?.snapshot() ?? null;
    return {
      running: isConfigured(),
      uptime: Date.now() - startTime,
      backup: backupSnap,
      upload: uploadSnap,
    };
  });

  ipcMain.handle('run-backup', async (_event, type: string) => {
    if (!backupService) return { success: false, error: 'Not initialized' };
    const ok = await backupService.runBackup(type as any);
    return { success: ok };
  });

  ipcMain.handle('register-startup', () => {
    const regPath = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
    const exePath = app.getPath('exe');
    try {
      require('child_process').execSync(
        `REG ADD "${regPath}" /V "PindahBackupAgent" /T REG_SZ /D "${exePath}" /F`
      );
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('unregister-startup', () => {
    const regPath = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
    try {
      require('child_process').execSync(
        `REG DELETE "${regPath}" /V "PindahBackupAgent" /F`
      );
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  });
}

app.whenReady().then(() => {
  registerIpcHandlers();
  createWindow();

  const config = getConfig();
  if (config.sqlConnectionString && config.backupRoot) {
    initializeServices(config);
    startScheduling(true);
  }

  // Push status every 2s to keep UI in sync
  statusInterval = setInterval(() => pushStatus(), 2000);

  createTray(mainWindow!, () => {
    isQuitting = true;
    app.quit();
  });
  mainWindow!.show();
  pushStatus();
});

app.on('window-all-closed', () => {
  // do not quit
});

app.on('activate', () => {
  if (mainWindow) {
    mainWindow.show();
  }
});

app.on('before-quit', () => {
  if (schedulerService) schedulerService.stop();
  if (logger) logger.dispose();
  if (statusInterval) clearInterval(statusInterval);
  isQuitting = true;
});
