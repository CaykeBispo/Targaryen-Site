// Notícias: a lista com paginação ou, com ?id=, a notícia inteira.
import { api } from './api.js';
import { h, vazio, icone, carregar, elementoTempo, montarLayout } from './comum.js';

montarLayout();

const alvo = document.getElementById('pagina');
const parametros = new URLSearchParams(location.search);
const id = parametros.get('id');

if (id && /^\d+$/.test(id)) {
  carregar(
    alvo,
    () => api(`/api/noticias/${id}`),
    (n) => {
      document.title = `${n.titulo} — Casa Targaryen`;
      return h(
        'article',
        { class: 'materia' },
        h(
          'a',
          { class: 'link-seta', href: '/noticias.html' },
          icone('voltar'),
          '\u00a0Todas as notícias',
        ),
        h('p', { class: 'edito__data' }, elementoTempo(n.publicada_em), `, por ${n.autor}`),
        h('h1', {}, n.titulo),
        h('hr', { class: 'fio' }),
        h(
          'div',
          { class: 'materia__corpo' },
          n.corpo.split(/\n{2,}/).map((p) => h('p', {}, p)),
        ),
      );
    },
  );
} else {
  const pagina = Math.max(1, Number(parametros.get('pagina')) || 1);
  carregar(
    alvo,
    () => api('/api/noticias', { busca: { pagina } }),
    (r) => [
      h(
        'div',
        { class: 'pagina__topo' },
        h('h1', {}, 'Notícias'),
        h('p', {}, 'O que a casa decidiu, convocou e comemorou.'),
      ),
      r.itens.length
        ? h(
            'div',
            { class: 'noticias-lista' },
            r.itens.map((n) =>
              h(
                'article',
                { class: 'edito' },
                h('p', { class: 'edito__data' }, elementoTempo(n.publicada_em)),
                h(
                  'h2',
                  { class: 'edito__titulo' },
                  h('a', { href: `/noticias.html?id=${n.id}` }, n.titulo),
                ),
                h('p', { class: 'edito__resumo' }, n.resumo),
              ),
            ),
          )
        : vazio('A casa ainda não publicou nenhuma notícia.'),
      r.total_paginas > 1
        ? h(
            'nav',
            { class: 'paginacao', 'aria-label': 'Páginas de notícias' },
            r.pagina > 1
              ? h(
                  'a',
                  {
                    class: 'botao botao--fio botao--menor',
                    href: `/noticias.html?pagina=${r.pagina - 1}`,
                  },
                  'Mais novas',
                )
              : null,
            h('span', { class: 'secundario' }, `Página ${r.pagina} de ${r.total_paginas}`),
            r.pagina < r.total_paginas
              ? h(
                  'a',
                  {
                    class: 'botao botao--fio botao--menor',
                    href: `/noticias.html?pagina=${r.pagina + 1}`,
                  },
                  'Mais antigas',
                )
              : null,
          )
        : null,
    ],
  );
}
