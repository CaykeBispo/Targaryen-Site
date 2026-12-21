// Gráficos do painel, em SVG e HTML, sem biblioteca.
// Regras: uma cor só para o dado (--dado), marcas finas, grade discreta,
// valor ao passar o mouse ou com o teclado, e sempre uma tabela com os mesmos números.
import { h } from './comum.js';

const SVG = 'http://www.w3.org/2000/svg';

function s(tag, atributos, ...filhos) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(atributos || {})) if (v != null) el.setAttribute(k, v);
  el.append(...filhos.flat().filter((f) => f != null));
  return el;
}

// Menor topo "redondo" que cabe o maior valor, com duas divisões.
function escala(maior) {
  const passos = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
  const passo = passos.find((p) => p * 2 >= maior) || Math.ceil(maior / 2);
  return { topo: passo * 2, marcas: [0, passo, passo * 2] };
}

function criarDica(caixa) {
  const el = h('div', { class: 'grafico__dica', hidden: true, role: 'presentation' });
  caixa.append(el);
  return {
    mostrar(x, y, valor, rotulo) {
      el.replaceChildren(h('strong', {}, valor), h('span', {}, rotulo));
      el.hidden = false;
      const metade = el.offsetWidth / 2;
      el.style.left = `${Math.min(caixa.clientWidth - metade, Math.max(metade, x))}px`;
      el.style.top = `${Math.max(el.offsetHeight + 10, y)}px`;
    },
    esconder() {
      el.hidden = true;
    },
  };
}

// Redesenha quando a largura da caixa muda, para o texto nunca encolher.
function aoMedir(caixa, desenhar) {
  let ultima = 0;
  const medir = () => {
    const largura = Math.round(caixa.clientWidth);
    if (!largura || largura === ultima) return;
    ultima = largura;
    caixa.replaceChildren();
    desenhar(largura);
  };
  new ResizeObserver(medir).observe(caixa);
  medir();
}

// Colunas. itens: [{ rotulo, valor, texto, detalhe }]. sufixo: unidade no eixo (ex.: " h").
export function colunas(caixa, { itens, sufixo = '', descricao }) {
  caixa.classList.add('grafico');
  aoMedir(caixa, (largura) => {
    const alto = 220,
      m = { esq: 44, dir: 8, topo: 24, base: 28 };
    const areaL = largura - m.esq - m.dir,
      areaA = alto - m.topo - m.base;
    const { topo, marcas } = escala(Math.max(1, ...itens.map((i) => i.valor)));
    const y = (v) => m.topo + areaA - (v / topo) * areaA;
    const faixa = areaL / itens.length;
    const grossura = Math.min(24, faixa * 0.6);
    const maior = Math.max(...itens.map((i) => i.valor));
    const dica = criarDica(caixa);

    const svg = s('svg', {
      viewBox: `0 0 ${largura} ${alto}`,
      height: alto,
      role: 'group',
      'aria-label': descricao,
    });
    for (const marca of marcas) {
      svg.append(
        s('line', { class: 'grade', x1: m.esq, x2: largura - m.dir, y1: y(marca), y2: y(marca) }),
        s('text', { x: m.esq - 8, y: y(marca) + 4, 'text-anchor': 'end' }, `${marca}${sufixo}`),
      );
    }
    itens.forEach((item, i) => {
      const cx = m.esq + faixa * i + faixa / 2;
      const x0 = cx - grossura / 2,
        yv = y(item.valor),
        base = y(0);
      const r = Math.min(4, Math.max(0, base - yv));
      const g = s('g', {
        tabindex: '0',
        role: 'img',
        'aria-label': `${item.detalhe}: ${item.texto}`,
      });
      if (item.valor > 0) {
        g.append(
          s('path', {
            class: 'marca-dado',
            d: `M${x0} ${base}V${yv + r}q0 ${-r} ${r} ${-r}h${grossura - 2 * r}q${r} 0 ${r} ${r}V${base}z`,
          }),
        );
      }
      g.append(
        s('rect', { class: 'alvo', x: cx - faixa / 2, y: m.topo, width: faixa, height: areaA }),
      );
      const mostrar = () => dica.mostrar(cx, yv, item.texto, item.detalhe);
      g.addEventListener('pointerenter', mostrar);
      g.addEventListener('pointerleave', dica.esconder);
      g.addEventListener('focus', mostrar);
      g.addEventListener('blur', dica.esconder);
      svg.append(g, s('text', { x: cx, y: alto - 8, 'text-anchor': 'middle' }, item.rotulo));
      if (item.valor === maior && maior > 0)
        svg.append(
          s(
            'text',
            { class: 'grafico__valor', x: cx, y: yv - 7, 'text-anchor': 'middle' },
            item.texto,
          ),
        );
    });
    caixa.prepend(svg);
  });
}

// Linha ao longo do tempo. itens: [{ rotulo, valor, detalhe }]
export function linha(caixa, { itens, descricao, unidade = '' }) {
  caixa.classList.add('grafico');
  aoMedir(caixa, (largura) => {
    const alto = 220,
      m = { esq: 36, dir: 36, topo: 20, base: 28 };
    const areaL = largura - m.esq - m.dir,
      areaA = alto - m.topo - m.base;
    const { topo, marcas } = escala(Math.max(1, ...itens.map((i) => i.valor)));
    const x = (i) => m.esq + (itens.length === 1 ? areaL / 2 : (areaL * i) / (itens.length - 1));
    const y = (v) => m.topo + areaA - (v / topo) * areaA;
    const dica = criarDica(caixa);
    const pontos = itens.map((item, i) => `${x(i)} ${y(item.valor)}`);
    const ultimo = itens.length - 1;

    const svg = s('svg', {
      viewBox: `0 0 ${largura} ${alto}`,
      height: alto,
      tabindex: '0',
      role: 'img',
      'aria-label': `${descricao} Use as setas para ler cada ponto.`,
    });
    for (const marca of marcas) {
      svg.append(
        s('line', { class: 'grade', x1: m.esq, x2: largura - m.dir, y1: y(marca), y2: y(marca) }),
        s('text', { x: m.esq - 8, y: y(marca) + 4, 'text-anchor': 'end' }, String(marca)),
      );
    }
    // Rótulos do eixo: primeiro, meio e último, para não se atropelarem.
    for (const i of new Set([0, Math.floor(ultimo / 2), ultimo])) {
      svg.append(
        s(
          'text',
          {
            x: x(i),
            y: alto - 8,
            'text-anchor': i === 0 ? 'start' : i === ultimo ? 'end' : 'middle',
          },
          itens[i].rotulo,
        ),
      );
    }
    const mira = s('line', { class: 'mira', y1: m.topo, y2: y(0), visibility: 'hidden' });
    const foco = s('circle', { class: 'ponto-dado', r: 4, visibility: 'hidden' });
    svg.append(
      s('path', {
        class: 'area-dado',
        d: `M${x(0)} ${y(0)}L${pontos.join('L')}L${x(ultimo)} ${y(0)}z`,
      }),
      s('path', { class: 'linha-dado', d: `M${pontos.join('L')}` }),
      mira,
      s('circle', { class: 'ponto-dado', cx: x(ultimo), cy: y(itens[ultimo].valor), r: 4 }),
      s(
        'text',
        { class: 'grafico__valor', x: x(ultimo) + 10, y: y(itens[ultimo].valor) + 5 },
        String(itens[ultimo].valor),
      ),
      foco,
    );

    let atual = -1;
    const apontar = (i) => {
      atual = Math.min(ultimo, Math.max(0, i));
      const item = itens[atual];
      mira.setAttribute('x1', x(atual));
      mira.setAttribute('x2', x(atual));
      mira.setAttribute('visibility', 'visible');
      foco.setAttribute('cx', x(atual));
      foco.setAttribute('cy', y(item.valor));
      foco.setAttribute('visibility', 'visible');
      dica.mostrar(x(atual), y(item.valor), `${item.valor}${unidade}`, item.detalhe);
    };
    const soltar = () => {
      atual = -1;
      mira.setAttribute('visibility', 'hidden');
      foco.setAttribute('visibility', 'hidden');
      dica.esconder();
    };
    svg.addEventListener('pointermove', (e) => {
      const px = e.clientX - svg.getBoundingClientRect().left;
      apontar(Math.round(((px - m.esq) / areaL) * ultimo));
    });
    svg.addEventListener('pointerleave', soltar);
    svg.addEventListener('blur', soltar);
    svg.addEventListener('focus', () => {
      if (svg.matches(':focus-visible')) apontar(ultimo);
    });
    svg.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        apontar((atual < 0 ? ultimo : atual) - 1);
        e.preventDefault();
      }
      if (e.key === 'ArrowRight') {
        apontar((atual < 0 ? ultimo : atual) + 1);
        e.preventDefault();
      }
    });
    caixa.prepend(svg);
  });
}

// Barras deitadas, uma por categoria, com o valor na ponta. itens: [{ rotulo, valor }]
export function barras(itens) {
  const maior = Math.max(1, ...itens.map((i) => i.valor));
  return h(
    'ul',
    { class: 'barras' },
    itens.map((item) =>
      h(
        'li',
        {},
        h('span', { class: 'barras__nome' }, item.rotulo),
        h(
          'span',
          { class: 'barras__trilho' },
          h('span', {
            class: 'barras__fio',
            style: `width:${(item.valor / maior) * 82}%`,
            'aria-hidden': 'true',
          }),
          h('span', { class: 'barras__valor' }, String(item.valor)),
        ),
      ),
    ),
  );
}

// A mesma informação do gráfico, em tabela.
export function verEmTabela(colunasDaTabela, linhas) {
  return h(
    'details',
    { class: 'ver-tabela' },
    h('summary', {}, 'Ver em tabela'),
    h(
      'table',
      { class: 'tabela' },
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          colunasDaTabela.map((c, i) => h('th', { scope: 'col', class: i ? 'direita' : null }, c)),
        ),
      ),
      h(
        'tbody',
        {},
        linhas.map((l) =>
          h(
            'tr',
            {},
            l.map((v, i) => h('td', { class: i ? 'direita' : null }, String(v))),
          ),
        ),
      ),
    ),
  );
}
