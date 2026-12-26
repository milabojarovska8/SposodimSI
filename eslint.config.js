// Korenska nastavitev ESLint. MegaLinter (JAVASCRIPT_ES) linter vklopi samo, če v korenu najde
// eslint.config.js. Za kodo veljajo nastavitve posameznih paketov (backend/, frontend/, mcp-server/, e2e/):
// ESLint 10 za vsako datoteko uporabi najbližji eslint.config.js. Ta datoteka velja le za datoteke v korenu.
module.exports = [
  {
    files: ['*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'commonjs', globals: { module: 'writable' } },
  },
];
