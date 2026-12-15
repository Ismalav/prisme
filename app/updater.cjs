// Mises à jour : lit la dernière version publiée sur GitHub, la télécharge, la vérifie, puis l'échange avec l'ancienne.
const crypto = require('node:crypto')
const path = require('node:path')
const os = require('node:os')
const { spawn, spawnSync } = require('node:child_process')
// Electron traite les .asar comme des dossiers ; original-fs les voit comme de simples fichiers.
let fs
try { fs = require('original-fs') } catch { fs = require('node:fs') }

const parse = v => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v))?.slice(1).map(Number)
function newer(a, b) {
  const x = parse(a), y = parse(b)
  if (!x || !y) return false
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]
  return false
}
function readRelease(r) {
  const version = parse(r?.tag_name)?.join('.')
  const asset = version && r.assets?.find(a => a.name === `Prisme-${version}-windows.zip`)
  const sha = /^sha256:([0-9a-f]{64})$/.exec(asset?.digest || '')?.[1]
  return sha ? { version, url: asset.browser_download_url, size: asset.size, sha } : null
}

// dest : le dossier installé. Le nouveau est préparé juste à côté, sur le même disque.
function createUpdater({ current, feed, dest, fetch, work = path.join(os.tmpdir(), 'prisme-maj'), stall = 60000 }) {
  const staging = dest + '.maj', old = dest + '.old'
  const state = { version: current, latest: null, status: 'idle', percent: 0, error: null }
  let release = null

  async function check() {
    if (state.status !== 'idle' && state.status !== 'error') return state
    const r = await fetch(feed, { headers: { accept: 'application/vnd.github+json' }, cache: 'no-store', signal: AbortSignal.timeout(15000) })
    if (!r.ok) throw new Error('UPDATE_OFFLINE')
    const found = readRelease(await r.json())
    release = found && newer(found.version, current) ? found : null
    state.latest = release?.version || null
    return state
  }

  async function fetchZip(file) {
    const stop = new AbortController()
    let timer
    const alive = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(), stall) }
    const hash = crypto.createHash('sha256')
    const out = fs.openSync(file, 'w')
    let got = 0
    try {
      alive()
      const r = await fetch(release.url, { signal: stop.signal })
      if (!r.ok || !r.body) throw new Error('UPDATE_OFFLINE')
      for await (const chunk of r.body) {
        alive()
        got += chunk.length
        if (got > release.size) throw new Error('UPDATE_BAD')
        hash.update(chunk)
        fs.writeSync(out, chunk)
        state.percent = Math.floor(got / release.size * 100)
      }
    } finally { clearTimeout(timer); fs.closeSync(out) }
    if (got !== release.size || hash.digest('hex') !== release.sha) throw new Error('UPDATE_BAD')
  }

  async function download() {
    if (!release || state.status === 'downloading' || state.status === 'ready') return state
    Object.assign(state, { status: 'downloading', percent: 0, error: null })
    try {
      clean()
      fs.mkdirSync(staging)
      const zip = path.join(staging, 'maj.zip')
      await fetchZip(zip)
      // Noms relatifs : tar.exe gère mal certains accents dans les chemins.
      const code = await new Promise((yes, no) => spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', 'maj.zip'], { cwd: staging, windowsHide: true, stdio: 'ignore' }).on('error', no).on('close', yes))
      fs.rmSync(zip, { force: true })
      const app = path.join(staging, 'Prisme')
      if (code || !fs.existsSync(path.join(app, 'Prisme.exe')) || !fs.existsSync(path.join(app, 'resources', 'app.asar'))) throw new Error('UPDATE_BAD')
      state.status = 'ready'
    } catch (e) {
      try { clean() } catch {}
      const known = /^UPDATE_/.test(e.message)
      Object.assign(state, { status: 'error', error: known ? e.message : e.code === 'ENOSPC' ? 'UPDATE_DISK' : /^E[A-Z]+$/.test(e.code || '') ? 'UPDATE_FILES' : 'UPDATE_OFFLINE' })
    }
    return state
  }

  // Lance l'échange. Il attend que l'app soit fermée, donc l'appelant doit quitter juste après.
  function swap(env = {}) {
    if (state.status !== 'ready') throw new Error('UPDATE_BAD')
    fs.mkdirSync(work, { recursive: true })
    const script = path.join(work, 'echange.ps1')
    fs.writeFileSync(script, require('node:fs').readFileSync(path.join(__dirname, 'updater.ps1')))
    fs.writeFileSync(path.join(work, 'echange.json'), JSON.stringify({ pid: process.pid, dest, staging, old, env }))
    const args = `-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "${script}"`
    // Par WMI, le script n'est pas un enfant de l'app : il n'est pas fermé avec elle.
    const viaWmi = spawnSync('powershell.exe', ['-NoProfile', '-Command',
      `$s=New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ShowWindow=[uint16]0}; $r=Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{CommandLine='powershell.exe ${args.replace(/'/g, "''")}';ProcessStartupInformation=$s}; exit $r.ReturnValue`,
    ], { windowsHide: true, timeout: 20000 })
    if (viaWmi.status !== 0) spawn('powershell.exe', [args], { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true }).unref()
  }

  // Restes d'une mise à jour terminée ou interrompue.
  function clean() {
    if (!fs.existsSync(path.join(dest, 'Prisme.exe'))) return
    for (const d of [staging, old]) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
  return { state, check, download, swap, clean }
}
module.exports = { createUpdater, newer, readRelease }
