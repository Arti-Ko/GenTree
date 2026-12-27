import { contextBridge, ipcRenderer } from 'electron'
import type { Bridge } from '../src/model'
const api: Bridge = {
  open: () => ipcRenderer.invoke('archive:open'),
  search: (q) => ipcRenderer.invoke('archive:search', q),
  preview: (d) => ipcRenderer.invoke('archive:preview', d),
  save: (d) => ipcRenderer.invoke('archive:save', d),
  folder: () => ipcRenderer.invoke('archive:folder'),
}
contextBridge.exposeInMainWorld('archive', api)
