import * as fs from 'fs';
import * as path from 'path';
import { R2Service } from './r2Service';
import { LoggingService } from './loggingService';

export class CleanupService {
  private r2: R2Service | null;
  private logger: LoggingService;
  private backupRoot: string;
  private dbName: string;
  private retentionDays: number;

  constructor(
    r2: R2Service | null,
    logger: LoggingService,
    backupRoot: string,
    dbName: string,
    retentionDays: number,
  ) {
    this.r2 = r2;
    this.logger = logger;
    this.backupRoot = backupRoot;
    this.dbName = dbName;
    this.retentionDays = retentionDays;
  }

  private getCutoff(): Date {
    const d = new Date();
    d.setDate(d.getDate() - this.retentionDays);
    return d;
  }

  cleanupLocal(): void {
    this.logger.info('Starting local retention cleanup');
    const cutoff = this.getCutoff();

    for (const sub of ['full', 'diff', 'logs']) {
      const dir = path.join(this.backupRoot, sub);
      if (!fs.existsSync(dir)) continue;

      try {
        const files = fs.readdirSync(dir);
        for (const file of files) {
          const filePath = path.join(dir, file);
          try {
            const stat = fs.statSync(filePath);
            if (stat.isFile() && stat.mtime < cutoff) {
              fs.unlinkSync(filePath);
              this.logger.info(`Deleted local: ${filePath}`);
            }
          } catch { /* skip */ }
        }
      } catch (err: any) {
        this.logger.error(`Local cleanup error in ${sub}: ${err.message}`);
      }
    }
  }

  async cleanupRemote(): Promise<void> {
    if (!this.r2) return;
    this.logger.info('Starting remote retention cleanup');
    const cutoff = this.getCutoff();

    for (const sub of ['full', 'diff', 'logs']) {
      const prefix = `${this.dbName}/${sub}/`;
      try {
        const objects = await this.r2.listObjects(prefix);
        const toDelete = objects
          .filter(o => o.lastModified < cutoff)
          .map(o => o.key);

        if (toDelete.length > 0) {
          await this.r2.deleteObjects(toDelete);
          this.logger.info(`Deleted ${toDelete.length} remote files from ${prefix}`);
        }
      } catch (err: any) {
        this.logger.error(`Remote cleanup error in ${sub}: ${err.message}`);
      }
    }
  }
}
