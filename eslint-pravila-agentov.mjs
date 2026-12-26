// Skupna pravila ESLint za vse pakete (backend, frontend, mcp-server, e2e).
// Lovijo pogoste bližnjice pri razvoju z agenti in težave z vzdržljivostjo.
// Uvozijo jih eslint.config.js posameznih paketov; uporablja jih tudi MegaLinter (JAVASCRIPT_ES).

const TESTNE_FUNKCIJE = '/^(test|it|describe|suite)$/';

export const pravilaAgentov = {
  // --- Potencialne napake ---
  // Prazen catch "pogoltne" napako (agent jo skrije, namesto da jo obravnava)
  'no-empty': ['error', { allowEmptyCatch: false }],
  // catch, ki napako le ponovno vrže, ne naredi ničesar
  'no-useless-catch': 'error',
  'no-unreachable': 'error',
  'no-fallthrough': 'error',
  'no-unsafe-finally': 'error',

  // --- Vzdržljivost ---
  complexity: ['error', { max: 12 }],
  'max-depth': ['error', 4],
  'max-params': ['error', 5],
  'max-nested-callbacks': ['error', 4],
  'no-warning-comments': ['warn', { terms: ['todo', 'fixme', 'xxx'], location: 'start' }],

  // --- Bližnjice agentov ---
  'no-restricted-syntax': [
    'error',
    {
      // throw new Error('Not implemented') / 'TODO' – nedokončana implementacija
      selector:
        "ThrowStatement > NewExpression[callee.name=/Error$/] > Literal[value=/not (yet )?implemented|nedokon|^todo/i]",
      message: 'Nedokončana implementacija (Not implemented / TODO). Dokončaj kodo ali odstrani funkcijo.',
    },
    {
      // test.only / test.skip / describe.only / it.skip …
      selector: `CallExpression[callee.object.name=${TESTNE_FUNKCIJE}][callee.property.name=/^(only|skip|todo)$/]`,
      message: 'Pozabljen test.only / test.skip / test.todo – ta test (ali vsi ostali) se ne izvede.',
    },
    {
      // node:test: test('ime', { only: true }, …) ali { skip: true }
      selector: `CallExpression[callee.name=${TESTNE_FUNKCIJE}] > ObjectExpression > Property[key.name=/^(only|skip|todo)$/]`,
      message: 'Test je izločen z možnostjo only/skip/todo.',
    },
  ],
};
