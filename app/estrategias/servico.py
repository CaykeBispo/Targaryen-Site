"""Quem vê e quem mexe em cada estratégia.

Vê: o autor, quem está no público escolhido e, fora os rascunhos, quem pode corrigir.
Corrige e apaga: quem tem a permissão e é o autor, ou tem cargo acima do dele.
"""

from sqlalchemy import ColumnElement, and_, or_, select
from sqlalchemy.orm import Session, defer

from app.banco import agora
from app.contas.modelos import Cargo, Membro
from app.erros import ErroApp
from app.estrategias.esquemas import EstrategiaCorrigida, EstrategiaRecebida
from app.estrategias.modelos import Estrategia

ESCOPO = "estrategias:criar"
MODERAR = "estrategias:moderar"
MAXIMO_NA_LISTA = 200


def _manda_no_autor(eu: Membro, autor: Membro) -> bool:
    return eu.cargo.ordem == 1 or eu.cargo.ordem < autor.cargo.ordem


def pode_editar(eu: Membro, estrategia: Estrategia) -> bool:
    if estrategia.autor_id == eu.id:
        return ESCOPO in eu.cargo.escopos
    if not estrategia.publico:
        return False
    if MODERAR in eu.cargo.escopos:
        return True
    return ESCOPO in eu.cargo.escopos and _manda_no_autor(eu, estrategia.membro)


def _visivel_para(eu: Membro) -> ColumnElement[bool]:
    condicoes = [Estrategia.autor_id == eu.id, Estrategia.publico.contains(["todos"])]
    if eu.exercito:
        condicoes.append(Estrategia.publico.contains([eu.exercito]))
    publicada = Estrategia.publico != []
    if MODERAR in eu.cargo.escopos:
        condicoes.append(publicada)
    elif ESCOPO in eu.cargo.escopos:
        if eu.cargo.ordem == 1:
            condicoes.append(publicada)
        else:
            abaixo = Membro.cargo.has(Cargo.ordem > eu.cargo.ordem)
            condicoes.append(and_(publicada, Estrategia.membro.has(abaixo)))
    return or_(*condicoes)


def listar(banco: Session, eu: Membro) -> list[Estrategia]:
    return banco.scalars(
        select(Estrategia)
        .options(defer(Estrategia.plano))
        .where(_visivel_para(eu))
        .order_by(Estrategia.criada_em.desc(), Estrategia.id.desc())
        .limit(MAXIMO_NA_LISTA)
    ).all()


def buscar(banco: Session, eu: Membro, estrategia_id: int, travar: bool = False) -> Estrategia:
    """Estratégia de outro grupo responde como se não existisse, para não revelar o plano."""
    consulta = select(Estrategia).where(Estrategia.id == estrategia_id, _visivel_para(eu))
    if travar:
        consulta = consulta.with_for_update(of=Estrategia)
    estrategia = banco.scalar(consulta)
    if not estrategia:
        raise ErroApp(404, "NAO_ENCONTRADO", "Essa estratégia não existe mais.")
    return estrategia


def _buscar_para_mexer(banco: Session, eu: Membro, estrategia_id: int) -> Estrategia:
    estrategia = buscar(banco, eu, estrategia_id, travar=True)
    if not pode_editar(eu, estrategia):
        raise ErroApp(403, "SEM_PERMISSAO", "Só o autor ou um cargo acima dele mexe aqui.")
    return estrategia


def _aplicar(estrategia: Estrategia, dados: EstrategiaRecebida) -> None:
    estrategia.nome = dados.nome
    estrategia.descricao = dados.descricao
    estrategia.publico = dados.publico
    estrategia.plano = dados.plano.model_dump(mode="json")


def criar(banco: Session, eu: Membro, dados: EstrategiaRecebida) -> Estrategia:
    estrategia = Estrategia(membro=eu)
    _aplicar(estrategia, dados)
    banco.add(estrategia)
    banco.commit()
    return estrategia


def corrigir(
    banco: Session, eu: Membro, estrategia_id: int, dados: EstrategiaCorrigida
) -> Estrategia:
    """O autor e a data de criação continuam os originais."""
    estrategia = _buscar_para_mexer(banco, eu, estrategia_id)
    if estrategia.versao != dados.versao:
        raise ErroApp(
            409,
            "CONFLITO",
            "Outra pessoa salvou esta estratégia enquanto você editava. "
            "Salve a sua como cópia ou recarregue para ver a versão nova.",
        )
    if not dados.publico and estrategia.autor_id != eu.id:
        # Rascunho só o autor vê: quem corrige perderia a estratégia de vista ao salvar.
        raise ErroApp(409, "CONFLITO", "Só o autor pode transformar a estratégia em rascunho.")
    _aplicar(estrategia, dados)
    estrategia.versao += 1
    estrategia.atualizada_em = agora()
    banco.commit()
    return estrategia


def apagar(banco: Session, eu: Membro, estrategia_id: int) -> None:
    banco.delete(_buscar_para_mexer(banco, eu, estrategia_id))
    banco.commit()
