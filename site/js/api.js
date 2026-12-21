// Toda conversa com o servidor passa por api(). Nenhuma página chama fetch direto.
// O formato de cada operação está no CONTRATO-API.md.
import { config } from './config.js';

export class ErroApi extends Error {
  constructor(status, codigo, mensagem, campos = {}) {
    super(mensagem);
    this.status = status; // 0 = não chegou ao servidor
    this.codigo = codigo;
    this.campos = campos; // erros por campo, quando for validação (422)
  }
}

export async function api(caminho, { metodo = 'GET', corpo, busca } = {}) {
  if (config.demonstracao) {
    const { responder } = await import('./exemplo.js');
    return responder(metodo, caminho, corpo, busca);
  }

  const url = new URL(config.apiUrl + caminho, location.origin);
  for (const [chave, valor] of Object.entries(busca || {})) {
    if (valor != null && valor !== '') url.searchParams.set(chave, valor);
  }

  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), config.tempoLimiteMs);
  let resposta;
  try {
    resposta = await fetch(url, {
      method: metodo,
      credentials: 'same-origin', // a sessão vem em cookie HttpOnly, definido pelo servidor
      headers: corpo ? { 'Content-Type': 'application/json' } : undefined,
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: controle.signal,
    });
  } catch (falha) {
    if (falha.name === 'AbortError')
      throw new ErroApi(0, 'TEMPO_ESGOTADO', 'O servidor demorou demais para responder.');
    throw new ErroApi(0, 'SEM_CONEXAO', 'Sem conexão com o servidor.');
  } finally {
    clearTimeout(relogio);
  }

  if (resposta.status === 204) return null;
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    const erro = dados?.erro || {};
    throw new ErroApi(
      resposta.status,
      erro.codigo || 'ERRO',
      erro.mensagem || '',
      erro.campos || {},
    );
  }
  return dados;
}

// Texto para mostrar ao visitante: diz o que houve e o que fazer.
export function mensagemDeErro(erro) {
  if (!(erro instanceof ErroApi))
    return 'Algo deu errado nesta página. Recarregue e tente de novo.';
  if (erro.codigo === 'SEM_CONEXAO') return 'Sem conexão. Confira sua internet e tente de novo.';
  if (erro.codigo === 'TEMPO_ESGOTADO')
    return 'O servidor demorou para responder. Tente de novo em instantes.';
  if (erro.status === 401) return 'Sua sessão terminou. Entre de novo para continuar.';
  if (erro.status === 403)
    return (
      erro.message ||
      'Seu cargo não tem permissão para isso. Fale com quem cuida dos cargos da casa.'
    );
  if (erro.status === 404) return 'Não encontramos o que você procurava. Pode ter sido removido.';
  if (erro.status === 409)
    return (
      erro.message || 'Isso já foi feito ou mudou enquanto a página estava aberta. Recarregue.'
    );
  if (erro.status === 422) return erro.message || 'Alguns campos precisam de correção.';
  if (erro.status === 429) return 'Muitas tentativas seguidas. Espere um minuto e tente de novo.';
  if (erro.status >= 500) return 'O servidor está com problema. Tente de novo em alguns minutos.';
  return erro.message || 'Não deu certo. Tente de novo.';
}
