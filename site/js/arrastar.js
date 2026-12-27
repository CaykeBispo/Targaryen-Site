// Listas que se arrumam arrastando pelo quadradinho, com o mouse, o dedo ou as setas do teclado.
// Cada item é filho direto da lista, com `data-id`. Item sem quadradinho não sai do lugar:
// fica sempre no começo, e ninguém passa à frente dele.
import { h, icone } from './comum.js';

const FOLGA = 4; // px até um clique virar arrasto
const BORDA = 90; // px do alto e do pé da tela em que a página rola sozinha

let voz; // conta a posição nova para quem usa leitor de tela

export function pegador(nome) {
  return h(
    'button',
    {
      class: 'pegador',
      type: 'button',
      title: 'Arraste para mudar de lugar',
      'aria-label': `Mudar ${nome} de lugar. Arraste ou use as setas para cima e para baixo`,
    },
    icone('mover'),
  );
}

// gravar(ids) recebe a ordem nova. Se devolver false, o que estava na fila é abandonado.
export function arrastavel(lista, gravar) {
  if (!voz) {
    voz = h('p', { class: 'so-leitor', 'aria-live': 'polite' });
    document.body.append(voz);
  }
  let gesto = null;

  const alcaDe = (item) => item.querySelector(':scope > .pegador');
  function focarNaMao(alca) {
    alca.classList.add('pegador--na-mao');
    alca.focus({ preventScroll: true });
  }
  // Uma lista pode estar dentro de outra: cada uma só responde pelos próprios itens.
  function itemTocado(evento) {
    const item = evento.target.closest('.pegador')?.parentElement;
    return item?.parentElement === lista ? item : null;
  }

  // Uma gravação por vez. Se a ordem mudar no meio do caminho, só a última segue.
  let fila = null;
  let gravando = false;
  async function mudou(item) {
    const itens = [...lista.children];
    voz.textContent = `Posição ${itens.indexOf(item) + 1} de ${itens.length}`;
    fila = itens.map((x) => Number(x.dataset.id));
    if (gravando) return;
    gravando = true;
    while (fila) {
      const ids = fila;
      fila = null;
      if ((await gravar(ids)) === false) fila = null;
    }
    gravando = false;
  }

  function comecar() {
    const { item } = gesto;
    // Aberto, o item seria alto demais para arrastar. Fechar só ele e os de baixo não
    // tira o quadradinho de debaixo do dedo.
    for (let x = item; x; x = x.nextElementSibling)
      x.querySelector(':scope > details')?.removeAttribute('open');
    gesto.itens = [...lista.children].map((el) => {
      const { top, height } = el.getBoundingClientRect();
      return { el, topo: top + scrollY, altura: height };
    });
    gesto.primeiro = gesto.itens.findIndex((x) => alcaDe(x.el));
    gesto.de = gesto.para = gesto.itens.findIndex((x) => x.el === item);
    lista.classList.add('arrastando');
    item.classList.add('pego');
    rolar();
  }

  function acompanhar() {
    const { item, itens, primeiro, de } = gesto;
    const { topo: origem, altura } = itens[de];
    const fim = itens.at(-1).topo + itens.at(-1).altura - altura;
    const topo = Math.min(fim, Math.max(itens[primeiro].topo, gesto.y + scrollY - gesto.dentro));
    item.style.transform = `translateY(${topo - origem}px)`;

    const passou = (x, i) => {
      const meio = x.topo + x.altura / 2;
      return i < de ? topo < meio : topo + altura > meio;
    };
    let para = de;
    while (para > primeiro && passou(itens[para - 1], para - 1)) para--;
    if (para === de) while (para < itens.length - 1 && passou(itens[para + 1], para + 1)) para++;
    if (para === gesto.para) return;
    gesto.para = para;
    itens.forEach((x, i) => {
      if (i === de) return;
      const abre = i < de && i >= para ? altura : i > de && i <= para ? -altura : 0;
      x.el.style.transform = abre ? `translateY(${abre}px)` : '';
    });
  }

  function rolar() {
    if (!gesto?.itens) return;
    if (!gesto.item.isConnected) return void (gesto = null);
    const falta = gesto.y < BORDA ? gesto.y - BORDA : Math.max(0, gesto.y - innerHeight + BORDA);
    if (falta) scrollBy({ top: falta / 6, behavior: 'instant' });
    acompanhar();
    requestAnimationFrame(rolar);
  }

  function soltar(vale) {
    const { item, itens, de, para } = gesto;
    gesto = null;
    if (!itens) return;
    const antes = item.getBoundingClientRect().top;
    lista.classList.remove('arrastando');
    for (const x of itens) x.el.style.transform = '';
    const andou = vale && para !== de;
    if (andou) itens[para].el[para > de ? 'after' : 'before'](item);
    // Pousa no lugar novo a partir de onde foi solto, em vez de aparecer lá de repente.
    item.style.transform = `translateY(${antes - item.getBoundingClientRect().top}px)`;
    void item.offsetWidth;
    item.classList.replace('pego', 'pousando');
    item.style.transform = '';
    setTimeout(() => item.classList.remove('pousando'), 200);
    focarNaMao(alcaDe(item));
    if (andou) mudou(item);
  }

  lista.addEventListener('pointerdown', (evento) => {
    const item = itemTocado(evento);
    if (!item || gesto || evento.button !== 0 || !evento.isPrimary) return;
    evento.preventDefault();
    const alca = alcaDe(item);
    focarNaMao(alca);
    alca.setPointerCapture(evento.pointerId);
    gesto = {
      item,
      inicio: evento.clientY,
      y: evento.clientY,
      dentro: evento.clientY - item.getBoundingClientRect().top,
    };
  });
  lista.addEventListener('pointermove', (evento) => {
    if (!gesto || itemTocado(evento) !== gesto.item) return;
    gesto.y = evento.clientY;
    if (!gesto.itens && Math.abs(gesto.y - gesto.inicio) > FOLGA) comecar();
  });
  lista.addEventListener('pointerup', (evento) => {
    if (!gesto || itemTocado(evento) !== gesto.item) return;
    gesto.y = evento.clientY;
    if (gesto.itens) acompanhar();
    soltar(true);
  });
  for (const fim of ['pointercancel', 'lostpointercapture'])
    lista.addEventListener(fim, () => gesto && soltar(false));

  const largarFoco = (evento) => evento.target.classList.remove('pegador--na-mao');
  lista.addEventListener('focusout', largarFoco);

  lista.addEventListener('keydown', (evento) => {
    const item = itemTocado(evento);
    if (!item) return;
    largarFoco(evento);
    if (gesto) {
      if (evento.key === 'Escape') soltar(false);
      return;
    }
    if (evento.key !== 'ArrowUp' && evento.key !== 'ArrowDown') return;
    evento.preventDefault();
    const sobe = evento.key === 'ArrowUp';
    const vizinho = sobe ? item.previousElementSibling : item.nextElementSibling;
    if (!vizinho || !alcaDe(vizinho)) return;
    // Quem troca de lugar na página é o vizinho: assim o foco não sai do quadradinho.
    if (sobe) item.after(vizinho);
    else item.before(vizinho);
    alcaDe(item).scrollIntoView({ block: 'nearest' });
    mudou(item);
  });
}
