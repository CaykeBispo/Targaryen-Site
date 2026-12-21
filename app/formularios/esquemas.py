from datetime import datetime
from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    ValidationInfo,
    field_validator,
)

from app.contas.esquemas import Entrada
from app.formularios.modelos import ICONES, SITUACOES

MAXIMO_DE_LETRAS = {"texto": 120, "texto-longo": 1500, "escolha": 120}


def _texto(minimo: int, maximo: int) -> StringConstraints:
    return StringConstraints(strip_whitespace=True, min_length=minimo, max_length=maximo)


class PerguntaRecebida(Entrada):
    id: Annotated[str, StringConstraints(max_length=40)] | None = None
    tipo: Literal["texto", "texto-longo", "escolha"]
    rotulo: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)]
    ajuda: Annotated[str, _texto(0, 160)] = ""
    obrigatorio: bool = True
    opcoes: Annotated[
        list[Annotated[str, _texto(0, 120)]] | None, Field(max_length=50, validate_default=True)
    ] = None

    @field_validator("rotulo")
    @classmethod
    def com_pergunta(cls, valor: str) -> str:
        if not valor:
            raise ValueError("Escreva a pergunta.")
        return valor

    @field_validator("opcoes")
    @classmethod
    def opcoes_da_escolha(cls, valor: list[str] | None, info: ValidationInfo) -> list[str] | None:
        if info.data.get("tipo") != "escolha":
            return None
        unicas = list(dict.fromkeys(o for o in valor or [] if o))
        if len(unicas) < 2:
            raise ValueError("Escreva pelo menos duas opções diferentes, uma por linha.")
        return unicas


class FormularioRecebido(Entrada):
    titulo: Annotated[str, _texto(3, 80)]
    descricao: Annotated[str, _texto(0, 160)] = ""
    botao: Annotated[str, _texto(0, 40)] = ""
    icone: Literal[ICONES] = "pena"
    ativo: bool = True
    campos: Annotated[list[PerguntaRecebida], Field(max_length=30)]

    @field_validator("campos")
    @classmethod
    def com_perguntas(cls, valor: list) -> list:
        if not valor:
            raise ValueError("Adicione pelo menos uma pergunta.")
        return valor


class Pergunta(BaseModel):
    id: str
    tipo: str
    rotulo: str
    ajuda: str
    obrigatorio: bool
    max: int
    opcoes: list[str] | None = None


class FormularioPublico(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str = Field(validation_alias="codigo")
    titulo: str
    descricao: str
    botao: str
    icone: str
    ativo: bool
    campos: list[Pergunta]


class ListaDeFormularios(BaseModel):
    itens: list[FormularioPublico]


class Envio(Entrada):
    respostas: Annotated[
        dict[
            Annotated[str, StringConstraints(max_length=40)],
            Annotated[str, StringConstraints(strip_whitespace=True, max_length=5000)],
        ],
        Field(max_length=60),
    ]


class EnvioAceito(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    status: str


class CampoRespondido(BaseModel):
    rotulo: str
    valor: str


class RespostaRecebida(EnvioAceito):
    formulario_id: str = Field(validation_alias="formulario_codigo")
    formulario_titulo: str
    enviada_em: datetime
    campos: list[CampoRespondido]


class ListaDeRespostas(BaseModel):
    itens: list[RespostaRecebida]


Situacao = Literal[SITUACOES]


class Avaliacao(Entrada):
    status: Situacao
