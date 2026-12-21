// Entrada dos membros, em duas etapas: primeiro o usuário, depois a senha e o botão Entrar.
// A primeira etapa não consulta o servidor: dizer se um usuário existe ajudaria quem tenta invadir.
// O login de verdade depende do servidor;
// na demonstração, entra-se escolhendo um cargo para ver o painel dele.
import { api, mensagemDeErro } from './api.js';
import { h, recado, sessaoAtual, montarLayout } from './comum.js';
import { acenderFagulhas } from './fagulhas.js';
import { config } from './config.js';

montarLayout();
sessaoAtual().then((s) => {
  if (s) location.replace('/painel.html');
});

const form = document.getElementById('login');
const retorno = document.getElementById('retorno');
const instrucao = document.getElementById('instrucao');
const etapaSenha = document.getElementById('etapa-senha');
const verSenha = document.getElementById('ver-senha');
const botao = document.getElementById('avancar');
const fagulhas = acenderFagulhas(document.getElementById('fagulhas'));

// No celular, focar sozinho abriria o teclado por cima da página.
if (matchMedia('(hover: hover) and (pointer: fine)').matches) form.usuario.focus();

function avisar(texto, campo) {
  retorno.replaceChildren(recado(texto, 'erro'));
  campo?.setAttribute('aria-invalid', 'true');
  campo?.focus();
}

function limparAviso() {
  retorno.replaceChildren();
  form.usuario.removeAttribute('aria-invalid');
  form.senha.removeAttribute('aria-invalid');
}

function abrirSenha() {
  etapaSenha.hidden = false;
  botao.textContent = 'Entrar';
  instrucao.textContent = 'Agora a sua senha.';
  form.senha.focus({ preventScroll: true });
  const caixa = etapaSenha.getBoundingClientRect();
  for (const lado of [0, 1]) fagulhas.rajada(caixa.left + caixa.width * lado, caixa.top, 36);
}

function mostrarSenha(mostrar) {
  form.senha.type = mostrar ? 'text' : 'password';
  verSenha.textContent = mostrar ? 'Ocultar' : 'Mostrar';
  verSenha.setAttribute('aria-pressed', String(mostrar));
}
verSenha.addEventListener('click', () => mostrarSenha(form.senha.type === 'password'));

form.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  if (botao.disabled) return;
  limparAviso();
  const usuario = form.usuario.value.trim(),
    senha = form.senha.value;
  if (!usuario) return avisar('Escreva o seu usuário.', form.usuario);
  if (etapaSenha.hidden) return abrirSenha();
  if (!senha) return avisar('Escreva a sua senha.', form.senha);
  if (config.demonstracao) {
    avisar('O login ainda não foi ligado ao servidor. Use a demonstração logo abaixo.');
    document.querySelector('.demo-caixa')?.setAttribute('open', '');
    return;
  }
  mostrarSenha(false);
  botao.disabled = true;
  botao.textContent = 'Entrando…';
  try {
    await api('/api/sessao', { metodo: 'POST', corpo: { usuario, senha } });
    location.assign('/painel.html');
  } catch (falha) {
    botao.disabled = false;
    botao.textContent = 'Entrar';
    if (falha.status === 401) avisar('Usuário ou senha não conferem.', form.senha);
    else avisar(mensagemDeErro(falha));
  }
});

if (config.demonstracao) montarDemo();

async function montarDemo() {
  const caixa = document.getElementById('demo');
  let cargos;
  try {
    const { itens } = await api('/api/membros');
    cargos = [...new Map(itens.map((m) => [m.cargo.id, m.cargo])).values()];
  } catch {
    return;
  }
  const escolha = h(
    'select',
    { id: 'cargo-demo' },
    cargos.map((c) => h('option', { value: c.id }, c.nome)),
  );
  const entrar = h(
    'button',
    { class: 'botao botao--fio', type: 'submit' },
    'Entrar na demonstração',
  );
  const formDemo = h(
    'form',
    {},
    h(
      'p',
      { class: 'secundario pequeno' },
      'Sem senha. Escolha um cargo e veja o painel com as permissões dele.',
    ),
    h('div', { class: 'campo' }, h('label', { for: 'cargo-demo' }, 'Cargo'), escolha),
    entrar,
  );
  formDemo.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    entrar.disabled = true;
    try {
      await api('/api/sessao', { metodo: 'POST', corpo: { cargo_id: Number(escolha.value) } });
      location.assign('/painel.html');
    } catch (falha) {
      entrar.disabled = false;
      retorno.replaceChildren(recado(mensagemDeErro(falha), 'erro'));
    }
  });
  caixa.replaceChildren(
    h(
      'details',
      { class: 'demo-caixa' },
      h('summary', {}, 'Ver o painel em demonstração'),
      formDemo,
    ),
  );
}
