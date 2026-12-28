// Painel dos membros: visão geral, ponto, membros, cargos, formulários, notícias e estratégias.
// O menu e os botões seguem as permissões (escopos) do cargo de quem entrou.
// Esconder na tela é só conforto: quem decide de verdade é o servidor.
import { api, ErroApi, mensagemDeErro } from './api.js';
import { arrastavel, pegador } from './arrastar.js';
import {
  h,
  icone,
  carregar,
  recado,
  avisoDemo,
  sessaoAtual,
  data,
  dataCurta,
  hora,
  diaDaSemana,
  duracao,
  duracaoCurta,
  numero,
  vazio as dormindo,
} from './comum.js';
import { config } from './config.js';
import {
  escopos as catalogoDeEscopos,
  exercitos,
  gruposDeEscopos,
  iconesDeFormulario,
  nomeDoExercito,
  recrutas,
  tiposDePergunta,
} from './conteudo.js';
import { vistaEstrategias } from './estrategias.js';
import { colunas, linha, barras, verEmTabela } from './graficos.js';

// segurar: a tela aberta responde se há algo sem salvar, para não perder ao trocar de tela.
const estado = { sessao: null, aoSair: [], segurar: null };
const pode = (escopo) => estado.sessao.escopos.includes(escopo);
const podeAlgum = (...escopos) => escopos.some(pode);
// O servidor recusa mexer em quem está acima na hierarquia; aqui só se esconde o botão.
const alcanca = (cargo) => cargo.ordem >= estado.sessao.membro.cargo.ordem;
const FORMULARIOS_DA_CASA = [
  'formularios:criar',
  'formularios:editar',
  'formularios:publicar',
  'formularios:apagar',
];
const CARGOS_DA_CASA = [
  'cargos:criar',
  'cargos:editar',
  'cargos:permissoes',
  'cargos:ordenar',
  'cargos:apagar',
];
const NOTICIAS_DA_CASA = ['noticias:criar', 'noticias:editar', 'noticias:apagar'];

const VISTAS = [
  { id: 'visao', rotulo: 'Visão geral', icone: 'grafico', grupo: 'Casa', desenhar: vistaVisao },
  {
    id: 'ponto',
    rotulo: 'Ponto',
    icone: 'ampulheta',
    grupo: 'Casa',
    escopo: 'ponto:bater',
    desenhar: vistaPonto,
  },
  {
    id: 'relatorio',
    rotulo: 'Relatório de serviço',
    icone: 'grafico',
    grupo: 'Casa',
    escopo: 'ponto:relatorio',
    desenhar: vistaRelatorio,
  },
  { id: 'membros', rotulo: 'Membros', icone: 'pessoas', grupo: 'Pessoas', desenhar: vistaMembros },
  {
    id: 'desligados',
    rotulo: 'Desligados',
    icone: 'pessoas',
    grupo: 'Pessoas',
    escopo: 'membros:reativar',
    desenhar: vistaDesligados,
  },
  {
    id: 'pedidos',
    rotulo: 'Pedidos de acesso',
    icone: 'pergaminho',
    grupo: 'Pessoas',
    escopo: 'pedidos:ver',
    desenhar: vistaPedidos,
  },
  {
    id: 'cargos',
    rotulo: 'Cargos e papéis',
    icone: 'chave',
    grupo: 'Cargos',
    escopo: CARGOS_DA_CASA,
    desenhar: vistaCargos,
  },
  {
    id: 'estrategias',
    rotulo: 'Estratégias',
    icone: 'mapa',
    grupo: 'Conteúdo',
    desenhar: abrirEstrategias,
  },
  {
    id: 'formularios',
    rotulo: 'Montar formulários',
    icone: 'pena',
    grupo: 'Conteúdo',
    escopo: FORMULARIOS_DA_CASA,
    desenhar: vistaFormularios,
  },
  {
    id: 'respostas',
    rotulo: 'Formulários recebidos',
    icone: 'caixa',
    grupo: 'Conteúdo',
    escopo: 'formularios:avaliar',
    desenhar: vistaRespostas,
  },
  {
    id: 'noticias',
    rotulo: 'Notícias',
    icone: 'pergaminho',
    grupo: 'Conteúdo',
    escopo: NOTICIAS_DA_CASA,
    desenhar: vistaNoticias,
  },
  {
    id: 'auditoria',
    rotulo: 'Auditoria',
    icone: 'olho',
    grupo: 'Casa',
    escopo: 'auditoria:ver',
    desenhar: vistaAuditoria,
  },
];

const NOMES_DE_ACAO = {
  'membro.cadastrar': 'Cadastrou membro',
  'membro.senha': 'Gerou senha',
  'membro.cargo': 'Mudou cargo',
  'membro.desligar': 'Desligou membro',
  'membro.dados': 'Corrigiu dados',
  'membro.nota': 'Atualizou nota',
  'membro.reativar': 'Reativou membro',
  'membro.sessoes': 'Encerrou sessões',
  'membro.grupo': 'Mudou grupo',
  'pedido.liberar': 'Liberou pedido',
  'pedido.recusar': 'Recusou pedido',
  'cargo.criar': 'Criou cargo',
  'cargo.renomear': 'Renomeou cargo',
  'cargo.permissoes': 'Mudou permissões',
  'cargo.apagar': 'Apagou cargo',
  'cargo.duplicar': 'Duplicou cargo',
  'ponto.encerrar': 'Encerrou serviço',
  'ponto.corrigir': 'Corrigiu ponto',
  'formulario.criar': 'Criou formulário',
  'formulario.duplicar': 'Duplicou formulário',
  'formulario.editar': 'Editou formulário',
  'formulario.publicar': 'Abriu formulário',
  'formulario.fechar': 'Fechou formulário',
  'formulario.apagar': 'Apagou formulário',
  'formulario.avaliar': 'Avaliou formulário',
  'noticia.criar': 'Publicou notícia',
  'noticia.editar': 'Corrigiu notícia',
  'noticia.apagar': 'Apagou notícia',
};

// ---------- Peças ----------
let torradas;
function avisar(texto, tipo = 'ok') {
  const item = recado(texto, tipo);
  torradas.append(item);
  setTimeout(() => item.remove(), 6000);
  return item;
}

function janela(titulo, montar) {
  const id = `j-${Date.now()}`;
  const d = h('dialog', { 'aria-labelledby': id });
  const fechar = () => d.close();
  d.append(
    h(
      'div',
      { class: 'janela' },
      h(
        'div',
        { class: 'janela__topo' },
        h('h2', { id }, titulo),
        h(
          'button',
          { class: 'botao-icone', type: 'button', 'aria-label': 'Fechar', onclick: fechar },
          icone('fechar'),
        ),
      ),
      montar(fechar),
    ),
  );
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}

function confirmar(titulo, texto, rotulo) {
  return new Promise((resolver) => {
    let sim = false;
    const d = janela(titulo, (fechar) => [
      h('p', {}, texto),
      h(
        'div',
        { class: 'janela__acoes' },
        h('button', { class: 'botao botao--quieto', type: 'button', onclick: fechar }, 'Cancelar'),
        h(
          'button',
          {
            class: 'botao',
            type: 'button',
            onclick: () => {
              sim = true;
              fechar();
            },
          },
          rotulo,
        ),
      ),
    ]);
    d.addEventListener('close', () => resolver(sim));
  });
}

function campo(id, rotulo, entrada, ajuda) {
  entrada.id = id;
  entrada.setAttribute('aria-describedby', `${id}-erro`);
  return h(
    'div',
    { class: 'campo' },
    h('label', { for: id }, rotulo),
    entrada,
    ajuda ? h('p', { class: 'ajuda' }, ajuda) : null,
    h('p', { class: 'erro', id: `${id}-erro` }),
  );
}

function formularioDeJanela({
  campos,
  rotulo,
  enviar,
  fechar,
  cancelar = fechar,
  rotuloCancelar = 'Cancelar',
}) {
  const retorno = h('div', { 'aria-live': 'polite' });
  const botao = h('button', { class: 'botao', type: 'submit' }, rotulo);
  const form = h(
    'form',
    { class: 'janela__form', novalidate: true },
    campos,
    retorno,
    h(
      'div',
      { class: 'janela__acoes' },
      h(
        'button',
        { class: 'botao botao--quieto', type: 'button', onclick: cancelar },
        rotuloCancelar,
      ),
      botao,
    ),
  );
  form.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    if (botao.disabled) return;
    retorno.replaceChildren();
    for (const caixa of form.querySelectorAll('.erro')) caixa.replaceChildren();
    for (const el of form.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
    botao.disabled = true;
    botao.textContent = 'Salvando…';
    try {
      await enviar(form);
      fechar();
    } catch (falha) {
      const porCampo =
        falha instanceof ErroApi && falha.status === 422 ? Object.entries(falha.campos) : [];
      let primeiro = null;
      for (const [nome, msg] of porCampo) {
        const el = form.elements[nome];
        if (!el) continue;
        el.setAttribute('aria-invalid', 'true');
        document
          .getElementById(`${el.id}-erro`)
          ?.replaceChildren(icone('alerta'), h('span', {}, msg));
        primeiro ||= el;
      }
      if (primeiro) primeiro.focus();
      else retorno.replaceChildren(recado(mensagemDeErro(falha), 'erro'));
      botao.disabled = false;
      botao.textContent = rotulo;
    }
  });
  return form;
}

function formularioDeSenha({ provisoria, ...resto }) {
  const senha = (nome, preenchimento) =>
    h('input', {
      type: 'password',
      name: nome,
      autocomplete: preenchimento,
      maxlength: '128',
      required: true,
    });
  return formularioDeJanela({
    ...resto,
    rotulo: 'Trocar senha',
    campos: [
      campo(
        's-atual',
        provisoria ? 'Senha provisória' : 'Senha atual',
        senha('senha_atual', 'current-password'),
      ),
      campo(
        's-nova',
        'Senha nova',
        senha('senha_nova', 'new-password'),
        'Pelo menos 10 caracteres. Não use a mesma de outro site.',
      ),
      campo('s-repete', 'Repita a senha nova', senha('repete', 'new-password')),
    ],
    enviar: async (form) => {
      const e = form.elements;
      if (e.senha_nova.value !== e.repete.value)
        throw new ErroApi(422, 'VALIDACAO', '', { repete: 'As duas senhas estão diferentes.' });
      await api('/api/sessao/senha', {
        metodo: 'POST',
        corpo: { senha_atual: e.senha_atual.value, senha_nova: e.senha_nova.value },
      });
    },
  });
}

function mostrarSenhaProvisoria(membro, usuario) {
  const textoDeAcesso = `Usuário: ${usuario}\nSenha provisória: ${membro.senha_provisoria}`;
  janela(`Acesso de ${membro.nome}`, (fechar) => [
    h('p', {}, 'Passe estes dados para a pessoa. Ao entrar com eles, o site pede uma senha nova.'),
    h(
      'dl',
      { class: 'acesso' },
      h('div', {}, h('dt', {}, 'Usuário'), h('dd', {}, usuario)),
      h('div', {}, h('dt', {}, 'Senha provisória'), h('dd', {}, membro.senha_provisoria)),
    ),
    recado('Copie agora: esta senha não aparece de novo.'),
    h(
      'div',
      { class: 'janela__acoes' },
      h('button', { class: 'botao botao--quieto', type: 'button', onclick: fechar }, 'Fechar'),
      h(
        'button',
        {
          class: 'botao',
          type: 'button',
          onclick: async (e) => {
            try {
              await navigator.clipboard.writeText(textoDeAcesso);
              e.target.textContent = 'Copiado';
            } catch {
              e.target.textContent = 'Não deu: selecione e copie';
            }
          },
        },
        'Copiar',
      ),
    ),
  ]);
}

function cabecalho(titulo, descricao, acao) {
  return h(
    'header',
    { class: 'vista__topo' },
    h('div', {}, h('h1', {}, titulo), descricao ? h('p', {}, descricao) : null),
    acao,
  );
}

function quadro(titulo, sub, ...filhos) {
  return h(
    'section',
    { class: 'quadro' },
    h('h2', {}, titulo),
    sub ? h('p', { class: 'quadro__sub' }, sub) : null,
    filhos,
  );
}

function tabela(colunasDaTabela, linhas, vazio) {
  if (!linhas.length) return vazio.nodeType ? vazio : h('p', { class: 'estado' }, vazio);
  return h(
    'table',
    { class: 'tabela tabela--blocos' },
    h(
      'thead',
      {},
      h(
        'tr',
        {},
        colunasDaTabela.map((c) =>
          h('th', { scope: 'col', class: c.direita ? 'direita' : null }, c.nome),
        ),
      ),
    ),
    h(
      'tbody',
      {},
      linhas.map((l) =>
        h(
          'tr',
          {},
          l.map((valor, i) =>
            h(
              'td',
              {
                'data-rotulo': colunasDaTabela[i].nome,
                class:
                  [colunasDaTabela[i].direita ? 'direita' : '', i === 0 ? 'tabela__principal' : '']
                    .join(' ')
                    .trim() || null,
              },
              valor,
            ),
          ),
        ),
      ),
    ),
  );
}

const diaEHora = (isoTexto) => `${dataCurta(isoTexto)} às ${hora(isoTexto)}`;

function baixarCsv(nome, cabeca, linhas) {
  const cel = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
  const texto = `\uFEFF${[cabeca, ...linhas].map((l) => l.map(cel).join(';')).join('\n')}`;
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
  const a = h('a', { href: url, download: nome });
  a.click();
  URL.revokeObjectURL(url);
}

function paraLocal(isoTexto) {
  const d = new Date(isoTexto);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function deLocal(valor) {
  return new Date(valor).toISOString();
}

function inicioDoDiaIso(diasAtras = 0) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - diasAtras);
  return d.toISOString();
}

function vistaPermitida(vista) {
  if (!vista.escopo) return true;
  return Array.isArray(vista.escopo) ? vista.escopo.some(pode) : pode(vista.escopo);
}

// ---------- Visão geral ----------
function vistaVisao(alvo) {
  carregar(
    alvo,
    () => api('/api/painel/resumo'),
    (r) => {
      const graficoServico = h('div', {});
      colunas(graficoServico, {
        descricao: 'Horas de serviço da casa por dia, nos últimos 7 dias.',
        sufixo: ' h',
        itens: r.servico_por_dia.map((d) => ({
          rotulo: diaDaSemana(d.dia),
          valor: d.minutos / 60,
          texto: duracaoCurta(d.minutos),
          detalhe: `${dataCurta(d.dia)}, ${d.membros} ${d.membros === 1 ? 'membro' : 'membros'}`,
        })),
      });
      const graficoFamilia = h('div', {});
      linha(graficoFamilia, {
        descricao: 'Total de membros na família ao fim de cada semana, nas últimas 8 semanas.',
        unidade: ' membros',
        itens: r.membros_por_semana.map((s) => ({
          rotulo: dataCurta(s.ate),
          valor: s.total,
          detalhe: `até ${dataCurta(s.ate)}`,
        })),
      });
      const primeiraSemana = r.membros_por_semana[0]?.total ?? r.membros;
      const chegaram = r.membros - primeiraSemana;
      const pendencias = [
        r.pedidos_pendentes
          ? h(
              'a',
              { class: 'atalho', href: '#/pedidos' },
              `${r.pedidos_pendentes} ${r.pedidos_pendentes === 1 ? 'pedido de acesso' : 'pedidos de acesso'}`,
            )
          : null,
        r.respostas_pendentes
          ? h(
              'a',
              { class: 'atalho', href: '#/respostas' },
              `${r.respostas_pendentes} ${r.respostas_pendentes === 1 ? 'formulário aguardando' : 'formulários aguardando'}`,
            )
          : null,
        r.sem_grupo
          ? h(
              'a',
              { class: 'atalho', href: '#/membros' },
              `${r.sem_grupo} ${r.sem_grupo === 1 ? 'membro sem grupo' : 'membros sem grupo'}`,
            )
          : null,
        r.servico_longo
          ? h(
              'a',
              { class: 'atalho', href: '#/ponto' },
              `${r.servico_longo} ${r.servico_longo === 1 ? 'serviço aberto' : 'serviços abertos'} há mais de 8 horas`,
            )
          : null,
      ].filter(Boolean);

      return [
        cabecalho(
          'Visão geral',
          `Olá, ${estado.sessao.membro.nome}. Isto é o que acontece na casa agora.`,
        ),
        pendencias.length
          ? quadro(
              'Precisa de atenção',
              'Atalhos para o que está parado.',
              h('div', { class: 'atalhos' }, pendencias),
            )
          : null,
        h(
          'dl',
          { class: 'numeros' },
          h(
            'div',
            { class: 'numeros__principal' },
            h('dt', {}, 'Membros na família'),
            h('dd', {}, numero(r.membros)),
          ),
          h(
            'div',
            {},
            h('dt', {}, 'Em serviço agora'),
            h('dd', {}, numero(r.em_servico.length), h('small', {}, `de ${numero(r.membros)}`)),
          ),
          h(
            'div',
            {},
            h('dt', {}, 'Serviço em 7 dias'),
            h('dd', {}, duracaoCurta(r.minutos_semana)),
          ),
          r.respostas_pendentes == null
            ? h('div', {}, h('dt', {}, 'Novos em 8 semanas'), h('dd', {}, numero(chegaram)))
            : h(
                'div',
                {},
                h('dt', {}, 'Formulários aguardando'),
                h('dd', {}, numero(r.respostas_pendentes)),
                r.respostas_pendentes ? h('a', { href: '#/respostas' }, 'Avaliar') : null,
              ),
          r.pedidos_pendentes == null
            ? null
            : h(
                'div',
                {},
                h('dt', {}, 'Pedidos de acesso'),
                h('dd', {}, numero(r.pedidos_pendentes)),
                r.pedidos_pendentes ? h('a', { href: '#/pedidos' }, 'Analisar') : null,
              ),
        ),
        h(
          'div',
          { class: 'dupla dupla--lista' },
          quadro(
            'Em serviço agora',
            null,
            r.em_servico.length
              ? h(
                  'ul',
                  { class: 'lista-servico' },
                  r.em_servico.map((m) =>
                    h(
                      'li',
                      {},
                      h('span', { class: 'brasa' }, m.nome),
                      h('small', {}, m.cargo),
                      h('time', { datetime: m.entrada }, `desde ${hora(m.entrada)}`),
                    ),
                  ),
                )
              : h(
                  'p',
                  { class: 'estado' },
                  'Ninguém em serviço. Quem entrar em serviço aparece aqui.',
                ),
          ),
          quadro(
            'Horas de serviço por dia',
            'Soma de todos os membros, últimos 7 dias',
            graficoServico,
            verEmTabela(
              ['Dia', 'Membros', 'Serviço'],
              r.servico_por_dia.map((d) => [
                `${diaDaSemana(d.dia)}, ${dataCurta(d.dia)}`,
                d.membros,
                duracao(d.minutos),
              ]),
            ),
          ),
        ),
        h(
          'div',
          { class: 'dupla dupla--cargos' },
          quadro(
            'Membros por cargo',
            'Do primeiro cargo ao último',
            barras(r.membros_por_cargo.map((c) => ({ rotulo: c.cargo, valor: c.total }))),
          ),
          quadro(
            'Membros por grupo',
            'Targaryen, Mantos e Nobres',
            barras((r.membros_por_grupo || []).map((c) => ({ rotulo: c.cargo, valor: c.total }))),
          ),
        ),
        quadro(
          'Membros na família',
          'Total ao fim de cada semana, últimas 8 semanas',
          graficoFamilia,
          verEmTabela(
            ['Semana até', 'Membros'],
            r.membros_por_semana.map((s) => [dataCurta(s.ate), s.total]),
          ),
        ),
      ];
    },
  );
}

// ---------- Ponto ----------
function vistaPonto(alvo) {
  const buscar = async () => {
    const [atual, meus, membros] = await Promise.all([
      api('/api/ponto/atual'),
      api('/api/ponto'),
      pode('ponto:ver_todos') ? api('/api/membros') : null,
    ]);
    return { atual, meus, membros };
  };

  carregar(alvo, buscar, ({ atual, meus, membros }) => {
    const aberto = atual.aberto;
    const relogio = h(
      'p',
      { class: 'ponto__relogio', role: 'timer', 'aria-label': 'Tempo em serviço' },
      '00:00:00',
    );
    if (aberto) {
      const inicio = Date.parse(aberto.entrada);
      const bater = () => {
        const seg = Math.max(0, Math.floor((Date.now() - inicio) / 1000));
        relogio.textContent = [Math.floor(seg / 3600), Math.floor(seg / 60) % 60, seg % 60]
          .map((n) => String(n).padStart(2, '0'))
          .join(':');
      };
      bater();
      const relogioId = setInterval(bater, 1000);
      estado.aoSair.push(() => clearInterval(relogioId));
    }

    const botao = h(
      'button',
      { class: aberto ? 'botao botao--fio' : 'botao', type: 'button' },
      icone(aberto ? 'sair' : 'chama'),
      aberto ? 'Sair de serviço' : 'Entrar em serviço',
    );
    botao.addEventListener('click', async () => {
      botao.disabled = true;
      try {
        const r = await api(aberto ? '/api/ponto/saida' : '/api/ponto/entrada', { metodo: 'POST' });
        avisar(
          aberto
            ? `Saída registrada. Você serviu por ${duracao(r.minutos)}.`
            : 'Entrada registrada. Você está em serviço.',
        );
        ir();
      } catch (falha) {
        avisar(mensagemDeErro(falha), 'erro');
        botao.disabled = false;
      }
    });

    const acoesDoRegistro = (p) => {
      const botoes = [];
      if (pode('ponto:encerrar') && !p.saida)
        botoes.push(
          h(
            'button',
            {
              class: 'botao botao--fio botao--menor',
              type: 'button',
              onclick: async () => {
                try {
                  await api(`/api/ponto/${p.id}/encerrar`, { metodo: 'POST' });
                  avisar(`Serviço de ${p.membro.nome} encerrado.`);
                  ir();
                } catch (falha) {
                  avisar(mensagemDeErro(falha), 'erro');
                }
              },
            },
            'Encerrar',
          ),
        );
      if (pode('ponto:corrigir'))
        botoes.push(
          h(
            'button',
            {
              class: 'botao botao--quieto botao--menor',
              type: 'button',
              onclick: () => corrigirPonto(p),
            },
            'Corrigir',
          ),
        );
      return botoes.length ? h('div', { class: 'tabela__acoes' }, botoes) : '—';
    };

    const linhasDe = (itens, comNome) =>
      itens.map((p) => [
        ...(comNome ? [p.membro.nome] : []),
        `${diaDaSemana(p.entrada)}, ${dataCurta(p.entrada)}`,
        hora(p.entrada),
        p.saida ? hora(p.saida) : h('span', { class: 'brasa' }, 'Em serviço'),
        duracao(p.minutos),
        ...(comNome && podeAlgum('ponto:encerrar', 'ponto:corrigir') ? [acoesDoRegistro(p)] : []),
      ]);
    const colunasPonto = [
      { nome: 'Dia' },
      { nome: 'Entrada' },
      { nome: 'Saída' },
      { nome: 'Duração', direita: true },
    ];

    const partes = [
      cabecalho('Ponto', 'Entrou em serviço, bata o ponto. Saiu, bata de novo.'),
      h(
        'section',
        { class: 'quadro' },
        h('h2', {}, 'Seu ponto'),
        h(
          'div',
          { class: 'ponto' },
          h(
            'div',
            { class: 'ponto__estado' },
            h(
              'span',
              { class: aberto ? 'brasa' : 'brasa brasa--apagada' },
              aberto ? `Em serviço desde ${hora(aberto.entrada)}` : 'Fora de serviço',
            ),
            aberto ? relogio : null,
          ),
          botao,
        ),
      ),
      quadro(
        'Seus registros',
        `${duracao(meus.itens.reduce((t, p) => t + p.minutos, 0))} nos registros abaixo`,
        tabela(
          colunasPonto,
          linhasDe(meus.itens, false),
          'Você ainda não bateu ponto. O primeiro registro aparece aqui.',
        ),
      ),
    ];

    if (membros) {
      const corpo = h('div', {});
      const escolha = h(
        'select',
        { id: 'filtro-ponto' },
        h('option', { value: 'todos' }, 'Todos os membros'),
        membros.itens.map((m) => h('option', { value: m.id }, m.nome)),
      );
      const de = h('input', { type: 'date', id: 'ponto-de' });
      const ate = h('input', { type: 'date', id: 'ponto-ate' });
      const listar = () =>
        carregar(
          corpo,
          () =>
            api('/api/ponto', {
              busca: {
                membro_id: escolha.value,
                de: de.value ? new Date(`${de.value}T00:00:00`).toISOString() : null,
                ate: ate.value ? new Date(`${ate.value}T23:59:59`).toISOString() : null,
              },
            }),
          (r) =>
            tabela(
              [
                { nome: 'Membro' },
                ...colunasPonto,
                ...(podeAlgum('ponto:encerrar', 'ponto:corrigir') ? [{ nome: 'Ações' }] : []),
              ],
              linhasDe(r.itens, true),
              'Nenhum registro de ponto para este filtro.',
            ),
        );
      escolha.addEventListener('change', listar);
      de.addEventListener('change', listar);
      ate.addEventListener('change', listar);
      partes.push(
        quadro(
          'Registros da casa',
          'Filtre por pessoa e por dia. Sem data, aparecem os 40 mais recentes.',
          h(
            'div',
            { class: 'ferramentas' },
            h('div', { class: 'campo' }, h('label', { for: 'filtro-ponto' }, 'Membro'), escolha),
            h('div', { class: 'campo' }, h('label', { for: 'ponto-de' }, 'De'), de),
            h('div', { class: 'campo' }, h('label', { for: 'ponto-ate' }, 'Até'), ate),
          ),
          corpo,
        ),
      );
      listar();
    }
    return partes;
  });
}

function corrigirPonto(p) {
  janela(`Corrigir ponto de ${p.membro.nome}`, (fechar) =>
    formularioDeJanela({
      fechar,
      rotulo: 'Salvar correção',
      campos: [
        campo(
          'p-entrada',
          'Entrada',
          h('input', { type: 'datetime-local', name: 'entrada', value: paraLocal(p.entrada) }),
        ),
        campo(
          'p-saida',
          'Saída',
          h('input', {
            type: 'datetime-local',
            name: 'saida',
            value: p.saida ? paraLocal(p.saida) : '',
          }),
          'Deixe em branco para manter o serviço aberto.',
        ),
      ],
      enviar: async (form) => {
        await api(`/api/ponto/${p.id}`, {
          metodo: 'PATCH',
          corpo: {
            entrada: deLocal(form.elements.entrada.value),
            saida: form.elements.saida.value ? deLocal(form.elements.saida.value) : null,
          },
        });
        avisar('Ponto corrigido.');
        ir();
      },
    }),
  );
}

function vistaRelatorio(alvo) {
  const de = h('input', { type: 'date', id: 'rel-de' });
  const ate = h('input', { type: 'date', id: 'rel-ate' });
  const corpo = h('div', {});
  const listar = () =>
    carregar(
      corpo,
      () =>
        api('/api/ponto/relatorio', {
          busca: {
            de: de.value ? new Date(`${de.value}T00:00:00`).toISOString() : inicioDoDiaIso(6),
            ate: ate.value ? new Date(`${ate.value}T23:59:59`).toISOString() : null,
          },
        }),
      (r) => [
        h('p', { class: 'quadro__sub' }, `Total no período: ${duracao(r.minutos)}`),
        tabela(
          [
            { nome: 'Membro' },
            { nome: 'Cargo' },
            { nome: 'Grupo' },
            { nome: 'Registros', direita: true },
            { nome: 'Serviço', direita: true },
          ],
          r.itens.map((i) => [
            i.nome,
            i.cargo,
            nomeDoExercito(i.grupo),
            numero(i.registros),
            duracao(i.minutos),
          ]),
          'Nenhum serviço neste período.',
        ),
        r.itens.length
          ? h(
              'button',
              {
                class: 'botao botao--fio',
                type: 'button',
                onclick: () =>
                  baixarCsv(
                    'relatorio-de-servico.csv',
                    ['Membro', 'Cargo', 'Grupo', 'Registros', 'Minutos'],
                    r.itens.map((i) => [
                      i.nome,
                      i.cargo,
                      nomeDoExercito(i.grupo),
                      i.registros,
                      i.minutos,
                    ]),
                  ),
              },
              'Baixar planilha',
            )
          : null,
      ],
    );
  de.addEventListener('change', listar);
  ate.addEventListener('change', listar);
  alvo.replaceChildren(
    cabecalho(
      'Relatório de serviço',
      'Horas somadas por pessoa. Sem data, valem os últimos 7 dias.',
    ),
    h(
      'section',
      { class: 'quadro' },
      h(
        'div',
        { class: 'ferramentas' },
        h('div', { class: 'campo' }, h('label', { for: 'rel-de' }, 'De'), de),
        h('div', { class: 'campo' }, h('label', { for: 'rel-ate' }, 'Até'), ate),
      ),
      corpo,
    ),
  );
  listar();
}

// ---------- Membros ----------
function vistaMembros(alvo) {
  const fichaId = location.hash.split('/')[2];
  if (fichaId) {
    vistaFicha(alvo, Number(fichaId));
    return;
  }
  carregar(
    alvo,
    async () => {
      const lista = pode('membros:ver') ? '/api/painel/membros' : '/api/membros';
      const [membros, cargos] = await Promise.all([api(lista), api('/api/cargos')]);
      return { membros: membros.itens, cargos: cargos.itens };
    },
    ({ membros, cargos }) => {
      const busca = h('input', { type: 'search', id: 'busca-membro', autocomplete: 'off' });
      const filtro = h(
        'select',
        { id: 'filtro-cargo' },
        h('option', { value: '' }, 'Todos os cargos'),
        cargos.map((c) => h('option', { value: c.id }, c.nome)),
      );
      const grupo = h(
        'select',
        { id: 'filtro-grupo' },
        h('option', { value: '' }, 'Todos os grupos'),
        Object.entries(exercitos).map(([id, nome]) => h('option', { value: id }, nome)),
        h('option', { value: 'sem' }, 'Ainda sem grupo'),
      );
      const servico = h(
        'select',
        { id: 'filtro-servico' },
        h('option', { value: '' }, 'Qualquer serviço'),
        h('option', { value: 'sim' }, 'Em serviço'),
        h('option', { value: 'nao' }, 'Fora de serviço'),
      );
      const corpo = h('div', {});
      const contagem = h('p', { class: 'quadro__sub', 'aria-live': 'polite' });

      function listar() {
        const termo = busca.value.trim().toLocaleLowerCase('pt-BR');
        const visiveis = membros.filter((m) => {
          const texto = `${m.nome} ${m.discord || ''} ${m.usuario || ''}`.toLocaleLowerCase(
            'pt-BR',
          );
          return (
            (!termo || texto.includes(termo)) &&
            (!filtro.value || String(m.cargo.id) === filtro.value) &&
            (!grupo.value || (grupo.value === 'sem' ? !m.exercito : m.exercito === grupo.value)) &&
            (!servico.value || (servico.value === 'sim' ? m.em_servico : !m.em_servico))
          );
        });
        contagem.textContent = `${numero(visiveis.length)} de ${numero(membros.length)} ${membros.length === 1 ? 'membro' : 'membros'}`;
        corpo.replaceChildren(
          tabela(
            [
              { nome: 'Nome' },
              { nome: 'Cargo' },
              { nome: 'Grupo' },
              { nome: 'Na casa desde' },
              { nome: 'Serviço' },
            ],
            visiveis.map((m) => [
              h('a', { href: `#/membros/${m.id}` }, m.nome),
              m.cargo.nome,
              nomeDoExercito(m.exercito),
              data(m.desde),
              h(
                'span',
                { class: m.em_servico ? 'brasa' : 'brasa brasa--apagada' },
                m.em_servico ? 'Em serviço' : 'Fora',
              ),
            ]),
            membros.length
              ? 'Nenhum membro com esse filtro. Limpe a busca para ver todos.'
              : 'A casa ainda não tem membros. Cadastre o primeiro.',
          ),
        );
      }
      busca.addEventListener('input', listar);
      filtro.addEventListener('change', listar);
      grupo.addEventListener('change', listar);
      servico.addEventListener('change', listar);
      listar();

      const cadastrar = pode('membros:cadastrar')
        ? h(
            'button',
            {
              class: 'botao',
              type: 'button',
              onclick: () =>
                janela('Cadastrar membro', (fechar) =>
                  formularioDeJanela({
                    fechar,
                    rotulo: 'Cadastrar',
                    campos: [
                      campo(
                        'n-nome',
                        'Nome do personagem',
                        h('input', {
                          type: 'text',
                          name: 'nome',
                          autocomplete: 'off',
                          maxlength: '60',
                          required: true,
                        }),
                      ),
                      campo(
                        'n-usuario',
                        'Usuário para entrar no site',
                        h('input', {
                          type: 'text',
                          name: 'usuario',
                          autocomplete: 'off',
                          autocapitalize: 'none',
                          spellcheck: 'false',
                          maxlength: '30',
                          required: true,
                        }),
                        'Letras minúsculas, números, ponto ou traço. O site cria a senha e mostra a você em seguida.',
                      ),
                      campo(
                        'n-cargo',
                        'Cargo',
                        h(
                          'select',
                          { name: 'cargo_id' },
                          cargos.map((c) =>
                            h(
                              'option',
                              { value: c.id, selected: c.id === cargos.at(-1)?.id },
                              c.nome,
                            ),
                          ),
                        ),
                      ),
                    ],
                    enviar: async (form) => {
                      const e = form.elements;
                      const novo = await api('/api/membros', {
                        metodo: 'POST',
                        corpo: {
                          nome: e.nome.value,
                          usuario: e.usuario.value,
                          cargo_id: Number(e.cargo_id.value),
                        },
                      });
                      avisar(`${novo.nome} entrou para a casa como ${novo.cargo.nome}.`);
                      ir();
                      if (novo.senha_provisoria)
                        mostrarSenhaProvisoria(novo, e.usuario.value.trim().toLowerCase());
                    },
                  }),
                ),
            },
            icone('pessoa-mais'),
            'Cadastrar membro',
          )
        : null;

      return [
        cabecalho('Membros', 'Quem faz parte da família, em que cargo e em que grupo.', cadastrar),
        h(
          'section',
          { class: 'quadro' },
          h('h2', { class: 'so-leitor' }, 'Lista de membros'),
          h(
            'div',
            { class: 'ferramentas' },
            h('div', { class: 'campo' }, h('label', { for: 'busca-membro' }, 'Buscar'), busca),
            h('div', { class: 'campo' }, h('label', { for: 'filtro-cargo' }, 'Cargo'), filtro),
            h('div', { class: 'campo' }, h('label', { for: 'filtro-grupo' }, 'Grupo'), grupo),
            h('div', { class: 'campo' }, h('label', { for: 'filtro-servico' }, 'Serviço'), servico),
          ),
          contagem,
          corpo,
          pode('membros:ver')
            ? h(
                'button',
                {
                  class: 'botao botao--fio',
                  type: 'button',
                  onclick: () =>
                    baixarCsv(
                      'membros.csv',
                      ['Nome', 'Usuário', 'Cargo', 'Grupo', 'Discord', 'Desde'],
                      membros.map((m) => [
                        m.nome,
                        m.usuario || '',
                        m.cargo.nome,
                        nomeDoExercito(m.exercito),
                        m.discord || '',
                        m.desde,
                      ]),
                    ),
                },
                'Baixar planilha',
              )
            : null,
        ),
      ];
    },
  );
}

function vistaFicha(alvo, id) {
  carregar(
    alvo,
    async () => {
      const lista = pode('membros:ver') ? '/api/painel/membros' : '/api/membros';
      const [membros, cargos, pontos] = await Promise.all([
        api(lista),
        api('/api/cargos'),
        pode('ponto:ver_todos') || id === estado.sessao.membro.id
          ? api('/api/ponto', { busca: { membro_id: id } }).catch(() => ({ itens: [] }))
          : Promise.resolve({ itens: [] }),
      ]);
      const membro = membros.itens.find((m) => m.id === id);
      if (!membro) throw new ErroApi(404, 'NAO_ENCONTRADO', 'Esse membro não está na casa.');
      return { membro, cargos: cargos.itens, pontos: pontos.itens };
    },
    ({ membro: m, cargos, pontos }) => {
      const acoes = [];
      if (pode('membros:editar_dados') && alcanca(m.cargo))
        acoes.push(
          h(
            'button',
            { class: 'botao botao--fio', type: 'button', onclick: () => editarDados(m) },
            'Corrigir dados',
          ),
        );
      if (pode('membros:editar_cargo') && alcanca(m.cargo))
        acoes.push(
          h(
            'button',
            { class: 'botao botao--fio', type: 'button', onclick: () => mudarCargo(m, cargos) },
            'Mudar cargo',
          ),
        );
      if (pode('membros:editar_grupo') && alcanca(m.cargo))
        acoes.push(
          h(
            'button',
            { class: 'botao botao--fio', type: 'button', onclick: () => mudarExercito(m) },
            'Mudar grupo',
          ),
        );
      if (pode('membros:resetar_senha') && m.id !== estado.sessao.membro.id && alcanca(m.cargo))
        acoes.push(
          h(
            'button',
            { class: 'botao botao--fio', type: 'button', onclick: () => gerarSenha(m) },
            'Gerar senha',
          ),
        );
      if (pode('sessoes:encerrar') && m.id !== estado.sessao.membro.id && alcanca(m.cargo))
        acoes.push(
          h(
            'button',
            { class: 'botao botao--fio', type: 'button', onclick: () => encerrarSessoes(m) },
            'Encerrar sessões',
          ),
        );
      if (pode('membros:notas') && alcanca(m.cargo))
        acoes.push(
          h(
            'button',
            { class: 'botao botao--fio', type: 'button', onclick: () => editarNota(m) },
            'Nota interna',
          ),
        );
      if (pode('membros:remover') && m.id !== estado.sessao.membro.id && alcanca(m.cargo))
        acoes.push(
          h(
            'button',
            { class: 'botao', type: 'button', onclick: () => remover(m) },
            'Desligar da casa',
          ),
        );

      return [
        cabecalho(
          m.nome,
          `${m.cargo.nome} · ${nomeDoExercito(m.exercito)}`,
          h('a', { class: 'botao botao--quieto', href: '#/membros' }, icone('voltar'), 'Voltar'),
        ),
        quadro(
          'Ficha',
          null,
          h(
            'dl',
            { class: 'ficha' },
            h('div', {}, h('dt', {}, 'Nome no RP'), h('dd', {}, m.nome)),
            h('div', {}, h('dt', {}, 'Cargo'), h('dd', {}, m.cargo.nome)),
            h('div', {}, h('dt', {}, 'Grupo'), h('dd', {}, nomeDoExercito(m.exercito))),
            h('div', {}, h('dt', {}, 'Na casa desde'), h('dd', {}, data(m.desde))),
            h(
              'div',
              {},
              h('dt', {}, 'Serviço'),
              h('dd', {}, m.em_servico ? 'Em serviço agora' : 'Fora de serviço'),
            ),
            pode('membros:ver')
              ? h('div', {}, h('dt', {}, 'Usuário'), h('dd', {}, m.usuario || '—'))
              : null,
            pode('membros:ver')
              ? h('div', {}, h('dt', {}, 'Discord'), h('dd', {}, m.discord || 'Não informado'))
              : null,
            pode('membros:ver')
              ? h(
                  'div',
                  {},
                  h('dt', {}, 'Entrada'),
                  h(
                    'dd',
                    {},
                    m.origem === 'pedido_acesso'
                      ? 'Juramento e liberação'
                      : 'Cadastro do administrador',
                  ),
                )
              : null,
            pode('membros:ver')
              ? h('div', {}, h('dt', {}, 'Nota interna'), h('dd', {}, m.observacao || 'Nenhuma'))
              : null,
          ),
          acoes.length ? h('div', { class: 'ficha__acoes' }, acoes) : null,
        ),
        pontos.length
          ? quadro(
              'Ponto recente',
              null,
              tabela(
                [{ nome: 'Dia' }, { nome: 'Entrada' }, { nome: 'Saída' }, { nome: 'Duração' }],
                pontos.map((p) => [
                  `${diaDaSemana(p.entrada)}, ${dataCurta(p.entrada)}`,
                  hora(p.entrada),
                  p.saida ? hora(p.saida) : 'Em serviço',
                  duracao(p.minutos),
                ]),
                'Sem registros.',
              ),
            )
          : null,
      ];
    },
  );
}

function editarDados(m) {
  janela(`Dados de ${m.nome}`, (fechar) =>
    formularioDeJanela({
      fechar,
      rotulo: 'Salvar dados',
      campos: [
        campo('d-nome', 'Nome no RP', h('input', { name: 'nome', value: m.nome, maxlength: '60' })),
        campo(
          'd-usuario',
          'Usuário',
          h('input', { name: 'usuario', value: m.usuario || '', maxlength: '30' }),
        ),
        campo(
          'd-discord',
          'Discord',
          h('input', { name: 'discord', value: m.discord || '', maxlength: '40' }),
          'Deixe em branco para tirar o Discord da ficha.',
        ),
      ],
      enviar: async (form) => {
        const discord = form.elements.discord.value.trim();
        await api(`/api/membros/${m.id}/dados`, {
          metodo: 'PATCH',
          corpo: {
            nome: form.elements.nome.value,
            usuario: form.elements.usuario.value,
            ...(discord ? { discord } : { limpar_discord: true }),
          },
        });
        avisar('Dados atualizados.');
        ir();
      },
    }),
  );
}

function mudarExercito(m) {
  janela(`Grupo de ${m.nome}`, (fechar) =>
    formularioDeJanela({
      fechar,
      rotulo: 'Salvar grupo',
      campos: [
        campo(
          'm-exercito',
          'Grupo',
          h(
            'select',
            { name: 'exercito' },
            h('option', { value: '' }, 'Ainda sem grupo'),
            Object.entries(exercitos).map(([id, nome]) =>
              h('option', { value: id, selected: m.exercito === id }, nome),
            ),
          ),
          'A pessoa não troca o próprio grupo. A correção fica registrada.',
        ),
      ],
      enviar: async (form) => {
        await api(`/api/membros/${m.id}/exercito`, {
          metodo: 'PATCH',
          corpo: { exercito: form.elements.exercito.value || null },
        });
        avisar(`Grupo de ${m.nome} atualizado.`);
        ir();
      },
    }),
  );
}

function mudarCargo(m, cargos) {
  janela(`Cargo de ${m.nome}`, (fechar) =>
    formularioDeJanela({
      fechar,
      rotulo: 'Salvar cargo',
      campos: [
        campo(
          'm-cargo',
          'Cargo',
          h(
            'select',
            { name: 'cargo_id' },
            cargos.map((c) => h('option', { value: c.id, selected: c.id === m.cargo.id }, c.nome)),
          ),
          'As permissões mudam junto com o cargo.',
        ),
      ],
      enviar: async (form) => {
        await api(`/api/membros/${m.id}`, {
          metodo: 'PATCH',
          corpo: { cargo_id: Number(form.elements.cargo_id.value) },
        });
        avisar(`Cargo de ${m.nome} atualizado.`);
        ir();
      },
    }),
  );
}

function editarNota(m) {
  janela(`Nota de ${m.nome}`, (fechar) =>
    formularioDeJanela({
      fechar,
      rotulo: 'Salvar nota',
      campos: [
        campo(
          'm-nota',
          'Observação interna',
          h('textarea', { name: 'observacao', maxlength: '2000', rows: '6' }, m.observacao || ''),
          'Só quem vê a ficha completa lê isto.',
        ),
      ],
      enviar: async (form) => {
        await api(`/api/membros/${m.id}/nota`, {
          metodo: 'PATCH',
          corpo: { observacao: form.elements.observacao.value.trim() || null },
        });
        avisar('Nota salva.');
        ir();
      },
    }),
  );
}

async function gerarSenha(m) {
  if (
    !(await confirmar(
      `Gerar senha nova para ${m.nome}?`,
      'A senha atual deixa de valer e a pessoa sai de todos os aparelhos. O site mostra uma senha provisória para você passar a ela.',
      'Gerar senha',
    ))
  )
    return;
  try {
    const r = await api(`/api/membros/${m.id}/senha`, { metodo: 'POST' });
    mostrarSenhaProvisoria({ nome: m.nome, senha_provisoria: r.senha_provisoria }, r.usuario);
  } catch (falha) {
    avisar(mensagemDeErro(falha), 'erro');
  }
}

async function encerrarSessoes(m) {
  if (
    !(await confirmar(
      `Encerrar os logins de ${m.nome}?`,
      'A pessoa sai de todos os aparelhos e precisa entrar de novo. A senha continua a mesma.',
      'Encerrar sessões',
    ))
  )
    return;
  try {
    await api(`/api/membros/${m.id}/sessoes/encerrar`, { metodo: 'POST' });
    avisar(`Sessões de ${m.nome} encerradas.`);
  } catch (falha) {
    avisar(mensagemDeErro(falha), 'erro');
  }
}

async function remover(m) {
  if (
    !(await confirmar(
      `Desligar ${m.nome}?`,
      `${m.nome} sai da casa e perde o acesso ao painel na hora. Os registros de ponto continuam no histórico.`,
      'Desligar da casa',
    ))
  )
    return;
  try {
    await api(`/api/membros/${m.id}`, { metodo: 'DELETE' });
    avisar(`${m.nome} foi desligado da casa.`);
    location.hash = '#/membros';
  } catch (falha) {
    avisar(mensagemDeErro(falha), 'erro');
  }
}

function vistaDesligados(alvo) {
  carregar(
    alvo,
    async () => {
      const [lista, cargos] = await Promise.all([
        api('/api/painel/desligados'),
        api('/api/cargos'),
      ]);
      return { itens: lista.itens, cargos: cargos.itens };
    },
    ({ itens, cargos }) => [
      cabecalho(
        'Desligados',
        'Quem saiu da casa. Dá para trazer de volta se o usuário ainda estiver livre.',
      ),
      quadro(
        'Lista',
        null,
        tabela(
          [
            { nome: 'Nome' },
            { nome: 'Usuário' },
            { nome: 'Último cargo' },
            { nome: 'Saiu em' },
            { nome: 'Ações' },
          ],
          itens.map((m) => [
            m.nome,
            m.usuario,
            m.cargo.nome,
            data(m.desligado_em),
            h(
              'button',
              {
                class: 'botao botao--menor',
                type: 'button',
                onclick: () =>
                  janela(`Reativar ${m.nome}`, (fechar) =>
                    formularioDeJanela({
                      fechar,
                      rotulo: 'Reativar',
                      campos: [
                        campo(
                          'r-cargo',
                          'Cargo',
                          h(
                            'select',
                            { name: 'cargo_id' },
                            cargos.filter(alcanca).map((c) => h('option', { value: c.id }, c.nome)),
                          ),
                        ),
                      ],
                      enviar: async (form) => {
                        await api(`/api/membros/${m.id}/reativar`, {
                          metodo: 'POST',
                          corpo: { cargo_id: Number(form.elements.cargo_id.value) },
                        });
                        avisar(`${m.nome} voltou para a casa.`);
                        ir();
                      },
                    }),
                  ),
              },
              'Reativar',
            ),
          ]),
          'Ninguém desligado no momento.',
        ),
      ),
    ],
  );
}

// ---------- Pedidos de acesso ----------
function vistaPedidos(alvo) {
  const situacoes = [
    ['pendente', 'Pendentes'],
    ['aprovado', 'Aprovados'],
    ['recusado', 'Recusados'],
  ];
  let situacao = 'pendente';
  const corpo = h('div', {});
  const filtro = h('div', { class: 'filtro', role: 'group', 'aria-label': 'Situação' });
  const busca = h('input', { type: 'search', id: 'busca-pedido', autocomplete: 'off' });
  let cargos = [];

  async function garantirCargos() {
    if (!cargos.length) cargos = (await api('/api/cargos')).itens;
    return cargos;
  }

  function recrutaDe(exercito) {
    return cargos.find((c) => c.nome === recrutas[exercito]) || cargos.at(-1);
  }

  async function liberar(p) {
    await garantirCargos();
    const alcance = cargos.filter(alcanca);
    const padrao = recrutaDe(p.exercito);
    janela(`Liberar ${p.nome_rp}`, (fechar) =>
      formularioDeJanela({
        fechar,
        rotulo: 'Liberar',
        campos: [
          h(
            'p',
            {},
            `${p.nome_rp} jurou lealdade e pediu entrada na casa. Grupo: ${nomeDoExercito(p.exercito)}. Liberar o acesso?`,
          ),
          campo(
            'p-cargo',
            'Cargo inicial',
            h(
              'select',
              { name: 'cargo_id' },
              alcance.map((c) =>
                h('option', { value: c.id, selected: c.id === padrao?.id }, c.nome),
              ),
            ),
          ),
        ],
        enviar: async (form) => {
          await api(`/api/acesso/pedidos/${p.id}/liberar`, {
            metodo: 'POST',
            corpo: { cargo_id: Number(form.elements.cargo_id.value) },
          });
          avisar(`Acesso liberado. ${p.nome_rp} já pode entrar.`);
          ir();
        },
      }),
    );
  }

  function recusar(p) {
    janela(`Recusar ${p.nome_rp}`, (fechar) =>
      formularioDeJanela({
        fechar,
        rotulo: 'Recusar',
        campos: [
          campo(
            'p-motivo',
            'Motivo',
            h('textarea', { name: 'motivo', maxlength: '240' }),
            'Opcional. A pessoa vê este recado ao consultar o nome.',
          ),
        ],
        enviar: async (form) => {
          await api(`/api/acesso/pedidos/${p.id}/recusar`, {
            metodo: 'POST',
            corpo: { motivo: form.elements.motivo.value.trim() || null },
          });
          avisar(`Pedido de ${p.nome_rp} recusado.`);
          ir();
        },
      }),
    );
  }

  function listar() {
    filtro.replaceChildren(
      ...situacoes.map(([id, nome]) =>
        h(
          'button',
          {
            class: 'botao botao--fio botao--menor',
            type: 'button',
            'aria-pressed': String(id === situacao),
            onclick: () => {
              situacao = id;
              listar();
            },
          },
          nome,
        ),
      ),
    );
    carregar(
      corpo,
      () => api('/api/acesso/pedidos', { busca: { status: situacao } }),
      ({ itens }) => {
        const termo = busca.value.trim().toLocaleLowerCase('pt-BR');
        const visiveis = itens.filter(
          (p) =>
            !termo ||
            `${p.nome_rp} ${p.discord} ${nomeDoExercito(p.exercito)}`
              .toLocaleLowerCase('pt-BR')
              .includes(termo),
        );
        if (!visiveis.length)
          return dormindo(
            situacao === 'pendente'
              ? 'Nenhum pedido aguardando. Quando alguém jurar lealdade, o pedido aparece aqui.'
              : 'Nenhum pedido nesta situação.',
            true,
          );
        return visiveis.map((p) =>
          h(
            'article',
            { class: 'resposta' },
            h(
              'div',
              { class: 'resposta__topo' },
              h('h3', {}, p.nome_rp),
              h('span', {}, `Jurou em ${diaEHora(p.jurado_em)}`),
            ),
            h(
              'dl',
              {},
              h('div', {}, h('dt', {}, 'Nome no RP'), h('dd', {}, p.nome_rp)),
              h('div', {}, h('dt', {}, 'Nome do Discord'), h('dd', {}, p.discord)),
              h('div', {}, h('dt', {}, 'Grupo'), h('dd', {}, nomeDoExercito(p.exercito))),
              p.motivo_recusa
                ? h('div', {}, h('dt', {}, 'Motivo'), h('dd', {}, p.motivo_recusa))
                : null,
            ),
            situacao === 'pendente'
              ? h(
                  'div',
                  { class: 'resposta__acoes' },
                  pode('pedidos:liberar')
                    ? h(
                        'button',
                        { class: 'botao botao--menor', type: 'button', onclick: () => liberar(p) },
                        icone('check'),
                        'Liberar',
                      )
                    : null,
                  pode('pedidos:recusar')
                    ? h(
                        'button',
                        {
                          class: 'botao botao--fio botao--menor',
                          type: 'button',
                          onclick: () => recusar(p),
                        },
                        'Recusar',
                      )
                    : null,
                )
              : null,
          ),
        );
      },
    );
  }

  busca.addEventListener('input', listar);
  alvo.replaceChildren(
    cabecalho('Pedidos de acesso', 'Quem jurou lealdade e espera a liberação da casa.'),
    h(
      'div',
      { class: 'ferramentas' },
      h('div', { class: 'campo' }, h('label', { for: 'busca-pedido' }, 'Buscar'), busca),
    ),
    filtro,
    corpo,
  );
  listar();
}

// ---------- Cargos e permissões ----------
function vistaCargos(alvo) {
  carregar(
    alvo,
    () => Promise.all([api('/api/cargos'), api('/api/membros')]),
    ([{ itens }, { itens: membros }]) => {
      const meu = estado.sessao.membro.cargo;

      function renomear(c) {
        janela(`Nome do cargo ${c.nome}`, (fechar) =>
          formularioDeJanela({
            fechar,
            rotulo: 'Salvar nome',
            campos: [
              campo(
                'r-nome',
                'Nome do cargo',
                h('input', {
                  type: 'text',
                  name: 'nome',
                  autocomplete: 'off',
                  maxlength: '40',
                  value: c.nome,
                  required: true,
                }),
              ),
            ],
            enviar: async (form) => {
              const novo = await api(`/api/cargos/${c.id}`, {
                metodo: 'PATCH',
                corpo: { nome: form.elements.nome.value },
              });
              if (c.id === meu.id) {
                meu.nome = novo.nome;
                for (const el of document.querySelectorAll('.eu__cargo'))
                  el.textContent = novo.nome;
              }
              avisar(`Agora o cargo se chama ${novo.nome}.`);
              ir();
            },
          }),
        );
      }

      let ultimoAviso;
      function gravarOrdem(lista, caminho, pronto) {
        arrastavel(lista, async (ids) => {
          try {
            await api(caminho, { metodo: 'PUT', corpo: { ids } });
            ultimoAviso?.remove();
            ultimoAviso = avisar(pronto);
            return true;
          } catch (falha) {
            avisar(mensagemDeErro(falha), 'erro');
            if (lista.isConnected) ir();
            return false;
          }
        });
      }

      async function apagar(c) {
        if (
          !(await confirmar(
            `Apagar o cargo ${c.nome}?`,
            'As permissões dele se perdem e não dá para recuperar.',
            'Apagar cargo',
          ))
        )
          return;
        try {
          await api(`/api/cargos/${c.id}`, { metodo: 'DELETE' });
          avisar(`Cargo ${c.nome} apagado.`);
          ir();
        } catch (falha) {
          avisar(mensagemDeErro(falha), 'erro');
        }
      }

      async function duplicar(c) {
        try {
          const novo = await api(`/api/cargos/${c.id}/duplicar`, { metodo: 'POST' });
          avisar(`Cargo ${novo.nome} criado a partir de ${c.nome}.`);
          ir();
        } catch (falha) {
          avisar(mensagemDeErro(falha), 'erro');
        }
      }

      function pessoasDoCargo(c) {
        const pessoas = membros.filter((m) => m.cargo.id === c.id);
        if (!pessoas.length) return null;
        const varias = pessoas.length > 1 && pode('cargos:ordenar');
        const lista = h(
          'ol',
          { class: 'pessoas' },
          pessoas.map((m) =>
            h(
              'li',
              { class: 'pessoa', 'data-id': m.id },
              varias ? pegador(m.nome) : null,
              h(
                'a',
                { href: `#/membros/${m.id}` },
                m.nome,
                m.exercito ? h('small', {}, nomeDoExercito(m.exercito)) : null,
              ),
            ),
          ),
        );
        if (varias)
          gravarOrdem(
            lista,
            `/api/cargos/${c.id}/membros/ordem`,
            `Ordem das pessoas em ${c.nome} salva.`,
          );
        return h(
          'section',
          { class: 'cargo__parte' },
          h('h3', {}, 'Pessoas neste cargo'),
          varias
            ? h('p', { class: 'secundario pequeno' }, 'Aparecem nesta ordem na página Membros.')
            : null,
          lista,
        );
      }

      function acoesDoCargo(c) {
        const abaixo = c.ordem > meu.ordem;
        const acao = (rotulo, nomeDoIcone, onclick, disabled = false) =>
          h(
            'button',
            { class: 'botao botao--quieto botao--menor', type: 'button', onclick, disabled },
            icone(nomeDoIcone),
            rotulo,
          );
        return h(
          'div',
          { class: 'cargo__acoes', role: 'group', 'aria-label': `Ações do cargo ${c.nome}` },
          pode('cargos:editar') ? acao('Renomear', 'lapis', () => renomear(c)) : null,
          pode('cargos:criar') && alcanca(c) ? acao('Duplicar', 'copiar', () => duplicar(c)) : null,
          pode('cargos:apagar') && abaixo
            ? acao('Apagar', 'lixeira', () => apagar(c), c.membros > 0)
            : null,
          abaixo && c.membros && pode('cargos:apagar')
            ? h(
                'p',
                { class: 'secundario pequeno' },
                'Para apagar, mude antes o cargo de quem está nele.',
              )
            : null,
        );
      }

      const novoCargo = pode('cargos:criar')
        ? h(
            'button',
            {
              class: 'botao',
              type: 'button',
              onclick: () =>
                janela('Novo cargo', (fechar) =>
                  formularioDeJanela({
                    fechar,
                    rotulo: 'Criar cargo',
                    campos: [
                      campo(
                        'c-nome',
                        'Nome do cargo',
                        h('input', {
                          type: 'text',
                          name: 'nome',
                          autocomplete: 'off',
                          maxlength: '40',
                          required: true,
                        }),
                        'Ele entra no fim da hierarquia, só com a permissão de bater ponto.',
                      ),
                    ],
                    enviar: async (form) => {
                      const c = await api('/api/cargos', {
                        metodo: 'POST',
                        corpo: { nome: form.elements.nome.value },
                      });
                      avisar(`Cargo ${c.nome} criado.`);
                      ir();
                    },
                  }),
                ),
            },
            icone('mais'),
            'Novo cargo',
          )
        : null;

      const podemMudar =
        pode('cargos:ordenar') && itens.filter((c) => c.ordem > meu.ordem).length > 1;
      const lista = h(
        'ol',
        { class: podemMudar ? 'cargos cargos--moveis' : 'cargos' },
        itens.map((c) => {
          const botao = h(
            'button',
            { class: 'botao botao--fio botao--menor', type: 'submit' },
            'Salvar papéis',
          );
          const form = h(
            'form',
            {},
            gruposDeEscopos.map((g) =>
              h(
                'fieldset',
                { class: 'permissoes permissoes--grupo' },
                h('legend', {}, g.nome),
                g.itens.map((e) =>
                  h(
                    'label',
                    { class: 'permissao' },
                    h('input', {
                      type: 'checkbox',
                      name: 'escopo',
                      value: e.id,
                      checked: c.escopos.includes(e.id),
                      disabled: !pode('cargos:permissoes'),
                    }),
                    h('span', {}, e.nome, h('small', {}, e.descricao)),
                  ),
                ),
              ),
            ),
            pode('cargos:permissoes') ? h('div', {}, botao) : null,
          );
          form.addEventListener('submit', async (evento) => {
            evento.preventDefault();
            botao.disabled = true;
            botao.textContent = 'Salvando…';
            try {
              const marcados = [...form.querySelectorAll('input:checked')].map((i) => i.value);
              await api(`/api/cargos/${c.id}`, { metodo: 'PATCH', corpo: { escopos: marcados } });
              c.escopos = marcados;
              resumo.textContent = textoResumo(c);
              avisar(`Papéis de ${c.nome} salvos.`);
            } catch (falha) {
              avisar(mensagemDeErro(falha), 'erro');
            }
            botao.disabled = false;
            botao.textContent = 'Salvar papéis';
          });
          const resumo = h('span', {}, textoResumo(c));
          return h(
            'li',
            { class: 'cargo', 'data-id': c.id },
            podemMudar && c.ordem > meu.ordem ? pegador(c.nome) : null,
            h(
              'details',
              {},
              h('summary', {}, h('strong', {}, c.nome), resumo),
              alcanca(c)
                ? [acoesDoCargo(c), pessoasDoCargo(c), form]
                : h(
                    'p',
                    { class: 'estado' },
                    'Este cargo está acima do seu. Só quem está nele muda.',
                  ),
            ),
          );
        }),
      );
      if (podemMudar) gravarOrdem(lista, '/api/cargos/ordem', 'Ordem dos cargos salva.');

      const matriz = quadro(
        'Mapa de papéis',
        'Cada coluna é um cargo. A marca mostra o que ele pode fazer.',
        h(
          'div',
          { class: 'matriz-wrap' },
          h(
            'table',
            { class: 'tabela matriz' },
            h(
              'thead',
              {},
              h(
                'tr',
                {},
                h('th', { scope: 'col' }, 'Papel'),
                itens.map((c) => h('th', { scope: 'col' }, c.nome)),
              ),
            ),
            h(
              'tbody',
              {},
              catalogoDeEscopos.map((e) =>
                h(
                  'tr',
                  {},
                  h('th', { scope: 'row' }, e.nome),
                  itens.map((c) => h('td', {}, c.escopos.includes(e.id) ? 'Sim' : '—')),
                ),
              ),
            ),
          ),
        ),
      );

      return [
        cabecalho(
          'Cargos e papéis',
          'Cada cargo junta papéis estreitos. Marque só o que aquela função precisa fazer.',
          novoCargo,
        ),
        matriz,
        h(
          'section',
          { class: 'quadro' },
          h('h2', { class: 'so-leitor' }, 'Cargos'),
          podemMudar
            ? h(
                'p',
                { class: 'secundario' },
                'Arraste pelo quadradinho para mudar a ordem. Quem está em cima manda em quem está embaixo.',
              )
            : null,
          lista,
        ),
      ];
    },
  );
}
function textoResumo(c) {
  return `${c.membros} ${c.membros === 1 ? 'membro' : 'membros'}, ${c.escopos.length} de ${catalogoDeEscopos.length} papéis`;
}

// ---------- Montar formulários ----------
function vistaFormularios(alvo) {
  let chave = 0;
  const perguntaVazia = () => ({
    chave: ++chave,
    id: null,
    tipo: 'texto',
    rotulo: '',
    ajuda: '',
    obrigatorio: true,
    opcoes: '',
  });

  function listar() {
    const corpo = h('div', {});
    alvo.replaceChildren(
      cabecalho(
        'Montar formulários',
        'Os formulários abertos aparecem na página Formulários do site. Você escolhe as perguntas de cada um.',
        pode('formularios:criar')
          ? h(
              'button',
              { class: 'botao', type: 'button', onclick: () => editar(null) },
              icone('mais'),
              'Novo formulário',
            )
          : null,
      ),
      h(
        'section',
        { class: 'quadro' },
        h('h2', { class: 'so-leitor' }, 'Formulários da casa'),
        corpo,
      ),
    );
    carregar(
      corpo,
      () => api('/api/formularios', { busca: { todos: 1 } }),
      ({ itens }) =>
        tabela(
          [
            { nome: 'Formulário' },
            { nome: 'Perguntas', direita: true },
            { nome: 'Situação' },
            { nome: 'Ações', direita: true },
          ],
          itens.map((f) => [
            h('span', { class: 'com-icone' }, icone(f.icone), f.titulo),
            numero(f.campos.length),
            f.ativo ? 'Aberto no site' : 'Fechado',
            h(
              'div',
              { class: 'tabela__acoes' },
              pode('formularios:editar')
                ? h(
                    'button',
                    {
                      class: 'botao-icone',
                      type: 'button',
                      'aria-label': `Editar ${f.titulo}`,
                      title: 'Editar',
                      onclick: () => editar(f),
                    },
                    icone('lapis'),
                  )
                : null,
              pode('formularios:publicar')
                ? h(
                    'button',
                    {
                      class: 'botao-icone',
                      type: 'button',
                      'aria-label': f.ativo ? `Fechar ${f.titulo}` : `Abrir ${f.titulo}`,
                      title: f.ativo ? 'Fechar' : 'Abrir',
                      onclick: async () => {
                        try {
                          await api(`/api/formularios/${f.id}/situacao`, {
                            metodo: 'PATCH',
                            corpo: { ativo: !f.ativo },
                          });
                          avisar(f.ativo ? 'Formulário fechado.' : 'Formulário aberto no site.');
                          listar();
                        } catch (falha) {
                          avisar(mensagemDeErro(falha), 'erro');
                        }
                      },
                    },
                    icone(f.ativo ? 'pausar' : 'tocar'),
                  )
                : null,
              pode('formularios:criar')
                ? h(
                    'button',
                    {
                      class: 'botao-icone',
                      type: 'button',
                      'aria-label': `Duplicar ${f.titulo}`,
                      title: 'Duplicar',
                      onclick: async () => {
                        try {
                          await api(`/api/formularios/${f.id}/duplicar`, { metodo: 'POST' });
                          avisar('Cópia criada, fechada no site.');
                          listar();
                        } catch (falha) {
                          avisar(mensagemDeErro(falha), 'erro');
                        }
                      },
                    },
                    icone('copiar'),
                  )
                : null,
              pode('formularios:apagar')
                ? h(
                    'button',
                    {
                      class: 'botao-icone',
                      type: 'button',
                      'aria-label': `Apagar ${f.titulo}`,
                      title: 'Apagar',
                      onclick: () => apagar(f),
                    },
                    icone('lixeira'),
                  )
                : null,
            ),
          ]),
          dormindo('Nenhum formulário criado. Comece em "Novo formulário".', true),
        ),
    );
  }

  async function apagar(f) {
    if (
      !(await confirmar(
        'Apagar este formulário?',
        `"${f.titulo}" sai do site e não dá para recuperar. O que já foi recebido por ele continua em Formulários recebidos.`,
        'Apagar formulário',
      ))
    )
      return;
    try {
      await api(`/api/formularios/${f.id}`, { metodo: 'DELETE' });
      avisar('Formulário apagado.');
      listar();
    } catch (falha) {
      avisar(mensagemDeErro(falha), 'erro');
    }
  }

  function editar(original) {
    if (original && !pode('formularios:editar')) return;
    if (!original && !pode('formularios:criar')) return;
    const rascunho = {
      titulo: original?.titulo || '',
      descricao: original?.descricao || '',
      botao: original?.botao || 'Enviar',
      icone: original?.icone || 'pena',
      ativo: original ? original.ativo : true,
      campos: original
        ? original.campos.map((c) => ({
            ...perguntaVazia(),
            ...c,
            opcoes: (c.opcoes || []).join('\n'),
          }))
        : [perguntaVazia()],
    };
    const lista = h('ol', { class: 'perguntas' });
    const retorno = h('div', { 'aria-live': 'polite' });
    const erroDaLista = h('p', { class: 'erro', id: 'f-campos-erro' });
    const salvar = h('button', { class: 'botao', type: 'submit' }, 'Salvar formulário');

    const liga = (objeto, nome, atributos) => ({
      ...atributos,
      oninput: (e) => {
        objeto[nome] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      },
    });

    function desenharPerguntas(focar) {
      lista.replaceChildren(
        ...rascunho.campos.map((p, i) => {
          const n = i + 1,
            id = `f-p${p.chave}`;
          const mover = (para) => {
            rascunho.campos.splice(para, 0, rascunho.campos.splice(i, 1)[0]);
            desenharPerguntas(`${id}-${para < i ? 'subir' : 'descer'}`);
          };
          const opcoes = campo(
            `${id}-opcoes`,
            'Opções',
            h('textarea', liga(p, 'opcoes', { rows: '4' }), p.opcoes),
            'Uma opção por linha.',
          );
          opcoes.hidden = p.tipo !== 'escolha';
          const tipo = h(
            'select',
            {
              onchange: (e) => {
                p.tipo = e.target.value;
                opcoes.hidden = p.tipo !== 'escolha';
              },
            },
            tiposDePergunta.map((t) =>
              h('option', { value: t.id, selected: t.id === p.tipo }, t.nome),
            ),
          );
          return h(
            'li',
            { class: 'pergunta' },
            h(
              'div',
              { class: 'pergunta__topo' },
              h('h3', {}, `Pergunta ${n}`),
              h(
                'div',
                { class: 'tabela__acoes' },
                h(
                  'button',
                  {
                    class: 'botao-icone',
                    type: 'button',
                    id: `${id}-subir`,
                    'aria-label': `Subir a pergunta ${n}`,
                    title: 'Subir',
                    disabled: i === 0,
                    onclick: () => mover(i - 1),
                  },
                  icone('subir'),
                ),
                h(
                  'button',
                  {
                    class: 'botao-icone',
                    type: 'button',
                    id: `${id}-descer`,
                    'aria-label': `Descer a pergunta ${n}`,
                    title: 'Descer',
                    disabled: i === rascunho.campos.length - 1,
                    onclick: () => mover(i + 1),
                  },
                  icone('descer'),
                ),
                h(
                  'button',
                  {
                    class: 'botao-icone',
                    type: 'button',
                    'aria-label': `Remover a pergunta ${n}`,
                    title: 'Remover',
                    disabled: rascunho.campos.length === 1,
                    onclick: () => {
                      rascunho.campos.splice(i, 1);
                      desenharPerguntas('f-mais');
                    },
                  },
                  icone('lixeira'),
                ),
              ),
            ),
            h(
              'div',
              { class: 'pergunta__campos' },
              campo(
                `${id}-rotulo`,
                'Pergunta',
                h(
                  'input',
                  liga(p, 'rotulo', {
                    type: 'text',
                    maxlength: '120',
                    autocomplete: 'off',
                    value: p.rotulo,
                  }),
                ),
              ),
              campo(`${id}-tipo`, 'Tipo de resposta', tipo),
            ),
            opcoes,
            campo(
              `${id}-ajuda`,
              h('span', {}, 'Explicação', h('span', { class: 'obrigatorio' }, ' (opcional)')),
              h(
                'input',
                liga(p, 'ajuda', {
                  type: 'text',
                  maxlength: '160',
                  autocomplete: 'off',
                  value: p.ajuda,
                }),
              ),
              'Aparece em letra menor, embaixo do campo.',
            ),
            h(
              'label',
              { class: 'permissao' },
              h('input', liga(p, 'obrigatorio', { type: 'checkbox', checked: p.obrigatorio })),
              h('span', {}, 'Resposta obrigatória'),
            ),
          );
        }),
      );
      if (focar) document.getElementById(focar)?.focus();
    }

    const form = h(
      'form',
      { class: 'montador', novalidate: true },
      h(
        'section',
        { class: 'quadro' },
        h('h2', {}, 'Sobre o formulário'),
        h(
          'div',
          { class: 'montador__sobre' },
          campo(
            'f-titulo',
            'Título',
            h(
              'input',
              liga(rascunho, 'titulo', {
                type: 'text',
                maxlength: '80',
                autocomplete: 'off',
                value: rascunho.titulo,
              }),
            ),
          ),
          campo(
            'f-descricao',
            h('span', {}, 'Descrição', h('span', { class: 'obrigatorio' }, ' (opcional)')),
            h(
              'input',
              liga(rascunho, 'descricao', {
                type: 'text',
                maxlength: '160',
                autocomplete: 'off',
                value: rascunho.descricao,
              }),
            ),
            'Uma frase dizendo para quem é.',
          ),
          campo(
            'f-botao',
            'Texto do botão de enviar',
            h(
              'input',
              liga(rascunho, 'botao', {
                type: 'text',
                maxlength: '40',
                autocomplete: 'off',
                value: rascunho.botao,
              }),
            ),
          ),
          campo(
            'f-icone',
            'Ícone',
            h(
              'select',
              {
                onchange: (e) => {
                  rascunho.icone = e.target.value;
                },
              },
              iconesDeFormulario.map((o) =>
                h('option', { value: o.id, selected: o.id === rascunho.icone }, o.nome),
              ),
            ),
          ),
        ),
        h(
          'label',
          { class: 'permissao' },
          h('input', liga(rascunho, 'ativo', { type: 'checkbox', checked: rascunho.ativo })),
          h(
            'span',
            {},
            'Aberto no site',
            h('small', {}, 'Desmarque para tirar o formulário do site sem apagar.'),
          ),
        ),
      ),
      h(
        'section',
        { class: 'quadro' },
        h('h2', {}, 'Perguntas'),
        h(
          'p',
          { class: 'quadro__sub' },
          'Aparecem no site na ordem abaixo. Mudar uma pergunta não altera o que já foi recebido.',
        ),
        lista,
        h('div', { class: 'campo' }, erroDaLista),
        h(
          'div',
          {},
          h(
            'button',
            {
              class: 'botao botao--fio',
              type: 'button',
              id: 'f-mais',
              onclick: () => {
                const nova = perguntaVazia();
                rascunho.campos.push(nova);
                desenharPerguntas(`f-p${nova.chave}-rotulo`);
              },
            },
            icone('mais'),
            'Adicionar pergunta',
          ),
        ),
      ),
      retorno,
      h(
        'div',
        { class: 'montador__acoes' },
        h('button', { class: 'botao botao--quieto', type: 'button', onclick: listar }, 'Cancelar'),
        salvar,
      ),
    );

    form.addEventListener('submit', async (evento) => {
      evento.preventDefault();
      if (salvar.disabled) return;
      retorno.replaceChildren();
      for (const caixa of form.querySelectorAll('.erro')) caixa.replaceChildren();
      for (const el of form.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
      salvar.disabled = true;
      salvar.textContent = 'Salvando…';
      const corpo = {
        ...rascunho,
        campos: rascunho.campos.map((p) => ({
          id: p.id,
          tipo: p.tipo,
          rotulo: p.rotulo,
          ajuda: p.ajuda,
          obrigatorio: p.obrigatorio,
          opcoes:
            p.tipo === 'escolha'
              ? p.opcoes
                  .split('\n')
                  .map((o) => o.trim())
                  .filter(Boolean)
              : undefined,
        })),
      };
      try {
        if (original) await api(`/api/formularios/${original.id}`, { metodo: 'PATCH', corpo });
        else await api('/api/formularios', { metodo: 'POST', corpo });
        avisar(original ? 'Formulário salvo.' : 'Formulário criado.');
        listar();
      } catch (falha) {
        let primeiro = null;
        for (const [nome, msg] of falha instanceof ErroApi && falha.status === 422
          ? Object.entries(falha.campos)
          : []) {
          const partes = nome.split('.');
          const pergunta = rascunho.campos[Number(partes[1])];
          const id =
            partes.length === 3 && pergunta ? `f-p${pergunta.chave}-${partes[2]}` : `f-${nome}`;
          const el = document.getElementById(id);
          document
            .getElementById(`${id}-erro`)
            ?.replaceChildren(icone('alerta'), h('span', {}, msg));
          if (el) {
            el.setAttribute('aria-invalid', 'true');
            primeiro ||= el;
          } else primeiro ||= document.getElementById('f-mais');
        }
        if (primeiro) primeiro.focus();
        else retorno.replaceChildren(recado(mensagemDeErro(falha), 'erro'));
        salvar.disabled = false;
        salvar.textContent = 'Salvar formulário';
      }
    });

    alvo.replaceChildren(
      cabecalho(
        original ? 'Editar formulário' : 'Novo formulário',
        original ? original.titulo : 'Dê um título e escolha as perguntas.',
        h(
          'button',
          { class: 'botao botao--fio', type: 'button', onclick: listar },
          icone('voltar'),
          'Voltar',
        ),
      ),
      form,
    );
    desenharPerguntas();
    alvo.querySelector('h1').setAttribute('tabindex', '-1');
    alvo.querySelector('h1').focus();
  }

  listar();
}

// ---------- Formulários recebidos ----------
function vistaRespostas(alvo) {
  const situacoes = [
    ['pendente', 'Aguardando'],
    ['aprovada', 'Aprovados'],
    ['recusada', 'Recusados'],
  ];
  let situacao = 'pendente';
  const corpo = h('div', {});
  const filtro = h('div', { class: 'filtro', role: 'group', 'aria-label': 'Situação' });
  const busca = h('input', { type: 'search', id: 'busca-resposta', autocomplete: 'off' });

  const mudar = async (r, nova, texto) => {
    try {
      await api(`/api/respostas/${r.id}`, { metodo: 'PATCH', corpo: { status: nova } });
      avisar(texto);
      listar();
    } catch (falha) {
      avisar(mensagemDeErro(falha), 'erro');
    }
  };

  function listar() {
    filtro.replaceChildren(
      ...situacoes.map(([id, nome]) =>
        h(
          'button',
          {
            class: 'botao botao--fio botao--menor',
            type: 'button',
            'aria-pressed': String(id === situacao),
            onclick: () => {
              situacao = id;
              listar();
            },
          },
          nome,
        ),
      ),
    );
    carregar(
      corpo,
      () => api('/api/respostas', { busca: { status: situacao } }),
      ({ itens }) => {
        const termo = busca.value.trim().toLocaleLowerCase('pt-BR');
        const visiveis = itens.filter(
          (r) =>
            !termo ||
            `${r.formulario_titulo} ${r.campos.map((c) => c.valor).join(' ')}`
              .toLocaleLowerCase('pt-BR')
              .includes(termo),
        );
        if (!visiveis.length)
          return dormindo(
            situacao === 'pendente'
              ? 'Nada aguardando. Quando alguém enviar um formulário, ele aparece aqui.'
              : 'Nenhum formulário nesta situação.',
            true,
          );
        return visiveis.map((r) =>
          h(
            'article',
            { class: 'resposta' },
            h(
              'div',
              { class: 'resposta__topo' },
              h('h3', {}, r.formulario_titulo),
              h('span', {}, `Enviado em ${diaEHora(r.enviada_em)}`),
            ),
            h(
              'dl',
              {},
              r.campos.map((c) => h('div', {}, h('dt', {}, c.rotulo), h('dd', {}, c.valor))),
            ),
            h(
              'div',
              { class: 'resposta__acoes' },
              situacao === 'pendente'
                ? [
                    h(
                      'button',
                      {
                        class: 'botao botao--menor',
                        type: 'button',
                        onclick: () => mudar(r, 'aprovada', 'Formulário aprovado.'),
                      },
                      icone('check'),
                      'Aprovar',
                    ),
                    h(
                      'button',
                      {
                        class: 'botao botao--fio botao--menor',
                        type: 'button',
                        onclick: () => mudar(r, 'recusada', 'Formulário recusado.'),
                      },
                      'Recusar',
                    ),
                  ]
                : h(
                    'button',
                    {
                      class: 'botao botao--quieto botao--menor',
                      type: 'button',
                      onclick: () => mudar(r, 'pendente', 'Formulário voltou para a fila.'),
                    },
                    'Voltar para aguardando',
                  ),
            ),
          ),
        );
      },
    );
  }

  busca.addEventListener('input', listar);
  alvo.replaceChildren(
    cabecalho(
      'Formulários recebidos',
      'O que chegou pelos formulários do site. Aprovar ou recusar não avisa a pessoa.',
      pode('formularios:exportar')
        ? h(
            'button',
            {
              class: 'botao botao--fio',
              type: 'button',
              onclick: async () => {
                try {
                  const r = await api('/api/respostas/exportar');
                  baixarCsv(
                    'formularios-recebidos.csv',
                    ['Formulário', 'Situação', 'Enviado em', 'Respostas'],
                    r.itens.map((i) => [
                      i.formulario_titulo,
                      i.status,
                      i.enviada_em,
                      i.campos.map((c) => `${c.rotulo}: ${c.valor}`).join(' | '),
                    ]),
                  );
                } catch (falha) {
                  avisar(mensagemDeErro(falha), 'erro');
                }
              },
            },
            'Exportar',
          )
        : null,
    ),
    h(
      'section',
      { class: 'quadro' },
      h('h2', { class: 'so-leitor' }, 'Respostas'),
      h('div', { class: 'campo' }, h('label', { for: 'busca-resposta' }, 'Buscar'), busca),
      filtro,
      corpo,
    ),
  );
  listar();
}

// ---------- Notícias ----------
function vistaNoticias(alvo) {
  let pagina = 1;

  function editar(noticia) {
    janela(noticia ? 'Corrigir notícia' : 'Nova notícia', (fechar) =>
      formularioDeJanela({
        fechar,
        rotulo: noticia ? 'Salvar notícia' : 'Publicar',
        campos: [
          campo(
            't-titulo',
            'Título',
            h('input', {
              type: 'text',
              name: 'titulo',
              maxlength: '120',
              autocomplete: 'off',
              value: noticia?.titulo || '',
              required: true,
            }),
          ),
          campo(
            't-resumo',
            'Resumo',
            h('input', {
              type: 'text',
              name: 'resumo',
              maxlength: '240',
              autocomplete: 'off',
              value: noticia?.resumo || '',
              required: true,
            }),
            'Uma frase. Aparece na lista de notícias.',
          ),
          campo(
            't-corpo',
            'Texto',
            h('textarea', { name: 'corpo', rows: '8', required: true }, noticia?.corpo || ''),
            'Deixe uma linha em branco entre os parágrafos.',
          ),
        ],
        enviar: async (form) => {
          const e = form.elements;
          const corpo = { titulo: e.titulo.value, resumo: e.resumo.value, corpo: e.corpo.value };
          if (noticia) await api(`/api/noticias/${noticia.id}`, { metodo: 'PATCH', corpo });
          else {
            await api('/api/noticias', { metodo: 'POST', corpo });
            pagina = 1;
          }
          avisar(noticia ? 'Notícia corrigida.' : 'Notícia publicada.');
          listar();
        },
      }),
    );
  }

  async function abrirEdicao(n) {
    try {
      editar(await api(`/api/noticias/${n.id}`));
    } catch (falha) {
      avisar(mensagemDeErro(falha), 'erro');
    }
  }

  async function apagar(n) {
    if (
      !(await confirmar(
        'Apagar esta notícia?',
        `"${n.titulo}" sai do site e não dá para recuperar.`,
        'Apagar notícia',
      ))
    )
      return;
    try {
      await api(`/api/noticias/${n.id}`, { metodo: 'DELETE' });
      avisar('Notícia apagada.');
      listar();
    } catch (falha) {
      avisar(mensagemDeErro(falha), 'erro');
    }
  }

  const corpo = h('div', {});
  function listar() {
    carregar(
      corpo,
      () => api('/api/noticias', { busca: { pagina } }),
      (r) => [
        tabela(
          [
            { nome: 'Título' },
            { nome: 'Publicada em' },
            { nome: 'Por' },
            { nome: 'Ações', direita: true },
          ],
          r.itens.map((n) => [
            n.titulo,
            data(n.publicada_em),
            n.autor,
            h(
              'div',
              { class: 'tabela__acoes' },
              h(
                'a',
                {
                  class: 'botao-icone',
                  href: `/noticias.html#${n.id}`,
                  'aria-label': `Ler ${n.titulo}`,
                  title: 'Ler no site',
                },
                icone('olho'),
              ),
              pode('noticias:editar')
                ? h(
                    'button',
                    {
                      class: 'botao-icone',
                      type: 'button',
                      'aria-label': `Corrigir ${n.titulo}`,
                      title: 'Corrigir',
                      onclick: () => abrirEdicao(n),
                    },
                    icone('lapis'),
                  )
                : null,
              pode('noticias:apagar')
                ? h(
                    'button',
                    {
                      class: 'botao-icone',
                      type: 'button',
                      'aria-label': `Apagar ${n.titulo}`,
                      title: 'Apagar',
                      onclick: () => apagar(n),
                    },
                    icone('lixeira'),
                  )
                : null,
            ),
          ]),
          dormindo('Nenhuma notícia publicada. Escreva a primeira em "Nova notícia".', true),
        ),
        r.total_paginas > 1
          ? h(
              'div',
              { class: 'ferramentas' },
              h(
                'button',
                {
                  class: 'botao botao--fio botao--menor',
                  type: 'button',
                  disabled: r.pagina <= 1,
                  onclick: () => {
                    pagina = r.pagina - 1;
                    listar();
                  },
                },
                'Mais novas',
              ),
              h(
                'span',
                { class: 'secundario pequeno' },
                `Página ${r.pagina} de ${r.total_paginas}`,
              ),
              h(
                'button',
                {
                  class: 'botao botao--fio botao--menor',
                  type: 'button',
                  disabled: r.pagina >= r.total_paginas,
                  onclick: () => {
                    pagina = r.pagina + 1;
                    listar();
                  },
                },
                'Mais antigas',
              ),
            )
          : null,
      ],
    );
  }

  alvo.replaceChildren(
    cabecalho(
      'Notícias',
      'O que você publicar aqui aparece na página de notícias do site.',
      pode('noticias:criar')
        ? h(
            'button',
            { class: 'botao', type: 'button', onclick: () => editar(null) },
            icone('mais'),
            'Nova notícia',
          )
        : null,
    ),
    h(
      'section',
      { class: 'quadro' },
      h('h2', { class: 'so-leitor' }, 'Notícias publicadas'),
      corpo,
    ),
  );
  listar();
}

function vistaAuditoria(alvo) {
  carregar(
    alvo,
    () => api('/api/painel/auditoria'),
    ({ itens }) => [
      cabecalho(
        'Auditoria',
        'O que a administração fez no painel, do mais recente para o mais antigo.',
      ),
      quadro(
        'Registro',
        `${itens.length} ${itens.length === 1 ? 'ação recente' : 'ações recentes'}`,
        tabela(
          [
            { nome: 'Quando' },
            { nome: 'Quem' },
            { nome: 'Ação' },
            { nome: 'Alvo' },
            { nome: 'Detalhe' },
          ],
          itens.map((l) => [
            diaEHora(l.quando),
            l.ator_nome,
            NOMES_DE_ACAO[l.acao] || l.acao,
            l.alvo,
            l.detalhe || '—',
          ]),
          'Ainda não há ações registradas.',
        ),
      ),
    ],
  );
}

function abrirEstrategias(alvo) {
  vistaEstrategias(alvo, {
    pode,
    membro: estado.sessao.membro,
    aoSair: estado.aoSair,
    segurarSaida: (temAlgoSemSalvar) => (estado.segurar = temAlgoSemSalvar),
    avisar,
    confirmar,
    janela,
    campo,
    formularioDeJanela,
    cabecalho,
    tabela,
  });
}

// ---------- Casca e rotas ----------
let principal;

function navegacao(aoClicar) {
  const atual = vistaAtual().id;
  const grupos = [];
  for (const vista of VISTAS.filter(vistaPermitida)) {
    let grupo = grupos.find((g) => g.nome === vista.grupo);
    if (!grupo) {
      grupo = { nome: vista.grupo, itens: [] };
      grupos.push(grupo);
    }
    grupo.itens.push(vista);
  }
  return h(
    'nav',
    { class: 'nav', 'aria-label': 'Painel' },
    grupos.map((g) =>
      h(
        'div',
        { class: 'nav__grupo' },
        h('p', { class: 'nav__titulo' }, g.nome),
        g.itens.map((v) =>
          h(
            'a',
            {
              href: `#/${v.id}`,
              'aria-current': v.id === atual ? 'page' : null,
              onclick: aoClicar,
            },
            icone(v.icone),
            v.rotulo,
          ),
        ),
      ),
    ),
  );
}

function blocoEu() {
  const { membro } = estado.sessao;
  return h(
    'div',
    { class: 'eu' },
    h('strong', {}, membro.nome),
    h('span', { class: 'eu__cargo' }, membro.cargo.nome),
    h('span', { class: 'eu__cargo' }, nomeDoExercito(membro.exercito)),
    h(
      'div',
      { class: 'eu__acoes' },
      h('a', { class: 'botao botao--quieto botao--menor', href: '/' }, 'Ver o site'),
      config.demonstracao
        ? null
        : h(
            'button',
            {
              class: 'botao botao--quieto botao--menor',
              type: 'button',
              onclick: () =>
                janela('Trocar a sua senha', (fechar) =>
                  formularioDeSenha({
                    cancelar: fechar,
                    fechar: () => {
                      fechar();
                      avisar('Senha trocada. Os outros aparelhos precisam entrar de novo.');
                    },
                  }),
                ),
            },
            icone('chave'),
            'Trocar senha',
          ),
      h(
        'button',
        { class: 'botao botao--quieto botao--menor', type: 'button', onclick: sair },
        icone('sair'),
        'Sair',
      ),
    ),
  );
}

const marca = () =>
  h(
    'a',
    { class: 'marca', href: '#/visao', 'aria-label': 'Painel da Casa Targaryen, visão geral' },
    h('img', { src: '/img/logo-96.png', alt: '', width: '36', height: '36' }),
    h('span', {}, 'Targaryen'),
  );

async function sair() {
  try {
    await api('/api/sessao', { metodo: 'DELETE' });
  } catch {
    /* sai mesmo assim */
  }
  location.assign('/entrar.html');
}

function vistaAtual() {
  const id = location.hash.replace(/^#\/?/, '').split('/')[0] || 'visao';
  return VISTAS.find((v) => v.id === id) || VISTAS[0];
}

function ir(focar = false) {
  for (const limpar of estado.aoSair.splice(0)) limpar();
  estado.segurar = null;
  const vista = vistaAtual();
  document.title = `${vista.rotulo} — Painel da Casa Targaryen`;
  for (const nav of document.querySelectorAll('.nav')) {
    const gaveta = nav.closest('dialog');
    nav.replaceWith(navegacao(gaveta ? () => gaveta.close() : null));
  }
  principal.replaceChildren();
  if (!vistaPermitida(vista)) {
    principal.append(
      cabecalho(vista.rotulo),
      recado(
        'Seu cargo não tem permissão para esta parte do painel. Fale com quem cuida dos cargos da casa.',
        'erro',
      ),
    );
  } else {
    vista.desenhar(principal);
  }
  if (focar) principal.focus();
}

function pedirSenhaNova() {
  document.title = 'Escolha a sua senha — Painel da Casa Targaryen';
  document.getElementById('casca').className = 'casca-senha';
  document.getElementById('casca').replaceChildren(
    h(
      'main',
      { class: 'quadro', id: 'conteudo' },
      h('h1', {}, 'Escolha a sua senha'),
      h(
        'p',
        { class: 'secundario' },
        `Que bom ter você na casa, ${estado.sessao.membro.nome}. A senha que você recebeu é provisória: troque para abrir o painel.`,
      ),
      formularioDeSenha({
        provisoria: true,
        cancelar: sair,
        rotuloCancelar: 'Sair',
        fechar: () => location.reload(),
      }),
    ),
  );
}

async function iniciar() {
  estado.sessao = await sessaoAtual();
  if (!estado.sessao) {
    location.replace('/entrar.html');
    return;
  }

  if (estado.sessao.trocar_senha) {
    pedirSenhaNova();
    return;
  }

  const aviso = avisoDemo(
    'Demonstração: dados de exemplo. O que você mudar aqui fica só nesta aba do navegador.',
  );

  const gaveta = h('dialog', { class: 'gaveta', 'aria-label': 'Menu do painel' });
  gaveta.append(
    h(
      'div',
      { class: 'gaveta__miolo' },
      h(
        'div',
        { class: 'gaveta__topo' },
        marca(),
        h(
          'button',
          {
            class: 'botao-icone',
            type: 'button',
            'aria-label': 'Fechar menu',
            onclick: () => gaveta.close(),
          },
          icone('fechar'),
        ),
      ),
      navegacao(() => gaveta.close()),
      blocoEu(),
    ),
  );

  principal = h('main', { class: 'vista', id: 'conteudo', tabindex: '-1' });
  torradas = h('div', { class: 'torradas', 'aria-live': 'polite' });

  document.getElementById('casca').replaceChildren(
    h(
      'aside',
      { class: 'lateral' },
      h('div', { class: 'lateral__topo' }, marca()),
      navegacao(null),
      blocoEu(),
    ),
    h(
      'div',
      { class: 'conteudo' },
      h(
        'header',
        { class: 'barra' },
        marca(),
        h(
          'button',
          {
            class: 'botao botao--quieto botao--menor',
            type: 'button',
            onclick: () => gaveta.showModal(),
          },
          icone('menu'),
          'Menu',
        ),
      ),
      aviso,
      principal,
    ),
    gaveta,
    torradas,
  );

  addEventListener('hashchange', async (evento) => {
    if (estado.segurar?.()) {
      const destino = location.hash;
      history.replaceState(null, '', evento.oldURL);
      const sairDaTela = await confirmar(
        'Sair sem salvar?',
        'O que você mudou nesta estratégia ainda não foi salvo e vai se perder.',
        'Sair sem salvar',
      );
      if (!sairDaTela) return;
      history.replaceState(null, '', destino);
    }
    ir(true);
  });
  ir();
}

iniciar();
