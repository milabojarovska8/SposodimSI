---
name: write-adr
description: Use when a change introduces or changes an architecture decision in SposodimSI – a new library or service, a different way of auth, data access, API format, deployment or a business rule that affects several features – or when the user asks to record a decision (ADR).
---

# Writing an ADR

## When an ADR is needed

- Adding a dependency that shapes the architecture (ORM, state library, auth library, UI kit).
- Changing something an existing ADR decided (then the new ADR **supersedes** the old one).
- A business rule that several endpoints rely on (e.g. which loan states block a slot).
Small refactors, new endpoints that follow existing ADRs and bug fixes do **not** need an ADR.

## Steps

1. List `docs/adr/` and read the ADRs related to the topic. Do not contradict an accepted
   ADR silently and do not rewrite it – create a new one.
2. Take the next number (4 digits, e.g. `0011`) and a short Slovene kebab-case title:
   `docs/adr/0011-<kratek-naslov>.md`.
3. Follow `docs/adr/adr-template-minimal.md`, written in Slovene like ADR 0010:
   `# Naslov`, `- Status: …`, `## Kontekst in problem`, `## Obravnavane alternative`,
   `## Sprejeta odločitev` (with `### Posledice`). Name at least one rejected alternative and why.
4. Status: `predlagano` while the PR is open; the user changes it to `sprejeto`.
5. If it replaces an older ADR, add to the old one only a line `Nadomeščeno z ADR 00NN`
   (ask the user first – existing ADRs are protected in AGENTS.md).
6. Link the ADR from the README "Dokumentacija" section if the README lists ADRs.
