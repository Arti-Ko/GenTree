import { app, BrowserWindow, ipcMain, session, shell, utilityProcess, type UtilityProcess } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

app.setName('GenTree')
if (!app.isPackaged && process.env.GENTREE_TEST_DIR) app.setPath('userData', process.env.GENTREE_TEST_DIR)
const folder = join(app.getPath('userData'), 'FamilyArchive')
const page = pathToFileURL(join(__dirname, '../dist/index.html')).href
let win: BrowserWindow | null = null
let service: UtilityProcess | null = null
let counter = 0
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (err: Error) => void }>()
function boot() {
  const child = utilityProcess.fork(join(__dirname, 'service.cjs'), [folder], {
    serviceName: 'GenTree Archive',
  })
  service = child
  child.on('message', ({ id, result, error }) => {
    const reply = pending.get(id)
    pending.delete(id)
    if (error) reply?.reject(new Error(error))
    else reply?.resolve(result)
  })
  child.on('exit', () => {
    service = null
    for (const p of pending.values())
      p.reject(new Error('Служба архива перезапускается. Повторите действие.'))
    pending.clear()
  })
}
function setup() {
  session.defaultSession.setPermissionRequestHandler((_w, _p, reply) => reply(false))
  session.defaultSession.setPermissionCheckHandler(() => false)
  for (const method of ['open', 'search', 'preview', 'save', 'folder']) {
    ipcMain.handle('archive:' + method, (event, input) => {
      if (
        !win ||
        event.sender !== win.webContents ||
        event.senderFrame !== win.webContents.mainFrame ||
        event.senderFrame.url !== page
      )
        throw Error('Недоступно')
      if (method === 'folder') return shell.showItemInFolder(join(folder, 'state', 'current.json'))
      if (!service) boot()
      const id = ++counter
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject })
        service!.postMessage({ id, method, input })
      })
    })
  }
  win = new BrowserWindow({
    show: app.isPackaged || !process.env.GENTREE_TEST_DIR,
    title: 'GenTree',
    width: 1536,
    height: 960,
    minWidth: 1020,
    minHeight: 680,
    backgroundColor: '#111719',
    ...(process.platform === 'darwin'
      ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 16, y: 24 } }
      : {}),
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: join(__dirname, 'preload.cjs'),
    },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.webContents.on('will-attach-webview', (e) => e.preventDefault())
  win.loadURL(page)
  win.on('closed', () => {
    win = null
  })
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    win?.restore()
    win?.focus()
  })
  app.whenReady().then(setup)
  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', () => service?.kill())
}
