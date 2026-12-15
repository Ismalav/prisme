// Transforme du texte collé depuis Discord en comptes. Rien n'est jamais jeté :
// ce qui n'est pas reconnu finit dans les notes.
(function (root) {
  const GAMES = [
    { name: 'League of Legends', short: 'LoL', color: '#c79a3b', alias: ['lol', 'league', 'league of legend'] },
    { name: 'Valorant', short: 'Val', color: '#f04455', alias: ['valo', 'val', 'vava'] },
    { name: 'Counter-Strike 2', short: 'CS2', color: '#e5822a', alias: ['cs', 'cs2', 'csgo', 'cs go', 'cs:go', 'counter strike', 'counter-strike', 'counter strike 2'] },
    { name: 'Fortnite', short: 'Fn', color: '#8a5cf0', alias: ['fn', 'forto'] },
    { name: 'Minecraft', short: 'Mc', color: '#4da24a', alias: ['mc', 'mine'] },
    { name: 'Roblox', short: 'Rbx', color: '#7c8799', alias: ['rblx'] },
    { name: 'Rocket League', short: 'RL', color: '#2c7fe8', alias: ['rl'] },
    { name: 'Apex Legends', short: 'Apx', color: '#cf3b32', alias: ['apex'] },
    { name: 'Overwatch 2', short: 'OW', color: '#ef9a2d', alias: ['ow', 'ow2', 'overwatch'] },
    { name: 'GTA V', short: 'GTA', color: '#3fa96b', alias: ['gta', 'gta 5', 'gta5', 'gta online', 'fivem'] },
    { name: 'Call of Duty', short: 'CoD', color: '#6d8a4e', alias: ['cod', 'warzone'] },
    { name: 'Rainbow Six Siege', short: 'R6', color: '#4a6fa5', alias: ['r6', 'rainbow six', 'siege'] },
    { name: 'EA Sports FC', short: 'FC', color: '#27a57c', alias: ['fifa', 'fc', 'fc24', 'fc25', 'fc26', 'ea fc'] },
    { name: 'Teamfight Tactics', short: 'TFT', color: '#b5713c', alias: ['tft'] },
    { name: 'Genshin Impact', short: 'GI', color: '#45a5b8', alias: ['genshin'] },
    { name: 'Pokémon', short: 'Pk', color: '#e0b020', alias: ['pokemon', 'showdown', 'pokemon showdown'] },
    { name: 'Steam', short: 'St', color: '#3c74b8', alias: [] },
    { name: 'Epic Games', short: 'Ep', color: '#828a96', alias: ['epic'] },
    { name: 'Battle.net', short: 'Bn', color: '#2a8fe0', alias: ['battlenet', 'bnet', 'blizzard'] },
    { name: 'Discord', short: 'Dc', color: '#5f6cf0', alias: ['disc'] },
  ]
  const fold = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()
  const byAlias = new Map()
  for (const g of GAMES) for (const a of [g.name, ...g.alias]) byAlias.set(fold(a), g)

  function gameInfo(name) {
    const g = byAlias.get(fold(name || ''))
    if (g) return g
    let n = 0
    for (const c of name || '') n = (n * 31 + c.codePointAt(0)) >>> 0
    return { name, short: (name || '?').trim().slice(0, 3), color: name ? `hsl(${n % 360} 48% 52%)` : '#7c8799' }
  }
  const canonGame = name => byAlias.get(fold(name || ''))?.name || (name || '').trim()

  // Espaces parasites et caractères invisibles ajoutés par Discord.
  const clean = s => String(s ?? '').replace(/[​-‏⁠﻿­]/g, '').replace(/ /g, ' ').trim()

  const LABELS = {
    emailPassword: ['mot de passe du mail', 'mot de passe de la boite mail', 'mot de passe mail', 'mot de passe email', 'mdp du mail', 'mdp de la mail', 'mdp mail', 'mdp email', 'mdp boite mail', 'mail mdp', 'email password', 'mail password', 'mail pass', 'email pass'],
    email: ['adresse mail', 'adresse email', 'adresse e-mail', 'e-mail', 'email', 'mail', 'gmail', 'hotmail', 'outlook'],
    password: ['mot de passe', 'mots de passe', 'password', 'motdepasse', 'passwd', 'pass', 'mdp', 'pwd', 'pw'],
    login: ["nom d'utilisateur", 'nom d’utilisateur', 'nom de compte', 'identifiant', 'username', 'user', 'login', 'compte', 'ndc', 'id'],
    name: ['pseudo', 'riot id', 'riotid', 'ign', 'nom', 'tag'],
    region: ['region', 'serveur', 'server'],
    rank: ['rank', 'rang', 'elo', 'ranked'],
    game: ['jeu', 'game'],
    notes: ['note', 'notes', 'info', 'infos'],
  }
  const labelOf = new Map()
  for (const [k, l] of Object.entries(LABELS)) for (const a of l) labelOf.set(fold(a), k)
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const LABEL_RE = new RegExp(`(^|[\\s|,/;(])(${[...labelOf.keys()].sort((a, b) => b.length - a.length).map(esc).join('|')})\\s*(?:[:=]|->|→)\\s*`, 'g')

  const EMAIL = /^[^\s@:;|]+@[^\s@:;|]+\.[^\s@:;|]{2,}$/
  const REGION = /^(euw|eune|na|kr|br|lan|las|oce|tr|jp|eu|ru)\d?$/i
  const RANK = /^(iron|fer|bronze|silver|argent|gold|or|plat|platine|platinum|emeraude|émeraude|emerald|diamant|diamond|master|maitre|maître|grandmaster|gm|challenger|ascendant|immortal|immortel|radiant|unranked|non classé)(\s*[1-4]|\s+i{1,3}v?)?(\s+\d+\s*(lp|rr))?$/i
  const MONTHS = 'janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|january|february|march|april|may|june|july|august|september|october|november|december'
  const WHEN = `(?:le\\s+)?(?:\\d{1,2}[/.]\\d{1,2}[/.]\\d{2,4}|aujourd.?hui|hier|today|yesterday|\\d{1,2}:\\d{2}|\\d{1,2}\\s+(?:${MONTHS}))\\b.{0,20}`
  const HEADER = new RegExp(`^.{1,40}?\\s*—\\s*${WHEN}$`, 'i')
  const HEADER_TAIL = new RegExp(`^—\\s*${WHEN}$`, 'i')
  const DATE_LINE = new RegExp(`^(?:(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\\s+)?\\d{1,2}\\s+(?:${MONTHS})\\s+\\d{4}$`, 'i')

  function readStatus(text) {
    const t = fold(text)
    const given = text.match(/(?:donn[ée]e?|pr[êe]t[ée]e?|pass[ée]e?|fil[ée]e?|vendue?)\s+(?:à|a|au)\s+([^,;()]+)/i)
    if (given) return { status: 'given', givenTo: given[1].trim() }
    if (/\b(pas|plus|non|jamais)\s+(ete\s+)?(ban|bannie?)\b/.test(t)) return { status: 'available' }
    if (/\b(ban|banned|bannie?|perma|permaban)\b/.test(t)) return { status: 'banned' }
    if (/\b(marche|fonctionne)\s+(plus|pas)\b|\b(hs|mort)\b/.test(t)) return { status: 'dead' }
    if (/\b(pas|plus|non)\s+dispo/.test(t)) return { status: 'unavailable' }
    if (/\bdispo(nible)?\b/.test(t)) return { status: 'available' }
    return null
  }
  // Le message ne dit rien d'autre que le statut : inutile de le recopier en note.
  const onlyStatus = t => /^(compte\s+)?(perma\s*)?(ban|banned|bannie?|permaban|hs|mort|dispo|disponible|pas dispo|ne marche plus|marche plus|marche pas|donnee?\s+a\s+\S+|pretee?\s+a\s+\S+)$/.test(fold(t))

  function headingGame(line) {
    const t = fold(line).replace(/[*_~#>`"[\]():!=-]+/g, ' ').replace(/\b(mes|les|des|comptes?|accounts?|smurfs?|jeu)\b/g, ' ').replace(/[^\p{L}\p{N}. ]/gu, ' ').replace(/\s+/g, ' ').trim()
    return byAlias.get(t)?.name || null
  }
  const passwordish = s => s.length >= 5 && /[\d\W_]/.test(s)

  function parseAccounts(text, defaultGame = '') {
    const out = []
    let game = defaultGame
    let cur = null
    let pending = null // étiquette seule sur sa ligne : la valeur est sur la suivante
    let lastEmail = false
    const blank = () => ({ game, name: '', login: '', password: '', email: '', emailPassword: '', region: '', rank: '', status: 'available', givenTo: '', notes: '', raw: [], pair: '' })
    const flush = () => {
      pending = null
      lastEmail = false
      if (!cur) return
      const a = cur
      cur = null
      if (!a.raw.length) return
      const prev = out.at(-1)
      const hasId = a.login || a.name || a.email
      // Bloc orphelin (« mdp : … » ou un commentaire) : il complète le compte d'avant.
      if (!hasId && prev && prev.game === a.game && (!a.password || !prev.password)) {
        for (const k of ['password', 'emailPassword', 'region', 'rank', 'givenTo']) {
          if (!a[k]) continue
          if (!prev[k]) prev[k] = a[k]
          else prev.notes += (prev.notes ? '\n' : '') + a[k]
        }
        if (a.status !== 'available') prev.status = a.status
        if (a.notes) prev.notes += (prev.notes ? '\n' : '') + a.notes
        prev.raw.push(...a.raw)
        return
      }
      out.push(a)
    }
    const fresh = () => { flush(); cur = blank() }
    const note = s => { if (s) cur.notes += (cur.notes ? '\n' : '') + s }
    const extra = s => {
      s = clean(s).replace(/^[-–(,]+\s*|\s*\)$/g, '')
      if (!s) return
      if (REGION.test(s) && !cur.region) { cur.region = s.toUpperCase(); return }
      if (RANK.test(s) && !cur.rank) { cur.rank = s; return }
      const st = readStatus(s)
      if (st) { cur.status = st.status; if (st.givenTo) cur.givenTo = st.givenTo }
      if (!st || !onlyStatus(s)) note(s)
    }
    const set = (k, v) => {
      if (k === 'game') { if (cur.login || cur.password || cur.email) { const raw = cur.raw.splice(-1); fresh(); cur.raw = raw } ; cur.game = canonGame(v); game = cur.game; return }
      if (k === 'notes') return extra(v)
      if (cur[k] && ['login', 'password', 'email', 'name', 'emailPassword'].includes(k)) { const raw = cur.raw.splice(-1); fresh(); cur.raw = raw }
      cur[k] = v
      lastEmail = k === 'email'
    }

    const lines = String(text).split(/\r?\n/).map(clean)
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i].replace(/\s*\((?:modifié|edited)\)$/i, '')
      if (lines[i + 1] && HEADER_TAIL.test(lines[i + 1])) { flush(); continue }
      if (!line || /^[-=_—–*~]{3,}$/.test(line) || /^```\w*$/.test(line) || DATE_LINE.test(line) || HEADER.test(line) || HEADER_TAIL.test(line)) { flush(); continue }
      if (/^\[\d{1,2}:\d{2}\]\s*/.test(line)) { flush(); line = line.replace(/^\[\d{1,2}:\d{2}\]\s*/, '') }
      line = line.replace(/^[-•▪●*]\s+/, '').replace(/^\|\|(.*)\|\|$/, '$1').replace(/^(`{1,3})([^`]+)\1$/, '$2').trim()
      if (!line) continue

      const heading = headingGame(line)
      if (heading && !pending) { flush(); game = heading; continue }
      cur ||= blank()
      cur.raw.push(line)

      const folded = fold(line)
      let marks = folded.length === line.length ? [...folded.matchAll(LABEL_RE)] : []
      // « smurf : Pass:word9 » : ici « Pass: » fait partie du mot de passe.
      if (marks.length) {
        const lead = clean(line.slice(0, marks[0].index))
        if (/[:;=]$/.test(lead) && !headingGame(lead)) marks = []
      }
      if (marks.length) {
        const before = clean(line.slice(0, marks[0].index))
        if (before) { const g = headingGame(before); if (g) { cur.game = game = g } else extra(before) }
        marks.forEach((m, n) => {
          const k = labelOf.get(m[2])
          const end = n + 1 < marks.length ? marks[n + 1].index : line.length
          let v = clean(line.slice(m.index + m[0].length, end))
          if (n + 1 < marks.length) v = v.replace(/\s+[|,/;-]$/, '')
          if (v) set(k, v.replace(/^\|\|(.*)\|\|$/, '$1').replace(/^`(.+)`$/, '$1'))
          pending = v ? null : k
        })
        continue
      }
      if (pending) { const k = pending; pending = null; set(k, line); continue }
      if (/^https?:\/\//i.test(line)) { note(line); continue }

      const paren = line.match(/^(.*\S)\s+\(([^)]+)\)$/)
      let tail = ''
      if (paren) { line = paren[1]; tail = paren[2] }

      const riot = line.match(/^(.{2,20}?)\s*#\s*([\p{L}\p{N}]{2,5})$/u)
      if (riot && !/[:;|]/.test(line)) { set('name', line); extra(tail); continue }
      if (RANK.test(line) || REGION.test(line)) { extra(line); extra(tail); continue }

      // mail:mdp:… / pseudo:mdp:mail:mdpmail
      const parts = /\s/.test(line) ? [] : line.split(/[:;|]/)
      let pair = null
      let spaced = false
      if (parts.length >= 3 && parts.length <= 4 && parts.every(Boolean) && parts.some(p => EMAIL.test(p))) {
        if (cur.login || cur.password || cur.email) { const raw = cur.raw.splice(-1); fresh(); cur.raw = raw }
        const at = parts.findIndex(p => EMAIL.test(p))
        cur.email = parts[at]
        const rest = parts.filter((_, n) => n !== at)
        if (at === 0) { cur.password = rest.shift() } else if (at === 1) { cur.login = rest.shift(); cur.password = rest.shift() } else { cur.login = rest.shift(); cur.password = rest.shift() }
        if (rest.length) cur.emailPassword = rest.shift()
        rest.forEach(note)
        cur.pair = 'full'
        extra(tail)
        continue
      }
      let m = line.match(/^([^\s:;|]+)\s*[:;|]\s*(\S+)(?:\s+(.+))?$/) || line.match(/^(\S+)\s+(?:[-–/>]+|->)\s+(\S+)(?:\s+(.+))?$/)
      if (m) pair = m
      else {
        m = line.match(/^(\S+)\s+(\S+)(?:\s+(.+))?$/)
        // « prime, 1200h » est un commentaire, pas un identifiant suivi d'un mot de passe.
        const free = !cur.password || cur.pair === 'space'
        if (m && free && !/[,.!?]$/.test(m[1]) && (EMAIL.test(m[1]) || (passwordish(m[2]) && (!m[3] || readStatus(m[3]) || RANK.test(m[3]) || REGION.test(m[3]))))) { pair = m; spaced = true }
      }
      if (pair) {
        const [, a, b, rest] = pair
        const isMail = EMAIL.test(a)
        if (isMail && cur.login && cur.password && !cur.email) {
          cur.email = a; cur.emailPassword = b
        } else {
          if (cur.login || cur.password || cur.email) { const raw = cur.raw.splice(-1); fresh(); cur.raw = raw }
          if (isMail) cur.email = a
          else cur.login = a
          if (EMAIL.test(b) && !isMail) cur.email = b
          else cur.password = b
          cur.pair = spaced ? 'space' : 'sep'
        }
        extra(rest || ''); extra(tail)
        lastEmail = false
        continue
      }
      if (!/\s/.test(line) && !readStatus(line)) {
        if (EMAIL.test(line)) set('email', line)
        else if (!cur.login && !cur.password && !cur.email) set('login', line)
        else if (lastEmail && cur.password) set('emailPassword', line)
        else if (!cur.password) set('password', line)
        else note(line)
        extra(tail)
        continue
      }
      extra(line); extra(tail)
    }
    flush()

    return out.filter(a => a.login || a.name || a.email || a.password || a.notes).map(a => {
      if (!a.login && a.name && !a.name.includes('#')) { a.login = a.name; a.name = '' }
      const { pair, raw, ...rest } = a
      return { ...rest, raw: raw.join('\n') }
    })
  }

  const api = { GAMES, gameInfo, canonGame, clean, fold, parseAccounts }
  if (typeof module !== 'undefined') module.exports = api
  else root.Parser = api
})(globalThis)
