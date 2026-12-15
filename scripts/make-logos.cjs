// Logos en blanc, pris dans simple-icons (licence CC0), plus quelques dessins maison.
const s = require('simple-icons'), fs = require('fs'), path = require('path')
const map = {
  'League of Legends': 'siLeagueoflegends', Valorant: 'siValorant', 'Counter-Strike 2': 'siCounterstrike', Fortnite: 'siFortnite', Roblox: 'siRoblox',
  'GTA V': 'siRockstargames', 'Call of Duty': 'siActivision', 'Rainbow Six Siege': 'siUbisoft', 'EA Sports FC': 'siEa', 'Apex Legends': 'siEa', 'Teamfight Tactics': 'siRiotgames',
  'Genshin Impact': 'siMihoyo', Steam: 'siSteam', 'Epic Games': 'siEpicgames', 'Battle.net': 'siBattledotnet', 'Overwatch 2': 'siBattledotnet', Discord: 'siDiscord', PUBG: 'siPubg', 'Dota 2': 'siDota2',
}
const out = {
  Minecraft: 'M3 3h18v18H3zM6.500 7v4h4V7zm7 0v4h4V7zM10.500 11v2h-2v5h2v-2h3v2h2v-5h-2v-2z',
  'Pokémon': 'M12 2a10 10 0 0 1 9.900 8.800h-6.100a4 4 0 0 0-7.600 0H2.100A10 10 0 0 1 12 2zm0 7.800a2.200 2.200 0 1 1 0 4.400 2.200 2.200 0 0 1 0-4.400zM2.100 13.200h6.100a4 4 0 0 0 7.600 0h6.100A10 10 0 0 1 2.100 13.200z',
}
for (const [g, k] of Object.entries(map)) { if (s[k]) out[g] = s[k].path; else console.log('absent', k) }
fs.writeFileSync(path.join(__dirname, '../app/logos.js'), 'globalThis.LOGOS = ' + JSON.stringify(out, null, 1) + '\n')
