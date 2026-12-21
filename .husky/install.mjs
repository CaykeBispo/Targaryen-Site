// Não instala os hooks em produção nem em CI (a Vercel define CI=1, por isso não compara com 'true').
if (process.env.NODE_ENV === 'production' || process.env.CI) {
  process.exit(0);
}
const husky = (await import('husky')).default;
console.log(husky());
