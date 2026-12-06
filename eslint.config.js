import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';

const unusedVars = [
  'error',
  { argsIgnorePattern: '^_', varsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_', caughtErrors: 'none' },
];

export default [
  // build output and the test reports Playwright writes (its trace viewer is minified code)
  { ignores: ['**/dist/**', '**/node_modules/**', 'server/.data/**', '**/coverage/**', 'e2e/report/**', 'e2e/results/**'] },

  js.configs.recommended,

  // Node: API, scripts, shared rules, tooling
  {
    files: ['server/**/*.js', 'packages/shared/**/*.js', 'api/**/*.js', 'scripts/**/*.{js,mjs}', '*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.node },
    rules: { 'no-unused-vars': unusedVars },
  },

  // React: both apps + the shared component library
  {
    files: ['apps/**/*.{js,jsx}', 'packages/ui/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { ...reactHooks.configs.flat.recommended.plugins, ...reactRefresh.configs.vite.plugins },
    rules: {
      ...reactHooks.configs.flat.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      'no-unused-vars': unusedVars,
    },
  },

  // The component library and app entry files intentionally export helpers next to components
  {
    files: ['packages/ui/**/*.{js,jsx}', 'apps/*/src/router.jsx', 'apps/*/src/main.jsx', 'apps/*/vite.config.js'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },

  // Vite config files run in Node
  {
    files: ['apps/*/vite.config.js', 'vite.shared.js'],
    languageOptions: { globals: globals.node },
  },

  // End-to-end tests: Node, plus code that runs inside the browser page
  {
    files: ['e2e/**/*.{js,mjs}'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.node, ...globals.browser } },
    rules: { 'no-unused-vars': unusedVars },
  },
];
