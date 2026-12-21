// Formulários abertos: a lista vem da API (quem cria é o painel),
// e aqui ficam a escolha, a validação e o envio.
import { api, ErroApi, mensagemDeErro } from './api.js';
import { h, vazio, icone, recado, carregar, comMarcadores, montarLayout } from './comum.js';
import { config } from './config.js';
import { privacidade } from './conteudo.js';

montarLayout();

const lista = document.getElementById('lista');
const alvo = document.getElementById('formulario');
let formularios = [];

function escolhido() {
  return (
    formularios.find((f) => f.id === decodeURIComponent(location.hash.slice(1))) || formularios[0]
  );
}

function desenharLista() {
  const atual = escolhido();
  lista.replaceChildren(
    ...formularios.map((f) =>
      h(
        'li',
        {},
        h(
          'a',
          { href: `#${f.id}`, 'aria-current': f.id === atual.id ? 'true' : null },
          icone(f.icone),
          f.titulo,
        ),
      ),
    ),
  );
}

function campo(form, c) {
  const id = `${form.id}-${c.id}`;
  const comum = {
    id,
    name: c.id,
    required: c.obrigatorio,
    maxlength: c.max,
    'aria-describedby': `${id}-ajuda ${id}-erro`,
  };
  let entrada;
  if (c.tipo === 'texto-longo') entrada = h('textarea', { ...comum, rows: '5' });
  else if (c.tipo === 'escolha')
    entrada = h(
      'select',
      comum,
      h('option', { value: '' }, 'Escolha…'),
      c.opcoes.map((o) => h('option', { value: o }, o)),
    );
  else entrada = h('input', { ...comum, type: 'text', autocomplete: 'off' });
  return h(
    'div',
    { class: 'campo' },
    h(
      'label',
      { for: id },
      c.rotulo,
      c.obrigatorio ? null : h('span', { class: 'obrigatorio' }, ' (opcional)'),
    ),
    entrada,
    h('p', { class: 'ajuda', id: `${id}-ajuda` }, c.ajuda ? comMarcadores(c.ajuda) : null),
    h('p', { class: 'erro', id: `${id}-erro` }),
  );
}

function marcarErros(form, el, erros) {
  let primeiro = null;
  for (const c of form.campos) {
    const entrada = el.elements[c.id];
    const caixa = document.getElementById(`${form.id}-${c.id}-erro`);
    const msg = erros[c.id];
    entrada.setAttribute('aria-invalid', msg ? 'true' : 'false');
    caixa.replaceChildren(...(msg ? [icone('alerta'), h('span', {}, msg)] : []));
    if (msg && !primeiro) primeiro = entrada;
  }
  primeiro?.focus();
  return !primeiro;
}

function montarFormulario() {
  const form = escolhido();
  const retorno = h('div', { 'aria-live': 'polite' });
  const botao = h('button', { class: 'botao', type: 'submit' }, form.botao);
  const el = h(
    'form',
    { novalidate: true },
    form.campos.map((c) => campo(form, c)),
    h('p', { class: 'secundario pequeno' }, comMarcadores(privacidade)),
    retorno,
    h('div', {}, botao),
  );

  el.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    if (botao.disabled) return;
    const respostas = Object.fromEntries(
      form.campos.map((c) => [c.id, el.elements[c.id].value.trim()]),
    );
    const erros = {};
    for (const c of form.campos)
      if (c.obrigatorio && !respostas[c.id]) erros[c.id] = 'Preencha este campo.';
    retorno.replaceChildren();
    if (!marcarErros(form, el, erros)) return;

    botao.disabled = true;
    botao.textContent = 'Enviando…';
    try {
      await api(`/api/formularios/${form.id}/respostas`, { metodo: 'POST', corpo: { respostas } });
      alvo.replaceChildren(
        h('div', { class: 'formulario__topo' }, h('h2', { tabindex: '-1' }, form.titulo)),
        config.demonstracao
          ? recado(
              'Demonstração: o formulário foi conferido, mas não chegou à casa. O envio de verdade depende do servidor, que ainda não foi ligado.',
            )
          : recado('Formulário enviado. Agora a casa vai avaliar.', 'ok'),
        h(
          'div',
          {},
          h(
            'button',
            {
              class: 'botao botao--fio',
              type: 'button',
              onclick: () => alvo.replaceChildren(...montarFormulario()),
            },
            'Preencher de novo',
          ),
        ),
      );
      alvo.querySelector('h2').focus();
    } catch (falha) {
      if (falha instanceof ErroApi && falha.status === 422 && Object.keys(falha.campos).length)
        marcarErros(form, el, falha.campos);
      else retorno.replaceChildren(recado(mensagemDeErro(falha), 'erro'));
      botao.disabled = false;
      botao.textContent = form.botao;
    }
  });

  return [
    h(
      'div',
      { class: 'formulario__topo' },
      h('h2', {}, form.titulo),
      form.descricao ? h('p', {}, form.descricao) : null,
    ),
    el,
  ];
}

addEventListener('hashchange', () => {
  if (!formularios.length) return;
  desenharLista();
  alvo.replaceChildren(...montarFormulario());
  if (matchMedia('(max-width: 899px)').matches) alvo.scrollIntoView();
});

carregar(
  alvo,
  () => api('/api/formularios'),
  ({ itens }) => {
    formularios = itens;
    if (!itens.length) return vazio('Nenhum formulário aberto no momento. Volte em breve.');
    desenharLista();
    return montarFormulario();
  },
);
