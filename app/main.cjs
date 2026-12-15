const { app, BrowserWindow, ipcMain, clipboard, dialog, shell, safeStorage, nativeImage, session } = require('electron')
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { Vault } = require('./vault.cjs')
const { createUpdater } = require('./updater.cjs')
const pkg = require('../package.json')

if (process.env.PRISME_DATA) app.setPath('userData', process.env.PRISME_DATA)
if (!app.requestSingleInstanceLock()) app.exit(0)

let win, vault, updater
let pending = null
const file = n => path.join(app.getPath('userData'), n)
const DEFAULTS = { hideFromCapture: true, clearClipboard: 30, autoUpdate: true }

function settings() {
  try { return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(file('config.json'), 'utf8')) } } catch { return { ...DEFAULTS } }
}
// Clé gardée par Windows (DPAPI) : lisible seulement depuis cette session Windows.
const autoFile = () => file('cache.dat')
let fails = 0, waitUntil = 0
function writeKey(text) {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('NO_SAFE_STORAGE')
  fs.writeFileSync(autoFile() + '.tmp', safeStorage.encryptString(text))
  fs.renameSync(autoFile() + '.tmp', autoFile())
}
const readKey = () => safeStorage.decryptString(fs.readFileSync(autoFile()))
function codeHead() {
  try { const t = readKey(); return t.startsWith('code:') ? JSON.parse(t.slice(5)) : null } catch { return null }
}
const codeKind = () => { const h = codeHead(); return h ? h.kind || 'pin' : false }
function checkCode(code, kind) {
  if (typeof code !== 'string') throw new Error('INVALID')
  if (kind === 'pin' ? !/^\d{4}$/.test(code) : code.length < 8) throw new Error('SHORT')
}
// La clé du coffre est chiffrée par le code, puis le tout par Windows : il faut les deux.
async function protect(code, kind) {
  const head = await vault.sealWithCode(code)
  writeKey('code:' + JSON.stringify({ ...head, kind: kind === 'pin' ? 'pin' : 'text' }))
}
function remember() {
  writeKey(vault.key.toString('base64'))
}
const background = () => {
  try { return 'data:image/jpeg;base64,' + fs.readFileSync(file('fond.jpg')).toString('base64') } catch { return null }
}

// L'app ne remplace ses fichiers que dans son dossier d'installation, jamais ailleurs (Téléchargements…).
const installDir = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Prisme')
const canInstall = () => app.isPackaged && path.dirname(process.execPath).toLowerCase() === installDir.toLowerCase()
const updateState = () => ({ ...updater.state, canInstall: canInstall() })

let clearTimer, lastSecret
// N'efface que ce que l'app a copié, jamais ce que l'utilisateur a copié ensuite.
async function clearClipboardNow() {
  clearTimeout(clearTimer)
  const mine = lastSecret
  lastSecret = null
  if (!mine) return
  try { if ((await clipboard.readText()).replace(/\r\n/g, '\n') === mine) clipboard.clear() } catch {}
}

const api = {
  // Appelé au démarrage de l'interface : on repart toujours verrouillé.
  state: () => { vault.lock(); return { exists: vault.exists(), code: vault.exists() && codeKind(), settings: settings(), background: background() } },
  // Première ouverture : le coffre n'existe sur le disque que si son code a pu être enregistré.
  create: async (code, kind) => {
    checkCode(code, kind)
    const d = await vault.create(crypto.randomBytes(32).toString('base64'), { accounts: [] })
    try { await protect(code, kind) } catch (e) { vault.lock(); fs.rmSync(vault.file); throw e }
    return d
  },
  // Ouverture directe, seulement si l'utilisateur a désactivé son code.
  open: () => vault.unlockWithKey(Buffer.from(readKey(), 'base64')),
  unlock: async code => {
    if (Date.now() < waitUntil) throw new Error('WAIT')
    const head = codeHead()
    if (!head) throw new Error('LOCKED')
    try {
      const d = await vault.openWithCode(head, String(code))
      fails = waitUntil = 0
      return d
    } catch (e) {
      if (e.message === 'BAD_CODE' && ++fails % 5 === 0) waitUntil = Date.now() + 30000
      throw e
    }
  },
  setCode: async (code, kind) => {
    if (code == null) return remember()
    checkCode(code, kind)
    await protect(code, kind)
  },
  save: data => vault.save(data),
  setSettings: patch => {
    const s = settings()
    for (const k of Object.keys(DEFAULTS)) if (typeof patch?.[k] === typeof DEFAULTS[k]) s[k] = patch[k]
    fs.writeFileSync(file('config.json'), JSON.stringify(s))
    win.setContentProtection(s.hideFromCapture)
    return s
  },
  copy: async text => {
    text = String(text)
    await clipboard.writeText(text)
    clearTimeout(clearTimer)
    lastSecret = text
    const s = settings().clearClipboard
    if (s > 0) clearTimer = setTimeout(clearClipboardNow, s * 1000)
  },
  exportBackup: async pw => {
    if (typeof pw !== 'string' || pw.length < 6) throw new Error('INVALID')
    const r = await dialog.showSaveDialog(win, {
      title: 'Enregistrer une sauvegarde',
      defaultPath: path.join(app.getPath('documents'), `Prisme ${new Date().toLocaleDateString('sv')}.prisme`),
      filters: [{ name: 'Sauvegarde Prisme', extensions: ['prisme'] }],
    })
    if (r.canceled) return false
    await vault.exportTo(r.filePath, pw)
    return true
  },
  // Sans mot de passe : choisit le fichier. Avec : finit la restauration commencée.
  restore: async pw => {
    if (pw == null) {
      const r = await dialog.showOpenDialog(win, {
        title: 'Choisir une sauvegarde', defaultPath: vault.backups, properties: ['openFile'],
        filters: [{ name: 'Sauvegarde Prisme', extensions: ['prisme'] }],
      })
      if (r.canceled) return null
      pending = r.filePaths[0]
    }
    const key = await vault.keyOf(pending, pw)
    if (!key) { if (pw != null) throw new Error('CORRUPT'); return {} }
    vault.restoreFrom(pending)
    const data = vault.unlockWithKey(key)
    remember()
    return { data }
  },
  openBackups: async () => { await shell.openPath(vault.backups) },
  pickBackground: async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Choisir une image', properties: ['openFile'], filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png'] }] })
    if (r.canceled) return background()
    let img = nativeImage.createFromPath(r.filePaths[0])
    if (img.isEmpty()) throw new Error('BAD_IMAGE')
    if (img.getSize().width > 2560) img = img.resize({ width: 2560, quality: 'best' })
    fs.writeFileSync(file('fond.jpg'), img.toJPEG(88))
    return background()
  },
  updateState,
  // Sans « manual », ne fait rien si l'utilisateur a coupé la recherche automatique.
  checkUpdate: async manual => {
    if (manual || app.isPackaged && settings().autoUpdate) {
      try { await updater.check() } catch { throw new Error('UPDATE_OFFLINE') }
    }
    return updateState()
  },
  // Rend la main tout de suite : l'interface suit l'avancée avec updateState.
  downloadUpdate: () => { if (canInstall()) updater.download(); return updateState() },
  installUpdate: () => {
    updater.swap(Object.fromEntries(['PRISME_DATA', 'PRISME_HIDDEN'].filter(k => process.env[k]).map(k => [k, process.env[k]])))
    setTimeout(() => app.quit(), 200)
  },
  openReleases: async () => { await shell.openExternal('https://github.com/Ismalav/prisme/releases/latest') },
  clearBackground: () => { fs.rmSync(file('fond.jpg'), { force: true }); return null },
}

ipcMain.handle('prisme', async (e, name, args) => {
  if (e.sender !== win?.webContents || !Object.hasOwn(api, name)) return { error: 'REFUSED' }
  try { return { ok: await api[name](...args) } } catch (err) { return { error: err.message } }
})

app.whenReady().then(() => {
  vault = new Vault(app.getPath('userData'))
  // Les mises à jour passent par une session à part, que l'interface ne peut pas utiliser.
  const net = session.fromPartition('maj')
  updater = createUpdater({ current: pkg.version, feed: pkg.feed, dest: installDir, fetch: (u, o) => net.fetch(u, o) })
  if (canInstall()) try { updater.clean() } catch {}
  // L'interface, elle, n'a aucun besoin d'internet : tout ce qui n'est pas local est coupé.
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(file|data|devtools):/.test(d.url) }))
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false))

  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 940, minHeight: 620, show: false,
    backgroundColor: '#000000', title: 'Prisme',
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#ffffff', height: 36 },
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, devTools: !app.isPackaged },
  })
  win.setMenu(null)
  win.setContentProtection(settings().hideFromCapture)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', e => e.preventDefault())
  win.once('ready-to-show', () => { if (!process.env.PRISME_HIDDEN) win.show() })
  win.loadFile(path.join(__dirname, 'index.html'))
})
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })
app.on('before-quit', e => {
  if (!lastSecret) return
  e.preventDefault()
  clearClipboardNow().finally(() => app.quit())
})
app.on('window-all-closed', () => app.quit())
