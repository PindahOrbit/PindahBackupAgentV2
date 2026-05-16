import { app, Menu, Tray, BrowserWindow, nativeImage } from 'electron';
import * as path from 'path';

let tray: Tray | null = null;

function trayIconPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'icon-small.png');
  }
  return path.join(app.getAppPath(), 'build', 'icon-small.png');
}

export function createTray(mainWindow: BrowserWindow, onExit: () => void): Tray {
  const icon = nativeImage.createFromPath(trayIconPath());
  tray = new Tray(icon);

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Open',
      click: () => {
        mainWindow.show();
        mainWindow.focus();
      },
    },
    { type: 'separator' },
    {
      label: 'Run Full Backup Now',
      click: () => {
        mainWindow.webContents.send('run-backup', 'full');
      },
    },
    {
      label: 'Run Diff Backup Now',
      click: () => {
        mainWindow.webContents.send('run-backup', 'diff');
      },
    },
    {
      label: 'Run Log Backup Now',
      click: () => {
        mainWindow.webContents.send('run-backup', 'log');
      },
    },
    { type: 'separator' },
    {
      label: 'Exit',
      click: () => {
        onExit();
      },
    },
  ]);

  tray.setToolTip('Pindah Backup Agent');
  tray.setContextMenu(contextMenu);
  tray.on('double-click', () => {
    mainWindow.show();
    mainWindow.focus();
  });

  return tray;
}
