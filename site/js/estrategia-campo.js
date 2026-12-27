// O campo de batalha na tela: o mapa, as peças, os rastros e os desenhos, em SVG.
// Só mostra. Quem calcula o que mostrar é estrategia-plano.js; quem deixa mexer é o editor.
import { numero } from './comum.js';
import {
  casasDeWesteros,
  formacoes,
  gruposDePecas,
  simbolosDoMapa,
  situacoesDePeca,
  tropas,
} from './conteudo.js';
import { ALTURA, LARGURA, criarRota, limitar, naRota, pontosAte } from './estrategia-plano.js';

const SVG = 'http://www.w3.org/2000/svg';
const RAIO = 30; // da peça média, em unidades do campo
// Em pixels: no celular a peça cresce para dar para ver e, no editor, para caber no dedo.
const RAIO_MINIMO_PARA_VER = 10;
const RAIO_MINIMO_PARA_TOCAR = 13;
const LETRA = 23; // do nome da peça, em unidades do campo
const LETRA_MINIMA_NA_TELA = 12; // em pixels
const TAMANHOS = { p: 0.74, m: 1, g: 1.4 };
const ESPESSURAS = { fina: 6, media: 11, grossa: 19 };
const ESCALAS_DE_MARCA = { fina: 0.75, media: 1, grossa: 1.45 };
const CASA_DO_GRADE = 100;

export function s(tag, atributos, ...filhos) {
  const el = document.createElementNS(SVG, tag);
  for (const [chave, valor] of Object.entries(atributos || {}))
    if (valor != null && valor !== false) el.setAttribute(chave, valor);
  el.append(...filhos.flat(Infinity).filter((f) => f != null && f !== false));
  return el;
}

const simbolo = (nome, tamanho, x = 0, y = 0) =>
  s('use', {
    class: 'simbolo',
    href: `/img/icones.svg#i-${nome}`,
    x: x - tamanho / 2,
    y: y - tamanho / 2,
    width: tamanho,
    height: tamanho,
  });

const acharNome = (lista, id) => lista.find((x) => x.id === id)?.nome || '';
const acharIcone = (lista, id) => lista.find((x) => x.id === id)?.icone;

export const nomeDaCasa = (casa) =>
  casasDeWesteros.find((c) => c.nome.toLowerCase() === casa)?.nome || casa;

export const nomeDoGrupo = (peca) =>
  peca.grupo === 'inimigos'
    ? `Casa ${nomeDaCasa(peca.casa)}`
    : acharNome(gruposDePecas, peca.grupo);

export const nomeDaPeca = (peca) => peca.nome || nomeDoGrupo(peca);

// "Vanguarda, Exército, 200 homens, infantaria" — para lista e leitor de tela.
export function descreverPeca(peca) {
  return [
    peca.nome,
    nomeDoGrupo(peca),
    peca.homens ? `${numero(peca.homens)} ${peca.homens === 1 ? 'homem' : 'homens'}` : '',
    peca.tropa === 'nenhuma' ? '' : acharNome(tropas, peca.tropa).toLowerCase(),
  ]
    .filter(Boolean)
    .join(', ');
}

// ---------- Peças ----------

const bolinha = (x, y) => s('circle', { cx: x, cy: y, r: 5.5 });

// Cada formação é desenhada virada para cima, com a peça no centro.
const DESENHO_DA_FORMACAO = {
  livre: () => [],
  linha: () =>
    [-46, -61].flatMap((y) => [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((n) => bolinha(n * 16, y))),
  coluna: () => [46, 61, 76, 91, 106].flatMap((y) => [-16, 0, 16].map((x) => bolinha(x, y))),
  cunha: () =>
    [0, 1, 2, 3, 4].flatMap((n) =>
      (n ? [-1, 1] : [0]).flatMap((lado) => [
        bolinha(lado * n * 15, -72 + n * 15),
        n < 4 ? bolinha(lado * n * 15, -56 + n * 15) : null,
      ]),
    ),
  circulo: () =>
    Array.from({ length: 18 }, (_, n) => {
      const a = (n / 18) * 2 * Math.PI;
      return bolinha(Math.cos(a) * 52, Math.sin(a) * 52);
    }),
  muralha: () =>
    [-3, -2, -1, 0, 1, 2, 3].map((n) =>
      s('rect', { x: -11, y: -58, width: 22, height: 10, rx: 3, transform: `rotate(${n * 26})` }),
    ),
};

const ICONE_DO_GRUPO = { mantos_dourados: 'manto', mantos_brancos: 'manto', nobres: 'coroa' };

function rostoDaPeca(peca) {
  if (peca.grupo === 'inimigos')
    return [
      s('path', {
        class: 'peca__corpo',
        d: 'M0 -36L30 -28V4C30 22 16 33 0 39C-16 33 -30 22 -30 4V-28Z',
      }),
      s('image', { href: `/img/casas/${peca.casa}.webp`, x: -23, y: -28, width: 46, height: 54 }),
    ];
  return [
    s('circle', { class: 'peca__corpo', r: RAIO }),
    peca.grupo === 'exercito'
      ? s('image', { href: '/img/logo-96.png', x: -23, y: -23, width: 46, height: 46 })
      : simbolo(ICONE_DO_GRUPO[peca.grupo], 34),
  ];
}

function numeroDeHomens(peca) {
  const texto = numero(peca.homens);
  const largura = 16 + texto.length * 10;
  return s(
    'g',
    { class: 'peca__homens', transform: 'translate(12 -30)' },
    s('rect', { x: 0, y: -12, width: largura, height: 23, rx: 11.5 }),
    s('text', { x: largura / 2, y: 6, 'text-anchor': 'middle' }, texto),
  );
}

function montarPeca(peca, formacao, situacao) {
  const tropa = acharIcone(tropas, peca.tropa);
  const aviso = acharIcone(situacoesDePeca, situacao);
  return [
    s('g', { class: 'peca__formacao' }, DESENHO_DA_FORMACAO[formacao]()),
    s('circle', { class: 'peca__alvo', r: 44 }),
    s('circle', { class: 'peca__pulso', r: 38 }),
    s('g', { class: 'peca__rosto' }, rostoDaPeca(peca)),
    tropa &&
      s(
        'g',
        { class: 'peca__tropa', transform: 'translate(-25 23)' },
        s('circle', { r: 14 }),
        simbolo(tropa, 19),
      ),
    aviso &&
      s(
        'g',
        { class: 'peca__aviso', transform: 'translate(-25 -25)' },
        s('circle', { r: 14 }),
        simbolo(aviso, 19),
      ),
    peca.homens && numeroDeHomens(peca),
    s(
      'text',
      { class: 'peca__nome', 'text-anchor': 'middle' },
      peca.nome || (peca.grupo === 'inimigos' ? nomeDaCasa(peca.casa) : ''),
    ),
  ];
}

const classesDaPeca = (peca) =>
  `peca peca--${peca.grupo}${peca.cor ? ` cor--${peca.cor} peca--pintada` : ''}`;

// A peça solta, para botões e listas.
export function figuraDaPeca(peca) {
  return s(
    'svg',
    { class: 'figura', viewBox: '-40 -40 80 82', 'aria-hidden': 'true' },
    s('g', { class: classesDaPeca(peca) }, s('g', { class: 'peca__rosto' }, rostoDaPeca(peca))),
  );
}

export function figuraDaFormacao(id) {
  const y = { coluna: -30, livre: -71, circulo: -71, muralha: -85 }[id] ?? -100;
  return s(
    'svg',
    { class: 'figura figura--formacao', viewBox: `-75 ${y} 150 142`, 'aria-hidden': 'true' },
    s('g', { class: 'peca__formacao' }, DESENHO_DA_FORMACAO[id]()),
    s('circle', { class: 'figura__centro', r: 26 }),
  );
}

// ---------- Rastros e desenhos ----------

const linhaDe = (pontos) =>
  `M${pontos.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;

function pontaDaSeta(rota, quanto, largura) {
  const fim = naRota(rota, quanto);
  // O ângulo do último pedacinho treme; olhar um pouco para trás deixa a ponta firme.
  const antes = naRota(rota, Math.max(0, quanto - (largura * 2.5) / (rota.total || 1)));
  const angulo = (Math.atan2(fim.x - antes.x, antes.y - fim.y) * 180) / Math.PI;
  const t = largura * 1.9;
  return s('path', {
    class: 'desenho__ponta',
    d: `M0 ${-t}L${t} ${t * 0.8}L0 ${t * 0.35}L${-t} ${t * 0.8}Z`,
    transform: `translate(${fim.x} ${fim.y}) rotate(${angulo})`,
  });
}

function letreiro(texto, x, y, tamanho) {
  return texto
    ? s(
        'text',
        { class: 'desenho__texto', x, y, 'text-anchor': 'middle', 'font-size': tamanho },
        texto,
      )
    : null;
}

function montarDesenho(d, quanto, escala) {
  const largura = ESPESSURAS[d.espessura];
  const [x, y] = d.pontos[0];
  if (d.tipo === 'texto')
    return [letreiro(d.texto || 'Texto', x, y, (20 + largura * 1.6) * Math.sqrt(escala))];

  if (d.tipo === 'marca') {
    const marca = simbolosDoMapa.find((m) => m.id === d.simbolo) || simbolosDoMapa[0];
    const t = ESCALAS_DE_MARCA[d.espessura] * escala;
    return [
      s(
        'g',
        { class: 'desenho__marca', transform: `translate(${x} ${y}) scale(${t})` },
        s('circle', { r: 25 }),
        simbolo(marca.icone, 32),
        letreiro(d.texto, 0, 50, 24),
      ),
    ];
  }

  if (d.tipo === 'area') {
    const [x2, y2] = d.pontos[1] || d.pontos[0];
    const cx = (x + x2) / 2,
      cy = (y + y2) / 2;
    return [
      s('ellipse', {
        class: 'desenho__area',
        cx,
        cy,
        rx: Math.abs(x2 - x) / 2,
        ry: Math.abs(y2 - y) / 2,
        'stroke-width': largura / 2,
        'stroke-dasharray': d.tracejado ? `${largura * 2} ${largura * 1.4}` : null,
      }),
      letreiro(d.texto, cx, cy + 9, 28 * Math.sqrt(escala)),
    ];
  }

  const rota = criarRota(d.pontos);
  const traco = linhaDe(pontosAte(rota, quanto));
  const tracejado = d.tracejado ? `${largura * 1.6} ${largura * 2}` : null;
  const meio = naRota(rota, 0.5);
  return [
    s('path', { class: 'desenho__pega', d: traco }),
    s('path', { class: 'desenho__sombra', d: traco, 'stroke-width': largura + 6 }),
    s('path', {
      class: 'desenho__traco',
      d: traco,
      'stroke-width': largura,
      'stroke-dasharray': tracejado,
    }),
    d.tipo === 'seta' && rota.total ? pontaDaSeta(rota, quanto, largura) : null,
    quanto >= 1 ? letreiro(d.texto, meio.x, meio.y - largura - 10, 26 * Math.sqrt(escala)) : null,
  ];
}

// ---------- Campo ----------

function montarGrade() {
  const linhas = [];
  for (let x = CASA_DO_GRADE; x < LARGURA; x += CASA_DO_GRADE)
    linhas.push(s('path', { d: `M${x} 0V${ALTURA}` }));
  for (let y = CASA_DO_GRADE; y < ALTURA; y += CASA_DO_GRADE)
    linhas.push(s('path', { d: `M0 ${y}H${LARGURA}` }));
  const letras = Array.from({ length: LARGURA / CASA_DO_GRADE }, (_, n) =>
    s(
      'text',
      { x: n * CASA_DO_GRADE + CASA_DO_GRADE / 2, y: 26, 'text-anchor': 'middle' },
      String.fromCharCode(65 + n),
    ),
  );
  const numeros = Array.from({ length: ALTURA / CASA_DO_GRADE }, (_, n) =>
    s('text', { x: 10, y: n * CASA_DO_GRADE + CASA_DO_GRADE / 2 + 8 }, n + 1),
  );
  return s('g', { class: 'campo__grade' }, linhas, letras, numeros);
}

export function criarCampo({ rotulo = 'Campo de batalha', papel = 'img' } = {}) {
  const raioMinimo = papel === 'img' ? RAIO_MINIMO_PARA_VER : RAIO_MINIMO_PARA_TOCAR;
  const camada = (nome) => s('g', { class: `campo__${nome}` });
  const rastros = camada('rastros');
  const areas = camada('areas');
  const desenhos = camada('desenhos');
  const pecas = camada('pecas');
  const apoio = camada('apoio'); // alças e seleção, só o editor usa
  const svg = s(
    'svg',
    { class: 'campo-de-batalha', role: papel, 'aria-label': rotulo },
    s('image', {
      class: 'campo__mapa',
      href: '/img/campo-batalha.jpg',
      width: LARGURA,
      height: ALTURA,
      preserveAspectRatio: 'none',
    }),
    s('rect', { class: 'campo__luz', width: LARGURA, height: ALTURA }),
    montarGrade(),
    areas,
    rastros,
    desenhos,
    pecas,
    apoio,
  );

  const naTela = new Map(); // id da peça -> elemento e o que já está desenhado nele
  let riscados = new Map(); // desenho -> elemento
  let vista = { x: 0, y: 0, zoom: 1 };
  let escala = 1;
  let letra = LETRA;
  let ultimo = null;

  function medir() {
    const pixels = (svg.clientWidth || LARGURA) / (LARGURA / vista.zoom);
    escala = Math.max(1 / Math.sqrt(vista.zoom), raioMinimo / (RAIO * pixels));
    letra = Math.max(LETRA, LETRA_MINIMA_NA_TELA / (pixels * escala));
    svg.style.setProperty('--letra', `${letra.toFixed(1)}px`);
  }

  function enquadrar(x, y, zoom) {
    zoom = limitar(zoom, 1, 4);
    const largura = LARGURA / zoom,
      altura = ALTURA / zoom;
    vista = { zoom, x: limitar(x, 0, LARGURA - largura), y: limitar(y, 0, ALTURA - altura) };
    svg.setAttribute('viewBox', `${vista.x} ${vista.y} ${largura} ${altura}`);
    svg.toggleAttribute('data-perto', zoom > 1);
    medir();
    if (ultimo) mostrar(...ultimo);
  }

  // Aproxima em volta de um ponto do campo (o centro, se ninguém disser).
  function aproximar(zoom, centro) {
    zoom = limitar(zoom, 1, 4);
    const c = centro || {
      x: vista.x + LARGURA / vista.zoom / 2,
      y: vista.y + ALTURA / vista.zoom / 2,
    };
    enquadrar(c.x - LARGURA / zoom / 2, c.y - ALTURA / zoom / 2, zoom);
  }

  function mostrarPeca(p, opcoes) {
    let item = naTela.get(p.peca.id);
    if (!item) {
      item = { el: s('g', { 'data-peca': p.peca.id }), chave: '' };
      naTela.set(p.peca.id, item);
      pecas.append(item.el);
    }
    const { el } = item;
    const fantasma = !p.visivel && opcoes.fantasmas?.(p.peca);
    const quadro = p.visivel ? p : fantasma;
    el.style.display = quadro ? '' : 'none';
    if (!quadro) return;
    const chave = JSON.stringify([p.peca, quadro.formacao, quadro.situacao]);
    if (chave !== item.chave) {
      item.chave = chave;
      el.setAttribute('class', classesDaPeca(p.peca));
      el.setAttribute('data-situacao', quadro.situacao);
      el.replaceChildren(...montarPeca(p.peca, quadro.formacao, quadro.situacao).filter(Boolean));
    }
    const t = escala * TAMANHOS[p.peca.tamanho];
    el.setAttribute(
      'transform',
      `translate(${quadro.x.toFixed(1)} ${quadro.y.toFixed(1)}) scale(${t.toFixed(3)})`,
    );
    // Perto da borda de baixo o nome passa para cima da peça, senão seria cortado.
    const cabeEmbaixo = quadro.y + (40 + letra) * t < ALTURA;
    el.lastChild.setAttribute('y', cabeEmbaixo ? 37 + letra : -46);
    el.firstChild.setAttribute('transform', `rotate(${(quadro.giro || 0).toFixed(1)})`);
    el.style.opacity = fantasma ? 0.35 : p.visivel < 1 ? p.visivel : '';
    el.toggleAttribute('data-escolhida', Boolean(opcoes.escolhidas?.has(p.peca.id)));
  }

  function mostrarDesenhos(lista, opcoes) {
    const agora = new Map();
    for (const { desenho, quanto, visivel } of lista) {
      const item = riscados.get(desenho) || { el: s('g', {}), chave: '' };
      const chave = JSON.stringify([desenho, quanto, escala]);
      if (chave !== item.chave) {
        item.chave = chave;
        item.el.setAttribute('class', `desenho desenho--${desenho.tipo} cor--${desenho.cor}`);
        item.el.setAttribute('data-desenho', desenho.id);
        item.el.replaceChildren(...montarDesenho(desenho, quanto, escala).filter(Boolean));
      }
      const some = ['seta', 'linha'].includes(desenho.tipo) ? visivel : visivel * quanto;
      item.el.style.opacity = some < 1 ? some : '';
      item.el.toggleAttribute('data-escolhida', opcoes.desenho === desenho.id);
      agora.set(desenho, item);
    }
    riscados = agora;
    areas.replaceChildren(
      ...[...agora].filter(([d]) => d.tipo === 'area').map(([, item]) => item.el),
    );
    desenhos.replaceChildren(
      ...[...agora].filter(([d]) => d.tipo !== 'area').map(([, item]) => item.el),
    );
  }

  function mostrar(quadro, campo, opcoes = {}) {
    ultimo = [quadro, campo, opcoes];
    svg.dataset.luz = campo.luz;
    svg.toggleAttribute('data-grade', campo.grade);
    svg.toggleAttribute('data-sem-nomes', !campo.nomes);
    svg.toggleAttribute('data-sem-homens', !campo.homens);

    const presentes = new Set(quadro.pecas.map((p) => p.peca.id));
    for (const [id, { el }] of naTela)
      if (!presentes.has(id)) {
        el.remove();
        naTela.delete(id);
      }
    for (const p of quadro.pecas) mostrarPeca(p, opcoes);

    rastros.replaceChildren(
      ...(campo.trajetos
        ? quadro.pecas
            .filter((p) => p.visivel && p.rota?.total && p.andado > 0)
            .map((p) =>
              s(
                'g',
                { class: `rastro ${classesDaPeca(p.peca)}` },
                s('path', { d: linhaDe(pontosAte(p.rota, p.andado)) }),
                s('circle', { cx: p.rota.pontos[0][0], cy: p.rota.pontos[0][1], r: 7 }),
              ),
            )
        : []),
    );
    mostrarDesenhos(quadro.desenhos, opcoes);
  }

  enquadrar(0, 0, 1);
  new ResizeObserver(() => {
    const antes = escala;
    medir();
    if (ultimo && Math.abs(antes - escala) > 0.01) mostrar(...ultimo);
  }).observe(svg);

  return {
    svg,
    apoio,
    mostrar,
    aproximar,
    enquadrar,
    vista: () => vista,
    escala: () => escala,
    // Do ponto na tela (mouse ou dedo) para a posição no campo.
    pontoEm(evento) {
      const p = new DOMPoint(evento.clientX, evento.clientY).matrixTransform(
        svg.getScreenCTM().inverse(),
      );
      return { x: p.x, y: p.y };
    },
  };
}

export const nomeDaFormacao = (id) => acharNome(formacoes, id);
export const nomeDaSituacao = (id) => acharNome(situacoesDePeca, id);
