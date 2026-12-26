// Omejitev popravkov agenta (naloga 9 – zanka agenta).
// Ko CI pade ali pregledovalec (ločen pregled Pullfrog) najde težave, Pullfrog sam popravi svoj PR. Da ne porabimo
// preveč žetonov, so dovoljeni največ 3 poskusi popravka. Poskus = commit, ki ga agent
// potisne, potem ko je PR že odprt. Ko so 3 poskusi porabljeni in težava še vedno obstaja,
// ta skripta doda oznako needs-human in delo preda človeku. Pullfrog po AGENTS.md na PR-ju
// z oznako needs-human ne dela več.

const { OZNAKA_CLOVEK, jeAgent, preveriInZapisi, preberiPreverjanjePregleda } = require('./pravila-zdruzevanja.cjs');

const NAJVEC_POPRAVKOV = 3;

/**
 * @param {object} vhod
 * @param {number} vhod.popravki       število commitov po odprtju PR-ja
 * @param {boolean} vhod.ciNeuspel     ali je zadnji zagon CI/CD na zadnjem commitu padel
 * @param {number} vhod.ugotovitve     > 0, če ločen pregledovalec na zadnjem commitu ni zadovoljen
 *                                     (pullfrog-approval = failure ali komentarji v pregledu Copilot)
 * @param {boolean} vhod.zahtevaneSpremembe  ali kdo zahteva spremembe (CHANGES_REQUESTED)
 * @param {boolean} vhod.zeOznacen     ali PR že ima needs-human
 */
function odlociOmejitev({ popravki, ciNeuspel, ugotovitve, zahtevaneSpremembe, zeOznacen }) {
  if (zeOznacen) return { predaj: false, razlog: 'PR že ima oznako needs-human' };
  const tezava = ciNeuspel || ugotovitve > 0 || zahtevaneSpremembe;
  if (popravki > NAJVEC_POPRAVKOV) {
    return { predaj: true, razlog: `agent je potisnil ${popravki} popravkov (največ ${NAJVEC_POPRAVKOV})` };
  }
  if (popravki === NAJVEC_POPRAVKOV && tezava) {
    return { predaj: true, razlog: `po ${NAJVEC_POPRAVKOV} poskusih popravka težava še vedno obstaja` };
  }
  return { predaj: false, razlog: tezava ? `poskus ${popravki + 1}/${NAJVEC_POPRAVKOV} je še na voljo` : 'ni težav' };
}

// Iz dogodka ugotovi številko PR-ja (pull_request, pull_request_review, check_run ali workflow_run).
async function stevilkaIzDogodka({ github, context }) {
  const p = context.payload;
  if (p.pull_request) return p.pull_request.number;
  if (p.check_run?.pull_requests?.length > 0) return p.check_run.pull_requests[0].number;
  const zagon = p.workflow_run;
  if (!zagon) return null;
  if (zagon.pull_requests?.length > 0) return zagon.pull_requests[0].number;
  const { data } = await github.rest.repos.listPullRequestsAssociatedWithCommit({ ...context.repo, commit_sha: zagon.head_sha });
  return data.find((pr) => pr.state === 'open')?.number ?? null;
}

async function zadnjiCiNeuspel({ github, context, sha }) {
  const { data } = await github.rest.actions.listWorkflowRunsForRepo({ ...context.repo, head_sha: sha, per_page: 50 });
  const ci = data.workflow_runs.filter((z) => z.name === 'CI/CD' && z.status === 'completed');
  return ci.length > 0 && ['failure', 'timed_out'].includes(ci[0].conclusion);
}

async function preveriOmejitev({ github, context, core }) {
  const stevilka = await stevilkaIzDogodka({ github, context });
  if (!stevilka) return console.log('Dogodek ni povezan z odprtim PR-jem.');
  const { owner, repo } = context.repo;
  const { data: pr } = await github.rest.pulls.get({ owner, repo, pull_number: stevilka });
  if (pr.state !== 'open' || !jeAgent(pr.user.login)) return console.log(`#${stevilka} ni odprt PR agenta – preskočim.`);

  const commiti = await github.paginate(github.rest.pulls.listCommits, { owner, repo, pull_number: stevilka, per_page: 100 });
  const odprtje = new Date(pr.created_at);
  const popravki = commiti.filter((c) => new Date(c.commit.committer.date) > odprtje).length;

  const pregledi = await github.paginate(github.rest.pulls.listReviews, { owner, repo, pull_number: stevilka, per_page: 100 });
  const naGlavi = pregledi.filter((r) => r.commit_id === pr.head.sha);
  const zadnjiCopilot = naGlavi.filter((r) => /copilot/i.test(r.user?.login ?? '')).at(-1);
  let ugotovitve = (await preberiPreverjanjePregleda({ github, context, sha: pr.head.sha })) === 'failure' ? 1 : 0;
  if (zadnjiCopilot) {
    const { data: komentarji } = await github.rest.pulls.listCommentsForReview({ owner, repo, pull_number: stevilka, review_id: zadnjiCopilot.id, per_page: 100 });
    ugotovitve += komentarji.length;
  }

  const odlocitev = odlociOmejitev({
    popravki,
    ciNeuspel: await zadnjiCiNeuspel({ github, context, sha: pr.head.sha }),
    ugotovitve,
    zahtevaneSpremembe: naGlavi.some((r) => r.state === 'CHANGES_REQUESTED'),
    zeOznacen: pr.labels.some((o) => o.name === OZNAKA_CLOVEK),
  });
  console.log(`#${stevilka}: popravki=${popravki}, ugotovitve=${ugotovitve} → ${odlocitev.razlog}`);

  if (odlocitev.predaj) {
    await github.rest.issues.addLabels({ owner, repo, issue_number: stevilka, labels: [OZNAKA_CLOVEK] });
    await github.rest.issues.createComment({
      owner, repo, issue_number: stevilka,
      body: `🛑 **Omejitev popravkov dosežena** – ${odlocitev.razlog}.\n\nDodal sem oznako \`${OZNAKA_CLOVEK}\`: agent na tem PR-ju ne dela več, nadaljevati mora človek (popravi sam ali da agentu natančnejša navodila in odstrani oznako). Združitev je zdaj mogoča le s človeško potrditvijo zadnje različice.`,
    });
  }
  // Oznake, ki jih doda GITHUB_TOKEN, ne sprožijo novih workflowov, zato pravila preverimo kar tu.
  await preveriInZapisi({ github, context, core, stevilka });
}

module.exports = { odlociOmejitev, preveriOmejitev, NAJVEC_POPRAVKOV };
