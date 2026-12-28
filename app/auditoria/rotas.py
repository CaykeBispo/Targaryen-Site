from datetime import datetime
from typing import Annotated

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict

from app.auditoria import servico
from app.banco import BancoDep
from app.contas.dependencias import com_escopo
from app.contas.modelos import Membro

rotas = APIRouter(prefix="/api/painel", tags=["auditoria"])

QuemVe = Annotated[Membro, com_escopo("auditoria:ver")]


class Linha(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    quando: datetime
    ator_nome: str
    acao: str
    alvo: str
    detalhe: str | None


class Lista(BaseModel):
    itens: list[Linha]


@rotas.get("/auditoria")
def listar_auditoria(eu: QuemVe, banco: BancoDep) -> Lista:
    return Lista(itens=[Linha.model_validate(linha) for linha in servico.listar(banco)])
