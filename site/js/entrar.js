// Entrada da casa: o nome vinculado abre a senha; o nome novo pede acesso, jura e espera.
import { api, mensagemDeErro } from './api.js';
import { h, recado, sessaoAtual, montarLayout } from './comum.js';
import { acenderFagulhas } from './fagulhas.js';
import { config } from './config.js';
import { nomeDoExercito } from './conteudo.js';

montarLayout();
sessaoAtual().then((s) => {
  if (s) location.replace('/painel.html');
});

const cena = document.getElementById('cena');
const quadro = document.getElementById('quadro');
const titulo = document.getElementById('titulo');
const instrucao = document.getElementById('instrucao');
const form = document.getElementById('login');
const pedido = document.getElementById('pedido');
const retorno = document.getElementById('retorno');
const retornoPedido = document.getElementById('retorno-pedido');
const retornoVoto = document.getElementById('retorno-voto');
const etapaSenha = document.getElementById('etapa-senha');
const verSenha = document.getElementById('ver-senha');
const botao = document.getElementById('avancar');
const abaixo = document.getElementById('abaixo');
const resumo = document.getElementById('resumo');
const juramento = document.getElementById('juramento');
const espera = document.getElementById('espera');
const juro = document.getElementById('juro');
const selo = document.getElementById('selo');
const assinar = document.getElementById('assinar');
const fagulhas = acenderFagulhas(document.getElementById('fagulhas'));
const menosMovimento = matchMedia('(prefers-reduced-motion: reduce)').matches;

const rascunho = {
  nome_rp: '',
  discord: '',
  senha: '',
  exercito: '',
};

if (matchMedia('(hover: hover) and (pointer: fine)').matches) form.usuario.focus();

function avisar(alvo, texto, campo) {
  alvo.replaceChildren(recado(texto, 'erro'));
  campo?.setAttribute('aria-invalid', 'true');
  campo?.focus();
}

function limparAviso() {
  retorno.replaceChildren();
  form.usuario.removeAttribute('aria-invalid');
  form.senha.removeAttribute('aria-invalid');
}

function mostrarSenha(campo, botaoVer, mostrar) {
  campo.type = mostrar ? 'text' : 'password';
  botaoVer.textContent = mostrar ? 'Ocultar' : 'Mostrar';
  botaoVer.setAttribute('aria-pressed', String(mostrar));
}

verSenha.addEventListener('click', () =>
  mostrarSenha(form.senha, verSenha, form.senha.type === 'password'),
);
for (const b of document.querySelectorAll('.ver-segredo')) {
  b.addEventListener('click', () => {
    const campo = document.getElementById(b.dataset.alvo);
    mostrarSenha(campo, b, campo.type === 'password');
  });
}

function esconderTudo() {
  quadro.hidden = true;
  abaixo.hidden = true;
  resumo.hidden = true;
  juramento.hidden = true;
  espera.hidden = true;
  cena.classList.remove('login--pergaminho');
}

function mostrarQuadro() {
  esconderTudo();
  quadro.hidden = false;
}

function elo(texto, acao) {
  return h('button', { class: 'login__elo', type: 'button', onclick: acao }, texto);
}

function mostrarAbaixo(...filhos) {
  abaixo.replaceChildren(...filhos.filter(Boolean));
  abaixo.hidden = false;
}

function abrirSenha() {
  etapaSenha.hidden = false;
  form.senha.required = true;
  botao.textContent = 'Entrar';
  instrucao.textContent = 'Agora a sua senha.';
  abaixo.hidden = true;
  form.senha.focus({ preventScroll: true });
  const caixa = etapaSenha.getBoundingClientRect();
  for (const lado of [0, 1]) fagulhas.rajada(caixa.left + caixa.width * lado, caixa.top, 36);
}

function voltarEntrada() {
  mostrarQuadro();
  form.hidden = false;
  pedido.hidden = true;
  document.getElementById('voltar-pedido').hidden = true;
  titulo.textContent = 'Entrar';
  instrucao.textContent = 'Diga o nome pelo qual você é da casa.';
  etapaSenha.hidden = true;
  form.senha.required = false;
  form.senha.value = '';
  botao.textContent = 'Continuar';
  botao.disabled = false;
  limparAviso();
  abaixo.hidden = true;
  form.usuario.focus();
}

function abrirPedido() {
  mostrarQuadro();
  form.hidden = true;
  pedido.hidden = false;
  document.getElementById('voltar-pedido').hidden = false;
  titulo.textContent = 'Pedir acesso';
  instrucao.textContent = 'Preencha seus dados para se apresentar à casa.';
  if (!pedido.nome_rp.value) pedido.nome_rp.value = form.usuario.value.trim();
  pedido.nome_rp.focus();
}

function textoDoJuramento(nome, exercito) {
  if (exercito === 'mantos_dourados') {
    return [
      `Eu, ${nome}, apresento-me diante da Casa Targaryen.`,
      'Juro lealdade à casa e à ordem dos Mantos Dourados.',
      'Guardarei o que me for confiado, cumprirei a vigília e obedecerei ao comando.',
      'Não usarei o manto para proveito próprio, nem deixarei a guarda cair por descuido.',
      'Enquanto o manto dourado estiver sobre mim, a casa terá em mim um escudo.',
      'Assino este juramento por vontade própria.',
    ];
  }
  if (exercito === 'mantos_brancos') {
    return [
      `Eu, ${nome}, apresento-me diante da Casa Targaryen.`,
      'Juro lealdade à casa e à irmandade dos Mantos Brancos.',
      'Meu lugar é entre o perigo e quem carrega o sangue do dragão.',
      'Guardarei os segredos que ouvir e não abandonarei o posto que me for dado.',
      'Enquanto o manto branco estiver sobre mim, minha espada vem antes da minha vida.',
      'Assino este juramento por vontade própria.',
    ];
  }
  if (exercito === 'nobres') {
    return [
      `Eu, ${nome}, apresento-me diante da Casa Targaryen.`,
      'Juro lealdade à casa, ao seu sangue e a quem a governa.',
      'Darei bom conselho quando me pedirem e guardarei silêncio quando for preciso.',
      'Não usarei meu título contra os meus, nem farei acordo pelas costas da casa.',
      'Enquanto eu me sentar a esta mesa, a honra dela será a minha.',
      'Assino este juramento por vontade própria.',
    ];
  }
  return [
    `Eu, ${nome}, apresento-me diante da Casa Targaryen.`,
    'Juro, por Fogo e Sangue, lealdade à casa, ao seu sangue e ao seu comando.',
    'Servirei no Exército Targaryen com disciplina, honra e silêncio quando a casa pedir.',
    'Não levantarei aço contra os meus, nem entregarei o nome da casa à vergonha.',
    'Enquanto eu vestir estas cores, o dragão fala por mim e eu respondo por ele.',
    'Assino este juramento por vontade própria.',
  ];
}

function preencherJuramento() {
  const pergaminho = document.getElementById('pergaminho-voto');
  pergaminho.dataset.exercito = rascunho.exercito;
  document.getElementById('voto-casa').textContent =
    rascunho.exercito === 'targaryen' ? 'Casa Targaryen' : nomeDoExercito(rascunho.exercito);
  document
    .getElementById('voto-texto')
    .replaceChildren(
      ...textoDoJuramento(rascunho.nome_rp, rascunho.exercito).map((p) => h('p', {}, p)),
    );
}

function abrirResumo() {
  esconderTudo();
  document
    .getElementById('resumo-lista')
    .replaceChildren(
      h('div', {}, h('dt', {}, 'Nome no RP'), h('dd', {}, rascunho.nome_rp)),
      h('div', {}, h('dt', {}, 'Nome do Discord'), h('dd', {}, rascunho.discord)),
      h('div', {}, h('dt', {}, 'Grupo'), h('dd', {}, nomeDoExercito(rascunho.exercito))),
    );
  resumo.hidden = false;
}

function esperarAnimacao(alvo, nome) {
  return new Promise((ok) => {
    let feito = false;
    const acabar = () => {
      if (feito) return;
      feito = true;
      alvo.removeEventListener('animationend', fim);
      ok();
    };
    const fim = (evento) => {
      if (evento.target !== alvo || (nome && evento.animationName !== nome)) return;
      acabar();
    };
    alvo.addEventListener('animationend', fim);
    setTimeout(acabar, 2600);
  });
}

function abrirPergaminho(pergaminho, cenaJuramento, aoFim) {
  pergaminho.classList.remove('pergaminho--abre', 'pergaminho--fecha', 'pergaminho--escrito');
  cenaJuramento.classList.remove('juramento--pronto');
  if (menosMovimento) {
    pergaminho.classList.add('pergaminho--escrito');
    cenaJuramento.classList.add('juramento--pronto');
    aoFim?.();
    return;
  }
  pergaminho.classList.add('pergaminho--abre');
  esperarAnimacao(pergaminho.querySelector('.pergaminho__aberto'), 'folha-abre').then(() => {
    pergaminho.classList.add('pergaminho--escrito');
    cenaJuramento.classList.add('juramento--pronto');
    aoFim?.();
  });
}

function fecharPergaminho(pergaminho) {
  if (menosMovimento) return Promise.resolve();
  pergaminho.classList.remove('pergaminho--abre');
  pergaminho.classList.add('pergaminho--fecha');
  return esperarAnimacao(pergaminho, 'pergaminho-recua');
}

function abrirJuramento() {
  esconderTudo();
  cena.classList.add('login--pergaminho');
  preencherJuramento();
  juramento.hidden = false;
  window.scrollTo({ top: 0, behavior: menosMovimento ? 'auto' : 'smooth' });
  abrirPergaminho(document.getElementById('pergaminho-voto'), juramento, () => juro.focus());
}

function mostrarEspera(dados) {
  esconderTudo();
  cena.classList.add('login--pergaminho');
  document.getElementById('espera-texto').textContent =
    `Seu juramento foi recebido. A casa vai analisar o pedido de ${dados.nome_rp} (${nomeDoExercito(dados.exercito)}). Quando o administrador liberar o acesso, volte a esta página, digite o seu nome e entre com a senha que você criou.`;
  document.getElementById('espera-discord').textContent = dados.discord
    ? `Discord informado: ${dados.discord}`
    : '';
  espera.hidden = false;
  window.scrollTo({ top: 0, behavior: menosMovimento ? 'auto' : 'smooth' });
  abrirPergaminho(document.getElementById('pergaminho-espera'), espera);
}

function marcarErro(id, texto) {
  const campo = document.getElementById(id);
  const erro = document.getElementById(`${id}-erro`);
  if (campo) campo.setAttribute('aria-invalid', 'true');
  if (erro) erro.textContent = texto;
  return campo;
}

function limparPedido() {
  retornoPedido.replaceChildren();
  for (const el of pedido.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
  for (const el of pedido.querySelectorAll('.erro')) el.replaceChildren();
}

function validarPedido() {
  limparPedido();
  const nome = pedido.nome_rp.value.trim();
  const discord = pedido.discord.value.trim();
  const senha = pedido.senha_nova.value;
  const confirma = pedido.senha_confirma.value;
  const exercito = pedido.exercito.value;
  let primeiro = null;
  const falhou = (id, texto) => {
    primeiro ||= marcarErro(id, texto);
  };
  if (!nome) falhou('nome-rp', 'Preencha este campo.');
  else if (nome.length < 2) falhou('nome-rp', 'O nome no RP precisa ter pelo menos 2 letras.');
  if (!discord) falhou('discord', 'Escreva o seu nome no Discord.');
  if (!senha) falhou('senha-nova', 'Preencha este campo.');
  else if (senha.length < 10) falhou('senha-nova', 'A senha precisa ter pelo menos 10 caracteres.');
  if (!confirma) falhou('senha-confirma', 'Preencha este campo.');
  else if (senha !== confirma) falhou('senha-confirma', 'As senhas não conferem.');
  if (!exercito) {
    document.getElementById('exercito-erro').textContent = 'Escolha o seu lugar na casa.';
    primeiro ||= pedido.querySelector('input[name="exercito"]');
  }
  if (primeiro) {
    primeiro.focus?.();
    return false;
  }
  rascunho.nome_rp = nome;
  rascunho.discord = discord;
  rascunho.senha = senha;
  rascunho.exercito = exercito;
  return true;
}

async function consultarNome(nome) {
  return api('/api/acesso/consultar', { metodo: 'POST', corpo: { nome } });
}

function tratarConsulta(consulta) {
  if (consulta.situacao === 'membro') return abrirSenha();
  if (consulta.situacao === 'desconhecido') {
    mostrarAbaixo(
      elo('Deseja obter acesso?', abrirPedido),
      h(
        'p',
        { class: 'secundario pequeno' },
        'Seu nome ainda não está na casa. Peça acesso para jurar lealdade e aguardar a liberação.',
      ),
    );
    return;
  }
  if (consulta.situacao === 'pendente') {
    mostrarAbaixo(
      h('p', {}, 'Seu pedido já foi enviado. Aguardando liberação..'),
      elo('Ver o estado do pedido', () =>
        mostrarEspera({
          nome_rp: consulta.nome_rp || form.usuario.value.trim(),
          exercito: consulta.exercito || 'targaryen',
          discord: '',
        }),
      ),
    );
    return;
  }
  mostrarAbaixo(
    h('p', {}, 'Este pedido não foi aceito pela casa.'),
    consulta.motivo ? h('p', { class: 'secundario' }, consulta.motivo) : null,
    consulta.pode_pedir ? elo('Deseja obter acesso?', abrirPedido) : null,
  );
}

form.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  if (botao.disabled) return;
  limparAviso();
  const usuario = form.usuario.value.trim(),
    senha = form.senha.value;
  if (!usuario) return avisar(retorno, 'Escreva o nome pelo qual você é da casa.', form.usuario);
  if (etapaSenha.hidden) {
    if (config.demonstracao) {
      try {
        tratarConsulta(await consultarNome(usuario));
      } catch (falha) {
        avisar(retorno, mensagemDeErro(falha));
      }
      return;
    }
    botao.disabled = true;
    botao.textContent = 'Consultando…';
    try {
      tratarConsulta(await consultarNome(usuario));
    } catch (falha) {
      avisar(retorno, mensagemDeErro(falha), form.usuario);
    } finally {
      botao.disabled = false;
      if (etapaSenha.hidden) botao.textContent = 'Continuar';
    }
    return;
  }
  if (!senha) return avisar(retorno, 'Escreva a sua senha.', form.senha);
  if (config.demonstracao) {
    avisar(retorno, 'O login ainda não foi ligado ao servidor. Use a demonstração logo abaixo.');
    document.querySelector('.demo-caixa')?.setAttribute('open', '');
    return;
  }
  mostrarSenha(form.senha, verSenha, false);
  botao.disabled = true;
  botao.textContent = 'Entrando…';
  try {
    await api('/api/sessao', { metodo: 'POST', corpo: { usuario, senha } });
    location.assign('/painel.html');
  } catch (falha) {
    botao.disabled = false;
    botao.textContent = 'Entrar';
    if (falha.status === 401) avisar(retorno, 'Usuário ou senha não conferem.', form.senha);
    else avisar(retorno, mensagemDeErro(falha));
  }
});

pedido.addEventListener('submit', (evento) => {
  evento.preventDefault();
  if (validarPedido()) abrirResumo();
});

document.getElementById('abrir-juramento').addEventListener('click', abrirJuramento);
document.getElementById('corrigir').addEventListener('click', abrirPedido);
document.getElementById('voltar-espera').addEventListener('click', voltarEntrada);
document.getElementById('voltar-entrada').addEventListener('click', voltarEntrada);

juro.addEventListener('change', () => {
  assinar.disabled = !juro.checked;
  selo.hidden = !juro.checked;
  selo.classList.toggle('pergaminho__selo--bate', juro.checked && !menosMovimento);
});

assinar.addEventListener('click', async () => {
  if (!juro.checked || assinar.disabled) return;
  retornoVoto.replaceChildren();
  assinar.disabled = true;
  assinar.textContent = 'Selando o juramento…';
  const voto = document.getElementById('pergaminho-voto');
  try {
    const [criado] = await Promise.all([
      api('/api/acesso/pedidos', {
        metodo: 'POST',
        corpo: {
          nome_rp: rascunho.nome_rp,
          discord: rascunho.discord,
          senha: rascunho.senha,
          exercito: rascunho.exercito,
          juramento: true,
        },
      }),
      fecharPergaminho(voto),
    ]);
    rascunho.senha = '';
    mostrarEspera({ ...criado, discord: rascunho.discord });
  } catch (falha) {
    voto.classList.remove('pergaminho--fecha');
    voto.classList.add('pergaminho--escrito');
    juramento.hidden = false;
    juramento.classList.add('juramento--pronto');
    cena.classList.add('login--pergaminho');
    assinar.disabled = !juro.checked;
    assinar.textContent = 'Assinar o juramento';
    const campos = falha.campos || {};
    const texto =
      campos.nome_rp || campos.discord || campos.senha || campos.exercito || mensagemDeErro(falha);
    avisar(retornoVoto, texto);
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
