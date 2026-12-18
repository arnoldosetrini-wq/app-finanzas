// Revisión del código con ESLint: busca errores comunes antes de probar la app.
// Correr con: npm run lint
const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  // tipos.js solo describe los datos para el editor; no es código que se ejecute.
  { ignores: ['node_modules/', 'test-results/', 'playwright-report/', 'tipos.js'] },
  js.configs.recommended,
  {
    // La app: scripts clásicos del navegador (sin módulos), que comparten window.App.
    files: ['logica.js', 'cifrado.js', 'tipos.js', 'sw.js', 'app/**/*.js'],
    languageOptions: {
      ecmaVersion: 2020,
      sourceType: 'script',
      globals: { ...globals.browser, ...globals.serviceworker, module: 'readonly' }
    },
    rules: {
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }],
      eqeqeq: ['error', 'smart'],
      'no-var': 'off'
    }
  },
  {
    // Pruebas y configuración: corren en Node.
    files: ['tests/**/*.js', '*.config.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: { ...globals.node, ...globals.browser }
    },
    rules: { 'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }] }
  }
];
