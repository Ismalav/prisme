'use strict'
const { GAMES, canonGame, clean, fold, parseAccounts } = Parser
const STATUS = {
  available: ['Disponible', '#4fd675'], unavailable: ['Pas dispo', '#aab4c5'], given: ['Donné', '#5cb0ff'],
  banned: ['Banni', '#ff6259'], dead: ['Ne marche plus', '#ff9d42'], check: ['À vérifier', '#ffd84d'],
}
const ERR = {
  BAD_PASSWORD: 'Ce n’est pas le bon mot de passe.',
  CORRUPT: 'Ce fichier est abîmé ou n’est pas une sauvegarde Prisme. Restaure une sauvegarde.',
  SHORT: 'Il faut au moins 8 caractères.', BAD_CODE: 'Mauvais code.', WAIT: 'Trop d’essais. Attends 30 secondes.',
  INVALID: 'Il faut au moins 6 caractères.', LOCKED: 'Le coffre est verrouillé.',
  NO_SAFE_STORAGE: 'Windows ne permet pas l’ouverture automatique sur ce PC.',
  UPDATE_OFFLINE: 'Impossible de joindre GitHub. Vérifie ta connexion et réessaie.',
  UPDATE_BAD: 'Le fichier reçu est incomplet ou abîmé, il n’a pas été installé. Réessaie.',
  UPDATE_DISK: 'Il n’y a plus assez de place sur le disque.', UPDATE_FILES: 'Windows bloque un fichier de Prisme. Redémarre le PC et réessaie.',
  BAD_IMAGE: 'Cette image ne peut pas être lue. Essaie un JPG ou un PNG.',
}
const ICON = {
  key: '<circle cx="8" cy="15" r="4.5"/><path d="M11.2 11.8 20 3m-4 4 3 3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4.400 3.600-7 8-7s7.400 2.600 8 7"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v6a3 3 0 0 0 3 3h1"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7"/>',
  eye: '<path d="M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  star: '<path d="m12 3.500 2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8Z"/>',
  all: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  paste: '<path d="M12 3v11m-4-4 4 4 4-4"/><path d="M5 15v3a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-3"/>',
  gear: '<path d="M4 7h9m5 0h2M4 17h2m5 0h9"/><circle cx="15.500" cy="7" r="2.500"/><circle cx="8.500" cy="17" r="2.500"/>',
  home: '<path d="M4 11.500 12 4.500l8 7V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/>',
  arrow: '<path d="M7 17 17 7M9 7h8v8"/>',
  screen: '<rect x="3" y="4.500" width="18" height="12" rx="2.500"/><path d="M8.500 20h7"/>',
  back: '<path d="M9 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-6-6Zm3 3.500 5 5m0-5-5 5"/>',
  down: '<path d="m6 9.500 6 6 6-6"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  hole: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500v5m0 3.500v.1"/>',
}

const $ = s => document.querySelector(s)
function h(tag, props, ...kids) {
  const e = document.createElement(tag)
  if (tag === 'button') e.type = 'button'
  for (const [k, v] of Object.entries(props || {})) {
    if (v === false || v == null) continue
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v)
    else if (k === 'c') e.style.setProperty('--c', v)
    else if (k === 'cls') e.className = v
    else if (k in e && k !== 'list') e[k] = v
    else e.setAttribute(k, v)
  }
  e.append(...kids.flat(9).filter(x => x != null && x !== false))
  return e
}
function icon(n) {
  const t = document.createElement('template')
  t.innerHTML = `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`
  return t.content.firstChild
}
async function call(name, ...args) {
  const r = await prisme.call(name, ...args)
  if (r.error) throw new Error(ERR[r.error] || `Ça n’a pas marché (${r.error}).`)
  return r.ok
}

let db = null, settings = {}, filter = { kind: 'all' }, query = '', selected = null, editing = null
const revealed = new Set()
const accounts = () => db.accounts
const find = id => accounts().find(a => a.id === id)
const title = a => a.name || a.login || a.email || 'Compte sans nom'
const incomplete = a => !a.password || !(a.login || a.email)
const today = () => new Date().toLocaleDateString('sv')
const day = d => new Date(d.length === 10 ? d + 'T12:00' : d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
const banOver = a => a.status === 'banned' && a.banUntil && a.banUntil <= today()

let toastTimer
function toast(text, action, fn) {
  const t = $('#toast')
  t.replaceChildren(text, ...(action ? [h('button', { onclick: () => { t.classList.remove('on'); fn() } }, action)] : []))
  // Un <dialog> ouvert passe devant tout : le message doit être dedans pour se voir.
  ;($('dialog[open]') || document.body).append(t)
  t.classList.add('on')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => t.classList.remove('on'), action ? 7000 : 2600)
}
const attempt = fn => async (...a) => { try { return await fn(...a) } catch (e) { toast(e.message) } }
async function save() {
  try { await call('save', db); return true } catch (e) { toast('Pas enregistré. ' + e.message); return false }
}
async function copy(value, label) {
  try { await call('copy', clean(value)); toast(`${label} : copié`); return true } catch (e) { toast(e.message); return false }
}
const log = (a, text, old) => { (a.history ||= []).unshift({ at: new Date().toISOString(), text, ...(old ? { old } : {}) }) }

/* ---------- Ouverture ---------- */
let code = false // 'pin', 'text', ou false si l'app s'ouvre directement
// Pavé de 4 chiffres, à la souris ou au clavier. onFull(code) lève une erreur si le code est refusé.
function keypad(onFull) {
  let typed = '', busy = false
  const dots = h('div', { cls: 'pins', role: 'status', 'aria-label': 'Chiffres saisis' }, [0, 1, 2, 3].map(() => h('i')))
  const msg = h('p', { cls: 'err', role: 'alert' })
  const paint = () => { [...dots.children].forEach((d, i) => d.classList.toggle('on', i < typed.length)); dots.setAttribute('aria-label', `${typed.length} chiffres sur 4`) }
  const press = async k => {
    if (busy) return
    if (k === 'back') { typed = typed.slice(0, -1); return paint() }
    msg.textContent = ''
    typed += k
    paint()
    if (typed.length < 4) return
    busy = true
    dots.classList.add('busy')
    try { await onFull(typed) } catch (e) {
      msg.textContent = e.message
      dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake')
    }
    dots.classList.remove('busy')
    typed = ''; busy = false; paint()
  }
  const flash = k => { const b = el.querySelector(`[data-n="${k}"]`); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 140) }
  const key = k => h('button', { 'data-n': k, onclick: () => press(k), 'aria-label': k === 'back' ? 'Effacer' : k }, k === 'back' ? icon('back') : k)
  const el = h('div', { cls: 'keypad' }, dots, msg, h('div', { cls: 'keys' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(key), h('span'), key('0'), key('back')))
  const onKey = e => {
    if (!el.isConnected) return removeEventListener('keydown', onKey)
    const k = /^[0-9]$/.test(e.key) ? e.key : e.key === 'Backspace' ? 'back' : null
    if (!k || e.ctrlKey || e.altKey || e.repeat) return
    e.preventDefault(); flash(k); press(k)
  }
  addEventListener('keydown', onKey)
  return el
}
// Choix d'un code : 4 chiffres au pavé, ou un vrai mot de passe. onDone(valeur, type) l'enregistre.
function codeChooser(onDone) {
  const box = h('div', { cls: 'chooser' })
  const pin = () => {
    let first = null
    const text = h('p', {}, 'Choisis 4 chiffres. Ils seront demandés à chaque ouverture.')
    box.replaceChildren(text, keypad(async c => {
      if (!first) { first = c; text.textContent = 'Encore une fois pour confirmer.'; return }
      if (c !== first) { first = null; text.textContent = 'Choisis 4 chiffres.'; throw new Error('Les deux codes sont différents.') }
      await onDone(c, 'pin')
    }), h('button', { cls: 'link', onclick: word }, 'Utiliser un mot de passe, plus solide'))
  }
  const word = () => {
    const one = h('input', { type: 'password', placeholder: 'Mot de passe', 'aria-label': 'Mot de passe' })
    const two = h('input', { type: 'password', placeholder: 'Encore une fois', 'aria-label': 'Confirmer le mot de passe' })
    const err = h('p', { cls: 'err', role: 'alert' })
    box.replaceChildren(h('p', {}, 'Au moins 8 caractères. Il sera demandé à chaque ouverture.'), h('form', { cls: 'word', onsubmit: async e => {
      e.preventDefault()
      if (one.value.length < 8) return void (err.textContent = ERR.SHORT)
      if (one.value !== two.value) return void (err.textContent = 'Les deux mots de passe sont différents.')
      try { await onDone(one.value, 'text') } catch (x) { err.textContent = x.message }
    } }, one, two, err, h('button', { cls: 'btn go', type: 'submit' }, 'Valider')), h('button', { cls: 'link', onclick: pin }, 'Utiliser 4 chiffres'))
    one.focus()
  }
  pin()
  return box
}
function gate(...kids) { $('#root').replaceChildren(glass(h('div', { id: 'lock' }, h('div', { cls: 'pad glass' }, ...kids)))) }
const FORGET = 'Si tu l’oublies, personne ne peut rouvrir tes comptes.'
// Première ouverture.
function setupScreen() {
  gate(h('h1', {}, 'Bienvenue'), codeChooser(async (c, kind) => { const data = await call('create', c, kind); code = kind; start(data) }),
    h('p', { cls: 'tiny' }, FORGET), h('button', { cls: 'link', onclick: restoreBackup }, 'J’ai déjà une sauvegarde'))
}
// Après une restauration : l'ancien code ne vaut plus, on en choisit un nouveau.
function newCodeScreen(data) {
  gate(h('h1', {}, 'Nouveau code'), codeChooser(async (c, kind) => { await call('setCode', c, kind); code = kind; start(data); toast('Sauvegarde restaurée') }), h('p', { cls: 'tiny' }, FORGET))
}
function lockScreen() {
  if (code === 'pin') return gate(h('h1', {}, 'Prisme'), keypad(async c => start(await call('unlock', c))))
  if (code === 'text') {
    const pw = h('input', { type: 'password', placeholder: 'Mot de passe', 'aria-label': 'Mot de passe' })
    const err = h('p', { cls: 'err', role: 'alert' })
    gate(h('h1', {}, 'Prisme'), h('form', { cls: 'word', onsubmit: async e => {
      e.preventDefault(); err.textContent = ''
      try { start(await call('unlock', pw.value)) } catch (x) { err.textContent = x.message; pw.select() }
    } }, pw, err, h('button', { cls: 'btn go', type: 'submit' }, 'Ouvrir')))
    return pw.focus()
  }
  gate(h('h1', {}, 'Prisme'), h('p', {}, 'Windows ne peut pas ouvrir ces données, sans doute parce qu’elles viennent d’un autre PC. Restaure une sauvegarde.'),
    h('button', { cls: 'btn go', onclick: restoreBackup }, 'Restaurer une sauvegarde'))
}

/* ---------- App ---------- */
let view = 'home', tab = 'all', picture = null
// Le bandeau étroit a sa propre taille d'image, sinon les reflets fins crénèlent.
const glass = el => { el.style.backgroundImage = `url("${picture || (el.classList.contains('banner') ? 'verre-petit.jpg' : 'verre.jpg')}")`; return el }
function logo(game) {
  const d = LOGOS[game]
  if (!d) return h('span', { cls: 'mono', 'aria-hidden': 'true' }, (game || '?').trim()[0].toUpperCase())
  const t = document.createElement('template')
  t.innerHTML = `<svg class="logo" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${d}"/></svg>`
  return t.content.firstChild
}
const tile = game => h('span', { cls: 'tile' }, logo(game))
const pill = (label, name, fn, main) => h('button', { cls: 'btn pill' + (main ? ' go' : ''), onclick: fn }, label, h('span', { cls: 'cap' }, icon(name)))
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`

function start(data) {
  db = data
  const search = h('input', { type: 'search', id: 'q', placeholder: 'Rechercher', 'aria-label': 'Rechercher un compte', oninput: e => { query = e.target.value; renderList() } })
  $('#root').replaceChildren(h('div', { id: 'app' },
    h('nav', { id: 'side' }),
    h('section', { id: 'list', 'aria-label': 'Comptes' },
      h('div', { cls: 'search' }, icon('search'), search,
        h('button', { cls: 'round go', title: 'Ajouter un compte (Ctrl+N)', 'aria-label': 'Ajouter un compte', onclick: () => edit(null) }, icon('plus'))),
      h('div', { cls: 'tabs' }), h('div', { id: 'rows' })),
    h('section', { id: 'detail', 'aria-label': 'Contenu' })))
  render(); enter()
}
function render() { renderSide(); renderList(); renderDetail() }
function enter() {
  const d = $('#detail')
  d.scrollTop = 0
  d.classList.remove('enter'); void d.offsetWidth; d.classList.add('enter')
}
function showAll() { view = 'list'; filter = { kind: 'all' }; tab = 'all'; query = ''; $('#q').value = '' }

const matches = { all: () => true, missing: incomplete, game: (a, v) => a.game === v }
const TABS = {
  all: ['Tous', () => true], available: ['Dispo', a => a.status === 'available'], given: ['Donnés', a => a.status === 'given'],
  banned: ['Bannis', a => a.status === 'banned'], other: ['Autres', a => ['unavailable', 'dead', 'check'].includes(a.status)],
}
const scoped = () => accounts().filter(a => matches[filter.kind](a, filter.value))
function visible() {
  const words = fold(query).split(/\s+/).filter(Boolean)
  return scoped().filter(a => {
    if (!TABS[tab][1](a)) return false
    const alias = GAMES.find(g => g.name === a.game)?.alias || []
    const hay = fold([a.name, a.login, a.email, a.game, ...alias, a.region, a.rank, a.givenTo, a.notes, STATUS[a.status][0]].join(' '))
    return words.every(w => hay.includes(w))
  }).sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || a.game.localeCompare(b.game) || title(a).localeCompare(title(b), 'fr', { numeric: true }))
}
// Un formulaire commencé n'est jamais perdu en cliquant ailleurs.
function blocked() {
  if (!editing?.dirty) { editing = null; return false }
  toast('Modifications pas enregistrées', 'Abandonner', () => { editing = null; if (db) { if (!find(selected)) selected = visible()[0]?.id || null; renderDetail() } })
  return true
}
function goHome() { if (blocked()) return; view = 'home'; selected = null; render(); enter() }
function goTo(kind, value, which = 'all') {
  if (blocked()) return
  view = 'list'; filter = { kind, value }; tab = which; query = ''; $('#q').value = ''
  $('#rows').scrollTop = 0
  selected = visible()[0]?.id || null
  revealed.clear(); render(); enter()
}

// Montrer ou cacher l'app dans les partages d'écran et les captures.
const setSharing = attempt(async visible => {
  settings = await call('setSettings', { hideFromCapture: !visible })
  renderSide()
  toast(visible ? 'Visible en partage d’écran' : 'Cachée en partage d’écran')
})
function shareButton() {
  const on = !settings.hideFromCapture
  return h('button', { cls: 'nav share' + (on ? ' live' : ''), 'aria-pressed': String(on), title: on ? 'Cliquer pour cacher l’app dans les partages d’écran' : 'Cliquer pour montrer l’app dans les partages d’écran', onclick: () => setSharing(!on) },
    icon('screen'), h('span', { cls: 't' }, 'En partage'), h('span', { cls: 'n' }, on ? 'visible' : 'caché'))
}
function renderSide() {
  $('#app').classList.toggle('split', view === 'list')
  const nav = (on, lead, label, n, fn) => h('button', { cls: 'nav' + (on ? ' on' : ''), 'aria-current': on ? 'page' : null, onclick: fn }, lead, h('span', { cls: 't' }, label), n != null && h('span', { cls: 'n' }, String(n)))
  const at = (kind, value) => view === 'list' && filter.kind === kind && filter.value === value
  const games = [...new Set(accounts().map(a => a.game))].sort((a, b) => a.localeCompare(b))
  const miss = accounts().filter(incomplete).length
  const top = $('#side .scroll')?.scrollTop || 0
  $('#side').replaceChildren(
    h('div', { cls: 'brand' }, 'Prisme'),
    h('div', { cls: 'scroll' },
      nav(view === 'home', icon('home'), 'Accueil', null, goHome),
      accounts().length > 0 && nav(at('all'), icon('all'), 'Tous les comptes', accounts().length, () => goTo('all')),
      miss > 0 && nav(at('missing'), icon('hole'), 'À compléter', miss, () => goTo('missing')),
      h('div', { cls: 'gap' }),
      games.map(g => nav(at('game', g), logo(g), g || 'Sans jeu', accounts().filter(a => a.game === g).length, () => goTo('game', g)))),
    h('div', {},
      shareButton(),
      nav(false, icon('paste'), 'Importer de Discord', null, importSheet),
      nav(false, icon('gear'), 'Réglages', null, settingsSheet)))
  $('#side .scroll').scrollTop = top
}

function statusLine(a) {
  if (a.status === 'given') return a.givenTo ? `Donné à ${a.givenTo}` : 'Donné'
  if (banOver(a)) return 'Ban terminé, à vérifier'
  if (a.status === 'banned' && a.banUntil) return `Banni jusqu’au ${day(a.banUntil)}`
  return STATUS[a.status][0]
}
function renderList() {
  const pool = scoped()
  $('.tabs').replaceChildren(...Object.entries(TABS).filter(([k, [, f]]) => k === 'all' || k === tab || pool.some(f)).map(([k, [l]]) =>
    h('button', { cls: tab === k ? 'on' : '', 'aria-pressed': String(tab === k), onclick: () => { tab = k; renderList() } }, l)))
  const rows = $('#rows'), top = rows.scrollTop, list = visible()
  if (!list.length) {
    rows.replaceChildren(h('div', { cls: 'empty' }, h('p', {}, query ? `Rien ne correspond à « ${query} ».` : 'Aucun compte ici.'),
      h('button', { cls: 'btn', onclick: () => goTo('all') }, 'Voir tous les comptes')))
    return
  }
  rows.replaceChildren(...list.map(a => {
    const who = a.login || a.email
    const sub = a.status !== 'available' ? statusLine(a) : [who !== title(a) && who, a.rank].filter(Boolean).join(', ') || a.game || 'Sans jeu'
    const quick = (name, label, value) => h('button', { cls: 'round', title: `Copier ${label}`, 'aria-label': `Copier ${label} de ${title(a)}`, onclick: () => copy(value, name === 'key' ? 'Mot de passe' : 'Identifiant') }, icon(name))
    return h('div', { cls: 'row' + (a.id === selected ? ' on' : '') + (['banned', 'dead'].includes(a.status) ? ' off' : '') },
      h('button', { cls: 'main', onclick: () => select(a.id) }, tile(a.game), h('span', { cls: 'who' }, h('b', {}, title(a)), h('small', {}, sub))),
      h('div', { cls: 'quick' }, who && quick('user', 'l’identifiant', who), a.password && quick('key', 'le mot de passe', a.password)))
  }))
  rows.scrollTop = top
}
function select(id) {
  if (blocked()) return
  if (view !== 'list') showAll()
  selected = id
  revealed.clear()
  render(); enter()
}

/* ---------- Accueil ---------- */
const IRIS = ['#6f7bf7', '#8fd6f0', '#c3b4f4', '#f2aecb', '#f7a9b8', '#ffab7a']
function renderHome(box) {
  const all = accounts()
  if (!all.length) {
    box.replaceChildren(glass(h('div', { cls: 'hero welcome' }, h('h1', {}, 'Tous tes comptes, enfin rangés.'),
      h('p', {}, 'Copie tes messages Discord et colle-les ici. Les identifiants, mots de passe et mails se trient tout seuls.'),
      h('div', { cls: 'acts' }, pill('Importer de Discord', 'paste', importSheet, true), pill('Ajouter à la main', 'plus', () => edit(null))))))
    return
  }
  const is = k => all.filter(a => a.status === k)
  const free = is('available').length, given = is('given'), banned = is('banned')
  const over = all.filter(banOver), todo = all.filter(a => incomplete(a) && a.status !== 'dead')
  const next = over[0] || todo[0]
  const people = [...new Set(given.map(a => a.givenTo).filter(Boolean))]
  const unban = banned.map(a => a.banUntil).filter(d => d && d > today()).sort()[0]
  const games = [...new Set(all.map(a => a.game))].map(g => { const l = all.filter(a => a.game === g); return { g, n: l.length, ok: l.filter(a => a.status === 'available').length } }).sort((a, b) => b.n - a.n || a.g.localeCompare(b.g))
  const bars = Math.min(all.length, 8), lit = free && Math.max(1, Math.round(free / all.length * bars))
  const card = next
    ? [h('div', { cls: 'iris' }, over.length ? 'Ban terminé' : 'À compléter'), h('h2', {}, title(next)),
      h('p', {}, over.length ? 'Vérifie s’il remarche' : next.login || next.email ? 'Il manque le mot de passe' : 'Il manque l’identifiant'),
      over.length ? pill('Ouvrir', 'arrow', () => select(next.id), true) : pill('Compléter', 'arrow', () => { select(next.id); edit(next.id, next.login || next.email ? 'password' : 'login') }, true)]
    : [h('div', { cls: 'iris' }, 'Tout est rangé'), h('h2', {}, plural(all.length, 'compte', 'comptes')), h('p', {}, 'Aucune info ne manque'), pill('Ajouter un compte', 'plus', () => edit(null), true)]
  const stat = (label, n, text, which) => h('button', { cls: 'card stat', onclick: () => goTo('all', undefined, n ? which : 'all') }, h('p', {}, label), h('strong', {}, String(n)), h('small', {}, text))
  box.replaceChildren(
    h('div', { cls: 'head' }, h('div', { cls: 'who' }, h('p', {}, new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase())), h('h1', {}, 'Tes comptes')),
      pill('Ajouter', 'plus', () => edit(null))),
    h('div', { cls: 'top' },
      glass(h('div', { cls: 'hero' },
        h('div', { cls: 'say' }, h('p', {}, 'Disponibles'), h('div', { cls: 'big' }, String(free), h('i', {}, '/' + all.length)),
          h('div', { cls: 'meter' }, Array.from({ length: bars }, (_, i) => h('i', { cls: i < lit ? 'on' : '', c: IRIS[Math.floor(i / bars * IRIS.length)] })))),
        h('div', { cls: 'float glass' }, card))),
      h('div', { cls: 'stack' },
        stat('Donnés', given.length, people.length ? `à ${people.join(', ')}` : given.length ? 'On ne sait pas à qui' : 'Aucun pour l’instant', 'given'),
        stat('Bannis', banned.length, over.length ? `${plural(over.length, 'ban terminé', 'bans terminés')}` : unban ? `Prochain retour le ${day(unban)}` : banned.length ? 'Sans date de fin' : 'Aucun, tant mieux', 'banned'))),
    h('div', { cls: 'games' }, games.map(({ g, n, ok }) => h('button', { cls: 'card game', onclick: () => goTo('game', g) }, logo(g), h('b', {}, g || 'Sans jeu'), h('small', {}, `${ok} dispo sur ${n}`)))))
}

/* ---------- Fiche ---------- */
function cred(a, key, label, value, secret) {
  if (!value) return h('div', { cls: 'card cred none' }, h('button', { cls: 'main', onclick: () => edit(a.id, key) }, h('span', { cls: 'k' }, label), h('span', { cls: 'v' }, h('span', {}, 'Manquant'), h('span', { cls: 'round' }, icon('plus')))))
  const shown = !secret || revealed.has(key)
  const cap = h('span', { cls: 'round go' }, icon('copy'))
  return h('div', { cls: 'card cred' },
    h('button', { cls: 'main', title: 'Cliquer pour copier', 'aria-label': `Copier : ${label}`, onclick: async () => {
      if (!await copy(value, label)) return
      cap.replaceChildren(icon('check'))
      setTimeout(() => cap.replaceChildren(icon('copy')), 1600)
    } }, h('span', { cls: 'k' }, label), h('span', { cls: 'v' }, h('span', { cls: !shown ? 'dots' : secret ? 'code' : '' }, shown ? value : '••••••••'), cap)),
    secret && h('button', { cls: 'eye', title: shown ? 'Masquer' : 'Afficher', 'aria-label': `${shown ? 'Masquer' : 'Afficher'} : ${label}`,
      onclick: () => { shown ? revealed.delete(key) : revealed.add(key); renderDetail() } }, icon('eye')))
}
function statusMenu(a, from) {
  const m = h('div', { cls: 'menu', popover: 'auto', ontoggle: e => { if (e.newState === 'closed') m.remove() } }, Object.entries(STATUS).map(([k, [l]]) =>
    h('button', { onclick: () => { m.hidePopover(); setStatus(a, k) } }, l, a.status === k && icon('check'))))
  document.body.append(m)
  const r = from.getBoundingClientRect()
  m.style.left = Math.max(8, r.right - 224) + 'px'
  m.style.top = r.bottom + 8 + 'px'
  m.showPopover()
}
function renderDetail() {
  const box = $('#detail')
  if (editing) return renderForm(box)
  if (view === 'home') return renderHome(box)
  const a = find(selected)
  if (!a) return void box.replaceChildren(h('div', { cls: 'empty' }, h('p', {}, 'Choisis un compte dans la liste.')))
  const top = box.scrollTop
  const star = h('button', { cls: 'round glass', title: a.fav ? 'Retirer des favoris' : 'Mettre en favori', 'aria-label': 'Favori', 'aria-pressed': String(!!a.fav), onclick: () => { a.fav = !a.fav; save(); render() } }, icon('star'))
  if (a.fav) star.firstChild.style.fill = 'currentColor'
  const note = a.status === 'given' ? statusLine(a) + (a.givenAt ? `, le ${day(a.givenAt)}` : '')
    : banOver(a) ? `Ban terminé le ${day(a.banUntil)}, vérifie s’il remarche`
      : a.status === 'banned' ? (a.banUntil ? statusLine(a) : 'Banni, sans date de fin') : a.game || 'Sans jeu'
  const facts = [a.name && a.name !== title(a) && ['Pseudo en jeu', a.name], a.rank && ['Rang', a.rank], a.region && ['Région', a.region]].filter(Boolean)
  const banner = glass(h('div', { cls: 'hero banner' },
    h('div', { cls: 'line' }, logo(a.game), h('span', { cls: 'push' }), star, h('button', { cls: 'btn glass', onclick: () => edit(a.id) }, 'Modifier'),
      h('button', { cls: 'btn go', style: 'min-height:38px', 'aria-haspopup': 'menu', title: 'Changer l’état', onclick: e => statusMenu(a, e.currentTarget) }, STATUS[a.status][0], icon('down'))),
    h('div', {}, h('h1', {}, title(a)), h('p', {}, note))))
  // Un cadrage différent par compte, toujours le même pour un compte donné.
  banner.style.backgroundPosition = `center ${[...a.id].reduce((n, c) => (n * 7 + c.charCodeAt(0)) % 101, 0)}%`
  const parts = [
    banner,
    h('div', { cls: 'creds' },
      a.login || !a.email ? cred(a, 'login', 'Identifiant', a.login) : cred(a, 'email', 'Mail', a.email),
      cred(a, 'password', 'Mot de passe', a.password, true),
      a.login && a.email && cred(a, 'email', 'Mail', a.email),
      (a.emailPassword || a.login && a.email) && cred(a, 'emailPassword', 'Mot de passe du mail', a.emailPassword, true),
      (a.extra || []).map((x, i) => cred(a, 'x' + i, x.label || 'Info', x.value, x.secret))),
    (facts.length > 0 || a.notes) && h('dl', { cls: 'card facts' }, facts.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))), a.notes && h('div', { cls: 'all' }, h('dt', {}, 'Notes'), h('dd', {}, a.notes))),
    h('div', { cls: 'quiet' }, h('button', { title: 'Copie toutes les infos, prêtes à envoyer', onclick: () => copyAll(a) }, 'Tout copier'), h('button', { cls: 'bad', onclick: () => remove(a) }, 'Supprimer')),
    a.history?.length > 0 && h('div', { cls: 'hist' }, a.history.map(x => h('div', {}, h('time', {}, day(x.at)), h('span', {}, x.text), x.old && h('button', { cls: 'link', onclick: () => copy(x.old, 'Ancien mot de passe') }, 'Copier l’ancien')))),
  ]
  box.replaceChildren(...parts.filter(Boolean))
  box.scrollTop = top
}
function copyAll(a) {
  const l = [
    a.game, a.name && a.name !== a.login && `Pseudo : ${a.name}`, a.login && `Identifiant : ${a.login}`, a.password && `Mot de passe : ${a.password}`,
    a.email && `Mail : ${a.email}`, a.emailPassword && `Mot de passe du mail : ${a.emailPassword}`,
    ...(a.extra || []).map(x => `${x.label || 'Info'} : ${x.value}`), a.region && `Région : ${a.region}`,
  ]
  return copy(l.filter(Boolean).join('\n'), 'Compte entier')
}
function remove(a) {
  const i = accounts().indexOf(a)
  accounts().splice(i, 1)
  selected = visible()[0]?.id || null
  if (!accounts().length) view = 'home'
  save(); render()
  toast(`${title(a)} supprimé`, 'Annuler', () => {
    accounts().splice(i, 0, a)
    if (!editing) { if (view !== 'list') showAll(); selected = a.id }
    save(); render()
  })
}

/* ---------- État ---------- */
function setStatus(a, k) {
  if (k === 'given' || k === 'banned') return statusSheet(a, k)
  if (a.status !== k) applyStatus(a, k)
}
function applyStatus(a, k, more = {}) {
  a.status = k
  a.givenTo = more.givenTo || ''
  a.givenAt = more.givenAt || ''
  a.banUntil = more.banUntil || ''
  log(a, statusLine(a))
  save(); render()
}
function sheet(name, wide, ...kids) {
  const close = () => { if (d.contains($('#toast'))) document.body.append($('#toast')); d.remove() }
  const d = h('dialog', { cls: wide ? 'wide' : '', 'aria-label': name, onclose: close }, h('h2', {}, name), ...kids)
  document.body.append(d)
  d.showModal()
  return d
}
let uid = 0
function input(label, props, ...after) {
  const id = 'f' + ++uid
  const el = h(props.rows ? 'textarea' : 'input', { id, autocomplete: 'off', ...props })
  const r = h('div', { cls: 'in' + (props.rows ? ' top' : '') }, h('label', { htmlFor: id }, label), el, ...after)
  r.el = el
  return r
}
function statusSheet(a, k) {
  const given = k === 'given'
  const people = [...new Set(accounts().map(x => x.givenTo).filter(Boolean))]
  const who = given && input('À qui', { value: a.givenTo || '', placeholder: 'Un pote, un pseudo…', list: 'people' })
  const date = input(given ? 'Le' : 'Jusqu’au', { type: 'date', value: given ? a.givenAt || today() : a.banUntil || '' })
  const submit = e => {
    e.preventDefault()
    d.close()
    applyStatus(a, k, given ? { givenTo: clean(who.el.value), givenAt: date.el.value } : { banUntil: date.el.value })
  }
  const d = sheet(given ? 'Compte donné' : 'Compte banni', false, h('form', { onsubmit: submit },
    !given && h('p', {}, 'Laisse la date vide si le ban est définitif ou si tu ne sais pas.'),
    h('div', { cls: 'box' }, who, date),
    given && h('datalist', { id: 'people' }, people.map(p => h('option', { value: p }))),
    h('div', { cls: 'end' }, h('button', { cls: 'btn', onclick: () => d.close() }, 'Annuler'), h('button', { cls: 'btn go', type: 'submit' }, given ? 'Marquer donné' : 'Marquer banni'))))
  ;(given ? who : date).el.focus()
}

/* ---------- Ajouter / modifier ---------- */
const FIELDS = ['game', 'name', 'login', 'password', 'email', 'emailPassword', 'region', 'rank', 'notes']
function edit(id, focus) {
  if (blocked()) return
  const a = id && find(id)
  const draft = a ? structuredClone(a) : { ...Object.fromEntries(FIELDS.map(k => [k, ''])), status: 'available' }
  if (!a && view === 'list' && filter.kind === 'game') draft.game = filter.value
  if (view !== 'list') { showAll(); selected = null }
  draft.extra ||= []
  editing = { id, dirty: false, focus: focus || (id ? 'login' : 'game'), draft }
  render(); enter()
  const el = $(`#detail [data-k="${focus || (id ? 'login' : 'game')}"]`)
  el?.focus()
}
function generate() {
  const set = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!?@#%+=-'
  let s = ''
  while (s.length < 18) {
    const n = crypto.getRandomValues(new Uint8Array(1))[0]
    if (n < 256 - (256 % set.length)) s += set[n % set.length]
  }
  return s
}
const gameOptions = id => h('datalist', { id }, [...new Set([...accounts().map(a => a.game), ...GAMES.map(g => g.name)])].filter(Boolean).map(g => h('option', { value: g })))
function renderForm(box) {
  const { draft: d, id } = editing
  const dirty = () => { if (editing) editing.dirty = true }
  const bind = (k, more = {}) => ({ value: d[k] || '', spellcheck: false, oninput: e => { d[k] = e.target.value; dirty() }, 'data-k': k, ...more })
  const onGame = e => {
    d.game = e.target.value = canonGame(e.target.value)
  }
  const pw = input('Mot de passe', bind('password'), h('button', { cls: 'btn small', onclick: () => { d.password = pw.el.value = generate(); dirty() } }, 'Générer'))
  const redraw = () => { dirty(); renderForm(box) }
  const extra = (x, i) => h('div', { cls: 'in' },
    h('input', { cls: 'name', value: x.label, placeholder: 'Nom', 'aria-label': 'Nom de l’info', oninput: e => { x.label = e.target.value; dirty() } }),
    h('input', { value: x.value, placeholder: 'Valeur', 'aria-label': 'Valeur', oninput: e => { x.value = e.target.value; dirty() } }),
    h('label', { cls: 'check' }, h('input', { type: 'checkbox', checked: !!x.secret, onchange: e => { x.secret = e.target.checked; dirty() } }), 'Masquer'),
    h('button', { cls: 'x', 'aria-label': 'Retirer cette info', onclick: () => { d.extra.splice(i, 1); redraw() } }, icon('x')))
  const form = h('form', { onsubmit: e => { e.preventDefault(); commit() } },
    h('div', { cls: 'head' }, h('div', { cls: 'who' }, h('h1', {}, id ? 'Modifier le compte' : 'Nouveau compte'))),
    h('div', { cls: 'box' },
      input('Jeu', bind('game', { list: 'games', placeholder: 'Valorant, LoL, CS2…', onchange: onGame })),
      input('Pseudo en jeu', bind('name'))),
    gameOptions('games'),
    h('div', { cls: 'box' }, input('Identifiant', bind('login')), pw, input('Mail', bind('email')), input('Mdp du mail', bind('emailPassword'))),
    h('div', { cls: 'box' }, input('Région', bind('region', { placeholder: 'EUW' })), input('Rang', bind('rank')), input('Notes', bind('notes', { rows: 3 }))),
    h('div', { cls: 'box' }, d.extra.map(extra),
      h('div', { cls: 'missing' }, 'Code de secours, question secrète, date d’achat…', h('button', { cls: 'btn small', onclick: () => { d.extra.push({ label: '', value: '', secret: false }); redraw() } }, 'Ajouter une info'))),
    h('div', { cls: 'end' }, h('button', { cls: 'btn', onclick: () => { editing = null; if (!accounts().length) view = 'home'; else if (!find(selected)) selected = visible()[0]?.id || null; render(); enter() } }, 'Annuler'), h('button', { cls: 'btn go', type: 'submit' }, 'Enregistrer')))
  const top = box.scrollTop
  box.replaceChildren(form)
  box.scrollTop = top
  if (editing.focus) { form.querySelector(`[data-k="${editing.focus}"]`).focus(); editing.focus = null }
}
function tidy(d) {
  for (const k of FIELDS) d[k] = clean(d[k])
  d.givenTo = clean(d.givenTo)
  d.game = canonGame(d.game)
  d.extra = (d.extra || []).map(x => ({ label: clean(x.label), value: clean(x.value), secret: !!x.secret })).filter(x => x.value)
  return d
}
async function commit() {
  const d = tidy(structuredClone(editing.draft))
  if (!d.login && !d.email && !d.name && !d.password) return toast('Mets au moins un identifiant, un mail ou un pseudo')
  if (editing.id) {
    const old = find(editing.id)
    if (old.password && old.password !== d.password) log(d, 'Mot de passe changé', old.password)
    if (old.emailPassword && old.emailPassword !== d.emailPassword) log(d, 'Mot de passe du mail changé', old.emailPassword)
    Object.assign(old, d)
  } else {
    d.id = crypto.randomUUID()
    accounts().push(d)
    selected = d.id
    if (!visible().includes(d)) showAll()
  }
  editing = null
  render()
  if (await save()) toast('Enregistré')
}

/* ---------- Import ---------- */
function importSheet() {
  if (blocked()) return
  const ta = h('textarea', { cls: 'paste', spellcheck: false, 'aria-label': 'Messages Discord', placeholder: 'LOL\nmonpseudo:monmotdepasse\nmonmail@gmail.com\n\nValo\npseudo : autrecompte\nmdp : autremdp\nban' })
  const body = h('div')
  let game = ''
  const cancel = () => h('button', { cls: 'btn', onclick: () => d.close() }, 'Annuler')
  const first = () => {
    body.replaceChildren(h('p', {}, 'Colle tes messages comme ils sont. Tu pourras tout vérifier avant d’ajouter.'), ta,
      h('div', { cls: 'box' }, input('Jeu par défaut', { list: 'games2', value: game, placeholder: 'Si le texte ne dit pas quel jeu', oninput: e => { game = e.target.value } })),
      h('div', { cls: 'end' }, cancel(), h('button', { cls: 'btn go', onclick: second }, 'Trier')))
    ta.focus()
  }
  const second = () => {
    const found = parseAccounts(ta.value, canonGame(game))
    if (!found.length) return toast('Aucun compte trouvé dans ce texte')
    const key = a => fold(a.game) + '|' + fold(a.login || a.email || a.name)
    const known = new Set(accounts().map(key))
    for (const a of found) {
      a.dup = !!(a.login || a.email || a.name) && known.has(key(a))
      a.keep = !a.dup
      known.add(key(a))
    }
    const add = h('button', { cls: 'btn go', onclick: () => finish(found.filter(a => a.keep)) })
    const count = () => { const n = found.filter(a => a.keep).length; add.disabled = !n; add.textContent = `Ajouter ${n} compte${n > 1 ? 's' : ''}` }
    const cell = (a, k, label) => h('label', {}, label, h('input', { value: a[k], autocomplete: 'off', spellcheck: false, list: k === 'game' ? 'games2' : null, oninput: e => { a[k] = e.target.value } }))
    const card = a => {
      const row = h('div', { cls: 'cand' + (a.keep ? '' : ' skip') },
        h('input', { type: 'checkbox', checked: a.keep, 'aria-label': 'Ajouter ce compte', onchange: e => { a.keep = e.target.checked; row.classList.toggle('skip', !a.keep); count() } }),
        h('div', { cls: 'grid' },
          a.dup && h('div', { cls: 'dup' }, 'Ce compte est déjà là. Coche-le pour l’ajouter quand même.'),
          cell(a, 'game', 'Jeu'), cell(a, 'login', 'Identifiant'), cell(a, 'password', 'Mot de passe'),
          h('label', {}, 'État', h('select', { onchange: e => { a.status = e.target.value } }, Object.entries(STATUS).map(([k, [l]]) => h('option', { value: k, selected: a.status === k }, l)))),
          cell(a, 'email', 'Mail'), cell(a, 'emailPassword', 'Mdp du mail'),
          a.name && cell(a, 'name', 'Pseudo en jeu'), a.givenTo && cell(a, 'givenTo', 'Donné à'),
          a.notes && h('label', { cls: 'w' }, 'Notes', h('input', { value: a.notes.replace(/\n/g, ' / '), oninput: e => { a.notes = e.target.value } }))),
        h('pre', {}, a.raw))
      return row
    }
    body.replaceChildren(h('p', {}, 'Compare avec le message d’origine à droite, et corrige ce qui est mal rangé.'),
      h('div', { cls: 'box found' }, found.map(card)),
      h('div', { cls: 'end' }, h('button', { cls: 'btn push', onclick: first }, 'Retour au texte'), cancel(), add))
    count()
  }
  const finish = async list => {
    for (const { raw, dup, keep, ...a } of list) {
      if (a.status !== 'given') a.givenTo = ''
      accounts().push({ ...tidy(a), id: crypto.randomUUID() })
    }
    d.close()
    showAll(); view = 'home'; selected = null; render(); enter()
    if (await save()) toast(list.length > 1 ? `${list.length} comptes ajoutés` : 'Compte ajouté')
  }
  const d = sheet('Importer de Discord', true, gameOptions('games2'), body)
  // Échap ne doit pas faire perdre un long collage.
  d.addEventListener('cancel', e => { if (ta.value.trim()) e.preventDefault() })
  first()
}

/* ---------- Mises à jour ---------- */
let update = {}, later = null, lastCheck = 0
// À quoi l'app est occupée : on ne la ferme pas au milieu d'une saisie.
const busyNow = () => !!(editing?.dirty || $('dialog[open]'))
function renderUpdate() {
  const before = $('#maj')
  before?.remove()
  const { status, latest, percent, canInstall } = update
  if (!latest || later === latest && status === 'idle') return
  const working = status === 'downloading' || status === 'installing'
  const text = status === 'downloading' ? `Téléchargement, ${percent} %` : status === 'installing' ? 'Prisme va redémarrer…'
    : status === 'ready' ? 'Elle est prête. Termine ce que tu fais, puis redémarre.' : status === 'error' ? ERR[update.error]
      : canInstall ? 'Prisme redémarre tout seul, tes comptes ne bougent pas.' : 'Télécharge-la, puis lance Installer.cmd.'
  const main = working ? null : status === 'ready' ? ['Redémarrer', installUpdate]
    : !canInstall ? ['Télécharger', attempt(() => call('openReleases'))] : [status === 'error' ? 'Réessayer' : 'Mettre à jour', downloadUpdate]
  document.body.append(h('aside', { id: 'maj', cls: 'glass' + (before ? ' still' : ''), role: 'status', 'aria-label': 'Mise à jour' },
    h('b', {}, `Version ${latest} disponible`), h('p', {}, text),
    working ? h('div', { cls: 'bar' }, h('i', { style: `width:${status === 'installing' ? 100 : percent}%` }))
      : h('div', { cls: 'acts' }, h('button', { cls: 'btn small go', onclick: main[1] }, main[0]), h('button', { cls: 'btn small', onclick: () => { later = latest; $('#maj').remove() } }, 'Plus tard'))))
}
async function checkUpdate(manual) {
  lastCheck = Date.now()
  update = await call('checkUpdate', manual)
  if (manual) later = null
  renderUpdate()
  return update
}
const downloadUpdate = attempt(async () => {
  update = await call('downloadUpdate')
  while (update.status === 'downloading') {
    renderUpdate()
    await new Promise(r => setTimeout(r, 400))
    update = await call('updateState')
  }
  if (update.status === 'ready' && !busyNow()) return installUpdate()
  renderUpdate()
})
async function installUpdate() {
  if (editing?.dirty) return toast('Enregistre ou annule d’abord le compte que tu modifies')
  update = { ...update, status: 'installing' }
  renderUpdate()
  try { await call('installUpdate') } catch (e) { update.status = 'ready'; renderUpdate(); toast(e.message) }
}
// Au lancement, toutes les 30 minutes, et au retour dans l'app.
const autoCheck = () => checkUpdate().catch(() => {})
setTimeout(autoCheck, 3000)
setInterval(autoCheck, 30 * 60000)
addEventListener('focus', () => { if (Date.now() - lastCheck > 5 * 60000) autoCheck() })

/* ---------- Réglages ---------- */
function settingsSheet() {
  if (blocked()) return
  const set = attempt(async patch => { settings = await call('setSettings', patch) })
  const row = (t, s, ctl, tag = 'div') => h(tag, { cls: 'set' }, h('span', {}, t, s && h('small', {}, s)), ctl)
  const small = (t, fn) => h('button', { cls: 'btn small', onclick: attempt(fn) }, t)
  const clear = h('select', { onchange: e => set({ clearClipboard: Number(e.target.value) }) }, [[30, '30 s'], [90, '1 min 30'], [0, 'Jamais']].map(([v, l]) => h('option', { value: v, selected: settings.clearClipboard === v }, l)))
  const d = sheet('Réglages', false,
    h('div', { cls: 'box' },
      row('Effacer ce que j’ai copié', 'Vide le presse-papiers après un moment', clear, 'label'),
      row('Invisible en partage d’écran', 'Discord, OBS et les captures ne voient pas l’app', h('input', { type: 'checkbox', checked: settings.hideFromCapture, onchange: e => setSharing(!e.target.checked) }), 'label'),
      row('Image de fond', '', h('span', { style: 'display:flex;gap:8px' }, small('Par défaut', async () => wall(await call('clearBackground'))), small('Choisir', async () => wall(await call('pickBackground')))))),
    h('div', { cls: 'box' }, row('Code à l’ouverture', code === 'pin' ? '4 chiffres à chaque lancement' : code ? 'Mot de passe à chaque lancement' : 'Désactivé : l’app s’ouvre directement',
      h('span', { style: 'display:flex;gap:8px' },
        code && small('Désactiver', async () => { await call('setCode', null); code = false; d.close(); toast('Code désactivé') }),
        small(code ? 'Changer' : 'Activer', () => { d.close(); codeSheet() })))),
    h('div', { cls: 'box' },
      row('Enregistrer une sauvegarde', 'Pour changer de PC ou réinstaller Windows', small('Enregistrer', () => { d.close(); exportSheet() })),
      row('Restaurer une sauvegarde', 'Remplace les comptes actuels', small('Choisir', () => { d.close(); return restoreBackup() })),
      row('Copies automatiques', 'Une par jour, lisibles seulement sur ce PC', small('Ouvrir', () => call('openBackups')))),
    h('div', { cls: 'box' },
      row(`Version ${update.version || ''}`, 'Regarde sur GitHub s’il y en a une plus récente', small('Vérifier', async () => {
        const u = await checkUpdate(true)
        if (u.latest) d.close(); else toast('Tu as la dernière version')
      })),
      row('Prévenir des mises à jour', 'La seule connexion à internet de l’app. Tes comptes ne sont jamais envoyés', h('input', { type: 'checkbox', checked: settings.autoUpdate, onchange: e => set({ autoUpdate: e.target.checked }) }), 'label')),
    h('div', { cls: 'end' }, h('button', { cls: 'btn go', onclick: () => d.close() }, 'Fermer')))
}
function passwordForm(name, text, button, min, run) {
  const pw = input('Mot de passe', { type: 'password' })
  const err = h('p', { cls: 'err', role: 'alert' })
  const d = sheet(name, false, h('form', { onsubmit: async e => {
    e.preventDefault()
    if (pw.el.value.length < min) return void (err.textContent = ERR.INVALID)
    try { if (await run(pw.el.value) !== false) d.close() } catch (x) { err.textContent = x.message }
  } }, h('p', {}, text), h('div', { cls: 'box' }, pw), err,
  h('div', { cls: 'end' }, h('button', { cls: 'btn', onclick: () => d.close() }, 'Annuler'), h('button', { cls: 'btn go', type: 'submit' }, button))))
  pw.el.focus()
}
function codeSheet() {
  const d = sheet('Code à l’ouverture', false, codeChooser(async (c, kind) => {
    await call('setCode', c, kind)
    code = kind
    d.close(); toast('Code enregistré')
  }), h('p', { cls: 'tiny' }, FORGET), h('div', { cls: 'end' }, h('button', { cls: 'btn', onclick: () => d.close() }, 'Annuler')))
}
function exportSheet() {
  passwordForm('Sauvegarde', 'Ce fichier peut quitter ton PC, donc il lui faut un mot de passe. Il ne servira qu’à le rouvrir.', 'Enregistrer', 6, async pw => {
    if (!await call('exportBackup', pw)) return false
    toast('Sauvegarde enregistrée')
  })
}
const restoreBackup = attempt(async () => {
  const r = await call('restore')
  if (!r) return
  const ask = !db || code
  const done = data => {
    view = 'home'; filter = { kind: 'all' }; tab = 'all'; query = ''; selected = null; editing = null
    if (ask) { db = null; return newCodeScreen(data) }
    start(data); toast('Sauvegarde restaurée')
  }
  if (r.data) return done(r.data)
  passwordForm('Restaurer', 'Entre le mot de passe choisi pour cette sauvegarde.', 'Restaurer', 1, async pw => { const x = await call('restore', pw); setTimeout(() => done(x.data)) })
})
function wall(url) {
  picture = url
  document.querySelectorAll('.hero, #lock').forEach(glass)
}

/* ---------- Clavier ---------- */
addEventListener('keydown', e => {
  if (!db || $('dialog')) return
  const key = e.key.toLowerCase()
  if (e.ctrlKey && (key === 'f' || key === 'k')) {
    e.preventDefault()
    if (view !== 'list') goTo('all')
    $('#q').focus(); $('#q').select()
  } else if (e.ctrlKey && key === 'n') { e.preventDefault(); edit(null) }
  else if ((key === 'arrowdown' || key === 'arrowup') && view === 'list' && !editing && !$('.menu') && (e.target === $('#q') || !e.target.matches('input, textarea, select'))) {
    const l = visible()
    if (!l.length) return
    e.preventDefault()
    const i = l.findIndex(a => a.id === selected)
    select(l[i < 0 ? 0 : Math.max(0, Math.min(l.length - 1, i + (key === 'arrowdown' ? 1 : -1)))].id)
    $('.row.on')?.scrollIntoView({ block: 'nearest' })
  }
})

;(async () => {
  const s = await call('state')
  settings = s.settings
  update = await call('updateState')
  code = s.code
  wall(s.background)
  if (!s.exists) return setupScreen()
  if (code) return lockScreen()
  try { start(await call('open')) } catch { lockScreen() }
})()
