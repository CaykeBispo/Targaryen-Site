import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';

export default defineConfig([
  globalIgnores(['.venv/', '.vercel/', 'Assets/']),
  {
    files: ['**/*.{js,mjs,cjs}'],
    plugins: { js },
    extends: ['js/recommended'],
    rules: {
      // Permite tirar um campo do objeto: ({ corpo, ...resto }) => resto
      'no-unused-vars': ['error', { ignoreRestSiblings: true }],
    },
  },
  {
    files: ['site/js/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['*.config.js', '.husky/*.mjs'],
    languageOptions: { globals: globals.node },
  },
]);
