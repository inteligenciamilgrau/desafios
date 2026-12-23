/* O visual realista das salas e da cidade (desafios 1 a 6 e vila coletiva).
 *
 * As regras, os botões, onde cada coisa está e o que a iA lê continuam todos em jogo.js. Aqui fica só o que se vê: os
 * materiais (madeira, reboco, telha, asfalto... tirados de fotos), o robô e a mão mecânica que pega os objetos, as pessoas,
 * as plantas, o céu e o acabamento da imagem (a sombra do contato entre as coisas, o brilho das luzes, o contraste).
 *
 * jogo.js chama window.casasReais.montar(...) e avisa, em poucos lugares, o que acabou de construir. As imagens e as malhas
 * estão em casas-arte.js (as salas, o robô, o morador) e cidade-arte.js (o que só a cidade usa), embutidas em texto: assim a
 * página também funciona aberta com duplo clique. Com ?visual=simples no endereço vale o desenho antigo, que é mais leve; ele
 * também vale se os arquivos da arte não estiverem lá (ver index.html).
 */
// ---------- o robô e a oficina das peças ----------
// O corpo e as mãos de cinco dedos são os mesmos em todos os desafios. Por isso esta parte vale também nos dos zumbis (8 e 9):
// lá, index.html carrega este arquivo só por ela (ver vestirRobo, em zumbis.js), e o resto dele, que precisa da arte das casas, não roda.
(() => {
  'use strict';
  const T = window.THREE;
  if (!T) return;
  const { sin, cos, abs, min, max, PI } = Math, V = (x, y, z) => new T.Vector3(x, y, z);
  const suave = x => { x = min(1, max(0, x)); return x * x * (3 - 2 * x); }, entre = (x, a, b) => min(b, max(a, x));
  const dado = semente => { let a = semente >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  // ---------- peças ----------
  // Junta várias geometrias, já postas no lugar, numa só (com posição, normal e uv).
  function juntar(lista) {
    const g = lista.map(x => x.index ? x.toNonIndexed() : x), n = g.reduce((s, x) => s + x.attributes.position.count, 0), p = new Float32Array(n * 3), q = new Float32Array(n * 3), u = new Float32Array(n * 2); let i = 0;
    for (const x of g) { p.set(x.attributes.position.array, i * 3); q.set(x.attributes.normal.array, i * 3); if (x.attributes.uv) u.set(x.attributes.uv.array, i * 2); i += x.attributes.position.count; }
    const r = new T.BufferGeometry(); r.setAttribute('position', new T.BufferAttribute(p, 3)); r.setAttribute('normal', new T.BufferAttribute(q, 3)); r.setAttribute('uv', new T.BufferAttribute(u, 2)); return r;
  }
  // Uma oficina: as peças vão sendo postas, e no fim viram uma malha só por material.
  function oficina() {
    const por = new Map(), m4 = new T.Matrix4(), e = new T.Euler(), q = new T.Quaternion(), um = V(1, 1, 1);
    const f = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, esc) => { const g = geo.clone(); m4.compose(V(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), esc ? (typeof esc === 'number' ? V(esc, esc, esc) : esc) : um); g.applyMatrix4(m4); if (!por.has(mat)) por.set(mat, []); por.get(mat).push(g); return g; };
    f.pronta = pai => { const saiu = []; for (const [mat, l] of por) { const m = new T.Mesh(juntar(l), mat); m.castShadow = m.receiveShadow = true; pai.add(m); saiu.push(m); } por.clear(); return saiu; };
    return f;
  }
  const cil = (r1, r2, h, n = 20, aberto) => new T.CylinderGeometry(r1, r2, h, n, 1, !!aberto), esf = (r, n = 18, k = 12) => new T.SphereGeometry(r, n, k), tubo = (pontos, r, n = 24, lados = 8) => new T.TubeGeometry(new T.CatmullRomCurve3(pontos.map(p => V(...p))), n, r, lados);
  // Uma caixa de quinas bem redondas (r), feita de uma caixa subdividida: serve de lataria, de almofada (com `cheia`, as faces estufam).
  function caixaR(l, a, p, r, n = 3, cheia = 0) {
    const g = new T.BoxGeometry(1, 1, 1, n * 2 + 1, n * 2 + 1, n * 2 + 1), P = g.attributes.position, N = g.attributes.normal, h = [l / 2, a / 2, p / 2], v = [0, 0, 0], c = V(), d = V();
    r = min(r, l / 2 - 1e-4, a / 2 - 1e-4, p / 2 - 1e-4);
    for (let i = 0; i < P.count; i++) {
      v[0] = P.getX(i); v[1] = P.getY(i); v[2] = P.getZ(i);
      // (o ponto na caixa; dali sai o canto redondo: o que passa do miolo é encurtado até o raio)
      const w = v.map((x, k) => { const j = Math.round((x + 0.5) * (n * 2 + 1)); return j <= n ? -h[k] + r * j / n : h[k] - r * (n * 2 + 1 - j) / n; });
      c.set(entre(w[0], -h[0] + r, h[0] - r), entre(w[1], -h[1] + r, h[1] - r), entre(w[2], -h[2] + r, h[2] - r)); d.set(w[0], w[1], w[2]).sub(c);
      if (d.lengthSq() < 1e-12) d.set(N.getX(i), N.getY(i), N.getZ(i)); d.normalize();
      P.setXYZ(i, c.x + d.x * r, c.y + d.y * r, c.z + d.z * r); N.setXYZ(i, d.x, d.y, d.z);
    }
    if (cheia) {
      for (let i = 0; i < P.count; i++) { const x = P.getX(i) / h[0], y = P.getY(i) / h[1], z = P.getZ(i) / h[2], b = (1 - x * x), e = (1 - y * y), f = (1 - z * z); P.setXYZ(i, P.getX(i) * (1 + cheia * e * f * 0.5 / max(0.2, l) * 0.2), P.getY(i) + Math.sign(y) * cheia * b * f * abs(y), P.getZ(i) * (1 + cheia * b * e * 0.5 / max(0.2, p) * 0.2)); }
      g.computeVertexNormals(); costurar(g);
    }
    return g;
  }
  // As normais dos pontos que estão no mesmo lugar viram uma só (some a emenda entre as faces).
  function costurar(g) {
    const P = g.attributes.position, N = g.attributes.normal, por = new Map();
    for (let i = 0; i < P.count; i++) { const k = `${Math.round(P.getX(i) * 1e4)},${Math.round(P.getY(i) * 1e4)},${Math.round(P.getZ(i) * 1e4)}`; let s = por.get(k); if (!s) por.set(k, s = { v: V(), l: [] }); s.v.x += N.getX(i); s.v.y += N.getY(i); s.v.z += N.getZ(i); s.l.push(i); }
    for (const s of por.values()) { s.v.normalize(); for (const i of s.l) N.setXYZ(i, s.v.x, s.v.y, s.v.z); }
    return g;
  }

  const PALMA = -0.545, NOS = -0.592, FALANGES = [0.050, 0.037, 0.030], POLEGAR = [0.046, 0.036], GROSSO = 0.0115;

  // mapa: a imagem da pintura (a suja, dos zumbis); sem ela, a lataria só tem uns riscos finos
  function criar(mapa) {
    const gasto = (() => {                        // a pintura usada: riscos finos e lascas, para o brilho não ser de brinquedo novo
      const c = document.createElement('canvas'), L = c.width = c.height = 512, g = c.getContext('2d'), r = dado(77); g.fillStyle = '#fff'; g.fillRect(0, 0, L, L);
      for (let i = 0; i < 240; i++) { const x = r() * L, y = r() * L, a = r() * 6.28, l = 6 + r() * r() * 90; g.strokeStyle = `rgba(${r() < 0.6 ? '60,62,66' : '255,255,255'},${0.05 + r() * 0.16})`; g.lineWidth = 0.4 + r() * 0.9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + cos(a) * l, y + sin(a) * l); g.stroke(); }
      for (let i = 0; i < 16; i++) { const x = r() * L, y = r() * L, s = 24 + r() * 80, d = g.createRadialGradient(x, y, 0, x, y, s); d.addColorStop(0, `rgba(90,84,74,${0.03 + r() * 0.06})`); d.addColorStop(1, 'rgba(90,84,74,0)'); g.fillStyle = d; g.fillRect(0, 0, L, L); }
      for (let i = 0; i < 150; i++) { g.fillStyle = `rgba(50,48,46,${0.08 + r() * 0.3})`; g.beginPath(); g.ellipse(r() * L, r() * L, 0.5 + r() * 1.6, 0.5 + r() * 1.1, r() * 3, 0, 7); g.fill(); }
      const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
    })();
    const metalicos = {
      casca: new T.MeshPhysicalMaterial({ color: 0xdfe3e6, roughness: 0.42, metalness: 0.05, clearcoat: 0.55, clearcoatRoughness: 0.22, map: mapa || gasto, bumpMap: gasto, bumpScale: 0.35 }),
      aco: new T.MeshStandardMaterial({ color: 0x8b9096, roughness: 0.34, metalness: 0.92, bumpMap: gasto, bumpScale: 0.3 }), escuro: new T.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.55, metalness: 0.35, bumpMap: gasto, bumpScale: 0.3 }),
      borracha: new T.MeshStandardMaterial({ color: 0x16181a, roughness: 0.86, metalness: 0 }), latao: new T.MeshStandardMaterial({ color: 0xc79a45, roughness: 0.3, metalness: 0.95 }),
      vidro: new T.MeshPhysicalMaterial({ color: 0x07090c, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03 }), grafite: new T.MeshStandardMaterial({ color: 0x43484e, roughness: 0.42, metalness: 0.6, bumpMap: gasto, bumpScale: 0.3 }),
    };
    const pintura = cor => new T.MeshPhysicalMaterial({ color: new T.Color(cor).multiplyScalar(0.86), roughness: 0.4, metalness: 0.05, clearcoat: 0.6, clearcoatRoughness: 0.2, map: mapa || gasto, bumpMap: gasto, bumpScale: 0.35 });

    // A mão, nas medidas do braço: ele desce pelo -y, a palma olha para dentro (-x na direita) e o polegar fica do lado do -z.
    // Cada dedo tem três falanges, que fecham até encostar no objeto (ver pegar).
    function maoMecanica(braco, s, laranja) {     // s: +1 a direita, -1 a esquerda
      const { casca, aco, escuro, borracha, latao, grafite } = metalicos, of = oficina(), mao = new T.Group(); braco.add(mao);
      // o ombro, o braço, o cotovelo e o antebraço
      of(esf(0.066, 24, 16), grafite, 0, 0, 0); of(cil(0.05, 0.05, 0.128, 24).rotateZ(PI / 2), aco, 0, 0, 0); of(cil(0.036, 0.036, 0.134, 20).rotateZ(PI / 2), laranja, 0, 0, 0);
      of(caixaR(0.098, 0.185, 0.104, 0.03, 4), casca, 0, -0.118, 0); of(caixaR(0.104, 0.022, 0.110, 0.010), laranja, 0, -0.192, 0);
      of(cil(0.034, 0.034, 0.05, 18), borracha, 0, -0.218, 0); of(cil(0.030, 0.030, 0.108, 22).rotateZ(PI / 2), aco, 0, -0.232, 0); for (const x of [-1, 1]) { of(cil(0.024, 0.024, 0.006, 20).rotateZ(PI / 2), latao, x * 0.056, -0.232, 0); of(cil(0.008, 0.008, 0.008, 6).rotateZ(PI / 2), escuro, x * 0.059, -0.232, 0); }
      of(caixaR(0.092, 0.176, 0.096, 0.026, 4), casca, 0, -0.345, 0); of(caixaR(0.030, 0.120, 0.012, 0.005), escuro, 0, -0.345, -0.048); for (let i = 0; i < 4; i++) of(caixaR(0.020, 0.005, 0.006, 0.002, 2), grafite, 0, -0.312 - i * 0.021, -0.054);
      of(cil(0.047, 0.043, 0.026, 28), laranja, 0, -0.437, 0); of(cil(0.041, 0.036, 0.020, 24), escuro, 0, -0.456, 0);
      for (const z of [-1, 1]) { of(cil(0.0062, 0.0062, 0.110, 12), latao, s * 0.030, -0.452, z * 0.034); of(cil(0.0098, 0.0098, 0.060, 12), aco, s * 0.033, -0.402, z * 0.036); }
      of(tubo([[s * 0.036, -0.385, -0.036], [s * 0.056, -0.43, -0.030], [s * 0.052, -0.475, -0.020], [s * 0.024, -0.505, -0.012]], 0.0050, 20), borracha); of(tubo([[s * 0.036, -0.385, 0.036], [s * 0.058, -0.435, 0.030], [s * 0.050, -0.48, 0.020], [s * 0.022, -0.51, 0.014]], 0.0042, 20), laranja);
      // o pulso, a palma e as costas da mão
      of(esf(0.029, 22, 16), aco, 0, -0.478, 0); of(cil(0.026, 0.030, 0.018, 20), grafite, 0, -0.496, 0);
      of(caixaR(0.032, 0.094, 0.098, 0.012, 4), escuro, 0, PALMA, 0); of(caixaR(0.016, 0.070, 0.078, 0.007, 3), casca, s * 0.017, PALMA + 0.004, 0); of(caixaR(0.012, 0.022, 0.060, 0.005, 3), laranja, s * 0.0235, PALMA + 0.024, 0);
      of(caixaR(0.010, 0.066, 0.076, 0.005, 3), borracha, -s * 0.0135, PALMA, 0);
      for (let i = 0; i < 4; i++) of(cil(0.0034, 0.0034, 0.052, 8), aco, s * 0.0245, PALMA - 0.018, -0.030 + i * 0.020);
      of.pronta(braco);
      // os dedos: do indicador (junto do polegar) ao mínimo
      const falange = (pai, comp, larg, ponta) => {
        const f = oficina(); f(cil(larg * 0.52, larg * 0.52, larg * 1.16, 16).rotateX(PI / 2), aco, 0, 0, 0); f(caixaR(larg * 0.94, comp - larg * 0.55, larg, larg * 0.28, 3), ponta ? borracha : casca, 0, -comp / 2, 0);
        if (!ponta) { f(caixaR(larg * 0.30, comp - larg * 1.1, larg * 0.62, larg * 0.12, 2), escuro, -s * larg * 0.40, -comp / 2, 0); f(cil(larg * 0.14, larg * 0.14, comp, 8), latao, s * larg * 0.50, -comp / 2, 0); }
        else { f(esf(larg * 0.47, 16, 12), borracha, 0, -comp + larg * 0.34, 0); f(caixaR(larg * 0.34, comp * 0.5, larg * 0.72, larg * 0.14, 2), laranja, s * larg * 0.36, -comp * 0.42, 0); }
        return f.pronta(pai);
      };
      const dedos = [];
      for (let i = 0; i < 4; i++) {
        const comp = FALANGES.map(c => c * [0.98, 1.06, 1.0, 0.86][i]), z = -0.0372 + i * 0.0248, juntas = []; let pai = mao;
        comp.forEach((c, k) => { const j = new T.Group(); j.position.set(k ? 0 : s * 0.002, k ? -comp[k - 1] : NOS, k ? 0 : z); pai.add(j); juntas.push(j); falange(j, c, 0.0228 - k * 0.0016, k === 2); pai = j; });
        dedos.push({ juntas, comp, z });
      }
      const raizDoPolegar = new T.Group(), polegar = []; raizDoPolegar.position.set(-s * 0.006, -0.520, -0.046); mao.add(raizDoPolegar);
      { const f = oficina(); f(esf(0.0165, 18, 12), aco); f.pronta(raizDoPolegar); let pai = raizDoPolegar; POLEGAR.forEach((c, k) => { const j = new T.Group(); j.position.y = k ? -POLEGAR[0] : 0; pai.add(j); polegar.push(j); falange(j, c, 0.0245 - k * 0.0018, k === 1); pai = j; }); }
      const h = { s, mao, braco, dedos, raizDoPolegar, polegar, solta: null, presa: null };
      h.solta = { dedos: dedos.map((d, i) => [0.20 + 0.05 * i, 0.34 + 0.05 * i, 0.30]), base: [0.85, 0.55], polegar: [0.16, 0.30] };   // a mão em repouso: os dedos um pouco dobrados
      porMao(h, h.solta, h.solta, 0);
      return h;
    }
    // Põe os dedos entre duas poses (0 = a primeira, 1 = a segunda).
    function porMao(h, a, b, k) {
      const mis = (x, y) => x + (y - x) * k;
      h.dedos.forEach((d, i) => d.juntas.forEach((j, n) => { j.rotation.z = -h.s * mis(a.dedos[i][n], b.dedos[i][n]); }));
      h.raizDoPolegar.rotation.set(mis(a.base[0], b.base[0]), h.s * mis(a.base[1], b.base[1]), 0, 'YXZ');   // (primeiro gira em volta do braço, para dentro; depois se levanta dele)
      h.polegar.forEach((j, n) => { j.rotation.z = -h.s * mis(a.polegar[n], b.polegar[n]); });
    }
    // O corpo: o mesmo tamanho e as mesmas cores do robô de sempre (o visor de olhos azuis, a tela do peito, o cinto laranja, a antena de um lado só).
    function robo(p) {                            // p: grupo, braco, ombroE, cor, velhos (materiais do desenho simples), olho
      const { casca, aco, escuro, borracha, latao, vidro, grafite } = metalicos, laranja = pintura(p.cor || 0xff8a3d), of = oficina(), g = p.grupo, sai = [];
      g.traverse(o => { if (o.isMesh && p.velhos.includes(o.material)) sai.push(o); }); for (const o of sai) o.parent.remove(o);
      p.sobreAMao.parent.remove(p.sobreAMao);
      // a base: duas esteiras com rodas, e o chassi no meio
      for (const x of [-1, 1]) {
        const f = new T.Shape(), r = 0.066, m = 0.128; f.absarc(m, r, r, -PI / 2, PI / 2); f.absarc(-m + 0.03, r + 0.018, r - 0.012, PI / 2, PI * 1.32); f.closePath();
        of(new T.ExtrudeGeometry(f, { depth: 0.076, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 14 }).rotateY(PI / 2), borracha, x * 0.183 - 0.038, 0.006, 0);
        const pts = f.getSpacedPoints(30); for (let i = 0; i < 30; i++) { const a = pts[i], b = pts[(i + 1) % 30]; of(caixaR(0.092, 0.012, 0.012, 0.003, 2), escuro, x * 0.183, 0.006 + a.y, -a.x, Math.atan2(b.y - a.y, b.x - a.x), 0, 0); }
        for (const [z, r2] of [[-0.128, 0.044], [-0.045, 0.034], [0.032, 0.034], [0.098, 0.036]]) { of(cil(r2, r2, 0.012, 22).rotateZ(PI / 2), grafite, x * 0.229, 0.070 + (z > 0.09 ? 0.012 : 0), z); of(cil(r2 * 0.45, r2 * 0.45, 0.018, 14).rotateZ(PI / 2), laranja, x * 0.230, 0.070 + (z > 0.09 ? 0.012 : 0), z); }
      }
      of(caixaR(0.30, 0.13, 0.36, 0.03, 4), escuro, 0, 0.105, 0); of(caixaR(0.36, 0.05, 0.30, 0.018, 3), grafite, 0, 0.188, 0); for (const x of [-0.07, 0.07]) of(cil(0.018, 0.018, 0.012, 16).rotateX(PI / 2), vidro, x, 0.12, -0.184);
      // o tronco: a carcaça de duas metades, o cinto, a grade do peito, os parafusos
      of(caixaR(0.496, 0.32, 0.318, 0.055, 6), casca, 0, 0.622, 0); of(caixaR(0.470, 0.215, 0.300, 0.045, 5), casca, 0, 0.366, 0); of(caixaR(0.448, 0.05, 0.284, 0.016, 3), escuro, 0, 0.466, 0);
      of(caixaR(0.512, 0.056, 0.336, 0.018, 4), laranja, 0, 0.250, 0); of(caixaR(0.070, 0.040, 0.014, 0.006, 3), aco, 0, 0.250, -0.170); of(caixaR(0.438, 0.236, 0.024, 0.014, 4), escuro, 0, 0.560, -0.1535);
      for (const x of [-1, 1]) { for (const y of [0.455, 0.665]) of(cil(0.0052, 0.0052, 0.006, 6).rotateX(PI / 2), aco, x * 0.209, y, -0.167); for (let i = 0; i < 5; i++) of(caixaR(0.006, 0.007, 0.090, 0.002, 2), escuro, x * 0.2365, 0.345 + i * 0.017, 0.02); of(cil(0.078, 0.070, 0.030, 28).rotateZ(PI / 2), grafite, x * 0.246, 0.720, 0); }
      for (let i = 0; i < 4; i++) of(caixaR(0.046, 0.0065, 0.008, 0.002, 2), escuro, -0.150, 0.330 + i * 0.015, -0.149); of(cil(0.010, 0.010, 0.010, 18).rotateX(PI / 2), laranja, 0.150, 0.352, -0.150); of(cil(0.007, 0.007, 0.010, 14).rotateX(PI / 2), latao, 0.118, 0.352, -0.150);
      of(caixaR(0.30, 0.30, 0.050, 0.022, 4), grafite, 0, 0.585, 0.165); for (const x of [-0.07, 0.07]) of(cil(0.030, 0.030, 0.23, 18), aco, x, 0.585, 0.186);   // as baterias, nas costas
      // o pescoço sanfonado e a cabeça
      for (let i = 0; i < 4; i++) of(new T.TorusGeometry(0.058 - 0.003 * i, 0.0105, 10, 26).rotateX(PI / 2), borracha, 0, 0.792 + i * 0.019, 0); of(cil(0.045, 0.045, 0.09, 18), aco, 0, 0.822, 0);
      of(caixaR(0.418, 0.316, 0.356, 0.075, 7), casca, 0, 1.020, 0); of(caixaR(0.372, 0.190, 0.040, 0.030, 5), grafite, 0, 1.040, -0.166); of(caixaR(0.344, 0.156, 0.030, 0.026, 5), vidro, 0, 1.040, -0.1765); of(caixaR(0.30, 0.012, 0.30, 0.005, 2), escuro, 0, 0.868, 0);
      for (const x of [-1, 1]) { of(cil(0.056, 0.060, 0.026, 28).rotateZ(PI / 2), grafite, x * 0.214, 1.030, 0.01); of(cil(0.038, 0.042, 0.012, 24).rotateZ(PI / 2), laranja, x * 0.230, 1.030, 0.01); of(new T.TorusGeometry(0.050, 0.0042, 8, 30), aco, x * 0.085, 1.040, -0.1915); }
      for (let i = 0; i < 5; i++) of(caixaR(0.10, 0.006, 0.008, 0.002, 2), escuro, 0, 0.898 + i * 0.012, -0.168 + 0.0012 * i);
      of(caixaR(0.13, 0.014, 0.20, 0.006, 3), laranja, -0.02, 1.177, 0.01);
      // a antena, só de um lado
      of(cil(0.026, 0.030, 0.022, 18), grafite, 0.12, 1.180, 0); of(tubo([[0.12, 1.19, 0], [0.12, 1.25, 0.002], [0.1205, 1.31, 0.001], [0.12, 1.39, 0]], 0.0062, 14), borracha); for (let i = 0; i < 5; i++) of(new T.TorusGeometry(0.0085, 0.0028, 6, 14).rotateX(PI / 2), aco, 0.12, 1.205 + i * 0.009, 0); of(esf(0.034, 22, 16), laranja, 0.12, 1.4, 0);
      of.pronta(g);
      for (const o of p.olhos) { o.position.z = -0.1935; }
      p.tela.position.z = -0.1668;
      const direita = maoMecanica(p.braco, 1, laranja), esquerda = maoMecanica(p.ombroE, -1, laranja);
      for (const o of [p.braco, p.ombroE]) o.traverse(m => { if (m.isMesh && !p.cascas.includes(m)) m.castShadow = m.receiveShadow = true; });
      return { direita, esquerda, laranja };
    }
    return { metalicos, pintura, maoMecanica, porMao, robo };
  }
  window.roboReal = { criar, suave, entre, dado, juntar, oficina, cil, esf, tubo, caixaR, costurar, PALMA, NOS, FALANGES, POLEGAR, GROSSO };
})();

(() => {
  'use strict';
  const T = window.THREE, ARTE = window.casasArte, RUA = window.cidadeArte, ENDERECO = new URLSearchParams(location.search), QUAL = ENDERECO.get('desafio') || '1';
  if (!T || !ARTE || !/^[1-6V]$/.test(QUAL) || ENDERECO.get('visual') === 'simples' || (QUAL >= '4' && !RUA)) return;
  const { sin, cos, abs, min, max, PI, hypot, exp } = Math, V = (x, y, z) => new T.Vector3(x, y, z);
  const { criar, suave, entre, dado, juntar, oficina, cil, esf, tubo, caixaR, costurar, PALMA, NOS, FALANGES, POLEGAR, GROSSO } = window.roboReal;

  // ---------- as imagens e as malhas ----------
  const bytesDe = texto => { const s = atob(texto), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
  const daArte = (parte, nome) => (RUA && RUA[parte][nome]) || ARTE[parte][nome];
  const esperas = [], imagens = {};
  // A textura fica pronta quando a imagem acaba de ser lida (uma fração de segundo depois de a página abrir).
  function textura(nome, opcoes) {
    const o = opcoes || {}, chave = nome + JSON.stringify(o);
    if (imagens[chave]) return imagens[chave];
    const t = new T.Texture(), img = new Image();
    t.colorSpace = o.dados ? T.NoColorSpace : T.SRGBColorSpace;
    t.wrapS = o.solta ? T.ClampToEdgeWrapping : T.RepeatWrapping; t.wrapT = o.solta || o.emPe ? T.ClampToEdgeWrapping : T.RepeatWrapping;
    t.anisotropy = o.nitidez || 8;
    img.src = 'data:image/webp;base64,' + daArte('imagens', nome);
    esperas.push(img.decode().then(() => { t.image = img; t.needsUpdate = true; }).catch(() => { }));
    return imagens[chave] = t;
  }
  // Uma fila de números dentro do pacote de bytes de uma malha (ver _real/empacotar.py).
  const leitor = dados => { const b = bytesDe(dados).buffer; let onde = 0; return (Tipo, quantos) => { const v = new Tipo(b, onde, quantos); onde += v.byteLength; onde += (4 - onde % 4) % 4; return v; }; };
  function lerPontos(ler, d) { const p = ler(Uint16Array, d.n * 3), pos = new Float32Array(d.n * 3); for (let i = 0; i < d.n * 3; i++) pos[i] = d.min[i % 3] + p[i] / 65535 * (d.max[i % 3] - d.min[i % 3]); return new T.BufferAttribute(pos, 3); }
  const prontos = { ok: false, espera: null };
  window.casasProntas = prontos;                // (ponte.js espera por isto antes de receber o primeiro botão da iA: a primeira imagem dela já sai completa)


  // ---------- os materiais com foto ----------
  // A foto é posta por medida (tantos metros por repetição), pelo lado para o qual a face olha: não depende de como a peça foi
  // desenhada. `mundo`: pela posição no mundo (paredes, chão, móveis); sem isso, pela posição na própria peça (o que se mexe).
  // espelho: no reflexo dos desafios 1 a 3 o mundo inteiro é virado (z = -z...); aqui ele é desvirado, para a foto virar junto.
  const U = { espelho: { value: new T.Vector2(1, 0) }, imagem: { value: 0 }, tempo: { value: 0 } };
  const NO_VERTICE = `#include <project_vertex>
	{
		vec4 fq = vec4( transformed, 1.0 ); vec3 fn = objectNormal;
		if ( fO.x > 0.5 ) {
			#ifdef USE_INSTANCING
				fq = instanceMatrix * fq; fn = mat3( instanceMatrix ) * fn;
			#endif
			fq = modelMatrix * fq; fn = mat3( modelMatrix ) * fn; fq.z = fq.z * uEspelho.x + uEspelho.y; fn.z *= uEspelho.x;
		} else fq.xyz = position * vec3( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ), length( modelMatrix[ 2 ].xyz ) );
		vOnde = fq.xyz; vFace = fn;
		#ifdef FOTO_UV
			vFotoUv = uv;
		#endif
	}`;
  const NO_PONTO = `
	uniform sampler2D fCor, fNr; uniform vec3 fMedia; uniform vec4 fP, fQ; uniform vec2 uEspelho; uniform vec3 fO; uniform mat3 normalMatrix;
	varying vec3 vOnde, vFace; vec3 fU, fV; vec4 fDado;
	#ifdef FOTO_UV
		varying vec2 vFotoUv;
	#endif
	vec3 fotoDaqui( ) {
		vec3 a = abs( vFace ), dx = dFdx( vOnde ), dy = dFdy( vOnde ); vec2 u, gx, gy;
		if ( a.y >= a.x && a.y >= a.z ) { u = vec2( vOnde.x, - vOnde.z ); gx = vec2( dx.x, - dx.z ); gy = vec2( dy.x, - dy.z ); fU = vec3( 1.0, 0.0, 0.0 ); fV = vec3( 0.0, 0.0, - 1.0 ); }
		else if ( a.x >= a.z ) { u = vOnde.zy; gx = dx.zy; gy = dy.zy; fU = vec3( 0.0, 0.0, 1.0 ); fV = vec3( 0.0, 1.0, 0.0 ); }
		else { u = vOnde.xy; gx = dx.xy; gy = dy.xy; fU = vec3( 1.0, 0.0, 0.0 ); fV = vec3( 0.0, 1.0, 0.0 ); }
		#ifdef FOTO_UV
			u = vFotoUv; gx = dFdx( u ); gy = dFdy( u ); fU = normalize( ( dx * gy.y - dy * gx.y ) * sign( gx.x * gy.y - gx.y * gy.x ) ); fV = normalize( ( dy * gx.x - dx * gy.x ) * sign( gx.x * gy.y - gx.y * gy.x ) );
		#endif
		if ( fO.y > 0.5 ) { u = u.yx; gx = gx.yx; gy = gy.yx; vec3 troca = fU; fU = fV; fV = troca; }
		u *= fP.x; gx *= fP.x; gy *= fP.x;
		vec3 c = textureGrad( fCor, u, gx, gy ).rgb;
		fDado = textureGrad( fNr, u, gx, gy );
		if ( fO.z > 0.5 ) { vec3 longe = textureGrad( fCor, u.yx * 0.137 + 0.37, gx.yx * 0.137, gy.yx * 0.137 ).rgb / fMedia; c *= mix( 1.0, clamp( dot( longe, vec3( 0.333 ) ), 0.4, 1.8 ), 0.55 ); }
		return c;
	}`;
  const NEUTRO = (() => { const t = new T.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();
  // o: m (metros por repetição), mundo, gira (a foto deitada), uv (pelo desenho da peça, em metros: os telhados), larga (disfarça a repetição), foto (0 = a cor da peça com o desenho da foto;
  // 1 = a cor da foto), contraste, relevo, asp ([vezes, mais]: a aspereza da foto) e o que mais for do material
  function melhorar(m, nome, o = {}) {
    if (m.userData.foto) return m;
    m.userData.foto = nome;
    const temRelevo = daArte('imagens', nome + '~') !== undefined, media = daArte('medias', nome) || [1, 1, 1];
    const u = { fCor: { value: textura(nome) }, fNr: { value: temRelevo ? textura(nome + '~', { dados: true }) : NEUTRO }, fMedia: { value: V(...media) },
      fP: { value: new T.Vector4(1 / (o.m || 1), o.contraste ?? 1, o.foto || 0, o.relevo ?? 1) }, fQ: { value: new T.Vector4(...(o.asp || [1, 0]), 0, 0) }, fO: { value: V(o.mundo ? 1 : 0, o.gira ? 1 : 0, o.larga ? 1 : 0) }, uEspelho: U.espelho };
    Object.defineProperty(m.userData, 'uniformes', { value: u });   // (escondido: a cópia de um material leva o que está à vista em userData)
    if (!temRelevo) u.fQ.value.set(0, m.roughness, 0, 0);
    const antes = m.onBeforeCompile, temAntes = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile'), chave = m.customProgramCacheKey;
    m.onBeforeCompile = (p, r) => {
      if (temAntes) antes.call(m, p, r);
      Object.assign(p.uniforms, u);
      p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uEspelho; uniform vec3 fO; varying vec3 vOnde, vFace;\n#ifdef FOTO_UV\nvarying vec2 vFotoUv;\n#endif').replace('#include <project_vertex>', NO_VERTICE);
      p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>' + NO_PONTO)
        .replace('#include <map_fragment>', '#include <map_fragment>\n\t{ vec3 c = fotoDaqui(); diffuseColor.rgb = mix( diffuseColor.rgb * mix( vec3( 1.0 ), c / fMedia, fP.y ), c, fP.z ); }')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = clamp( fDado.b * fQ.x + fQ.y, 0.03, 1.0 );')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
	{
		vec3 g = ( fU * ( fDado.r * 2.0 - 1.0 ) + fV * ( fDado.g * 2.0 - 1.0 ) ) * fP.w;
		if ( fO.x > 0.5 ) { g.z *= uEspelho.x; g = ( viewMatrix * vec4( g, 0.0 ) ).xyz; } else g = normalMatrix * g;
		normal = normalize( normal + g );
	}`);
    };
    if (o.uv) m.defines = Object.assign({}, m.defines, { FOTO_UV: '' });   // (o resto são números, e não programas diferentes: cada programa a mais demora a abrir)
    const antiga = temAntes ? chave.call(m) : '';
    m.customProgramCacheKey = () => 'foto' + antiga;
    if (o.cor !== undefined) m.color.set(o.cor);
    if (o.metal !== undefined) m.metalness = o.metal;
    if (o.reflexo !== undefined) m.envMapIntensity = o.reflexo;
    if (o.mapa === null) m.map = null;
    if (o.sembump !== false) m.bumpMap = null;
    m.needsUpdate = true;
    return m;
  }
  const comFoto = (nome, o, extra) => melhorar(new T.MeshStandardMaterial(Object.assign({ color: 0xffffff }, extra)), nome, Object.assign({ foto: 1 }, o));

  // As normais das nossas imagens têm só os dois lados (o terceiro canal é a aspereza).
  const NORMAL_DE_DOIS = T.ShaderChunk.normal_fragment_maps.split('texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0').join('vec3( texture2D( normalMap, vNormalMapUv ).xy * 2.0 - 1.0, 1.0 )');

  // O que tem cor exata (a borda de destaque, as telas, as luzes) é desfeito do contraste que a imagem inteira recebe no fim (ver acabamento).
  const EXPOSICAO = 1.18;
  const DESFAZ = `#include <tonemapping_fragment>
	if ( uImagem > 0.5 ) {
		vec3 y = mat3( 0.643038, 0.059269, 0.005962, 0.311187, 0.931436, 0.063929, 0.045775, 0.009295, 0.930118 ) * min( gl_FragColor.rgb, vec3( 0.94 ) );
		y = clamp( y, 0.0, 0.975 );
		vec3 a = 1.0 - 0.983729 * y, b = 0.0245786 - 0.4329510 * y, c = - ( 0.000090537 + 0.238081 * y );
		vec3 v = ( - b + sqrt( max( b * b - 4.0 * a * c, 0.0 ) ) ) / ( 2.0 * a );
		gl_FragColor.rgb = mat3( 1.764741, -0.147028, -0.036337, -0.675778, 1.160252, -0.162436, -0.088963, -0.013224, 1.198773 ) * v * ${(0.6 / EXPOSICAO).toFixed(4)};
	}`;
  function luminoso(m) {
    const antes = m.onBeforeCompile, tem = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile');
    m.onBeforeCompile = (p, r) => { if (tem) antes.call(m, p, r); p.uniforms.uImagem = U.imagem; p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uImagem;').replace('#include <tonemapping_fragment>', DESFAZ); };
    m.customProgramCacheKey = () => 'luz' + (tem ? 'x' : '');
    return m;
  }

  function montar(J) {
    const { renderer, cena, raiz, camera, M } = J, ferramentas = { J, U, T, textura, melhorar, comFoto, oficina, juntar, costurar, caixaR, cil, esf, tubo, dado, suave, entre, V, daArte, leitor, lerPontos, esperas, luminoso, prontos, NORMAL_DE_DOIS };
    const animados = [];
    ferramentas.animados = animados;

    // ---------- o robô ----------
    const { metalicos, pintura, porMao, robo: corpoDoRobo } = criar();
    function robo(p) {
      const maos = corpoDoRobo(p), g = p.grupo;
      if (p.comBorda) {                           // a borda de destaque (só o robô que recebe o presente tem): em volta da silhueta do corpo novo
        for (const c of p.cascas.splice(0)) c.parent.remove(c);
        const pecas = []; g.traverse(m => { if (m.isMesh && m.material.isMeshStandardMaterial) pecas.push(m); });
        for (const m of pecas) for (const [m2, ordem] of [[silhueta(), 900], [gordo(), 901]]) { const c = new T.Mesh(m.geometry, m2); c.renderOrder = ordem; c.layers.mask = m.layers.mask; c.userData.semMascara = true; m.add(c); p.cascas.push(c); }
      }
      return maos;
    }
    // A distância de um ponto (nas medidas do objeto, que está em pé) até a superfície dele: é o que diz aos dedos onde parar.
    const caixaD = (x, y, z, a, b, c) => { const dx = abs(x) - a, dy = abs(y) - b, dz = abs(z) - c; return hypot(max(dx, 0), max(dy, 0), max(dz, 0)) + min(max(dx, dy, dz), 0); };
    function distancia(o) {
      if (o.distancia) return o.distancia;
      const g = o.malha.geometry; g.computeBoundingBox(); const b = g.boundingBox, a = (b.max.x - b.min.x) / 2, h = (b.max.y - b.min.y) / 2, c = (b.max.z - b.min.z) / 2, n = o.nome || '';
      const redondo = R => (x, y, z) => { const r = hypot(x, z) - R(y), k = abs(y) - h; return hypot(max(r, 0), max(k, 0)) + min(max(r, k), 0); };
      let f = null;
      if (/^bola|laranja|limão|maçã|cebola/.test(n)) f = (x, y, z) => hypot(x, y, z) - a;
      else if (/^cone|triângulo/.test(n)) f = redondo(y => a * (0.5 - y / (2 * h)));
      else if (/^rosquinha/.test(n)) f = (x, y, z) => hypot(hypot(x, z) - 0.11, y) - 0.05;
      else if (abs(a - c) < 0.004 && !/^(cubo|presente|ovos|leite|farinha|açúcar|chocolate|fermento|manteiga)/.test(n)) f = redondo(() => a);
      else f = (x, y, z) => caixaD(x, y, z, a, h, c);
      return o.distancia = Object.assign(f, { meia: a, alta: h, funda: c });
    }
    // Onde o objeto fica na mão e como os dedos se fecham em volta dele, com o braço no ângulo `ang`. A mão pega pelo lado de fora:
    // de cima, pelos olhos do robô, veem-se o objeto inteiro, as costas da mão, os dedos e o polegar por cima dele.
    const eixo = new T.Euler(), M4 = new T.Matrix4(), volta = new T.Matrix4(), Q4 = new T.Quaternion();
    function pegada(h, o, ang, embaixo) {
      const chave = `${ang.toFixed(2)}${embaixo ? 'b' : ''}`; o.pegadas = o.pegadas || {}; if (o.pegadas[chave + h.s]) return o.pegadas[chave + h.s];
      const d = distancia(o), s = h.s; Q4.setFromEuler(eixo.set(ang, 0, s * J.abertura(ang))); M4.makeRotationFromQuaternion(Q4); volta.copy(M4).invert();
      // o meio do objeto, nas medidas do braço: encostado na palma; os baixos pegos pelo meio, os altos, perto da beirada de cima
      const c = V(0, embaixo ? -(0.600 + d.alta * 0.72) : -0.615 + min(0.12, d.meia) * 0.45, 0), sobe = V(0, embaixo ? 0 : -max(0, d.alta - 0.085) * (d.meia > 0.075 ? 1 : 0.35), 0).applyMatrix4(volta), p = V(), noObjeto = q => { p.copy(q).sub(c).applyMatrix4(M4); return d(p.x, p.y, p.z); };
      c.add(sobe);
      for (let x = 0.0; x < 0.3; x += 0.002) { c.x = sobe.x - s * (0.019 + x); let m = 9; for (const y of embaixo ? [NOS] : [PALMA + 0.03, PALMA, PALMA - 0.03]) for (const z of [-0.03, 0, 0.03]) m = min(m, noObjeto(V(-s * 0.0185, y, z))); if (m >= 0) break; }
      const pose = { dedos: [], base: [0, 0], polegar: [0, 0] }, dir = V(), q = V();
      // fecha uma corrente de falanges, junta por junta, até o resto dela encostar
      const fecha = (raizP, comp, r, limites, aponta) => {
        const ang = comp.map(() => 0), toca = de => { let soma = 0; q.copy(raizP); for (let k = 0; k < comp.length; k++) { soma += ang[k]; aponta(soma, dir); if (k >= de) for (let i = 1; i <= 5; i++) if (noObjeto(V(q.x + dir.x * comp[k] * i / 5, q.y + dir.y * comp[k] * i / 5, q.z + dir.z * comp[k] * i / 5)) < r) return true; q.addScaledVector(dir, comp[k]); } return false; };
        ang[0] = limites[0][0]; for (let k = 0; k < comp.length; k++) { for (let a = limites[k][0]; a <= limites[k][1]; a += 0.035) { ang[k] = a; if (toca(k)) { ang[k] = max(limites[k][0], a - 0.03); break; } } }
        return ang;
      };
      for (const f of h.dedos) pose.dedos.push(fecha(V(s * 0.002, NOS, f.z), f.comp, GROSSO, [[-0.22, 1.35], [0, 1.6], [0, 1.2]], (a, v) => v.set(-s * sin(a), -cos(a), 0)));
      // o polegar: nos objetos finos fecha pela frente, do lado de cá; nos largos, por cima
      const fino = d.meia <= 0.08 && !embaixo, base = fino ? [0.60, 1.32] : [1.30, embaixo ? 0.75 : 0.62], R = new T.Matrix4().makeRotationFromEuler(new T.Euler(base[0], s * base[1], 0, 'YXZ')), rp = V(-s * 0.006, -0.520, -0.046);
      pose.base = base; pose.polegar = fecha(rp, POLEGAR, GROSSO + 0.001, [[-0.5, 1.5], [0, 1.4]], (a, v) => v.set(-s * sin(a), -cos(a), 0).applyMatrix4(R));
      return o.pegadas[chave + h.s] = { c: c.clone(), pose };
    }
    // Segura (ou larga) o objeto: k = quanto o braço já se ergueu para ele.
    const aberta = { dedos: [0, 1, 2, 3].map(() => [-0.15, 0.10, 0.08]), base: [1.0, 0.35], polegar: [-0.3, 0.05] };
    function segurar(h, o, ang, embaixo, k) {
      const g = pegada(h, o, ang, embaixo); porMao(h, k < 0.5 ? h.solta : aberta, k < 0.5 ? aberta : g.pose, suave(k < 0.5 ? k * 2 : k * 2 - 1));
      h.braco.updateMatrix(); o.malha.position.copy(g.c).applyMatrix4(h.braco.matrix);
    }

    // ---------- as pessoas ----------
    const PELES = { homem: [0.90, 0.96, 1.02], vizinho: [1.05, 1.08, 1.12], mulher: [0.96, 1, 1.05], violeiro: [0.86, 0.92, 0.98], mercado: [1.5, 1.5, 1.52], farmacia: [0.94, 0.98, 1.02], padaria: [0.94, 0.98, 1.03] };
    const EM_VOLTA = new T.Sphere(V(0, 0.68, -0.25), 1.15);   // (a pessoa sentada, com folga para os gestos: quem está fora do quadro não é desenhado)
    function pessoa(nome, violao, noCaixa) {
      const d = daArte('gente', nome), grupo = new T.Group(), corpo = new T.Group(), O = {}; grupo.add(corpo);
      const ossos = d.ossos.map((o, i) => { const b = new T.Bone(), pai = o.pai < 0 ? null : d.ossos[o.pai]; b.name = o.n; b.position.set(...o.p.map((x, k) => x - (pai ? pai.p[k] : 0))); O[o.n] = b; b.userData.i = i; return b; });
      d.ossos.forEach((o, i) => { if (o.pai >= 0) ossos[o.pai].add(ossos[i]); else corpo.add(ossos[i]); });
      const esqueleto = new T.Skeleton(ossos, d.ossos.map(o => new T.Matrix4().makeTranslation(-o.p[0], -o.p[1], -o.p[2]))), comRosto = [], cascas = [];
      for (const [n, m] of Object.entries(d.partes)) {
        const ler = leitor(m.dados), geo = new T.BufferGeometry(), pos = lerPontos(ler, m); geo.setAttribute('position', pos);
        geo.setAttribute('normal', new T.BufferAttribute(ler(Int8Array, m.n * 4), 4, true)); geo.setAttribute('uv', new T.BufferAttribute(ler(Uint16Array, m.n * 2), 2, true));
        geo.setAttribute('skinIndex', new T.BufferAttribute(ler(Uint8Array, m.n * 4), 4)); geo.setAttribute('skinWeight', new T.BufferAttribute(ler(Uint8Array, m.n * 4), 4, true)); geo.setIndex(new T.BufferAttribute(ler(Uint16Array, m.i), 1));
        if (m.m) { geo.morphAttributes.position = m.m.map(([k, e]) => { const s = ler(Uint16Array, k), v = ler(Int8Array, k * 4), a = new Float32Array(m.n * 3); for (let i = 0; i < k; i++) for (let c = 0; c < 3; c++) a[s[i] * 3 + c] = v[i * 4 + c] / 127 * e; return new T.BufferAttribute(a, 3); }); geo.morphTargetsRelative = true; }
        const img = `${nome}-${n}`, pelos = /cabelo|sobrancelha|cilios/.test(n), nr = daArte('imagens', img + '~') !== undefined;
        const mat = n === 'pele' ? new T.MeshPhysicalMaterial({ color: new T.Color(...PELES[nome]), roughness: 0.5, sheen: 0.22, sheenRoughness: 0.5, sheenColor: 0xc98a78, specularIntensity: 0.7 }) : n === 'olhos' ? new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 })
          : new T.MeshStandardMaterial({ color: 0xffffff, roughness: { sapato: 0.35, cabelo: 0.55, chapeu: 0.85 }[n] || 0.88, side: T.DoubleSide });
        mat.map = textura(img, { solta: true }); mat.envMapIntensity = 0.9; mat.shadowSide = T.FrontSide;
        if (nr) { mat.normalMap = textura(img + '~', { dados: true, solta: true }); mat.normalScale.set(n === 'pele' ? 0.55 : 1, n === 'pele' ? 0.55 : 1); mat.onBeforeCompile = p => { p.fragmentShader = p.fragmentShader.replace('#include <normal_fragment_maps>', NORMAL_DE_DOIS); }; mat.customProgramCacheKey = () => 'gente'; }
        if (n === 'cabelo') { mat.alphaTest = 0.42; mat.alphaToCoverage = true; } else if (pelos) Object.assign(mat, { transparent: true, alphaTest: 0.03, depthWrite: false, opacity: n === 'cilios' ? 0.8 : 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        const s = new T.SkinnedMesh(geo, mat); s.bind(esqueleto, new T.Matrix4()); s.boundingSphere = EM_VOLTA; s.receiveShadow = true; s.castShadow = !/sobrancelha|cilios|olhos/.test(n); corpo.add(s);
        if (m.m) comRosto.push(s);
        // A borda de destaque, só em volta da silhueta da pessoa inteira (como a dos objetos: ver contorno, em jogo.js): cada parte do corpo é
        // desenhada de novo sem cor, para marcar os pontos da tela em que a pessoa está, e depois um pouco mais gorda, que só aparece fora deles.
        if (!/sobrancelha|cilios/.test(n)) for (const [m2, ordem] of n === 'olhos' ? [[silhueta(), 900]] : [[silhueta(n === 'cabelo' && mat.map), 900], [gordo(n === 'cabelo' && mat.map, noCaixa), 901]]) { const c = new T.SkinnedMesh(geo, m2); c.bind(esqueleto, new T.Matrix4()); c.boundingSphere = EM_VOLTA; c.visible = false; c.renderOrder = ordem; c.userData.semMascara = true; corpo.add(c); cascas.push(c); }
      }
      let erguido = null;
      if (nome === 'mulher' && cidade) {         // a dor de cabeça: a mão esquerda na testa, com os dedos juntos e encostados nela (os lugares são contados da cabeça já baixa, como ela fica com dor)
        const h = V(...d.ossos.find(o => o.n === 'head').p), n = V(...d.ossos.find(o => o.n === 'neck_01').p), q1 = new T.Quaternion().setFromEuler(new T.Euler(-0.04, 0, 0)), q2 = q1.clone().multiply(new T.Quaternion().setFromEuler(new T.Euler(-0.10, 0, 0.07))), h2 = h.clone().sub(n).applyQuaternion(q1).add(n), rosto = (x, y, z) => V(x, y, z).applyQuaternion(q2).add(h2);
        cidade.mover(O, d, 'l', rosto(-0.045, 0.067, -0.110), V(0.92, 0.32, -0.22).applyQuaternion(q2), V(0, 1, 0), V(-0.6, -1, -0.6), { index: rosto(0.022, 0.090, -0.101), middle: rosto(0.028, 0.076, -0.104), ring: rosto(0.024, 0.062, -0.108), pinky: rosto(0.010, 0.050, -0.111), thumb: rosto(-0.036, 0.112, -0.088) });
        erguido = {}; for (const o of d.ossos) if (/_l$/.test(o.n) && o.n !== 'foot_l') { erguido[o.n] = O[o.n].quaternion.clone(); O[o.n].quaternion.identity(); }
      }
      const posto = violao && violao(corpo, O, d);
      if (Array.isArray(posto)) for (const m of posto) for (const [m2, ordem] of [[silhueta(), 900], [gordo(null, noCaixa), 901]]) { const c = new T.Mesh(m.geometry, m2); c.visible = false; c.renderOrder = ordem; c.userData.semMascara = true; m.add(c); cascas.push(c); }   // (o que ele veste por cima também entra na silhueta: o chapéu do padeiro)
      return { grupo, corpo, O, d, comRosto, erguido, contorno: { set visible(v) { for (const c of cascas) c.visible = v; } } };
    }
    // O chapéu do padeiro: a faixa lisa em volta da cabeça e o pano pregueado, que cai um pouco para o lado. Vai preso à cabeça.
    function chapeuDePadeiro(corpo, O, d) {
      const c = d.partes.cabelo, h = d.ossos.find(o => o.n === 'head').p, topo = c.max[1] - h[1], meio = (c.min[2] + c.max[2]) / 2 - h[2], pano = new T.MeshStandardMaterial({ color: 0xf3f0e8, roughness: 0.92, side: T.DoubleSide });
      melhorar(pano, 'linho', { m: 0.16, contraste: 0.25, relevo: 0.5, asp: [0, 0.92] });
      const perfil = [[0.101, 0], [0.1035, 0.003], [0.1045, 0.030], [0.1045, 0.062], [0.1035, 0.066], [0.112, 0.074], [0.130, 0.092], [0.143, 0.114], [0.146, 0.136], [0.138, 0.154], [0.116, 0.166], [0.080, 0.172], [0.040, 0.173], [0.001, 0.172]];
      const g = new T.LatheGeometry(new T.SplineCurve(perfil.map(q => new T.Vector2(...q))).getPoints(52), 144), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), solto = entre((y - 0.066) / 0.03, 0, 1), k = 1 + solto * (0.030 * sin(a * 22) + 0.018 * sin(a * 9 + 1.3) + 0.012 * sin(a * 5)) * min(1, hypot(x, z) / 0.05);
        p.setXYZ(i, x * k * 0.95 + solto * 0.012, y - solto * 0.012 * cos(a - 0.6) * hypot(x, z) / 0.14, z * k * 1.10);
      }
      g.computeVertexNormals();
      const m = new T.Mesh(g, pano); m.position.set(0, topo - 0.075, meio + 0.004); m.rotation.x = 0.10; m.castShadow = m.receiveShadow = true; O.head.add(m); return [m];
    }
    // (mapa: a imagem do cabelo, que é de fios recortados: a borda acompanha os fios, e não as folhas em que eles estão pintados)
    const daBorda = new Map();
    function silhueta(mapa) {
      const k = 's' + (mapa ? mapa.id : ''); if (daBorda.has(k)) return daBorda.get(k);
      const m = M.mascara.clone(); if (mapa) Object.assign(m, { map: mapa, alphaTest: 0.42 }); daBorda.set(k, m); return m;
    }
    function gordo(mapa, atras) {                // (atras: a de quem está atrás de um balcão, que tem de cortar a borda)
      const k = 'g' + (atras ? 'c' : '') + (mapa ? mapa.id : ''); if (daBorda.has(k)) return daBorda.get(k);
      const m = new T.MeshBasicMaterial({ color: 0x00e5ff, side: T.DoubleSide, toneMapped: false, transparent: true, depthWrite: false }); for (const q of ['stencilWrite', 'stencilRef', 'stencilFunc', 'stencilFuncMask', 'stencilWriteMask', 'stencilFail', 'stencilZFail', 'stencilZPass']) m[q] = M.aro[q];
      if (mapa) { m.map = mapa; m.alphaTest = 0.42; }
      m.onBeforeCompile = p => { p.vertexShader = p.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\n#ifdef USE_SKINNING\n\ttransformed += normalize( objectNormal ) * 0.016;\n#else\n\ttransformed += normalize( normal ) * 0.016;\n#endif').replace('#include <project_vertex>', '#include <project_vertex>\n\tmvPosition.xyz *= 1.0 - min( ' + (atras ? '0.02' : '0.12') + ' / length( mvPosition.xyz ), 0.2 ); gl_Position = projectionMatrix * mvPosition;');   // (um pouco mais perto de quem olha: o assento da poltrona não corta a borda)
      if (mapa) p.fragmentShader = p.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.a *= texture2D( map, vMapUv ).a;'); };
      daBorda.set(k, luminoso(m)); m.customProgramCacheKey = () => 'gordo' + (atras ? 'c' : '') + (mapa ? 'm' : ''); return m;
    }
    // A mesma vida do desenho simples: respira, pisca, olha em volta ou para quem chega perto, tamborila os dedos, bate o pé, sorri.
    function animarPessoa(p, tipo) {
      const O = p.O, fase = (tipo === 'mulher' ? 3 : tipo === 'violeiro' ? 9 : 14) + Math.random() * 3, violeiro = tipo === 'violeiro', er = p.erguido, q0 = new T.Quaternion(), qe = new T.Quaternion(), euler = new T.Euler(); let olhar = 0, alivio = 0, riso = 0, antes = null;
      return (t, perto, feliz) => {
        const k = 1 - exp(-min(0.1, antes === null ? 0 : max(0, t - antes)) * 4.5); antes = t; alivio += ((feliz ? 1 : 0) - alivio) * k * 0.6; riso += ((feliz || violeiro ? 1 : 0) - riso) * k;
        const ar = sin(t * 1.5 + fase); O.spine_02.scale.set(1 + 0.006 * ar, 1 + 0.004 * ar, 1 + 0.014 * ar);
        const quer = perto ? entre(Math.atan2(-perto.x, -perto.z), -0.95, 0.95) : 0.24 * sin(t * 0.37 + fase); olhar += (quer - olhar) * k;
        const dor = er ? 1 - alivio : 0, vira = olhar * (1 - 0.95 * dor);
        O.neck_01.rotation.set(-0.04 * dor, vira * 0.4, 0); O.head.rotation.set(0.03 * (1 - 0.8 * dor) * sin(t * 0.53 + fase) - 0.10 * dor - (violeiro ? 0.12 : 0), vira * 0.6, 0.07 * dor + (violeiro ? 0.06 * sin(t * PI / 0.9) : 0));
        const pisca = (t + fase) % 4.3 < 0.14 ? 1 : dor * 0.45; for (const s of p.comRosto) { s.morphTargetInfluences[0] = pisca; s.morphTargetInfluences[1] = 0.75 * riso; }
        const bate = !feliz && (t + fase * 2) % 9 < 1.4; ['index_01_r', 'middle_01_r', 'ring_01_r', 'pinky_01_r'].forEach((n, i) => { if (violeiro) O[n].quaternion.setFromAxisAngle(O[n].userData.eixo, 0.16 * sin(t * PI / 0.15 - i * 0.9)).multiply(O[n].userData.base); else O[n].rotation.x = bate ? 0.20 * max(0, sin(t * 14 - i * 0.7)) : 0; });
        O.foot_l.rotation.x = violeiro ? 0.24 * max(0, sin(t * PI / 0.3)) : (t + fase) % 13 < 2.2 ? 0.28 * max(0, sin(t * 9)) : 0;
        if (violeiro) { O.lowerarm_r.quaternion.setFromEuler(euler.set(0.05 * sin(t * PI / 0.3), 0, 0.02 * sin(t * PI / 0.3))); if (O.lowerarm_r.userData.base) O.lowerarm_r.quaternion.premultiply(O.lowerarm_r.userData.base); }
        if (er) for (const n in er) { qe.copy(er[n]); q0.identity().slerp(qe, 1 - suave(alivio)); if (n === 'hand_l') q0.multiply(qe.setFromEuler(euler.set(0, 0, 0.045 * sin(t * 2.3) * dor))); O[n].quaternion.copy(q0); }
      };
    }

    // ---------- o acabamento da imagem ----------
    // A cena é desenhada com a luz de verdade (sem cortar o que passa do branco) numa imagem à parte. Dela saem a sombra do contato (o
    // canto entre duas coisas recebe menos luz) e o halo do que brilha muito; no fim vêm o contraste e a cor da tela. Nos desafios 1 a 3, o
    // reflexo é desenhado antes, do mesmo jeito, e entra por baixo do mundo. O que o jogo escreve na imagem (camada 2) vai por cima, sem nada disso.
    const tela = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadro = new T.Mesh(new T.PlaneGeometry(2, 2)), soQuadro = new T.Scene(); soQuadro.add(quadro); quadro.frustumCulled = false;
    const VERT = 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', passe = (frag, u) => new T.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false, blending: T.NoBlending });
    const uv2 = () => ({ value: new T.Vector2() }), tex = () => ({ value: null });
    const contato = passe(`varying vec2 v; uniform sampler2D prof; uniform vec2 px; uniform mat4 inv; uniform float esc, alcance;
      vec3 onde(vec2 u) { vec4 c = inv * vec4(vec3(u, texture2D(prof, u).r) * 2.0 - 1.0, 1.0); return c.xyz / c.w; }
      void main() {
        float d = texture2D(prof, v).r; if (d >= 0.99999) { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; }
        vec3 P = onde(v), e = P - onde(v - vec2(px.x, 0.0)), r = onde(v + vec2(px.x, 0.0)) - P, b = P - onde(v - vec2(0.0, px.y)), t = onde(v + vec2(0.0, px.y)) - P;
        vec3 N = normalize(cross(abs(e.z) < abs(r.z) ? e : r, abs(b.z) < abs(t.z) ? b : t));
        float raio = clamp(alcance * esc / -P.z, 3.0, 150.0), giro = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), s = 0.0;
        for (int i = 0; i < 14; i++) { float a = (float(i) + 0.5) / 14.0, g = giro + float(i) * 2.399963; vec3 q = onde(v + vec2(cos(g), sin(g)) * raio * a * px) - P; float l2 = dot(q, q); s += max(1.0 - l2 / (alcance * alcance), 0.0) * max((dot(q, N) - 0.006 + 0.0022 * P.z) / sqrt(l2 + 1e-4), 0.0); }
        gl_FragColor = vec4(clamp(1.0 - s * 2.1 / 14.0 * 1.35, 0.0, 1.0), clamp(-P.z / 60.0, 0.0, 1.0), 0.0, 1.0);
      }`, { prof: tex(), px: uv2(), inv: { value: new T.Matrix4() }, esc: { value: 1 }, alcance: { value: 0.42 } });
    const alisa = passe(`varying vec2 v; uniform sampler2D de; uniform vec2 px; void main() { vec4 m = texture2D(de, v); float s = m.r, p = 1.0; for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec4 q = texture2D(de, v + px * float(i)); float w = exp(-float(i * i) * 0.12) * max(0.0, 1.0 - abs(q.g - m.g) * 40.0 / (0.02 + m.g)); s += q.r * w; p += w; } gl_FragColor = vec4(s / p, m.g, 0.0, 1.0); }`, { de: tex(), px: uv2() });
    const fundo = passe(`varying vec2 v; uniform sampler2D de, sombra; void main() { vec3 c = texture2D(de, v).rgb; float l = dot(c, vec3(0.3, 0.6, 0.1)); gl_FragColor = vec4(c * mix(pow(texture2D(sombra, v).r, 1.15), 1.0, smoothstep(1.2, 3.0, l)), 1.0); }`, { de: tex(), sombra: tex() });
    const desce = passe(`varying vec2 v; uniform sampler2D de; uniform vec2 px; uniform float corte; void main() { vec3 s = vec3(0.0); for (int i = 0; i < 4; i++) { vec3 c = clamp(texture2D(de, v + px * vec2(i < 2 ? -1.0 : 1.0, (i == 0 || i == 2) ? -1.0 : 1.0)).rgb, 0.0, 9.0); if (corte > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(corte, corte * 2.4, l); } s += c; } gl_FragColor = vec4(s * 0.25, 1.0); }`, { de: tex(), px: uv2(), corte: { value: 0 } });
    const sobe = passe(`varying vec2 v; uniform sampler2D de; uniform vec2 px; void main() { vec3 s = vec3(0.0); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) s += texture2D(de, v + px * vec2(float(x), float(y))).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0); gl_FragColor = vec4(s / 16.0, 1.0); }`, { de: tex(), px: uv2() });
    sobe.blending = T.AdditiveBlending; sobe.transparent = true;
    const fim = passe(`varying vec2 v; uniform sampler2D de, halo, sombra; uniform float formato, exposicao;
      vec3 cinema(vec3 c) { c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * (c / 0.6); c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081); return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0); }
      void main() {
        vec3 c = texture2D(de, v).rgb; float l = dot(c, vec3(0.3, 0.6, 0.1)); c *= mix(pow(texture2D(sombra, v).r, 1.15), 1.0, smoothstep(1.2, 3.0, l)); if (min(c.r, min(c.g, c.b)) > -0.004) c += texture2D(halo, v).rgb * 0.055;   // (as cores exatas mais vivas, como a da borda de destaque, têm um canal abaixo de zero: o halo as desbotaria)
        vec2 q = (v - 0.5) * vec2(formato, 1.0); c *= mix(1.0, 0.80, smoothstep(0.45, 1.15, length(q)));
        c = cinema(c * exposicao); gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0);
      }`, { de: tex(), halo: tex(), sombra: tex(), formato: { value: 1.78 }, exposicao: { value: EXPOSICAO } });
    const jogos = new Map(), tam = new T.Vector2();
    let fineza = 1, lentos = 0, medidos = 0, antes = 0, temReflexo = false;   // (num computador fraco a imagem de quem assiste fica menor, até o desenho caber no tempo)
    function alvos(w, h) {
      const chave = w + 'x' + h; let j = jogos.get(chave);
      if (!j) {
        if (jogos.size > 3) { const [velha, v] = jogos.entries().next().value; jogos.delete(velha); for (const a of v.todos) { if (a.depthTexture) a.depthTexture.dispose(); a.dispose(); } }
        const o = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter }, w2 = max(2, w >> 1), h2 = max(2, h >> 1);
        const grande = () => { const a = new T.WebGLRenderTarget(w, h, Object.assign({ samples: 4, stencilBuffer: true }, o)); a.depthTexture = new T.DepthTexture(w, h, T.UnsignedInt248Type); a.depthTexture.format = T.DepthStencilFormat; return a; };
        j = { cena: grande(), reflexo: J.semEspelho ? null : grande(), sombra: [0, 1].map(() => new T.WebGLRenderTarget(w2, h2, Object.assign({ depthBuffer: false }, o))), sombraR: J.semEspelho ? null : new T.WebGLRenderTarget(w2, h2, Object.assign({ depthBuffer: false }, o)), halos: [] };
        for (let i = 1; i <= 5; i++) j.halos.push(new T.WebGLRenderTarget(max(2, w >> i), max(2, h >> i), Object.assign({ depthBuffer: false }, o)));
        j.todos = [j.cena, j.reflexo, ...j.sombra, j.sombraR, ...j.halos].filter(Boolean); jogos.set(chave, j);
      } else { jogos.delete(chave); jogos.set(chave, j); }   // (a usada por último vai para o fim da fila)
      return j;
    }
    function passar(mat, alvo, limpa) { quadro.material = mat; renderer.setRenderTarget(alvo); if (limpa) renderer.clear(); renderer.render(soQuadro, tela); }
    function sombrear(A, de, para, cam) {          // a sombra do contato, a partir da distância de cada ponto
      const w = de.width, h = de.height, u = contato.uniforms; u.prof.value = de.depthTexture; u.px.value.set(1 / w, 1 / h); u.inv.value.copy(cam.projectionMatrixInverse); u.esc.value = h * 0.5 * cam.projectionMatrix.elements[5];
      passar(contato, A.sombra[0], false); alisa.uniforms.de.value = A.sombra[0].texture; alisa.uniforms.px.value.set(1 / A.sombra[0].width, 0); passar(alisa, A.sombra[1], false);
      alisa.uniforms.de.value = A.sombra[1].texture; alisa.uniforms.px.value.set(0, 1 / A.sombra[0].height); passar(alisa, para, false);
    }
    // (porta: o pedaço da tela em que se está desenhando — a tela inteira ou, na vila coletiva, o quadro de um dos robôs)
    const porta = new T.Vector4();
    function tamanho() {
      renderer.getCurrentViewport(porta); if (!(porta.z > 1 && porta.w > 1)) { renderer.getDrawingBufferSize(tam); porta.set(0, 0, tam.x, tam.y); }
      const f = porta.z !== J.FRAME.l || porta.w !== J.FRAME.a ? fineza : 1; return alvos(max(2, Math.round(porta.z * f)), max(2, Math.round(porta.w * f)));
    }
    // O que é escrito por cima da imagem pronta: a camada 2 (o painel do robô), a 3 (o balão das pessoas, para quem voa) e, na vila coletiva,
    // o balão de fala de cada robô, 16 camadas acima da do corpo dele. Esse some atrás do que está na frente dele: quem diz é a distância guardada da imagem.
    const CORPOS = J.DESAFIO === 'V' ? 1 << 1 | 1 << 11 | 1 << 12 | 1 << 13 : 0, prof = { value: null }, quadroDaTela = { value: porta };
    function fala(m) {
      m.depthTest = false; m.onBeforeCompile = p => { p.uniforms.uProf = prof; p.uniforms.uQuadro = quadroDaTela; p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uProf; uniform vec4 uQuadro;').replace('#include <map_fragment>', 'if ( texture2D( uProf, ( gl_FragCoord.xy - uQuadro.xy ) / uQuadro.zw ).r < gl_FragCoord.z - 0.00002 ) discard;\n#include <map_fragment>'); };
      m.customProgramCacheKey = () => 'fala'; return m;
    }
    // O mundo refletido (desafios 1 a 3), na hora em que jogo.js já o virou.
    function reflexo(cam) {
      const A = tamanho(); U.espelho.value.set(-1, 2 * J.Z_ESPELHO); U.imagem.value = 1;
      renderer.setRenderTarget(A.reflexo); renderer.clear(); if (prontos.ok) renderer.render(cena, cam);
      U.espelho.value.set(1, 0); sombrear(A, A.reflexo, A.sombraR, cam); renderer.setRenderTarget(null); U.imagem.value = 0; temReflexo = true;
    }
    function desenhar(cam) {
      if (cidade && prontos.ok) cidade.antes(cam);
      renderer.getDrawingBufferSize(tam); const A = tamanho(), parte = porta.z < tam.x - 1;   // (parte: um quadro da tela dividida, que é desenhada umas 14 vezes por segundo, um quadro logo depois do outro)
      if (tam.x !== J.FRAME.l || tam.y !== J.FRAME.a) {
        const agora = performance.now(), dt = agora - antes; antes = agora;
        if (dt < (parte ? 400 : 200) && !(parte && dt < 50)) { medidos++; if (dt > (parte ? saida.compasso + 60 : 45)) lentos++; }   // (o ritmo de descanso da página é de 30 por segundo, 33 ms: isso não é lentidão)
        if (medidos >= 90) { if (lentos > 55 && fineza > 0.5) fineza -= 0.2; medidos = lentos = 0; }
      }
      const mascara = cam.layers.mask, porCima = mascara & (4 | 8) | (mascara & CORPOS) << 16, w = A.cena.width, h = A.cena.height;
      renderer.setRenderTarget(A.cena); renderer.clear();
      if (temReflexo) { fundo.uniforms.de.value = A.reflexo.texture; fundo.uniforms.sombra.value = A.sombraR.texture; passar(fundo, A.cena, false); }
      temReflexo = false; cam.layers.mask = mascara & ~porCima; U.imagem.value = 1;
      if (prontos.ok) renderer.render(cena, cam);   // (enquanto as imagens chegam, uma fração de segundo, fica tudo escuro)
      cam.layers.mask = mascara; U.imagem.value = 0;
      sombrear(A, A.cena, A.sombra[0], cam);
      let de = A.cena, lw = w, lh = h;              // o halo do que brilha: a imagem vai diminuindo, e volta somando
      A.halos.forEach((a, i) => { desce.uniforms.de.value = de.texture; desce.uniforms.px.value.set(0.5 / lw, 0.5 / lh); desce.uniforms.corte.value = i === 0 ? 1.6 : 0; passar(desce, a, false); de = a; lw = a.width; lh = a.height; });
      for (let i = A.halos.length - 1; i > 0; i--) { sobe.uniforms.de.value = A.halos[i].texture; sobe.uniforms.px.value.set(1 / A.halos[i].width, 1 / A.halos[i].height); passar(sobe, A.halos[i - 1], false); }
      fim.uniforms.de.value = A.cena.texture; fim.uniforms.halo.value = A.halos[0].texture; fim.uniforms.sombra.value = A.sombra[0].texture; fim.uniforms.formato.value = w / h; passar(fim, null, false);
      if (porCima) { prof.value = A.cena.depthTexture; cam.layers.mask = porCima; renderer.clear(false, true, true); renderer.render(cena, cam); cam.layers.mask = mascara; }
    }

    const eles = Object.assign(ferramentas, { metalicos, pintura, robo, segurar, porMao, pessoa, animarPessoa, reflexo, desenhar, fim, contato });
    const salas = eles.salas = window.casasPartes.salas(eles), cidade = RUA && window.casasPartes.cidade ? window.casasPartes.cidade(eles) : null;
    // Quando as imagens acabam de chegar: a luz rebatida do próprio lugar, e os programas da placa de vídeo, antes da primeira imagem.
    // (os programas são pedidos todos de uma vez, e a placa os faz ao mesmo tempo: um de cada vez, na hora do primeiro desenho, a cidade
    // levaria mais de quinze segundos para abrir. Por isso a luz de cada lugar, que já precisa desenhar, só é feita depois.)
    prontos.espera = Promise.resolve().then(() => Promise.all(esperas)).then(async () => {
      cena.traverse(l => { if (l.isLight) l.layers.enable(2); });   // (as mesmas luzes no desenho do painel da imagem, que é outro: se elas mudassem de um para o outro, a placa faria o dobro de programas)
      luminoso(M.aro);                          // (jogo.js troca o programa dela depois de criada: a cor exata tem de entrar de novo, por cima)
      const lugar = cidade || salas; lugar.preparar(); let feitos = null;
      try { renderer.setRenderTarget(alvos(J.FRAME.l, J.FRAME.a).cena); feitos = renderer.compileAsync(cena, camera); } catch (e) { } finally { renderer.setRenderTarget(null); }
      await Promise.race([feitos, new Promise(ok => setTimeout(ok, 20000))]).catch(() => { });
      lugar.ambiente(); prontos.ok = true; J.acordar();
    });
    // Enquanto isso, a tela diz o que está acontecendo (só para quem assiste: a imagem da iA só sai com tudo pronto).
    const aviso = document.createElement('div'); aviso.className = 'painel'; aviso.textContent = 'preparando o cenário…'; Object.assign(aviso.style, { left: 'calc(var(--tela-x, 0px) + var(--tela-l, 100vw) / 2)', top: 'calc(var(--tela-y, 0px) + var(--tela-a, 100vh) / 2)', transform: 'translate(-50%, -50%)', fontSize: '15px' });
    const mostra = setTimeout(() => document.body.append(aviso), 300), some = () => { clearTimeout(mostra); aviso.remove(); }; prontos.espera.then(some, some);
    const saida = {
      compasso: 62,                             // (na tela dividida, de quanto em quanto tempo jogo.js a desenha, em milissegundos)
      reflexo, desenhar, robo, salas, cidade, segurar, fala, antes(cam) { if (cidade && prontos.ok) cidade.antes(cam); }, get fineza() { return fineza; }, get pronto() { return prontos.ok; }, gente: eles,
      // jogo.js: quem mora ali (a mulher do flat, o violeiro da praça, o morador da casa amarela e o da casa azul)
      pessoa(mulher, camisa, violeiro, caixa) {
        if (caixa) {                            // quem fica no caixa de uma loja: num banquinho, atrás do balcão
          const p = pessoa(caixa, caixa === 'padaria' ? chapeuDePadeiro : null, true); salas.banquinho(p.grupo); J.sombraNoChao(p.grupo, 0.3, 0.006);
          return { grupo: p.grupo, animar: animarPessoa(p, caixa), contorno: p.contorno };
        }
        const nome = violeiro ? 'violeiro' : mulher ? 'mulher' : camisa ? 'vizinho' : 'homem', p = pessoa(nome, violeiro && cidade ? cidade.violao : null); if (!violeiro) salas.poltrona(p.grupo, nome); J.sombraNoChao(p.grupo, 0.6, 0.006);
        return { grupo: p.grupo, animar: animarPessoa(p, nome), contorno: p.contorno };
      },
      // jogo.js: as mãos do robô da vez, a cada quadro (`visual`: onde ele está agora)
      corpo(eu, b, o, embaixo, parado, estendido) { const m = eu.maos; if (!m) return; if (o) segurar(m.direita, o, embaixo ? 0 : estendido, embaixo, embaixo ? 1 : entre((b - parado) / (estendido - parado), 0, 1)); else porMao(m.direita, m.direita.solta, aberta, entre((b - parado) / 1.0, 0, 1)); },
      passo(t) { U.tempo.value = t % 5000; for (const f of animados) f(t); },
    };
    return saida;
  }
  window.casasPartes = window.casasPartes || {};
  window.casasReais = { montar, luminoso };
})();

// ---------- as salas (desafios 1 a 3), os móveis e os objetos ----------
// O que também vale para os cômodos da cidade: as paredes com lambri, as portas, os quadros, as arandelas, a cozinha.
if (window.casasReais) window.casasPartes.salas = F => {
  'use strict';
  const { NORMAL_DE_DOIS, J, T, U, V, textura, melhorar, comFoto, oficina, juntar, costurar, caixaR, cil, esf, tubo, dado, entre, metalicos } = F, { M, cena, raiz, renderer } = J, { sin, cos, abs, min, max, PI, hypot } = Math, A = J.SALA.A;

  // A imagem inteira posta pelo desenho da peça (o tapete, os quadros): cor, relevo e aspereza.
  function comMapa(m, nome, o = {}) {
    m.map = o.recorte ? textura(nome, { solta: true, so: o.recorte.join() }) : textura(nome, { solta: !o.repete }); m.color.set(o.cor ?? 0xffffff); m.bumpMap = null; m.userData.foto = nome;
    if (o.recorte) { const [x, y, l, a] = o.recorte; m.map.offset.set(x, y); m.map.repeat.set(l, a); }
    if (F.daArte('imagens', nome + '~') !== undefined) {
      m.normalMap = textura(nome + '~', { dados: true, solta: !o.repete, so: o.recorte ? o.recorte.join() : '' }); m.normalMap.offset.copy(m.map.offset); m.normalMap.repeat.copy(m.map.repeat); m.normalScale.setScalar(o.relevo ?? 1); const [vezes, mais] = o.asp || [1, 0];
      m.onBeforeCompile = p => { p.fragmentShader = p.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n\troughnessFactor = clamp( texture2D( normalMap, vNormalMapUv ).b * ${vezes.toFixed(3)} + ${mais.toFixed(3)}, 0.03, 1.0 );`)
        .replace('#include <normal_fragment_maps>', NORMAL_DE_DOIS); };
      m.customProgramCacheKey = () => 'mapa' + vezes + ',' + mais;
    }
    m.needsUpdate = true; return m;
  }

  // ---------- a parede ----------
  // Um relevo desenhado em metros vira a cor (com os cantos dos frisos mais escuros) e as normais. L metros de largura (repete) por A de altura.
  function paredeDeRelevo(L, l, a, altura, cor) {
    const h = new Float32Array(l * a), px = L / l, py = A / a, c = document.createElement('canvas'), n = document.createElement('canvas'); c.width = n.width = l; c.height = n.height = a;
    for (let j = 0; j < a; j++) for (let i = 0; i < l; i++) h[j * l + i] = altura((i + 0.5) * px, A - (j + 0.5) * py);
    const g = c.getContext('2d'), G = n.getContext('2d'), C = g.createImageData(l, a), N = G.createImageData(l, a), em = (i, j) => h[entre(j, 0, a - 1) * l + (i + l) % l], r = dado(5);
    for (let j = 0; j < a; j++) for (let i = 0; i < l; i++) {
      const k = (j * l + i) * 4, dx = (em(i + 1, j) - em(i - 1, j)) / (2 * px), dy = (em(i, j - 1) - em(i, j + 1)) / (2 * py), q = 1 / hypot(dx, dy, 1), aqui = h[j * l + i];
      N.data[k] = 127.5 - 127.5 * dx * q; N.data[k + 1] = 127.5 - 127.5 * dy * q; N.data[k + 2] = 255 * q; N.data[k + 3] = 255;
      let fundo = 0; for (const d of [3, 7, 13]) fundo += max(0, em(i + d, j) - aqui) + max(0, em(i - d, j) - aqui) + max(0, em(i, j + d) - aqui) + max(0, em(i, j - d) - aqui);
      const s = (1 - min(0.42, fundo * 8)) * (0.992 + 0.016 * r()), [R, B, Z] = cor((i + 0.5) * px, A - (j + 0.5) * py); C.data[k] = R * s; C.data[k + 1] = B * s; C.data[k + 2] = Z * s; C.data[k + 3] = 255;
    }
    g.putImageData(C, 0, 0); G.putImageData(N, 0, 0);
    const pronta = (cv, dados) => { const t = new T.CanvasTexture(cv); t.wrapS = T.RepeatWrapping; t.anisotropy = 16; if (!dados) t.colorSpace = T.SRGBColorSpace; return t; };
    return { map: pronta(c), normalMap: pronta(n, true) };
  }
  // o friso: uma meia-cana de `largura` em volta da distância d = 0
  const cana = (d, largura, alto) => { const x = d / (largura / 2); return abs(x) < 1 ? alto * Math.sqrt(1 - x * x) : 0; };
  // dentro de um retângulo: a distância até a beirada (positiva dentro)
  const dentroDe = (x, y, x0, x1, y0, y1) => min(x - x0, x1 - x, y - y0, y1 - y);
  const lambri = (x, y) => {                    // painel de madeira pintada até 1 m, com uma almofada por metro
    if (y > 1.0) return 0;
    let h = 0.012; const d = dentroDe(x, y, 0.088, 0.912, 0.205, 0.845);
    h += cana(d - 0.012, 0.026, 0.009) + (d > 0.025 ? -0.006 : 0); if (d > 0.045) h += min(0.007, (d - 0.045) * 0.32);
    if (min(x, 1 - x) < 0.0022) h -= 0.003; if (y > 0.945) h += cana(y - 0.972, 0.05, 0.012);
    return h;
  };
  const hex = c => { const k = new T.Color(c); return [k.r, k.g, k.b].map(x => (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055) * 255); };
  const verde = hex(J.COR_PAREDE), branco = hex(0xf1eee6);
  function vestirParede(m, tex) { m.map = tex.map; m.normalMap = tex.normalMap; m.color.set(0xffffff); melhorar(m, 'reboco', { m: 1.6, mundo: true, contraste: 0.22, relevo: 0.4, asp: [0.5, 0.36] }); return m; }
  vestirParede(M.parede, paredeDeRelevo(1, 512, 1536, lambri, (x, y) => y > 1.0 && y < A - 0.1 ? verde : branco));
  melhorar(M.paredeLisa, 'reboco', { m: 1.6, mundo: true, contraste: 0.22, relevo: 0.4, asp: [0.5, 0.36] });
  melhorar(M.teto, 'reboco', { m: 2.2, mundo: true, contraste: 0.18, relevo: 0.3, asp: [0.2, 0.75] });
  melhorar(M.rodape, 'reboco', { m: 1.1, mundo: true, contraste: 0.2, relevo: 0.12, asp: [0.2, 0.30] });
  melhorar(M.piso, 'taco', { m: 2.2, mundo: true, foto: 0.92, relevo: 1.1, asp: [0.95, -0.10], mapa: null, reflexo: 1, cor: 0xf0e2d0 }); M.tapete.color.set(0xd2cabd);
  melhorar(M.ladrilho, 'ladrilho', { m: 2, mundo: true, foto: 0, contraste: 0.92, relevo: 0.8, asp: [0.8, -0.05], mapa: null, reflexo: 1, cor: 0xb9bdb6 });
  melhorar(M.azulejo, 'azulejo', { m: 0.72, mundo: true, foto: 0.55, relevo: 1, asp: [0.6, -0.02], mapa: null, cor: 0xe9e6dc });
  comMapa(M.tapete, 'tapete-claro', { asp: [0.2, 0.8], relevo: 0.9 });
  melhorar(M.nogueira, 'nogueira', { m: 0.7, contraste: 1, relevo: 0.8, asp: [0.7, 0.05] });
  melhorar(M.porta, 'nogueira', { m: 0.9, gira: false, contraste: 1.1, relevo: 0.8, asp: [0.7, 0.10] });
  melhorar(M.palha, 'vime', { m: 0.22, foto: 0.8, relevo: 1.3, mapa: null, cor: 0xd8a868 }); melhorar(M.palhaEscura, 'vime', { m: 0.12, foto: 0.25, relevo: 1, contraste: 0.8 }); melhorar(M.fundoCesta, 'vime', { m: 0.24, foto: 0.6, relevo: 1.2 });
  comMapa(M.quadro, 'quadro-mar', { recorte: [0.02, 0, 0.96, 1], asp: [0.4, 0.3], relevo: 0.8 }); comMapa(M.arte, 'quadro-botanico', { recorte: [0, 0.07, 1, 0.86] });
  Object.assign(M.latao, { roughness: 0.27, bumpMap: metalicos.aco.bumpMap, bumpScale: 0.12 }); M.latao.color.set(0xc49a55); M.latao.needsUpdate = true;
  Object.assign(M.inox, { metalness: 0.95, roughness: 0.33, bumpMap: metalicos.aco.bumpMap, bumpScale: 0.12 }); M.inox.color.set(0xc9cdd0); M.inox.needsUpdate = true; Object.assign(M.inoxEscuro, { metalness: 0.95, roughness: 0.38 });

  // ---------- as peças de acabamento ----------
  // Um perfil ([para fora da parede, para cima]) esticado ao longo de x: sancas, rodapés, corrimãos.
  function perfilado(pontos, comp) {
    const f = new T.Shape(pontos.map(p => new T.Vector2(p[0], p[1]))), g = new T.ExtrudeGeometry(f, { depth: comp, bevelEnabled: false, steps: 1 }); return g.translate(0, 0, -comp / 2).rotateY(-PI / 2);   // (para fora: +z)
  }
  const curva = (de, ate, k, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [de[0] + (ate[0] - de[0]) * (k ? 1 - cos(t * PI / 2) : sin(t * PI / 2)), de[1] + (ate[1] - de[1]) * (k ? sin(t * PI / 2) : 1 - cos(t * PI / 2))]; });
  const RODAPE = [[0, 0], [0.024, 0], [0.024, 0.085], ...curva([0.024, 0.085], [0.010, 0.115], false), [0.010, 0.122], [0, 0.122]];
  const SANCA = [[0, 0], [0, -0.105], [0.012, -0.105], [0.012, -0.092], ...curva([0.012, -0.092], [0.078, -0.020], true, 8), [0.090, -0.020], [0.090, 0]];
  const CORRIMAO = [[0, -0.030], [0.016, -0.026], ...curva([0.016, -0.018], [0.034, -0.004], true, 5), [0.034, 0.006], [0.028, 0.012], [0, 0.012]];
  // Uma moldura: um perfil que dá a volta num retângulo de l x a (o vão da tela), com as quinas em meia-esquadria. Olha para +z.
  function moldura(l, a, perfil) {
    const pos = [], n = perfil.length, q = [[-1, -1], [1, -1], [1, 1], [-1, 1]], em = (k, i) => { const [f, z] = perfil[i % n], [x, y] = q[k % 4]; return [x * (l / 2 + f), y * (a / 2 + f), z]; };
    for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) { const A1 = em(k, i), B = em(k + 1, i), C = em(k + 1, i + 1), D = em(k, i + 1); pos.push(...A1, ...C, ...B, ...A1, ...D, ...C); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
  }
  const MOLDURA = [[-0.008, 0], [-0.008, 0.012], [0.004, 0.020], [0.014, 0.018], [0.022, 0.026], [0.036, 0.032], [0.048, 0.026], [0.056, 0.014], [0.060, 0]];
  const ouro = new T.MeshStandardMaterial({ color: 0xa8823f, metalness: 0.9, roughness: 0.42, bumpMap: metalicos.aco.bumpMap, bumpScale: 0.6 });
  const caixaDe = m => { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; return [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z]; };
  const nova = (pai, geo, mat, x = 0, y = 0, z = 0, sombra = true) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = true; m.castShadow = sombra; pai.add(m); return m; };

  // Um rodapé simples vira rodapé, corrimão do lambri e sanca, na mesma parede. (corrimao: só onde há lambri)
  function frisos(m, corrimao, sanca = true) {
    const [x, y, z] = caixaDe(m), aoLongoDoX = x > z, comp = aoLongoDoX ? x : z, grosso = aoLongoDoX ? z : x; if (m.userData.friso || abs(y - 0.12) > 0.02) return; m.userData.friso = true;
    const faces = grosso > 0.1 ? [1, -1] : [0], base = m.position, lista = [[RODAPE, 0]]; if (corrimao) lista.push([CORRIMAO, 1.0]); if (sanca) lista.push([SANCA, A]);
    const pega = faces.length === 1 ? [((aoLongoDoX ? base.z : base.x) > 0 ? -1 : 1)] : faces, of = oficina();
    for (const lado of pega) for (const [perfil, alto] of lista) {
      const g = perfilado(perfil, comp), fora = grosso > 0.1 ? grosso / 2 - 0.03 : -grosso / 2; of(g, M.rodape, aoLongoDoX ? 0 : lado * fora, alto - y / 2, aoLongoDoX ? lado * fora : 0, 0, aoLongoDoX ? (lado > 0 ? 0 : PI) : lado * PI / 2, 0);
    }
    m.geometry = juntarDe(of); m.castShadow = false;
  }
  function juntarDe(of) { const g = new T.Group(); of.pronta(g); return g.children.length === 1 ? g.children[0].geometry : juntar(g.children.map(c => c.geometry)); }

  // As almofadas e a maçaneta de uma porta. A folha é uma caixa fina; `eixo` é o lado fino dela.
  function almofadar(folha, fundas = [[0.12, 0.40], [0.47, 0.90]]) {
    if (folha.userData.almofadada) return; folha.userData.almofadada = true;
    const [x, y, z] = caixaDe(folha), fino = x < z ? 'x' : 'z', l = fino === 'x' ? z : x, g = min(x, z) / 2, of = oficina(), P = [[-0.030, 0], [-0.026, 0.007], [-0.014, 0.009], [-0.004, 0.004], [0, 0]];
    for (const lado of [1, -1]) for (const [a, b] of fundas) for (const c of l > 1.05 ? [-1, 1] : [0]) {
      const L = (l > 1.05 ? l / 2 : l) - 0.24, H = (b - a) * y, cx = c * l / 4, cy = (a + b) / 2 * y - y / 2;
      for (const [geo, fora] of [[moldura(L, H, P), 0], [new T.BoxGeometry(L - 0.10, H - 0.10, 0.007).toNonIndexed(), 0.0035]]) { const q = geo.clone(); q.translate(cx, cy, g + fora); if (fino === 'x') q.rotateY(lado * PI / 2); else if (lado < 0) q.rotateY(PI); of(q, folha.material); }
    }
    const nv = of.pronta(folha); for (const m of nv) m.layers.mask = folha.layers.mask;
  }
  // A mesma ideia nas portinhas dos armários: um quadro em volta de um rebaixo.
  function portinha(m) {
    if (m.userData.almofadada) return; m.userData.almofadada = true;
    const [x, y, z] = caixaDe(m), fino = x <= y && x <= z ? 'x' : z <= y ? 'z' : 'y', l = fino === 'x' ? z : x, a = fino === 'y' ? z : y, g = min(x, y, z) / 2; if (l < 0.2 || a < 0.2) return;
    const of = oficina(), w = 0.055, q = moldura(l - 2 * w, a - 2 * w, [[0, 0], [0.004, 0.007], [w - 0.008, 0.007], [w - 0.003, 0.004], [w - 0.002, 0]]); q.translate(0, 0, g);
    for (const lado of fino === 'x' ? [1, -1] : [1]) { const k = q.clone(); if (fino === 'x') k.rotateY(lado * PI / 2); else if (fino === 'y') k.rotateX(-PI / 2); of(k, m.material); }
    of.pronta(m);
  }

  // ---------- os objetos de pegar ----------
  const laca = cor => new T.MeshPhysicalMaterial({ color: cor, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.12, map: metalicos.casca.map, bumpMap: metalicos.casca.map, bumpScale: 0.25 });
  function objeto(o, nome) {
    const m = o.malha;
    if (/^(cubo|bola|cone|cilindro|rosquinha|triângulo)/.test(nome)) {
      const cor = m.material.color; m.material = laca(cor);                    // madeira laqueada; a bola é de borracha
      if (/^bola/.test(nome)) { m.material.clearcoat = 0.35; m.material.roughness = 0.5; const of = oficina(); for (const r of [0, PI / 2]) of(new T.TorusGeometry(0.1295, 0.0022, 6, 64).rotateY(r).rotateX(0.5), m.material); of.pronta(m); }
      if (/^cubo/.test(nome)) { const of = oficina(), P = [[-0.010, 0], [-0.006, 0.0035], [0, 0.0045], [0.006, 0.0035], [0.010, 0]]; for (const r of [[0, 0], [PI / 2, 0], [PI, 0], [-PI / 2, 0], [0, PI / 2], [0, -PI / 2]]) of(moldura(0.165, 0.165, P).translate(0, 0, 0.1195), m.material, 0, 0, 0, r[1], r[0], 0); of.pronta(m); }
      if (/^cilindro/.test(nome)) { const of = oficina(); for (const y of [-0.126, 0.126]) of(new T.TorusGeometry(0.1065, 0.0052, 10, 48).rotateX(PI / 2), m.material, 0, y, 0); of.pronta(m); }
    } else if (nome === 'presente') {
      const papel = new T.MeshPhysicalMaterial({ color: 0xb3202b, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.2, bumpMap: metalicos.casca.map, bumpScale: 0.3 }), fita = new T.MeshPhysicalMaterial({ color: 0xe2ae3c, roughness: 0.36, metalness: 0.35, sheen: 0.5, side: T.DoubleSide }), of = oficina();
      m.geometry = caixaR(0.15, 0.15, 0.15, 0.006, 2); m.material = papel; of(caixaR(0.156, 0.024, 0.156, 0.004, 2), papel, 0, 0.0645, 0);
      of(caixaR(0.159, 0.156, 0.030, 0.002, 2), fita, 0, 0.0005, 0); of(caixaR(0.030, 0.156, 0.159, 0.002, 2), fita, 0, 0.0005, 0);
      const laco = (a, incl) => { const c = new T.CatmullRomCurve3([V(0, 0, 0), V(0.022, 0.022, 0), V(0.050, 0.030, 0), V(0.060, 0.014, 0), V(0.040, 0.002, 0), V(0, 0, 0)]), pos = [], N = 28; for (let i = 0; i < N; i++) { const p = c.getPoint(i / N), q = c.getPoint((i + 1) / N), w = 0.013; pos.push(p.x, p.y, -w, q.x, q.y, -w, q.x, q.y, w, p.x, p.y, -w, q.x, q.y, w, p.x, p.y, w); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); of(costurar(g), fita, 0, 0.078, 0, 0, a, incl); };
      for (const a of [0.4, PI + 0.4, 0.4 + PI / 2, 0.4 - PI / 2]) laco(a, 0.05); of(caixaR(0.022, 0.018, 0.024, 0.006, 3), fita, 0, 0.086, 0, 0, 0.4, 0);
      of.pronta(m);
    } else if (nome === 'água') {
      const plastico = m.material = new T.MeshPhysicalMaterial({ color: 0xcfe6f7, roughness: 0.05, transparent: true, opacity: 0.32, clearcoat: 1, clearcoatRoughness: 0.03, depthWrite: false, side: T.DoubleSide }), agua = new T.MeshPhysicalMaterial({ color: 0x8cc4ea, roughness: 0.03, transparent: true, opacity: 0.55, clearcoat: 1 }), azul = new T.MeshPhysicalMaterial({ color: 0x1b62bb, roughness: 0.4, clearcoat: 0.4 });
      const perfil = [[0.001, -0.147], [0.036, -0.150], [0.046, -0.146], [0.051, -0.136]]; for (let i = 0; i <= 5; i++) { perfil.push([0.0515, -0.128 + i * 0.006 * 0]); }
      const pts = [[0.001, -0.144], [0.030, -0.150], [0.044, -0.148], [0.0515, -0.138], [0.0515, -0.108], [0.049, -0.104], [0.0515, -0.100], [0.0525, -0.010], [0.0505, -0.005], [0.0525, 0.001], [0.0525, 0.022], [0.050, 0.044], [0.041, 0.070], [0.028, 0.094], [0.0195, 0.108], [0.0195, 0.128]].map(p => new T.Vector2(...p));
      m.geometry = new T.LatheGeometry(pts, 48); const dentro = nova(m, new T.LatheGeometry([[0.001, -0.142], [0.044, -0.144], [0.0495, -0.134], [0.0505, 0.018], [0.047, 0.044], [0.036, 0.074], [0.001, 0.074]].map(p => new T.Vector2(...p)), 40), agua); dentro.renderOrder = -1;
      m.traverse(k => { if (k !== m && k !== dentro && k.isMesh && k.material.color && k.material.color.getHex() === 0x1f6fd1) { k.material = azul; const of = oficina(); for (let i = 0; i < 26; i++) { const a = i / 26 * 2 * PI; of(new T.BoxGeometry(0.0022, 0.022, 0.0026), azul, cos(a) * 0.0242, -0.002, sin(a) * 0.0242, 0, -a, 0); } of(new T.TorusGeometry(0.0225, 0.0022, 6, 30).rotateX(PI / 2), azul, 0, -0.019, 0); of.pronta(k); } });
      void perfil; void plastico;
    }
    m.traverse(k => { if (k.isMesh && k !== m && k.material.isMeshStandardMaterial) k.castShadow = k.receiveShadow = true; });
  }

  // ---------- a cesta: vime trançado de verdade ----------
  function cesta(c) {
    for (const f of [...c.children]) if (f.isMesh && [M.palha, M.palhaEscura].includes(f.material)) c.remove(f);
    const of = oficina(), raio = y => 0.42 + 0.06 * (y / 0.24), N = 36, vara = new T.MeshStandardMaterial({ color: 0xb98a4e, roughness: 0.6 }), clara = new T.MeshStandardMaterial({ color: 0xcfa264, roughness: 0.55 }); melhorar(vara, 'vime', { m: 0.05, foto: 0.25, contraste: 0.7, relevo: 0.8, asp: [0.3, 0.35] }); melhorar(clara, 'vime', { m: 0.05, foto: 0.2, contraste: 0.6, relevo: 0.8, asp: [0.3, 0.35] });
    // os fios de volta: passam ora por dentro, ora por fora das varas
    const fio = (y, fase, r, mat) => { const P = [], R = 144, L = 6, pos = [], nor = []; for (let i = 0; i <= R; i++) { const a = i / R * 2 * PI, k = raio(y) + 0.0085 * sin(a * N / 2 + fase); P.push([cos(a) * k, y + 0.0018 * sin(a * 7 + fase), sin(a) * k, a]); } for (let i = 0; i < R; i++) for (let j = 0; j < L; j++) { const pt = (q, t) => { const b = t / L * 2 * PI, a = q[3]; return [[q[0] + cos(b) * cos(a) * r, q[1] + sin(b) * r * 1.15, q[2] + cos(b) * sin(a) * r], [cos(b) * cos(a), sin(b), cos(b) * sin(a)]]; }; const a = pt(P[i], j), b = pt(P[i + 1], j), d = pt(P[i + 1], j + 1), e = pt(P[i], j + 1); for (const v of [a, d, b, a, e, d]) { pos.push(...v[0]); nor.push(...v[1]); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); of(g, mat); };
    for (let i = 0; i < 17; i++) fio(0.012 + i * 0.0128, i % 2 ? PI : 0, 0.0068, i % 5 === 3 ? vara : clara);
    for (let i = 0; i < N; i++) { const a = (i + 0.5) / N * 2 * PI; of(tubo([[cos(a) * raio(0), 0, sin(a) * raio(0)], [cos(a) * raio(0.12), 0.12, sin(a) * raio(0.12)], [cos(a) * raio(0.235), 0.235, sin(a) * raio(0.235)]], 0.0055, 5, 6), vara); }
    for (const f of [0, PI]) { const P = []; for (let i = 0; i <= 90; i++) { const a = i / 90 * 2 * PI, t = a * 22 + f; P.push([cos(a) * (0.481 + 0.009 * cos(t)), 0.236 + 0.009 * sin(t), sin(a) * (0.481 + 0.009 * cos(t))]); } of(tubo(P, 0.0098, 260, 6), f ? vara : clara); }
    for (const x of [-1, 1]) { of(tubo([[x * 0.478, 0.21, -0.075], [x * 0.500, 0.285, -0.050], [x * 0.505, 0.310, 0], [x * 0.500, 0.285, 0.050], [x * 0.478, 0.21, 0.075]], 0.0105, 26, 8), vara); }   // as alças
    for (const m of of.pronta(c)) m.castShadow = true;
  }

  // ---------- a sala inteira ----------
  function sala(s, comRefinos = true) {
    for (const g of [s.grupo, s.parede]) {
      const lista = []; g.traverse(m => { if (m.isMesh) lista.push(m); });
      for (const m of lista) {
        if (m.material === M.rodape) frisos(m, true);
        else if (m.material === M.porta && m.geometry.type === 'BoxGeometry' && caixaDe(m)[1] > 1.5) almofadar(m);
        else if (m.material === M.tapete) tapete(m);
        else if (m.material === M.nogueira && caixaDe(m)[1] > 0.5) emoldurar(m);
      }
      vestir(g);
    }
    if (s.porta) guarnecer(s.parede, s.porta.folha.position.z || 0, J.LARGURA_PORTA, J.ALTURA_PORTA, J.ESPESSURA, s.porta.folha.position.z);
    if (s.cesta) { const c = s.grupo.children.find(q => q.isGroup && q.children.some(k => k.material === M.palha)); if (c) cesta(c); }
    void comRefinos;
  }
  // A guarnição em volta do vão de uma porta, dos dois lados da parede (que fica ao longo de z).
  const GUARNICAO = [[0, 0], [0, 0.016], [0.010, 0.022], [0.052, 0.020], [0.060, 0.030], [0.078, 0.030], [0.084, 0.022], [0.088, 0]];
  function guarnecer(parede, z, largura, altura, espessura, zv) {
    const of = oficina(); void zv;
    for (const lado of [1, -1]) { const g = moldura(largura, altura * 2, GUARNICAO), p = g.attributes.position, fica = []; for (let i = 0; i < p.count; i += 3) if (max(p.getY(i), p.getY(i + 1), p.getY(i + 2)) > 0.01) for (let k = 0; k < 3; k++) fica.push(p.getX(i + k), max(0, p.getY(i + k)), p.getZ(i + k)); const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(fica, 3)); q.computeVertexNormals(); q.translate(0, 0, espessura / 2 - 0.002); q.rotateY(lado * PI / 2); of(q, M.rodape, 0, 0, z); }
    of.pronta(parede);
  }
  function tapete(m) {                          // com espessura, bainha e franjas
    if (m.userData.feito) return; m.userData.feito = true; const [l, a] = caixaDe(m), of = oficina(), fibra = new T.MeshStandardMaterial({ color: 0xe2d8c4, roughness: 0.95, side: T.DoubleSide }), r = dado(8);
    m.position.y += 0.006; for (const y of [-1, 1]) of(new T.BoxGeometry(l, 0.010, 0.007), fibra, 0, y * a / 2, -0.0035); for (const x of [-1, 1]) of(new T.BoxGeometry(0.010, a, 0.007), fibra, x * l / 2, 0, -0.0035);
    const pos = [], n = Math.round(a / 0.013); for (const x of [-1, 1]) for (let i = 0; i < n; i++) { const y = -a / 2 + (i + 0.5) * a / n, c = 0.045 + r() * 0.015, d = (r() - 0.5) * 0.014, w = 0.0042, x0 = x * l / 2, x1 = x0 + x * c; pos.push(x0, y - w, -0.002, x1, y + d - w * 0.5, -0.0070, x1, y + d + w * 0.5, -0.0070, x0, y - w, -0.002, x1, y + d + w * 0.5, -0.0070, x0, y + w, -0.002); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(pos.map((_, i) => i % 3 === 2 ? 1 : 0), 3)); of(g, fibra); for (const k of of.pronta(m)) k.castShadow = false;
  }
  function emoldurar(m) {                       // a tábua atrás do quadro vira moldura, com um filete dourado por dentro
    if (m.userData.feito) return; m.userData.feito = true; const [x, y, z] = caixaDe(m), fino = x < z ? 'x' : 'z', l = (fino === 'x' ? z : x) - 0.12, a = y - 0.12, g = min(x, z) / 2, of = oficina(), r = fino === 'x' ? PI / 2 : 0;
    for (const lado of [0, PI]) { of(moldura(l, a, MOLDURA).translate(0, 0, g), M.nogueira, 0, 0, 0, 0, r + lado, 0); of(moldura(l - 0.012, a - 0.012, [[-0.004, 0], [-0.003, 0.006], [0.003, 0.010], [0.008, 0.006], [0.010, 0]]).translate(0, 0, g + 0.006), ouro, 0, 0, 0, 0, r + lado, 0); }
    of.pronta(m);
  }

  // ---------- a poltrona ----------
  const couros = {};
  function estofo(tipo) {
    if (couros[tipo]) return couros[tipo];
    return couros[tipo] = tipo === 'mulher' ? melhorar(new T.MeshStandardMaterial({ color: 0xe9e0d0, roughness: 0.95 }), RUA_TEM('pelucia') ? 'pelucia' : 'linho', { m: 0.42, contraste: 0.8, relevo: 1.3, asp: [0.1, 0.85] })
      : melhorar(new T.MeshPhysicalMaterial({ color: 0x9c5a38, roughness: 0.5, clearcoat: 0.18, clearcoatRoughness: 0.45 }), 'couro', { m: 0.55, contraste: 0.9, relevo: 1.1, asp: [0.75, -0.02] });
  }
  const RUA_TEM = nome => F.daArte('imagens', nome) !== undefined;
  function poltrona(grupo, tipo) {
    const of = oficina(), c = estofo(tipo), pe = tipo === 'mulher' ? M.latao : M.nogueira, vivo = tipo === 'mulher' ? c : new T.MeshStandardMaterial({ color: 0x6d3420, roughness: 0.55 });
    const curta = tipo === 'mulher' ? 0.10 : 0;   // (o assento acaba antes dos joelhos de quem senta nela)
    of(caixaR(0.78, 0.20, 0.72 - curta, 0.05, 5), c, 0, 0.205, curta / 2); of(caixaR(0.545, 0.155, 0.62 - curta, 0.062, 7, 0.10), c, 0, 0.375, -0.065 + curta / 2);
    of(caixaR(0.80, 0.70, 0.15, 0.070, 7), c, 0, 0.665, 0.325, -0.10); of(caixaR(0.55, 0.50, 0.14, 0.062, 8, 0.10), c, 0, 0.700, 0.245, -0.10);
    for (const x of [-1, 1]) {
      of(caixaR(0.128, 0.43, 0.70 - curta * 0.6, 0.060, 7), c, x * 0.335, 0.455, -0.03 + curta * 0.3);
      const X = x * 0.335, L = 0.050, P = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * PI; P.push([X + cos(a) * L, 0.608 + sin(a) * 0.050, -0.362 + curta * 0.6]); } of(tubo([[X + L, 0.27, -0.362 + curta * 0.6], ...P, [X - L, 0.27, -0.362 + curta * 0.6]], 0.0052, 60, 7), vivo);   // o vivo, na frente do braço
      for (const z of [-0.30 + curta, 0.31]) of(cil(0.026, 0.015, 0.105, 16), pe, x * 0.325, 0.052, z);
    }
    for (const y of [0.60, 0.79]) for (const x of [-0.13, 0.13]) of(esf(0.011, 12, 8), vivo, x, y, 0.158 + (y - 0.7) * 0.10);
    for (const m of of.pronta(grupo)) m.castShadow = true;
  }

  function banquinho(grupo) {                   // o de quem fica no caixa: assento de couro, haste e pé de metal
    const of = oficina(), c = estofo('homem'); of(new T.LatheGeometry([[0.001, 0.478], [0.10, 0.476], [0.150, 0.468], [0.172, 0.450], [0.170, 0.428], [0.155, 0.420], [0.001, 0.420]].map(p => new T.Vector2(...p)), 40), c, 0, 0, 0.05);
    of(new T.LatheGeometry([[0.001, 0.42], [0.045, 0.418], [0.030, 0.38], [0.022, 0.34], [0.022, 0.06], [0.034, 0.045], [0.150, 0.020], [0.178, 0.012], [0.178, 0], [0.001, 0]].map(p => new T.Vector2(...p)), 36), M.inoxEscuro, 0, 0, 0.05);
    for (const m of of.pronta(grupo)) m.castShadow = true;
  }

  // ---------- o resto: cada cor do desenho simples ganha o material de verdade ----------
  // (a chave é a cor com que a peça foi feita em jogo.js; `f` recebe o material e a malha)
  const REGRAS = new Map(), regra = (cores, f) => { for (const c of [].concat(cores)) REGRAS.set(c, f); };
  const pintado = (m, o) => melhorar(m, 'reboco', Object.assign({ m: 0.8, contraste: 0.18, relevo: 0.12, asp: [0.25, 0.28] }, o)), madeira = (m, nome = 'carvalho', o) => melhorar(m, nome, Object.assign({ m: 0.8, contraste: 1.05, relevo: 0.7, asp: [0.7, 0.10] }, o));
  regra([0x4f6a72, 0x4a3324], m => pintado(m)); regra(0x5d7c85, (m, k) => { pintado(m); portinha(k); });
  regra(0xe6dfd2, m => melhorar(m, 'marmore', { m: 1.3, foto: 0.35, contraste: 1.2, asp: [0, 0.16], reflexo: 1.1 }));
  regra(0x9c7448, m => madeira(m, 'carvalho', { gira: true })); regra(0xf1eee6, m => { m.roughness = 0.22; });
  regra(0x1d1f22, m => { m.roughness = min(m.roughness, 0.3); m.envMapIntensity = 1.2; });
  function vestir(g) {
    const pecas = []; g.traverse(m => pecas.push(m));   // (a lista antes: o que uma regra acrescenta a uma peça, como o friso de uma portinha, não passa pela regra de novo)
    pecas.forEach(m => {
      if (!m.isMesh || !m.material.isMeshStandardMaterial || m.material.userData.foto || m.material.userData.visto) { if (m.isMesh && m.material.userData && m.material.userData.cadaUma) m.material.userData.cadaUma(m); return; }
      const c = m.material.color.getHex(), f = !m.material.map && REGRAS.get(c); m.material.userData.visto = c + 1; if (f) { f(m.material, m); if (f.length > 1) m.material.userData.cadaUma = k => f(m.material, k); }
    });
  }

  // A luz rebatida: o próprio lugar, visto do meio dele, ilumina e se reflete nas coisas.
  // (antes dela, um ambiente todo escuro: os materiais já nascem com o programa que vão usar)
  function preparar() { const g = new T.PMREMGenerator(renderer), s = new T.Scene(); s.background = new T.Color(0, 0, 0); cena.environment = g.fromScene(s).texture; g.dispose(); }
  function ambiente() {
    const alvo = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType }), olho = new T.CubeCamera(0.05, 60, alvo), fora = [], tampa = J.semEspelho ? null : new T.Mesh(new T.PlaneGeometry(J.SALA.L, A), M.parede);
    raiz.traverse(m => { if (m.isMesh && m.visible && m.userData.robo) { fora.push(m); m.visible = false; } }); J.vidro.visible = false;
    if (tampa) { const g = tampa.geometry; g.setAttribute('color', new T.Float32BufferAttribute(new Array(12).fill(0.9), 3)); tampa.position.set(0, A / 2, J.Z_ESPELHO); raiz.add(tampa); }
    olho.position.set(0, 1.35, 0.3); cena.add(olho); const luzes = [J.luzGeral]; raiz.traverse(l => { if (l.isPointLight) luzes.push(l); }); for (const l of luzes) l.intensity *= 0.55; renderer.shadowMap.needsUpdate = true; olho.update(renderer, cena); cena.remove(olho); for (const l of luzes) l.intensity /= 0.55; if (tampa) raiz.remove(tampa); for (const m of fora) m.visible = true;
    const g = new T.PMREMGenerator(renderer); cena.environment = g.fromCubemap(alvo.texture).texture; g.dispose(); alvo.dispose();
    J.luzGeral.intensity = 0.20;
  }
  return { sala, objeto, vestir, regra, REGRAS, comMapa, paredeDeRelevo, vestirParede, cana, dentroDe, lambri, hex, perfilado, moldura, frisos, almofadar, portinha, emoldurar, tapete, caixaDe, nova, pintado, madeira, preparar, ambiente, ouro, laca, MOLDURA, RODAPE, SANCA, CORRIMAO, cesta, poltrona, banquinho };
};
