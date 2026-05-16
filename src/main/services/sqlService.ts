import * as sql from 'mssql';

export interface BackupResult {
  success: boolean;
  filePath: string;
  error?: string;
}

export class SqlService {
  private config: sql.config;

  constructor(connectionString: string) {
    this.config = {
      server: '',
      user: '',
      password: '',
      database: '',
      options: { encrypt: false, trustServerCertificate: true },
    };
    this.parseConnectionString(connectionString);
  }

  private parseConnectionString(cs: string): void {
    const parts = cs.split(';').filter(Boolean);
    for (const part of parts) {
      const [key, ...rest] = part.split('=');
      const val = rest.join('=').trim();
      const k = key.trim().toLowerCase();
      if (k === 'server' || k === 'data source') this.config.server = val;
      else if (k === 'user id' || k === 'uid') this.config.user = val;
      else if (k === 'password' || k === 'pwd') this.config.password = val;
      else if (k === 'initial catalog' || k === 'database') this.config.database = val;
      else if (k === 'trustservercertificate') this.config.options!.trustServerCertificate = val.toLowerCase() === 'true';
      else if (k === 'encrypt') this.config.options!.encrypt = val.toLowerCase() === 'true';
    }
  }

  async testConnection(): Promise<boolean> {
    let pool: sql.ConnectionPool | null = null;
    try {
      pool = await sql.connect(this.config);
      await pool.request().query('SELECT 1');
      return true;
    } catch {
      return false;
    } finally {
      if (pool) await pool.close();
    }
  }

  private async runBackup(sqlCommand: string, filePath: string): Promise<BackupResult> {
    let pool: sql.ConnectionPool | null = null;
    try {
      pool = await sql.connect(this.config);
      await pool.request().query(sqlCommand);
      return { success: true, filePath };
    } catch (err: any) {
      return { success: false, filePath, error: err.message };
    } finally {
      if (pool) await pool.close();
    }
  }

  async fullBackup(filePath: string, dbName: string): Promise<BackupResult> {
    const sqlCmd = [
      `BACKUP DATABASE [${dbName}]`,
      `TO DISK = '${filePath}'`,
      'WITH',
      '    FORMAT,',
      '    INIT,',
      '    COMPRESSION,',
      '    CHECKSUM,',
      '    STATS = 10;',
    ].join('\n');
    return this.runBackup(sqlCmd, filePath);
  }

  async diffBackup(filePath: string, dbName: string): Promise<BackupResult> {
    const sqlCmd = [
      `BACKUP DATABASE [${dbName}]`,
      `TO DISK = '${filePath}'`,
      'WITH',
      '    DIFFERENTIAL,',
      '    COMPRESSION,',
      '    CHECKSUM,',
      '    STATS = 10;',
    ].join('\n');
    return this.runBackup(sqlCmd, filePath);
  }

  async logBackup(filePath: string, dbName: string): Promise<BackupResult> {
    const sqlCmd = [
      `BACKUP LOG [${dbName}]`,
      `TO DISK = '${filePath}'`,
      'WITH',
      '    COMPRESSION,',
      '    CHECKSUM,',
      '    STATS = 10;',
    ].join('\n');
    return this.runBackup(sqlCmd, filePath);
  }

  async setRecoveryFull(dbName: string): Promise<void> {
    let pool: sql.ConnectionPool | null = null;
    try {
      pool = await sql.connect(this.config);
      await pool.request().query(`ALTER DATABASE [${dbName}] SET RECOVERY FULL;`);
    } finally {
      if (pool) await pool.close();
    }
  }

  async verifyBackup(filePath: string): Promise<boolean> {
    let pool: sql.ConnectionPool | null = null;
    try {
      pool = await sql.connect(this.config);
      await pool.request().query(`RESTORE VERIFYONLY FROM DISK = '${filePath}';`);
      return true;
    } catch {
      return false;
    } finally {
      if (pool) await pool.close();
    }
  }

  get database(): string {
    return this.config.database || '';
  }
}
