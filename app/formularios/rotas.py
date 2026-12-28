from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Request, Response
from sqlalchemy import select

from app.auditoria.servico import registrar
from app.banco import BancoDep
from app.contas.dependencias import com_escopo, conferir_algum, membro_atual, membro_logado
from app.contas.esquemas import Entrada, IdRecebido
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

QuemCria = Annotated[Membro, com_escopo("formularios:criar")]
QuemEdita = Annotated[Membro, com_escopo("formularios:editar")]
QuemPublica = Annotated[Membro, com_escopo("formularios:publicar")]
QuemApaga = Annotated[Membro, com_escopo("formularios:apagar")]
QuemAvalia = Annotated[Membro, com_escopo("formularios:avaliar")]
QuemExporta = Annotated[Membro, com_escopo("formularios:exportar")]
Codigo = Annotated[str, Path(pattern=r"^[a-z0-9-]{1,60}$")]
MAXIMO_NA_LISTA = 200
MAXIMO_EXPORTACAO = 1000


class Abertura(Entrada):
    ativo: bool


def incluir_fechados(
    request: Request, resposta: Response, banco: BancoDep, todos: bool = False
) -> bool:
    """A lista é pública; com `todos=1`, inclui os fechados e exige a permissão."""
    if todos:
        membro = membro_atual(membro_logado(request, resposta, banco))
        conferir_algum(
            membro,
            "formularios:criar",
            "formularios:editar",
            "formularios:publicar",
            "formularios:apagar",
        )
    return todos


@rotas.get("/formularios")
def listar_formularios(
    banco: BancoDep, todos: Annotated[bool, Depends(incluir_fechados)]
) -> ListaDeFormularios:
    return ListaDeFormularios(
        itens=[FormularioPublico.model_validate(f) for f in servico.listar(banco, todos)]
    )


@rotas.post("/formularios", status_code=201)
def criar_formulario(dados: FormularioRecebido, eu: QuemCria, banco: BancoDep) -> FormularioPublico:
    formulario = servico.criar(banco, dados)
    registrar(banco, eu, "formulario.criar", formulario.titulo)
    banco.commit()
    return FormularioPublico.model_validate(formulario)


@rotas.post("/formularios/{formulario_id}/duplicar", status_code=201)
def duplicar_formulario(formulario_id: Codigo, eu: QuemCria, banco: BancoDep) -> FormularioPublico:
    original = servico.buscar(banco, formulario_id)
    dados = FormularioRecebido.model_validate(
        {
            "titulo": f"{original.titulo} (cópia)"[:80],
            "descricao": original.descricao,
            "botao": original.botao,
            "icone": original.icone,
            "ativo": False,
            "campos": [
                {
                    "id": None,
                    "tipo": campo["tipo"],
                    "rotulo": campo["rotulo"],
                    "ajuda": campo.get("ajuda", ""),
                    "obrigatorio": campo.get("obrigatorio", True),
                    "opcoes": campo.get("opcoes"),
                }
                for campo in original.campos
            ],
        }
    )
    formulario = servico.criar(banco, dados)
    registrar(banco, eu, "formulario.duplicar", original.titulo, formulario.titulo)
    banco.commit()
    return FormularioPublico.model_validate(formulario)


@rotas.patch("/formularios/{formulario_id}")
def alterar_formulario(
    formulario_id: Codigo, dados: FormularioRecebido, eu: QuemEdita, banco: BancoDep
) -> FormularioPublico:
    formulario = servico.alterar(banco, formulario_id, dados)
    registrar(banco, eu, "formulario.editar", formulario.titulo)
    banco.commit()
    return FormularioPublico.model_validate(formulario)


@rotas.patch("/formularios/{formulario_id}/situacao")
def mudar_situacao(
    formulario_id: Codigo, dados: Abertura, eu: QuemPublica, banco: BancoDep
) -> FormularioPublico:
    formulario = servico.buscar(banco, formulario_id)
    formulario.ativo = dados.ativo
    registrar(
        banco,
        eu,
        "formulario.publicar" if dados.ativo else "formulario.fechar",
        formulario.titulo,
    )
    banco.commit()
    return FormularioPublico.model_validate(formulario)


@rotas.delete("/formularios/{formulario_id}", status_code=204)
def apagar_formulario(formulario_id: Codigo, eu: QuemApaga, banco: BancoDep) -> None:
    formulario = servico.buscar(banco, formulario_id)
    titulo = formulario.titulo
    servico.apagar(banco, formulario_id)
    registrar(banco, eu, "formulario.apagar", titulo)
    banco.commit()


@rotas.post("/formularios/{formulario_id}/respostas", status_code=201)
def enviar_formulario(
    formulario_id: Codigo, dados: Envio, request: Request, banco: BancoDep
) -> EnvioAceito:
    limitar(banco, f"formulario:{ip_do_visitante(request)}", maximo=10, minutos=15)
    return EnvioAceito.model_validate(servico.receber(banco, formulario_id, dados.respostas))


def _respostas(banco: BancoDep, status: str | None, formulario_id: str | None, limite: int):
    consulta = (
        select(Resposta).order_by(Resposta.enviada_em.desc(), Resposta.id.desc()).limit(limite)
    )
    if status:
        consulta = consulta.where(Resposta.status == status)
    if formulario_id:
        consulta = consulta.where(Resposta.formulario_codigo == formulario_id)
    return banco.scalars(consulta)


@rotas.get("/respostas/exportar")
def exportar_respostas(
    eu: QuemExporta,
    banco: BancoDep,
    status: Situacao | None = None,
    formulario_id: Annotated[str | None, Query()] = None,
) -> ListaDeRespostas:
    itens = _respostas(banco, status, formulario_id, MAXIMO_EXPORTACAO)
    return ListaDeRespostas(itens=[RespostaRecebida.model_validate(r) for r in itens])


@rotas.get("/respostas")
def listar_respostas(
    eu: QuemAvalia,
    banco: BancoDep,
    status: Situacao = "pendente",
    formulario_id: Annotated[str | None, Query()] = None,
) -> ListaDeRespostas:
    itens = _respostas(banco, status, formulario_id, MAXIMO_NA_LISTA)
    return ListaDeRespostas(itens=[RespostaRecebida.model_validate(r) for r in itens])


@rotas.patch("/respostas/{resposta_id}")
def avaliar_resposta(
    resposta_id: IdRecebido, dados: Avaliacao, eu: QuemAvalia, banco: BancoDep
) -> RespostaRecebida:
    resposta = banco.get(Resposta, resposta_id)
    if not resposta:
        raise ErroApp(404, "NAO_ENCONTRADO", "Esse formulário recebido não existe.")
    resposta.status = dados.status
    registrar(banco, eu, "formulario.avaliar", resposta.formulario_titulo, dados.status)
    banco.commit()
    return RespostaRecebida.model_validate(resposta)
