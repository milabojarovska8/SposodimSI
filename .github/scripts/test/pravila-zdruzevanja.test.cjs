// Testi pravil združevanja: node --test .github/scripts/test/
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oceniPravila, obcutljivaDatoteka } = require('../pravila-zdruzevanja.cjs');
const { odlociOmejitev } = require('../zanka-popravkov.cjs');

const GLAVA = 'a'.repeat(40);
const copilot = (komentarji, sha = GLAVA) => ({
  avtor: 'copilot-pull-request-reviewer', jeBot: true, stanje: 'COMMENTED', sha, steviloKomentarjev: komentarji, imaPravico: false,
});
const clovek = (stanje = 'APPROVED', sha = GLAVA, avtor = 'milabojarovska8') => ({
  avtor, jeBot: false, stanje, sha, steviloKomentarjev: 0, imaPravico: true,
});

function pr(spremembe = {}) {
  return {
    avtorPr: 'pullfrog',
    osnutek: false,
    glavaSha: GLAVA,
    oznakePr: [],
    issueji: [{ stevilka: 1, tip: 'Bug', oznake: ['size:small'] }],
    datoteke: ['frontend/src/views/KatalogView.vue'],
    steviloDatotek: 1,
    pregledi: [],
    ...spremembe,
  };
}

test('majhen Bug brez ugotovitev pregleda se združi samodejno', () => {
  const r = oceniPravila(pr({ pregledi: [copilot(0)] }));
  assert.equal(r.stanje, 'success');
  assert.equal(r.samodejno, true);
});

test('majhen Task se prav tako združi samodejno', () => {
  const r = oceniPravila(pr({ issueji: [{ stevilka: 2, tip: 'Task', oznake: ['size:small'] }], pregledi: [copilot(0)] }));
  assert.equal(r.stanje, 'success');
});

test('ločen pregled Pullfrog (pullfrog-approval) odloča pri majhnih issue-jih', () => {
  const ok = oceniPravila(pr({ preverjanjePregleda: 'success' }));
  assert.equal(ok.stanje, 'success');
  assert.equal(ok.samodejno, true);
  const tezave = oceniPravila(pr({ preverjanjePregleda: 'failure' }));
  assert.equal(tezave.stanje, 'failure');
  assert.match(tezave.opis, /Pullfrog/);
  // pri velikem issue-ju odobritev pregledovalca ne zadošča – potreben je človek
  const velik = { issueji: [{ stevilka: 10, tip: 'Bug', oznake: ['size:large'] }] };
  assert.equal(oceniPravila(pr({ ...velik, preverjanjePregleda: 'success' })).stanje, 'pending');
});

test('brez pregleda zadnje različice čaka', () => {
  assert.equal(oceniPravila(pr()).stanje, 'pending');
  assert.equal(oceniPravila(pr({ pregledi: [copilot(0, 'b'.repeat(40))] })).stanje, 'pending');
});

test('ugotovitve pregledovalca blokirajo združitev', () => {
  const r = oceniPravila(pr({ pregledi: [copilot(2)] }));
  assert.equal(r.stanje, 'failure');
  assert.match(r.opis, /2 ugotovitev/);
});

test('size:large potrebuje človeka tudi pri čistem pregledu', () => {
  const r = oceniPravila(pr({ issueji: [{ stevilka: 3, tip: 'Bug', oznake: ['size:large'] }], pregledi: [copilot(0)] }));
  assert.equal(r.stanje, 'pending');
  assert.match(r.opis, /človeška potrditev/);
});

test('Feature potrebuje človeka, potrditev zadnje različice ga spusti naprej', () => {
  const feature = { issueji: [{ stevilka: 4, tip: 'Feature', oznake: ['size:small'] }] };
  assert.equal(oceniPravila(pr({ ...feature, pregledi: [copilot(0)] })).stanje, 'pending');
  assert.equal(oceniPravila(pr({ ...feature, pregledi: [copilot(0), clovek()] })).stanje, 'success');
});

test('potrditev starejšega commita ne velja', () => {
  const r = oceniPravila(pr({ oznakePr: ['needs-human'], pregledi: [clovek('APPROVED', 'c'.repeat(40))] }));
  assert.equal(r.stanje, 'pending');
});

test('avtor ne more potrditi svojega PR-ja, bot ali uporabnik brez pravic tudi ne', () => {
  const velik = { issueji: [{ stevilka: 5, tip: 'Task', oznake: ['size:large'] }] };
  assert.equal(oceniPravila(pr({ ...velik, avtorPr: 'mila', pregledi: [clovek('APPROVED', GLAVA, 'mila')] })).stanje, 'pending');
  assert.equal(oceniPravila(pr({ ...velik, pregledi: [{ ...clovek(), jeBot: true }] })).stanje, 'pending');
  assert.equal(oceniPravila(pr({ ...velik, pregledi: [{ ...clovek(), imaPravico: false }] })).stanje, 'pending');
});

test('needs-human na PR-ju ali issue-ju zahteva človeka', () => {
  assert.equal(oceniPravila(pr({ oznakePr: ['needs-human'], pregledi: [copilot(0)] })).stanje, 'pending');
  const issue = [{ stevilka: 6, tip: 'Bug', oznake: ['size:small', 'needs-human'] }];
  assert.equal(oceniPravila(pr({ issueji: issue, pregledi: [copilot(0)] })).stanje, 'pending');
});

test('občutljive datoteke zahtevajo človeka', () => {
  const r = oceniPravila(pr({ datoteke: ['.github/workflows/ci-cd.yml', 'AGENTS.md'], pregledi: [copilot(0)] }));
  assert.equal(r.stanje, 'pending');
  assert.match(r.razlogi.join(), /občutljive datoteke/);
});

test('manjkajoč issue, tip ali velikost zahteva človeka', () => {
  assert.equal(oceniPravila(pr({ issueji: [], pregledi: [copilot(0)] })).stanje, 'pending');
  assert.equal(oceniPravila(pr({ issueji: [{ stevilka: 7, tip: null, oznake: ['size:small'] }], pregledi: [copilot(0)] })).stanje, 'pending');
  assert.equal(oceniPravila(pr({ issueji: [{ stevilka: 8, tip: 'Bug', oznake: ['size:small', 'size:large'] }], pregledi: [copilot(0)] })).stanje, 'pending');
  assert.equal(oceniPravila(pr({ issueji: [{ stevilka: 9, tip: 'Bug', oznake: [] }], pregledi: [copilot(0)] })).stanje, 'pending');
});

test('zahtevane spremembe blokirajo, dokler jih isti pregledovalec ne umakne', () => {
  assert.equal(oceniPravila(pr({ pregledi: [copilot(0), clovek('CHANGES_REQUESTED')] })).stanje, 'failure');
  assert.equal(oceniPravila(pr({ pregledi: [clovek('CHANGES_REQUESTED'), clovek('DISMISSED'), copilot(0)] })).stanje, 'success');
});

test('osnutek čaka', () => {
  assert.equal(oceniPravila(pr({ osnutek: true, pregledi: [copilot(0)] })).stanje, 'pending');
});

test('prepoznavanje občutljivih datotek', () => {
  for (const pot of ['.github/workflows/pullfrog.yml', '.claude/settings.json', '.mcp.json', 'AGENTS.md', 'backend/db/01-schema.sql',
    'deploy/Dockerfile', 'backend/package.json', 'frontend/package-lock.json', 'backend/.env', 'e2e/eslint.config.js', 'trivy.yaml']) {
    assert.equal(obcutljivaDatoteka(pot), true, pot);
  }
  for (const pot of ['backend/src/services/oprema.js', 'frontend/src/views/ZamudeView.vue', 'docs/specs/003-x/spec.md', 'e2e/tests/01-katalog.spec.js']) {
    assert.equal(obcutljivaDatoteka(pot), false, pot);
  }
});

test('omejitev popravkov: po 3 neuspešnih poskusih preda človeku', () => {
  const osnova = { ciNeuspel: false, ugotovitve: 0, zahtevaneSpremembe: false, zeOznacen: false };
  assert.equal(odlociOmejitev({ ...osnova, popravki: 0, ciNeuspel: true }).predaj, false);
  assert.equal(odlociOmejitev({ ...osnova, popravki: 2, ugotovitve: 1 }).predaj, false);
  assert.equal(odlociOmejitev({ ...osnova, popravki: 3 }).predaj, false);
  assert.equal(odlociOmejitev({ ...osnova, popravki: 3, ciNeuspel: true }).predaj, true);
  assert.equal(odlociOmejitev({ ...osnova, popravki: 3, ugotovitve: 2 }).predaj, true);
  assert.equal(odlociOmejitev({ ...osnova, popravki: 4 }).predaj, true);
  assert.equal(odlociOmejitev({ ...osnova, popravki: 5, zeOznacen: true }).predaj, false);
});
