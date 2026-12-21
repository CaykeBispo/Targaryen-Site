from typing import Annotated

from fastapi import APIRouter, Depends, Path, Request, Response
from sqlalchemy import select

from app.banco import BancoDep
from app.contas.dependencias import com_escopo, conferir_escopo, membro_atual, membro_logado
from app.contas.esquemas import IdRecebido
from app.contas.modelos import Membro
from app.erros import ErroApp
from app.formularios import servico
from app.formularios.esquemas import (
    Avaliacao,
    Envio,
    EnvioAceito,
    FormularioPublico,
    FormularioRecebido,
    ListaDeFormularios,
    ListaDeRespostas,
    RespostaRecebida,
    Situacao,
)
from app.formularios.modelos import Resposta
from app.limite import ip_do_visitante, limitar

rotas = APIRouter(prefix="/api", tags=["formulários"])

QuemMonta = Annotated[Membro, com_escopo("formularios:gerenciar")]
QuemAvalia = Annotated[Membro, com_escopo("formularios:avaliar")]
Codigo = Annotated[str, Path(pattern=r"^[a-z0-9-]{1,60}$")]
MAXIMO_NA_LISTA = 200


def incluir_fechados(
    request: Request, resposta: Response, banco: BancoDep, todos: bool = False
) -> bool:
    """A lista é pública; com `todos=1`, inclui os fechados e exige a permissão."""
    if todos:
        membro = membro_atual(membro_logado(request, resposta, banco))
        conferir_escopo(membro, "formularios:gerenciar")
    return todos


@rotas.get("/formularios")
def listar_formularios(
    banco: BancoDep, todos: Annotated[bool, Depends(incluir_fechados)]
) -> ListaDeFormularios:
    return ListaDeFormularios(
        itens=[FormularioPublico.model_validate(f) for f in servico.listar(banco, todos)]
    )


@rotas.post("/formularios", status_code=201)
def criar_formulario(
    dados: FormularioRecebido, eu: QuemMonta, banco: BancoDep
) -> FormularioPublico:
    return FormularioPublico.model_validate(servico.criar(banco, dados))


@rotas.patch("/formularios/{formulario_id}")
def alterar_formulario(
    formulario_id: Codigo, dados: FormularioRecebido, eu: QuemMonta, banco: BancoDep
) -> FormularioPublico:
    return FormularioPublico.model_validate(servico.alterar(banco, formulario_id, dados))


@rotas.delete("/formularios/{formulario_id}", status_code=204)
def apagar_formulario(formulario_id: Codigo, eu: QuemMonta, banco: BancoDep) -> None:
    servico.apagar(banco, formulario_id)


@rotas.post("/formularios/{formulario_id}/respostas", status_code=201)
def enviar_formulario(
    formulario_id: Codigo, dados: Envio, request: Request, banco: BancoDep
) -> EnvioAceito:
    limitar(banco, f"formulario:{ip_do_visitante(request)}", maximo=10, minutos=15)
    return EnvioAceito.model_validate(servico.receber(banco, formulario_id, dados.respostas))


@rotas.get("/respostas")
def listar_respostas(
    eu: QuemAvalia, banco: BancoDep, status: Situacao = "pendente"
) -> ListaDeRespostas:
    itens = banco.scalars(
        select(Resposta)
        .where(Resposta.status == status)
        .order_by(Resposta.enviada_em.desc(), Resposta.id.desc())
        .limit(MAXIMO_NA_LISTA)
    )
    return ListaDeRespostas(itens=[RespostaRecebida.model_validate(r) for r in itens])


@rotas.patch("/respostas/{resposta_id}")
def avaliar_resposta(
    resposta_id: IdRecebido, dados: Avaliacao, eu: QuemAvalia, banco: BancoDep
) -> RespostaRecebida:
    resposta = banco.get(Resposta, resposta_id)
    if not resposta:
        raise ErroApp(404, "NAO_ENCONTRADO", "Esse formulário recebido não existe.")
    resposta.status = dados.status
    banco.commit()
    return RespostaRecebida.model_validate(resposta)
