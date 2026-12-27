// Textos e dados da casa, separados do layout. Troque aqui sem mexer nas páginas.
// O que está entre colchetes é marcador: falta o dono informar.

export const casa = {
  nome: 'Casa Targaryen',
  jogo: 'Crônicas de Gelo e Fogo',
  frase:
    'A casa do dragão no RP Crônicas de Gelo e Fogo. Aqui você lê as notícias, conhece os membros e envia seu formulário.',
  lema: 'Fogo e Sangue',
  sobre: [
    'A Casa Targaryen nasceu na antiga Valíria, a terra dos senhores de dragões. Quando a Perdição devastou a cidade, a família já vivia longe, na ilha de Pedra do Dragão. Foi ali, no último rochedo de Westeros antes do mar, que esperou até ter força para voltar.',
    'Essa força veio com Aegon, o Conquistador, e com suas irmãs-esposas, Visenya e Rhaenys. Montados em Balerion, Vhagar e Meraxes, eles cruzaram o mar e queimaram a resistência dos reis de Westeros. Dos reinos derrotados saiu um só, governado do Trono de Ferro, forjado com as espadas dos vencidos.',
    'O brasão é um dragão vermelho de três cabeças sobre fundo negro, uma para cada dragão de Aegon. O lema é Fogo e Sangue. Os Targaryen são conhecidos pelos cabelos prateados e pelos olhos violeta. Também são conhecidos por manter o sangue valiriano "puro", com casamentos entre irmãos, e pela fama de que a grandeza e a loucura andam muito perto uma da outra.',
    'Em Crônicas de Gelo e Fogo RP, a Casa Targaryen carrega esse peso. Quem veste o sobrenome herda a glória dos dragões e a memória de uma dinastia que já esteve no topo do mundo e já viu o fogo se voltar contra ela. O que você faz com essa herança é a história que você vai escrever.',
  ],
  avisoFas:
    'Site de fãs feito para o RP Crônicas de Gelo e Fogo, sem ligação com os donos da obra original.',
};

export const menu = [
  { rotulo: 'Notícias', href: '/noticias.html' },
  { rotulo: 'Membros', href: '/membros.html' },
  { rotulo: 'Formulários', href: '/formularios.html' },
];

// Os formulários não ficam mais aqui: são criados no painel ("Montar formulários")
// e chegam às páginas pela API.

// Ícones que um formulário pode usar. O código é o nome do símbolo em img/icones.svg.
export const iconesDeFormulario = [
  { id: 'pena', nome: 'Pena' },
  { id: 'espada', nome: 'Espada' },
  { id: 'escudo', nome: 'Escudo' },
  { id: 'torre', nome: 'Torre' },
  { id: 'coroa', nome: 'Coroa' },
  { id: 'alianca', nome: 'Aliança' },
  { id: 'pergaminho', nome: 'Pergaminho' },
  { id: 'chama', nome: 'Chama' },
];

// Tipos de pergunta que o montador oferece.
export const tiposDePergunta = [
  { id: 'texto', nome: 'Resposta curta' },
  { id: 'texto-longo', nome: 'Resposta longa' },
  { id: 'escolha', nome: 'Escolha entre opções' },
];

export const privacidade = 'Suas respostas são usadas só para a casa avaliar o pedido.';

// Os grupos da casa. O servidor chama este campo de "exercito"; na tela é "grupo", porque
// nobre não é exército.
export const exercitos = {
  targaryen: 'Targaryen',
  mantos_dourados: 'Mantos Dourados',
  mantos_brancos: 'Mantos Brancos',
  nobres: 'Nobres',
};

export const nomeDoExercito = (id) => exercitos[id] || 'Ainda sem grupo';

// Cargo com que cada um entra quando o pedido de acesso é liberado.
export const recrutas = {
  targaryen: 'Recruta Targaryen',
  mantos_dourados: 'Recruta dos Mantos Dourados',
  mantos_brancos: 'Recruta dos Mantos Brancos',
  nobres: 'Nobre',
};

// Permissões (escopos) que um cargo pode ter. O servidor devolve só os códigos;
// os nomes para a tela ficam aqui.
export const escopos = [
  {
    id: 'ponto:bater',
    nome: 'Bater ponto',
    descricao: 'Entrar e sair de serviço e ver os próprios registros.',
  },
  {
    id: 'ponto:ver_todos',
    nome: 'Ver o ponto de todos',
    descricao: 'Consultar os registros de serviço de qualquer membro.',
  },
  {
    id: 'membros:cadastrar',
    nome: 'Cadastrar membros',
    descricao: 'Incluir um membro novo e gerar senha para quem esqueceu.',
  },
  {
    id: 'membros:editar',
    nome: 'Mudar o cargo de membros',
    descricao: 'Promover, rebaixar e corrigir o cadastro.',
  },
  { id: 'membros:remover', nome: 'Remover membros', descricao: 'Desligar um membro da casa.' },
  {
    id: 'cargos:gerenciar',
    nome: 'Gerenciar cargos e permissões',
    descricao: 'Criar cargos e decidir o que cada um pode fazer.',
  },
  {
    id: 'formularios:gerenciar',
    nome: 'Montar formulários',
    descricao: 'Criar formulários, escolher as perguntas e abrir ou fechar cada um.',
  },
  {
    id: 'formularios:avaliar',
    nome: 'Avaliar formulários',
    descricao: 'Ler, aprovar e recusar o que chega pelos formulários.',
  },
  {
    id: 'noticias:publicar',
    nome: 'Publicar notícias',
    descricao: 'Escrever, corrigir e apagar notícias da casa.',
  },
  {
    id: 'estrategias:criar',
    nome: 'Criar estratégias',
    descricao: 'Montar planos de batalha no mapa e escolher quem pode ver cada um.',
  },
];

// Brasões do rodapé, na ordem em que aparecem.
export const casasDeWesteros = [
  { nome: 'Arryn', imagem: '/img/casas/arryn.webp' },
  { nome: 'Baratheon', imagem: '/img/casas/baratheon.webp' },
  { nome: 'Celtigar', imagem: '/img/casas/celtigar.webp' },
  { nome: 'Greyjoy', imagem: '/img/casas/greyjoy.webp' },
  { nome: 'Lannister', imagem: '/img/casas/lannister.webp' },
  { nome: 'Tully', imagem: '/img/casas/tully.webp' },
  { nome: 'Tyrell', imagem: '/img/casas/tyrell.webp' },
  { nome: 'Velaryon', imagem: '/img/casas/velaryon.webp' },
];

// ---------- Estratégias ----------
// Os códigos (id) são conferidos pelo servidor em app/estrategias/esquemas.py.

// Quem pode ver uma estratégia, além de "todo mundo".
export const publicosDeEstrategia = [
  { id: 'targaryen', nome: 'Exército Targaryen' },
  { id: 'mantos_dourados', nome: 'Mantos Dourados' },
  { id: 'mantos_brancos', nome: 'Mantos Brancos' },
  { id: 'nobres', nome: 'Nobres' },
];

export const gruposDePecas = [
  { id: 'exercito', nome: 'Exército' },
  { id: 'mantos_dourados', nome: 'Mantos Dourados' },
  { id: 'mantos_brancos', nome: 'Mantos Brancos' },
  { id: 'nobres', nome: 'Nobres' },
];

export const tropas = [
  { id: 'nenhuma', nome: 'Sem tipo' },
  { id: 'infantaria', nome: 'Infantaria', icone: 'espada' },
  { id: 'lanceiros', nome: 'Lanceiros', icone: 'lanca' },
  { id: 'arqueiros', nome: 'Arqueiros', icone: 'arco' },
  { id: 'cavalaria', nome: 'Cavalaria', icone: 'ferradura' },
  { id: 'cerco', nome: 'Armas de cerco', icone: 'ariete' },
  { id: 'batedores', nome: 'Batedores', icone: 'olho' },
  { id: 'comando', nome: 'Comando', icone: 'bandeira' },
];

export const formacoes = [
  { id: 'livre', nome: 'Sem formação' },
  { id: 'linha', nome: 'Linha' },
  { id: 'coluna', nome: 'Coluna' },
  { id: 'cunha', nome: 'Cunha' },
  { id: 'circulo', nome: 'Círculo' },
  { id: 'muralha', nome: 'Muralha de escudos' },
];

export const situacoesDePeca = [
  { id: 'normal', nome: 'Pronta' },
  { id: 'combate', nome: 'Em combate', icone: 'combate' },
  { id: 'escondido', nome: 'Escondida', icone: 'olho' },
  { id: 'recuo', nome: 'Recuando', icone: 'recuo' },
  { id: 'caido', nome: 'Derrotada', icone: 'fechar' },
  { id: 'fora', nome: 'Fora do campo' },
];

export const simbolosDoMapa = [
  { id: 'alvo', nome: 'Alvo', icone: 'alvo' },
  { id: 'armadilha', nome: 'Armadilha', icone: 'armadilha' },
  { id: 'fogo', nome: 'Fogo', icone: 'chama' },
  { id: 'acampamento', nome: 'Acampamento', icone: 'tenda' },
  { id: 'torre', nome: 'Torre', icone: 'torre' },
  { id: 'bandeira', nome: 'Ponto de encontro', icone: 'bandeira' },
  { id: 'perigo', nome: 'Perigo', icone: 'alerta' },
  { id: 'observar', nome: 'Vigia', icone: 'olho' },
];

export const coresDoMapa = [
  { id: 'vermelho', nome: 'Vermelho' },
  { id: 'laranja', nome: 'Laranja' },
  { id: 'dourado', nome: 'Dourado' },
  { id: 'prata', nome: 'Prata' },
  { id: 'preto', nome: 'Preto' },
];

export const luzesDoCampo = [
  { id: 'dia', nome: 'Dia' },
  { id: 'entardecer', nome: 'Entardecer' },
  { id: 'noite', nome: 'Noite' },
  { id: 'nevoa', nome: 'Névoa' },
];

// "todos" vale para a casa inteira; lista vazia é rascunho.
export function nomeDoPublico(publico) {
  if (!publico.length) return 'Rascunho, só o autor';
  if (publico.includes('todos')) return 'Todo mundo da casa';
  return publicosDeEstrategia
    .filter((p) => publico.includes(p.id))
    .map((p) => p.nome)
    .join(', ');
}
