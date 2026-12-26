// Pomožne funkcije za komentarje k PR iz GitHub Actions (uporablja actions/github-script).
// Vsako preverjanje ima svojo skrito oznako, zato ob novem pushu posodobi svoj komentar,
// namesto da bi dodalo novega.
const fs = require('node:fs');

const NAJVEC_ZNAKOV = 60000; // GitHub dovoli do 65 536 znakov na komentar

async function objaviKomentar({ github, context, oznaka, telo, stevilka: podanaStevilka }) {
  const stevilka = podanaStevilka ?? context.payload.pull_request?.number;
  if (!stevilka) return;
  const { owner, repo } = context.repo;
  const vsebina = `<!-- ${oznaka} -->\n${telo}`.slice(0, NAJVEC_ZNAKOV);
  const komentarji = await github.paginate(github.rest.issues.listComments, {
    owner, repo, issue_number: stevilka, per_page: 100,
  });
  const obstojec = komentarji.find((k) => k.body?.startsWith(`<!-- ${oznaka} -->`));
  if (obstojec) {
    await github.rest.issues.updateComment({ owner, repo, comment_id: obstojec.id, body: vsebina });
  } else {
    await github.rest.issues.createComment({ owner, repo, issue_number: stevilka, body: vsebina });
  }
}

// Zbere vse teste iz JSON poročila Playwright (gnezdeni "suites")
function zberiTeste(suite, pot = []) {
  const ime = suite.title ? [...pot, suite.title] : pot;
  const lastni = (suite.specs || []).flatMap((spec) =>
    spec.tests.map((t) => ({
      naslov: [...ime, spec.title].filter(Boolean).join(' › '),
      izid: t.results.at(-1)?.status ?? 'skipped',
      napaka: t.results.at(-1)?.error?.message ?? '',
    }))
  );
  return [...lastni, ...(suite.suites || []).flatMap((s) => zberiTeste(s, ime))];
}

function e2ePovzetek({ datotekaJson, izid, videoUrl, porociloUrl, zagonUrl }) {
  let testi = [];
  if (datotekaJson && fs.existsSync(datotekaJson)) {
    const porocilo = JSON.parse(fs.readFileSync(datotekaJson, 'utf8'));
    testi = (porocilo.suites || []).flatMap((s) => zberiTeste(s));
  }
  const uspeli = testi.filter((t) => t.izid === 'passed');
  const padli = testi.filter((t) => ['failed', 'timedOut', 'interrupted'].includes(t.izid));
  const ok = izid === 'success' && padli.length === 0;

  const vrstice = [
    `## ${ok ? '✅' : '❌'} E2E testi (Playwright)`,
    '',
    `**${uspeli.length}/${testi.length}** testov uspešnih${padli.length ? `, **${padli.length}** padlo` : ''}.`,
    '',
    '| Izid | Test |',
    '|---|---|',
    ...testi.map((t) => `| ${t.izid === 'passed' ? '✅' : '❌'} | ${t.naslov} |`),
  ];
  if (padli.length) {
    vrstice.push('', '### Padli testi');
    for (const t of padli) {
      const napaka = t.napaka.replace(/\u001b\[[0-9;]*m/g, '').split('\n').slice(0, 6).join('\n');
      vrstice.push('', `**${t.naslov}**`, '```', napaka, '```');
    }
  }
  if (!ok && videoUrl) {
    vrstice.push('', `🎥 **Videoposnetek neuspelega testa:** [prenesi artefakt e2e-videoposnetki](${videoUrl})`);
  }
  if (porociloUrl) vrstice.push('', `📄 Poročilo Playwright: [artefakt e2e-porocilo](${porociloUrl})`);
  if (zagonUrl) vrstice.push('', `[Podrobnosti zagona](${zagonUrl})`);
  return vrstice.join('\n');
}

module.exports = { objaviKomentar, e2ePovzetek, zberiTeste };
