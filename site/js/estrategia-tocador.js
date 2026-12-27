// Toca a estratégia: anda no tempo, avisa a cada quadro e cuida dos botões de tocar e pausar.
import { h, icone } from './comum.js';
import { preparar, quadroEm } from './estrategia-plano.js';

const VELOCIDADES = [0.5, 1, 1.5, 2, 3];
const relogio = (segundos) =>
  `${Math.floor(segundos / 60)}:${String(Math.floor(segundos % 60)).padStart(2, '0')}`;

// aoMostrar(quadro, tocando) roda a cada quadro.
export function criarTocador(aoMostrar) {
  // Quem pediu menos movimento vê um momento de cada vez, sem ninguém deslizando.
  const semAndar = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let preparo = null;
  let momento = 0;
  let local = Infinity; // segundos desde o começo do momento; Infinity = parado, já no lugar
  let tocando = false;
  let velocidade = 1;
  let pedido = 0;
  let ultimoTempo = 0;

  const botaoDe = (rotulo, nome, onclick) =>
    h(
      'button',
      { class: 'botao-icone', type: 'button', 'aria-label': rotulo, title: rotulo, onclick },
      icone(nome),
    );
  const anterior = botaoDe('Momento anterior', 'anterior', () => irPara(momento - 1));
  const proximo = botaoDe('Próximo momento', 'proximo', () => irPara(momento + 1));
  const tocar = h('button', { class: 'botao tocador__tocar', type: 'button', onclick: alternar });
  const repetir = h(
    'button',
    {
      class: 'botao-icone',
      type: 'button',
      'aria-pressed': 'false',
      'aria-label': 'Repetir sem parar',
      title: 'Repetir sem parar',
      onclick: () => repetir.setAttribute('aria-pressed', String(repetir.ariaPressed !== 'true')),
    },
    icone('repetir'),
  );
  const trilho = h('input', {
    type: 'range',
    class: 'tocador__trilho',
    min: '0',
    step: '0.01',
    'aria-label': 'Tempo da estratégia',
  });
  const tempo = h('span', { class: 'tocador__tempo' });
  const escolha = h(
    'select',
    { class: 'tocador__velocidade', 'aria-label': 'Velocidade', title: 'Velocidade' },
    VELOCIDADES.map((v) =>
      h('option', { value: v, selected: v === 1 }, `${String(v).replace('.', ',')}×`),
    ),
  );
  escolha.addEventListener('change', () => {
    velocidade = Number(escolha.value);
  });
  trilho.addEventListener('input', () => {
    pausar();
    const t = Number(trilho.value);
    momento = preparo.tempos.findLastIndex((x) => x.inicio <= t);
    local = t - preparo.tempos[momento].inicio;
    mostrar();
  });

  let desenhado = null;
  function mostrar() {
    const { tempos, total } = preparo;
    const { inicio, anda } = tempos[momento];
    const agora = inicio + Math.min(local, local === Infinity ? anda : local);
    trilho.max = total;
    trilho.value = agora;
    trilho.setAttribute('aria-valuetext', `Momento ${momento + 1} de ${tempos.length}`);
    tempo.textContent = `${relogio(agora)} / ${relogio(total)}`;
    anterior.disabled = momento === 0;
    proximo.disabled = momento === tempos.length - 1;
    tocar.disabled = tempos.length < 2;
    if (desenhado !== tocando) {
      desenhado = tocando;
      tocar.replaceChildren(icone(tocando ? 'pausar' : 'tocar'), tocando ? 'Pausar' : 'Tocar');
    }
    aoMostrar(quadroEm(preparo, momento, semAndar ? Infinity : local), tocando);
  }

  function passar(agora) {
    // Aba que ficou escondida volta de onde parou, sem dar um salto.
    local += Math.min(0.1, (agora - ultimoTempo) / 1000) * velocidade;
    ultimoTempo = agora;
    const { tempos } = preparo;
    while (local >= tempos[momento].fim - tempos[momento].inicio) {
      if (momento === tempos.length - 1) {
        if (repetir.ariaPressed !== 'true') {
          local = Infinity;
          pausar();
          mostrar();
          return;
        }
        momento = 0;
        local = 0;
        break;
      }
      local -= tempos[momento].fim - tempos[momento].inicio;
      momento++;
    }
    mostrar();
    pedido = requestAnimationFrame(passar);
  }

  function alternar() {
    if (tocando) {
      pausar();
      mostrar();
      return;
    }
    const { tempos } = preparo;
    if (tempos.length < 2) return;
    if (local === Infinity) {
      // Parado no fim, volta ao começo. Parado no meio, já sai para o próximo momento.
      if (momento === tempos.length - 1) [momento, local] = [0, 0];
      else local = tempos[momento].fim - tempos[momento].inicio;
    }
    tocando = true;
    ultimoTempo = performance.now();
    pedido = requestAnimationFrame(passar);
  }

  function pausar() {
    tocando = false;
    cancelAnimationFrame(pedido);
  }

  // Para no momento i, com todos já no lugar.
  function irPara(i) {
    pausar();
    momento = Math.max(0, Math.min(preparo.tempos.length - 1, i));
    local = Infinity;
    mostrar();
  }

  return {
    controles: h(
      'div',
      { class: 'tocador', role: 'group', 'aria-label': 'Animação' },
      anterior,
      tocar,
      proximo,
      trilho,
      tempo,
      escolha,
      repetir,
    ),
    // Troca o plano sem sair do momento atual.
    definir(plano, i = momento) {
      preparo = preparar(plano);
      irPara(i);
    },
    irPara,
    alternar,
    pausar,
    momento: () => momento,
    parado: () => local === Infinity,
    tocando: () => tocando,
  };
}
