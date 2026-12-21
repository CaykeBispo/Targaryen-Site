// Peças usadas por todas as páginas: montar elementos, ícones, datas, topo e rodapé.
import { api, mensagemDeErro } from './api.js';
import { config } from './config.js';
import { casa, casasDeWesteros, menu } from './conteudo.js';

const SVG = 'http://www.w3.org/2000/svg';

// Cria um elemento. Texto sempre entra como texto, nunca como HTML.
export function h(tag, atributos, ...filhos) {
  const el = document.createElement(tag);
  for (const [chave, valor] of Object.entries(atributos || {})) {
    if (valor == null || valor === false) continue;
    if (chave === 'class') el.className = valor;
    else if (chave.startsWith('on')) el.addEventListener(chave.slice(2), valor);
    else if (valor === true) el.setAttribute(chave, '');
    else el.setAttribute(chave, valor);
  }
  el.append(...filhos.flat(Infinity).filter((f) => f != null && f !== false));
  return el;
}

export function icone(nome) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'icone');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', '0 0 24 24');
  const uso = document.createElementNS(SVG, 'use');
  uso.setAttribute('href', `/img/icones.svg#i-${nome}`);
  svg.append(uso);
  return svg;
}

// Texto com marcadores: o que estiver entre colchetes ganha destaque de pendência.
export function comMarcadores(texto) {
  return String(texto)
    .split(/(\[[^\]]+\])/)
    .filter(Boolean)
    .map((parte) => (parte.startsWith('[') ? h('span', { class: 'marcador' }, parte) : parte));
}

const fData = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
const fDataCurta = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });
const fMesAno = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const fHora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const fSemana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' });
const fNumero = new Intl.NumberFormat('pt-BR');

export const data = (isoTexto) => fData.format(new Date(isoTexto));
export const dataCurta = (isoTexto) => fDataCurta.format(new Date(isoTexto));
export const mesAno = (isoTexto) => fMesAno.format(new Date(isoTexto));
export const hora = (isoTexto) => fHora.format(new Date(isoTexto));
export const diaDaSemana = (isoTexto) => fSemana.format(new Date(isoTexto)).replace('.', '');
export const numero = (n) => fNumero.format(n);

// 135 -> "2 h 15 min"
export function duracao(minutos) {
  const hrs = Math.floor(minutos / 60),
    min = Math.round(minutos % 60);
  if (!hrs) return `${min} min`;
  return min ? `${hrs} h ${min} min` : `${hrs} h`;
}

// Para totais grandes: a partir de 10 horas, os minutos deixam de importar.
export function duracaoCurta(minutos) {
  return minutos >= 600 ? `${numero(Math.round(minutos / 60))} h` : duracao(minutos);
}

export function elementoTempo(isoTexto, formato = data) {
  return h('time', { datetime: isoTexto }, formato(isoTexto));
}

// Carrega algo de fora e cuida de carregando, erro (com "Tentar de novo") e sucesso.
export async function carregar(alvo, buscar, desenhar) {
  alvo.setAttribute('aria-busy', 'true');
  if (!alvo.childElementCount) alvo.replaceChildren(h('p', { class: 'estado' }, 'Carregando…'));
  else alvo.style.opacity = '.5';
  try {
    const dados = await buscar();
    const saida = await desenhar(dados);
    alvo.replaceChildren(...[].concat(saida).filter(Boolean));
  } catch (falha) {
    if (!falha.status && falha.status !== 0) console.error(falha);
    alvo.replaceChildren(
      h(
        'div',
        { class: 'estado estado--erro', role: 'alert' },
        icone('alerta'),
        h('p', {}, mensagemDeErro(falha)),
        h(
          'button',
          {
            class: 'botao botao--fio botao--menor',
            type: 'button',
            onclick: () => {
              alvo.replaceChildren();
              carregar(alvo, buscar, desenhar);
            },
          },
          'Tentar de novo',
        ),
      ),
    );
  } finally {
    alvo.style.opacity = '';
    alvo.removeAttribute('aria-busy');
  }
}

// Nada para mostrar: o dragão dorme e a frase explica. Parado para quem pediu menos movimento.
export function vazio(frase, menor = false) {
  return h(
    'div',
    { class: menor ? 'vazio vazio--menor' : 'vazio' },
    h(
      'picture',
      {},
      h('source', {
        srcset: '/img/dragao-deitado-parado.webp',
        media: '(prefers-reduced-motion: reduce)',
      }),
      h('img', {
        src: '/img/dragao-deitado.webp',
        alt: '',
        width: '700',
        height: '536',
        loading: 'lazy',
      }),
    ),
    h('p', {}, frase),
  );
}

export function recado(texto, tipo = 'aviso') {
  return h(
    'div',
    {
      class: `recado${tipo === 'erro' ? ' recado--erro' : ''}`,
      role: tipo === 'erro' ? 'alert' : 'status',
    },
    icone(tipo === 'erro' ? 'alerta' : tipo === 'ok' ? 'check' : 'pergaminho'),
    h('p', {}, texto),
  );
}

export function avisoDemo(
  texto = 'Demonstração: os dados desta página são de exemplo. O servidor ainda não foi ligado.',
) {
  if (!config.demonstracao) return null;
  return h('p', { class: 'aviso-demo', role: 'note' }, icone('alerta'), h('span', {}, texto));
}

export async function sessaoAtual() {
  try {
    return await api('/api/sessao');
  } catch {
    return null;
  }
}

function marca() {
  return h(
    'a',
    { class: 'marca', href: '/', 'aria-label': `${casa.nome}, página inicial` },
    h('img', { src: '/img/logo-96.png', alt: '', width: '44', height: '44' }),
    h('span', {}, 'Targaryen'),
  );
}

// Topo e rodapé das páginas abertas, montados em um lugar só.
export async function montarLayout() {
  const topo = document.getElementById('topo');
  const rodape = document.getElementById('rodape');
  const aqui = location.pathname === '/' ? '/index.html' : location.pathname;

  if (topo) {
    const nav = h(
      'nav',
      { class: 'topo__nav', id: 'navegacao', 'aria-label': 'Principal' },
      menu.map((item) =>
        h(
          'a',
          { href: item.href, 'aria-current': item.href === aqui ? 'page' : null },
          item.rotulo,
        ),
      ),
      h(
        'a',
        { class: 'botao botao--fio botao--menor', href: '/entrar.html', id: 'acesso' },
        icone('entrar'),
        'Entrar',
      ),
    );
    const botao = h(
      'button',
      {
        class: 'botao botao--quieto topo__menu',
        type: 'button',
        'aria-expanded': 'false',
        'aria-controls': 'navegacao',
      },
      icone('menu'),
      'Menu',
    );
    const fechar = () => {
      nav.removeAttribute('data-aberto');
      botao.setAttribute('aria-expanded', 'false');
    };
    botao.addEventListener('click', () => {
      const abrir = !nav.hasAttribute('data-aberto');
      nav.toggleAttribute('data-aberto', abrir);
      botao.setAttribute('aria-expanded', String(abrir));
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && nav.hasAttribute('data-aberto')) {
        fechar();
        botao.focus();
      }
    });
    topo.replaceChildren(avisoDemo() || '', h('div', { class: 'miolo topo' }, marca(), botao, nav));

    sessaoAtual().then((sessao) => {
      if (!sessao) return;
      const acesso = document.getElementById('acesso');
      acesso.href = '/painel.html';
      acesso.replaceChildren(icone('grafico'), 'Painel');
    });
  }

  if (rodape) {
    rodape.className = 'rodape';
    rodape.replaceChildren(
      h(
        'div',
        { class: 'rodape__veu' },
        h(
          'section',
          { class: 'miolo casas', 'aria-labelledby': 't-casas' },
          h('h2', { id: 't-casas' }, 'Casas de Westeros'),
          h(
            'ul',
            {},
            casasDeWesteros.map(({ nome, imagem }) =>
              h(
                'li',
                {},
                h('img', { src: imagem, alt: '', width: '88', height: '100', loading: 'lazy' }),
                h('span', {}, nome),
              ),
            ),
          ),
        ),
        h(
          'div',
          { class: 'miolo rodape__fim' },
          h('img', {
            class: 'rodape__brasao',
            src: '/img/logo-192.png',
            alt: 'Brasão da Casa Targaryen',
            width: '96',
            height: '96',
            loading: 'lazy',
          }),
          h(
            'nav',
            { 'aria-label': 'Rodapé' },
            h('a', { href: '/' }, 'Início'),
            menu.map((item) => h('a', { href: item.href }, item.rotulo)),
            h('a', { href: '/entrar.html' }, 'Entrar'),
          ),
          h('p', {}, casa.avisoFas),
        ),
      ),
    );
  }
}
