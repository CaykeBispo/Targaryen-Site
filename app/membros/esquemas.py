"""O que entra e o que sai nas operações de membros e cargos."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, field_validator, model_validator

from app.acesso.esquemas import Discord
from app.contas.esquemas import (
    CargoResumido,
    Entrada,
    IdRecebido,
    MembroPublico,
    Nome,
    Usuario,
)
from app.contas.modelos import ESCOPOS

Escopo = Literal[ESCOPOS]


class NovoMembro(Entrada):
    nome: Nome
    usuario: Usuario
    cargo_id: IdRecebido


class MudancaDeCargo(Entrada):
    cargo_id: IdRecebido


class MudancaDeDados(Entrada):
    nome: Nome | None = None
    usuario: Usuario | None = None
    discord: Discord | None = None
    limpar_discord: bool = False

    @model_validator(mode="after")
    def com_alguma_mudanca(self):
        if (
            self.nome is None
            and self.usuario is None
            and self.discord is None
            and not self.limpar_discord
        ):
            raise ValueError("Mande o nome, o usuário ou o Discord")
        return self


class MudancaDeNota(Entrada):
    observacao: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] | None = (
        None
    )


class Reativacao(Entrada):
    cargo_id: IdRecebido


NomeDeCargo = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=40)]


class NovoCargo(Entrada):
    nome: NomeDeCargo


class MudancaNoCargo(Entrada):
    nome: NomeDeCargo | None = None
    escopos: Annotated[list[Escopo], Field(max_length=len(ESCOPOS) * 2)] | None = None

    @field_validator("escopos")
    @classmethod
    def na_ordem_da_lista(cls, valor: list[str] | None) -> list[str] | None:
        return None if valor is None else [e for e in ESCOPOS if e in valor]

    @model_validator(mode="after")
    def com_alguma_mudanca(self):
        if self.nome is None and self.escopos is None:
            raise ValueError("Mande o nome ou as permissões")
        return self


class OrdemNova(Entrada):
    ids: Annotated[list[IdRecebido], Field(min_length=1, max_length=500)]


class SenhaGerada(BaseModel):
    """O usuário vai junto porque quem gerou precisa passar os dois para a pessoa."""

    usuario: str
    senha_provisoria: str


class MembroCadastrado(MembroPublico):
    # Aparece só nesta resposta. O banco guarda apenas o resumo dela.
    senha_provisoria: str


class CargoCompleto(CargoResumido):
    escopos: list[str]
    membros: int


class MembroDesligado(BaseModel):
    id: int
    nome: str
    usuario: str
    cargo: CargoResumido
    exercito: str | None
    desligado_em: datetime


class ListaDeDesligados(BaseModel):
    itens: list[MembroDesligado]
