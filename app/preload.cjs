const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('atlas', { readQuestions: () => ipcRenderer.invoke('questions:read') });
