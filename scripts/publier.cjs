// Publie une nouvelle version : tests, zip, GitHub, puis installation sur ce PC.
//   npm run publier -- patch notes.md     1.6.0 -> 1.6.1 (corrections)
//   npm run publier -- minor notes.md     1.6.0 -> 1.7.0 (nouveautés)
//   npm run publier -- 2.0.0 notes.md     version précise
// notes.md : ce qui change, affiché sur la page de la version.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto')
const { execSync, spawnSync } = require('node:child_process')
process.chdir(path.join(__dirname, '..'))
const run = c => { console.log('\n> ' + c); execSync(c, { stdio: 'inherit' }) }
const read = c => execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
const stop = m => { console.error('\nArrêt : ' + m); process.exit(1) }

const [step, notes] = process.argv.slice(2)
if (!/^(patch|minor|major|\d+\.\d+\.\d+)$/.test(step || '') || !notes || !fs.existsSync(notes)) stop('usage : npm run publier -- patch|minor|major|1.2.3 notes.md')
if (read('git branch --show-current') !== 'main') stop('il faut être sur la branche main')
if (read('git status --porcelain')) stop('il reste des modifications non enregistrées dans git')
run('git fetch origin --tags')
if (read('git rev-list --count HEAD..origin/main') !== '0') stop('GitHub a des changements plus récents : git pull')
read('gh auth status')

const files = ['package.json', 'package-lock.json'], before = files.map(f => fs.readFileSync(f))
let version
try {
  run(`npm version ${step} --no-git-tag-version --allow-same-version`)
  version = JSON.parse(fs.readFileSync('package.json', 'utf8')).version
  if (read(`git tag -l v${version}`)) throw new Error(`la version ${version} existe déjà`)
  run('npm test')
  run('npm run test:ui')
  run('npm run zip')
} catch (e) {
  files.forEach((f, i) => fs.writeFileSync(f, before[i]))
  stop(e.message + '. Rien n’a été publié.')
}

const zip = `release/${version}/Prisme-${version}-windows.zip`
if (read('git status --porcelain')) { run('git add package.json package-lock.json'); run(`git commit -m "Prisme ${version}"`) }
run(`git tag v${version}`)
run(`git push --atomic origin main v${version}`)
// La version n'est visible qu'une fois le zip entièrement envoyé.
run(`gh release create v${version} "${zip}" --verify-tag --title "Prisme ${version}" --notes-file "${notes}"`)

const sha = 'sha256:' + crypto.createHash('sha256').update(fs.readFileSync(zip)).digest('hex')
const online = JSON.parse(read('gh api repos/Ismalav/prisme/releases/latest'))
if (online.tag_name !== 'v' + version || online.assets[0]?.digest !== sha) stop('la version en ligne ne correspond pas au zip local, à vérifier sur GitHub')
console.log(`\nPrisme ${version} est en ligne. Les autres PC la proposeront d'ici 30 minutes.`)

const open = spawnSync('tasklist', ['/FI', 'IMAGENAME eq Prisme.exe'], { encoding: 'utf8' }).stdout.includes('Prisme.exe')
if (open) console.log('Prisme est ouvert sur ce PC : il proposera la mise à jour lui-même.')
else {
  const r = spawnSync('cmd', ['/c', path.resolve(`release/${version}/Prisme/Installer.cmd`)], { env: { ...process.env, PRISME_SILENT: '1' }, stdio: ['ignore', 'inherit', 'inherit'] })
  console.log(r.status ? 'Pas installé sur ce PC : lance Installer.cmd à la main.' : 'Installé sur ce PC.')
}
