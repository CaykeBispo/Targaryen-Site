from typing import Annotated

from fastapi import APIRouter
from pydantic import BaseModel

from app.banco import BancoDep
from app.contas.dependencias import MembroDep, com_algum, com_escopo, conferir_escopo
from app.contas.esquemas import IdRecebido, MembroPublico
from app.contas.modelos import Cargo, Membro
from app.membros import servico
from app.membros.esquemas import (
    CargoCompleto,
    ListaDeDesligados,
    MembroCadastrado,
    MembroDesligado,
    MudancaDeCargo,
    MudancaDeDados,
    MudancaDeNota,
    MudancaNoCargo,
    NovoCargo,
    NovoMembro,
    OrdemNova,
    Reativacao,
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
    eu: Annotated[Membro, com_escopo("membros:editar_cargo")],
    banco: BancoDep,
) -> MembroPublico:
    return MembroPublico.model_validate(servico.mudar_cargo(banco, eu, membro_id, dados.cargo_id))


@rotas.patch("/membros/{membro_id}/dados")
def mudar_dados(
    membro_id: IdRecebido,
    dados: MudancaDeDados,
    eu: Annotated[Membro, com_escopo("membros:editar_dados")],
    banco: BancoDep,
) -> MembroPublico:
    return MembroPublico.model_validate(
        servico.mudar_dados(
            banco,
            eu,
            membro_id,
            dados.nome,
            dados.usuario,
            dados.discord,
            dados.limpar_discord,
        )
    )


@rotas.patch("/membros/{membro_id}/nota")
def mudar_nota(
    membro_id: IdRecebido,
    dados: MudancaDeNota,
    eu: Annotated[Membro, com_escopo("membros:notas")],
    banco: BancoDep,
) -> dict:
    membro = servico.mudar_nota(banco, eu, membro_id, dados.observacao)
    return {"id": membro.id, "observacao": membro.observacao}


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
    eu: Annotated[Membro, com_escopo("membros:resetar_senha")],
    banco: BancoDep,
) -> SenhaGerada:
    membro, senha = servico.gerar_senha(banco, eu, membro_id)
    return SenhaGerada(usuario=membro.usuario, senha_provisoria=senha)


@rotas.post("/membros/{membro_id}/sessoes/encerrar", status_code=204)
def encerrar_sessoes(
    membro_id: IdRecebido,
    eu: Annotated[Membro, com_escopo("sessoes:encerrar")],
    banco: BancoDep,
) -> None:
    servico.encerrar_sessoes_de(banco, eu, membro_id)


@rotas.get("/painel/desligados")
def listar_desligados(
    eu: Annotated[Membro, com_escopo("membros:reativar")], banco: BancoDep
) -> ListaDeDesligados:
    return ListaDeDesligados(
        itens=[
            MembroDesligado(
                id=m.id,
                nome=m.nome,
                usuario=m.usuario,
                cargo={"id": m.cargo.id, "nome": m.cargo.nome, "ordem": m.cargo.ordem},
                exercito=m.exercito,
                desligado_em=m.desligado_em,
            )
            for m in servico.listar_desligados(banco)
        ]
    )


@rotas.post("/membros/{membro_id}/reativar")
def reativar_membro(
    membro_id: IdRecebido,
    dados: Reativacao,
    eu: Annotated[Membro, com_escopo("membros:reativar")],
    banco: BancoDep,
) -> MembroPublico:
    return MembroPublico.model_validate(servico.reativar(banco, eu, membro_id, dados.cargo_id))


@rotas.get("/cargos")
def listar_cargos(eu: MembroDep, banco: BancoDep) -> ListaDeCargos:
    return ListaDeCargos(itens=[_cargo(c, n) for c, n in servico.listar_cargos(banco)])


@rotas.post("/cargos", status_code=201)
def criar_cargo(
    dados: NovoCargo, eu: Annotated[Membro, com_escopo("cargos:criar")], banco: BancoDep
) -> CargoCompleto:
    return _cargo(servico.criar_cargo(banco, dados.nome, eu), 0)


@rotas.post("/cargos/{cargo_id}/duplicar", status_code=201)
def duplicar_cargo(
    cargo_id: IdRecebido,
    eu: Annotated[Membro, com_escopo("cargos:criar")],
    banco: BancoDep,
) -> CargoCompleto:
    return _cargo(*servico.duplicar_cargo(banco, eu, cargo_id))


@rotas.put("/cargos/ordem", status_code=204)
def ordenar_cargos(
    dados: OrdemNova, eu: Annotated[Membro, com_escopo("cargos:ordenar")], banco: BancoDep
) -> None:
    servico.ordenar_cargos(banco, eu, dados.ids)


@rotas.put("/cargos/{cargo_id}/membros/ordem", status_code=204)
def ordenar_membros(
    cargo_id: IdRecebido,
    dados: OrdemNova,
    eu: Annotated[Membro, com_escopo("cargos:ordenar")],
    banco: BancoDep,
) -> None:
    servico.ordenar_membros(banco, eu, cargo_id, dados.ids)


@rotas.patch("/cargos/{cargo_id}")
def alterar_cargo(
    cargo_id: IdRecebido,
    dados: MudancaNoCargo,
    eu: Annotated[Membro, com_algum("cargos:editar", "cargos:permissoes")],
    banco: BancoDep,
) -> CargoCompleto:
    if dados.nome is not None:
        conferir_escopo(eu, "cargos:editar")
    if dados.escopos is not None:
        conferir_escopo(eu, "cargos:permissoes")
    return _cargo(*servico.alterar_cargo(banco, eu, cargo_id, dados.nome, dados.escopos))


@rotas.delete("/cargos/{cargo_id}", status_code=204)
def apagar_cargo(
    cargo_id: IdRecebido, eu: Annotated[Membro, com_escopo("cargos:apagar")], banco: BancoDep
) -> None:
    servico.apagar_cargo(banco, eu, cargo_id)
