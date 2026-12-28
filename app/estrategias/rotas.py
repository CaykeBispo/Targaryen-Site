from typing import Annotated

from fastapi import APIRouter

from app.banco import BancoDep
from app.contas.dependencias import MembroDep, com_algum, com_escopo
from app.contas.esquemas import IdRecebido
from app.contas.modelos import Membro
from app.estrategias import servico
from app.estrategias.esquemas import (
    EstrategiaCompleta,
    EstrategiaCorrigida,
    EstrategiaNaLista,
    EstrategiaRecebida,
    ListaDeEstrategias,
)
from app.estrategias.modelos import Estrategia

rotas = APIRouter(prefix="/api/estrategias", tags=["estratégias"])

QuemCria = Annotated[Membro, com_escopo(servico.ESCOPO)]
QuemMexe = Annotated[Membro, com_algum(servico.ESCOPO, servico.MODERAR)]


def _resumo(e: Estrategia, eu: Membro) -> dict:
    return {
        "id": e.id,
        "nome": e.nome,
        "descricao": e.descricao,
        "publico": e.publico,
        "autor": e.membro.nome,
        "criada_em": e.criada_em,
        "atualizada_em": e.atualizada_em,
        "pode_editar": servico.pode_editar(eu, e),
    }


def _completa(e: Estrategia, eu: Membro) -> EstrategiaCompleta:
    return EstrategiaCompleta(**_resumo(e, eu), versao=e.versao, plano=e.plano)


@rotas.get("")
def listar_estrategias(eu: MembroDep, banco: BancoDep) -> ListaDeEstrategias:
    """Só as que este membro pode ver, da mais nova para a mais antiga."""
    return ListaDeEstrategias(
        itens=[EstrategiaNaLista(**_resumo(e, eu)) for e in servico.listar(banco, eu)]
    )


@rotas.get("/{estrategia_id}")
def ler_estrategia(estrategia_id: IdRecebido, eu: MembroDep, banco: BancoDep) -> EstrategiaCompleta:
    return _completa(servico.buscar(banco, eu, estrategia_id), eu)


@rotas.post("", status_code=201)
def criar_estrategia(
    dados: EstrategiaRecebida, eu: QuemCria, banco: BancoDep
) -> EstrategiaCompleta:
    return _completa(servico.criar(banco, eu, dados), eu)


@rotas.patch("/{estrategia_id}")
def corrigir_estrategia(
    estrategia_id: IdRecebido, dados: EstrategiaCorrigida, eu: QuemMexe, banco: BancoDep
) -> EstrategiaCompleta:
    return _completa(servico.corrigir(banco, eu, estrategia_id, dados), eu)


@rotas.delete("/{estrategia_id}", status_code=204)
def apagar_estrategia(estrategia_id: IdRecebido, eu: QuemMexe, banco: BancoDep) -> None:
    servico.apagar(banco, eu, estrategia_id)
