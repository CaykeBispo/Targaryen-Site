// Player dos sprites do dragao (sem dependencias).
//   const d = await Dragao.carregar('Assets/dragao/');
//   d.desenhar(ctx, 'voo', d.indice('voo', msDesdeOInicio), origemX, origemY, { espelhar:false, escala:1, alfa:1 });
// Os quadros ficam guardados comprimidos e so sao decodificados pouco antes de aparecer (memoria baixa no celular).
class Dragao {
  static async carregar(base, aoProgredir) {
    const d = new Dragao();
    d.base = base;
    d.m = await (await fetch(base + 'manifesto.json')).json();
    d.b = {};
    d.c = new Map();
    d.ultimo = {};
    let feitos = 0;
    const total = Object.values(d.m.sequencias).reduce((s, q) => s + q.quadros, 0);
    for (const [nome, q] of Object.entries(d.m.sequencias)) {
      d.b[nome] = await Promise.all(
        Array.from({ length: q.quadros }, async (_, i) => {
          const blob = await (
            await fetch(`${base}${nome}/${String(i).padStart(3, '0')}.webp`)
          ).blob();
          if (aoProgredir) aoProgredir(++feitos / total);
          return blob;
        }),
      );
      for (let i = 0; i < Math.min(12, q.quadros); i++) d._pedir(nome, i); // primeiros quadros ja decodificados
    }
    await Promise.all([...d.c.values()]);
    return d;
  }
  _pedir(nome, i) {
    const k = nome + ':' + i;
    if (this.c.has(k)) return;
    this.c.set(
      k,
      createImageBitmap(this.b[nome][i]).then((bmp) => {
        this.c.set(k, bmp);
        return bmp;
      }),
    );
    while (this.c.size > 70) {
      // descarta os mais antigos
      const [kk, v] = this.c.entries().next().value;
      this.c.delete(kk);
      if (v instanceof ImageBitmap) v.close();
    }
  }
  indice(nome, ms) {
    // quadro para um tempo (ms) desde o inicio da sequencia
    const q = this.m.sequencias[nome],
      n = q.quadros,
      i = Math.floor(ms / q.ms);
    return q.loop ? ((i % n) + n) % n : Math.min(Math.max(i, 0), n - 1);
  }
  duracao(nome) {
    const q = this.m.sequencias[nome];
    return q.quadros * q.ms;
  }
  // Origem (Ox,Oy) = ponto do chao onde o dragao termina deitado. espelhar = dragao vindo da esquerda.
  desenhar(ctx, nome, i, Ox, Oy, o = {}) {
    const q = this.m.sequencias[nome],
      n = q.quadros,
      e = o.escala ?? 1;
    for (let j = 0; j <= 8; j++) {
      const a = i + j;
      this._pedir(nome, q.loop ? a % n : Math.min(a, n - 1));
    }
    const v = this.c.get(nome + ':' + i);
    const bmp = v instanceof ImageBitmap ? v : this.ultimo[nome]; // se ainda nao decodificou, repete o ultimo
    if (!bmp) return;
    if (v instanceof ImageBitmap) this.ultimo[nome] = v;
    ctx.save();
    ctx.globalAlpha = o.alfa ?? 1;
    ctx.translate(Ox, Oy);
    if (o.espelhar) ctx.scale(-1, 1);
    ctx.drawImage(bmp, q.ox * e, q.oy * e, q.largura * e, q.altura * e);
    ctx.restore();
  }
}
window.Dragao = Dragao;
