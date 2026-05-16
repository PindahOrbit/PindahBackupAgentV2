import * as path from 'path';
import * as fs from 'fs';
import { SqlService } from './sqlService';
import { UploadService } from './uploadService';
import { LoggingService } from './loggingService';

export type BackupType = 'full' | 'diff' | 'log';

export interface BackupSnapshot {
  currentBackup: BackupType | null;
  lastBackups: Record<BackupType, { time: string; success: boolean } | null>;
  todayCount: Record<BackupType, number>;
  lastError: { time: string; message: string } | null;
}

export class BackupService {
  private sql: SqlService;
  private uploader: UploadService;
  private logger: LoggingService;
  private backupRoot: string;
  private dbName: string;
  private locks: Map<BackupType, boolean> = new Map();

  currentBackup: BackupType | null = null;
  lastBackups: Record<BackupType, { time: string; success: boolean } | null> = {
    full: null, diff: null, log: null,
  };
  todayCount: Record<BackupType, number> = { full: 0, diff: 0, log: 0 };
  lastError: { time: string; message: string } | null = null;

  onStatusChange: (() => void) | null = null;

  constructor(
    sql: SqlService,
    uploader: UploadService,
    logger: LoggingService,
    backupRoot: string,
    dbName: string,
  ) {
    this.sql = sql;
    this.uploader = uploader;
    this.logger = logger;
    this.backupRoot = backupRoot;
    this.dbName = dbName;
    this.ensureDirs();
  }

  private ensureDirs(): void {
    for (const sub of ['full', 'diff', 'logs', 'temp', 'logs_app']) {
      const dir = path.join(this.backupRoot, sub);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
  }

  private timestamp(): string {
    const d = new Date();
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`;
  }

  private getFileName(type: BackupType): string {
    const ts = this.timestamp();
    const prefix = this.dbName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const map: Record<BackupType, { name: string; ext: string }> = {
      full: { name: `${prefix}_full`, ext: 'bak' },
      diff: { name: `${prefix}_diff`, ext: 'bak' },
      log: { name: `${prefix}_log`, ext: 'trn' },
    };
    const t = map[type];
    return `${t.name}_${ts}.${t.ext}`;
  }

  private getFolder(type: BackupType): string {
    const map: Record<BackupType, string> = {
      full: 'full',
      diff: 'diff',
      log: 'logs',
    };
    return path.join(this.backupRoot, map[type]);
  }

  private getRemoteKey(type: BackupType, fileName: string): string {
    const map: Record<BackupType, string> = {
      full: 'full',
      diff: 'diff',
      log: 'logs',
    };
    return `${this.dbName}/${map[type]}/${fileName}`;
  }

  private acquireLock(type: BackupType): boolean {
    if (this.locks.get(type)) return false;
    this.locks.set(type, true);
    return true;
  }

  private releaseLock(type: BackupType): void {
    this.locks.set(type, false);
  }

  snapshot(): BackupSnapshot {
    return {
      currentBackup: this.currentBackup,
      lastBackups: this.lastBackups,
      todayCount: { ...this.todayCount },
      lastError: this.lastError,
    };
  }

  async runBackup(type: BackupType): Promise<boolean> {
    if (!this.acquireLock(type)) {
      this.logger.warn(`Skipping ${type} backup: already in progress`);
      return false;
    }

    this.currentBackup = type;
    this.notify();

    try {
      this.logger.info(`Starting ${type} backup`);
      const folder = this.getFolder(type);
      const fileName = this.getFileName(type);
      const filePath = path.join(folder, fileName);

      let result;
      if (type === 'full') {
        result = await this.sql.fullBackup(filePath, this.dbName);
      } else if (type === 'diff') {
        result = await this.sql.diffBackup(filePath, this.dbName);
      } else {
        result = await this.sql.logBackup(filePath, this.dbName);
      }

      if (!result.success) {
        const msg = `${type} backup failed: ${result.error}`;
        this.logger.error(msg);
        this.lastBackups[type] = { time: new Date().toISOString(), success: false };
        this.lastError = { time: new Date().toISOString(), message: msg };
        this.notify();
        return false;
      }

      this.logger.info(`${type} backup written to ${filePath}`);

      const verified = await this.sql.verifyBackup(filePath);
      if (!verified) {
        const msg = `Verification failed for ${filePath}`;
        this.logger.error(msg);
        this.lastBackups[type] = { time: new Date().toISOString(), success: false };
        this.lastError = { time: new Date().toISOString(), message: msg };
        try { fs.unlinkSync(filePath); } catch { /* ignore */ }
        this.notify();
        return false;
      }

      this.logger.info(`${type} backup verified: ${filePath}`);
      this.lastBackups[type] = { time: new Date().toISOString(), success: true };
      this.todayCount[type]++;
      this.notify();

      const remoteKey = this.getRemoteKey(type, fileName);
      this.uploader.enqueue(filePath, remoteKey);

      return true;
    } finally {
      this.currentBackup = null;
      this.releaseLock(type);
      this.notify();
    }
  }

  private notify(): void {
    if (this.onStatusChange) this.onStatusChange();
  }
}
