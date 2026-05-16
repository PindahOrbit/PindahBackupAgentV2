import Store from 'electron-store';

export interface AppConfig {
  sqlConnectionString: string;
  databaseName: string;
  r2AccessKey: string;
  r2SecretKey: string;
  r2Bucket: string;
  r2Endpoint: string;
  backupRoot: string;
  retentionDays: number;
  fullBackupIntervalHours: number;
  diffBackupIntervalHours: number;
  logBackupIntervalMinutes: number;
}

const defaults: AppConfig = {
  sqlConnectionString: '',
  databaseName: '',
  r2AccessKey: '',
  r2SecretKey: '',
  r2Bucket: '',
  r2Endpoint: '',
  backupRoot: '',
  retentionDays: 2,
  fullBackupIntervalHours: 24,
  diffBackupIntervalHours: 1,
  logBackupIntervalMinutes: 5,
};

const store = new Store<AppConfig>({
  defaults,
  name: 'pindah-backup-config',
});

export function getConfig(): AppConfig {
  return store.store;
}

export function setConfig(partial: Partial<AppConfig>): void {
  for (const [key, value] of Object.entries(partial)) {
    if (value !== undefined && value !== null) {
      (store as any).set(key, value);
    }
  }
}

export function isConfigured(): boolean {
  const c = getConfig();
  return !!(c.sqlConnectionString && c.databaseName && c.r2Bucket && c.backupRoot);
}
