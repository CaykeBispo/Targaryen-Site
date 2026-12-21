// A cena do topo da página inicial, que acontece uma vez só:
// o visitante choca o ovo, o dragão nasce, voa pelas letras do título, volta e deita no lugar do ovo.
// O dragão são os quadros prontos que o dono entregou (img/dragao/, cópia de Assets/dragao/), desenhados
// em canvas por dragao-player.js. Aqui não há desenho de dragão.
import './dragao-player.js';

const QUADROS = '/img/dragao/';
const DEITADO_PARADO = '/img/dragao-deitado-parado.webp'; // para quem pediu menos movimento
const TOQUE = 1120; // ms do pouso em que as patas de trás tocam o chão

// Pedaços da casca, nas medidas do desenho do ovo (240 x 320). Os cortes seguem as rachaduras
// de ferramentas/gerar_ovo.py (TRONCO e RAMOS): os dois mudam juntos.
const PEDACOS = [
  [
    [0, 0],
    [70, 0],
    [62, 110],
    [58, 199],
    [40, 186],
    [14, 196],
    [0, 198],
  ],
  [
    [70, 0],
    [124, 0],
    [129, 74],
    [122, 92],
    [131, 118],
    [120, 138],
    [126, 160],
    [101, 186],
    [84, 178],
    [58, 199],
    [62, 110],
  ],
  [
    [124, 0],
    [180, 0],
    [186, 90],
    [193, 156],
    [168, 150],
    [149, 171],
    [126, 160],
    [120, 138],
    [131, 118],
    [122, 92],
    [129, 74],
  ],
  [
    [180, 0],
    [240, 0],
    [240, 126],
    [227, 128],
    [214, 134],
    [193, 156],
    [186, 90],
  ],
  [
    [0, 198],
    [14, 196],
    [40, 186],
    [58, 199],
    [84, 178],
    [101, 186],
    [108, 208],
    [97, 231],
    [106, 252],
    [100, 268],
    [98, 320],
    [0, 320],
  ],
  [
    [101, 186],
    [126, 160],
    [149, 171],
    [168, 150],
    [178, 176],
    [172, 196],
    [184, 214],
    [188, 320],
    [98, 320],
    [100, 268],
    [106, 252],
    [97, 231],
    [108, 208],
  ],
  [
    [168, 150],
    [193, 156],
    [214, 134],
    [227, 128],
    [240, 126],
    [240, 320],
    [188, 320],
    [184, 214],
    [172, 196],
    [178, 176],
  ],
];

const suave = (t) => t * t * (3 - 2 * t);
const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
const sorteio = (min, max) => min + Math.random() * (max - min);
const calmo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Imagens: só depois do conteúdo principal, e o voo só começa com elas prontas ----------
const carregadas = new Map();
function carregarUmaVez(chave, carregar) {
  if (!carregadas.has(chave)) {
    const pedido = carregar();
    pedido.catch(() => carregadas.delete(chave)); // falhou: a próxima tentativa pede de novo
    carregadas.set(chave, pedido);
  }
  return carregadas.get(chave);
}
function carregarImagem(src) {
  return new Promise((ok, falha) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => ok(img);
    img.onerror = () => falha(new Error(`Imagem não carregou: ${src}`));
    img.src = src;
  });
}
const dragaoDaCena = () =>
  calmo()
    ? carregarUmaVez(DEITADO_PARADO, () => carregarImagem(DEITADO_PARADO))
    : carregarUmaVez(QUADROS, () => window.Dragao.carregar(QUADROS));

// ---------- Tempo: tudo passa por aqui para a cena poder ir direto ao fim (janela mudou de tamanho) ----------
const cena = { pressa: false, animacoes: new Set(), esperas: new Set() };

function animar(el, quadros, opcoes) {
  const a = el.animate(quadros, opcoes);
  cena.animacoes.add(a);
  a.finished.catch(() => {}).finally(() => cena.animacoes.delete(a));
  if (cena.pressa) a.finish();
  return a;
}

function espera(ms) {
  if (cena.pressa) return Promise.resolve();
  return new Promise((ok) => {
    const fim = () => {
      clearTimeout(relogio);
      cena.esperas.delete(fim);
      ok();
    };
    const relogio = setTimeout(fim, ms);
    cena.esperas.add(fim);
  });
}

// Chama quadro(ms) a cada quadro da tela até a duração. Usa o tempo real, mas para com a aba escondida:
// um salto grande de tempo (aba voltando) conta como um passo curto.
function tocar(duracao, quadro) {
  return new Promise((ok) => {
    let ms = 0,
      anterior = performance.now();
    const passo = (agora) => {
      ms = cena.pressa ? duracao : Math.min(duracao, ms + limitar(agora - anterior, 0, 250));
      anterior = agora;
      quadro(ms);
      if (ms < duracao) requestAnimationFrame(passo);
      else ok();
    };
    requestAnimationFrame(passo);
  });
}

function apressar() {
  cena.pressa = true;
  for (const a of [...cena.animacoes]) a.finish();
  for (const fim of [...cena.esperas]) fim();
}

// ---------- Caminho do voo ----------
// A altura em cada ponto do caminho: curva suave que passa pelos pontos dados.
// O x dos pontos anda sempre para o mesmo lado, então o dragão nunca volta de costas.
function alturaEm(pontos, x) {
  const ultimo = pontos.length - 2;
  for (let i = 0; i <= ultimo; i++) {
    const [x0, y0] = pontos[i],
      [x1, y1] = pontos[i + 1];
    const t = (x - x0) / (x1 - x0);
    if (t <= 1 || i === ultimo) return y0 + (y1 - y0) * suave(limitar(t, 0, 1));
  }
  return pontos[0][1];
}

// Ida: sai pequeno do ovo, cresce, cruza o título na altura das letras e sai pela esquerda.
// Com o ovo ao lado do título (tela larga) ele faz um arco e atravessa as letras de ponta a ponta.
// Com o ovo em cima do título (celular) não há corrida: ele desce quase reto, passa maior e mais
// devagar, para cobrir as letras, e só então segue para a esquerda.
function trajetoDeIda(g) {
  const meio = g.titulo.top + g.titulo.height / 2;
  const temCorrida = g.ovo.x - g.titulo.right > g.largura * 0.12;
  const entra = temCorrida ? g.titulo.right : g.ovo.x - g.largura * 0.05;
  const pico = temCorrida ? 1 : limitar((0.85 * g.titulo.width) / g.vooW, 1, 1.6);
  const arranque = temCorrida ? 1.6 : 2.2;
  const sai = -g.vooW * (pico + 0.08) * 0.55;
  const pontos = [[g.ovo.x, g.ovo.y]];
  if (temCorrida)
    pontos.push([
      (g.ovo.x + entra) / 2,
      Math.max(g.vooH * 0.6, Math.min(g.ovo.y, meio) - g.vooH * 0.35),
    ]);
  pontos.push([entra, meio]);
  if (g.titulo.left < entra - 24) pontos.push([g.titulo.left, meio]);
  pontos.push([sai, meio - g.vooH * 0.2]);
  return (p) => {
    const x = g.ovo.x + (sai - g.ovo.x) * p ** arranque;
    return {
      x,
      y: alturaEm(pontos, x),
      escala: 0.12 + (pico - 0.12) * suave(limitar(p / 0.4, 0, 1)) + 0.08 * p,
      opacidade: limitar(p / 0.05, 0, 1),
    };
  };
}

// Volta: entra pela esquerda, mais alto, e desce até onde o pouso começa. Devolve a origem do desenho
// (o ponto do chão onde ele termina deitado), que no fim é exatamente a do pouso.
// A duração é um número inteiro de batidas de asa: o pouso começa no quadro 0 do voo. A velocidade cai
// por igual até a que já vem embutida no começo do pouso (uns 300 px/s na escala 1).
function trajetoDeVolta(g, voo, batida) {
  const e = g.escala;
  const meioX = (voo.ox + voo.largura / 2) * e,
    meioY = (voo.oy + voo.altura / 2) * e;
  const de = {
    x: -voo.largura * e * 0.52 + meioX,
    y: Math.max(voo.altura * e * 0.42, g.origem.y + meioY - 140 * e) - meioY,
  };
  const percurso = g.origem.x - de.x;
  const batidas = limitar(Math.round(percurso / (0.38 * e * batida)), 1, 3);
  const duracao = batidas * batida;
  const chegada = 0.3 * e * duracao,
    saida = Math.max(0, 2 * percurso - chegada);
  return {
    duracao,
    em(ms) {
      const u = ms / duracao,
        u2 = u * u,
        u3 = u2 * u;
      return {
        x: de.x + percurso * (3 * u2 - 2 * u3) + saida * (u3 - 2 * u2 + u) + chegada * (u3 - u2),
        y: de.y + (g.origem.y - de.y) * suave(u),
      };
    },
  };
}

// O focinho acompanha a subida e a descida da ida (em radianos; o dragão olha para a esquerda).
function giroEm(trajeto, p) {
  const antes = trajeto(Math.max(0, p - 0.01)),
    depois = trajeto(Math.min(1, p + 0.01));
  const subida = Math.atan2(antes.y - depois.y, Math.abs(depois.x - antes.x) || 1e-6);
  return limitar(subida * 0.6, -0.245, 0.245);
}

// ---------- Peças da cena ----------
function elemento(classe, tag = 'div') {
  const el = document.createElement(tag);
  el.className = classe;
  return el;
}

// Brasas soltas a partir de um ponto, na frente de tudo.
function sopro(camada, x, y, quantas, alcance) {
  for (let i = 0; i < quantas; i++) {
    const b = elemento(Math.random() < 0.4 ? 'fagulha fagulha--clara' : 'fagulha');
    const tamanho = sorteio(3, 9),
      angulo = sorteio(0, 6.2832),
      longe = sorteio(0.25, 1) * alcance;
    b.style.width = b.style.height = `${tamanho.toFixed(1)}px`;
    camada.append(b);
    const de = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    const ate = `translate(${(x + Math.cos(angulo) * longe).toFixed(1)}px, ${(y + Math.sin(angulo) * longe * 0.8 - alcance * 0.35).toFixed(1)}px)`;
    animar(
      b,
      [
        { transform: `${de} scale(1)`, opacity: 1 },
        { transform: `${ate} scale(.3)`, opacity: 0 },
      ],
      { duration: sorteio(480, 1050), easing: 'cubic-bezier(.15, .7, .3, 1)', fill: 'forwards' },
    ).finished.then(
      () => b.remove(),
      () => b.remove(),
    );
  }
}

function clarao(camada, x, y, diametro, duracao) {
  const c = elemento('clarao');
  c.style.width = c.style.height = `${diametro}px`;
  camada.append(c);
  const onde = `translate(${(x - diametro / 2).toFixed(1)}px, ${(y - diametro / 2).toFixed(1)}px)`;
  animar(
    c,
    [
      { transform: `${onde} scale(.2)`, opacity: 0 },
      { transform: `${onde} scale(1)`, opacity: 1, offset: 0.3 },
      { transform: `${onde} scale(1.35)`, opacity: 0 },
    ],
    { duration: duracao, easing: 'ease-out', fill: 'forwards' },
  ).finished.then(
    () => c.remove(),
    () => c.remove(),
  );
}

// A casca em pedaços: cada pedaço é o próprio desenho do ovo, recortado, que salta, cai e some.
function quebrarCasca(ninho) {
  const cascas = elemento('cascas');
  const arte = ninho.querySelector('.ovo__arte');
  const fins = PEDACOS.map((pontos) => {
    const casca = elemento('casca');
    casca.append(...[...arte.children].map((img) => img.cloneNode()));
    const cx = pontos.reduce((s, p) => s + p[0], 0) / pontos.length,
      cy = pontos.reduce((s, p) => s + p[1], 0) / pontos.length;
    casca.style.clipPath = `polygon(${pontos.map(([x, y]) => `${(x / 2.4).toFixed(2)}% ${(y / 3.2).toFixed(2)}%`).join(', ')})`;
    casca.style.transformOrigin = `${(cx / 2.4).toFixed(1)}% ${(cy / 3.2).toFixed(1)}%`;
    cascas.append(casca);
    const paraFora = (cx - 120) / 120,
      deCima = cy < 170;
    const dx = paraFora * sorteio(22, 38),
      giro = paraFora * sorteio(40, 110) + sorteio(-25, 25),
      queda = sorteio(70, 115);
    return animar(
      casca,
      [
        {
          transform: 'translate(0, 0) rotate(0deg)',
          opacity: 1,
          easing: 'cubic-bezier(.2, .8, .4, 1)',
        },
        {
          transform: `translate(${(dx * 0.45).toFixed(1)}%, ${deCima ? -9 : 3}%) rotate(${(giro * 0.25).toFixed(1)}deg)`,
          opacity: 1,
          offset: 0.28,
          easing: 'cubic-bezier(.5, 0, .9, .6)',
        },
        {
          transform: `translate(${dx.toFixed(1)}%, ${queda.toFixed(1)}%) rotate(${giro.toFixed(1)}deg)`,
          opacity: 0,
        },
      ],
      { duration: sorteio(600, 760), fill: 'forwards' },
    ).finished;
  });
  ninho.append(cascas);
  return Promise.allSettled(fins).then(() => {
    cascas.remove();
    ninho.querySelector('.ovo').hidden = true;
  });
}

// Separa o título em letras só durante o voo, sem mudar o que o leitor de tela lê nem o tamanho do título.
function separarLetras(h1) {
  const original = [...h1.childNodes];
  const falado = elemento('so-leitor', 'span');
  falado.textContent = h1.textContent;
  const visto = document.createElement('span');
  visto.setAttribute('aria-hidden', 'true');
  const letras = [];
  for (const caractere of h1.textContent) {
    if (/\s/.test(caractere)) {
      visto.append(caractere);
      continue;
    }
    const letra = elemento('letra', 'span');
    letra.textContent = caractere;
    letras.push(letra);
    visto.append(letra);
  }
  h1.replaceChildren(falado, visto);
  return { letras, desfazer: () => h1.replaceChildren(...original) };
}

// ---------- A cena ----------
export function prepararOvo(ovo, aviso, fagulhas) {
  const ninho = ovo.parentElement;
  const abertura = ovo.closest('.abertura');
  const h1 = abertura.querySelector('h1');
  let estado = 'ovo'; // ovo -> chocando -> deitado

  // As imagens pesam: carregam depois que a página terminou, e nem isso se a pessoa pediu economia de dados.
  const aquecer = () => {
    dragaoDaCena().catch(() => {});
  };
  if (!navigator.connection?.saveData) {
    if (document.readyState === 'complete') setTimeout(aquecer, 200);
    else addEventListener('load', () => setTimeout(aquecer, 200), { once: true });
  }

  function medir() {
    const base = abertura.getBoundingClientRect();
    const caixa = (el) => {
      const r = el.getBoundingClientRect();
      return {
        left: r.left - base.left,
        top: r.top - base.top,
        right: r.right - base.left,
        bottom: r.bottom - base.top,
        width: r.width,
        height: r.height,
      };
    };
    // O tamanho na ida acompanha a janela; na volta e no pouso vale a escala do dragão deitado.
    const vooW = limitar(innerWidth * 0.34, 180, 560);
    const g = {
      largura: base.width,
      altura: base.height,
      ninho: caixa(ninho),
      titulo: caixa(h1),
      vooW,
      vooH: vooW * 0.486,
    };
    g.ovo = { x: g.ninho.left + g.ninho.width / 2, y: g.ninho.top + g.ninho.height * 0.55 };
    return { g, caixa };
  }

  function deitar(parado) {
    ovo.disabled = true;
    ovo.classList.remove('ovo--tremendo');
    ovo.classList.add('ovo--aberto');
    estado = 'deitado';
    aviso.textContent = parado
      ? 'O ovo chocou. O dragão está deitado no lugar do ovo.'
      : 'O dragão voltou e deitou no lugar do ovo.';
  }

  // O dragão deitado fica num canvas pequeno dentro do ninho: o CSS dá o lugar e o tamanho, e ele
  // acompanha a janela sozinho. Entra invisível antes da volta, para medir onde o pouso termina.
  function criarDeitado(dragao) {
    const q = dragao.m.sequencias.deitado;
    const tela = elemento('dragao-deitado dragao-deitado--quadros', 'canvas');
    tela.width = q.largura;
    tela.height = q.altura;
    tela.setAttribute('role', 'img');
    tela.setAttribute('aria-label', 'Dragão vermelho deitado');
    tela.style.opacity = '0';
    ninho.append(tela);
    const ctx = tela.getContext('2d');
    const desenhar = (i) => {
      ctx.clearRect(0, 0, q.largura, q.altura);
      // Espelhado, porque ele chega voando da esquerda.
      dragao.desenhar(ctx, 'deitado', i, q.largura + q.ox, -q.oy, { espelhar: true });
    };
    // Respira para sempre, redesenhando só quando o quadro muda.
    const respirar = () => {
      const inicio = performance.now();
      let atual = 0;
      const passo = (agora) => {
        const i = dragao.indice('deitado', Math.max(0, agora - inicio));
        if (i !== atual) desenhar((atual = i));
        requestAnimationFrame(passo);
      };
      requestAnimationFrame(passo);
    };
    return { tela, q, desenhar, respirar };
  }

  async function chocar() {
    if (estado !== 'ovo') return;
    estado = 'chocando';
    ovo.setAttribute('aria-disabled', 'true');
    const semVoo = calmo();
    if (!semVoo) ovo.classList.add('ovo--tremendo');

    let dragao;
    try {
      [dragao] = await Promise.all([dragaoDaCena(), semVoo ? null : espera(450)]);
    } catch {
      // Sem as imagens não há cena: o ovo volta a ficar inteiro e a pessoa pode tentar de novo.
      ovo.classList.remove('ovo--tremendo');
      ovo.removeAttribute('aria-disabled');
      aviso.textContent = 'O dragão não carregou. Tente de novo em instantes.';
      estado = 'ovo';
      return;
    }

    if (semVoo) {
      // Menos movimento: o ovo some devagar e o dragão já aparece deitado, parado.
      const parado = dragao;
      await el(ovo, [{ opacity: 1 }, { opacity: 0 }], 600);
      ovo.hidden = true;
      parado.className = 'dragao-deitado';
      parado.alt = 'Dragão vermelho deitado';
      parado.width = 700;
      parado.height = 536;
      ninho.append(parado);
      deitar(true);
      await el(parado, [{ opacity: 0 }, { opacity: 1 }], 600);
      return;
    }

    const tras = elemento('cena cena--tras'),
      frente = elemento('cena cena--frente');
    abertura.append(tras, frente);

    const { g, caixa } = medir();
    const { voo } = dragao.m.sequencias;
    const nitidez = Math.min(devicePixelRatio || 1, 2);
    const tela = elemento('dragao-voo', 'canvas');
    tela.width = Math.round(g.largura * nitidez);
    tela.height = Math.round(g.altura * nitidez);
    frente.append(tela);
    const ctx = tela.getContext('2d');
    ctx.scale(nitidez, nitidez);
    ctx.imageSmoothingQuality = 'high';
    const limpar = () => ctx.clearRect(0, 0, g.largura, g.altura);
    // Desenha invisível: só para o player decodificar a próxima sequência antes de ela aparecer.
    const adiantar = (nome, i) => dragao.desenhar(ctx, nome, i, 0, 0, { alfa: 0 });
    const naJanela = abertura.getBoundingClientRect();
    addEventListener('resize', apressar, { once: true });
    aviso.textContent = 'O ovo chocou. Um dragão vermelho voa pelas letras do título e volta.';

    // 2. A casca se abre em pedaços, com clarão e brasas. O ovo some inteiro.
    ovo.classList.add('ovo--aberto');
    ovo.disabled = true;
    quebrarCasca(ninho);
    clarao(frente, g.ovo.x, g.ovo.y, g.ninho.width * 2.1, 700);
    sopro(frente, g.ovo.x, g.ovo.y, 46, g.ninho.width * 0.95);
    fagulhas.rajada(naJanela.left + g.ovo.x, naJanela.top + g.ovo.y, 70);
    await espera(140);

    // 3. Ida, na frente das letras, que acendem conforme ele passa.
    const titulo = separarLetras(h1);
    const centros = titulo.letras.map((letra) => {
      const c = caixa(letra);
      return { letra, x: c.left + c.width / 2, y: c.top + c.height / 2, meiaAltura: c.height / 2 };
    });
    const ida = trajetoDeIda(g);
    const meioX = voo.ox + voo.largura / 2,
      meioY = voo.oy + voo.altura / 2;
    await tocar(3000, (ms) => {
      const p = ms / 3000,
        aqui = ida(p),
        escala = (g.vooW / voo.largura) * aqui.escala;
      limpar();
      ctx.save();
      ctx.translate(aqui.x, aqui.y);
      ctx.rotate(giroEm(ida, p));
      dragao.desenhar(ctx, 'voo', dragao.indice('voo', ms), -meioX * escala, -meioY * escala, {
        escala,
        alfa: aqui.opacidade,
      });
      ctx.restore();
      if (ms > 2600) adiantar('planeio', 0);
      for (const c of centros) {
        const perto =
          Math.abs(c.x - aqui.x) < g.vooW * aqui.escala * 0.36 &&
          Math.abs(c.y - aqui.y) < g.vooH * aqui.escala * 0.5 + c.meiaAltura;
        c.letra.classList.toggle('letra--acesa', perto);
      }
    });
    limpar();
    for (const c of centros) c.letra.classList.remove('letra--acesa');

    // 4. Volta, espelhado e atrás das letras: plana, bate as asas e chega onde o pouso começa.
    const deitado = criarDeitado(dragao);
    const lugar = caixa(deitado.tela);
    g.escala = lugar.width / deitado.q.largura;
    g.origem = {
      x: lugar.right + deitado.q.ox * g.escala,
      y: lugar.top - deitado.q.oy * g.escala,
    };
    tras.append(tela);
    const batida = dragao.duracao('voo');
    const volta = trajetoDeVolta(g, voo, batida);
    const fimDoPlaneio = volta.duracao - batida * Math.max(1, volta.duracao / batida - 1);
    const TROCA = 200; // ms em que o planeio some e o bater de asas aparece
    espera(700).then(titulo.desfazer); // as letras já voltaram ao normal; o título volta a ser texto corrido
    await tocar(volta.duracao, (ms) => {
      const aqui = volta.em(ms);
      const bater = limitar((ms - fimDoPlaneio + TROCA) / TROCA, 0, 1);
      const passo = (nome, i, alfa) =>
        dragao.desenhar(ctx, nome, i, aqui.x, aqui.y, { espelhar: true, escala: g.escala, alfa });
      limpar();
      if (fimDoPlaneio > 0 && bater < 1) passo('planeio', dragao.indice('planeio', ms), 1 - bater);
      const alfaDoVoo = fimDoPlaneio > 0 ? bater : 1;
      // Contado a partir do fim, para cair no quadro 0 na hora exata do pouso.
      if (alfaDoVoo > 0) passo('voo', dragao.indice('voo', ms - volta.duracao), alfaDoVoo);
      if (ms > volta.duracao - 400) adiantar('pouso', 0);
    });

    // 5. Pouso: freia, toca o chão (aí sobem as brasas) e deita. O deslocamento já vem nos quadros.
    let tocou = false;
    const pouso = dragao.duracao('pouso');
    await tocar(pouso, (ms) => {
      limpar();
      dragao.desenhar(ctx, 'pouso', dragao.indice('pouso', ms), g.origem.x, g.origem.y, {
        espelhar: true,
        escala: g.escala,
      });
      if (ms > pouso - 600) deitado.desenhar(0);
      if (ms >= TOQUE && !tocou) {
        tocou = true;
        sopro(frente, g.origem.x, g.origem.y - 20 * g.escala, 60, lugar.width * 0.55);
        fagulhas.rajada(naJanela.left + g.origem.x, naJanela.top + g.origem.y, 50);
      }
    });

    // 6. Fim: sobra só o dragão deitado, preso ao lugar do ovo pelo CSS (acompanha a janela).
    removeEventListener('resize', apressar);
    deitado.desenhar(0);
    deitado.tela.style.opacity = '';
    deitado.respirar();
    deitar(false);
    tras.remove();
    frente.remove();
    titulo.desfazer();
  }

  // Animação curta de um elemento só, que espera terminar.
  function el(alvo, quadros, duracao) {
    return animar(alvo, quadros, { duration: duracao, easing: 'ease', fill: 'forwards' }).finished;
  }

  ovo.addEventListener('click', chocar);
}
