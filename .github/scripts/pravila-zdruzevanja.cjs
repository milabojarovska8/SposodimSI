// Pravila združevanja (naloga 9 – zanka agenta).
// Za vsak PR izračuna, ali se sme združiti, in rezultat zapiše kot status zadnjega commita
// z imenom "pravila-zdruzevanja". Ta status je v pravilih repozitorija (ruleset) obvezen,
// zato GitHub (in Merge Queue) PR-ja ne združi, dokler status ni zelen.
//
//   - Samodejno: issue tipa Bug ali Task z oznako size:small, brez občutljivih datotek,
//     brez oznake needs-human in pregledovalec na zadnji različici ni našel težav.
//     Pregledovalec je ločen pregled Pullfrog (vloga pregledovalca, drug model), njegovo odločitev
//     preberemo iz preverjanja "pullfrog-approval" (success = brez težav). Kot alternativa
//     šteje tudi pregled GitHub Copilot brez komentarjev.
//   - Človek: size:large, tip Feature (ali drug tip), oznaka needs-human, občutljive datoteke
//     ali manjkajoči podatki → potrebna je potrditev (Approve) človeka na ZADNJEM commitu.
//
// Čista funkcija oceniPravila() je ločena od klicev GitHub API, da jo lahko testiramo.

const OZNAKA_MALO = 'size:small';
const OZNAKA_VELIKO = 'size:large';
const OZNAKA_CLOVEK = 'needs-human';
const SAMODEJNI_TIPI = ['Bug', 'Task'];
const IME_STATUSA = 'pravila-zdruzevanja';
const PREVERJANJE_PREGLEDA = 'pullfrog-approval';

// Datoteke, pri katerih je vedno potreben človek: cevovod, nastavitve agenta, okolje, baza,
// odvisnosti in pravila analize kode.
const OBCUTLJIVE = [
  /^\.github\//,
  /^\.claude\//,
  /^\.agents\//,
  /^\.mcp\.json$/,
  /^AGENTS\.md$/i,
  /^CLAUDE\.md$/i,
  /^pullfrog\./i,
  /^deploy\//,
  /^compose\.ya?ml$/,
  /^backend\/db\//,
  /(^|\/)\.env/,
  /(^|\/)package(-lock)?\.json$/,
  /(^|\/)eslint\.config\.[cm]?js$/,
  /^eslint-pravila-agentov\.mjs$/,
  /^\.mega-linter\.ya?ml$/,
  /^\.semgrep/,
  /^\.jscpd\.json$/,
  /^trivy\.ya?ml$/,
  /(^|\/)playwright\.config\.[cm]?js$/,
];

function obcutljivaDatoteka(pot) {
  return OBCUTLJIVE.some((vzorec) => vzorec.test(pot));
}

function jeCopilot(pregled) {
  return pregled.jeBot && /copilot/i.test(pregled.avtor);
}

// Odločitev ločenega pregledovalca o ZADNJEM commitu: 'ok', 'tezave' ali null (še ni pregleda).
function odlocitevPregledovalca({ pregledi, glavaSha, preverjanjePregleda }) {
  if (preverjanjePregleda === 'success') return { izid: 'ok', kdo: 'Pullfrog (pregledovalec)' };
  if (preverjanjePregleda === 'failure') return { izid: 'tezave', kdo: 'Pullfrog (pregledovalec)', opis: 'ima odprte ugotovitve' };
  const copilot = pregledi.filter((p) => jeCopilot(p) && p.sha === glavaSha).at(-1);
  if (!copilot) return { izid: null };
  if (copilot.steviloKomentarjev > 0) return { izid: 'tezave', kdo: 'Copilot', opis: `je našel ${copilot.steviloKomentarjev} ugotovitev` };
  return { izid: 'ok', kdo: 'Copilot' };
}

// Zadnja zavezujoča odločitev vsakega pregledovalca (APPROVED / CHANGES_REQUESTED).
// Kasnejši DISMISSED odločitev izbriše, COMMENTED je ne spremeni.
function zadnjeOdlocitve(pregledi) {
  const odlocitve = new Map();
  for (const p of pregledi) {
    if (p.stanje === 'APPROVED' || p.stanje === 'CHANGES_REQUESTED') odlocitve.set(p.avtor, p);
    else if (p.stanje === 'DISMISSED') odlocitve.delete(p.avtor);
  }
  return [...odlocitve.values()];
}

// Zakaj je potreben človek? Prazen seznam = PR je primeren za samodejno združitev.
function razlogiZaCloveka({ issueji, oznakePr, datoteke, steviloDatotek }) {
  const razlogi = [];
  if (issueji.length === 0) razlogi.push('PR ni povezan z issue-jem (v opisu manjka "Closes #N")');
  if (oznakePr.includes(OZNAKA_CLOVEK)) razlogi.push('PR ima oznako needs-human');

  for (const issue of issueji) {
    const velikosti = issue.oznake.filter((o) => o === OZNAKA_MALO || o === OZNAKA_VELIKO);
    if (velikosti.length !== 1) razlogi.push(`#${issue.stevilka} nima natanko ene oznake size:small/size:large`);
    else if (velikosti[0] === OZNAKA_VELIKO) razlogi.push(`#${issue.stevilka} ima oznako size:large`);
    if (!issue.tip) razlogi.push(`#${issue.stevilka} nima nastavljenega tipa (Issue Type)`);
    else if (!SAMODEJNI_TIPI.includes(issue.tip)) razlogi.push(`#${issue.stevilka} je tipa ${issue.tip}`);
    if (issue.oznake.includes(OZNAKA_CLOVEK)) razlogi.push(`#${issue.stevilka} ima oznako needs-human`);
  }

  const obcutljive = datoteke.filter(obcutljivaDatoteka);
  if (obcutljive.length > 0) {
    razlogi.push(`spremenjene občutljive datoteke: ${obcutljive.slice(0, 5).join(', ')}${obcutljive.length > 5 ? ' …' : ''}`);
  }
  if (steviloDatotek > datoteke.length) razlogi.push('PR spreminja preveč datotek za samodejno preverjanje');
  return razlogi;
}

function izid(stanje, opis, dodatno = {}) {
  return { stanje, opis, samodejno: false, razlogi: [], ...dodatno };
}

/**
 * @param {object} vhod
 * @param {string} vhod.avtorPr        prijava avtorja PR-ja
 * @param {boolean} vhod.osnutek       ali je PR osnutek (draft)
 * @param {string} vhod.glavaSha       SHA zadnjega commita PR-ja
 * @param {string[]} vhod.oznakePr     oznake na PR-ju
 * @param {{stevilka:number, tip:string|null, oznake:string[]}[]} vhod.issueji  povezani issue-ji
 * @param {string[]} vhod.datoteke     spremenjene datoteke
 * @param {number} vhod.steviloDatotek skupno število spremenjenih datotek
 * @param {{avtor:string, jeBot:boolean, stanje:string, sha:string, steviloKomentarjev:number, imaPravico:boolean}[]} vhod.pregledi
 *        pregledi v kronološkem vrstnem redu
 * @param {string|null} [vhod.preverjanjePregleda]  zaključek preverjanja pullfrog-approval na zadnjem commitu
 */
function oceniPravila(vhod) {
  if (vhod.osnutek) return izid('pending', 'PR je osnutek (draft)');

  const razlogi = razlogiZaCloveka(vhod);
  const odlocitve = zadnjeOdlocitve(vhod.pregledi);
  const zahtevaneSpremembe = odlocitve.filter((p) => p.stanje === 'CHANGES_REQUESTED');
  if (zahtevaneSpremembe.length > 0) {
    return izid('failure', `Pregledovalec ${zahtevaneSpremembe[0].avtor} zahteva spremembe`, { razlogi });
  }

  // Človeška potrditev šteje le, če je na zadnjem commitu in je ne da avtor sam.
  const clovekPotrdil = odlocitve.some((p) => p.stanje === 'APPROVED' && !p.jeBot && p.imaPravico
    && p.sha === vhod.glavaSha && p.avtor !== vhod.avtorPr);

  if (razlogi.length > 0) {
    if (clovekPotrdil) return izid('success', 'Človek je potrdil zadnjo različico', { razlogi });
    return izid('pending', `Potrebna je človeška potrditev zadnje različice: ${razlogi[0]}`, { razlogi });
  }
  if (clovekPotrdil) return izid('success', 'Človek je potrdil zadnjo različico');

  const pregled = odlocitevPregledovalca(vhod);
  if (!pregled.izid) return izid('pending', 'Čakam na ločen pregled zadnje različice');
  if (pregled.izid === 'tezave') return izid('failure', `Pregledovalec ${pregled.kdo} ${pregled.opis} – potreben je popravek`);
  return izid('success', `Bug/Task size:small, ${pregled.kdo} brez ugotovitev – samodejna združitev dovoljena`, { samodejno: true });
}

// ---------------------------------------------------------------------------
// Branje podatkov z GitHub in zapis statusa (kliče se iz actions/github-script)

const POIZVEDBA = `
query($owner: String!, $repo: String!, $stevilka: Int!) {
  repository(owner: $owner, name: $repo) {
    pullRequest(number: $stevilka) {
      id number isDraft state headRefOid changedFiles
      author { login __typename }
      autoMergeRequest { enabledAt }
      labels(first: 50) { nodes { name } }
      files(first: 100) { nodes { path } }
      closingIssuesReferences(first: 10) {
        nodes { number issueType { name } labels(first: 50) { nodes { name } } }
      }
      reviews(first: 100) {
        nodes { state author { login __typename } commit { oid } comments { totalCount } }
      }
    }
  }
}`;

async function imaPravicoPisanja(github, context, prijava, predpomnilnik) {
  if (!predpomnilnik.has(prijava)) {
    let dovoljeno = false;
    try {
      const { data } = await github.rest.repos.getCollaboratorPermissionLevel({ ...context.repo, username: prijava });
      dovoljeno = ['admin', 'maintain', 'write'].includes(data.permission);
    } catch (napaka) {
      console.log(`Pravic za ${prijava} ni mogoče prebrati: ${napaka.message}`);
    }
    predpomnilnik.set(prijava, dovoljeno);
  }
  return predpomnilnik.get(prijava);
}

// Zaključek zadnjega preverjanja pullfrog-approval na commitu (ali null, če ga ni).
async function preberiPreverjanjePregleda({ github, context, sha }) {
  try {
    const { data } = await github.rest.checks.listForRef({ ...context.repo, ref: sha, check_name: PREVERJANJE_PREGLEDA, filter: 'latest' });
    const zadnje = data.check_runs.filter((c) => c.status === 'completed')
      .sort((a, b) => new Date(b.completed_at) - new Date(a.completed_at))[0];
    return zadnje?.conclusion ?? null;
  } catch (napaka) {
    console.log(`Preverjanja ${PREVERJANJE_PREGLEDA} ni mogoče prebrati: ${napaka.message}`);
    return null;
  }
}

async function preberiPr({ github, context, stevilka }) {
  const { repository } = await github.graphql(POIZVEDBA, { ...context.repo, stevilka });
  const pr = repository.pullRequest;
  const predpomnilnik = new Map();
  const pregledi = [];
  for (const r of pr.reviews.nodes) {
    const avtor = r.author?.login ?? 'ghost';
    const jeBot = r.author?.__typename === 'Bot';
    pregledi.push({
      avtor,
      jeBot,
      stanje: r.state,
      sha: r.commit?.oid,
      steviloKomentarjev: r.comments.totalCount,
      imaPravico: !jeBot && r.state === 'APPROVED' ? await imaPravicoPisanja(github, context, avtor, predpomnilnik) : false,
    });
  }
  return {
    pr,
    vhod: {
      avtorPr: pr.author?.login ?? '',
      osnutek: pr.isDraft,
      glavaSha: pr.headRefOid,
      oznakePr: pr.labels.nodes.map((o) => o.name),
      issueji: pr.closingIssuesReferences.nodes.map((i) => ({
        stevilka: i.number,
        tip: i.issueType?.name ?? null,
        oznake: i.labels.nodes.map((o) => o.name),
      })),
      datoteke: pr.files.nodes.map((d) => d.path),
      steviloDatotek: pr.changedFiles,
      pregledi,
      preverjanjePregleda: await preberiPreverjanjePregleda({ github, context, sha: pr.headRefOid }),
    },
  };
}

function jeAgent(login) {
  return /^pullfrog/i.test(login ?? '');
}

// Agentov PR ima samodejno združitev vedno vklopljeno; združi se šele, ko so vsi obvezni
// statusi (testi + pravila-zdruzevanja) zeleni. Človek jo lahko kadarkoli izklopi.
async function vklopiSamodejnoZdruzitev({ github, pr }) {
  if (pr.autoMergeRequest || pr.state !== 'OPEN' || pr.isDraft || !jeAgent(pr.author?.login)) return;
  try {
    await github.graphql(`mutation($id: ID!) {
      enablePullRequestAutoMerge(input: { pullRequestId: $id }) { clientMutationId }
    }`, { id: pr.id });
    console.log(`Samodejna združitev vklopljena za #${pr.number}`);
  } catch (napaka) {
    // npr. "clean status" ali še ni pravil – ne sme podreti preverjanja
    console.log(`Samodejne združitve ni bilo mogoče vklopiti: ${napaka.message}`);
  }
}

function povzetek(rezultat, vhod) {
  const ikona = { success: '✅', pending: '⏳', failure: '❌' }[rezultat.stanje];
  const vrstice = [
    `### ${ikona} Pravila združevanja`,
    '',
    `**Odločitev:** ${rezultat.opis}`,
    '',
    `- Povezani issue-ji: ${vhod.issueji.map((i) => `#${i.stevilka} (${i.tip ?? 'brez tipa'}; ${i.oznake.join(', ') || 'brez oznak'})`).join(', ') || 'ni'}`,
    `- Pot: ${rezultat.razlogi.length > 0 ? '**potrebna človeška potrditev zadnje različice**' : 'samodejna (Bug/Task + size:small)'}`,
  ];
  for (const razlog of rezultat.razlogi) vrstice.push(`  - ${razlog}`);
  vrstice.push('', `<sub>Zadnji commit: \`${vhod.glavaSha.slice(0, 7)}\`. Človek lahko kadarkoli izklopi samodejno združitev ali doda oznako \`needs-human\`.</sub>`);
  return vrstice.join('\n');
}

async function preveriInZapisi({ github, context, core, stevilka }) {
  const { objaviKomentar } = require('./komentarji.cjs');
  const { pr, vhod } = await preberiPr({ github, context, stevilka });
  if (pr.state !== 'OPEN') return null;
  const rezultat = oceniPravila(vhod);

  await github.rest.repos.createCommitStatus({
    ...context.repo,
    sha: vhod.glavaSha,
    state: rezultat.stanje,
    context: IME_STATUSA,
    description: rezultat.opis.slice(0, 140),
    target_url: `${context.serverUrl}/${context.repo.owner}/${context.repo.repo}/actions/runs/${context.runId}`,
  });
  const telo = povzetek(rezultat, vhod);
  await objaviKomentar({ github, context, oznaka: 'sposodimsi-pravila', telo, stevilka });
  await vklopiSamodejnoZdruzitev({ github, pr });
  core?.summary?.addRaw(telo).write();
  console.log(`#${stevilka}: ${rezultat.stanje} – ${rezultat.opis}`);
  return rezultat;
}

// V Merge Queue je odločitev že sprejeta na PR-ju; tu samo potrdimo status na commitu skupine.
async function potrdiMergeQueue({ github, context }) {
  await github.rest.repos.createCommitStatus({
    ...context.repo,
    sha: context.payload.merge_group.head_sha,
    state: 'success',
    context: IME_STATUSA,
    description: 'Pravila so bila preverjena na PR-ju pred vstopom v Merge Queue',
  });
}

module.exports = {
  oceniPravila,
  odlocitevPregledovalca,
  preberiPreverjanjePregleda,
  obcutljivaDatoteka,
  zadnjeOdlocitve,
  razlogiZaCloveka,
  jeAgent,
  preveriInZapisi,
  potrdiMergeQueue,
  IME_STATUSA,
  PREVERJANJE_PREGLEDA,
  OZNAKA_CLOVEK,
};
