// Página inicial: frase, notícias, a casa em números e a lista de formulários.
import { api } from './api.js';
import {
  h,
  vazio,
  icone,
  carregar,
  comMarcadores,
  elementoTempo,
  numero,
  montarLayout,
} from './comum.js';
import { casa } from './conteudo.js';
import { prepararOvo } from './dragao.js';
import { acenderFagulhas } from './fagulhas.js';

montarLayout();
const fagulhas = acenderFagulhas(document.getElementById('fagulhas'));
prepararOvo(document.getElementById('ovo'), document.getElementById('ovo-aviso'), fagulhas);

document.getElementById('frase').textContent = casa.frase;
document
  .getElementById('sobre')
  .append(
    h('h3', { class: 'casa__lema' }, casa.lema),
    ...casa.sobre.map((p) => h('p', {}, comMarcadores(p))),
  );

carregar(
  document.getElementById('rol'),
  () => api('/api/formularios'),
  ({ itens }) => {
    if (!itens.length) return vazio('Nenhum formulário aberto no momento.');
    return h(
      'ul',
      { class: 'rol' },
      itens.map((f) =>
        h(
          'li',
          {},
          h(
            'a',
            { href: `/formularios.html#${f.id}` },
            icone(f.icone),
            h('strong', {}, f.titulo),
            h('span', {}, f.descricao),
            h('em', { 'aria-hidden': 'true' }, 'Preencher'),
          ),
        ),
      ),
    );
  },
);

carregar(
  document.getElementById('noticias'),
  () => api('/api/noticias'),
  ({ itens }) => {
    if (!itens.length) return vazio('A casa ainda não publicou nenhuma notícia.');
    const [primeira, ...outras] = itens;
    return h(
      'div',
      { class: 'noticias-inicio' },
      h(
        'article',
        { class: 'edito edito--principal' },
        h('p', { class: 'edito__data' }, elementoTempo(primeira.publicada_em)),
        h(
          'h3',
          { class: 'edito__titulo' },
          h('a', { href: `/noticias.html?id=${primeira.id}` }, primeira.titulo),
        ),
        h('p', { class: 'edito__resumo' }, primeira.resumo),
        h(
          'p',
          {},
          h('a', { class: 'link-seta', href: `/noticias.html?id=${primeira.id}` }, 'Ler a notícia'),
        ),
      ),
      h(
        'div',
        {},
        outras.length
          ? h(
              'ul',
              { class: 'lista-editos' },
              outras
                .slice(0, 3)
                .map((n) =>
                  h(
                    'li',
                    {},
                    h('span', { class: 'edito__data' }, elementoTempo(n.publicada_em)),
                    h('a', { href: `/noticias.html?id=${n.id}` }, n.titulo),
                  ),
                ),
            )
          : null,
        h('p', {}, h('a', { class: 'link-seta', href: '/noticias.html' }, 'Todas as notícias')),
      ),
    );
  },
);

carregar(
  document.getElementById('numeros'),
  () => api('/api/resumo'),
  (r) =>
    h(
      'dl',
      { class: 'casa__numeros' },
      h('div', {}, h('dt', {}, 'Membros na casa'), h('dd', {}, numero(r.membros))),
      h('div', {}, h('dt', {}, 'Em serviço agora'), h('dd', {}, numero(r.em_servico))),
      h('a', { class: 'link-seta', href: '/membros.html' }, 'Ver os membros'),
    ),
);
