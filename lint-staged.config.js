import { defineConfig } from 'lint-staged/config';

// Os padrões não se sobrepõem: assim dois comandos nunca mexem no mesmo arquivo ao mesmo tempo.
export default defineConfig({
  '*.{js,mjs,cjs}': ['eslint --fix', 'prettier --write'],
  '*.{html,css,json,md,yml,yaml}': 'prettier --write',
});
