const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('prisme', {
  call: (name, ...args) => ipcRenderer.invoke('prisme', name, args),
})
