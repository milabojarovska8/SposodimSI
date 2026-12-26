// Povzetek rezultata Snyk Agent Scan za komentar k PR.
// Shema izpisa JSON se med različicami skenerja spreminja, zato najdbe iščemo splošno:
// vsak neprazen seznam pod ključem, ki vsebuje "issue", "risk" ali "finding".
const fs = require('node:fs');

function prestejNajdbe(vrednost, pot = '') {
  if (Array.isArray(vrednost)) {
    return vrednost.flatMap((v, i) => prestejNajdbe(v, `${pot}[${i}]`));
  }
  if (vrednost && typeof vrednost === 'object') {
    return Object.entries(vrednost).flatMap(([kljuc, v]) => {
      const nova = pot ? `${pot}.${kljuc}` : kljuc;
      if (/issue|risk|finding/i.test(kljuc) && Array.isArray(v) && v.length > 0) {
        return v.map((najdba) => ({ pot: nova, najdba }));
      }
      return prestejNajdbe(v, nova);
    });
  }
  return [];
}

// Napake skenerja (npr. dnevna omejitev brezplačne različice, 429) so v izpisu pod ključem "error"
function zberiNapake(vrednost) {
  if (Array.isArray(vrednost)) return vrednost.flatMap(zberiNapake);
  if (vrednost && typeof vrednost === 'object') {
    const lastna = vrednost.error ? [vrednost.error.message || JSON.stringify(vrednost.error)] : [];
    return [...lastna, ...Object.entries(vrednost).filter(([k]) => k !== 'error').flatMap(([, v]) => zberiNapake(v))];
  }
  return [];
}

function preberi(datoteka) {
  return datoteka && fs.existsSync(datoteka) ? fs.readFileSync(datoteka, 'utf8') : '';
}

function povzetekAgentScan({ izhod, datotekaJson, datotekaLog }) {
  if (izhod === 'manjka-zeton') {
    return {
      neuspeh: false,
      telo: '## ⚠️ Varnostni pregled konfiguracije agenta – preskočen\n\n' +
        'V repozitoriju ni skrivnosti `SNYK_TOKEN` (Settings → Secrets and variables → Actions).',
    };
  }
  const surovo = preberi(datotekaJson);
  const log = preberi(datotekaLog).replace(/\u001b\[[0-9;]*m/g, '').trim();
  let najdbe = [];
  let napake = [];
  let razclenjeno = true;
  try {
    const json = JSON.parse(surovo);
    najdbe = prestejNajdbe(json);
    napake = [...new Set(zberiNapake(json))];
  } catch {
    razclenjeno = false;
  }
  // Najdbe ali neveljaven izpis pomenijo neuspeh. Napaka storitve (npr. dnevna omejitev) ni
  // varnostna najdba: pregled označimo kot nedokončan in ga je treba ponoviti.
  const neuspeh = !razclenjeno || najdbe.length > 0 || (izhod !== '0' && napake.length === 0);
  let stanje;
  if (!razclenjeno) stanje = `❌ skener ni vrnil veljavnega JSON (izhodna koda \`${izhod}\`)`;
  else if (najdbe.length > 0) stanje = `❌ ${najdbe.length} najdb`;
  else if (napake.length > 0) stanje = '⚠️ pregled ni dokončan – napaka storitve Snyk (ponovi zagon pozneje)';
  else if (izhod !== '0') stanje = `❌ skener je končal z izhodno kodo \`${izhod}\``;
  else stanje = '✅ brez najdb';

  const vrstice = [
    '## Varnostni pregled konfiguracije agenta (Snyk Agent Scan)',
    '',
    `**Rezultat:** ${stanje}`,
    '',
    'Pregledano: `.mcp.json` in vse veščine v `.claude/skills/`. Strežniki MCP med pregledom niso bili zagnani.',
  ];
  if (napake.length) {
    vrstice.push('', '**Napake skenerja:**', ...napake.map((n) => `- ${String(n).split('\n')[0].slice(0, 300)}`));
  }
  if (najdbe.length) {
    vrstice.push('', '| Mesto v izpisu | Najdba |', '|---|---|');
    for (const { pot, najdba } of najdbe.slice(0, 50)) {
      const opis = typeof najdba === 'string' ? najdba : JSON.stringify(najdba);
      vrstice.push(`| \`${pot}\` | ${opis.replace(/\|/g, '\\|').slice(0, 300)} |`);
    }
  }
  vrstice.push(
    '',
    '<details><summary>Izpis JSON</summary>\n\n```json',
    surovo.slice(0, 40000) || '(prazno)',
    '```\n</details>'
  );
  if (log) vrstice.push('', '<details><summary>Dnevnik skenerja</summary>\n\n```', log.slice(0, 10000), '```\n</details>');
  return { telo: vrstice.join('\n'), neuspeh };
}

module.exports = { povzetekAgentScan, prestejNajdbe, zberiNapake };
