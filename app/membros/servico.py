"""Regras de membros e cargos.

Além da permissão do cargo, vale a hierarquia: ninguém mexe em quem está acima, nem dá a
alguém um cargo acima do seu. Sem isso, quem só pode cadastrar criaria um líder para si.
"""

import secrets

from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auditoria.servico import registrar
from app.banco import agora
from app.contas.modelos import ESCOPOS, Cargo, Membro
from app.contas.servico import encerrar_sessoes, senhas
from app.erros import ErroApp, erro_de_campo
from app.ponto.modelos import Ponto

# Sem letras e números que se confundem ao copiar (0/O, 1/l/i).
LETRAS_DA_SENHA = "abcdefghjkmnpqrstuvwxyz23456789"


def _sortear_senha() -> str:
    return "-".join("".join(secrets.choice(LETRAS_DA_SENHA) for _ in range(4)) for _ in range(3))


def _travar_hierarquia(banco: Session) -> None:
    """Uma mudança de cargo por vez na casa inteira; evita que duas simultâneas se anulem."""
    banco.scalar(select(Cargo.id).where(Cargo.ordem == 1).with_for_update())


def _exigir_alcance(eu: Membro, cargo: Cargo) -> None:
    if cargo.ordem < eu.cargo.ordem:
        raise ErroApp(403, "SEM_PERMISSAO", "Você não pode mexer em um cargo acima do seu.")


def _buscar_cargo(banco: Session, cargo_id: int) -> Cargo:
    cargo = banco.get(Cargo, cargo_id)
    if not cargo:
        raise erro_de_campo("cargo_id", "Escolha um cargo.")
    return cargo


def _buscar_membro(banco: Session, membro_id: int) -> Membro:
    membro = banco.scalar(
        select(Membro).where(Membro.id == membro_id, Membro.desligado_em.is_(None))
    )
    if not membro:
        raise ErroApp(404, "NAO_ENCONTRADO", "Esse membro não está mais na casa.")
    return membro


def _buscar_desligado(banco: Session, membro_id: int) -> Membro:
    membro = banco.scalar(
        select(Membro).where(Membro.id == membro_id, Membro.desligado_em.is_not(None))
    )
    if not membro:
        raise ErroApp(404, "NAO_ENCONTRADO", "Esse membro não está na lista de desligados.")
    return membro


def _manter_um_lider(banco: Session, saindo: Membro) -> None:
    if saindo.cargo.ordem != 1:
        return
    lideres = banco.scalar(
        select(func.count()).where(
            Membro.cargo_id == saindo.cargo_id, Membro.desligado_em.is_(None)
        )
    )
    if lideres <= 1:
        raise ErroApp(409, "CONFLITO", "A casa precisa de pelo menos um membro no primeiro cargo.")


def listar_membros(banco: Session) -> list[Membro]:
    return banco.scalars(
        select(Membro)
        .join(Cargo, Membro.cargo_id == Cargo.id)
        .where(Membro.desligado_em.is_(None))
        .order_by(
            Cargo.ordem,
            Membro.posicao.asc().nulls_last(),
            Membro.nome.collate("pt-BR-x-icu"),
            Membro.id,
        )
    ).all()


def cadastrar(
    banco: Session, eu: Membro, nome: str, usuario: str, cargo_id: int
) -> tuple[Membro, str]:
    """Devolve o membro e a senha provisória, que não dá para ver de novo."""
    senha = _sortear_senha()
    resumo = senhas.hash(senha)
    _travar_hierarquia(banco)
    cargo = _buscar_cargo(banco, cargo_id)
    _exigir_alcance(eu, cargo)
    membro = Membro(
        nome=nome,
        usuario=usuario,
        senha_hash=resumo,
        senha_provisoria=True,
        cargo=cargo,
        origem="cadastro_admin",
    )
    banco.add(membro)
    registrar(banco, eu, "membro.cadastrar", nome, cargo.nome)
    try:
        banco.commit()
    except IntegrityError as e:
        raise erro_de_campo("usuario", "Já existe um membro com esse usuário.") from e
    return membro, senha


def _aplicar_senha_provisoria(banco: Session, membro: Membro) -> str:
    senha = _sortear_senha()
    membro.senha_hash = senhas.hash(senha)
    membro.senha_provisoria = True
    encerrar_sessoes(banco, membro)
    banco.commit()
    return senha


def gerar_senha(banco: Session, eu: Membro, membro_id: int) -> tuple[Membro, str]:
    """Para quem esqueceu a senha: vale uma provisória nova e os logins abertos caem."""
    if membro_id == eu.id:
        raise ErroApp(409, "CONFLITO", 'Para a sua própria senha, use "Trocar senha" no menu.')
    _travar_hierarquia(banco)
    membro = _buscar_membro(banco, membro_id)
    _exigir_alcance(eu, membro.cargo)
    registrar(banco, eu, "membro.senha", membro.nome)
    return membro, _aplicar_senha_provisoria(banco, membro)


def gerar_senha_pelo_terminal(banco: Session, usuario: str) -> str:
    """Só para `app.comandos`: socorre o líder que esqueceu a própria senha."""
    membro = banco.scalar(
        select(Membro).where(Membro.usuario == usuario, Membro.desligado_em.is_(None))
    )
    if not membro:
        raise ErroApp(404, "NAO_ENCONTRADO", "Não há membro ativo com esse usuário.")
    return _aplicar_senha_provisoria(banco, membro)


def mudar_cargo(banco: Session, eu: Membro, membro_id: int, cargo_id: int) -> Membro:
    _travar_hierarquia(banco)
    membro = _buscar_membro(banco, membro_id)
    cargo = _buscar_cargo(banco, cargo_id)
    _exigir_alcance(eu, membro.cargo)
    _exigir_alcance(eu, cargo)
    if cargo.id != membro.cargo_id:
        _manter_um_lider(banco, membro)
        anterior = membro.cargo.nome
        membro.cargo = cargo
        membro.posicao = None  # a posição valia entre os colegas do cargo antigo
        registrar(banco, eu, "membro.cargo", membro.nome, f"{anterior} → {cargo.nome}")
    banco.commit()
    return membro


def desligar(banco: Session, eu: Membro, membro_id: int) -> None:
    if membro_id == eu.id:
        raise ErroApp(409, "CONFLITO", "Você não pode remover a si mesmo.")
    _travar_hierarquia(banco)
    membro = _buscar_membro(banco, membro_id)
    _exigir_alcance(eu, membro.cargo)
    _manter_um_lider(banco, membro)
    momento = agora()
    membro.desligado_em = momento
    aberto = banco.scalar(select(Ponto).where(Ponto.membro_id == membro.id, Ponto.saida.is_(None)))
    if aberto:
        aberto.saida = momento
    encerrar_sessoes(banco, membro)
    registrar(banco, eu, "membro.desligar", membro.nome)
    banco.commit()


def _membros_por_cargo():
    return (
        select(func.count())
        .where(Membro.cargo_id == Cargo.id, Membro.desligado_em.is_(None))
        .correlate(Cargo)
        .scalar_subquery()
    )


def listar_cargos(banco: Session) -> list[tuple[Cargo, int]]:
    return banco.execute(select(Cargo, _membros_por_cargo()).order_by(Cargo.ordem)).all()


def criar_cargo(banco: Session, nome: str, eu: Membro | None = None) -> Cargo:
    _travar_hierarquia(banco)
    ultima = banco.scalar(select(func.max(Cargo.ordem)))
    cargo = Cargo(nome=nome, ordem=ultima + 1, escopos=["ponto:bater"])
    banco.add(cargo)
    if eu:
        registrar(banco, eu, "cargo.criar", nome)
    try:
        banco.commit()
    except IntegrityError as e:
        raise erro_de_campo("nome", "Já existe um cargo com esse nome.") from e
    return cargo


def alterar_cargo(
    banco: Session, eu: Membro, cargo_id: int, nome: str | None, escopos: list[str] | None
) -> tuple[Cargo, int]:
    """Muda o nome, as permissões ou os dois; o que vier `None` fica como está."""
    _travar_hierarquia(banco)
    cargo, membros = _buscar_para_gerenciar(banco, cargo_id)
    _exigir_alcance(eu, cargo)
    if escopos is not None:
        if set(escopos) - set(cargo.escopos) - set(eu.cargo.escopos):
            raise ErroApp(403, "SEM_PERMISSAO", "Você só pode dar permissões que o seu cargo tem.")
        if cargo.ordem == 1 and "cargos:permissoes" not in escopos:
            raise ErroApp(
                409,
                "CONFLITO",
                "O primeiro cargo da casa não pode perder a permissão de mudar permissões.",
            )
        cargo.escopos = escopos
        registrar(banco, eu, "cargo.permissoes", cargo.nome, ", ".join(escopos) or "nenhuma")
    if nome is not None:
        anterior = cargo.nome
        cargo.nome = nome
        registrar(banco, eu, "cargo.renomear", anterior, nome)
    try:
        banco.commit()
    except IntegrityError as e:
        raise erro_de_campo("nome", "Já existe um cargo com esse nome.") from e
    return cargo, membros


def _buscar_para_gerenciar(banco: Session, cargo_id: int) -> tuple[Cargo, int]:
    achado = banco.execute(
        select(Cargo, _membros_por_cargo())
        .where(Cargo.id == cargo_id)
        .execution_options(populate_existing=True)
    ).one_or_none()
    if not achado:
        raise ErroApp(404, "NAO_ENCONTRADO", "Esse cargo não existe.")
    return achado


def _renumerar(banco: Session, ids: list[int]) -> None:
    """Dá a cada cargo a posição dele na lista. O primeiro já está certo e não é tocado."""
    # O banco não aceita duas vezes a mesma posição, nem no meio da troca:
    # primeiro todos vão para longe, depois cada um vai para o seu lugar.
    banco.execute(
        update(Cargo)
        .where(Cargo.id.in_(ids[1:]))
        .values(ordem=Cargo.ordem + 1_000_000)
        .execution_options(synchronize_session=False)
    )
    for posicao, cargo_id in enumerate(ids[1:], start=2):
        banco.execute(
            update(Cargo)
            .where(Cargo.id == cargo_id)
            .values(ordem=posicao)
            .execution_options(synchronize_session=False)
        )


def ordenar_cargos(banco: Session, eu: Membro, ids: list[int]) -> None:
    """Recebe todos os cargos na ordem nova. Só os que ficam abaixo do seu mudam de lugar."""
    _travar_hierarquia(banco)
    atuais = banco.scalars(
        select(Cargo).order_by(Cargo.ordem).execution_options(populate_existing=True)
    ).all()
    if sorted(ids) != sorted(c.id for c in atuais):
        raise ErroApp(409, "CONFLITO", "Os cargos mudaram enquanto a página estava aberta.")
    fixos = [c.id for c in atuais if c.ordem <= eu.cargo.ordem]
    if ids[: len(fixos)] != fixos:
        raise ErroApp(403, "SEM_PERMISSAO", "Você só pode mover cargos abaixo do seu.")
    _renumerar(banco, ids)
    banco.commit()


def ordenar_membros(banco: Session, eu: Membro, cargo_id: int, ids: list[int]) -> None:
    """Recebe todos os membros do cargo na ordem em que devem aparecer."""
    _travar_hierarquia(banco)
    cargo, _ = _buscar_para_gerenciar(banco, cargo_id)
    _exigir_alcance(eu, cargo)
    membros = {
        m.id: m
        for m in banco.scalars(
            select(Membro)
            .where(Membro.cargo_id == cargo_id, Membro.desligado_em.is_(None))
            .execution_options(populate_existing=True)
        )
    }
    if sorted(ids) != sorted(membros):
        raise ErroApp(
            409, "CONFLITO", "As pessoas deste cargo mudaram enquanto a página estava aberta."
        )
    for posicao, membro_id in enumerate(ids, start=1):
        membros[membro_id].posicao = posicao
    banco.commit()


def apagar_cargo(banco: Session, eu: Membro, cargo_id: int) -> None:
    _travar_hierarquia(banco)
    cargo, membros = _buscar_para_gerenciar(banco, cargo_id)
    if cargo.ordem <= eu.cargo.ordem:
        raise ErroApp(403, "SEM_PERMISSAO", "Você só pode apagar cargos abaixo do seu.")
    if membros:
        raise ErroApp(409, "CONFLITO", "Ainda há membros neste cargo. Mude o cargo deles antes.")
    restantes = banco.scalars(
        select(Cargo.id).where(Cargo.id != cargo_id).order_by(Cargo.ordem)
    ).all()
    # Quem já saiu da casa ainda aponta para o cargo; passa para o último, sem efeito nas telas.
    banco.execute(
        update(Membro)
        .where(Membro.cargo_id == cargo_id)
        .values(cargo_id=restantes[-1])
        .execution_options(synchronize_session=False)
    )
    banco.execute(
        delete(Cargo).where(Cargo.id == cargo_id).execution_options(synchronize_session=False)
    )
    _renumerar(banco, restantes)
    registrar(banco, eu, "cargo.apagar", cargo.nome)
    banco.commit()


def mudar_dados(
    banco: Session,
    eu: Membro,
    membro_id: int,
    nome: str | None,
    usuario: str | None,
    discord: str | None,
    limpar_discord: bool = False,
) -> Membro:
    _travar_hierarquia(banco)
    membro = _buscar_membro(banco, membro_id)
    _exigir_alcance(eu, membro.cargo)
    mudancas = []
    if nome is not None and nome != membro.nome:
        mudancas.append(f"nome {membro.nome} → {nome}")
        membro.nome = nome
    if usuario is not None and usuario != membro.usuario:
        mudancas.append(f"usuário {membro.usuario} → {usuario}")
        membro.usuario = usuario
    if limpar_discord:
        if membro.discord:
            mudancas.append("Discord removido")
        membro.discord = None
    elif discord is not None and discord != membro.discord:
        mudancas.append("Discord atualizado")
        membro.discord = discord
    if mudancas:
        registrar(banco, eu, "membro.dados", membro.nome, "; ".join(mudancas))
    try:
        banco.commit()
    except IntegrityError as e:
        raise erro_de_campo("usuario", "Já existe um membro com esse usuário.") from e
    return membro


def mudar_nota(banco: Session, eu: Membro, membro_id: int, observacao: str | None) -> Membro:
    membro = _buscar_membro(banco, membro_id)
    _exigir_alcance(eu, membro.cargo)
    membro.observacao = observacao or None
    registrar(banco, eu, "membro.nota", membro.nome)
    banco.commit()
    return membro


def listar_desligados(banco: Session) -> list[Membro]:
    return banco.scalars(
        select(Membro)
        .where(Membro.desligado_em.is_not(None))
        .order_by(Membro.desligado_em.desc(), Membro.id.desc())
    ).all()


def reativar(banco: Session, eu: Membro, membro_id: int, cargo_id: int) -> Membro:
    _travar_hierarquia(banco)
    membro = _buscar_desligado(banco, membro_id)
    cargo = _buscar_cargo(banco, cargo_id)
    _exigir_alcance(eu, cargo)
    if banco.scalar(
        select(Membro.id).where(Membro.usuario == membro.usuario, Membro.desligado_em.is_(None))
    ):
        raise ErroApp(409, "CONFLITO", "O usuário antigo já está com outra pessoa. Troque antes.")
    membro.desligado_em = None
    membro.cargo = cargo
    membro.posicao = None
    registrar(banco, eu, "membro.reativar", membro.nome, cargo.nome)
    try:
        banco.commit()
    except IntegrityError as e:
        raise ErroApp(409, "CONFLITO", "Não deu para reativar este membro agora.") from e
    return membro


def encerrar_sessoes_de(banco: Session, eu: Membro, membro_id: int) -> None:
    if membro_id == eu.id:
        raise ErroApp(409, "CONFLITO", "Para sair deste aparelho, use Sair no menu.")
    membro = _buscar_membro(banco, membro_id)
    _exigir_alcance(eu, membro.cargo)
    encerrar_sessoes(banco, membro)
    registrar(banco, eu, "membro.sessoes", membro.nome)
    banco.commit()


def duplicar_cargo(banco: Session, eu: Membro, cargo_id: int) -> tuple[Cargo, int]:
    _travar_hierarquia(banco)
    origem, _ = _buscar_para_gerenciar(banco, cargo_id)
    _exigir_alcance(eu, origem)
    base = f"{origem.nome} (cópia)"
    nome = base[:40]
    n = 2
    while banco.scalar(select(Cargo.id).where(func.lower(Cargo.nome) == nome.lower())):
        sufixo = f" {n}"
        nome = f"{base[: 40 - len(sufixo)]}{sufixo}"
        n += 1
    ultima = banco.scalar(select(func.max(Cargo.ordem)))
    # Só copia as permissões que quem duplica também tem.
    escopos = [e for e in ESCOPOS if e in origem.escopos and e in eu.cargo.escopos]
    if "ponto:bater" not in escopos:
        escopos = ["ponto:bater", *escopos]
    cargo = Cargo(nome=nome, ordem=ultima + 1, escopos=escopos)
    banco.add(cargo)
    registrar(banco, eu, "cargo.duplicar", origem.nome, nome)
    banco.commit()
    return cargo, 0
