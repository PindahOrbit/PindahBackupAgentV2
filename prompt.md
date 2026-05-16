```text
Build a professional backup agent for Microsoft SQL Server databases.

Tech stack:
- C# (or TypeScript/JavaScript if using Electron)
- .NET 8 (or Node.js if using Electron)
- Desktop UI (any framework: WinForms, WPF, Electron, Tauri, etc.)
- SQL Server
- Cloudflare R2
- Runs silently in system tray / notification area
- Starts automatically with Windows (Startup folder or Windows Service)
- Uses timer/scheduler for background jobs

Purpose:
The application should automatically perform enterprise-style SQL Server backups, upload them to Cloudflare R2, and enforce retention policies both locally and remotely.

========================================
FEATURES
========================================

The application must:

1. Accept:
   - SQL Server connection string
   - Database name
   - Cloudflare R2 credentials:
       - Access Key
       - Secret Key
       - Bucket Name
       - Endpoint URL
   - Backup root folder
   - Retention days
   - Backup intervals

2. Run automatically on Windows startup.

3. Minimize to system tray.

4. Continue running in background.

5. Create the following backup types:
   - Full backups
   - Differential backups
   - Transaction log backups

6. Upload backups to Cloudflare R2.

7. Delete old backup files:
   - locally
   - remotely on Cloudflare R2

8. Maintain proper SQL Server backup chain.

9. Prevent overlapping jobs.

10. Log all operations.

========================================
BACKUP TYPES
========================================

1. FULL BACKUP
Frequency:
- once every 24 hours

SQL:
BACKUP DATABASE [{DatabaseName}]
TO DISK = '{FilePath}'
WITH
    FORMAT,
    INIT,
    COMPRESSION,
    CHECKSUM,
    STATS = 10;

Folder:
{BackupRoot}\full\

Filename format:
erp_full_yyyyMMdd_HHmmss.bak

========================================

2. DIFFERENTIAL BACKUP
Frequency:
- every 1 hour

SQL:
BACKUP DATABASE [{DatabaseName}]
TO DISK = '{FilePath}'
WITH
    DIFFERENTIAL,
    COMPRESSION,
    CHECKSUM,
    STATS = 10;

Folder:
{BackupRoot}\diff\

Filename format:
erp_diff_yyyyMMdd_HHmmss.bak

========================================

3. TRANSACTION LOG BACKUP
Frequency:
- every 5 minutes

Before enabling this:
Automatically execute:
ALTER DATABASE [{DatabaseName}]
SET RECOVERY FULL;

SQL:
BACKUP LOG [{DatabaseName}]
TO DISK = '{FilePath}'
WITH
    COMPRESSION,
    CHECKSUM,
    STATS = 10;

Folder:
{BackupRoot}\logs\

Filename format:
erp_log_yyyyMMdd_HHmmss.trn

========================================
BACKUP VERIFICATION
========================================

After EVERY backup:

Run:
RESTORE VERIFYONLY
FROM DISK = '{FilePath}';

If verification fails:
- mark backup failed
- do not upload
- log error

========================================
DIRECTORY STRUCTURE
========================================

Create directories automatically:

{BackupRoot}\full\
{BackupRoot}\diff\
{BackupRoot}\logs\
{BackupRoot}\temp\
{BackupRoot}\logs_app\

========================================
CLOUDFLARE R2 UPLOADS
========================================

Use AWS S3 compatible API.

Upload each backup after successful verification.

Remote folder structure:

/{DatabaseName}/full/
/{DatabaseName}/diff/
/{DatabaseName}/logs/

Examples:

/ERP/full/erp_full_20260516_020000.bak
/ERP/diff/erp_diff_20260516_130000.bak
/ERP/logs/erp_log_20260516_130500.trn

Requirements:
- async uploads
- retry on failure
- do not block backup thread
- upload queue system
- upload only completed files

========================================
RETENTION POLICY
========================================

Retention should default to:
2 days

Delete files older than retention period BOTH:

1. LOCAL FILESYSTEM
Delete:
- old .bak
- old .trn

2. CLOUDFLARE R2
List objects in:
- full/
- diff/
- logs/

Delete remote files older than retention period.

Retention cleanup should run:
- every 6 hours

========================================
JOB SAFETY
========================================

Prevent overlapping jobs.

Rules:
- only one full backup at a time
- only one diff backup at a time
- only one log backup at a time
- uploads should not interfere with backup creation

Use locking/semaphore mechanisms.

========================================
ERROR HANDLING
========================================

Handle:
- SQL Server unavailable
- network unavailable
- disk full
- Cloudflare authentication failure
- upload interruption
- invalid connection strings
- backup verification failure

Application must NEVER crash.

========================================
LOGGING
========================================

Log all operations to:

{BackupRoot}\logs_app\

Log:
- backup start
- backup success
- backup failure
- upload success
- upload failure
- cleanup actions
- retry attempts
- verification failures

Use rolling daily log files.

========================================
SYSTEM TRAY / NOTIFICATION AREA
========================================

Requirements:
- system tray / notification area icon
- minimize to tray on close
- restore window on double-click (or click)
- context menu:
    - Open
    - Run Full Backup Now
    - Run Diff Backup Now
    - Run Log Backup Now
    - Exit

Closing the window should minimize to tray, NOT terminate the app.

========================================
WINDOWS STARTUP
========================================

Add app to Windows startup (e.g. via HKCU\Software\Microsoft\Windows\CurrentVersion\Run or Startup folder shortcut).

Application should auto-start minimized to tray.

========================================
UI
========================================

Provide a configuration window with:
- connection settings
- backup intervals
- retention days
- Cloudflare credentials
- backup root path
- live logs
- last backup timestamps
- upload queue status

========================================
IMPORTANT IMPLEMENTATION DETAILS
========================================

1. Use timestamped filenames.
NEVER overwrite existing backup files.

2. Use async operations where possible.

3. Ensure backup completes fully before upload starts.

4. Dispose SQL connections properly.

5. Ensure upload retries survive temporary internet outages.

6. Use UTC timestamps internally.

7. Compress all backups.

8. Application should support large databases.

9. Use strongly typed classes.

10. Structure solution cleanly:
    - BackupService
    - UploadService
    - CleanupService
    - SchedulerService
    - LoggingService
    - SqlService
    - R2Service

========================================
EXPECTED RESULT
========================================

A production-grade SQL Server backup agent similar to enterprise backup systems but lightweight enough for SME deployments.

The application should:
- protect backup history
- maintain proper restore chain
- automate offsite storage
- automatically remove expired backups locally and remotely
- survive reboots and temporary failures
- run continuously with minimal user interaction
```
