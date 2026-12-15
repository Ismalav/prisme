// Coffre chiffré. Une clé aléatoire chiffre les données (AES-256-GCM) ;
// cette clé est elle-même chiffrée par le mot de passe maître (scrypt).
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const KDF = { N: 2 ** 17, r: 8, p: 1 }

function seal(key, buf) {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', key, iv)
  const ct = Buffer.concat([c.update(buf), c.final()])
  return { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), ct: ct.toString('base64') }
}
function open(key, box) {
  const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(box.iv, 'base64'), { authTagLength: 16 })
  d.setAuthTag(Buffer.from(box.tag, 'base64'))
  return Buffer.concat([d.update(Buffer.from(box.ct, 'base64')), d.final()])
}
function derive(password, kdf) {
  const { N, r, p } = kdf
  // Bornes : un fichier restauré ne doit pas pouvoir faire exploser la mémoire.
  if (!(N >= 2 ** 14 && N <= 2 ** 20 && r >= 1 && r <= 16 && p >= 1 && p <= 4)) throw new Error('CORRUPT')
  return new Promise((ok, ko) =>
    crypto.scrypt(password.normalize('NFKC'), Buffer.from(kdf.salt, 'base64'), 32,
      { N, r, p, maxmem: 256 * N * r }, (e, k) => (e ? ko(e) : ok(k))))
}
function writeAtomic(file, text) {
  const tmp = file + '.tmp'
  const fd = fs.openSync(tmp, 'w')
  try { fs.writeSync(fd, text); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
  fs.renameSync(tmp, file)
}

class Vault {
  constructor(dir) {
    this.dir = dir
    this.file = path.join(dir, 'scene.dat')
    this.backups = path.join(dir, 'archives')
    fs.mkdirSync(this.backups, { recursive: true })
    this.key = null
  }
  exists() { return fs.existsSync(this.file) }

  static read(file) {
    let j
    try { j = JSON.parse(fs.readFileSync(file, 'utf8')) } catch { throw new Error('CORRUPT') }
    if (!j || j.v !== 1 || !j.kdf?.salt || !j.wrap?.ct || !j.data?.ct) throw new Error('CORRUPT')
    return j
  }

  async #wrap(password, key) {
    const kdf = { ...KDF, salt: crypto.randomBytes(16).toString('base64') }
    return { kdf, wrap: seal(await derive(password, kdf), key) }
  }
  async create(password, data) {
    if (this.exists()) throw new Error('EXISTS')
    const key = crypto.randomBytes(32)
    const head = await this.#wrap(password, key)
    writeAtomic(this.file, JSON.stringify({ v: 1, ...head, data: seal(key, Buffer.from(JSON.stringify(data))) }))
    this.key = key
    return data
  }
  // Clé du coffre enfermée par le code. Un code court se devine par essais : le
  // résultat doit toujours être rechiffré par Windows avant d'aller sur le disque.
  async sealWithCode(code) {
    if (!this.key) throw new Error('LOCKED')
    return this.#wrap(code, this.key)
  }
  async openWithCode(head, code) {
    const k = await derive(code, head.kdf)
    let key
    try { key = open(k, head.wrap) } catch { throw new Error('BAD_CODE') }
    return this.unlockWithKey(key)
  }
  async #keyFrom(password) {
    const j = Vault.read(this.file)
    const k = await derive(password, j.kdf)
    try { return open(k, j.wrap) } catch { throw new Error('BAD_PASSWORD') }
  }
  async unlock(password) { return this.unlockWithKey(await this.#keyFrom(password)) }
  unlockWithKey(key) {
    const j = Vault.read(this.file)
    let data
    try { data = JSON.parse(open(key, j.data).toString('utf8')) } catch { throw new Error('CORRUPT') }
    this.key = key
    return data
  }
  lock() { this.key?.fill(0); this.key = null }

  save(data) {
    if (!this.key) throw new Error('LOCKED')
    if (!Array.isArray(data?.accounts)) throw new Error('INVALID')
    const j = Vault.read(this.file)
    this.#dailyBackup()
    j.data = seal(this.key, Buffer.from(JSON.stringify(data)))
    writeAtomic(this.file, JSON.stringify(j))
  }
  async changePassword(oldPw, newPw) {
    const key = await this.#keyFrom(oldPw)
    const head = await this.#wrap(newPw, key)
    writeAtomic(this.file, JSON.stringify({ ...Vault.read(this.file), ...head }))
  }

  // Une copie (chiffrée) par jour d'utilisation, les 30 dernières sont gardées.
  #dailyBackup() {
    const day = new Date().toLocaleDateString('sv')
    const dest = path.join(this.backups, `${day}.dat`)
    if (fs.existsSync(dest)) return
    fs.copyFileSync(this.file, dest)
    const olds = fs.readdirSync(this.backups).filter(f => /^\d{4}-\d\d-\d\d\.dat$/.test(f)).sort()
    for (const f of olds.slice(0, -30)) fs.unlinkSync(path.join(this.backups, f))
  }
  // La copie emportée ailleurs a son propre mot de passe ; le coffre du PC ne change pas.
  async exportTo(dest, password) {
    if (!this.key) throw new Error('LOCKED')
    const j = Vault.read(this.file)
    writeAtomic(dest, JSON.stringify({ ...j, ...await this.#wrap(password, this.key) }))
  }
  // Vérifie qu'une sauvegarde s'ouvre AVANT de remplacer quoi que ce soit.
  async keyOf(src, password) {
    const j = Vault.read(src)
    let key = this.key && Buffer.from(this.key)
    if (password != null) {
      try { key = open(await derive(password, j.kdf), j.wrap) } catch { throw new Error('BAD_PASSWORD') }
    }
    try { JSON.parse(open(key, j.data).toString('utf8')); return key } catch { return null }
  }
  restoreFrom(src) {
    const text = JSON.stringify(Vault.read(src))
    if (this.exists()) fs.copyFileSync(this.file, path.join(this.backups, `avant-${Date.now()}.dat`))
    writeAtomic(this.file, text)
    this.lock()
  }
}
module.exports = { Vault }
