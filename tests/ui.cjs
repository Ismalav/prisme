// Parcours complet dans la vraie app, avec un coffre jetable et de faux comptes.
const fs = require('fs'), os = require('os'), path = require('path')
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prisme-ui-'))
process.env.PRISME_DATA = dir
process.env.PRISME_HIDDEN = '1'
const shots = process.env.SHOTS || dir
const { app, BrowserWindow, clipboard } = require('electron')
require('../app/main.cjs')
const wait = ms => new Promise(r => setTimeout(r, ms))
const ok = (c, m) => { console.log((c ? 'ok   ' : 'RATE ') + m); if (!c) process.exitCode = 1 }
const TEXT = `Moi — 12/03/2025 14:22
LOL
Kayn Main#EUW
kaynsmurf:Azerty12!
kayn@exemple.fr
Plat 2

lolbis1:Motdepasse9 ban

Comptes Valo
pseudo : jettdiff
mdp : Dash4Life
mail : jett@exemple.fr
mdp mail : Vent99
donné à Lucas

sagebot:Heal1234

CS
awpgod Rush3B!!
prime, 1200h

bananactrl`

app.whenReady().then(async () => {
  await wait(1500)
  const w = BrowserWindow.getAllWindows()[0], wc = w.webContents
  wc.on('console-message', e => console.log('[console]', e.message))
  const js = c => wc.executeJavaScript(c, true)
  const shot = async n => { await wait(900); fs.writeFileSync(path.join(shots, n + '.png'), (await wc.capturePage()).toPNG()) }
  const click = (t, root = 'document') => js(`(()=>{const b=[...${root}.querySelectorAll('button')].reverse().find(b=>b.textContent.trim().startsWith(${JSON.stringify(t)}));if(!b)throw Error('bouton absent: '+${JSON.stringify(t)});b.click()})()`)
  const pick = login => js(`select(db.accounts.find(a=>a.login===${JSON.stringify(login)}).id)`)
  try {
    w.showInactive()
    const tape = async c => { for (const n of c) { await js(`document.querySelector('[data-n="${n}"]').click()`); await wait(40) } await wait(1500) }
    ok(!fs.existsSync(path.join(dir, 'scene.dat')), 'rien sur le disque avant le choix du code')
    await shot('1-bienvenue')
    await tape('4821'); await tape('1111'); ok(await js('db===null'), 'codes differents refuses')
    await tape('4821'); await tape('4821')
    ok(await js('db?.accounts.length') === 0, 'premier code choisi')
    ok(w.isContentProtected(), 'cache en partage par defaut')
    await click('En partage'); await wait(200); ok(!w.isContentProtected(), 'visible en partage')
    await click('En partage'); await wait(200); ok(w.isContentProtected(), 'de nouveau cache')
    await shot('2-vide')
    await click('Importer de Discord')
    await js(`document.querySelector('.paste').value=${JSON.stringify(TEXT)}`)
    await click('Trier')
    await shot('3-import')
    ok(await js(`document.querySelectorAll('.cand').length`) === 6, '6 comptes trouves')
    await click('Ajouter 6'); await wait(400)
    ok(await js('db.accounts.length') === 6, '6 comptes ajoutes')
    await shot('3b-accueil')
    await pick('jettdiff')
    await shot('4-fiche')
    const before = await clipboard.readText()
    await js(`document.querySelectorAll('.cred .main')[1].click()`); await wait(200)
    ok(await clipboard.readText() === 'Dash4Life', 'mot de passe copie sans espace')
    await js(`call('setSettings',{clearClipboard:1}).then(()=>call('copy','a\\nb'))`); await wait(1600)
    ok(await clipboard.readText() === '', 'presse-papiers efface')
    await js(`call('copy','secret')`); await clipboard.writeText('autre chose'); await wait(1600)
    ok(await clipboard.readText() === 'autre chose', 'autre copie laissee tranquille')
    await js(`call('setSettings',{clearClipboard:30})`)
    if (before) await clipboard.writeText(before); else clipboard.clear()
    await pick('awpgod')
    await click('Disponible', "document.querySelector('.banner')"); await shot('5a-menu'); await click('Banni', "document.querySelector('.menu')")
    await js(`document.querySelector('dialog input').value='2020-01-01'`)
    await shot('5-ban')
    await js(`document.querySelector('dialog form').requestSubmit()`); await wait(300)
    ok((await js(`statusLine(find(selected))`)).startsWith('Ban terminé'), 'ban avec date de fin')
    await click('Modifier')
    await js(`(()=>{const i=document.querySelector('[data-k=password]');i.value=' Neuf123 ';i.dispatchEvent(new Event('input'))})()`)
    await js(`select(db.accounts[0].id)`)
    ok(await js('!!editing'), 'formulaire protege')
    await shot('6-modif')
    await js(`document.querySelector('#detail form').requestSubmit()`); await wait(300)
    ok(await js(`find(selected).password==='Neuf123'&&find(selected).history[0].old==='Rush3B!!'`), 'mot de passe change, ancien garde')
    await pick('bananactrl')
    ok(await js(`document.querySelector('.cred.none').textContent.includes('Mot de passe')`), 'mot de passe manquant signale')
    await pick('kaynsmurf')
    await shot('7-lol')
    await click('Supprimer'); await wait(100)
    await click('Annuler', "document.querySelector('#toast')"); await wait(200)
    ok(await js('db.accounts.length') === 6, 'suppression annulable')
    await click('Réglages')
    await shot('8-reglages')
    await js(`document.querySelector('dialog').scrollTop=9999`); await shot('8b-reglages-bas')
    await click('Fermer')
    const maj = s => js(`update={version:'1.0.0',latest:'9.9.9',canInstall:true,percent:0,...${JSON.stringify(s)}};renderUpdate()`)
    await maj({ status: 'idle' }); await shot('8c-maj')
    await maj({ status: 'downloading', percent: 42 }); ok(await js(`document.querySelector('#maj').textContent.includes('42 %')`), 'avancee du telechargement'); await shot('8d-maj-telecharge')
    await maj({ status: 'error', error: 'UPDATE_OFFLINE' }); ok(await js(`document.querySelector('#maj').textContent.includes('Réessayer')`), 'echec explique')
    await maj({ status: 'ready' }); await js(`edit(selected);editing.dirty=true`); await click('Redémarrer'); await wait(200)
    ok(await js(`update.status==='ready'&&!!editing`), 'pas de redemarrage pendant une saisie'); await js(`editing=null;renderDetail()`)
    await maj({ status: 'idle' }); await click('Plus tard'); await js('renderUpdate()')
    ok(await js(`!document.querySelector('#maj')`), 'plus tard : le message ne revient pas')
    await js(`update={}`)
    w.setSize(940, 620)
    await shot('9-petit')
    await js(`goHome()`); await shot('9b-petit-accueil')
    const { dialog } = require('electron'), copie = path.join(dir, 'copie.prisme')
    dialog.showSaveDialog = async () => ({ filePath: copie }); dialog.showOpenDialog = async () => ({ filePaths: [copie] })
    ok(await js(`call('exportBackup', 'cle-usb')`) === true, 'sauvegarde exportee')
    await js(`db.accounts.length=0;save()`)
    await js(`restoreBackup()`); await wait(600)
    ok(await js('db===null'), 'restauration : nouveau code demande')
    await tape('4821'); await tape('4821')
    ok(await js('db?.accounts.length') === 6, 'restauration sur le meme PC')
    const clef = path.join(dir, 'cache.dat'); fs.renameSync(clef, clef + '.x')
    wc.reload(); await wait(1200)
    ok(await js(`!!document.querySelector('#lock')`), 'sans la cle Windows : illisible')
    fs.renameSync(clef + '.x', clef)
    wc.reload(); await wait(1200); await js(`document.querySelector('[data-n="4"]').click()`); await shot('10-code')
    await js(`document.querySelector('[data-n=back]').click()`)
    await tape('0000'); ok(await js('db===null'), 'mauvais code refuse')
    for (const n of '4821') { wc.sendInputEvent({ type: 'keyDown', keyCode: n }); wc.sendInputEvent({ type: 'char', keyCode: n }); wc.sendInputEvent({ type: 'keyUp', keyCode: n }) }
    await wait(1800); ok(await js('db?.accounts.length') === 6, 'bon code au clavier')
    wc.reload(); await wait(1200)
    for (let i = 0; i < 5; i++) await tape('1111')
    await tape('4821'); ok(await js('db===null'), 'bloque apres 5 essais')
    const vrai = Date.now; Date.now = () => vrai() + 31000
    await tape('4821'); ok(await js('db?.accounts.length') === 6, 'debloque apres 30 s'); Date.now = vrai
    await click('Réglages'); await click('Désactiver'); await wait(300); wc.reload(); await wait(1200)
    ok(await js('db?.accounts.length') === 6, 'code desactive, ouverture directe')
    const mot = async (a, b = a) => { await js(`document.querySelectorAll('.word input').forEach((x, i) => { x.value = i ? ${JSON.stringify(b)} : ${JSON.stringify(a)} }); document.querySelector('.word').requestSubmit()`); await wait(1500) }
    await click('Réglages'); await click('Activer'); await click('Utiliser un mot de passe'); await mot('court')
    ok((await js(`document.querySelector('.word .err').textContent`)).includes('8'), 'mot de passe trop court refuse')
    await mot('un vrai mot de passe'); wc.reload(); await wait(1200)
    await mot('pas le bon'); ok(await js('db===null'), 'mauvais mot de passe refuse')
    await mot('un vrai mot de passe'); ok(await js('db?.accounts.length') === 6, 'ouverture par mot de passe')
    // Nouveau PC : dossier vide et une sauvegarde protégée par son mot de passe
    for (const f of ['scene.dat', 'cache.dat']) fs.rmSync(path.join(dir, f))
    wc.reload(); await wait(1200); await shot('11-petit'); await click('J’ai déjà'); await wait(500)
    await js(`document.querySelector('dialog input').value='cle-usb';document.querySelector('dialog form').requestSubmit()`); await wait(1800)
    await tape('4821'); await tape('4821'); ok(await js('db?.accounts.length') === 6, 'sauvegarde reprise sur un nouveau PC')
    ok(!fs.readFileSync(path.join(dir, 'scene.dat'), 'utf8').includes('Dash4Life'), 'fichier chiffre')
  } catch (e) { console.log('RATE', e); process.exitCode = 1 }
  app.exit(process.exitCode || 0)
})
