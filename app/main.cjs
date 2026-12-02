const { app, BrowserWindow, ipcMain } = require('electron');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const renderer = path.resolve(__dirname, '../dist/web');
const dataset = path.join(renderer, 'pptx_extracted');
ipcMain.handle('questions:read', async () => {
  const records = JSON.parse(await readFile(path.join(dataset, 'slides.json'), 'utf8'));
  return records.map(record => {
    const image = path.resolve(dataset, record.image_path);
    if (!image.startsWith(dataset + path.sep)) throw new Error('Image path is outside the dataset.');
    return { ...record, imageUrl: pathToFileURL(image).href };
  });
});

function openViewer() {
  const window = new BrowserWindow({
    title: 'Vano test', width: 1280, height: 900, minWidth: 680, minHeight: 540,
    backgroundColor: '#f7f8f4', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false }
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.loadFile(path.join(renderer, 'index.html'));
}
app.whenReady().then(() => {
  openViewer();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) openViewer(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
