"""O que entra e o que sai no pedido de acesso e na consulta do nome."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, StringConstraints, field_validator

from app.acesso.modelos import EXERCITOS
from app.contas.esquemas import CargoResumido, Entrada, IdRecebido, Nome, SenhaNova

Exercito = Literal[EXERCITOS]
StatusPedido = Literal["pendente", "aprovado", "recusado"]
SituacaoNome = Literal["membro", "desconhecido", "pendente", "recusado"]

NomeConsulta = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
Discord = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=2,
        max_length=40,
        pattern=r"^[A-Za-z0-9._]{2,32}(#[0-9]{4})?$",
    ),
]
MotivoRecusa = Annotated[str, StringConstraints(strip_whitespace=True, max_length=240)]


class ConsultaDeAcesso(Entrada):
    nome: NomeConsulta


class ConsultaRespondida(BaseModel):
    situacao: SituacaoNome
    nome_rp: str | None = None
    exercito: Exercito | None = None
    motivo: str | None = None
    pode_pedir: bool = False


class NovoPedido(Entrada):
    nome_rp: Nome
    discord: Discord
    senha: SenhaNova
    exercito: Exercito
    juramento: bool

    @field_validator("discord")
    @classmethod
    def discord_minusculo(cls, valor: str) -> str:
        return valor.lower()

    @field_validator("juramento")
    @classmethod
    def precisa_jurar(cls, valor: bool) -> bool:
        if not valor:
            raise ValueError("É preciso jurar lealdade à casa.")
        return valor

    @field_validator("exercito")
    @classmethod
    def exercito_conhecido(cls, valor: str) -> str:
        if valor not in EXERCITOS:
            raise ValueError("Escolha o seu lugar na casa.")
        return valor


class PedidoCriado(BaseModel):
    id: int
    status: Literal["pendente"]
    nome_rp: str
    exercito: Exercito


class PedidoNaFila(BaseModel):
    id: int
    nome_rp: str
    discord: str
    exercito: Exercito
    status: StatusPedido
    jurado_em: datetime
    analisado_em: datetime | None
    motivo_recusa: str | None
    membro_id: int | None


class ListaDePedidos(BaseModel):
    itens: list[PedidoNaFila]


class Liberacao(Entrada):
    cargo_id: IdRecebido | None = None


class Recusa(Entrada):
    motivo: MotivoRecusa | None = None


class MudancaDeExercito(Entrada):
    exercito: Exercito | None = None


class MembroDoPainel(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str
    discord: str | None
    exercito: str | None
    origem: str
    cargo: CargoResumido
    desde: datetime
    em_servico: bool
    usuario: str
    observacao: str | None = None


class ListaDeMembrosDoPainel(BaseModel):
    itens: list[MembroDoPainel]
