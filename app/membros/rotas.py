from typing import Annotated

from fastapi import APIRouter
from pydantic import BaseModel

from app.banco import BancoDep
from app.contas.dependencias import MembroDep, com_escopo
from app.contas.esquemas import IdRecebido, MembroPublico
from app.contas.modelos import Cargo, Membro
from app.membros import servico
from app.membros.esquemas import (
    CargoCompleto,
    MembroCadastrado,
    MudancaDeCargo,
    MudancaNoCargo,
    NovoCargo,
    NovoMembro,
    OrdemNova,
    SenhaGerada,
)

rotas = APIRouter(prefix="/api", tags=["membros e cargos"])


class ListaDeMembros(BaseModel):
    itens: list[MembroPublico]


class ListaDeCargos(BaseModel):
    itens: list[CargoCompleto]


def _cargo(cargo: Cargo, membros: int) -> CargoCompleto:
    return CargoCompleto(
        id=cargo.id, nome=cargo.nome, ordem=cargo.ordem, escopos=cargo.escopos, membros=membros
    )


@rotas.get("/membros")
def listar_membros(banco: BancoDep) -> ListaDeMembros:
    """Pública: só o que aparece no site."""
    return ListaDeMembros(
        itens=[MembroPublico.model_validate(m) for m in servico.listar_membros(banco)]
    )


@rotas.post("/membros", status_code=201)
def cadastrar_membro(
    dados: NovoMembro, eu: Annotated[Membro, com_escopo("membros:cadastrar")], banco: BancoDep
) -> MembroCadastrado:
    membro, senha = servico.cadastrar(banco, eu, dados.nome, dados.usuario, dados.cargo_id)
    publico = MembroPublico.model_validate(membro)
    return MembroCadastrado(**publico.model_dump(), senha_provisoria=senha)


@rotas.patch("/membros/{membro_id}")
def mudar_cargo(
    membro_id: IdRecebido,
    dados: MudancaDeCargo,
    eu: Annotated[Membro, com_escopo("membros:editar")],
    banco: BancoDep,
) -> MembroPublico:
    return MembroPublico.model_validate(servico.mudar_cargo(banco, eu, membro_id, dados.cargo_id))


@rotas.delete("/membros/{membro_id}", status_code=204)
def remover_membro(
    membro_id: IdRecebido,
    eu: Annotated[Membro, com_escopo("membros:remover")],
    banco: BancoDep,
) -> None:
    servico.desligar(banco, eu, membro_id)


@rotas.post("/membros/{membro_id}/senha")
def gerar_senha(
    membro_id: IdRecebido,
    eu: Annotated[Membro, com_escopo("membros:cadastrar")],
    banco: BancoDep,
) -> SenhaGerada:
    membro, senha = servico.gerar_senha(banco, eu, membro_id)
    return SenhaGerada(usuario=membro.usuario, senha_provisoria=senha)


QuemGerencia = Annotated[Membro, com_escopo("cargos:gerenciar")]


@rotas.get("/cargos")
def listar_cargos(eu: MembroDep, banco: BancoDep) -> ListaDeCargos:
    return ListaDeCargos(itens=[_cargo(c, n) for c, n in servico.listar_cargos(banco)])


@rotas.post("/cargos", status_code=201)
def criar_cargo(dados: NovoCargo, eu: QuemGerencia, banco: BancoDep) -> CargoCompleto:
    return _cargo(servico.criar_cargo(banco, dados.nome), 0)


@rotas.put("/cargos/ordem", status_code=204)
def ordenar_cargos(dados: OrdemNova, eu: QuemGerencia, banco: BancoDep) -> None:
    servico.ordenar_cargos(banco, eu, dados.ids)


@rotas.put("/cargos/{cargo_id}/membros/ordem", status_code=204)
def ordenar_membros(
    cargo_id: IdRecebido, dados: OrdemNova, eu: QuemGerencia, banco: BancoDep
) -> None:
    servico.ordenar_membros(banco, eu, cargo_id, dados.ids)


@rotas.patch("/cargos/{cargo_id}")
def alterar_cargo(
    cargo_id: IdRecebido, dados: MudancaNoCargo, eu: QuemGerencia, banco: BancoDep
) -> CargoCompleto:
    return _cargo(*servico.alterar_cargo(banco, eu, cargo_id, dados.nome, dados.escopos))


@rotas.delete("/cargos/{cargo_id}", status_code=204)
def apagar_cargo(cargo_id: IdRecebido, eu: QuemGerencia, banco: BancoDep) -> None:
    servico.apagar_cargo(banco, eu, cargo_id)
