const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("r9", {
  call: (name, body) => ipcRenderer.invoke("api", name, body || {})
});
