// Membros da casa, agrupados por cargo, do primeiro ao último.
import { api } from './api.js';
import { h, carregar, mesAno, numero, montarLayout } from './comum.js';

montarLayout();

carregar(
  document.getElementById('hierarquia'),
  () => api('/api/membros'),
  ({ itens }) => {
    const contagem = document.getElementById('contagem');
    if (!itens.length) {
      contagem.textContent = 'A casa ainda não tem membros cadastrados.';
      return null;
    }
    const emServico = itens.filter((m) => m.em_servico).length;
    contagem.textContent = `${numero(itens.length)} ${itens.length === 1 ? 'membro' : 'membros'}, ${numero(emServico)} em serviço agora.`;

    const grupos = new Map();
    for (const m of itens) {
      if (!grupos.has(m.cargo.id)) grupos.set(m.cargo.id, { cargo: m.cargo, membros: [] });
      grupos.get(m.cargo.id).membros.push(m);
    }
    return h(
      'div',
      { class: 'hierarquia' },
      [...grupos.values()].map((g, i) =>
        h(
          'section',
          { class: `posto${i === 0 ? ' posto--primeiro' : ''}` },
          h(
            'h2',
            {},
            g.cargo.nome,
            h(
              'small',
              {},
              `${numero(g.membros.length)} ${g.membros.length === 1 ? 'membro' : 'membros'}`,
            ),
          ),
          h(
            'ul',
            {},
            g.membros.map((m) =>
              h(
                'li',
                {},
                h('strong', {}, m.nome),
                m.exercito
                  ? h(
                      'span',
                      {},
                      m.exercito === 'mantos_dourados' ? 'Mantos Dourados' : 'Targaryen',
                    )
                  : null,
                h('span', {}, `Na casa desde ${mesAno(m.desde)}`),
                m.em_servico ? h('span', { class: 'brasa' }, 'Em serviço') : null,
              ),
            ),
          ),
        ),
      ),
    );
  },
);
