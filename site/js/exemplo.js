// Respostas de exemplo, no mesmo formato do CONTRATO-API.md.
// Só roda com config.demonstracao = true. Nada daqui é dado real da casa:
// nomes, cargos, notícias e horários são inventados para a tela ter o que mostrar.
// Os dados ficam na aba do navegador (sessionStorage) e somem ao fechá-la.
import { ErroApi } from './api.js';

const CHAVE = 'tg-demo-v4';
const CHAVE_SESSAO = 'tg-demo-sessao';
const MIN = 60000,
  HORA = 3600000,
  DIA = 86400000;
const POR_PAGINA = 4;

const TODOS = [
  'ponto:bater',
  'ponto:ver_todos',
  'ponto:encerrar',
  'ponto:corrigir',
  'ponto:relatorio',
  'membros:ver',
  'membros:cadastrar',
  'membros:editar_dados',
  'membros:editar_cargo',
  'membros:editar_grupo',
  'membros:resetar_senha',
  'membros:notas',
  'membros:remover',
  'membros:reativar',
  'sessoes:encerrar',
  'pedidos:ver',
  'pedidos:liberar',
  'pedidos:recusar',
  'cargos:criar',
  'cargos:editar',
  'cargos:permissoes',
  'cargos:ordenar',
  'cargos:apagar',
  'formularios:criar',
  'formularios:editar',
  'formularios:publicar',
  'formularios:apagar',
  'formularios:avaliar',
  'formularios:exportar',
  'noticias:criar',
  'noticias:editar',
  'noticias:apagar',
  'estrategias:criar',
  'estrategias:moderar',
  'auditoria:ver',
];

const TIPOS = ['texto', 'texto-longo', 'escolha'];
const ICONES = ['pena', 'espada', 'escudo', 'torre', 'coroa', 'alianca', 'pergaminho', 'chama'];

// Só o do exército foi pedido pelo dono; os outros dois são sugestão.
const FORMULARIOS_DE_EXEMPLO = [
  {
    id: 'exercito',
    icone: 'espada',
    titulo: 'Alistamento no exército',
    descricao: 'Para quem quer servir nas fileiras da casa.',
    botao: 'Enviar alistamento',
    ativo: true,
    campos: [
      { id: 'personagem', tipo: 'texto', rotulo: 'Nome do personagem', obrigatorio: true, max: 60 },
      {
        id: 'experiencia',
        tipo: 'escolha',
        rotulo: 'Experiência com RP',
        obrigatorio: true,
        opcoes: ['Nunca joguei', 'Menos de 6 meses', 'De 6 meses a 2 anos', 'Mais de 2 anos'],
      },
      {
        id: 'disponibilidade',
        tipo: 'texto',
        rotulo: 'Dias e horários em que costuma jogar',
        obrigatorio: true,
        max: 120,
      },
      {
        id: 'motivo',
        tipo: 'texto-longo',
        rotulo: 'Por que quer servir no exército da casa?',
        obrigatorio: true,
        max: 800,
      },
    ],
  },
  {
    id: 'casa',
    icone: 'torre',
    titulo: 'Pedido para entrar na casa',
    descricao: 'Para quem quer fazer parte da família.',
    botao: 'Enviar pedido',
    ativo: true,
    campos: [
      { id: 'personagem', tipo: 'texto', rotulo: 'Nome do personagem', obrigatorio: true, max: 60 },
      {
        id: 'historia',
        tipo: 'texto-longo',
        rotulo: 'História do personagem',
        ajuda: 'Um resumo basta.',
        obrigatorio: true,
        max: 1500,
      },
      {
        id: 'indicacao',
        tipo: 'texto',
        rotulo: 'Alguém da casa indicou você?',
        obrigatorio: false,
        max: 60,
      },
    ],
  },
  {
    id: 'alianca',
    icone: 'alianca',
    titulo: 'Proposta de aliança',
    descricao: 'Para outra casa que quer tratar com a Targaryen.',
    botao: 'Enviar proposta',
    ativo: true,
    campos: [
      { id: 'casa', tipo: 'texto', rotulo: 'Nome da sua casa', obrigatorio: true, max: 60 },
      {
        id: 'representante',
        tipo: 'texto',
        rotulo: 'Quem fala pela casa',
        obrigatorio: true,
        max: 60,
      },
      {
        id: 'proposta',
        tipo: 'texto-longo',
        rotulo: 'O que a sua casa propõe?',
        obrigatorio: true,
        max: 1500,
      },
    ],
  },
];

// Um plano inventado, só para a tela ter o que mostrar.
export function planoDeExemplo() {
  const em = (x, y, resto = {}) => ({
    x,
    y,
    giro: null,
    formacao: 'livre',
    situacao: 'normal',
    caminho: [],
    espera: 0,
    ...resto,
  });
  const peca = (id, grupo, nome, resto = {}) => ({
    id,
    grupo,
    casa: null,
    nome,
    tropa: 'nenhuma',
    homens: null,
    tamanho: 'm',
    cor: null,
    ...resto,
  });
  const desenho = (id, tipo, pontos, resto = {}) => ({
    id,
    tipo,
    pontos,
    cor: 'vermelho',
    espessura: 'media',
    tracejado: false,
    texto: '',
    simbolo: null,
    fica: false,
    ...resto,
  });
  return {
    campo: { luz: 'dia', grade: false, nomes: true, homens: true, trajetos: true },
    pecas: [
      peca('muro', 'exercito', 'Muralha', { tropa: 'infantaria', homens: 300, tamanho: 'g' }),
      peca('lanca', 'exercito', 'Lanceiros', { tropa: 'lanceiros', homens: 120 }),
      peca('flanco', 'exercito', 'Cavalaria', { tropa: 'cavalaria', homens: 80 }),
      peca('arcos', 'mantos_dourados', 'Arqueiros', { tropa: 'arqueiros', homens: 90 }),
      peca('guarda', 'mantos_brancos', 'Guarda', { tamanho: 'p' }),
      peca('nobre', 'nobres', 'Nobre', { tropa: 'comando' }),
      peca('leao', 'inimigos', '', { casa: 'lannister', tropa: 'cavalaria', homens: 250 }),
      peca('veado', 'inimigos', '', { casa: 'baratheon', tropa: 'infantaria', homens: 200 }),
    ],
    momentos: [
      {
        id: 'm1',
        titulo: 'Posição inicial',
        narracao: 'A casa espera na margem sul. Os inimigos descem pela estrada do norte.',
        duracao: 3,
        pausa: 3,
        posicoes: {
          muro: em(1010, 690, { giro: 0, formacao: 'muralha' }),
          lanca: em(860, 720, { giro: 0, formacao: 'linha' }),
          flanco: em(1420, 690, { giro: 0, formacao: 'coluna', situacao: 'escondido' }),
          arcos: em(700, 620, { giro: 20, formacao: 'linha' }),
          guarda: em(1275, 800),
          nobre: em(1190, 790),
          leao: em(560, 130, { formacao: 'cunha', giro: 110 }),
          veado: em(900, 80, { formacao: 'coluna', giro: 200 }),
        },
        desenhos: [
          desenho(
            'd1',
            'area',
            [
              [850, 380],
              [1090, 520],
            ],
            {
              cor: 'laranja',
              texto: 'Vau',
              tracejado: true,
              fica: true,
            },
          ),
          desenho('d2', 'marca', [[620, 690]], { cor: 'preto', simbolo: 'observar' }),
        ],
      },
      {
        id: 'm2',
        titulo: 'O inimigo entra no vau',
        narracao: 'Ninguém avança. Os arqueiros atiram quando a frente inimiga pisar na água.',
        duracao: 4,
        pausa: 2,
        posicoes: {
          leao: em(940, 330, {
            formacao: 'cunha',
            caminho: [
              [800, 160],
              [900, 250],
            ],
          }),
          veado: em(860, 190, { formacao: 'coluna', espera: 1 }),
          muro: em(990, 590, { giro: 0, formacao: 'muralha', espera: 1.5 }),
        },
        desenhos: [
          desenho(
            'd3',
            'seta',
            [
              [720, 580],
              [810, 460],
              [900, 400],
            ],
            {
              cor: 'dourado',
              tracejado: true,
              texto: 'Flechas',
            },
          ),
        ],
      },
      {
        id: 'm3',
        titulo: 'A cavalaria fecha por trás',
        narracao: 'A cavalaria sai da mata, cruza o rio a leste e corta a volta pela estrada.',
        duracao: 5,
        pausa: 2,
        posicoes: {
          leao: em(960, 450, { formacao: 'cunha', situacao: 'combate' }),
          muro: em(990, 560, { giro: 0, formacao: 'muralha', situacao: 'combate' }),
          flanco: em(990, 230, {
            formacao: 'cunha',
            caminho: [
              [1390, 520],
              [1330, 330],
              [1170, 230],
            ],
          }),
        },
        desenhos: [],
      },
      {
        id: 'm4',
        titulo: 'Cerco fechado',
        narracao: 'Os lanceiros sobem pela esquerda. Quem fugir encontra a cavalaria na estrada.',
        duracao: 4,
        pausa: 3,
        posicoes: {
          lanca: em(790, 470, { formacao: 'linha', giro: 60, caminho: [[810, 600]] }),
          leao: em(960, 450, { formacao: 'livre', situacao: 'caido' }),
          veado: em(640, 60, { formacao: 'coluna', situacao: 'recuo' }),
          flanco: em(860, 160, { formacao: 'cunha', giro: 270 }),
        },
        desenhos: [
          desenho('d4', 'marca', [[850, 285]], { simbolo: 'bandeira', texto: 'Estrada tomada' }),
        ],
      },
    ],
  };
}

function sorteio(semente) {
  let a = semente;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function inicioDoDia(t) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
const iso = (t) => new Date(t).toISOString();

function criarBanco() {
  const r = sorteio(11);
  const agora = Date.now();
  const hoje = inicioDoDia(agora);

  const cargos = [
    { id: 1, nome: 'Líder da Casa', ordem: 1, escopos: [...TODOS] },
    {
      id: 2,
      nome: 'Mão da Casa',
      ordem: 2,
      escopos: TODOS.filter((e) => e !== 'cargos:permissoes'),
    },
    {
      id: 3,
      nome: 'Comandante',
      ordem: 3,
      escopos: [
        'ponto:bater',
        'ponto:ver_todos',
        'ponto:encerrar',
        'ponto:relatorio',
        'membros:ver',
        'membros:cadastrar',
        'membros:editar_cargo',
        'pedidos:ver',
        'pedidos:liberar',
        'pedidos:recusar',
        'formularios:avaliar',
      ],
    },
    { id: 4, nome: 'Cavaleiro', ordem: 4, escopos: ['ponto:bater', 'ponto:ver_todos'] },
    { id: 5, nome: 'Soldado', ordem: 5, escopos: ['ponto:bater'] },
    { id: 6, nome: 'Recruta', ordem: 6, escopos: ['ponto:bater'] },
  ];

  const membros = [
    ['Vaelor', 1, 118],
    ['Maerys', 2, 112],
    ['Rhaegon', 3, 96],
    ['Aelyra', 3, 80],
    ['Jaerion', 4, 75],
    ['Saelys', 4, 61],
    ['Baeron', 4, 47],
    ['Naelys', 5, 44],
    ['Taelor', 5, 39],
    ['Elaera', 5, 33],
    ['Gaelon', 5, 26],
    ['Vaerys', 5, 19],
    ['Daelor', 6, 12],
    ['Syraxa', 6, 9],
    ['Maelon', 6, 5],
    ['Rhaelys', 6, 2],
  ].map(([nome, cargo_id, dias], i) => ({
    id: i + 1,
    nome,
    usuario: nome.toLowerCase(),
    cargo_id,
    desde: iso(hoje - dias * DIA + 15 * HORA),
    exercito: ['targaryen', 'mantos_dourados', 'mantos_brancos', 'nobres'][i % 4],
    discord: `${nome.toLowerCase()}.targ`,
    origem: i % 3 === 0 ? 'pedido_acesso' : 'cadastro_admin',
    observacao: i === 2 ? 'Prefere o turno da noite.' : null,
  }));

  const pontos = [];
  let id = 1;
  for (const m of membros) {
    for (let d = 6; d >= 1; d--) {
      if (r() < 0.62 && hoje - d * DIA > Date.parse(m.desde)) {
        const entrada = hoje - d * DIA + (13 + r() * 8) * HORA;
        pontos.push({
          id: id++,
          membro_id: m.id,
          entrada: iso(entrada),
          saida: iso(entrada + (30 + r() * 210) * MIN),
        });
      }
    }
    if (r() < 0.3 && agora - hoje > 3 * HORA) {
      const entrada = hoje + r() * (agora - hoje - 2 * HORA);
      pontos.push({
        id: id++,
        membro_id: m.id,
        entrada: iso(entrada),
        saida: iso(entrada + (20 + r() * 90) * MIN),
      });
    }
    if ([3, 6, 9, 13].includes(m.id)) {
      pontos.push({
        id: id++,
        membro_id: m.id,
        entrada: iso(agora - (20 + r() * 130) * MIN),
        saida: null,
      });
    }
  }

  const corpoExemplo =
    'Este é um texto de exemplo. Quando o servidor estiver ligado, as notícias escritas no painel aparecem aqui, com o texto que a casa publicar.';
  const noticias = [
    [
      'Convocação para o treino de armas',
      'Soldados e recrutas devem se apresentar no pátio de treino.',
      1,
      'Rhaegon',
    ],
    [
      'Novos recrutas fazem o juramento',
      'Quatro nomes entram para as fileiras da casa nesta semana.',
      4,
      'Maerys',
    ],
    [
      'Mudança no comando do exército',
      'O conselho definiu quem responde pelas fileiras a partir de agora.',
      9,
      'Vaelor',
    ],
    [
      'Conversas de aliança em andamento',
      'Emissários de outra casa foram recebidos para tratar de um acordo.',
      15,
      'Maerys',
    ],
    [
      'Como funciona o ponto de serviço',
      'Entrou em serviço, bata o ponto. Saiu, bata de novo.',
      23,
      'Vaelor',
    ],
  ].map(([titulo, resumo, dias, autor], i) => ({
    id: i + 1,
    titulo,
    resumo,
    corpo: corpoExemplo,
    autor,
    publicada_em: iso(hoje - dias * DIA + 18 * HORA),
  }));

  const respostas = [
    {
      id: 1,
      formulario_id: 'exercito',
      formulario_titulo: 'Alistamento no exército',
      enviada_em: iso(agora - 5 * HORA),
      status: 'pendente',
      campos: [
        { rotulo: 'Nome do personagem', valor: 'Personagem de exemplo A' },
        { rotulo: 'Experiência com RP', valor: 'De 6 meses a 2 anos' },
        { rotulo: 'Dias e horários em que costuma jogar', valor: 'Noites de semana' },
        {
          rotulo: 'Por que quer servir no exército da casa?',
          valor:
            'Resposta de exemplo, só para mostrar como o texto longo aparece na tela de avaliação.',
        },
      ],
    },
    {
      id: 2,
      formulario_id: 'casa',
      formulario_titulo: 'Pedido para entrar na casa',
      enviada_em: iso(agora - 26 * HORA),
      status: 'pendente',
      campos: [
        { rotulo: 'Nome do personagem', valor: 'Personagem de exemplo B' },
        { rotulo: 'História do personagem', valor: 'História de exemplo.' },
      ],
    },
    {
      id: 3,
      formulario_id: 'alianca',
      formulario_titulo: 'Proposta de aliança',
      enviada_em: iso(agora - 3 * DIA),
      status: 'pendente',
      campos: [
        { rotulo: 'Nome da sua casa', valor: 'Casa de exemplo' },
        { rotulo: 'Quem fala pela casa', valor: 'Representante de exemplo' },
        { rotulo: 'O que a sua casa propõe?', valor: 'Proposta de exemplo.' },
      ],
    },
    {
      id: 4,
      formulario_id: 'exercito',
      formulario_titulo: 'Alistamento no exército',
      enviada_em: iso(agora - 6 * DIA),
      status: 'aprovada',
      campos: [{ rotulo: 'Nome do personagem', valor: 'Personagem de exemplo C' }],
    },
  ];

  return {
    cargos,
    membros,
    pontos,
    noticias,
    respostas,
    formularios: structuredClone(FORMULARIOS_DE_EXEMPLO),
    pedidos: [
      {
        id: 40,
        nome_rp: 'Aemon Waters',
        discord: 'aemon.waters',
        exercito: 'targaryen',
        status: 'pendente',
        jurado_em: iso(agora - 5 * HORA),
        analisado_em: null,
        motivo_recusa: null,
        membro_id: null,
      },
    ],
    desligados: [
      {
        id: 90,
        nome: 'Harren',
        usuario: 'harren',
        cargo_id: 5,
        exercito: 'targaryen',
        desligado_em: iso(agora - 4 * DIA),
      },
    ],
    auditoria: [
      {
        id: 1,
        quando: iso(agora - 2 * HORA),
        ator_nome: 'Vaelor',
        acao: 'pedido.liberar',
        alvo: 'Rhaelys',
        detalhe: 'Recruta',
      },
    ],
    estrategias: [
      {
        id: 1,
        nome: 'Defesa do vau',
        descricao: 'Estratégia de exemplo: segurar a travessia do rio e fechar o cerco por trás.',
        publico: ['todos'],
        autor_id: 1,
        criada_em: iso(hoje - 3 * DIA + 20 * HORA),
        atualizada_em: iso(hoje - 3 * DIA + 20 * HORA),
        versao: 1,
        plano: planoDeExemplo(),
      },
    ],
    proximo: 1000,
  };
}

function carregar() {
  try {
    const salvo = sessionStorage.getItem(CHAVE);
    if (salvo) return JSON.parse(salvo);
  } catch {
    /* aba sem armazenamento: segue com dados novos */
  }
  return criarBanco();
}
function salvar(bd) {
  try {
    sessionStorage.setItem(CHAVE, JSON.stringify(bd));
  } catch {
    /* sem armazenamento */
  }
}

// ---------- Ajudas ----------
const erro = (status, codigo, mensagem, campos) => new ErroApi(status, codigo, mensagem, campos);

function quemSou(bd) {
  let id = null;
  try {
    id = Number(sessionStorage.getItem(CHAVE_SESSAO));
  } catch {
    /* sem armazenamento */
  }
  return bd.membros.find((m) => m.id === id) || null;
}
const cargoDe = (bd, m) => bd.cargos.find((c) => c.id === m.cargo_id);
const escoposDe = (bd, m) => (m ? cargoDe(bd, m)?.escopos || [] : []);
const emServico = (bd, m) => bd.pontos.some((p) => p.membro_id === m.id && !p.saida);

function exigir(bd, eu, escopo) {
  if (!eu) throw erro(401, 'NAO_AUTENTICADO', 'Entre para continuar.');
  if (escopo && !escoposDe(bd, eu).includes(escopo))
    throw erro(403, 'SEM_PERMISSAO', 'Seu cargo não tem essa permissão.');
}
function exigirAlgum(bd, eu, ...escopos) {
  if (!eu) throw erro(401, 'NAO_AUTENTICADO', 'Entre para continuar.');
  if (!escopos.some((e) => escoposDe(bd, eu).includes(e)))
    throw erro(403, 'SEM_PERMISSAO', 'Seu cargo não tem essa permissão.');
}
function anotar(bd, eu, acao, alvo, detalhe) {
  bd.auditoria ||= [];
  bd.auditoria.unshift({
    id: bd.proximo++,
    quando: iso(Date.now()),
    ator_nome: eu.nome,
    acao,
    alvo,
    detalhe: detalhe || null,
  });
}

function membroPublico(bd, m) {
  const c = cargoDe(bd, m);
  return {
    id: m.id,
    nome: m.nome,
    cargo: { id: c.id, nome: c.nome, ordem: c.ordem },
    desde: m.desde,
    em_servico: emServico(bd, m),
    exercito: m.exercito || null,
  };
}
function membroDoPainel(bd, m) {
  return {
    ...membroPublico(bd, m),
    discord: m.discord || null,
    origem: m.origem || 'cadastro_admin',
    usuario: m.usuario,
    observacao: m.observacao || null,
  };
}
function listaDeMembros(bd) {
  return bd.membros
    .map((m) => ({ lugar: m.posicao || Infinity, membro: membroPublico(bd, m) }))
    .sort(
      ({ lugar: x, membro: a }, { lugar: y, membro: b }) =>
        a.cargo.ordem - b.cargo.ordem || (x === y ? a.nome.localeCompare(b.nome, 'pt-BR') : x - y),
    )
    .map(({ membro }) => membro);
}
const minutosDe = (p) =>
  Math.max(
    0,
    Math.round(((p.saida ? Date.parse(p.saida) : Date.now()) - Date.parse(p.entrada)) / MIN),
  );
const achar = (lista, id) => {
  const item = lista.find((x) => String(x.id) === String(id));
  if (!item) throw erro(404, 'NAO_ENCONTRADO', 'Não encontrado.');
  return item;
};
const texto = (v) => (typeof v === 'string' ? v.trim() : '');

function validarNoticia(corpo) {
  const campos = {};
  const titulo = texto(corpo.titulo),
    resumo = texto(corpo.resumo),
    materia = texto(corpo.corpo);
  if (titulo.length < 3 || titulo.length > 120)
    campos.titulo = 'O título precisa ter de 3 a 120 letras.';
  if (resumo.length < 3 || resumo.length > 240)
    campos.resumo = 'O resumo precisa ter de 3 a 240 letras.';
  if (!materia) campos.corpo = 'Escreva o texto da notícia.';
  if (Object.keys(campos).length)
    throw erro(422, 'VALIDACAO', 'Corrija os campos marcados.', campos);
  return { titulo, resumo, corpo: materia };
}

function validarFormulario(corpo) {
  const campos = {};
  const titulo = texto(corpo.titulo),
    descricao = texto(corpo.descricao);
  if (titulo.length < 3 || titulo.length > 80)
    campos.titulo = 'O título precisa ter de 3 a 80 letras.';
  if (descricao.length > 160) campos.descricao = 'Use no máximo 160 letras.';
  const lista = Array.isArray(corpo.campos) ? corpo.campos : [];
  if (!lista.length) campos.campos = 'Adicione pelo menos uma pergunta.';
  if (lista.length > 30) campos.campos = 'Um formulário pode ter até 30 perguntas.';
  const perguntas = lista.map((c, i) => {
    const rotulo = texto(c.rotulo);
    const tipo = TIPOS.includes(c.tipo) ? c.tipo : 'texto';
    const opcoes =
      tipo === 'escolha'
        ? [...new Set((Array.isArray(c.opcoes) ? c.opcoes : []).map(texto).filter(Boolean))]
        : undefined;
    if (!rotulo || rotulo.length > 120)
      campos[`campos.${i}.rotulo`] = 'Escreva a pergunta, com até 120 letras.';
    if (tipo === 'escolha' && opcoes.length < 2)
      campos[`campos.${i}.opcoes`] = 'Escreva pelo menos duas opções, uma por linha.';
    return {
      id: texto(c.id) || null,
      tipo,
      rotulo,
      ajuda: texto(c.ajuda),
      obrigatorio: Boolean(c.obrigatorio),
      max: tipo === 'texto-longo' ? 1500 : 120,
      opcoes,
    };
  });
  if (Object.keys(campos).length)
    throw erro(422, 'VALIDACAO', 'Corrija os campos marcados.', campos);
  // Pergunta nova ganha um código; pergunta que já existia mantém o dela.
  const usados = new Set(perguntas.map((p) => p.id).filter(Boolean));
  let n = 0;
  for (const p of perguntas) {
    if (p.id) continue;
    do {
      n++;
    } while (usados.has(`p${n}`));
    p.id = `p${n}`;
    usados.add(p.id);
  }
  return {
    titulo,
    descricao,
    botao: texto(corpo.botao).slice(0, 40) || 'Enviar',
    icone: ICONES.includes(corpo.icone) ? corpo.icone : 'pena',
    ativo: corpo.ativo !== false,
    campos: perguntas,
  };
}

function codigoDoTitulo(bd, titulo) {
  const base =
    titulo
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'formulario';
  let codigo = base;
  for (let n = 2; bd.formularios.some((f) => f.id === codigo); n++) codigo = `${base}-${n}`;
  return codigo;
}

function sessaoPara(bd, m) {
  return { membro: membroPublico(bd, m), escopos: escoposDe(bd, m) };
}

// As mesmas regras de app/estrategias/servico.py. O formato do plano só o servidor confere.
const criaEstrategia = (bd, eu) => escoposDe(bd, eu).includes('estrategias:criar');
const moderaEstrategia = (bd, eu) => escoposDe(bd, eu).includes('estrategias:moderar');
function mexeNaEstrategia(bd, eu, e) {
  if (e.autor_id === eu.id) return criaEstrategia(bd, eu);
  if (!e.publico.length) return false;
  if (moderaEstrategia(bd, eu)) return true;
  if (!criaEstrategia(bd, eu)) return false;
  const ordem = cargoDe(bd, eu).ordem;
  const autor = bd.membros.find((m) => m.id === e.autor_id);
  return ordem === 1 || !autor || ordem < cargoDe(bd, autor).ordem;
}
const veEstrategia = (bd, eu, e) =>
  e.autor_id === eu.id ||
  e.publico.includes('todos') ||
  e.publico.includes(eu.exercito) ||
  mexeNaEstrategia(bd, eu, e);

function estrategiaPublica(bd, eu, e, completa = true) {
  const { id, nome, descricao, publico, criada_em, atualizada_em } = e;
  return {
    id,
    nome,
    descricao,
    publico,
    autor: bd.membros.find((m) => m.id === e.autor_id)?.nome || 'Quem saiu da casa',
    criada_em,
    atualizada_em,
    pode_editar: mexeNaEstrategia(bd, eu, e),
    ...(completa ? { versao: e.versao, plano: e.plano } : {}),
  };
}
function acharEstrategia(bd, eu, id, mexer) {
  const e = bd.estrategias.find((x) => String(x.id) === id && veEstrategia(bd, eu, x));
  if (!e) throw erro(404, 'NAO_ENCONTRADO', 'Essa estratégia não existe mais.');
  if (mexer && !mexeNaEstrategia(bd, eu, e))
    throw erro(403, 'SEM_PERMISSAO', 'Só o autor ou um cargo acima dele mexe aqui.');
  return e;
}
function validarEstrategia(corpo) {
  const nome = texto(corpo.nome);
  if (nome.length < 3 || nome.length > 80)
    throw erro(422, 'VALIDACAO', 'Corrija os campos marcados.', {
      nome: 'O nome precisa ter de 3 a 80 letras.',
    });
  const publico = Array.isArray(corpo.publico) ? corpo.publico : [];
  return {
    nome,
    descricao: texto(corpo.descricao),
    publico: publico.includes('todos') ? ['todos'] : publico,
    plano: corpo.plano,
  };
}

// ---------- Operações ----------
const ROTAS = [
  [
    'GET',
    /^\/api\/sessao$/,
    ({ bd, eu }) => {
      exigir(bd, eu);
      return sessaoPara(bd, eu);
    },
  ],
  [
    'POST',
    /^\/api\/sessao$/,
    ({ bd, corpo }) => {
      // Na demonstração não há senha: entra-se escolhendo um cargo.
      const m = bd.membros.find((x) => x.cargo_id === Number(corpo.cargo_id));
      if (!m)
        throw erro(422, 'VALIDACAO', 'Escolha um cargo que tenha pelo menos um membro.', {
          cargo_id: 'Nenhum membro com esse cargo.',
        });
      try {
        sessionStorage.setItem(CHAVE_SESSAO, String(m.id));
      } catch {
        /* sem armazenamento */
      }
      return sessaoPara(bd, m);
    },
  ],
  [
    'DELETE',
    /^\/api\/sessao$/,
    () => {
      try {
        sessionStorage.removeItem(CHAVE_SESSAO);
      } catch {
        /* nada */
      }
      return null;
    },
  ],

  [
    'GET',
    /^\/api\/resumo$/,
    ({ bd }) => ({
      membros: bd.membros.length,
      em_servico: bd.membros.filter((m) => emServico(bd, m)).length,
    }),
  ],

  [
    'GET',
    /^\/api\/noticias$/,
    ({ bd, busca }) => {
      const todas = [...bd.noticias].sort((a, b) => b.publicada_em.localeCompare(a.publicada_em));
      const total_paginas = Math.max(1, Math.ceil(todas.length / POR_PAGINA));
      const pagina = Math.min(total_paginas, Math.max(1, Number(busca.pagina) || 1));
      const itens = todas
        .slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA)
        .map(({ corpo, ...resto }) => resto);
      return { itens, pagina, total_paginas, total: todas.length };
    },
  ],
  ['GET', /^\/api\/noticias\/(\d+)$/, ({ bd, p }) => achar(bd.noticias, p[0])],
  [
    'POST',
    /^\/api\/noticias$/,
    ({ bd, eu, corpo }) => {
      exigir(bd, eu, 'noticias:criar');
      const nova = {
        id: bd.proximo++,
        ...validarNoticia(corpo),
        autor: eu.nome,
        publicada_em: iso(Date.now()),
      };
      bd.noticias.push(nova);
      return nova;
    },
  ],
  [
    'PATCH',
    /^\/api\/noticias\/(\d+)$/,
    ({ bd, eu, corpo, p }) => {
      exigir(bd, eu, 'noticias:editar');
      return Object.assign(achar(bd.noticias, p[0]), validarNoticia(corpo));
    },
  ],
  [
    'DELETE',
    /^\/api\/noticias\/(\d+)$/,
    ({ bd, eu, p }) => {
      exigir(bd, eu, 'noticias:apagar');
      bd.noticias.splice(bd.noticias.indexOf(achar(bd.noticias, p[0])), 1);
      return null;
    },
  ],

  ['GET', /^\/api\/membros$/, ({ bd }) => ({ itens: listaDeMembros(bd) })],
  [
    'POST',
    /^\/api\/acesso\/consultar$/,
    ({ bd, corpo }) => {
      const chave = texto(corpo.nome).toLowerCase();
      const membro = bd.membros.find((m) => m.usuario === chave || m.nome.toLowerCase() === chave);
      if (membro) return { situacao: 'membro', pode_pedir: false };
      const pedido = (bd.pedidos || []).find((p) => p.nome_rp.toLowerCase() === chave);
      if (pedido?.status === 'pendente')
        return {
          situacao: 'pendente',
          nome_rp: pedido.nome_rp,
          exercito: pedido.exercito,
          pode_pedir: false,
        };
      if (pedido?.status === 'recusado')
        return {
          situacao: 'recusado',
          nome_rp: pedido.nome_rp,
          exercito: pedido.exercito,
          motivo: pedido.motivo_recusa,
          pode_pedir: true,
        };
      return { situacao: 'desconhecido', pode_pedir: true };
    },
  ],
  [
    'POST',
    /^\/api\/acesso\/pedidos$/,
    ({ bd, corpo }) => {
      bd.pedidos ||= [];
      const novo = {
        id: bd.proximo++,
        nome_rp: texto(corpo.nome_rp),
        discord: texto(corpo.discord).toLowerCase(),
        exercito: corpo.exercito,
        status: 'pendente',
        jurado_em: iso(Date.now()),
        analisado_em: null,
        motivo_recusa: null,
        membro_id: null,
      };
      bd.pedidos.push(novo);
      return { id: novo.id, status: 'pendente', nome_rp: novo.nome_rp, exercito: novo.exercito };
    },
  ],
  [
    'GET',
    /^\/api\/acesso\/pedidos$/,
    ({ bd, eu, busca }) => {
      exigir(bd, eu, 'pedidos:ver');
      const status = busca.status || 'pendente';
      return { itens: (bd.pedidos || []).filter((p) => p.status === status) };
    },
  ],
  [
    'POST',
    /^\/api\/membros$/,
    ({ bd, eu, corpo }) => {
      exigir(bd, eu, 'membros:cadastrar');
      const campos = {};
      const nome = texto(corpo.nome),
        usuario = texto(corpo.usuario).toLowerCase();
      if (nome.length < 2 || nome.length > 60) campos.nome = 'O nome precisa ter de 2 a 60 letras.';
      if (!/^[a-z0-9._-]{3,30}$/.test(usuario))
        campos.usuario = 'Use de 3 a 30 letras minúsculas, números, ponto ou traço, sem espaço.';
      else if (bd.membros.some((m) => m.usuario === usuario))
        campos.usuario = 'Já existe um membro com esse usuário.';
      if (!bd.cargos.some((c) => c.id === Number(corpo.cargo_id)))
        campos.cargo_id = 'Escolha um cargo.';
      if (Object.keys(campos).length)
        throw erro(422, 'VALIDACAO', 'Corrija os campos marcados.', campos);
      const novo = {
        id: bd.proximo++,
        nome,
        usuario,
        cargo_id: Number(corpo.cargo_id),
        desde: iso(Date.now()),
        origem: 'cadastro_admin',
      };
      bd.membros.push(novo);
      anotar(bd, eu, 'membro.cadastrar', nome);
      return { ...membroPublico(bd, novo), senha_provisoria: 'exemplo-de-senha' };
    },
  ],
  [
    'PATCH',
    /^\/api\/membros\/(\d+)$/,
    ({ bd, eu, corpo, p }) => {
      exigir(bd, eu, 'membros:editar_cargo');
      const m = achar(bd.membros, p[0]);
      if (!bd.cargos.some((c) => c.id === Number(corpo.cargo_id)))
        throw erro(422, 'VALIDACAO', 'Corrija os campos marcados.', {
          cargo_id: 'Escolha um cargo.',
        });
      if (m.cargo_id !== Number(corpo.cargo_id)) m.posicao = null;
      m.cargo_id = Number(corpo.cargo_id);
      return membroPublico(bd, m);
    },
  ],
  [
    'DELETE',
    /^\/api\/membros\/(\d+)$/,
    ({ bd, eu, p }) => {
      exigir(bd, eu, 'membros:remover');
      const m = achar(bd.membros, p[0]);
      if (m.id === eu.id) throw erro(409, 'CONFLITO', 'Você não pode remover a si mesmo.');
      bd.desligados ||= [];
      bd.desligados.unshift({
        id: m.id,
        nome: m.nome,
        usuario: m.usuario,
        cargo_id: m.cargo_id,
        exercito: m.exercito,
        desligado_em: iso(Date.now()),
      });
      bd.membros.splice(bd.membros.indexOf(m), 1);
      anotar(bd, eu, 'membro.desligar', m.nome);
      return null;
    },
  ],

  [
    'GET',
    /^\/api\/cargos$/,
    ({ bd, eu }) => {
      exigir(bd, eu);
      return {
        itens: [...bd.cargos]
          .sort((a, b) => a.ordem - b.ordem)
          .map((c) => ({ ...c, membros: bd.membros.filter((m) => m.cargo_id === c.id).length })),
      };
    },
  ],
  [
    'POST',
    /^\/api\/cargos$/,
    ({ bd, eu, corpo }) => {
      exigir(bd, eu, 'cargos:criar');
      const nome = texto(corpo.nome);
      if (nome.length < 2 || nome.length > 40)
        throw erro(422, 'VALIDACAO', 'Corrija os campos marcados.', {
          nome: 'O nome precisa ter de 2 a 40 letras.',
        });
      if (bd.cargos.some((c) => c.nome.toLowerCase() === nome.toLowerCase()))
        throw erro(422, 'VALIDACAO', 'Corrija os campos marcados.', {
          nome: 'Já existe um cargo com esse nome.',
        });
      const novo = {
        id: bd.proximo++,
        nome,
        ordem: Math.max(...bd.cargos.map((c) => c.ordem)) + 1,
        escopos: ['ponto:bater'],
      };
      bd.cargos.push(novo);
      return { ...novo, membros: 0 };
    },
  ],
  [
    'PATCH',
    /^\/api\/cargos\/(\d+)$/,
    ({ bd, eu, corpo, p }) => {
      if (corpo.nome != null) exigir(bd, eu, 'cargos:editar');
      if (corpo.escopos) exigir(bd, eu, 'cargos:permissoes');
      const c = achar(bd.cargos, p[0]);
      const total = bd.membros.filter((m) => m.cargo_id === c.id).length;
      if (corpo.nome != null) {
        const nome = texto(corpo.nome);
        const repetido = bd.cargos.some(
          (x) => x !== c && x.nome.toLowerCase() === nome.toLowerCase(),
        );
        if (nome.length < 2 || nome.length > 40 || repetido)
          throw erro(422, 'VALIDACAO', 'Corrija os campos marcados.', {
            nome: repetido
              ? 'Já existe um cargo com esse nome.'
              : 'O nome precisa ter de 2 a 40 letras.',
          });
        c.nome = nome;
      }
      if (!corpo.escopos) return { ...c, membros: total };
      const novos = (Array.isArray(corpo.escopos) ? corpo.escopos : []).filter((e) =>
        TODOS.includes(e),
      );
      if (c.ordem === 1 && !novos.includes('cargos:permissoes'))
        throw erro(
          409,
          'CONFLITO',
          'O primeiro cargo da casa não pode perder a permissão de mudar permissões.',
        );
      c.escopos = novos;
      return { ...c, membros: bd.membros.filter((m) => m.cargo_id === c.id).length };
    },
  ],

  [
    'PUT',
    /^\/api\/cargos\/ordem$/,
    ({ bd, eu, corpo }) => {
      exigir(bd, eu, 'cargos:ordenar');
      corpo.ids.forEach((id, i) => {
        achar(bd.cargos, id).ordem = i + 1;
      });
      return null;
    },
  ],
  [
    'PUT',
    /^\/api\/cargos\/(\d+)\/membros\/ordem$/,
    ({ bd, eu, corpo, p }) => {
      exigir(bd, eu, 'cargos:ordenar');
      const doCargo = bd.membros.filter((m) => m.cargo_id === achar(bd.cargos, p[0]).id);
      corpo.ids.forEach((id, i) => {
        achar(doCargo, id).posicao = i + 1;
      });
      return null;
    },
  ],
  [
    'DELETE',
    /^\/api\/cargos\/(\d+)$/,
    ({ bd, eu, p }) => {
      exigir(bd, eu, 'cargos:apagar');
      const c = achar(bd.cargos, p[0]);
      if (bd.membros.some((m) => m.cargo_id === c.id))
        throw erro(409, 'CONFLITO', 'Ainda há membros neste cargo. Mude o cargo deles antes.');
      bd.cargos.splice(bd.cargos.indexOf(c), 1);
      return null;
    },
  ],
  [
    'POST',
    /^\/api\/membros\/(\d+)\/senha$/,
    ({ bd, eu, p }) => {
      exigir(bd, eu, 'membros:resetar_senha');
      return { usuario: achar(bd.membros, p[0]).usuario, senha_provisoria: 'exemplo-de-senha' };
    },
  ],

  [
    'GET',
    /^\/api\/formularios$/,
    ({ bd, eu, busca }) => {
      if (!busca.todos) return { itens: bd.formularios.filter((f) => f.ativo) };
      exigirAlgum(
        bd,
        eu,
        'formularios:criar',
        'formularios:editar',
        'formularios:publicar',
        'formularios:apagar',
      );
      return { itens: bd.formularios };
    },
  ],
  [
    'POST',
    /^\/api\/formularios$/,
    ({ bd, eu, corpo }) => {
      exigir(bd, eu, 'formularios:criar');
      const dados = validarFormulario(corpo);
      const novo = { id: codigoDoTitulo(bd, dados.titulo), ...dados };
      bd.formularios.push(novo);
      return novo;
    },
  ],
  [
    'PATCH',
    /^\/api\/formularios\/([a-z0-9-]+)$/,
    ({ bd, eu, corpo, p }) => {
      exigir(bd, eu, 'formularios:editar');
      return Object.assign(achar(bd.formularios, p[0]), validarFormulario(corpo));
    },
  ],
  [
    'DELETE',
    /^\/api\/formularios\/([a-z0-9-]+)$/,
    ({ bd, eu, p }) => {
      exigir(bd, eu, 'formularios:apagar');
      bd.formularios.splice(bd.formularios.indexOf(achar(bd.formularios, p[0])), 1);
      return null;
    },
  ],
  [
    'POST',
    /^\/api\/formularios\/([a-z0-9-]+)\/respostas$/,
    ({ bd, corpo, p }) => {
      const form = bd.formularios.find((f) => f.id === p[0] && f.ativo);
      if (!form) throw erro(404, 'NAO_ENCONTRADO', 'Este formulário não está aberto.');
      const campos = {};
      const recebidas = corpo.respostas || {};
      for (const c of form.campos) {
        const v = texto(recebidas[c.id]);
        if (c.obrigatorio && !v) campos[c.id] = 'Preencha este campo.';
        else if (c.max && v.length > c.max) campos[c.id] = `Use no máximo ${c.max} letras.`;
        else if (c.opcoes && v && !c.opcoes.includes(v)) campos[c.id] = 'Escolha uma das opções.';
      }
      if (Object.keys(campos).length)
        throw erro(422, 'VALIDACAO', 'Corrija os campos marcados.', campos);
      const nova = {
        id: bd.proximo++,
        formulario_id: form.id,
        formulario_titulo: form.titulo,
        enviada_em: iso(Date.now()),
        status: 'pendente',
        campos: form.campos
          .filter((c) => texto(recebidas[c.id]))
          .map((c) => ({ rotulo: c.rotulo, valor: texto(recebidas[c.id]) })),
      };
      bd.respostas.push(nova);
      return { id: nova.id, status: nova.status };
    },
  ],
  [
    'GET',
    /^\/api\/respostas$/,
    ({ bd, eu, busca }) => {
      exigir(bd, eu, 'formularios:avaliar');
      const status = busca.status || 'pendente';
      return {
        itens: bd.respostas
          .filter((r) => r.status === status)
          .sort((a, b) => b.enviada_em.localeCompare(a.enviada_em)),
      };
    },
  ],
  [
    'PATCH',
    /^\/api\/respostas\/(\d+)$/,
    ({ bd, eu, corpo, p }) => {
      exigir(bd, eu, 'formularios:avaliar');
      if (!['pendente', 'aprovada', 'recusada'].includes(corpo.status))
        throw erro(422, 'VALIDACAO', 'Situação inválida.', {
          status: 'Use pendente, aprovada ou recusada.',
        });
      return Object.assign(achar(bd.respostas, p[0]), { status: corpo.status });
    },
  ],

  [
    'GET',
    /^\/api\/estrategias$/,
    ({ bd, eu }) => {
      exigir(bd, eu);
      return {
        itens: bd.estrategias
          .filter((e) => veEstrategia(bd, eu, e))
          .sort((a, b) => b.criada_em.localeCompare(a.criada_em))
          .map((e) => estrategiaPublica(bd, eu, e, false)),
      };
    },
  ],
  [
    'GET',
    /^\/api\/estrategias\/(\d+)$/,
    ({ bd, eu, p }) => {
      exigir(bd, eu);
      return estrategiaPublica(bd, eu, acharEstrategia(bd, eu, p[0]));
    },
  ],
  [
    'POST',
    /^\/api\/estrategias$/,
    ({ bd, eu, corpo }) => {
      exigir(bd, eu, 'estrategias:criar');
      const agora = iso(Date.now());
      const nova = {
        id: bd.proximo++,
        autor_id: eu.id,
        criada_em: agora,
        atualizada_em: agora,
        versao: 1,
        ...validarEstrategia(corpo),
      };
      bd.estrategias.push(nova);
      return estrategiaPublica(bd, eu, nova);
    },
  ],
  [
    'PATCH',
    /^\/api\/estrategias\/(\d+)$/,
    ({ bd, eu, corpo, p }) => {
      exigirAlgum(bd, eu, 'estrategias:criar', 'estrategias:moderar');
      const e = acharEstrategia(bd, eu, p[0], true);
      if (e.versao !== corpo.versao)
        throw erro(409, 'CONFLITO', 'Outra pessoa salvou esta estratégia enquanto você editava.');
      const dados = validarEstrategia(corpo);
      if (!dados.publico.length && e.autor_id !== eu.id)
        throw erro(409, 'CONFLITO', 'Só o autor pode transformar a estratégia em rascunho.');
      Object.assign(e, dados, { versao: e.versao + 1, atualizada_em: iso(Date.now()) });
      return estrategiaPublica(bd, eu, e);
    },
  ],
  [
    'DELETE',
    /^\/api\/estrategias\/(\d+)$/,
    ({ bd, eu, p }) => {
      exigirAlgum(bd, eu, 'estrategias:criar', 'estrategias:moderar');
      bd.estrategias.splice(bd.estrategias.indexOf(acharEstrategia(bd, eu, p[0], true)), 1);
      return null;
    },
  ],

  [
    'GET',
    /^\/api\/ponto\/atual$/,
    ({ bd, eu }) => {
      exigir(bd, eu, 'ponto:bater');
      const aberto = bd.pontos.find((x) => x.membro_id === eu.id && !x.saida);
      return { aberto: aberto ? { id: aberto.id, entrada: aberto.entrada } : null };
    },
  ],
  [
    'POST',
    /^\/api\/ponto\/entrada$/,
    ({ bd, eu }) => {
      exigir(bd, eu, 'ponto:bater');
      if (emServico(bd, eu)) throw erro(409, 'CONFLITO', 'Você já está em serviço.');
      const novo = { id: bd.proximo++, membro_id: eu.id, entrada: iso(Date.now()), saida: null };
      bd.pontos.push(novo);
      return { id: novo.id, entrada: novo.entrada };
    },
  ],
  [
    'POST',
    /^\/api\/ponto\/saida$/,
    ({ bd, eu }) => {
      exigir(bd, eu, 'ponto:bater');
      const aberto = bd.pontos.find((x) => x.membro_id === eu.id && !x.saida);
      if (!aberto) throw erro(409, 'CONFLITO', 'Você não está em serviço.');
      aberto.saida = iso(Date.now());
      return {
        id: aberto.id,
        entrada: aberto.entrada,
        saida: aberto.saida,
        minutos: minutosDe(aberto),
      };
    },
  ],
  [
    'GET',
    /^\/api\/ponto$/,
    ({ bd, eu, busca }) => {
      exigir(bd, eu, 'ponto:bater');
      const de = busca.membro_id || String(eu.id);
      if (de !== String(eu.id)) exigir(bd, eu, 'ponto:ver_todos');
      const itens = bd.pontos
        .filter((x) => de === 'todos' || String(x.membro_id) === de)
        .filter((x) => !busca.de || x.entrada >= busca.de)
        .filter((x) => !busca.ate || x.entrada <= busca.ate)
        .sort((a, b) => b.entrada.localeCompare(a.entrada))
        .slice(0, busca.de || busca.ate ? 200 : 40)
        .map((x) => {
          const m = bd.membros.find((y) => y.id === x.membro_id);
          return {
            id: x.id,
            membro: { id: m.id, nome: m.nome },
            entrada: x.entrada,
            saida: x.saida,
            minutos: minutosDe(x),
          };
        });
      return { itens };
    },
  ],

  [
    'GET',
    /^\/api\/painel\/membros$/,
    ({ bd, eu }) => {
      exigir(bd, eu, 'membros:ver');
      return {
        itens: listaDeMembros(bd).map((m) =>
          membroDoPainel(
            bd,
            bd.membros.find((x) => x.id === m.id),
          ),
        ),
      };
    },
  ],
  [
    'PATCH',
    /^\/api\/membros\/(\d+)\/dados$/,
    ({ bd, eu, corpo, p }) => {
      exigir(bd, eu, 'membros:editar_dados');
      const m = achar(bd.membros, p[0]);
      if (corpo.nome) m.nome = texto(corpo.nome);
      if (corpo.usuario) m.usuario = texto(corpo.usuario).toLowerCase();
      m.discord = corpo.limpar_discord ? null : texto(corpo.discord) || m.discord;
      anotar(bd, eu, 'membro.dados', m.nome);
      return membroPublico(bd, m);
    },
  ],
  [
    'PATCH',
    /^\/api\/membros\/(\d+)\/nota$/,
    ({ bd, eu, corpo, p }) => {
      exigir(bd, eu, 'membros:notas');
      const m = achar(bd.membros, p[0]);
      m.observacao = texto(corpo.observacao) || null;
      anotar(bd, eu, 'membro.nota', m.nome);
      return { id: m.id, observacao: m.observacao };
    },
  ],
  [
    'PATCH',
    /^\/api\/membros\/(\d+)\/exercito$/,
    ({ bd, eu, corpo, p }) => {
      exigir(bd, eu, 'membros:editar_grupo');
      const m = achar(bd.membros, p[0]);
      m.exercito = corpo.exercito || null;
      anotar(bd, eu, 'membro.grupo', m.nome, m.exercito);
      return membroPublico(bd, m);
    },
  ],
  [
    'POST',
    /^\/api\/membros\/(\d+)\/sessoes\/encerrar$/,
    ({ bd, eu, p }) => {
      exigir(bd, eu, 'sessoes:encerrar');
      anotar(bd, eu, 'membro.sessoes', achar(bd.membros, p[0]).nome);
      return null;
    },
  ],
  [
    'GET',
    /^\/api\/painel\/desligados$/,
    ({ bd, eu }) => {
      exigir(bd, eu, 'membros:reativar');
      return {
        itens: (bd.desligados || []).map((m) => {
          const c = bd.cargos.find((x) => x.id === m.cargo_id) || bd.cargos.at(-1);
          return {
            id: m.id,
            nome: m.nome,
            usuario: m.usuario,
            cargo: { id: c.id, nome: c.nome, ordem: c.ordem },
            exercito: m.exercito || null,
            desligado_em: m.desligado_em,
          };
        }),
      };
    },
  ],
  [
    'POST',
    /^\/api\/membros\/(\d+)\/reativar$/,
    ({ bd, eu, corpo, p }) => {
      exigir(bd, eu, 'membros:reativar');
      bd.desligados ||= [];
      const i = bd.desligados.findIndex((m) => String(m.id) === p[0]);
      if (i < 0) throw erro(404, 'NAO_ENCONTRADO', 'Esse membro não está na lista de desligados.');
      const antigo = bd.desligados.splice(i, 1)[0];
      const novo = {
        ...antigo,
        cargo_id: Number(corpo.cargo_id),
        desde: iso(Date.now()),
        origem: 'cadastro_admin',
      };
      bd.membros.push(novo);
      anotar(bd, eu, 'membro.reativar', novo.nome);
      return membroPublico(bd, novo);
    },
  ],
  [
    'POST',
    /^\/api\/acesso\/pedidos\/(\d+)\/liberar$/,
    ({ bd, eu, corpo, p }) => {
      exigir(bd, eu, 'pedidos:liberar');
      const pedido = achar(bd.pedidos, p[0]);
      if (pedido.status !== 'pendente')
        throw erro(409, 'CONFLITO', 'Esse pedido já foi analisado.');
      const novo = {
        id: bd.proximo++,
        nome: pedido.nome_rp,
        usuario:
          pedido.nome_rp
            .toLowerCase()
            .replace(/[^a-z0-9.-]/g, '')
            .slice(0, 30) || `membro${bd.proximo}`,
        cargo_id: Number(corpo.cargo_id) || bd.cargos.at(-1).id,
        desde: iso(Date.now()),
        exercito: pedido.exercito,
        discord: pedido.discord,
        origem: 'pedido_acesso',
      };
      bd.membros.push(novo);
      pedido.status = 'aprovado';
      pedido.analisado_em = iso(Date.now());
      pedido.membro_id = novo.id;
      anotar(bd, eu, 'pedido.liberar', pedido.nome_rp);
      return membroPublico(bd, novo);
    },
  ],
  [
    'POST',
    /^\/api\/acesso\/pedidos\/(\d+)\/recusar$/,
    ({ bd, eu, corpo, p }) => {
      exigir(bd, eu, 'pedidos:recusar');
      const pedido = achar(bd.pedidos, p[0]);
      if (pedido.status !== 'pendente')
        throw erro(409, 'CONFLITO', 'Esse pedido já foi analisado.');
      pedido.status = 'recusado';
      pedido.analisado_em = iso(Date.now());
      pedido.motivo_recusa = texto(corpo.motivo) || null;
      anotar(bd, eu, 'pedido.recusar', pedido.nome_rp, pedido.motivo_recusa);
      return pedido;
    },
  ],
  [
    'POST',
    /^\/api\/cargos\/(\d+)\/duplicar$/,
    ({ bd, eu, p }) => {
      exigir(bd, eu, 'cargos:criar');
      const origem = achar(bd.cargos, p[0]);
      const novo = {
        id: bd.proximo++,
        nome: `${origem.nome} (cópia)`.slice(0, 40),
        ordem: Math.max(...bd.cargos.map((c) => c.ordem)) + 1,
        escopos: origem.escopos.filter((e) => escoposDe(bd, eu).includes(e)),
      };
      if (!novo.escopos.includes('ponto:bater')) novo.escopos.unshift('ponto:bater');
      bd.cargos.push(novo);
      anotar(bd, eu, 'cargo.duplicar', origem.nome, novo.nome);
      return { ...novo, membros: 0 };
    },
  ],
  [
    'GET',
    /^\/api\/ponto\/relatorio$/,
    ({ bd, eu, busca }) => {
      exigir(bd, eu, 'ponto:relatorio');
      const por = new Map();
      let minutos = 0;
      for (const p of bd.pontos) {
        if (busca.de && p.entrada < busca.de) continue;
        if (busca.ate && p.entrada > busca.ate) continue;
        const m = bd.membros.find((x) => x.id === p.membro_id);
        if (!m) continue;
        const linha = por.get(m.id) || {
          membro_id: m.id,
          nome: m.nome,
          cargo: cargoDe(bd, m).nome,
          grupo: m.exercito || null,
          minutos: 0,
          registros: 0,
        };
        linha.minutos += minutosDe(p);
        linha.registros += 1;
        minutos += minutosDe(p);
        por.set(m.id, linha);
      }
      return {
        de: busca.de || null,
        ate: busca.ate || null,
        minutos,
        itens: [...por.values()].sort((a, b) => b.minutos - a.minutos),
      };
    },
  ],
  [
    'POST',
    /^\/api\/ponto\/(\d+)\/encerrar$/,
    ({ bd, eu, p }) => {
      exigir(bd, eu, 'ponto:encerrar');
      const ponto = achar(bd.pontos, p[0]);
      if (ponto.saida) throw erro(409, 'CONFLITO', 'Esse serviço já foi encerrado.');
      ponto.saida = iso(Date.now());
      const m = bd.membros.find((x) => x.id === ponto.membro_id);
      anotar(bd, eu, 'ponto.encerrar', m?.nome || 'membro');
      return {
        id: ponto.id,
        entrada: ponto.entrada,
        saida: ponto.saida,
        minutos: minutosDe(ponto),
      };
    },
  ],
  [
    'PATCH',
    /^\/api\/ponto\/(\d+)$/,
    ({ bd, eu, corpo, p }) => {
      exigir(bd, eu, 'ponto:corrigir');
      const ponto = achar(bd.pontos, p[0]);
      ponto.entrada = corpo.entrada;
      ponto.saida = corpo.saida || null;
      const m = bd.membros.find((x) => x.id === ponto.membro_id);
      anotar(bd, eu, 'ponto.corrigir', m?.nome || 'membro');
      return {
        id: ponto.id,
        membro: { id: m.id, nome: m.nome },
        entrada: ponto.entrada,
        saida: ponto.saida,
        minutos: minutosDe(ponto),
      };
    },
  ],
  [
    'POST',
    /^\/api\/formularios\/([a-z0-9-]+)\/duplicar$/,
    ({ bd, eu, p }) => {
      exigir(bd, eu, 'formularios:criar');
      const original = achar(bd.formularios, p[0]);
      const novo = {
        ...structuredClone(original),
        id: codigoDoTitulo(bd, `${original.titulo} (cópia)`),
        titulo: `${original.titulo} (cópia)`.slice(0, 80),
        ativo: false,
      };
      bd.formularios.push(novo);
      return novo;
    },
  ],
  [
    'PATCH',
    /^\/api\/formularios\/([a-z0-9-]+)\/situacao$/,
    ({ bd, eu, corpo, p }) => {
      exigir(bd, eu, 'formularios:publicar');
      const f = achar(bd.formularios, p[0]);
      f.ativo = Boolean(corpo.ativo);
      return f;
    },
  ],
  [
    'GET',
    /^\/api\/respostas\/exportar$/,
    ({ bd, eu }) => {
      exigir(bd, eu, 'formularios:exportar');
      return { itens: [...bd.respostas].sort((a, b) => b.enviada_em.localeCompare(a.enviada_em)) };
    },
  ],
  [
    'GET',
    /^\/api\/painel\/auditoria$/,
    ({ bd, eu }) => {
      exigir(bd, eu, 'auditoria:ver');
      return { itens: bd.auditoria || [] };
    },
  ],
  [
    'GET',
    /^\/api\/painel\/resumo$/,
    ({ bd, eu }) => {
      exigir(bd, eu);
      const agora = Date.now();
      const hoje = inicioDoDia(agora);
      const servico_por_dia = [];
      for (let d = 6; d >= 0; d--) {
        const ini = hoje - d * DIA;
        const doDia = bd.pontos.filter((x) => {
          const t = Date.parse(x.entrada);
          return t >= ini && t < ini + DIA;
        });
        servico_por_dia.push({
          dia: iso(ini),
          minutos: doDia.reduce((s, x) => s + minutosDe(x), 0),
          membros: new Set(doDia.map((x) => x.membro_id)).size,
        });
      }
      const membros_por_semana = [];
      for (let s = 7; s >= 0; s--) {
        const fim = hoje + DIA - s * 7 * DIA;
        membros_por_semana.push({
          ate: iso(fim - 1),
          total: bd.membros.filter((m) => Date.parse(m.desde) < fim).length,
        });
      }
      const pode = escoposDe(bd, eu);
      return {
        membros: bd.membros.length,
        em_servico: bd.pontos
          .filter((x) => !x.saida)
          .map((x) => {
            const m = bd.membros.find((y) => y.id === x.membro_id);
            return { id: m.id, nome: m.nome, cargo: cargoDe(bd, m).nome, entrada: x.entrada };
          })
          .sort((a, b) => a.entrada.localeCompare(b.entrada)),
        minutos_semana: servico_por_dia.reduce((s, d) => s + d.minutos, 0),
        respostas_pendentes: pode.includes('formularios:avaliar')
          ? bd.respostas.filter((r) => r.status === 'pendente').length
          : null,
        pedidos_pendentes: pode.includes('pedidos:ver')
          ? (bd.pedidos || []).filter((p) => p.status === 'pendente').length
          : null,
        sem_grupo: pode.includes('membros:ver')
          ? bd.membros.filter((m) => !m.exercito).length
          : null,
        servico_longo: pode.includes('ponto:ver_todos')
          ? bd.pontos.filter((x) => !x.saida && Date.now() - Date.parse(x.entrada) > 8 * HORA)
              .length
          : null,
        servico_por_dia,
        membros_por_cargo: [...bd.cargos]
          .sort((a, b) => a.ordem - b.ordem)
          .map((c) => ({
            cargo: c.nome,
            total: bd.membros.filter((m) => m.cargo_id === c.id).length,
          })),
        membros_por_grupo: [
          ['targaryen', 'Targaryen'],
          ['mantos_dourados', 'Mantos Dourados'],
          ['mantos_brancos', 'Mantos Brancos'],
          ['nobres', 'Nobres'],
        ].map(([id, nome]) => ({
          cargo: nome,
          total: bd.membros.filter((m) => m.exercito === id).length,
        })),
        membros_por_semana,
      };
    },
  ],
];

export async function responder(metodo, caminho, corpo, busca) {
  await new Promise((ok) => setTimeout(ok, 160)); // imita a espera da rede
  const bd = carregar();
  for (const [m, padrao, fazer] of ROTAS) {
    if (m !== metodo) continue;
    const partes = caminho.match(padrao);
    if (!partes) continue;
    const saida = fazer({
      bd,
      corpo: corpo || {},
      busca: busca || {},
      p: partes.slice(1),
      eu: quemSou(bd),
    });
    salvar(bd);
    return saida == null ? null : JSON.parse(JSON.stringify(saida));
  }
  throw erro(404, 'NAO_ENCONTRADO', 'Endereço não encontrado.');
}
