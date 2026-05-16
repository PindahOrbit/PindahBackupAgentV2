import { R2Service } from './r2Service';
import { LoggingService } from './loggingService';

interface UploadJob {
  localPath: string;
  remoteKey: string;
  retries: number;
  maxRetries: number;
  fileName: string;
}

export interface UploadSnapshot {
  queueLength: number;
  isProcessing: boolean;
  currentUpload: string | null;
  totalUploaded: number;
  totalFailed: number;
  lastError: { time: string; message: string } | null;
}

export class UploadService {
  private r2: R2Service | null;
  private logger: LoggingService;
  private queue: UploadJob[] = [];
  private processing = false;
  private activeCount = 0;

  currentUpload: string | null = null;
  totalUploaded = 0;
  totalFailed = 0;
  lastError: { time: string; message: string } | null = null;

  onStatusChange: (() => void) | null = null;

  constructor(r2: R2Service | null, logger: LoggingService) {
    this.r2 = r2;
    this.logger = logger;
  }

  enqueue(localPath: string, remoteKey: string): void {
    if (!this.r2) {
      this.logger.warn(`R2 not configured — skipping upload: ${remoteKey}`);
      return;
    }
    const fileName = remoteKey.split('/').pop() || remoteKey;
    this.queue.push({ localPath, remoteKey, retries: 0, maxRetries: 3, fileName });
    this.processQueue();
  }

  get queueLength(): number {
    return this.queue.length;
  }

  get isProcessing(): boolean {
    return this.activeCount > 0;
  }

  snapshot(): UploadSnapshot {
    return {
      queueLength: this.queue.length,
      isProcessing: this.activeCount > 0,
      currentUpload: this.currentUpload,
      totalUploaded: this.totalUploaded,
      totalFailed: this.totalFailed,
      lastError: this.lastError,
    };
  }

  private async processQueue(): Promise<void> {
    if (this.processing) return;
    this.processing = true;

    while (this.queue.length > 0) {
      const job = this.queue.shift()!;
      this.activeCount++;
      this.currentUpload = job.fileName;
      this.notify();

      try {
        this.logger.info(`Uploading: ${job.remoteKey}`);
        const ok = await this.r2!.uploadFile(job.localPath, job.remoteKey);
        if (ok) {
          this.logger.info(`Upload complete: ${job.remoteKey}`);
          this.totalUploaded++;
        } else {
          throw new Error('Upload failed: R2 returned failure');
        }
      } catch (err: any) {
        if (job.retries < job.maxRetries) {
          job.retries++;
          this.logger.warn(`Upload failed, retry ${job.retries}/${job.maxRetries}: ${job.remoteKey} — ${err.message}`);
          this.queue.push(job);
        } else {
          const msg = `Upload failed after ${job.maxRetries} retries: ${job.remoteKey} — ${err.message}`;
          this.logger.error(msg);
          this.totalFailed++;
          this.lastError = { time: new Date().toISOString(), message: msg };
        }
      } finally {
        this.activeCount--;
        this.currentUpload = this.activeCount > 0 ? this.currentUpload : null;
        this.notify();
      }
    }

    this.processing = false;
    this.currentUpload = null;
    this.notify();
  }

  private notify(): void {
    if (this.onStatusChange) this.onStatusChange();
  }
}
