"""O que entra e o que sai nas operações de conta, e os tipos usados nos outros assuntos."""

from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

Nome = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=60)]
Usuario = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        to_lower=True,
        min_length=3,
        max_length=30,
        pattern=r"^[A-Za-z0-9.-]+$",
    ),
]
SenhaNova = Annotated[str, Field(min_length=10, max_length=128)]
SenhaDigitada = Annotated[str, Field(min_length=1, max_length=128)]


# Maior inteiro que o JavaScript guarda sem errar; cabe no bigint do Postgres.
MAIOR_ID = 9_007_199_254_740_991
IdRecebido = Annotated[int, Field(ge=1, le=MAIOR_ID)]


def _tem_nulo(valor) -> bool:
    if isinstance(valor, str):
        return "\0" in valor
    if isinstance(valor, dict):
        return any(_tem_nulo(v) for par in valor.items() for v in par)
    return isinstance(valor, list) and any(_tem_nulo(v) for v in valor)


class Entrada(BaseModel):
    """Base do que chega de fora: campo desconhecido é recusado, não ignorado."""

    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)

    @field_validator("*")
    @classmethod
    def sem_caractere_nulo(cls, valor):
        # O Postgres recusa esse caractere em texto, o que viraria erro 500.
        if _tem_nulo(valor):
            raise ValueError("Contém um caractere inválido")
        return valor


class Login(Entrada):
    # Sem conferir o formato: usuário impossível responde igual a senha errada.
    usuario: Annotated[
        str, StringConstraints(strip_whitespace=True, to_lower=True, min_length=1, max_length=60)
    ]
    senha: SenhaDigitada


class TrocaDeSenha(Entrada):
    senha_atual: SenhaDigitada
    senha_nova: SenhaNova


class NovoLider(Entrada):
    nome: Nome
    usuario: Usuario
    senha: SenhaNova


class CargoResumido(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str
    ordem: int


class MembroPublico(BaseModel):
    """O que a API mostra de um membro. Usuário de login e senha nunca saem."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str
    cargo: CargoResumido
    desde: datetime
    em_servico: bool
    exercito: str | None = None


class SessaoAberta(BaseModel):
    membro: MembroPublico
    escopos: list[str]
    trocar_senha: bool
