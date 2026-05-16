import { BackupService, BackupType } from './backupService';
import { LoggingService } from './loggingService';

export class SchedulerService {
  private backup: BackupService;
  private logger: LoggingService;
  private timers: Map<string, NodeJS.Timeout> = new Map();
  private cleanupTimer: NodeJS.Timeout | null = null;
  private hasStarted = false;

  constructor(backup: BackupService, logger: LoggingService) {
    this.backup = backup;
    this.logger = logger;
  }

  start(runInitial: boolean): void {
    this.logger.info('Scheduler started');

    this.scheduleBackup('full', 24 * 60 * 60 * 1000);
    this.scheduleBackup('diff', 60 * 60 * 1000);
    this.scheduleBackup('log', 5 * 60 * 1000);

    if (runInitial) {
      const doAll = async () => {
        await this.backup.runBackup('full');
        await this.backup.runBackup('diff');
        await this.backup.runBackup('log');
      };
      doAll();
    }
  }

  private scheduleBackup(type: BackupType, intervalMs: number): void {
    const key = `backup_${type}`;
    if (this.timers.has(key)) {
      clearInterval(this.timers.get(key)!);
    }
    const timer = setInterval(() => {
      this.backup.runBackup(type);
    }, intervalMs);
    this.timers.set(key, timer);
  }

  startCleanup(callback: () => Promise<void>, intervalMs: number): void {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
    this.cleanupTimer = setInterval(callback, intervalMs);
  }

  stop(): void {
    for (const [key, timer] of this.timers) {
      clearInterval(timer);
    }
    this.timers.clear();
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    this.logger.info('Scheduler stopped');
  }
}
