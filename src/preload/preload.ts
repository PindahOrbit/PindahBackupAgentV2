import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  getConfig: () => ipcRenderer.invoke('get-config'),
  setConfig: (config: any) => ipcRenderer.invoke('set-config', config),
  isConfigured: () => ipcRenderer.invoke('is-configured'),
  getStatus: () => ipcRenderer.invoke('get-status'),
  runBackup: (type: string) => ipcRenderer.invoke('run-backup', type),
  onLog: (callback: (msg: string) => void) => {
    ipcRenderer.on('app-log', (_event, msg) => callback(msg));
  },
  onBackupResult: (callback: (result: any) => void) => {
    ipcRenderer.on('backup-result', (_event, result) => callback(result));
  },
  onStatusPush: (callback: (status: any) => void) => {
    ipcRenderer.on('status-push', (_event, status) => callback(status));
  },
  registerStartup: () => ipcRenderer.invoke('register-startup'),
  unregisterStartup: () => ipcRenderer.invoke('unregister-startup'),
});
