// Onde se monta a estratégia: põe peças no campo, cria os momentos e escolhe quem vê.
// Cada mudança passa por mudar(), que guarda o estado anterior para o "desfazer".
import { api, ErroApi, mensagemDeErro } from './api.js';
import { h, icone } from './comum.js';
import {
  casasDeWesteros,
  coresDoMapa,
  formacoes,
  gruposDePecas,
  luzesDoCampo,
  nomeDoPublico,
  publicosDeEstrategia,
  simbolosDoMapa,
  situacoesDePeca,
  tropas,
} from './conteudo.js';
import {
  criarCampo,
  descreverPeca,
  figuraDaFormacao,
  figuraDaPeca,
  nomeDaPeca,
  nomeDoGrupo,
  s,
} from './estrategia-campo.js';
import {
  LARGURA,
  LIMITES,
  apagarMomento,
  apagarPeca,
  marcarPosicao,
  noCampo,
  novoId,
  novoMomento,
  novoPlano,
  posicaoEm,
  simplificar,
} from './estrategia-plano.js';
import { criarTocador } from './estrategia-tocador.js';

const FERRAMENTAS = [
  { id: 'selecionar', nome: 'Mover', icone: 'cursor', dica: 'Escolher e arrastar peças' },
  { id: 'caminho', nome: 'Trajeto', icone: 'caminho', dica: 'Desenhar por onde a peça anda' },
  { id: 'seta', nome: 'Seta', icone: 'seta', dica: 'Riscar uma seta' },
  { id: 'linha', nome: 'Linha', icone: 'linha', dica: 'Riscar uma linha' },
  { id: 'area', nome: 'Área', icone: 'area', dica: 'Marcar uma área' },
  { id: 'texto', nome: 'Texto', icone: 'texto', dica: 'Escrever no mapa' },
  { id: 'marca', nome: 'Marca', icone: 'alvo', dica: 'Pôr alvo, armadilha, fogo...' },
  { id: 'mao', nome: 'Mapa', icone: 'mao', dica: 'Arrastar o mapa aproximado' },
];
const NOME_DO_DESENHO = {
  seta: 'Seta',
  linha: 'Linha',
  area: 'Área',
  texto: 'Texto',
  marca: 'Marca',
};
const TAMANHOS = [
  { id: 'p', nome: 'Pequena' },
  { id: 'm', nome: 'Média' },
  { id: 'g', nome: 'Grande' },
];
const ESPESSURAS = [
  { id: 'fina', nome: 'Pequena' },
  { id: 'media', nome: 'Média' },
  { id: 'grossa', nome: 'Grande' },
];
const PASSOS_PARA_DESFAZER = 80;

const segundos = (v) => `${String(v).replace('.', ',')} s`;
const casaDe = (c) => c.nome.toLowerCase();

export function montarEditor(alvo, painel, inicial, { copia = false } = {}) {
  const { avisar, confirmar, janela, campo: campoDeFormulario, formularioDeJanela } = painel;
  const dados = {
    id: copia ? null : (inicial?.id ?? null),
    versao: inicial?.versao,
    nome: inicial ? (copia ? `${inicial.nome} (cópia)`.slice(0, 80) : inicial.nome) : '',
    descricao: inicial?.descricao || '',
    publico: inicial && !copia ? inicial.publico : null, // null = ainda não escolheu
    deOutro: !copia && inicial ? inicial.autor !== painel.membro.nome : false,
  };
  let plano = inicial ? structuredClone(inicial.plano) : novoPlano();
  let momento = 0;
  let escolhidas = new Set();
  let desenhoEscolhido = null; // id
  let ferramenta = 'selecionar';
  // Com que jeito nasce o próximo desenho.
  const estilo = { cor: 'vermelho', espessura: 'media', tracejado: false, fica: false };
  let proximoSimbolo = 'alvo';

  const retrato = () => JSON.stringify([dados.nome.trim(), dados.descricao, dados.publico, plano]);
  let salvo = copia ? '' : retrato();
  const sujo = () => retrato() !== salvo;

  // ---------- Desfazer ----------
  let passado = [];
  let futuro = [];
  let ultima = { chave: null, quando: 0 };
  const foto = () => JSON.stringify({ plano, momento });

  // Chame antes de mudar. Mudanças seguidas com a mesma chave (digitar, arrastar uma faixa)
  // viram um passo só.
  function guardar(chave = null) {
    const agora = performance.now();
    const junta = chave && chave === ultima.chave && agora - ultima.quando < 1000;
    ultima = { chave, quando: agora };
    if (junta) return;
    passado.push(foto());
    if (passado.length > PASSOS_PARA_DESFAZER) passado.shift();
    futuro = [];
  }

  function mudar(chave, fazer, refazerPainel = false) {
    guardar(chave);
    fazer();
    pintar(refazerPainel);
  }

  function voltarPara(de, para) {
    if (!de.length) return;
    para.push(foto());
    ({ plano, momento } = JSON.parse(de.pop()));
    ultima = { chave: null, quando: 0 };
    escolhidas = new Set([...escolhidas].filter((id) => plano.pecas.some((p) => p.id === id)));
    if (desenhoEscolhido && !acharDesenho(desenhoEscolhido)) desenhoEscolhido = null;
    pintar(true);
  }
  const desfazer = () => voltarPara(passado, futuro);
  const refazer = () => voltarPara(futuro, passado);

  // ---------- Consultas ----------
  const acharPeca = (id) => plano.pecas.find((p) => p.id === id);
  const pecasEscolhidas = () => plano.pecas.filter((p) => escolhidas.has(p.id));
  function acharDesenho(id) {
    for (const [i, m] of plano.momentos.entries()) {
      const desenho = m.desenhos.find((d) => d.id === id);
      if (desenho) return { desenho, i };
    }
    return null;
  }

  // ---------- Campo ----------
  const campo = criarCampo({
    papel: 'group',
    rotulo: 'Campo de batalha. Com uma peça escolhida, as setas do teclado a movem e Delete apaga.',
  });
  const { svg, apoio } = campo;
  svg.setAttribute('tabindex', '0');

  const tocador = criarTocador((quadro, tocando) => {
    const mudouMomento = quadro.momento !== momento;
    momento = quadro.momento;
    campo.mostrar(quadro, plano.campo, {
      escolhidas: tocando ? null : escolhidas,
      desenho: tocando ? null : desenhoEscolhido,
      fantasmas: tocando ? null : fantasma,
    });
    const parou = oficina.hasAttribute('data-tocando') && !tocando;
    oficina.toggleAttribute('data-tocando', tocando);
    inspetor.inert = tocando;
    paleta.inert = tocando;
    pintarApoio(tocando);
    if (mudouMomento) pintarMomentos();
    if (!tocando && (mudouMomento || parou)) pintarInspetor();
  });

  // Peça escolhida que está fora do campo neste momento aparece apagada, para dar para trazer.
  function fantasma(peca) {
    if (!escolhidas.has(peca.id)) return null;
    for (let i = momento; i >= 0; i--) {
      const p = posicaoEm(plano, peca.id, i);
      if (p) return p;
    }
    return null;
  }

  function pontosComAlca() {
    if (desenhoEscolhido) {
      const { desenho } = acharDesenho(desenhoEscolhido);
      return ['texto', 'marca'].includes(desenho.tipo) ? [] : desenho.pontos;
    }
    if (escolhidas.size !== 1) return [];
    return plano.momentos[momento].posicoes[[...escolhidas][0]]?.caminho || [];
  }

  function pintarApoio(tocando) {
    const r = 11 * campo.escala();
    apoio.replaceChildren(
      ...(tocando
        ? []
        : pontosComAlca().map(([cx, cy], i) =>
            s(
              'g',
              { 'data-alca': i, class: 'alca' },
              s('circle', { class: 'alca__pega', cx, cy, r: r * 2 }),
              s('circle', { cx, cy, r }),
            ),
          )),
    );
  }

  // ---------- Ações ----------
  function escolher(ids, juntar = false) {
    desenhoEscolhido = null;
    if (!juntar) escolhidas = new Set(ids);
    else for (const id of ids) escolhidas[escolhidas.has(id) ? 'delete' : 'add'](id);
  }

  function trocarFerramenta(id) {
    if (id === 'caminho' && momento === 0)
      avisar('O trajeto liga um momento ao outro. Crie o próximo momento e desenhe nele.');
    ferramenta = id;
    if (!['selecionar', 'caminho', 'mao'].includes(id)) {
      escolhidas = new Set();
      desenhoEscolhido = null;
    }
    pintar(true);
  }

  function lugarLivre(grupo) {
    const centro = { x: LARGURA / 2, y: grupo === 'inimigos' ? 200 : 700 };
    const ocupados = plano.pecas.map((p) => posicaoEm(plano, p.id, momento)).filter(Boolean);
    const passo = 105 * campo.escala();
    for (let n = 0; n < 60; n++) {
      const coluna = Math.ceil((n % 9) / 2) * (n % 2 ? 1 : -1);
      const linha = Math.floor(n / 9) * (grupo === 'inimigos' ? 1 : -1);
      const p = noCampo({ x: centro.x + coluna * passo, y: centro.y + linha * passo });
      if (!ocupados.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < passo * 0.8)) return p;
    }
    return centro;
  }

  function porPeca({ grupo, casa = null }, ponto) {
    if (plano.pecas.length >= LIMITES.pecas)
      return avisar(`Uma estratégia pode ter até ${LIMITES.pecas} peças.`, 'erro');
    const id = novoId();
    mudar(
      null,
      () => {
        const lugar = ponto ? noCampo(ponto) : lugarLivre(grupo);
        plano.pecas.push({
          id,
          grupo,
          casa,
          nome: '',
          tropa: 'nenhuma',
          homens: null,
          tamanho: 'm',
          cor: null,
        });
        plano.momentos[momento].posicoes[id] = {
          ...lugar,
          giro: null,
          formacao: 'livre',
          situacao: 'normal',
          caminho: [],
          espera: 0,
        };
        ferramenta = 'selecionar';
        escolher([id]);
      },
      true,
    );
  }

  function duplicar() {
    const alvos = pecasEscolhidas();
    if (plano.pecas.length + alvos.length > LIMITES.pecas)
      return avisar(`Uma estratégia pode ter até ${LIMITES.pecas} peças.`, 'erro');
    mudar(
      null,
      () => {
        const novas = alvos.map((peca) => {
          const id = novoId();
          plano.pecas.push({ ...peca, id });
          // A cópia repete a movimentação inteira, um pouco ao lado.
          for (const m of plano.momentos)
            if (m.posicoes[peca.id]) {
              const p = structuredClone(m.posicoes[peca.id]);
              const aoLado = (x, y) => noCampo({ x: x + 70, y: y + 50 });
              p.caminho = p.caminho.map(([x, y]) => Object.values(aoLado(x, y)));
              m.posicoes[id] = { ...p, ...aoLado(p.x, p.y) };
            }
          return id;
        });
        escolher(novas);
      },
      true,
    );
  }

  function apagarEscolha() {
    if (desenhoEscolhido) {
      const { i } = acharDesenho(desenhoEscolhido);
      mudar(
        null,
        () => {
          const m = plano.momentos[i];
          m.desenhos = m.desenhos.filter((d) => d.id !== desenhoEscolhido);
          desenhoEscolhido = null;
        },
        true,
      );
    } else if (escolhidas.size) {
      mudar(
        null,
        () => {
          for (const id of escolhidas) apagarPeca(plano, id);
          escolhidas = new Set();
        },
        true,
      );
    }
  }

  function empurrar(dx, dy) {
    if (!escolhidas.size) return;
    mudar('empurrar', () => {
      for (const id of escolhidas) {
        const p = marcarPosicao(plano, id, momento);
        if (p) Object.assign(p, noCampo({ x: p.x + dx, y: p.y + dy }));
      }
    });
  }

  // ---------- Gestos no campo ----------
  let gesto = null;

  function novoDesenho(tipo, pontos) {
    const lista = plano.momentos[momento].desenhos;
    if (lista.length >= LIMITES.desenhos) {
      avisar(`Cada momento pode ter até ${LIMITES.desenhos} desenhos.`, 'erro');
      return null;
    }
    guardar();
    const desenho = {
      id: novoId(),
      tipo,
      pontos,
      ...estilo,
      texto: '',
      simbolo: tipo === 'marca' ? proximoSimbolo : null,
    };
    lista.push(desenho);
    return desenho;
  }

  const emLista = (p) => Object.values(noCampo(p));

  // No SVG o touch-action só vale para o mapa inteiro. Aqui se decide pelo que o dedo tocou:
  // em uma peça ou com uma ferramenta de desenho, arrasta; no fundo, a página rola.
  svg.addEventListener(
    'touchstart',
    (e) => {
      const desenhando = !['selecionar', 'caminho'].includes(ferramenta);
      if (desenhando || e.target.closest('[data-peca], [data-desenho], [data-alca]'))
        e.preventDefault();
    },
    { passive: false },
  );

  svg.addEventListener('pointerdown', (e) => {
    if (e.button > 1 || gesto) return;
    if (!tocador.parado()) {
      // Primeiro toque só interrompe a animação; mexer é com a peça parada.
      tocador.irPara(momento);
      return;
    }
    const p = campo.pontoEm(e);
    const alca = e.target.closest('[data-alca]');
    const peca = e.target.closest('[data-peca]')?.dataset.peca;
    const riscado = e.target.closest('[data-desenho]')?.dataset.desenho;

    if (ferramenta === 'mao' || e.button === 1) {
      gesto = { tipo: 'mapa', x: e.clientX, y: e.clientY, vista: campo.vista() };
    } else if (['seta', 'linha', 'area'].includes(ferramenta)) {
      const inicio = emLista(p);
      const desenho = novoDesenho(ferramenta, [inicio, inicio]);
      if (desenho) gesto = { tipo: 'riscar', desenho, pontos: [inicio] };
    } else if (['texto', 'marca'].includes(ferramenta)) {
      const desenho = novoDesenho(ferramenta, [emLista(p)]);
      if (desenho) {
        if (desenho.tipo === 'texto') ferramenta = 'selecionar';
        desenhoEscolhido = desenho.id;
        pintar(true);
        if (desenho.tipo === 'texto') document.getElementById('d-texto')?.focus();
      }
      e.preventDefault(); // o foco fica no campo de texto, não no mapa
      return;
    } else if (alca) {
      gesto = { tipo: 'alca', i: Number(alca.dataset.alca), andou: false };
    } else if (peca) {
      const junta = e.shiftKey || e.ctrlKey || e.metaKey;
      const jaEstava = escolhidas.has(peca);
      if (junta) escolher([peca], true);
      else if (!jaEstava) escolher([peca]);
      desenhoEscolhido = null;
      if (escolhidas.has(peca)) {
        const de = new Map();
        for (const id of escolhidas) {
          const pos = posicaoEm(plano, id, momento);
          if (pos) de.set(id, { x: pos.x, y: pos.y });
        }
        gesto = { tipo: 'pecas', inicio: p, de, rastro: [[0, 0]], sozinha: !junta && peca };
      }
      pintar(true);
    } else if (riscado) {
      escolhidas = new Set();
      desenhoEscolhido = riscado;
      gesto = { tipo: 'desenho', inicio: p, de: acharDesenho(riscado).desenho.pontos };
      pintar(true);
    } else if (e.pointerType === 'touch') {
      // No celular, arrastar o fundo rola a página.
      escolher([]);
      pintar(true);
      return;
    } else {
      gesto = { tipo: 'laco', inicio: p, junta: e.shiftKey };
    }
    if (!gesto) return;
    gesto.tela = { x: e.clientX, y: e.clientY };
    svg.setPointerCapture(e.pointerId);
    svg.focus({ preventScroll: true });
    if (e.button === 1) e.preventDefault();
  });

  svg.addEventListener('pointermove', (e) => {
    if (!gesto) return;
    if (!gesto.andou) {
      if (Math.hypot(e.clientX - gesto.tela.x, e.clientY - gesto.tela.y) < 4) return;
      gesto.andou = true;
      if (['pecas', 'alca', 'desenho'].includes(gesto.tipo)) guardar();
    }
    const p = campo.pontoEm(e);

    if (gesto.tipo === 'mapa') {
      const porPixel = LARGURA / gesto.vista.zoom / svg.clientWidth;
      campo.enquadrar(
        gesto.vista.x - (e.clientX - gesto.x) * porPixel,
        gesto.vista.y - (e.clientY - gesto.y) * porPixel,
        gesto.vista.zoom,
      );
      pintarApoio();
      return;
    }
    if (gesto.tipo === 'laco') {
      const x = Math.min(p.x, gesto.inicio.x),
        y = Math.min(p.y, gesto.inicio.y);
      const width = Math.abs(p.x - gesto.inicio.x),
        height = Math.abs(p.y - gesto.inicio.y);
      gesto.caixa = { x, y, width, height };
      apoio.replaceChildren(s('rect', { class: 'laco', ...gesto.caixa }));
      return;
    }
    if (gesto.tipo === 'riscar') {
      gesto.pontos.push(emLista(p));
      gesto.desenho.pontos =
        gesto.desenho.tipo === 'area' ? [gesto.pontos[0], emLista(p)] : gesto.pontos;
    } else if (gesto.tipo === 'alca') {
      pontosComAlca()[gesto.i] = emLista(p);
    } else if (gesto.tipo === 'desenho') {
      const { desenho } = acharDesenho(desenhoEscolhido);
      const [dx, dy] = [p.x - gesto.inicio.x, p.y - gesto.inicio.y];
      desenho.pontos = gesto.de.map(([x, y]) => emLista({ x: x + dx, y: y + dy }));
    } else if (gesto.tipo === 'pecas') {
      const [dx, dy] = [p.x - gesto.inicio.x, p.y - gesto.inicio.y];
      gesto.rastro.push([dx, dy]);
      for (const [id, de] of gesto.de) {
        const pos = marcarPosicao(plano, id, momento);
        Object.assign(pos, noCampo({ x: de.x + dx, y: de.y + dy }));
        if (ferramenta === 'caminho' && momento > 0)
          pos.caminho = gesto.rastro.map(([x, y]) => emLista({ x: de.x + x, y: de.y + y }));
      }
    }
    pintar();
  });

  function soltar(e) {
    if (!gesto) return;
    const g = gesto;
    gesto = null;
    if (g.tipo === 'laco') {
      const c = g.caixa;
      const dentro = c
        ? plano.pecas
            .filter((peca) => {
              const p = posicaoEm(plano, peca.id, momento);
              return (
                p &&
                p.situacao !== 'fora' &&
                p.x >= c.x &&
                p.x <= c.x + c.width &&
                p.y >= c.y &&
                p.y <= c.y + c.height
              );
            })
            .map((peca) => peca.id)
        : [];
      escolher(g.junta ? [...new Set([...escolhidas, ...dentro])] : dentro);
    } else if (g.tipo === 'riscar') {
      const d = g.desenho;
      const [a, b] = [d.pontos[0], d.pontos.at(-1)];
      if (!g.andou || Math.hypot(a[0] - b[0], a[1] - b[1]) < 15) {
        // Um toque sem arrastar não é desenho.
        ({ plano, momento } = JSON.parse(passado.pop()));
        if (e.type === 'pointerup') avisar('Aperte e arraste no mapa para desenhar.');
      } else {
        if (d.tipo !== 'area') d.pontos = simplificar(d.pontos);
        desenhoEscolhido = d.id;
        ferramenta = 'selecionar';
      }
    } else if (g.tipo === 'pecas') {
      if (!g.andou && g.sozinha && escolhidas.size > 1) escolher([g.sozinha]);
      if (g.andou && ferramenta === 'caminho' && momento > 0)
        for (const id of g.de.keys()) {
          const pos = plano.momentos[momento].posicoes[id];
          pos.caminho = simplificar(pos.caminho).slice(1, -1);
        }
    }
    pintar(true);
  }
  svg.addEventListener('pointerup', soltar);
  svg.addEventListener('pointercancel', soltar);
  svg.addEventListener(
    'wheel',
    (e) => {
      // Ctrl + roda aproxima; a roda sozinha continua rolando a página.
      if (!e.ctrlKey) return;
      e.preventDefault();
      aproximar(e.deltaY < 0 ? 1.25 : 0.8, campo.pontoEm(e));
    },
    { passive: false },
  );

  function aproximar(vezes, centro) {
    const p = pecasEscolhidas()[0] && posicaoEm(plano, pecasEscolhidas()[0].id, momento);
    campo.aproximar(campo.vista().zoom * vezes, centro || p || undefined);
    pintarApoio();
    pintarFerramentas();
  }

  // ---------- Paleta ----------
  // Clique põe a peça em um lugar livre; com o mouse também dá para arrastar até o campo.
  function botaoDePeca(modelo, rotulo) {
    const botao = h(
      'button',
      { class: 'paleta__peca', type: 'button', title: `Pôr no campo: ${rotulo}` },
      figuraDaPeca({ ...modelo, cor: null }),
      h('span', {}, rotulo),
    );
    let arrasto = null;
    const encerrar = () => {
      arrasto?.sombra?.remove();
      arrasto = null;
    };
    botao.addEventListener('pointerdown', (e) => {
      if (e.button || e.pointerType === 'touch') return;
      arrasto = { x: e.clientX, y: e.clientY };
      botao.setPointerCapture(e.pointerId);
    });
    botao.addEventListener('pointermove', (e) => {
      if (!arrasto) return;
      if (!arrasto.sombra) {
        if (Math.hypot(e.clientX - arrasto.x, e.clientY - arrasto.y) < 6) return;
        arrasto.sombra = h('div', { class: 'peca-no-ar' }, figuraDaPeca({ ...modelo, cor: null }));
        document.body.append(arrasto.sombra);
      }
      arrasto.sombra.style.translate = `${e.clientX}px ${e.clientY}px`;
    });
    botao.addEventListener('pointerup', (e) => {
      if (!arrasto?.sombra) return;
      const r = svg.getBoundingClientRect();
      const dentro =
        e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
      encerrar();
      soltou = true; // o clique que vem depois do arrasto não põe outra
      setTimeout(() => (soltou = false));
      if (dentro) porPeca(modelo, campo.pontoEm(e));
    });
    botao.addEventListener('pointercancel', encerrar);
    let soltou = false;
    botao.addEventListener('click', () => {
      arrasto = null;
      if (!soltou) porPeca(modelo);
    });
    return botao;
  }

  const paleta = h(
    'section',
    { class: 'paleta', 'aria-label': 'Peças para pôr no campo' },
    h('h2', {}, 'Aliados'),
    h(
      'div',
      { class: 'paleta__grupo' },
      gruposDePecas.map((g) => botaoDePeca({ grupo: g.id }, g.nome)),
    ),
    h('h2', {}, 'Inimigos'),
    h(
      'div',
      { class: 'paleta__grupo paleta__grupo--casas' },
      casasDeWesteros.map((c) => botaoDePeca({ grupo: 'inimigos', casa: casaDe(c) }, c.nome)),
    ),
  );

  // ---------- Barra de ferramentas ----------
  const barra = h('div', { class: 'ferramentas-do-campo' });

  const botaoDeIcone = (id, rotulo, nome, onclick, resto = {}) =>
    h(
      'button',
      {
        id,
        class: 'botao-icone',
        type: 'button',
        'aria-label': rotulo,
        title: rotulo,
        onclick,
        ...resto,
      },
      icone(nome),
    );

  function pintarFerramentas() {
    const { zoom } = campo.vista();
    repintar(barra, [
      h(
        'div',
        { class: 'ferramentas-do-campo__grupo', role: 'group', 'aria-label': 'Ferramentas' },
        FERRAMENTAS.map((f) =>
          h(
            'button',
            {
              id: `f-${f.id}`,
              class: 'ferramenta',
              type: 'button',
              title: f.dica,
              'aria-pressed': String(f.id === ferramenta),
              onclick: () => trocarFerramenta(f.id),
            },
            icone(f.icone),
            f.nome,
          ),
        ),
      ),
      h(
        'div',
        { class: 'ferramentas-do-campo__grupo', role: 'group', 'aria-label': 'Desfazer e zoom' },
        botaoDeIcone('f-desfazer', 'Desfazer (Ctrl+Z)', 'desfazer', desfazer, {
          disabled: !passado.length,
        }),
        botaoDeIcone('f-refazer', 'Refazer (Ctrl+Y)', 'refazer', refazer, {
          disabled: !futuro.length,
        }),
        botaoDeIcone('f-longe', 'Afastar', 'afastar', () => aproximar(1 / 1.5), {
          disabled: zoom <= 1,
        }),
        botaoDeIcone('f-perto', 'Aproximar', 'aproximar', () => aproximar(1.5), {
          disabled: zoom >= 4,
        }),
      ),
    ]);
  }

  // Refaz um pedaço da tela sem perder o foco de quem está usando o teclado.
  function repintar(onde, filhos) {
    const foco = onde.contains(document.activeElement) ? document.activeElement.id : null;
    onde.replaceChildren(...filhos.flat(Infinity).filter(Boolean));
    if (foco) document.getElementById(foco)?.focus({ preventScroll: true });
  }

  // ---------- Momentos ----------
  const momentos = h('section', { class: 'momentos', 'aria-label': 'Momentos' });

  function criarMomento() {
    if (plano.momentos.length >= LIMITES.momentos)
      return avisar(`Uma estratégia pode ter até ${LIMITES.momentos} momentos.`, 'erro');
    mudar(
      null,
      () => {
        plano.momentos.splice(momento + 1, 0, novoMomento());
        momento++;
      },
      true,
    );
  }

  function moverMomento(passo) {
    mudar(
      null,
      () => {
        plano.momentos.splice(momento + passo, 0, plano.momentos.splice(momento, 1)[0]);
        momento += passo;
      },
      true,
    );
  }

  function tirarMomento() {
    mudar(
      null,
      () => {
        apagarMomento(plano, momento);
        momento = Math.min(momento, plano.momentos.length - 1);
        escolher([...escolhidas].filter(acharPeca));
      },
      true,
    );
    avisar('Momento apagado. Se foi sem querer, use Desfazer.');
  }

  function pintarMomentos() {
    const total = plano.momentos.length;
    repintar(momentos, [
      h(
        'ol',
        { class: 'momentos__lista' },
        plano.momentos.map((m, i) =>
          h(
            'li',
            {},
            h(
              'button',
              {
                id: `mo-${m.id}`,
                class: 'momento',
                type: 'button',
                'aria-current': i === momento ? 'step' : null,
                onclick: () => tocador.irPara(i),
              },
              h('strong', {}, `${i + 1}. ${m.titulo || (i ? 'Sem título' : 'Posição inicial')}`),
              h(
                'small',
                {},
                i
                  ? `${segundos(m.duracao)} e pausa de ${segundos(m.pausa)}`
                  : `Pausa de ${segundos(m.pausa)}`,
              ),
            ),
          ),
        ),
      ),
      h(
        'div',
        { class: 'momentos__acoes' },
        h(
          'button',
          {
            id: 'mo-novo',
            class: 'botao botao--fio botao--menor',
            type: 'button',
            onclick: criarMomento,
            disabled: total >= LIMITES.momentos,
          },
          icone('mais'),
          'Novo momento',
        ),
        // O primeiro é a posição inicial: não troca de lugar.
        botaoDeIcone(
          'mo-antes',
          'Passar este momento para antes',
          'voltar',
          () => moverMomento(-1),
          {
            disabled: momento < 2,
          },
        ),
        h(
          'button',
          {
            id: 'mo-depois',
            class: 'botao-icone botao-icone--virado',
            type: 'button',
            'aria-label': 'Passar este momento para depois',
            title: 'Passar este momento para depois',
            disabled: momento < 1 || momento === total - 1,
            onclick: () => moverMomento(1),
          },
          icone('voltar'),
        ),
        botaoDeIcone('mo-apagar', 'Apagar este momento', 'lixeira', tirarMomento, {
          disabled: total < 2,
        }),
      ),
    ]);
  }

  // ---------- Peças do painel lateral ----------
  const bloco = (titulo, ...filhos) =>
    h('section', { class: 'inspetor__bloco' }, titulo ? h('h3', {}, titulo) : null, filhos);

  function texto(id, rotulo, valor, maximo, aoMudar, { linhas, ajuda } = {}) {
    const entrada = linhas
      ? h('textarea', { rows: linhas, maxlength: maximo }, valor)
      : h('input', { type: 'text', maxlength: maximo, value: valor, autocomplete: 'off' });
    entrada.addEventListener('input', () => mudar(id, () => aoMudar(entrada.value)));
    return campoDeFormulario(id, rotulo, entrada, ajuda);
  }

  function faixa(id, rotulo, valor, [min, max, step], formato, aoMudar) {
    const saida = h('output', { for: id }, formato(valor));
    const entrada = h('input', { type: 'range', id, min, max, step, value: valor });
    entrada.addEventListener('input', () => {
      const v = Number(entrada.value);
      saida.textContent = formato(v);
      mudar(id, () => aoMudar(v));
    });
    return h('div', { class: 'campo faixa' }, h('label', { for: id }, rotulo), saida, entrada);
  }

  function lista(id, rotulo, opcoes, valor, aoMudar) {
    const entrada = h(
      'select',
      {},
      valor === undefined ? h('option', { value: '', selected: true }, 'Misturado') : null,
      opcoes.map((o) => h('option', { value: o.id, selected: o.id === valor }, o.nome)),
    );
    entrada.addEventListener('change', () => {
      if (entrada.value) mudar(null, () => aoMudar(entrada.value), true);
    });
    return campoDeFormulario(id, rotulo, entrada);
  }

  function opcoes(id, rotulo, itens, valor, aoMudar, figura) {
    return h(
      'fieldset',
      { class: `opcoes${figura ? ' opcoes--figuras' : ''}` },
      h('legend', {}, rotulo),
      itens.map((o) => {
        const entrada = h('input', {
          type: 'radio',
          name: id,
          id: `${id}-${o.id}`,
          value: o.id,
          checked: o.id === valor,
        });
        entrada.addEventListener('change', () => aoMudar(o.id));
        return h('label', { title: o.nome }, entrada, figura?.(o), h('span', {}, o.nome));
      }),
    );
  }
  const mudarOpcao = (aoMudar) => (v) => mudar(null, () => aoMudar(v), true);

  function caixa(id, rotulo, marcada, aoMudar, ajuda) {
    const entrada = h('input', { type: 'checkbox', id, checked: marcada });
    entrada.addEventListener('change', () => aoMudar(entrada.checked));
    return h(
      'label',
      { class: 'permissao' },
      entrada,
      h('span', {}, rotulo, ajuda ? h('small', {}, ajuda) : null),
    );
  }

  const amostra = (c) => h('i', { class: `amostra cor--${c.id}` });
  const acao = (id, rotulo, nome, onclick) =>
    h(
      'button',
      { id, class: 'botao botao--quieto botao--menor', type: 'button', onclick },
      icone(nome),
      rotulo,
    );

  // O valor que todas têm em comum; `undefined` quando são diferentes.
  const emComum = (valores) => (valores.every((v) => v === valores[0]) ? valores[0] : undefined);

  function painelDasPecas() {
    const pecas = pecasEscolhidas();
    const uma = pecas.length === 1 ? pecas[0] : null;
    const aqui = pecas.map((p) => posicaoEm(plano, p.id, momento)).filter(Boolean);
    const naPeca = (chave) => (v) => {
      for (const p of pecas) p[chave] = v;
    };
    const noMomento = (chave) => (v) => {
      for (const p of pecas) {
        const pos = marcarPosicao(plano, p.id, momento);
        if (pos) pos[chave] = v;
      }
    };
    const comum = (chave) => emComum(aqui.map((p) => p[chave]));
    const marcadas = pecas.filter((p) => plano.momentos[momento].posicoes[p.id]);
    const caminho = marcadas.some((p) => plano.momentos[momento].posicoes[p.id].caminho.length);
    const giro = comum('giro');
    const formacao = comum('formacao');
    const grupo = emComum(pecas.map(nomeDoGrupo));

    return [
      h(
        'div',
        { class: 'inspetor__topo' },
        uma ? figuraDaPeca(uma) : null,
        h('h2', {}, uma ? nomeDaPeca(uma) : `${pecas.length} peças escolhidas`),
        botaoDeIcone('p-soltar', 'Soltar a seleção', 'fechar', () => {
          escolher([]);
          pintar(true);
        }),
      ),
      bloco(
        null,
        uma
          ? [
              texto('p-nome', 'Nome', uma.nome, 30, naPeca('nome')),
              uma.grupo === 'inimigos'
                ? lista(
                    'p-casa',
                    'Casa inimiga',
                    casasDeWesteros.map((c) => ({ id: casaDe(c), nome: c.nome })),
                    uma.casa,
                    naPeca('casa'),
                  )
                : null,
              quantidade(uma),
            ]
          : null,
        lista(
          'p-tropa',
          'Tipo de tropa',
          tropas,
          emComum(pecas.map((p) => p.tropa)),
          naPeca('tropa'),
        ),
        opcoes(
          'p-tamanho',
          'Tamanho no mapa',
          TAMANHOS,
          emComum(pecas.map((p) => p.tamanho)),
          mudarOpcao(naPeca('tamanho')),
        ),
        opcoes(
          'p-cor',
          'Cor do contorno',
          [{ id: 'padrao', nome: 'Do grupo' }, ...coresDoMapa],
          emComum(pecas.map((p) => p.cor || 'padrao')),
          mudarOpcao((v) => naPeca('cor')(v === 'padrao' ? null : v)),
          amostra,
        ),
      ),
      aqui.length
        ? bloco(
            `Neste momento (${momento + 1})`,
            lista(
              'p-situacao',
              'Situação',
              situacoesDePeca,
              comum('situacao'),
              noMomento('situacao'),
            ),
            opcoes(
              'p-formacao',
              'Formação',
              formacoes,
              formacao,
              mudarOpcao(noMomento('formacao')),
              (f) => figuraDaFormacao(f.id),
            ),
            formacao === 'livre'
              ? null
              : [
                  caixa('p-giro-auto', 'Virar sozinha para onde anda', giro === null, (sim) =>
                    mudar(null, () => noMomento('giro')(sim ? null : 0), true),
                  ),
                  giro === null
                    ? null
                    : faixa(
                        'p-giro',
                        'Direção',
                        giro ?? 0,
                        [0, 345, 15],
                        (v) => `${v}°`,
                        noMomento('giro'),
                      ),
                ],
            momento > 0
              ? faixa(
                  'p-espera',
                  'Espera antes de sair',
                  Math.min(comum('espera') ?? 0, plano.momentos[momento].duracao),
                  [0, plano.momentos[momento].duracao - 0.5, 0.5],
                  segundos,
                  noMomento('espera'),
                )
              : null,
            momento > 0 && caminho
              ? acao('p-reto', 'Deixar o trajeto reto', 'linha', () =>
                  mudar(null, () => noMomento('caminho')([]), true),
                )
              : null,
            momento > 0 && marcadas.some((p) => posicaoEm(plano, p.id, momento - 1))
              ? acao('p-parar', 'Ficar onde estava antes', 'desfazer', () =>
                  mudar(
                    null,
                    () => {
                      for (const p of marcadas)
                        if (posicaoEm(plano, p.id, momento - 1))
                          delete plano.momentos[momento].posicoes[p.id];
                    },
                    true,
                  ),
                )
              : null,
          )
        : bloco(
            null,
            h(
              'p',
              { class: 'secundario' },
              'Esta peça só entra no campo em um momento mais à frente.',
            ),
          ),
      h(
        'div',
        { class: 'inspetor__acoes' },
        acao('p-duplicar', 'Duplicar', 'copiar', duplicar),
        grupo
          ? acao('p-grupo', `Escolher todas: ${grupo}`, 'pessoas', () => {
              escolher(plano.pecas.filter((p) => nomeDoGrupo(p) === grupo).map((p) => p.id));
              pintar(true);
            })
          : null,
        acao('p-apagar', 'Apagar', 'lixeira', apagarEscolha),
      ),
    ];
  }

  function quantidade(peca) {
    const entrada = h('input', {
      type: 'number',
      min: '1',
      max: '99999',
      step: '1',
      inputmode: 'numeric',
      value: peca.homens ?? '',
    });
    entrada.addEventListener('input', () => {
      const n = Math.floor(Number(entrada.value));
      mudar('p-homens', () => {
        peca.homens = n >= 1 ? Math.min(n, 99999) : null;
      });
    });
    return campoDeFormulario('p-homens', 'Quantos homens', entrada, 'Vazio não mostra número.');
  }

  // Serve para o desenho escolhido e para o próximo a ser riscado.
  function camposDoDesenho(tipo, atual, aoMudar) {
    const tamanho = ['texto', 'marca'].includes(tipo) ? 'Tamanho' : 'Espessura';
    return [
      tipo === 'marca'
        ? opcoes(
            'd-simbolo',
            'Símbolo',
            simbolosDoMapa,
            atual.simbolo,
            (v) => aoMudar('simbolo', v),
            (o) => icone(o.icone),
          )
        : null,
      opcoes('d-cor', 'Cor', coresDoMapa, atual.cor, (v) => aoMudar('cor', v), amostra),
      opcoes('d-espessura', tamanho, ESPESSURAS, atual.espessura, (v) => aoMudar('espessura', v)),
      ['seta', 'linha', 'area'].includes(tipo)
        ? caixa('d-tracejado', 'Tracejado', atual.tracejado, (v) => aoMudar('tracejado', v))
        : null,
      caixa(
        'd-fica',
        'Continua nos próximos momentos',
        atual.fica,
        (v) => aoMudar('fica', v),
        'Desmarcado, some quando este momento acaba.',
      ),
    ];
  }

  function painelDoDesenho() {
    const { desenho, i } = acharDesenho(desenhoEscolhido);
    return [
      h(
        'div',
        { class: 'inspetor__topo' },
        h('h2', {}, `${NOME_DO_DESENHO[desenho.tipo]} do momento ${i + 1}`),
        botaoDeIcone('p-soltar', 'Soltar a seleção', 'fechar', () => {
          desenhoEscolhido = null;
          pintar(true);
        }),
      ),
      bloco(
        null,
        texto(
          'd-texto',
          desenho.tipo === 'texto' ? 'Texto' : 'Legenda',
          desenho.texto,
          60,
          (v) => (desenho.texto = v),
        ),
        camposDoDesenho(desenho.tipo, desenho, (chave, v) =>
          mudar(null, () => (desenho[chave] = v), true),
        ),
      ),
      h('div', { class: 'inspetor__acoes' }, acao('p-apagar', 'Apagar', 'lixeira', apagarEscolha)),
    ];
  }

  function painelDaFerramenta() {
    const f = FERRAMENTAS.find((x) => x.id === ferramenta);
    return [
      h('div', { class: 'inspetor__topo' }, h('h2', {}, f.dica)),
      bloco(
        null,
        h(
          'p',
          { class: 'secundario' },
          ['texto', 'marca'].includes(ferramenta)
            ? 'Toque no mapa onde quer pôr.'
            : 'Aperte e arraste no mapa.',
        ),
        camposDoDesenho(ferramenta, { ...estilo, simbolo: proximoSimbolo }, (chave, v) => {
          if (chave === 'simbolo') proximoSimbolo = v;
          else estilo[chave] = v;
        }),
      ),
    ];
  }

  // Para quem está começando: diz só o que falta para a estratégia se mexer.
  function proximoPasso() {
    const frase = !plano.pecas.length
      ? 'Comece pondo as peças: clique em um aliado ou inimigo e arraste no mapa até o lugar dele.'
      : plano.momentos.length === 1
        ? 'Peças prontas? Clique em "Novo momento" e arraste cada uma para onde ela vai. O site anima o caminho.'
        : null;
    return frase ? h('p', { class: 'dica' }, frase) : null;
  }

  function painelGeral() {
    const m = plano.momentos[momento];
    const noCampoGeral = (chave) => (v) => mudar(null, () => (plano.campo[chave] = v), true);
    return [
      proximoPasso(),
      h('div', { class: 'inspetor__topo' }, h('h2', {}, `Momento ${momento + 1}`)),
      bloco(
        null,
        texto('m-titulo', 'Título', m.titulo, 60, (v) => (m.titulo = v)),
        texto('m-narracao', 'O que acontece', m.narracao, 400, (v) => (m.narracao = v), {
          linhas: 3,
          ajuda: 'Aparece junto do mapa quando a estratégia chega aqui.',
        }),
        momento > 0
          ? faixa('m-duracao', 'Tempo andando', m.duracao, [0.5, 15, 0.5], segundos, (v) => {
              m.duracao = v;
            })
          : null,
        faixa('m-pausa', 'Pausa no fim', m.pausa, [0, 15, 0.5], segundos, (v) => (m.pausa = v)),
      ),
      bloco(
        'Mapa',
        opcoes('c-luz', 'Luz', luzesDoCampo, plano.campo.luz, noCampoGeral('luz')),
        caixa('c-grade', 'Grade com letras e números', plano.campo.grade, noCampoGeral('grade')),
        caixa('c-nomes', 'Nome das peças', plano.campo.nomes, noCampoGeral('nomes')),
        caixa('c-homens', 'Quantidade de homens', plano.campo.homens, noCampoGeral('homens')),
        caixa('c-trajetos', 'Rastro de quem anda', plano.campo.trajetos, noCampoGeral('trajetos')),
      ),
      bloco(
        `Peças (${plano.pecas.length} de ${LIMITES.pecas})`,
        plano.pecas.length
          ? h(
              'ul',
              { class: 'forcas forcas--botoes' },
              plano.pecas.map((p) =>
                h(
                  'li',
                  {},
                  h(
                    'button',
                    {
                      type: 'button',
                      id: `pe-${p.id}`,
                      onclick: () => {
                        escolher([p.id]);
                        pintar(true);
                        svg.focus({ preventScroll: true });
                      },
                    },
                    figuraDaPeca(p),
                    h('span', {}, descreverPeca(p)),
                  ),
                ),
              ),
            )
          : h('p', { class: 'secundario' }, 'Nenhuma por enquanto.'),
      ),
    ];
  }

  const inspetor = h('section', { class: 'inspetor', 'aria-label': 'Opções' });
  function pintarInspetor() {
    repintar(
      inspetor,
      desenhoEscolhido
        ? painelDoDesenho()
        : escolhidas.size
          ? painelDasPecas()
          : ['selecionar', 'caminho', 'mao'].includes(ferramenta)
            ? painelGeral()
            : painelDaFerramenta(),
    );
  }

  // ---------- Salvar ----------
  const nome = h('input', {
    type: 'text',
    id: 'e-nome',
    maxlength: '80',
    value: dados.nome,
    placeholder: 'Nome da estratégia',
    'aria-label': 'Nome da estratégia',
    autocomplete: 'off',
  });
  nome.addEventListener('input', () => {
    dados.nome = nome.value;
    pintarSalvar();
  });
  const botaoSalvar = h('button', { class: 'botao', type: 'button', onclick: salvar });
  const botaoPublico = h('button', {
    class: 'botao botao--fio',
    type: 'button',
    title: 'Mudar o nome, a descrição e quem vê',
    onclick: () => abrirDetalhes(),
  });
  let salvando = false;

  function pintarSalvar() {
    const falta = sujo();
    botaoSalvar.disabled = salvando || (!falta && dados.id != null);
    botaoSalvar.replaceChildren(
      icone(falta || dados.id == null ? 'salvar' : 'check'),
      salvando ? 'Salvando…' : falta || dados.id == null ? 'Salvar' : 'Salva',
    );
    botaoPublico.replaceChildren(
      icone('pessoas'),
      dados.publico ? nomeDoPublico(dados.publico) : 'Quem vê',
    );
  }

  async function gravar() {
    const corpo = {
      nome: dados.nome,
      descricao: dados.descricao,
      publico: dados.publico,
      plano,
    };
    const enviado = retrato();
    const r = await (dados.id == null
      ? api('/api/estrategias', { metodo: 'POST', corpo })
      : api(`/api/estrategias/${dados.id}`, {
          metodo: 'PATCH',
          corpo: { ...corpo, versao: dados.versao },
        }));
    if (dados.id == null) history.replaceState(null, '', `#/estrategias/${r.id}/editar`);
    dados.id = r.id;
    dados.versao = r.versao;
    salvo = enviado; // o que mudou enquanto salvava continua marcado como não salvo
    avisar(`Estratégia salva. Quem vê: ${nomeDoPublico(r.publico)}.`);
  }

  async function salvar() {
    if (salvando) return;
    if (dados.publico == null || dados.nome.trim().length < 3) return abrirDetalhes();
    salvando = true;
    pintarSalvar();
    try {
      await gravar();
    } catch (falha) {
      if (falha instanceof ErroApi && falha.codigo === 'CONFLITO') {
        if (
          await confirmar(
            'Outra pessoa salvou antes de você',
            'Esta estratégia mudou enquanto você editava. Quer guardar o que você fez em uma cópia?',
            'Salvar como cópia',
          )
        ) {
          dados.id = null;
          dados.deOutro = false;
          dados.nome = nome.value = `${dados.nome.trim().slice(0, 72)} (cópia)`;
          salvando = false;
          return salvar();
        }
      } else if (falha instanceof ErroApi && falha.status === 401)
        avisar('Sua sessão terminou. Entre de novo em outra aba e depois salve aqui.', 'erro');
      else avisar(mensagemDeErro(falha), 'erro');
    }
    salvando = false;
    pintarSalvar();
  }

  function abrirDetalhes() {
    const publico = dados.publico;
    const quem = !publico
      ? ''
      : !publico.length
        ? 'rascunho'
        : publico.includes('todos')
          ? 'todos'
          : 'grupos';
    const grupos = h(
      'div',
      { class: 'quem-ve__grupos', hidden: quem !== 'grupos' },
      publicosDeEstrategia.map((g) =>
        h(
          'label',
          { class: 'permissao' },
          h('input', {
            type: 'checkbox',
            name: 'grupo',
            value: g.id,
            checked: Boolean(publico?.includes(g.id)),
          }),
          g.nome,
        ),
      ),
    );
    const opcao = (id, rotulo, ajuda) =>
      h(
        'label',
        { class: 'permissao' },
        h('input', {
          type: 'radio',
          name: 'quem',
          value: id,
          checked: quem === id,
          onchange: () => (grupos.hidden = id !== 'grupos'),
        }),
        h('span', {}, rotulo, h('small', {}, ajuda)),
      );
    janela('Detalhes da estratégia', (fechar) =>
      formularioDeJanela({
        fechar,
        rotulo: 'Salvar estratégia',
        campos: [
          campoDeFormulario(
            'g-nome',
            'Nome',
            h('input', {
              type: 'text',
              name: 'nome',
              maxlength: '80',
              autocomplete: 'off',
              value: dados.nome,
              required: true,
            }),
          ),
          campoDeFormulario(
            'g-descricao',
            'Descrição',
            h('textarea', { name: 'descricao', maxlength: '500', rows: '3' }, dados.descricao),
            'Opcional. Aparece embaixo do mapa.',
          ),
          h(
            'fieldset',
            { class: 'quem-ve' },
            h('legend', {}, 'Quem pode ver'),
            opcao('todos', 'Todo mundo da casa', 'Qualquer membro que entrar no painel.'),
            opcao('grupos', 'Só alguns grupos', 'Escolha um ou mais.'),
            grupos,
            dados.deOutro
              ? null
              : opcao('rascunho', 'Só eu', 'Fica como rascunho até você liberar.'),
          ),
          h(
            'p',
            { class: 'secundario pequeno' },
            'Fora os rascunhos, quem cria estratégias e tem cargo acima do autor também vê e pode corrigir.',
          ),
        ],
        enviar: async (form) => {
          const e = form.elements;
          const marcados = [...form.querySelectorAll('[name=grupo]:checked')].map((x) => x.value);
          if (e.nome.value.trim().length < 3)
            throw new ErroApi(422, 'VALIDACAO', '', { nome: 'Use pelo menos 3 letras.' });
          if (!e.quem.value)
            throw new ErroApi(422, 'VALIDACAO', 'Escolha quem pode ver a estratégia.');
          if (e.quem.value === 'grupos' && !marcados.length)
            throw new ErroApi(422, 'VALIDACAO', 'Marque pelo menos um grupo.');
          const antes = { ...dados };
          dados.nome = nome.value = e.nome.value.trim();
          dados.descricao = e.descricao.value.trim();
          dados.publico = { todos: ['todos'], rascunho: [], grupos: marcados }[e.quem.value];
          try {
            await gravar();
          } catch (falha) {
            if (falha instanceof ErroApi && falha.codigo === 'CONFLITO') {
              salvar(); // refaz o pedido e oferece guardar como cópia
              return;
            }
            dados.publico = antes.publico;
            throw falha;
          } finally {
            pintarSalvar();
          }
        },
      }),
    );
  }

  // ---------- Tela ----------
  const oficina = h(
    'div',
    { class: 'oficina' },
    h(
      'header',
      { class: 'oficina__topo' },
      h(
        'a',
        { class: 'botao botao--quieto', href: '#/estrategias' },
        icone('voltar'),
        'Estratégias',
      ),
      h('h1', { class: 'so-leitor' }, dados.id ? 'Corrigir estratégia' : 'Nova estratégia'),
      nome,
      botaoPublico,
      botaoSalvar,
    ),
    paleta,
    h('div', { class: 'oficina__campo' }, barra, h('div', { class: 'moldura' }, svg)),
    h('div', { class: 'oficina__tempo' }, tocador.controles, momentos),
    inspetor,
  );

  function pintar(refazerPainel = false) {
    tocador.definir(plano, momento);
    svg.dataset.ferramenta = ferramenta;
    pintarSalvar();
    if (gesto) return; // no meio do arrasto só o campo muda
    pintarFerramentas();
    pintarMomentos();
    if (refazerPainel) pintarInspetor();
  }

  oficina.addEventListener('keydown', (e) => {
    const comando = e.ctrlKey || e.metaKey;
    const tecla = e.key.toLowerCase();
    if (comando && tecla === 's') {
      e.preventDefault();
      salvar();
      return;
    }
    const escrevendo = e.target.matches(
      'textarea, select, input:not([type=radio], [type=checkbox])',
    );
    if (comando && !escrevendo && (tecla === 'z' || tecla === 'y')) {
      e.preventDefault();
      if (tecla === 'y' || e.shiftKey) refazer();
      else desfazer();
      return;
    }
    if (e.target !== svg) return;
    const passo = e.shiftKey ? 50 : 10;
    const anda = {
      arrowup: [0, -passo],
      arrowdown: [0, passo],
      arrowleft: [-passo, 0],
      arrowright: [passo, 0],
    }[tecla];
    if (anda && escolhidas.size) empurrar(...anda);
    else if (tecla === 'delete' || tecla === 'backspace') apagarEscolha();
    else if (tecla === ' ') tocador.alternar();
    else if (comando && tecla === 'a') {
      escolher(plano.pecas.map((p) => p.id));
      pintar(true);
    } else if (tecla === 'escape') {
      escolher([]);
      ferramenta = 'selecionar';
      pintar(true);
    } else return;
    e.preventDefault();
  });

  const avisarAoFechar = (e) => {
    if (sujo()) e.preventDefault();
  };
  addEventListener('beforeunload', avisarAoFechar);
  painel.segurarSaida(sujo);
  const casca = document.getElementById('casca');
  casca.classList.add('casca--oficina');
  painel.aoSair.push(() => {
    tocador.pausar();
    removeEventListener('beforeunload', avisarAoFechar);
    casca.classList.remove('casca--oficina');
  });

  alvo.replaceChildren(oficina);
  pintar(true);
}
