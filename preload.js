const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  pickDir: () => ipcRenderer.invoke('pick-dir'),
  start: (cfg) => ipcRenderer.send('start', cfg),
  cancel: () => ipcRenderer.send('cancel'),
  onProgress: (cb) => ipcRenderer.on('progress', (_e, d) => cb(d)),
  onError: (cb) => ipcRenderer.on('error', (_e, d) => cb(d)),
  onDone: (cb) => ipcRenderer.on('done', (_e, d) => cb(d)),
});
