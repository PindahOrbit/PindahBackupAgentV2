import * as fs from 'fs';
import * as path from 'path';

export class LoggingService {
  private logDir: string;
  private currentLogDate: string = '';
  private logStream: fs.WriteStream | null = null;

  constructor(logDir: string) {
    this.logDir = logDir;
    this.ensureDir();
  }

  private ensureDir(): void {
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }
  }

  private getDateStr(): string {
    const d = new Date();
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  }

  private ensureLogStream(): void {
    const today = this.getDateStr();
    if (today !== this.currentLogDate) {
      if (this.logStream) {
        this.logStream.end();
      }
      const filePath = path.join(this.logDir, `backup_${today}.log`);
      this.logStream = fs.createWriteStream(filePath, { flags: 'a' });
      this.currentLogDate = today;
    }
  }

  private formatMessage(level: string, message: string): string {
    const ts = new Date().toISOString();
    return `[${ts}] [${level}] ${message}`;
  }

  private write(level: string, message: string): void {
    try {
      this.ensureLogStream();
      const line = this.formatMessage(level, message);
      if (this.logStream) {
        this.logStream.write(line + '\n');
      }
      console.log(line);
    } catch {
      // never throw
    }
  }

  info(message: string): void { this.write('INFO', message); }
  warn(message: string): void { this.write('WARN', message); }
  error(message: string): void { this.write('ERROR', message); }

  dispose(): void {
    if (this.logStream) {
      this.logStream.end();
      this.logStream = null;
    }
  }
}
