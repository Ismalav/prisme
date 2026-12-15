const test = require('node:test'), assert = require('node:assert/strict')
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto')
const { execFileSync } = require('node:child_process')
const { createUpdater, newer, readRelease } = require('../app/updater.cjs')

// Un dossier avec accent, espace et apostrophe : comme certains noms d'utilisateur Windows.
function setup(change = x => x) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "prisme d'été "))
  const app = (dir, v) => {
    fs.mkdirSync(path.join(dir, 'resources'), { recursive: true })
    // Un vrai petit exe, pour vérifier la relance.
    fs.copyFileSync(path.join(process.env.SystemRoot, 'System32', 'hostname.exe'), path.join(dir, 'Prisme.exe'))
    fs.writeFileSync(path.join(dir, 'resources', 'app.asar'), v)
  }
  const dest = path.join(root, 'Prisme'), src = path.join(root, 'src')
  app(dest, 'ancienne'); app(path.join(src, 'Prisme'), 'nouvelle')
  execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-a', '-cf', 'n.zip', 'Prisme'], { cwd: src })
  const zip = fs.readFileSync(path.join(src, 'n.zip'))
  const rel = change({ tag_name: 'v2.0.0', assets: [{ name: 'Prisme-2.0.0-windows.zip', size: zip.length, digest: 'sha256:' + crypto.createHash('sha256').update(zip).digest('hex'), browser_download_url: 'zip' }] })
  const work = path.join(root, 'travail')
  const u = createUpdater({ current: '1.0.0', feed: 'feed', dest, work, fetch: async url => url === 'zip' ? new Response(zip) : Response.json(rel) })
  return { u, dest, work, root, read: () => fs.readFileSync(path.join(dest, 'resources', 'app.asar'), 'utf8') }
}

test('compare les versions', () => {
  assert.ok(newer('1.10.0', '1.9.9')); assert.ok(newer('v2.0.0', '1.9.9'))
  assert.ok(!newer('1.5.0', '1.5.0')); assert.ok(!newer('1.4.9', '1.5.0')); assert.ok(!newer('2.0.0-beta', '1.5.0'))
})
test('refuse une version sans zip ou sans empreinte', () => {
  assert.equal(readRelease({ tag_name: 'v2.0.0', assets: [] }), null)
  assert.equal(readRelease({ tag_name: 'v2.0.0', assets: [{ name: 'Prisme-2.0.0-windows.zip' }] }), null)
  assert.equal(readRelease({ message: 'rate limit' }), null)
})
test('refuse un fichier modifié, sans toucher à l’app', async () => {
  const s = setup(r => { r.assets[0].digest = 'sha256:' + '0'.repeat(64); return r })
  await s.u.check(); await s.u.download()
  assert.equal(s.u.state.error, 'UPDATE_BAD')
  assert.equal(s.read(), 'ancienne'); assert.ok(!fs.existsSync(s.dest + '.maj'))
  assert.throws(() => s.u.swap())
})
test('ne propose rien si la version est déjà là', async () => {
  const s = setup(r => ({ ...r, tag_name: 'v1.0.0', assets: [{ ...r.assets[0], name: 'Prisme-1.0.0-windows.zip' }] }))
  assert.equal((await s.u.check()).latest, null)
})
const script = s => {
  fs.writeFileSync(path.join(s.work, 'echange.ps1'), fs.readFileSync(path.join(__dirname, '../app/updater.ps1')))
  fs.writeFileSync(path.join(s.work, 'echange.json'), JSON.stringify({ pid: 999999, dest: s.dest, staging: s.dest + '.maj', old: s.dest + '.old', env: {} }))
  execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(s.work, 'echange.ps1')])
  return fs.readFileSync(path.join(s.work, 'echange.log'), 'utf8')
}
test('installe la nouvelle version et nettoie', async () => {
  const s = setup()
  assert.equal((await s.u.check()).latest, '2.0.0')
  assert.equal((await s.u.download()).status, 'ready')
  assert.equal(s.u.state.percent, 100); assert.equal(s.read(), 'ancienne')
  fs.mkdirSync(s.work)
  assert.match(script(s), /Relance/)
  assert.equal(s.read(), 'nouvelle')
  assert.ok(!fs.existsSync(s.dest + '.old')); assert.ok(!fs.existsSync(s.dest + '.maj'))
})
test('remet l’ancienne version si la nouvelle a disparu', { timeout: 90000 }, async () => {
  const s = setup()
  fs.mkdirSync(s.work)
  assert.match(script(s), /Ancienne version remise/)
  assert.equal(s.read(), 'ancienne')
})
