"""Desenha o ovo de dragão da página inicial e a rachadura que separa as seções.

Uso: uv run --no-project --with numpy --with scipy --with pillow python ferramentas/gerar_ovo.py

Gera site/img/ovo.webp (casca), site/img/ovo-rachadura.webp (só a luz, para pulsar por cima)
e site/img/rachadura.svg. As medidas seguem o quadro de 240 x 320 que o js/dragao.js usa
para quebrar a casca: se mudar TRONCO ou RAMOS, mude também os PEDACOS de lá.
"""

from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

SAIDA = Path(__file__).resolve().parent.parent / "site" / "img"
ESCALA = 4  # desenha grande e reduz, para a borda sair lisa
FINAL = (840, 1120)
LARGURA, ALTURA = 240 * ESCALA, 320 * ESCALA
sorte = np.random.default_rng(29)

TRONCO = [
    (6, 201), (14, 196), (40, 186), (58, 199), (84, 178), (101, 186), (126, 160),
    (149, 171), (168, 150), (193, 156), (214, 134), (234, 126),
]  # fmt: skip
RAMOS = [
    [(126, 160), (120, 138), (131, 118), (122, 92), (129, 74)],
    [(101, 186), (108, 208), (97, 231), (106, 252), (100, 268)],
    [(168, 150), (178, 176), (172, 196), (184, 214)],
]


def borrar(imagem, medida):
    """Desfoque com o tamanho nas medidas de 240 x 320, para não depender da ESCALA."""
    return gaussian_filter(imagem, medida * ESCALA)


def suave(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------- Rachadura: cada trecho é quebrado ao meio e empurrado para o lado ----------
def entortar(pontos, forca=0.17, vezes=4):
    p = np.array(pontos, float)
    for _ in range(vezes):
        d = np.diff(p, axis=0)
        lado = np.stack([-d[:, 1], d[:, 0]], 1)
        meio = p[:-1] + d * sorte.uniform(0.35, 0.65, (len(d), 1))
        meio += lado * sorte.normal(0, forca, (len(d), 1))
        novo = np.empty((len(p) + len(meio), 2))
        novo[::2], novo[1::2] = p, meio
        p = novo
    return p


def rachaduras():
    """Lista de (pontos, meia largura no começo, meia largura no fim), em medidas de 240 x 320."""
    tronco = entortar(TRONCO)
    linhas = [(tronco[: len(tronco) // 2], 0.5, 2.0), (tronco[len(tronco) // 2 - 1 :], 2.0, 0.4)]
    for ramo, largura in zip(RAMOS, (1.45, 1.3, 1.0), strict=True):
        linhas.append((entortar(ramo), largura, 0.2))
    # Fios finos que saem do meio das rachaduras maiores.
    for pontos, a, _ in list(linhas):
        for _ in range(4):
            i = sorte.integers(len(pontos) // 6, len(pontos) - 4)
            rumo = pontos[i + 3] - pontos[i]
            rumo = rumo / (np.hypot(*rumo) + 1e-6)
            giro = sorte.choice([-1, 1]) * sorte.uniform(0.6, 1.25)
            c, s = np.cos(giro), np.sin(giro)
            rumo = np.array([c * rumo[0] - s * rumo[1], s * rumo[0] + c * rumo[1]])
            fim = pontos[i] + rumo * sorte.uniform(9, 24)
            meio = (pontos[i] + fim) / 2 + sorte.normal(0, 2.2, 2)
            linhas.append((entortar([pontos[i], meio, fim], 0.2, 3), 0.35 + a * 0.25, 0.1))
    return linhas


def distancia_da_rachadura(X, Y):
    """Distância até a borda da fenda (negativa dentro dela) e até o centro."""
    pontos, larguras = [], []
    for linha, a, b in rachaduras():
        passo = np.hypot(*np.diff(linha, axis=0).T)
        s = np.concatenate([[0], np.cumsum(passo)])
        t = np.linspace(0, s[-1], int(s[-1] * 5) + 2)
        pontos.append(np.stack([np.interp(t, s, linha[:, 0]), np.interp(t, s, linha[:, 1])], 1))
        larguras.append(a + (b - a) * t / s[-1])
    pontos, larguras = np.concatenate(pontos), np.concatenate(larguras)
    larguras = larguras * sorte.uniform(0.75, 1.25, len(larguras))
    d, i = cKDTree(pontos).query(np.stack([X.ravel(), Y.ravel()], 1), k=4, workers=2)
    return (d - larguras[i]).min(1).reshape(X.shape), d[:, 0].reshape(X.shape)


# ---------- Casca ----------
def perfil(y):
    """Meia largura do ovo em cada altura: ponta estreita em cima, barriga embaixo do meio."""
    v = np.clip((y - 160) / 150, -1, 1)
    teta = np.arccos(-v)
    return 109 * np.sin(teta) * (1 - 0.13 * np.cos(teta))


def escamas(X, Y, raio, longitude):
    """Altura do relevo, número da escama e distância da borda dela, em cada ponto."""
    altura = np.zeros(X.shape)
    tinta = np.full(X.shape, 0.4)
    borda = np.zeros(X.shape)
    # Fileiras de baixo para cima: a de cima cobre a raiz da de baixo, como telhado.
    fileiras, y = [], 14.0
    while y < 312:
        tamanho = 7.5 + 17 * suave(y, 5, 215) - 4 * suave(y, 250, 310)
        fileiras.append((y, tamanho))
        y += tamanho * 0.56
    for n, (y0, tamanho) in reversed(list(enumerate(fileiras))):
        r0 = float(perfil(np.array(y0 + tamanho * 0.3)))
        quantas = max(5, round(2 * np.pi * r0 / (tamanho * 0.98)))
        for k in range(quantas):
            centro = (k + 0.5 * (n % 2) + sorte.normal(0, 0.13)) * 2 * np.pi / quantas - np.pi
            medida = tamanho * sorte.uniform(0.84, 1.24)
            cy = y0 + sorte.normal(0, tamanho * 0.09)
            cor, inclina = sorte.random(), sorte.normal(0, 0.16)
            if abs(centro) > np.pi / 2 + 0.35:
                continue
            cx = 120 + r0 * np.sin(centro)
            x1, x2 = (np.array([cx - medida, cx + medida]) * ESCALA).astype(int).clip(0, LARGURA)
            y1, y2 = (
                (np.array([cy - medida * 0.5, cy + medida * 1.35]) * ESCALA)
                .astype(int)
                .clip(0, ALTURA)
            )
            if x2 <= x1 or y2 <= y1:
                continue
            q = np.s_[y1:y2, x1:x2]
            b = (Y[q] - cy) / (medida * 1.12)  # 0 na raiz, 1 na ponta
            a = (longitude[q] - centro) * np.maximum(raio[q], 1) / (medida * 0.6) + inclina * b
            forma = np.where(
                b < 0.25, 1.0, np.clip(1 - np.clip((b - 0.25) / 0.75, 0, 1) ** 1.9, 0, 1) ** 0.72
            )
            forma = np.where((b < -0.3) | (b > 1), 0, forma)
            dentro = np.abs(a) < forma
            u = np.abs(a) / np.maximum(forma, 1e-3)
            folga = np.clip(1 - u, 0, 1)
            quilha = 0.16 * np.exp(-((a / 0.13) ** 2)) * suave(b, 0, 0.35) * (1 - suave(b, 0.7, 1))
            h = (
                (0.30 + 0.62 * np.clip(b, 0, 1)) * (1 - np.clip(u, 0, 1) ** 2.6) ** 0.55
                + quilha
                + 0.12
            )
            altura[q] = np.where(dentro, h * medida * 0.17, altura[q])
            tinta[q] = np.where(dentro, cor, tinta[q])
            borda[q] = np.where(dentro, folga, borda[q])
    return altura, tinta, borda


def normalizar(*v):
    n = np.sqrt(sum(c * c for c in v)) + 1e-9
    return [c / n for c in v]


def ruido(sigma):
    r = borrar(sorte.normal(size=(ALTURA, LARGURA)), sigma)
    return r / r.std()


def salvar(cor, alfa, nome, qualidade):
    rgba = np.dstack([np.clip(cor, 0, 1), np.clip(alfa, 0, 1)])
    premult = rgba.copy()
    premult[..., :3] *= rgba[..., 3:]
    partes = [
        np.asarray(Image.fromarray(premult[..., i].astype("f4")).resize(FINAL, Image.LANCZOS))
        for i in range(4)
    ]
    a = partes[3]
    final = np.dstack([*(p / np.maximum(a, 1e-4) for p in partes[:3]), a])
    imagem = Image.fromarray((np.clip(final, 0, 1) * 255 + 0.5).astype("u1"), "RGBA")
    imagem.save(SAIDA / nome, quality=qualidade, method=6)
    print(nome, (SAIDA / nome).stat().st_size // 1024, "KB")


def desenhar_ovo():
    Y, X = np.mgrid[0:ALTURA, 0:LARGURA] / ESCALA
    raio = perfil(Y)
    dx = X - 120
    dentro = np.abs(dx) < raio
    alfa = np.clip((raio - np.abs(dx)) * 2.2, 0, 1) * ((Y > 10) & (Y < 310))
    seno = np.clip(dx / np.maximum(raio, 1e-3), -1, 1)
    longitude = np.arcsin(seno)
    z = np.sqrt(np.clip(raio**2 - dx**2, 0, None))
    inclinacao = np.gradient(raio, 1 / ESCALA, axis=0)
    nx, ny, nz = normalizar(dx, -raio * np.clip(inclinacao, -6, 6), z + 1e-3)

    altura, tinta, borda = escamas(X, Y, raio, longitude)
    d, _ = distancia_da_rachadura(X, Y)
    # A casca lasca perto da fenda: a beirada levanta um pouco e a fenda afunda.
    altura = altura + 1.1 * np.exp(-((np.clip(d, 0, None) / 2.2) ** 2)) * (d > 0)
    altura = altura - 5 * suave(-d, -0.5, 0.9)
    altura = altura + 0.055 * ruido(0.55) + 0.02 * ruido(0.25)

    lisa = borrar(altura, 0.25)
    gy, gx = np.gradient(lisa, 1 / ESCALA)
    # Longe do centro a escama está de lado: o relevo pesa menos, senão a borda vira ruído.
    peso = 1.25 * suave(nz, 0.02, 0.45)
    rx, ry, rz = normalizar(nx - gx * peso, ny - gy * peso, nz)

    luz = normalizar(-0.62, -0.62, 0.55)
    volume = np.clip(nx * luz[0] + ny * luz[1] + nz * luz[2], 0, 1)
    direta = np.clip(rx * luz[0] + ry * luz[1] + rz * luz[2], 0, 1)
    meio = normalizar(luz[0], luz[1], luz[2] + 1)
    brilho = np.clip(rx * meio[0] + ry * meio[1] + rz * meio[2], 0, 1)
    oclusao = np.exp(-0.75 * np.clip(borrar(altura, 2.2) - altura, 0, None))
    vao = 0.3 + 0.7 * suave(borda, 0.0, 0.16)

    # Vermelho muito escuro e preto, cada escama com o seu tom.
    preto, vinho = np.array([0.010, 0.006, 0.007]), np.array([0.098, 0.005, 0.008])
    mistura = np.clip(0.06 + 0.98 * tinta**1.5 + 0.07 * ruido(7), 0, 1)[..., None]
    base = preto * (1 - mistura) + vinho * mistura
    ilumina = (0.03 + 1.75 * direta**1.15 * suave(volume, 0.0, 0.75)) * oclusao * vao
    cor = base * ilumina[..., None]
    lustro = (0.13 * brilho**42 + 0.012 * brilho**10) * suave(volume, 0.1, 0.8) * oclusao * vao
    cor = cor + lustro[..., None] * np.array([1.0, 0.70, 0.70])
    # Calor da brasa no chão, batendo por baixo e na borda da sombra.
    chao = np.clip(ry * 0.8 + rx * 0.25 - 0.1, 0, 1) ** 1.6 * suave(Y, 190, 312) * oclusao
    cor = cor + chao[..., None] * np.array([0.075, 0.007, 0.002])

    fenda = suave(-d, -0.35, 0.35)[..., None]
    cor = cor * (1 - fenda) + np.array([0.05, 0.006, 0.002]) * fenda
    cor = cor * (0.55 + 0.45 * suave(d, 0.2, 1.8))[..., None]
    salvar(np.clip(cor, 0, 1) ** (1 / 2.2), alfa * dentro, "ovo.webp", 88)

    # A luz: miolo quase branco, borda laranja e o vazamento que lambe as escamas vizinhas.
    fora = np.clip(d, 0, None)
    # A escama virada para a fenda pega mais luz: é o que faz o brilho parecer estar na casca.
    ddy, ddx = np.gradient(borrar(d, 0.7), 1 / ESCALA)
    virada = np.clip(0.55 + 0.9 * (-(rx - nx) * ddx - (ry - ny) * ddy), 0.12, 1.5)
    vaza = (0.55 * np.exp(-fora / 2.6) + 0.10 * np.exp(-fora / 10)) * virada * vao * oclusao
    vaza = vaza * (1 - fenda[..., 0])
    miolo = suave(-d, -0.2, 0.9)
    intenso = fenda[..., 0]
    emite = (
        vaza[..., None] * np.array([1.0, 0.13, 0.012])
        + intenso[..., None] * np.array([1.0, 0.19, 0.015])
        + miolo[..., None] * np.array([0.25, 0.36, 0.10])
    )
    emite = np.clip(emite, 0, 1) ** (1 / 2.2)
    forca = emite.max(2)
    forca = np.where(forca < 0.03, 0, forca)
    cor = emite / np.maximum(forca, 1e-3)[..., None]
    salvar(cor, forca * alfa * dentro, "ovo-rachadura.webp", 66)


def desenhar_divisor():
    """A mesma rachadura, deitada, entre a abertura e o resto da página."""
    x = np.linspace(0, 1200, 15)
    x[1:-1] += sorte.uniform(-26, 26, 13)
    y = 20 + np.clip(sorte.normal(0, 5.5, 15), -9, 9)
    tronco = entortar(np.stack([x, y], 1), 0.05, 4)
    riscos = [tronco]
    for i in (38, 71, 104, 139, 168, 196):
        lado = sorte.choice([-1, 1])
        p = tronco[i]
        fim = p + np.array([sorte.uniform(14, 44), lado * sorte.uniform(8, 13)])
        riscos.append(entortar([p, (p + fim) / 2 + sorte.normal(0, 2, 2), fim], 0.12, 2))
    caminho = " ".join("M" + " L".join(f"{a:.0f} {b:.1f}" for a, b in r) for r in riscos)

    def degrade(nome, cor):
        pontas = "".join(
            f'<stop offset="{o}" stop-color="{cor}" stop-opacity="{op}"/>'
            for o, op in ((0, 0), (0.12, 1), (0.88, 1), (1, 0))
        )
        return (
            f'<linearGradient id="{nome}" gradientUnits="userSpaceOnUse" x1="0" x2="1200" '
            f'y1="0" y2="0">{pontas}</linearGradient>'
        )

    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 40" preserveAspectRatio="none">'
        f"<defs>{degrade('g', '#ff5a1f')}{degrade('c', '#ffb27a')}"
        '<filter id="b" x="-5%" y="-200%" width="110%" height="500%">'
        '<feGaussianBlur stdDeviation="4"/></filter></defs>'
        '<g fill="none" stroke-linejoin="round" stroke-linecap="round">'
        f'<path d="{caminho}" stroke="url(#g)" stroke-width="6" filter="url(#b)" opacity=".8"/>'
        f'<path d="{caminho}" stroke="url(#c)" stroke-width="1.5" '
        'vector-effect="non-scaling-stroke"/></g></svg>\n'
    )
    (SAIDA / "rachadura.svg").write_text(svg, encoding="utf-8")


if __name__ == "__main__":
    desenhar_ovo()
    desenhar_divisor()
