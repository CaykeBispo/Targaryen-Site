"""O formato do plano de batalha. O campo mede 1600 x 900, com a origem no canto de cima."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, field_validator, model_validator

from app.contas.esquemas import Entrada
from app.estrategias.modelos import PUBLICOS

MAXIMO_DE_PECAS = 60
MAXIMO_DE_MOMENTOS = 20
MAXIMO_DE_DESENHOS = 30
MAXIMO_DE_PONTOS = 24

CASAS = (
    "arryn",
    "baratheon",
    "celtigar",
    "greyjoy",
    "lannister",
    "tully",
    "tyrell",
    "velaryon",
)

Publico = Literal[PUBLICOS]
Casa = Literal[CASAS]
Grupo = Literal["exercito", "mantos_dourados", "mantos_brancos", "nobres", "inimigos"]
Tropa = Literal[
    "nenhuma", "infantaria", "lanceiros", "arqueiros", "cavalaria", "cerco", "batedores", "comando"
]
Formacao = Literal["livre", "linha", "coluna", "cunha", "circulo", "muralha"]
Situacao = Literal["normal", "combate", "escondido", "recuo", "caido", "fora"]
Simbolo = Literal[
    "alvo", "armadilha", "fogo", "acampamento", "torre", "bandeira", "perigo", "observar"
]
Cor = Literal["vermelho", "laranja", "dourado", "prata", "preto"]


def _texto(maximo: int, minimo: int = 0) -> StringConstraints:
    return StringConstraints(strip_whitespace=True, min_length=minimo, max_length=maximo)


Codigo = Annotated[str, StringConstraints(pattern=r"^[a-z0-9]{1,12}$")]
X = Annotated[int, Field(ge=0, le=1600)]
Y = Annotated[int, Field(ge=0, le=900)]
Ponto = tuple[X, Y]


class Peca(Entrada):
    """O que não muda durante a estratégia."""

    id: Codigo
    grupo: Grupo
    casa: Casa | None = None
    nome: Annotated[str, _texto(30)] = ""
    tropa: Tropa = "nenhuma"
    homens: Annotated[int, Field(ge=1, le=99_999)] | None = None
    tamanho: Literal["p", "m", "g"] = "m"
    cor: Cor | None = None

    @model_validator(mode="after")
    def casa_so_do_inimigo(self):
        if (self.grupo == "inimigos") != (self.casa is not None):
            raise ValueError("Só o inimigo tem casa, e ele precisa de uma")
        return self


class Posicao(Entrada):
    """Onde a peça está em um momento, e como chegou ali."""

    x: X
    y: Y
    # Graus no sentido do relógio, 0 é para cima. Vazio: vira sozinha para onde anda.
    giro: Annotated[int, Field(ge=0, le=359)] | None = None
    formacao: Formacao = "livre"
    situacao: Situacao = "normal"
    caminho: Annotated[list[Ponto], Field(default_factory=list, max_length=MAXIMO_DE_PONTOS)]
    espera: Annotated[float, Field(ge=0, le=15)] = 0


class Desenho(Entrada):
    id: Codigo
    tipo: Literal["seta", "linha", "area", "texto", "marca"]
    pontos: Annotated[list[Ponto], Field(min_length=1, max_length=MAXIMO_DE_PONTOS)]
    cor: Cor = "vermelho"
    espessura: Literal["fina", "media", "grossa"] = "media"
    tracejado: bool = False
    texto: Annotated[str, _texto(60)] = ""
    simbolo: Simbolo | None = None
    fica: bool = False


class Momento(Entrada):
    id: Codigo
    titulo: Annotated[str, _texto(60)] = ""
    narracao: Annotated[str, _texto(400)] = ""
    duracao: Annotated[float, Field(ge=0.5, le=15)] = 3
    pausa: Annotated[float, Field(ge=0, le=15)] = 1
    # Só as peças que mudaram neste momento; as outras continuam como estavam.
    posicoes: Annotated[
        dict[Codigo, Posicao], Field(default_factory=dict, max_length=MAXIMO_DE_PECAS)
    ]
    desenhos: Annotated[list[Desenho], Field(default_factory=list, max_length=MAXIMO_DE_DESENHOS)]


class Campo(Entrada):
    luz: Literal["dia", "entardecer", "noite", "nevoa"] = "dia"
    grade: bool = False
    nomes: bool = True
    homens: bool = True
    trajetos: bool = True


class Plano(Entrada):
    campo: Campo = Campo()
    pecas: Annotated[list[Peca], Field(max_length=MAXIMO_DE_PECAS)]
    momentos: Annotated[list[Momento], Field(min_length=1, max_length=MAXIMO_DE_MOMENTOS)]

    @model_validator(mode="after")
    def codigos_batem(self):
        pecas = {p.id for p in self.pecas}
        if len(pecas) != len(self.pecas):
            raise ValueError("Há peças repetidas")
        if len({m.id for m in self.momentos}) != len(self.momentos):
            raise ValueError("Há momentos repetidos")
        if any(m.posicoes.keys() - pecas for m in self.momentos):
            raise ValueError("Há posição de uma peça que não existe")
        return self


class EstrategiaRecebida(Entrada):
    nome: Annotated[str, _texto(80, 3)]
    descricao: Annotated[str, _texto(500)] = ""
    publico: Annotated[list[Publico], Field(max_length=len(PUBLICOS) * 2)]
    plano: Plano

    @field_validator("publico")
    @classmethod
    def sem_repetir(cls, valor: list[str]) -> list[str]:
        """Quem marca "todos" não precisa dos grupos."""
        return ["todos"] if "todos" in valor else [p for p in PUBLICOS if p in valor]


class EstrategiaCorrigida(EstrategiaRecebida):
    versao: Annotated[int, Field(ge=1, le=2_000_000_000)]


class EstrategiaNaLista(BaseModel):
    id: int
    nome: str
    descricao: str
    publico: list[str]
    autor: str
    criada_em: datetime
    atualizada_em: datetime
    pode_editar: bool


class EstrategiaCompleta(EstrategiaNaLista):
    versao: int
    plano: Plano


class ListaDeEstrategias(BaseModel):
    itens: list[EstrategiaNaLista]
