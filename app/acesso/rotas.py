from typing import Annotated

from fastapi import APIRouter, Query, Request

from app.acesso import servico
from app.acesso.esquemas import (
    ConsultaDeAcesso,
    ConsultaRespondida,
    Liberacao,
    ListaDeMembrosDoPainel,
    ListaDePedidos,
    MembroDoPainel,
    MudancaDeExercito,
    NovoPedido,
    PedidoCriado,
    PedidoNaFila,
    Recusa,
    StatusPedido,
)
from app.banco import BancoDep
from app.contas.dependencias import com_escopo
from app.contas.esquemas import IdRecebido, MembroPublico
from app.contas.modelos import Membro
from app.limite import ip_do_visitante, limitar

rotas = APIRouter(prefix="/api", tags=["acesso"])

QuemVePedidos = Annotated[Membro, com_escopo("pedidos:ver")]
QuemLibera = Annotated[Membro, com_escopo("pedidos:liberar")]
QuemRecusa = Annotated[Membro, com_escopo("pedidos:recusar")]
QuemVeMembros = Annotated[Membro, com_escopo("membros:ver")]
QuemEditaGrupo = Annotated[Membro, com_escopo("membros:editar_grupo")]


def _pedido(p) -> PedidoNaFila:
    return PedidoNaFila(
        id=p.id,
        nome_rp=p.nome_rp,
        discord=p.discord,
        exercito=p.exercito,
        status=p.status,
        jurado_em=p.jurado_em,
        analisado_em=p.analisado_em,
        motivo_recusa=p.motivo_recusa,
        membro_id=p.membro_id,
    )


@rotas.post("/acesso/consultar")
def consultar_nome(
    dados: ConsultaDeAcesso, request: Request, banco: BancoDep
) -> ConsultaRespondida:
    ip = ip_do_visitante(request)
    limitar(banco, f"acesso:{ip}", maximo=30, minutos=15)
    limitar(banco, f"acesso:{ip}:{dados.nome.strip().lower()}", maximo=10, minutos=15)
    return ConsultaRespondida(**servico.consultar(banco, dados.nome))


@rotas.post("/acesso/pedidos", status_code=201)
def enviar_pedido(dados: NovoPedido, request: Request, banco: BancoDep) -> PedidoCriado:
    ip = ip_do_visitante(request)
    limitar(banco, f"pedido:{ip}", maximo=8, minutos=15)
    pedido = servico.criar_pedido(banco, dados.nome_rp, dados.discord, dados.senha, dados.exercito)
    return PedidoCriado(
        id=pedido.id, status="pendente", nome_rp=pedido.nome_rp, exercito=pedido.exercito
    )


@rotas.get("/acesso/pedidos")
def listar_pedidos(
    eu: QuemVePedidos,
    banco: BancoDep,
    status: Annotated[StatusPedido, Query()] = "pendente",
) -> ListaDePedidos:
    servico.garantir_recrutas(banco)
    return ListaDePedidos(itens=[_pedido(p) for p in servico.listar_pedidos(banco, status)])


@rotas.post("/acesso/pedidos/{pedido_id}/liberar")
def liberar_pedido(
    pedido_id: IdRecebido, dados: Liberacao, eu: QuemLibera, banco: BancoDep
) -> MembroPublico:
    return MembroPublico.model_validate(servico.liberar(banco, eu, pedido_id, dados.cargo_id))


@rotas.post("/acesso/pedidos/{pedido_id}/recusar")
def recusar_pedido(
    pedido_id: IdRecebido, dados: Recusa, eu: QuemRecusa, banco: BancoDep
) -> PedidoNaFila:
    return _pedido(servico.recusar(banco, eu, pedido_id, dados.motivo))


@rotas.get("/painel/membros")
def membros_do_painel(eu: QuemVeMembros, banco: BancoDep) -> ListaDeMembrosDoPainel:
    return ListaDeMembrosDoPainel(
        itens=[
            MembroDoPainel.model_validate(m, from_attributes=True)
            for m in servico.listar_membros_do_painel(banco)
        ]
    )


@rotas.patch("/membros/{membro_id}/exercito")
def mudar_exercito(
    membro_id: IdRecebido, dados: MudancaDeExercito, eu: QuemEditaGrupo, banco: BancoDep
) -> MembroPublico:
    return MembroPublico.model_validate(
        servico.mudar_exercito(banco, eu, membro_id, dados.exercito)
    )
