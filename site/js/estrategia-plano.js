// O plano de batalha: como nasce, como muda e onde cada peça está em cada instante.
// Aqui não há nada de tela. O formato é o do CONTRATO-API.md; o campo mede 1600 x 900.
//
// Um momento guarda só as peças que mudaram nele. As outras continuam como no momento anterior,
// então corrigir o começo da estratégia já corrige o que vem depois.

export const LARGURA = 1600;
export const ALTURA = 900;
export const LIMITES = { pecas: 60, momentos: 20, desenhos: 30, pontos: 24 };

export const limitar = (valor, minimo, maximo) => Math.min(maximo, Math.max(minimo, valor));
const suave = (u) => u * u * (3 - 2 * u);

export const novoId = () =>
  Array.from({ length: 8 }, () => Math.floor(Math.random() * 36).toString(36)).join('');

export const noCampo = ({ x, y }) => ({
  x: Math.round(limitar(x, 0, LARGURA)),
  y: Math.round(limitar(y, 0, ALTURA)),
});

export const novoMomento = (resto = {}) => ({
  id: novoId(),
  titulo: '',
  narracao: '',
  duracao: 3,
  pausa: 1,
  posicoes: {},
  desenhos: [],
  ...resto,
});

export const novoPlano = () => ({
  campo: { luz: 'dia', grade: false, nomes: true, homens: true, trajetos: true },
  pecas: [],
  momentos: [novoMomento({ titulo: 'Posição inicial' })],
});

// ---------- Mudanças no plano ----------

// O que vale para a peça no momento i: a última posição marcada até ali, ou nada.
export function posicaoEm(plano, pecaId, i) {
  for (let k = i; k >= 0; k--) {
    const p = plano.momentos[k].posicoes[pecaId];
    if (p) return p;
  }
  return null;
}

// Devolve a posição do próprio momento, criando a partir do anterior se ainda não havia.
export function marcarPosicao(plano, pecaId, i) {
  const posicoes = plano.momentos[i].posicoes;
  if (!posicoes[pecaId]) {
    const antes = posicaoEm(plano, pecaId, i);
    if (!antes) return null;
    posicoes[pecaId] = { ...antes, caminho: [], espera: 0 };
  }
  return posicoes[pecaId];
}

export function apagarPeca(plano, pecaId) {
  plano.pecas = plano.pecas.filter((p) => p.id !== pecaId);
  for (const m of plano.momentos) delete m.posicoes[pecaId];
}

export function apagarMomento(plano, i) {
  const [saiu] = plano.momentos.splice(i, 1);
  const seguinte = plano.momentos[i];
  if (seguinte) {
    // O que tinha mudado no momento apagado passa para o seguinte; senão a peça voltaria atrás.
    for (const [id, p] of Object.entries(saiu.posicoes))
      seguinte.posicoes[id] ||= { ...p, caminho: [], espera: 0 };
    seguinte.desenhos.unshift(...saiu.desenhos.filter((d) => d.fica));
    seguinte.desenhos.splice(LIMITES.desenhos);
  }
  // Peça que só existia no momento apagado deixa de existir.
  for (const peca of [...plano.pecas])
    if (!plano.momentos.some((m) => m.posicoes[peca.id])) apagarPeca(plano, peca.id);
}

// ---------- Caminhos ----------

// Curva que passa por todos os pontos (Catmull-Rom), em pedacinhos retos.
function curva(pontos) {
  if (pontos.length < 3) return pontos;
  const saida = [pontos[0]];
  const conta = (a, b, c, d, u) =>
    0.5 *
    (2 * b +
      (c - a) * u +
      (2 * a - 5 * b + 4 * c - d) * u * u +
      (3 * b - a - 3 * c + d) * u * u * u);
  for (let i = 0; i < pontos.length - 1; i++) {
    const a = pontos[i - 1] || pontos[i],
      b = pontos[i],
      c = pontos[i + 1],
      d = pontos[i + 2] || c;
    for (let k = 1; k <= 10; k++)
      saida.push([conta(a[0], b[0], c[0], d[0], k / 10), conta(a[1], b[1], c[1], d[1], k / 10)]);
  }
  return saida;
}

// Uma rota sabe o próprio tamanho, para a peça andar sempre na mesma velocidade.
export function criarRota(pontos) {
  const p = curva(pontos);
  const soma = [0];
  for (let i = 1; i < p.length; i++)
    soma.push(soma[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  return { pontos: p, soma, total: soma.at(-1) };
}

// 0 é para cima, no sentido do relógio.
const anguloDe = (a, b) => (Math.atan2(b[0] - a[0], a[1] - b[1]) * 180) / Math.PI;

export function naRota(rota, u) {
  const { pontos, soma, total } = rota;
  if (!total) return { x: pontos[0][0], y: pontos[0][1], angulo: 0, i: 0 };
  const alvo = limitar(u, 0, 1) * total;
  let i = 1;
  while (i < soma.length - 1 && (soma[i] < alvo || soma[i] === soma[i - 1])) i++;
  const parte = soma[i] > soma[i - 1] ? (alvo - soma[i - 1]) / (soma[i] - soma[i - 1]) : 1;
  const a = pontos[i - 1],
    b = pontos[i];
  return {
    x: a[0] + (b[0] - a[0]) * parte,
    y: a[1] + (b[1] - a[1]) * parte,
    angulo: anguloDe(a, b),
    i,
  };
}

// Só o começo da rota, até a fração u: é assim que a seta "se desenha".
export function pontosAte(rota, u) {
  if (u >= 1) return rota.pontos;
  const fim = naRota(rota, u);
  return [...rota.pontos.slice(0, fim.i), [fim.x, fim.y]];
}

// Menos pontos com a mesma forma (Douglas-Peucker): o traço da mão vira uma curva limpa.
export function simplificar(pontos, tolerancia = 9) {
  const reduzir = (lista, folga) => {
    if (lista.length < 3) return lista;
    const a = lista[0],
      b = lista.at(-1);
    const base = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let maior = 0,
      onde = 0;
    for (let i = 1; i < lista.length - 1; i++) {
      const p = lista[i];
      const longe = base
        ? Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / base
        : Math.hypot(p[0] - a[0], p[1] - a[1]);
      if (longe > maior) [maior, onde] = [longe, i];
    }
    if (maior <= folga) return [a, b];
    return [
      ...reduzir(lista.slice(0, onde + 1), folga).slice(0, -1),
      ...reduzir(lista.slice(onde), folga),
    ];
  };
  let saida = reduzir(pontos, tolerancia);
  while (saida.length > LIMITES.pontos) saida = reduzir(pontos, (tolerancia *= 1.5));
  return saida;
}

// ---------- Animação ----------

function misturarAngulo(a, b, u) {
  const volta = ((((b - a) % 360) + 540) % 360) - 180; // sempre pelo lado mais curto
  return a + volta * u;
}

// Faz uma vez as contas que não mudam entre um quadro e outro.
export function preparar(plano) {
  let relogio = 0;
  const tempos = plano.momentos.map((m, i) => {
    const anda = i ? m.duracao : 0; // no primeiro momento as peças já estão no lugar
    const tempo = { inicio: relogio, anda, fim: relogio + anda + m.pausa };
    relogio = tempo.fim;
    return tempo;
  });
  const pecas = plano.pecas.map((peca) => {
    let antes = null;
    let giro = peca.grupo === 'inimigos' ? 180 : 0;
    const passos = plano.momentos.map((m) => {
      const p = m.posicoes[peca.id];
      const passo = { de: antes, ate: p || antes, rota: null, espera: 0, giroDe: giro };
      if (p) {
        const andou =
          antes &&
          antes.situacao !== 'fora' &&
          (p.caminho.length > 0 || Math.hypot(p.x - antes.x, p.y - antes.y) > 1);
        if (andou) passo.rota = criarRota([[antes.x, antes.y], ...p.caminho, [p.x, p.y]]);
        passo.espera = p.espera;
        passo.giroFixo = p.giro;
        giro = p.giro ?? (passo.rota?.total ? naRota(passo.rota, 1).angulo : giro);
        antes = p;
      }
      passo.giroAte = giro;
      return passo;
    });
    return { peca, passos };
  });
  return { plano, tempos, pecas, total: relogio };
}

const presente = (p) => Boolean(p) && p.situacao !== 'fora';
// Estas aparecem já na saída; combate e derrota só fazem sentido na chegada.
const LOGO_NA_SAIDA = ['normal', 'escondido', 'recuo'];

function pecaNoQuadro({ peca, passos }, i, local, anda) {
  const passo = passos[i];
  const { de, ate, rota } = passo;
  const espera = Math.min(passo.espera, anda * 0.9);
  const u = anda ? limitar((local - espera) / (anda - espera), 0, 1) : 1;
  const estava = presente(de),
    estara = presente(ate);
  if (!estava && !estara) return { peca, visivel: 0 };

  const andado = suave(u);
  const lugar = rota ? naRota(rota, andado) : estava && !estara ? de : ate;
  let giro;
  if (rota?.total) {
    giro = misturarAngulo(passo.giroDe, lugar.angulo, suave(limitar(u / 0.2, 0, 1)));
    if (passo.giroFixo != null)
      giro = misturarAngulo(giro, passo.giroFixo, suave(limitar((u - 0.7) / 0.3, 0, 1)));
  } else giro = misturarAngulo(passo.giroDe, passo.giroAte, andado);

  const chegando = u >= 1 || !estava;
  const situacao =
    chegando || (u > 0 && LOGO_NA_SAIDA.includes(ate.situacao)) ? ate.situacao : de.situacao;
  return {
    peca,
    x: lugar.x,
    y: lugar.y,
    giro,
    formacao: (u >= 0.5 || !estava ? ate : de).formacao,
    situacao: situacao === 'fora' ? de.situacao : situacao,
    visivel: (estava ? 1 - u : 0) + (estara ? u : 0),
    rota,
    andado,
  };
}

// Tudo o que aparece no campo no momento i, `local` segundos depois de ele começar.
export function quadroEm(preparo, i, local) {
  const { plano, tempos, pecas } = preparo;
  const { anda } = tempos[i];
  const desenhos = [];
  plano.momentos.slice(0, i + 1).forEach((m, k) => {
    for (const desenho of m.desenhos) {
      if (k === i) {
        const quanto = anda ? limitar(local / Math.min(anda, 1.4), 0, 1) : 1;
        desenhos.push({ desenho, quanto, visivel: 1 });
      } else if (desenho.fica) desenhos.push({ desenho, quanto: 1, visivel: 1 });
      else if (k === i - 1 && local < 0.4)
        desenhos.push({ desenho, quanto: 1, visivel: 1 - local / 0.4 });
    }
  });
  return { momento: i, pecas: pecas.map((p) => pecaNoQuadro(p, i, local, anda)), desenhos };
}

// O campo parado, com todos já no lugar do momento i.
export const emRepouso = (preparo, i) => quadroEm(preparo, i, Infinity);
