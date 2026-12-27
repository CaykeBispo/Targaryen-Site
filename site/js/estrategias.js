// Estratégias no painel: a lista, a tela de assistir e a porta de entrada do editor.
// Endereços: #/estrategias, #/estrategias/12, .../12/editar, .../12/copia e .../nova.
import { api, mensagemDeErro } from './api.js';
import { carregar, data, h, icone, vazio } from './comum.js';
import { nomeDoPublico } from './conteudo.js';
import { criarCampo, descreverPeca, figuraDaPeca } from './estrategia-campo.js';
import { montarEditor } from './estrategia-editor.js';
import { criarTocador } from './estrategia-tocador.js';

const CRIAR = 'estrategias:criar';

export function vistaEstrategias(alvo, painel) {
  const [id, acao] = location.hash.replace(/^#\/estrategias\/?/, '').split('/');
  if (!id) return lista(alvo, painel);

  const cria = painel.pode(CRIAR);
  if (id === 'nova' && cria) return montarEditor(alvo, painel, null);
  if (!/^\d+$/.test(id)) return location.replace('#/estrategias');
  const espera = h('div', { class: 'estrategia' });
  alvo.replaceChildren(espera);
  carregar(
    espera,
    () => api(`/api/estrategias/${id}`),
    (e) => {
      if (!espera.isConnected) return ''; // já trocou de tela enquanto carregava
      const lugar = h('div', { class: 'estrategia' });
      if (acao === 'editar' && e.pode_editar) montarEditor(lugar, painel, e);
      else if (acao === 'copia' && cria) montarEditor(lugar, painel, e, { copia: true });
      else lugar.append(...assistir(e, painel));
      return lugar;
    },
  );
}

// ---------- Lista ----------
function lista(alvo, painel) {
  const cria = painel.pode(CRIAR);
  const corpo = h('div', {});

  async function apagar(e) {
    if (
      !(await painel.confirmar(
        'Apagar esta estratégia?',
        `"${e.nome}" some para todo mundo e não dá para recuperar.`,
        'Apagar estratégia',
      ))
    )
      return;
    try {
      await api(`/api/estrategias/${e.id}`, { metodo: 'DELETE' });
      painel.avisar('Estratégia apagada.');
      listar();
    } catch (falha) {
      painel.avisar(mensagemDeErro(falha), 'erro');
    }
  }

  const atalho = (href, rotulo, nome) =>
    h('a', { class: 'botao-icone', href, 'aria-label': rotulo, title: rotulo }, icone(nome));

  const acoes = (e) =>
    h(
      'div',
      { class: 'tabela__acoes' },
      e.pode_editar ? atalho(`#/estrategias/${e.id}/editar`, `Corrigir ${e.nome}`, 'lapis') : null,
      atalho(`#/estrategias/${e.id}/copia`, `Fazer uma cópia de ${e.nome}`, 'copiar'),
      e.pode_editar
        ? h(
            'button',
            {
              class: 'botao-icone',
              type: 'button',
              'aria-label': `Apagar ${e.nome}`,
              title: 'Apagar',
              onclick: () => apagar(e),
            },
            icone('lixeira'),
          )
        : null,
    );

  const listar = () =>
    carregar(
      corpo,
      () => api('/api/estrategias'),
      ({ itens }) =>
        painel.tabela(
          [
            { nome: 'Estratégia' },
            { nome: 'Criada por' },
            { nome: 'Data' },
            ...(cria ? [{ nome: 'Quem vê' }, { nome: 'Ações', direita: true }] : []),
          ],
          itens.map((e) => [
            h('a', { class: 'elo-da-lista', href: `#/estrategias/${e.id}` }, e.nome),
            e.autor,
            data(e.criada_em),
            ...(cria ? [nomeDoPublico(e.publico), acoes(e)] : []),
          ]),
          vazio(
            cria
              ? 'Nenhuma estratégia ainda. Monte a primeira em "Nova estratégia".'
              : 'Nenhuma estratégia para você por enquanto. Quando houver, ela aparece aqui.',
            true,
          ),
        ),
    );

  alvo.replaceChildren(
    painel.cabecalho(
      'Estratégias',
      cria
        ? 'Os planos de batalha da casa. Você escolhe quem pode ver cada um.'
        : 'Os planos de batalha que a casa liberou para você. Clique em um para assistir.',
      cria
        ? h('a', { class: 'botao', href: '#/estrategias/nova' }, icone('mais'), 'Nova estratégia')
        : null,
    ),
    h(
      'section',
      { class: 'quadro' },
      h('h2', { class: 'so-leitor' }, 'Lista de estratégias'),
      corpo,
    ),
  );
  listar();
}

// ---------- Assistir ----------
function assistir(e, painel) {
  const { plano } = e;
  const total = plano.momentos.length;
  const campo = criarCampo({ rotulo: `Mapa da estratégia ${e.nome}` });
  const legenda = h('div', { class: 'legenda', 'aria-live': 'polite' });
  const botoes = plano.momentos.map((m, i) =>
    h(
      'button',
      { class: 'momento', type: 'button', onclick: () => tocador.irPara(i) },
      h('strong', {}, `${i + 1}. ${m.titulo || (i ? `Momento ${i + 1}` : 'Posição inicial')}`),
      m.narracao ? h('small', {}, m.narracao) : null,
    ),
  );
  let momento = -1;
  const tocador = criarTocador((quadro) => {
    campo.mostrar(quadro, plano.campo);
    if (quadro.momento === momento) return;
    momento = quadro.momento;
    const m = plano.momentos[momento];
    legenda.replaceChildren(
      h('strong', {}, `${momento + 1} de ${total}${m.titulo ? `: ${m.titulo}` : ''}`),
      m.narracao ? h('p', {}, m.narracao) : '',
    );
    botoes.forEach((b, i) =>
      i === momento ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'),
    );
    // Rola só a lista, nunca a página: quem está assistindo não pode perder o mapa de vista.
    const rolo = botoes[0].closest('ol');
    if (rolo) rolo.scrollTop = botoes[momento].offsetTop - rolo.offsetTop - 8;
  });
  tocador.definir(plano, 0);
  painel.aoSair.push(() => tocador.pausar());

  const palco = h(
    'section',
    { class: 'palco', 'aria-label': 'Estratégia em movimento' },
    h('div', { class: 'moldura' }, campo.svg),
    legenda,
    tocador.controles,
  );
  if (document.fullscreenEnabled)
    tocador.controles.append(
      h(
        'button',
        {
          class: 'botao-icone',
          type: 'button',
          'aria-label': 'Tela cheia',
          title: 'Tela cheia',
          onclick: () =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : palco
                  .requestFullscreen()
                  .catch(() =>
                    painel.avisar('O navegador não deixou abrir em tela cheia.', 'erro'),
                  ),
        },
        icone('tela-cheia'),
      ),
    );

  const cria = painel.pode(CRIAR);
  return [
    h(
      'a',
      { class: 'botao botao--quieto botao--menor estrategia__voltar', href: '#/estrategias' },
      icone('voltar'),
      'Estratégias',
    ),
    painel.cabecalho(
      e.nome,
      `Por ${e.autor}, em ${data(e.criada_em)}${cria ? `. Quem vê: ${nomeDoPublico(e.publico)}` : ''}.`,
      cria
        ? h(
            'div',
            { class: 'estrategia__acoes' },
            h(
              'a',
              { class: 'botao botao--fio botao--menor', href: `#/estrategias/${e.id}/copia` },
              icone('copiar'),
              'Fazer cópia',
            ),
            e.pode_editar
              ? h(
                  'a',
                  { class: 'botao botao--menor', href: `#/estrategias/${e.id}/editar` },
                  icone('lapis'),
                  'Corrigir',
                )
              : null,
          )
        : null,
    ),
    h(
      'div',
      { class: 'cena' },
      palco,
      h(
        'section',
        { class: 'cena__momentos' },
        h('h2', { class: 'so-leitor' }, 'Momentos'),
        h(
          'ol',
          { class: 'momentos__lista momentos__lista--em-pe' },
          botoes.map((b) => h('li', {}, b)),
        ),
      ),
    ),
    e.descricao ? h('p', { class: 'estrategia__descricao' }, e.descricao) : '',
    h(
      'section',
      { class: 'quadro' },
      h('h2', {}, 'Peças no campo'),
      plano.pecas.length
        ? h(
            'ul',
            { class: 'forcas forcas--colunas' },
            plano.pecas.map((p) => h('li', {}, figuraDaPeca(p), h('span', {}, descreverPeca(p)))),
          )
        : h('p', { class: 'estado' }, 'Esta estratégia ainda não tem peças.'),
    ),
  ];
}
