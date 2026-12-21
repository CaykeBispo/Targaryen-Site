// Fagulhas que sobem atrás do ovo, só dentro da abertura.
// Não roda para quem pediu menos movimento e para quando a abertura sai da tela.
// Devolve rajada(x, y): um estouro de fagulhas a partir de um ponto da tela.
export function acenderFagulhas(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx || matchMedia('(prefers-reduced-motion: reduce)').matches) return { rajada() {} };

  let w,
    h,
    dpr,
    visivel = true,
    rodando = false;
  let fagulhas = [];
  let estouro = [];

  function nova(espalhar) {
    return {
      x: Math.random() * w,
      y: espalhar ? Math.random() * h : h + 10,
      r: 0.6 + Math.random() * 1.8,
      vy: 0.25 + Math.random() * 0.9,
      fase: Math.random() * 6.28,
      balanco: 0.2 + Math.random() * 0.6,
      clara: Math.random() < 0.3,
    };
  }

  function ajustar() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const total = Math.round(Math.min(90, Math.max(28, w / 16)));
    while (fagulhas.length < total) fagulhas.push(nova(true));
    fagulhas.length = total;
  }

  function quadro(t) {
    if (!visivel) {
      rodando = false;
      return;
    }
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < fagulhas.length; i++) {
      const f = fagulhas[i];
      f.y -= f.vy;
      f.x += Math.sin(t / 900 + f.fase) * f.balanco;
      if (f.y < -10) {
        fagulhas[i] = nova(false);
        continue;
      }
      const vida = Math.min(1, f.y / h + 0.15); // apaga conforme sobe
      const pisca = 0.6 + 0.4 * Math.sin(t / 260 + f.fase);
      ctx.globalAlpha = vida * pisca * 0.9;
      ctx.fillStyle = f.clara ? '#ffb27a' : '#ff5a2e';
      ctx.shadowColor = f.clara ? '#ff6a2a' : '#ff6a2a';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, 6.2832);
      ctx.fill();
    }
    for (const e of estouro) {
      e.x += e.vx;
      e.y += e.vy;
      e.vy += 0.05;
      e.vida -= 0.011;
      ctx.globalAlpha = Math.max(0, e.vida);
      ctx.fillStyle = e.clara ? '#ffb27a' : '#ff5a2e';
      ctx.shadowColor = e.clara ? '#ff6a2a' : '#ff6a2a';
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, 6.2832);
      ctx.fill();
    }
    estouro = estouro.filter((e) => e.vida > 0);
    requestAnimationFrame(quadro);
  }

  function ligar() {
    if (!rodando) {
      rodando = true;
      requestAnimationFrame(quadro);
    }
  }

  new ResizeObserver(ajustar).observe(canvas);
  new IntersectionObserver(([e]) => {
    visivel = e.isIntersecting;
    if (visivel) ligar();
  }).observe(canvas);
  ajustar();
  ligar();

  return {
    rajada(xTela, yTela, quantas = 80) {
      const caixa = canvas.getBoundingClientRect();
      for (let i = 0; i < quantas; i++) {
        const angulo = Math.random() * 6.2832,
          forca = 1 + Math.random() * 5;
        estouro.push({
          x: xTela - caixa.left,
          y: yTela - caixa.top,
          vx: Math.cos(angulo) * forca,
          vy: Math.sin(angulo) * forca - 2,
          r: 0.8 + Math.random() * 2.2,
          vida: 1,
          clara: Math.random() < 0.4,
        });
      }
    },
  };
}
