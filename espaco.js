/* O espaço — o desafio 10: a missão à Lua.
 *
 * Um robô da vila monta um foguete, viaja até a Lua e explora a superfície com um rover; depois volta
 * para a vila. São três etapas de dez tarefas, e cada etapa é uma partida (ver jogo.js, "o espaço", que é
 * onde este arquivo se encaixa no jogo; e ferramentas.json, que tem o que a iA lê).
 *
 * O arquivo tem duas metades, cada uma em vários blocos fechados em si:
 *   os modelos — window.espacoModelos: o foguete Caramelo V e a nave Sabiá (inspirados no Saturno V e na
 *     Apollo), a base de lançamento, o módulo lunar Gavião, o rover Tatu, a Terra, a Lua, o chão da Lua, a
 *     cabine da nave e a praça da chegada. Tudo feito com as formas do three.js e texturas desenhadas em
 *     canvas: não há arquivo de imagem nem de modelo.
 *   o jogo — window.espacoEtapas (o mundo e as regras de cada etapa) e window.espacoDoJogo (o núcleo, que
 *     o jogo.js chama: as tarefas, os erros, as cenas e o que vai por cima da imagem).
 */

/* O espaço (desafio 10) — as ferramentas comuns dos modelos.
 *
 * Os modelos (o foguete, a base de lançamento, o módulo lunar, o rover, a Terra, a Lua...) são feitos
 * aqui mesmo, com as formas do three.js e texturas desenhadas em canvas: não há arquivo de imagem nem
 * de modelo. Cada um é uma função de `window.espacoModelos` que devolve { grupo, ... }, com as peças que
 * o jogo mexe (ver os outros arquivos). Aqui fica o que todos usam.
 */
(() => {
  'use strict';
  const T = THREE;
  const E = window.espacoModelos = window.espacoModelos || {};

  // As cores que se repetem de um modelo para o outro.
  const COR = {
    branco: 0xf1f1ec, preto: 0x1b1d21, cinza: 0x8d949c, grafite: 0x3a4048,
    vermelho: 0xc7362b,                         // as letras do foguete
    torre: 0xb5412c,                            // o aço da torre de lançamento (zarcão)
    concreto: 0xb9b6ad, aco: 0x9aa1a8,
    ouro: 0xc9962a,                             // a folha dourada do módulo lunar e dos instrumentos
    laranja: 0xff8a3d,                          // o laranja do robô da vila
    azul: 0x1d3f8f,                             // o azul da bandeira da vila
    amarelo: 0xf2c230,
  };
  const mat = (cor, extra) => new T.MeshStandardMaterial(Object.assign({ color: cor, roughness: 0.75, metalness: 0 }, extra));
  const luminoso = opcoes => new T.MeshBasicMaterial(Object.assign({ toneMapped: false }, opcoes));   // cor exata, sem luz nem sombra
  function malha(pai, geo, material, x, y, z) {
    const m = new T.Mesh(geo, material);
    m.position.set(x || 0, y || 0, z || 0);
    m.receiveShadow = true;
    pai.add(m);
    return m;
  }
  // Marca tudo o que for sólido e iluminado dentro de `obj` para fazer sombra (menos o que tiver userData.semSombra).
  const fazSombra = obj => obj.traverse(m => { if (m.isMesh && m.material && m.material.isMeshStandardMaterial && !m.userData.semSombra) m.castShadow = true; });
  // Uma textura desenhada em canvas: desenhar(g, largura, altura), com g = o contexto 2D.
  function textura(l, a, desenhar) {
    const c = document.createElement('canvas');
    c.width = l; c.height = a;
    desenhar(c.getContext('2d'), l, a);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }
  // mulberry32: a mesma semente dá sempre a mesma sequência (nada de Math.random nos modelos).
  function aleatorio(semente) {
    let a = semente >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Ruído suave em duas dimensões, de 0 a 1 (o mesmo ponto e a mesma semente dão sempre o mesmo valor).
  function ruido(x, y, semente) {
    const s = semente | 0, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const h = (i, j) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 2147483647); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
  }
  // ...e o mesmo em várias escalas somadas (oitavas), de 0 a 1.
  function ruidoFractal(x, y, semente, oitavas) {
    let soma = 0, peso = 0.5, total = 0;
    for (let i = 0; i < (oitavas || 4); i++) { soma += peso * ruido(x, y, (semente | 0) + i * 17); total += peso; x *= 2.03; y *= 2.03; peso *= 0.5; }
    return soma / total;
  }
  // Caixa com as quinas arredondadas (raio r), que pegam um fio de luz como num objeto de verdade.
  function caixaSuave(l, a, p, r) {
    const x = l / 2 - r, y = a / 2 - r, c = r * 0.6, forma = new T.Shape();
    forma.moveTo(-x + c, -y);
    forma.lineTo(x - c, -y); forma.quadraticCurveTo(x, -y, x, -y + c);
    forma.lineTo(x, y - c); forma.quadraticCurveTo(x, y, x - c, y);
    forma.lineTo(-x + c, y); forma.quadraticCurveTo(-x, y, -x, y - c);
    forma.lineTo(-x, -y + c); forma.quadraticCurveTo(-x, -y, -x + c, -y);
    const geo = new T.ExtrudeGeometry(forma, { depth: p - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, curveSegments: 4 });
    return geo.center();
  }
  // O emblema da vila: a praça redonda com a rotatória e as quatro ruas que saem dela, e o ponto de
  // encontro no meio. Vai na bandeira, no foguete, no módulo lunar, no rover... (cx, cy: o meio; r: o raio.)
  function emblema(g, cx, cy, r) {
    g.save();
    g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = '#1d3f8f'; g.fill();
    g.strokeStyle = '#ffffff'; g.lineCap = 'butt';
    g.lineWidth = r * 0.16;
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.5); g.lineTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9); g.stroke(); }
    g.lineWidth = r * 0.14;
    g.beginPath(); g.arc(cx, cy, r * 0.44, 0, 7); g.stroke();
    g.beginPath(); g.arc(cx, cy, r * 0.15, 0, 7); g.fillStyle = '#ff8a3d'; g.fill();
    g.lineWidth = r * 0.06; g.beginPath(); g.arc(cx, cy, r * 0.97, 0, 7); g.stroke();
    g.restore();
  }
  // A bandeira da vila num retângulo: o campo azul com o emblema no meio.
  function bandeira(g, x, y, l, a) {
    g.save();
    g.fillStyle = '#1d3f8f'; g.fillRect(x, y, l, a);
    emblema(g, x + l / 2, y + a / 2, a * 0.36);
    g.restore();
  }
  E.util = { COR, mat, luminoso, malha, fazSombra, textura, aleatorio, ruido, ruidoFractal, caixaSuave, emblema, bandeira };
})();

/* O espaço (desafio 10) — o foguete "Caramelo V" e a nave "Sabiá" (inspirados no Saturno V e na Apollo).
 *
 * As peças, de baixo para cima. A origem de cada uma é o plano de encaixe com a de baixo, no eixo (+y para cima);
 * o que pende abaixo dele (as tubeiras) fica com y negativo, encaixado dentro da peça de baixo:
 *   estagio1 (10,7 m) · estagio2 (7,7) · estagio3 (4,8) · adaptador (3,6: as 4 pétalas) · nave (4,1: serviço + cápsula) ·
 *   torreDeEscape (2,8). E mais: paraquedas, fumacaDoLancamento, pilhaDeTeste e capsulaDeTeste (para conferir).
 *
 * Os ângulos em volta do eixo: 0 é o lado +Z e cresce para +X (90° = +X, 180° = -Z, 270° = -X).
 *   VILA e CARAMELO V em +Z e -Z; emblema e bandeiras em +X e -X; escotilha da cápsula em -X; portinhola em +Z;
 *   os motores de fora, as carenagens e as aletas nas diagonais (45°, 135°...).
 * Tudo o que tem o mesmo material vira uma malha só (poucas chamadas de desenho); a pintura é textura de canvas
 * e o relevo das chapas e dos tubos é mapa de normais (some sozinho de longe, sem serrilhar nem sujar a sombra).
 */
(() => {
  'use strict';
  const T = THREE, E = window.espacoModelos = window.espacoModelos || {}, U = E.util, COR = U.COR;
  const PI = Math.PI, VOLTA = PI * 2, GRAU = PI / 180;
  const EMENDA = -22.5 * GRAU;                    // onde a pintura dos corpos se emenda: a divisa de dois quadrantes
  const hex = c => '#' + c.toString(16).padStart(6, '0');
  const BRANCO = hex(COR.branco), PRETO = hex(COR.preto), GRAFITE = hex(COR.grafite), VERMELHO = hex(COR.vermelho), AZUL = hex(COR.azul);
  const limita = f => Math.max(0, Math.min(1, f));

  // O que se repete (texturas, materiais) é feito uma vez só e guardado.
  const guardado = {};
  const unico = (nome, cria) => guardado[nome] || (guardado[nome] = cria());
  const mBranco = () => unico('mBranco', () => U.mat(COR.branco, { roughness: 0.6 }));
  const mPreto = () => unico('mPreto', () => U.mat(COR.preto, { roughness: 0.5 }));
  const mVermelho = () => unico('mVermelho', () => U.mat(COR.vermelho, { roughness: 0.6 }));
  const mEscuro = () => unico('mEscuro', () => U.mat(0x2b2f35, { roughness: 0.85 }));
  const mNervura = () => unico('mNervura', () => U.mat(0x5d646d, { roughness: 0.6 }));
  const mAco = () => unico('mAco', () => U.mat(COR.aco, { metalness: 0.6, roughness: 0.4 }));
  const mOuro = () => unico('mOuro', () => U.mat(COR.ouro, { metalness: 0.5, roughness: 0.4 }));
  const mFuligem = () => unico('mFuligem', () => U.mat(0x4d443c, { roughness: 0.8, metalness: 0.1 }));
  // A chapa do fundo dos estágios (o escudo de calor): clara, porque ali embaixo só chega a luz que o chão devolve.
  // No disco feito pelo torno a largura da tela é a volta e a altura vai do meio à beirada: gomos e anéis de placas.
  const mBase = () => unico('mBase', () => {
    const t = U.textura(512, 256, (g, l, a) => {
      g.fillStyle = '#8c9197'; g.fillRect(0, 0, l, a);
      const sorte = U.aleatorio(5);
      for (let i = 0; i < 24; i++) for (let j = 0; j < 5; j++) { const tom = 128 + Math.floor(sorte() * 26); g.fillStyle = 'rgb(' + tom + ',' + (tom + 4) + ',' + (tom + 9) + ')'; g.fillRect(i * l / 24, j * a / 5, l / 24, a / 5); }
      g.fillStyle = 'rgba(30,34,40,0.55)';
      for (let i = 0; i < 24; i++) g.fillRect(i * l / 24, 0, 2, a);
      for (let j = 0; j < 5; j++) g.fillRect(0, j * a / 5, l, 3);
      g.fillStyle = 'rgba(235,238,242,0.6)';
      for (let i = 0; i < 24; i++) for (let j = 0; j < 5; j++) { g.fillRect(i * l / 24 + 6, j * a / 5 + 8, 3, 3); g.fillRect((i + 1) * l / 24 - 8, j * a / 5 + 8, 3, 3); }
    });
    t.wrapS = T.RepeatWrapping;
    return U.mat(0xffffff, { map: t, roughness: 0.8 });
  });
  const mBaseLisa = () => unico('mBaseLisa', () => U.mat(0x868b92, { roughness: 0.8 }));
  const mBocal = () => unico('mBocal', () => U.mat(0x62666b, { metalness: 0.5, roughness: 0.5, side: T.DoubleSide }));

  // ---------------------------------------------------------------- geometria

  // Junta várias geometrias (já no lugar) numa só: uma chamada de desenho por material.
  function junta(lista) {
    let nv = 0, ni = 0;
    for (const g of lista) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), ind = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let v = 0, i = 0;
    for (const g of lista) {
      const n = g.attributes.position.count;
      pos.set(g.attributes.position.array, v * 3);
      nor.set(g.attributes.normal.array, v * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, v * 2);
      if (g.index) { const a = g.index.array; for (let k = 0; k < a.length; k++) ind[i++] = a[k] + v; }
      else for (let k = 0; k < n; k++) ind[i++] = v + k;
      v += n;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
    geo.setIndex(new T.BufferAttribute(ind, 1));
    return geo;
  }
  // A obra de uma peça: vai-se pondo geometria por material e, no fim, sai uma malha de cada material.
  function obra() {
    const lotes = new Map();
    const o = {
      por(material, geo, m4) { if (m4) geo.applyMatrix4(m4); if (!lotes.has(material)) lotes.set(material, []); lotes.get(material).push(geo); return o; },
      fechar(pai) { for (const [material, lista] of lotes) U.malha(pai, junta(lista), material); lotes.clear(); return pai; },
    };
    return o;
  }
  const lugar = (x, y, z, rx, ry, rz) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0)), new T.Vector3(1, 1, 1));
  // Na casca do foguete: no ângulo t, a `raio` do eixo e na altura y; o +z da peça aponta para fora e o +x segue o giro.
  const naCasca = (t, raio, y) => new T.Matrix4().makeRotationY(t).multiply(new T.Matrix4().makeTranslation(0, y, raio));

  // Superfície de revolução em torno de y. perfil = [[raio, y, v?], ...]. A face olha para a direita de quem anda pelo
  // perfil: subindo, para fora; descendo, para dentro; indo para fora, para baixo; indo para o eixo, para cima.
  // Ponto repetido = quina viva. O ângulo vai de +Z para +X e a textura acompanha (as letras saem direitas por fora).
  function torno(perfil, n, op) {
    op = op || {};
    const de = op.de === undefined ? EMENDA : op.de, ate = op.ate === undefined ? de + VOLTA : op.ate;
    const u0 = op.u0 === undefined ? (de - EMENDA) / VOLTA : op.u0, u1 = op.u1 === undefined ? (ate - EMENDA) / VOLTA : op.u1;
    const m = perfil.length, vs = [], nr = [], ny = [];
    let comp = 0;
    for (let j = 0; j < m; j++) { if (j) comp += Math.hypot(perfil[j][0] - perfil[j - 1][0], perfil[j][1] - perfil[j - 1][1]); vs.push(comp); }
    const trecho = j => { const dr = perfil[j + 1][0] - perfil[j][0], dy = perfil[j + 1][1] - perfil[j][1], c = Math.hypot(dr, dy); return c > 1e-7 ? [dy / c, -dr / c] : null; };
    for (let j = 0; j < m; j++) {
      const a = j > 0 ? trecho(j - 1) : null, b = j < m - 1 ? trecho(j) : null;
      const x = (a ? a[0] : 0) + (b ? b[0] : 0), y = (a ? a[1] : 0) + (b ? b[1] : 0), c = Math.hypot(x, y) || 1;
      nr.push(x / c); ny.push(y / c);
      vs[j] = perfil[j][2] !== undefined ? perfil[j][2] : (comp ? vs[j] / comp : 0);
    }
    const pos = new Float32Array((n + 1) * m * 3), nor = new Float32Array((n + 1) * m * 3), uv = new Float32Array((n + 1) * m * 2), ind = [];
    for (let i = 0, k = 0; i <= n; i++) {
      const t = de + (ate - de) * i / n, s = Math.sin(t), c = Math.cos(t), u = u0 + (u1 - u0) * i / n;
      for (let j = 0; j < m; j++, k++) {
        pos[k * 3] = perfil[j][0] * s; pos[k * 3 + 1] = perfil[j][1]; pos[k * 3 + 2] = perfil[j][0] * c;
        nor[k * 3] = nr[j] * s; nor[k * 3 + 1] = ny[j]; nor[k * 3 + 2] = nr[j] * c;
        uv[k * 2] = u; uv[k * 2 + 1] = vs[j];
      }
    }
    for (let j = 0; j < m - 1; j++) {
      if (!trecho(j)) continue;
      for (let i = 0; i < n; i++) { const a = i * m + j, b = (i + 1) * m + j; ind.push(a, b, b + 1, a, b + 1, a + 1); }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
    geo.setIndex(ind);
    return geo;
  }
  // Faces planas (de 3 ou 4 pontos), cada uma com a sua normal, viradas para longe do `centro` (o miolo do sólido).
  function facetas(faces, centro) {
    const c = new T.Vector3();
    if (centro) c.fromArray(centro);
    else { let n = 0; for (const f of faces) for (const p of f) { c.x += p[0]; c.y += p[1]; c.z += p[2]; n++; } c.multiplyScalar(1 / n); }
    const pos = [], nor = [], uv = [], a = new T.Vector3(), b = new T.Vector3(), d = new T.Vector3(), n = new T.Vector3(), meio = new T.Vector3();
    for (let f of faces) {
      a.fromArray(f[0]); b.fromArray(f[1]); d.fromArray(f[2]);
      n.copy(b).sub(a).cross(d.sub(a)).normalize();
      meio.set(0, 0, 0); for (const p of f) { meio.x += p[0] / f.length; meio.y += p[1] / f.length; meio.z += p[2] / f.length; }
      if (n.dot(meio.sub(c)) < 0) { f = f.slice().reverse(); n.negate(); }
      for (const k of (f.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2])) { pos.push(f[k][0], f[k][1], f[k][2]); nor.push(n.x, n.y, n.z); uv.push(0, 0); }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    return geo;
  }
  // Um tubo de a até b (raio em a; raio2 em b, se for cone), sem tampas.
  function barra(a, b, raio, lados, raio2) {
    const de = new T.Vector3().fromArray(a), d = new T.Vector3().fromArray(b).sub(de), c = d.length();
    const geo = new T.CylinderGeometry(raio2 === undefined ? raio : raio2, raio, c, lados || 6, 1, true);
    return geo.applyMatrix4(new T.Matrix4().compose(de.addScaledVector(d, 0.5), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()), new T.Vector3(1, 1, 1)));
  }
  // Uma placa fina (aleta) no plano que passa pelo eixo: os 4 cantos em [raio, y], grossa na raiz (g0) e fina na ponta (g1).
  function placa(a, b, c, d, g0, g1) {
    const P = (p, g) => [g, p[1], p[0]];
    return facetas([[P(a, g0), P(b, g1), P(c, g1), P(d, g0)], [P(a, -g0), P(b, -g1), P(c, -g1), P(d, -g0)], [P(a, g0), P(a, -g0), P(b, -g1), P(b, g1)],
      [P(b, g1), P(b, -g1), P(c, -g1), P(c, g1)], [P(c, g1), P(c, -g1), P(d, -g0), P(d, g0)]]);
  }
  // Uma carenagem em cunha encostada na casca: larga embaixo (l0), estreita em cima (l1), com o alto chanfrado (de yq a y1).
  function cunha(l0, l1, y0, y1, yq, z) {
    const a = l0 / 2, b = l1 / 2, f = 0.82;
    const P = [[-a, y0, -0.03], [a, y0, -0.03], [a * f, y0, z], [-a * f, y0, z], [-b, y1, -0.03], [b, y1, -0.03], [b * f, yq, z], [-b * f, yq, z]];
    return facetas([[P[3], P[2], P[6], P[7]], [P[0], P[3], P[7], P[4]], [P[2], P[1], P[5], P[6]], [P[7], P[6], P[5], P[4]], [P[0], P[1], P[2], P[3]]]);
  }
  // As paredes de um corpo de altura h (a textura sobe com a altura): o trecho de casca e a cinta de reforço.
  function casca(raio, h, n) {
    const v = y => y / h;
    return {
      parede: (y0, y1, r0, r1) => torno([[r0 || raio, y0, v(y0)], [r1 || r0 || raio, y1, v(y1)]], n),
      cinta: (y, a, s, r) => torno([[r || raio, y - a, v(y - a)], [(r || raio) + s, y - a * 0.4, v(y)], [(r || raio) + s, y + a * 0.4, v(y)], [r || raio, y + a, v(y + a)]], 32),
    };
  }

  // ---------------------------------------------------------------- desenho das texturas

  function caixa(g, x, y, l, a, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + l, y, x + l, y + a, r); g.arcTo(x + l, y + a, x, y + a, r); g.arcTo(x, y + a, x, y, r); g.arcTo(x, y, x + l, y, r); g.closePath(); }
  // Letras com o meio em (x, y) e a maiúscula com `alt` pontos de altura. op.ex: estica na largura (telas com escalas
  // diferentes em x e y); op.larg: a largura máxima (aperta se passar); op.fina: letra de etiqueta, menos pesada.
  function letras(g, texto, x, y, alt, cor, op) {
    op = op || {};
    g.save();
    g.font = (op.fina ? '700 ' : '900 ') + (alt / 0.716) + 'px ' + (op.fina ? 'Arial, Helvetica, sans-serif' : '"Arial Black", Arial, Helvetica, sans-serif');
    let ex = op.ex || 1;
    const larg = g.measureText(texto).width * ex;
    if (op.larg && larg > op.larg) ex *= op.larg / larg;
    g.translate(x, y); g.scale(ex, 1);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = cor;
    g.fillText(texto, 0, alt / 2);
    g.restore();
  }
  // As linhas das ondas da chapa corrugada, pintadas (o relevo vem do mapa de normais; isto segura a leitura na sombra).
  function estrias(g, l, y0, y1, n) {
    const p = l / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(i * p, y0, p * 0.22, y1 - y0);
      g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect((i + 0.5) * p, y0, p * 0.22, y1 - y0);
    }
  }
  // Um véu de variação por cima da pintura (ruído pequeno esticado: barato). fx, fy: quantas manchas na largura e na altura.
  function veu(g, l, a, semente, forca, fx, fy) {
    const n = 128, c = document.createElement('canvas');
    c.width = c.height = n;
    const cg = c.getContext('2d'), im = cg.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n, r = U.ruidoFractal(u * fx, y / n * fy, semente, 3) * (1 - u) + U.ruidoFractal((u - 1) * fx, y / n * fy, semente, 3) * u;   // dá a volta sem emenda
      const i = (y * n + x) * 4;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = Math.round(255 * (1 - forca * r)); im.data[i + 3] = 255;
    }
    cg.putImageData(im, 0, 0);
    g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(c, 0, 0, l, a); g.restore();
  }
  // A pintura de um corpo: l por a pontos para a volta inteira e a altura h. X(graus) e Y(metros) dão o ponto na tela;
  // px e py, os pontos por metro; ex = px / py; o quadrante k (de 45°, com o meio em k·45°) começa em k·l/8.
  function tinta(nome, l, a, raio, h, desenhar) {
    return unico(nome, () => {
      const px = l / (VOLTA * raio), py = a / h;
      const t = U.textura(l, a, g => desenhar(g, { l, a, px, py, ex: px / py, X: graus => ((graus + 22.5) % 360 + 360) % 360 / 360 * l, Y: m => a - m * py }));
      t.wrapS = T.RepeatWrapping;
      return t;
    });
  }
  const emMetros = (g, x, y, px, py, f) => { g.save(); g.translate(x, y); g.scale(px, py); f(); g.restore(); };
  // O relevo das chapas corrugadas e das paredes de tubos: o mapa de normais de uma onda só, repetido em volta.
  function ondas(quantas) {
    const base = unico('ondas', () => {
      const t = U.textura(64, 4, (g, l, a) => {
        for (let x = 0; x < l; x++) {
          const nx = -0.62 * Math.cos((x + 0.5) / l * VOLTA), nz = Math.sqrt(1 - nx * nx);
          g.fillStyle = `rgb(${Math.round(127.5 + 127.5 * nx)},128,${Math.round(127.5 + 127.5 * nz)})`;
          g.fillRect(x, 0, 1, a);
        }
      });
      t.colorSpace = T.NoColorSpace;
      return t;
    });
    const t = base.clone();
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(quantas, 1); t.needsUpdate = true;
    return t;
  }
  // Os dois materiais de um corpo com a mesma pintura: a chapa lisa dos tanques e a corrugada das saias.
  const corpo = (pintura, quantas) => ({
    liso: U.mat(0xffffff, { map: pintura, roughness: 0.6 }),
    chapa: U.mat(0xffffff, { map: pintura, roughness: 0.68, normalMap: ondas(quantas), normalScale: new T.Vector2(0.85, 0.85) }),
  });

  const tinta1 = () => tinta('tinta1', 2048, 2048, 1.7, 10.7, (g, c) => {
    const { l, a, X, Y, px, py, ex } = c;
    const faixa = (y0, y1, cor, k) => { g.fillStyle = cor; g.fillRect(k === undefined ? 0 : k * l / 8, Y(y1), k === undefined ? l : l / 8, Y(y0) - Y(y1)); };
    faixa(0, 10.7, BRANCO);
    for (let k = 0; k < 8; k += 2) { faixa(0, 3.0, PRETO, k); faixa(8.9, 10, PRETO, k); }     // os quadrantes pretos, embaixo e em cima
    faixa(10, 10.7, GRAFITE);                                                                // o anel entre estágios
    estrias(g, l, Y(1.3), Y(0), 128); estrias(g, l, Y(5.2), Y(4.0), 128); estrias(g, l, Y(10.7), Y(8.9), 128);
    g.fillStyle = 'rgba(40,44,50,0.17)';
    for (const y of [2.15, 3.0, 6.1, 7.0, 7.9]) g.fillRect(0, Y(y), l, 2);                   // as soldas dos tanques
    for (let k = 0; k < 8; k++) g.fillRect(k * l / 8 + l / 16, Y(8.9), 2, Y(1.3) - Y(8.9));
    g.fillStyle = 'rgba(40,44,50,0.3)';
    for (const y of [1.3, 4.0, 5.2, 8.9]) for (let x = 4; x < l; x += 14) { g.fillRect(x, Y(y + 0.1), 3, 3); g.fillRect(x, Y(y - 0.1), 3, 3); }   // rebites junto das cintas
    // a porta de acesso e as placas de serviço da seção do meio
    for (const t of [135, 315]) {
      g.strokeStyle = 'rgba(40,44,50,0.75)'; g.lineWidth = 4; caixa(g, X(t) - 0.24 * px, Y(4.98), 0.48 * px, 0.74 * py, 14); g.stroke();
      g.fillStyle = '#3a4048'; g.fillRect(X(t) + 0.13 * px, Y(4.62), 0.05 * px, 0.1 * py);
      g.fillStyle = '#8d949c'; g.fillRect(X(t + 90) - 0.3 * px, Y(4.85), 0.6 * px, 0.42 * py);
      g.strokeStyle = '#3a4048'; g.lineWidth = 3; g.strokeRect(X(t + 90) - 0.3 * px, Y(4.85), 0.6 * px, 0.42 * py);
      g.fillStyle = '#3a4048'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(X(t + 90) + (i - 1) * 0.18 * px, Y(4.64), 0.055 * px, 0, 7); g.fill(); }
    }
    // VILA, uma letra em cima da outra, nos lados +Z e -Z
    ['V', 'I', 'L', 'A'].forEach((letra, i) => { for (const t of [0, 180]) letras(g, letra, X(t), Y(8.37 - i * 0.87), 0.72 * py, VERMELHO, { ex }); });
    // o emblema da vila e o nome do foguete, nos lados +X e -X
    for (const t of [90, 270]) {
      emMetros(g, X(t), Y(7.5), px, py, () => U.emblema(g, 0, 0, 0.62));
      letras(g, 'CARAMELO V', X(t), Y(6.52), 0.15 * py, PRETO, { ex, fina: true });
    }
    // as etiquetas dos tanques
    for (const t of [35, 215]) {
      letras(g, 'OXIGÊNIO', X(t), Y(5.78), 0.1 * py, PRETO, { ex, fina: true }); letras(g, 'LÍQUIDO', X(t), Y(5.62), 0.1 * py, PRETO, { ex, fina: true });
      letras(g, 'QUEROSENE', X(t), Y(3.5), 0.1 * py, PRETO, { ex, fina: true });
      letras(g, '1º ESTÁGIO', X(t + 90), Y(3.5), 0.1 * py, PRETO, { ex, fina: true });
    }
    veu(g, l, a, 11, 0.09, 26, 3);
  });

  const tinta2 = () => tinta('tinta2', 2048, 1024, 1.7, 7.7, (g, c) => {
    const { l, a, X, Y, px, py, ex } = c;
    g.fillStyle = BRANCO; g.fillRect(0, 0, l, a);
    g.fillStyle = PRETO; g.fillRect(0, Y(1.15), l, Y(0.8) - Y(1.15));                         // a faixa preta
    g.fillRect(0, Y(5.6), l, Y(5.52) - Y(5.6));
    estrias(g, l, Y(0.8), Y(0), 128); estrias(g, l, Y(7.7), Y(5.6), 128);
    g.fillStyle = 'rgba(40,44,50,0.17)';
    for (const y of [2.1, 3.2, 5.0]) g.fillRect(0, Y(y), l, 2);
    for (let k = 0; k < 8; k++) g.fillRect(k * l / 8 + l / 16, Y(5.52), 2, Y(1.15) - Y(5.52));
    for (const t of [0, 180]) letras(g, 'CARAMELO V', X(t), Y(4.15), 0.38 * py, VERMELHO, { ex, larg: 2.25 * px });
    for (const t of [90, 270]) emMetros(g, X(t), Y(4.15), px, py, () => U.bandeira(g, -0.62, -0.4, 1.24, 0.8));
    for (const t of [35, 215]) {
      letras(g, 'HIDROGÊNIO', X(t), Y(1.78), 0.1 * py, PRETO, { ex, fina: true }); letras(g, 'LÍQUIDO', X(t), Y(1.6), 0.1 * py, PRETO, { ex, fina: true });
      letras(g, '2º ESTÁGIO', X(t + 90), Y(1.7), 0.1 * py, PRETO, { ex, fina: true });
    }
    veu(g, l, a, 23, 0.09, 26, 3);
  });

  const tinta3 = () => tinta('tinta3', 2048, 1024, 1.3, 4.8, (g, c) => {
    const { l, a, X, Y, px, py, ex } = c;
    g.fillStyle = BRANCO; g.fillRect(0, 0, l, a);
    g.fillStyle = PRETO;
    for (let k = 0; k < 8; k += 2) g.fillRect(k * l / 8, Y(4.5), l / 8, Y(3.8) - Y(4.5));       // os quadrantes da saia de cima
    g.fillRect(0, 0, l, Y(4.5));                                                              // o anel de instrumentos
    estrias(g, l, Y(0.6), Y(0), 96); estrias(g, l, Y(4.5), Y(3.8), 96);
    g.strokeStyle = 'rgba(141,148,156,0.7)'; g.lineWidth = 2;
    for (let i = 0; i < 20; i++) g.strokeRect((i + 0.12) * l / 20, Y(4.76), 0.76 * l / 20, 0.22 * py);
    g.fillStyle = 'rgba(40,44,50,0.17)';
    for (const y of [1.5, 3.0]) g.fillRect(0, Y(y), l, 2);
    for (const t of [90, 270]) {
      emMetros(g, X(t), Y(2.55), px, py, () => U.bandeira(g, -0.48, -0.3, 0.96, 0.6));
      letras(g, 'VILA', X(t), Y(1.92), 0.22 * py, VERMELHO, { ex });
    }
    for (const t of [135, 315]) letras(g, '3º ESTÁGIO', X(t), Y(0.95), 0.08 * py, PRETO, { ex, fina: true });
    veu(g, l, a, 37, 0.09, 20, 3);
  });

  // Uma pétala do adaptador (a mesma tela nas quatro): branca, com as emendas e a marca do corte nas beiradas.
  const tintaPetala = () => unico('tintaPetala', () => U.textura(512, 1024, (g, l, a) => {
    g.fillStyle = BRANCO; g.fillRect(0, 0, l, a);
    g.fillStyle = 'rgba(40,44,50,0.17)';
    for (const y of [0.33, 0.66]) g.fillRect(0, a * y, l, 2);
    for (const x of [0.25, 0.5, 0.75]) g.fillRect(l * x, 0, 2, a);
    g.fillStyle = 'rgba(40,44,50,0.3)';
    for (const y of [0.33, 0.66]) for (let x = 6; x < l; x += 16) g.fillRect(x, a * y - 9, 3, 3);
    for (let y = 0; y < a; y += 26) { g.fillStyle = (y / 26) % 2 ? PRETO : '#f2c230'; g.fillRect(3, y, 3, 26); g.fillRect(l - 6, y, 3, 26); }   // a linha de separação
    g.fillStyle = '#3a4048'; g.fillRect(0, 0, 3, a); g.fillRect(l - 3, 0, 3, a); g.fillRect(0, 0, l, 4);
    for (const x of [0.22, 0.78]) g.fillRect(l * x - 30, a - 26, 60, 26);                     // as dobradiças
    letras(g, 'MÓDULO LUNAR', l / 2, a - 70, 22, '#3a4048', { fina: true });
    veu(g, l, a, 41, 0.07, 6, 3);
  }));

  const tintaServico = () => tinta('tintaServico', 2048, 512, 1.15, 2.2, (g, c) => {
    const { l, a, X, Y, px, py, ex } = c;
    g.fillStyle = '#d3d7dc'; g.fillRect(0, 0, l, a);
    g.fillStyle = '#ecece7'; g.fillRect(0, 0, l, Y(1.9));                                       // o anel onde a cápsula se apoia
    g.fillStyle = '#4a5058'; g.fillRect(0, Y(0.08), l, a - Y(0.08));
    g.fillStyle = 'rgba(30,34,40,0.4)';
    for (let k = 0; k < 8; k++) g.fillRect(k * l / 8 - 1, Y(1.9), 3, Y(0.08) - Y(1.9));
    g.fillRect(0, Y(1.9) - 1, l, 3);
    const radiador = (x, y, lr, ar, deitado) => {
      g.fillStyle = '#f6f6f1'; g.fillRect(x, y, lr, ar);
      g.fillStyle = 'rgba(110,118,128,0.3)';
      if (deitado) for (let q = y + 8; q < y + ar - 4; q += 11) g.fillRect(x + 5, q, lr - 10, 1.5);
      else for (let q = x + 7; q < x + lr - 3; q += 10) g.fillRect(q, y + 4, 1.5, ar - 8);
      g.strokeStyle = '#7b828a'; g.lineWidth = 3; g.strokeRect(x, y, lr, ar);
    };
    for (const t of [90, 270]) radiador(X(t) - 0.6 * px, Y(1.14), 1.2 * px, 0.9 * py, true);     // os radiadores grandes
    for (let k = 0; k < 8; k++) for (const d of [-11, 11]) radiador(X(k * 45 + d) - 0.15 * px, Y(2.16), 0.3 * px, 0.21 * py, false);
    for (let k = 0; k < 4; k++) {                                                             // as placas dos jatinhos de manobra
      const x = X(45 + k * 90);
      g.fillStyle = 'rgba(70,60,50,0.2)'; g.beginPath(); g.ellipse(x, Y(1.45), 0.2 * px, 0.5 * py, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(x, Y(1.45), 0.5 * px, 0.2 * py, 0, 0, 7); g.fill();
      caixa(g, x - 0.24 * px, Y(1.69), 0.48 * px, 0.48 * py, 10); g.fillStyle = '#dfe2e4'; g.fill(); g.strokeStyle = '#6f757c'; g.lineWidth = 3; g.stroke();
    }
    for (const t of [0, 180]) {
      emMetros(g, X(t), Y(1.52), px, py, () => U.bandeira(g, -0.3, -0.19, 0.6, 0.38));
      letras(g, 'VILA', X(t), Y(1.13), 0.15 * py, PRETO, { ex });
    }
    caixa(g, X(0) - 0.3 * px, Y(0.72), 0.6 * px, 0.44 * py, 12); g.fillStyle = '#4a5058'; g.fill();   // o vão da portinhola do computador
    letras(g, 'MÓDULO DE SERVIÇO', X(180), Y(0.5), 0.07 * py, '#3a4048', { ex, fina: true });
    veu(g, l, a, 53, 0.1, 18, 2);
  });

  // A parede da cápsula (um cone): a tela é a volta (x) pela altura (y); mais para cima a volta é menor, e o desenho
  // de cada coisa é feito "em metros" na altura dela para não sair achatado.
  const tintaCapsula = () => unico('tintaCapsula', () => {
    const l = 2048, a = 1024, alt = 1.9;
    const t = U.textura(l, a, g => {
      const X = graus => ((graus + 22.5) % 360 + 360) % 360 / 360 * l, Y = h => a * (1 - h / alt);
      const pxh = h => l / (VOLTA * (1.15 - 0.85 * h / alt)), pys = a / Math.hypot(alt, 0.85);
      const em = (graus, h, f) => emMetros(g, X(graus), Y(h), pxh(h), pys, f);
      const sorte = U.aleatorio(77);
      for (let i = 0; i < 48; i++) {                                                          // a folha prateada, em tiras
        const tom = 214 + Math.floor(sorte() * 24), x = i * l / 48;
        g.fillStyle = `rgb(${tom},${tom + 4},${tom + 9})`; g.fillRect(x, 0, l / 48 + 1, a);
        g.fillStyle = 'rgba(40,46,54,0.3)'; g.fillRect(x, 0, 1.5, a);
      }
      for (const h of [0.45, 0.95, 1.45]) { g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(0, Y(h), l, 2); g.fillStyle = 'rgba(30,36,44,0.25)'; g.fillRect(0, Y(h) + 2, l, 1.5); }
      g.fillStyle = '#5d5550'; g.fillRect(0, Y(0.05), l, a - Y(0.05));                          // a beirada do escudo
      g.fillStyle = '#a4aab1'; g.fillRect(0, 0, l, Y(1.74)); g.fillStyle = 'rgba(30,36,44,0.4)'; g.fillRect(0, Y(1.74), l, 2);
      const janela = (graus, h, lj, aj) => em(graus, h, () => {
        caixa(g, -lj / 2 - 0.03, -aj / 2 - 0.03, lj + 0.06, aj + 0.06, 0.05); g.fillStyle = '#737a82'; g.fill();
        caixa(g, -lj / 2, -aj / 2, lj, aj, 0.03); g.fillStyle = '#0d1826'; g.fill();
        g.fillStyle = 'rgba(150,190,230,0.35)'; g.beginPath(); g.moveTo(-lj / 2 + 0.02, -aj / 2 + 0.02); g.lineTo(lj * 0.1, -aj / 2 + 0.02); g.lineTo(-lj / 2 + 0.02, aj * 0.2); g.closePath(); g.fill();
      });
      for (const s of [-1, 1]) { janela(270 + s * 43, 0.95, 0.22, 0.22); janela(270 + s * 15.5, 1.38, 0.09, 0.26); }
      g.fillStyle = '#4b5159'; g.fillRect(X(244.5), Y(1.11), X(295.5) - X(244.5), Y(0.39) - Y(1.11));   // o vão da escotilha
      letras(g, 'SABIÁ', X(270), Y(0.235), 0.15 * pys, AZUL, { ex: pxh(0.235) / pys });
      em(90, 1.08, () => U.bandeira(g, -0.26, -0.165, 0.52, 0.33));
      letras(g, 'SABIÁ', X(90), Y(0.6), 0.25 * pys, AZUL, { ex: pxh(0.6) / pys });
      letras(g, 'VILA', X(90), Y(0.27), 0.09 * pys, PRETO, { ex: pxh(0.27) / pys, fina: true });
      const bocal = (graus, h) => em(graus, h, () => { g.beginPath(); g.ellipse(0, 0, 0.05, 0.075, 0, 0, 7); g.fillStyle = '#8a9098'; g.fill(); g.beginPath(); g.ellipse(0, 0.008, 0.032, 0.055, 0, 0, 7); g.fillStyle = '#1b1d21'; g.fill(); });
      for (const t of [0, 180]) { bocal(t - 7, 0.3); bocal(t + 7, 0.3); bocal(t, 1.55); }       // as saídas dos jatinhos da cápsula
      for (const t of [45, 135]) bocal(t, 0.3);
      veu(g, l, a, 61, 0.1, 14, 3);
    });
    t.wrapS = T.RepeatWrapping;
    return t;
  });

  const tintaEscotilha = () => unico('tintaEscotilha', () => U.textura(512, 512, (g, l, a) => {
    g.fillStyle = '#dfe3e7'; g.fillRect(0, 0, l, a);
    g.strokeStyle = '#5f666e'; g.lineWidth = 12; caixa(g, 12, 12, l - 24, a - 24, 44); g.stroke();
    g.strokeStyle = '#f6f8fa'; g.lineWidth = 3; caixa(g, 24, 24, l - 48, a - 48, 36); g.stroke();
    g.fillStyle = '#7b828a';
    for (let i = 0; i < 12; i++) { g.fillRect(60 + i * 35.6, 34, 6, 6); g.fillRect(60 + i * 35.6, a - 40, 6, 6); g.fillRect(34, 60 + i * 35.6, 6, 6); g.fillRect(l - 40, 60 + i * 35.6, 6, 6); }
    const cx = l / 2, cy = a * 0.38;                                                          // a janelinha redonda
    g.beginPath(); g.ellipse(cx, cy, 98, 92, 0, 0, 7); g.fillStyle = '#868d95'; g.fill();
    g.beginPath(); g.ellipse(cx, cy, 86, 81, 0, 0, 7); g.fillStyle = '#4b5159'; g.fill();
    const vidro = g.createRadialGradient(cx - 22, cy - 26, 6, cx, cy, 84);
    vidro.addColorStop(0, '#2f5d8c'); vidro.addColorStop(1, '#091320');
    g.beginPath(); g.ellipse(cx, cy, 76, 71, 0, 0, 7); g.fillStyle = vidro; g.fill();
    g.strokeStyle = 'rgba(210,235,255,0.55)'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.ellipse(cx, cy, 58, 54, 0, 3.5, 4.5); g.stroke();
    caixa(g, l * 0.2, a * 0.66, l * 0.6, 54, 14); g.fillStyle = '#b9bfc6'; g.fill(); g.strokeStyle = '#5f666e'; g.lineWidth = 3; g.stroke();   // o rebaixo da alavanca
    letras(g, 'ESCOTILHA', l / 2, a * 0.87, 26, '#3a4048', { fina: true });
  }));

  const tintaPortinhola = () => unico('tintaPortinhola', () => U.textura(512, 384, (g, l, a) => {
    g.fillStyle = '#e9e9e4'; g.fillRect(0, 0, l, a);
    g.strokeStyle = '#3a4048'; g.lineWidth = 10; caixa(g, 9, 9, l - 18, a - 18, 26); g.stroke();
    for (let x = 30; x < l - 30; x += 44) { g.fillStyle = (x / 44 | 0) % 2 ? '#1b1d21' : '#f2c230'; g.beginPath(); g.moveTo(x, a - 30); g.lineTo(x + 44, a - 30); g.lineTo(x + 28, a - 62); g.lineTo(x - 16, a - 62); g.closePath(); g.fill(); }
    g.fillStyle = '#e9e9e4'; g.fillRect(0, a - 64, 30, 40); g.fillRect(l - 30, a - 64, 30, 40);
    g.strokeStyle = '#3a4048'; g.lineWidth = 10; caixa(g, 9, 9, l - 18, a - 18, 26); g.stroke();
    letras(g, 'COMPUTADOR', l / 2, 96, 50, '#1b1d21', { larg: l - 70 });
    g.fillStyle = '#7b828a'; for (const [x, y] of [[40, 40], [l - 40, 40], [40, a - 40], [l - 40, a - 40]]) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); }
    // o desenho de uma plaquinha de circuito, para a iA reconhecer de longe
    g.strokeStyle = '#1d3f8f'; g.lineWidth = 6; g.strokeRect(l / 2 - 44, 170, 88, 88);
    g.fillStyle = '#1d3f8f'; g.fillRect(l / 2 - 20, 194, 40, 40);
    for (let i = 0; i < 4; i++) { g.fillRect(l / 2 - 36 + i * 22, 150, 7, 20); g.fillRect(l / 2 - 36 + i * 22, 258, 7, 20); g.fillRect(l / 2 - 64, 178 + i * 22, 20, 7); g.fillRect(l / 2 + 44, 178 + i * 22, 20, 7); }
  }));

  // A parede de tubos de uma tubeira: um tubo por repetição na largura; na altura, o tom do metal e as cintas
  // (o alto da tela é o alto do motor). `colar` e `extensao`: frações da altura onde ficam o colar e a saia de baixo.
  function matTubos(nome, tubos, cintas, extensao) {
    return unico(nome, () => {
      const t = U.textura(32, 512, (g, l, a) => {
        const metal = g.createLinearGradient(0, 0, 0, a);
        metal.addColorStop(0, '#a5a29b'); metal.addColorStop(0.13, '#b89f7c'); metal.addColorStop(0.24, '#a08c7e'); metal.addColorStop(0.45, '#b9b0a0'); metal.addColorStop(1, '#a9a59d');
        g.fillStyle = metal; g.fillRect(0, 0, l, a);
        const vao = g.createLinearGradient(0, 0, l, 0);                                       // a sombra entre um tubo e o outro
        vao.addColorStop(0, 'rgba(0,0,0,0.3)'); vao.addColorStop(0.3, 'rgba(0,0,0,0)'); vao.addColorStop(0.5, 'rgba(255,255,255,0.08)'); vao.addColorStop(0.7, 'rgba(0,0,0,0)'); vao.addColorStop(1, 'rgba(0,0,0,0.3)');
        g.fillStyle = vao; g.fillRect(0, 0, l, a);
        if (extensao) {                                                                       // a saia de baixo: chapa mais escura, com os arcos de reforço
          g.fillStyle = 'rgba(58,55,54,0.6)'; g.fillRect(0, extensao * a, l, a);
          for (let y = extensao * a + 20; y < a - 8; y += 26) { g.fillStyle = 'rgba(190,188,182,0.55)'; g.fillRect(0, y, l, 4); g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(0, y + 4, l, 2); }
        }
        for (const c of cintas) { const y = c * a; g.fillStyle = '#c4c2bb'; g.fillRect(0, y - 4, l, 8); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(0, y - 4, l, 2); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, y + 4, l, 3); }
        g.fillStyle = '#b9b7b0'; g.fillRect(0, a - 10, l, 10);                                // o aro da saída
      });
      t.wrapS = T.RepeatWrapping; t.repeat.set(tubos, 1);
      return U.mat(0xffffff, { map: t, normalMap: ondas(tubos), normalScale: new T.Vector2(0.5, 0.5), metalness: 0.35, roughness: 0.5 });
    });
  }

  // ---------------------------------------------------------------- motores e jatos

  // Um motor-foguete pendurado: do alto (y = 0) à saída (y = -alt). Câmara, garganta, o sino com a parede de tubos,
  // o colar (o duto que abraça o sino) e o lado de dentro, escuro. Devolve as partes por material: [nome, geometria].
  function motor(p) {
    const { alt, rs, rg, rc, yg, n } = p;         // altura; raios da saída, da garganta e da câmara; fundura da garganta; lados
    const sino = s => rg + (rs - rg) * (0.25 * s + 0.75 * (1 - (1 - s) * (1 - s)));
    const ys = s => -yg - s * (alt - yg);
    const fora = [1, 0.78, 0.56, 0.36, 0.2, 0.08].map(s => [sino(s), ys(s)]);
    fora.push([rg, -yg], [rc, -yg * 0.45], [rc * 0.92, 0]);
    for (const q of fora) q[2] = 1 + q[1] / alt;
    const dentro = [[0, -yg * 0.85], [rg * 0.92, -yg], [rg * 0.92, -yg], [sino(0.2) - 0.01, ys(0.2)], [sino(0.55) - 0.012, ys(0.55)], [rs - 0.014, -alt], [rs - 0.014, -alt], [rs, -alt]];
    const partes = [['tubos', torno(fora, n, { de: 0 })], ['fuligem', torno(dentro, n, { de: 0 })]];
    if (p.colar) {
      const yc = ys(p.colar), r0 = sino(p.colar) - 0.3 * p.gros;
      const perfil = [-70, -25, 25, 75].map(a => [r0 + p.gros * Math.cos(a * GRAU), yc + p.gros * Math.sin(a * GRAU)]);
      const yt = perfil[3][1];
      perfil.push(perfil[3].slice(), [sino((-yt - yg) / (alt - yg)) - 0.006, yt]);              // fecha em cima, até o sino
      partes.push(['aco', torno(perfil, n, { de: 0 })]);
    }
    return partes;
  }

  // As estrias que correm pelo jato (ruído que emenda nos dois sentidos).
  const texFluxo = () => unico('fluxo', () => {
    const t = U.textura(64, 128, (g, l, a) => {
      const im = g.createImageData(l, a), n = (x, y) => U.ruidoFractal(x / 5, y / 34, 5, 3);
      for (let y = 0; y < a; y++) for (let x = 0; x < l; x++) {
        const fx = x / l, fy = y / a;
        const r = n(x, y) * (1 - fx) * (1 - fy) + n(x - l, y) * fx * (1 - fy) + n(x, y - a) * (1 - fx) * fy + n(x - l, y - a) * fx * fy;
        const i = (y * l + x) * 4;
        im.data[i] = im.data[i + 1] = im.data[i + 2] = Math.round(255 * (0.5 + 0.5 * r)); im.data[i + 3] = 255;
      }
      g.putImageData(im, 0, 0);
    });
    t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  });
  // O material dos jatos: some nas beiradas (o cone fica macio, sem contorno), apaga ao longo do comprimento e tem
  // estrias que correm com o tempo. Mistura de soma com cobertura: brilha no escuro do espaço e, contra o céu claro,
  // não estoura para o branco (`cobre`: quanto o jato esconde o fundo; 0 = soma pura). Sem luz e sem sombra.
  const VERTICE_JATO = 'varying vec2 vUv; varying vec3 vN; varying vec3 vV;\n' +
    'void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }';
  const PONTO_JATO = 'uniform vec3 cor; uniform vec3 cauda; uniform float forca; uniform float cobre; uniform float macio; uniform float piso; uniform float tempo; uniform sampler2D fluxo;\n' +
    'varying vec2 vUv; varying vec3 vN; varying vec3 vV;\n' +
    'void main() {\n' +
    '  float frente = abs(dot(normalize(vN), normalize(vV)));\n' +
    '  float miolo = mix(piso, 1.0, pow(frente, macio));\n' +
    '  float corre = texture2D(fluxo, vec2(vUv.x * 2.0, vUv.y * 1.6 + tempo)).r;\n' +
    '  float some = smoothstep(0.0, 0.5, vUv.y) * (0.7 + 0.3 * smoothstep(1.0, 0.88, vUv.y));\n' +
    '  float a = miolo * some * (0.55 + 0.75 * corre) * forca;\n' +
    '  gl_FragColor = vec4(mix(cauda, cor, smoothstep(0.05, 0.6, vUv.y)) * a, clamp(a * cobre, 0.0, 1.0));\n' +
    '  #include <colorspace_fragment>\n' +
    '}';
  function matJato(p) {
    const m = new T.ShaderMaterial({
      uniforms: { cor: { value: new T.Color(p.cor) }, cauda: { value: new T.Color(p.cauda) }, forca: { value: p.forca }, cobre: { value: p.cobre }, macio: { value: p.macio || 1.5 }, piso: { value: p.piso === undefined ? 0.07 : p.piso }, tempo: { value: 0 }, fluxo: { value: texFluxo() } },
      vertexShader: VERTICE_JATO, fragmentShader: PONTO_JATO, transparent: true, depthWrite: false, side: T.DoubleSide,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    });
    m.userData.forca = p.forca;
    return m;
  }
  // Uma malha de jato (fica fora das sombras); `ordem`: as de dentro são desenhadas depois das de fora.
  function malhaDeJato(pai, lista, material, ordem) {
    const malha = new T.Mesh(junta(lista), material);
    malha.userData.semSombra = true;
    malha.renderOrder = ordem;
    pai.add(malha);
    return material;
  }
  // O tremor de um conjunto de materiais de jato: as estrias correm e a força oscila.
  function tremer(materiais, t) {
    materiais.forEach((m, i) => {
      m.uniforms.tempo.value = (t * (1.6 + i * 0.9)) % 1;
      m.uniforms.forca.value = m.userData.forca * (0.88 + 0.08 * Math.sin(t * (29 + i * 8) + i) + 0.04 * Math.sin(t * 71 + i * 2));
    });
  }
  // Os jatos de um conjunto de motores. saidas: [[x, z], ...] no plano das saídas (a origem do grupo fica nele);
  // em cada uma, o cone de fora (a borda) e o miolo claro; p.halo: o clarão que envolve todos. animar(t) faz tremer.
  function jatos(saidas, p) {
    const grupo = new T.Group(), fora = [], dentro = [], materiais = [];
    const cone = (raios, comp) => raios.map((r, i) => [r, -comp * i / (raios.length - 1), 1 - i / (raios.length - 1)]);
    for (const [x, z] of saidas) {
      fora.push(torno(cone(p.fora, p.comp), 14, { de: 0 }).translate(x, 0, z));
      dentro.push(torno(cone(p.dentro, p.comp * 0.62), 12, { de: 0 }).translate(x, 0, z));
    }
    if (p.halo) materiais.push(malhaDeJato(grupo, [torno(cone(p.halo, p.comp * 1.08), 24, { de: 0 })], matJato(Object.assign({}, p.borda, { forca: p.borda.forca * 0.45, macio: 2.4, piso: 0 })), 1));
    materiais.push(malhaDeJato(grupo, fora, matJato(p.borda), 2), malhaDeJato(grupo, dentro, matJato(p.miolo), 3));
    grupo.visible = false;
    const animar = t => {
      grupo.scale.set(1 + 0.03 * Math.sin(t * 53 + 0.7), 1 + 0.045 * Math.sin(t * 41) + 0.03 * Math.sin(t * 67.3 + 1.3), 1 + 0.03 * Math.sin(t * 47 + 2.1));
      tremer(materiais, t);
    };
    return { grupo, animar };
  }
  // Os 5 lugares dos motores de um estágio: um no meio e quatro nas diagonais, a `raio` do eixo. [x, z, ângulo]
  const cincoMotores = raio => [[0, 0, 0]].concat([0, 1, 2, 3].map(k => { const a = (45 + k * 90) * GRAU; return [raio * Math.sin(a), raio * Math.cos(a), a]; }));
  // Pendura os motores (as partes de motor()) nos lugares dados; extras(lugar, i) devolve mais partes de cada um.
  function penduraMotores(grupo, partes, lugares, y, materiais, extras) {
    const motores = new T.Group(), o = obra();
    lugares.forEach((l, i) => {
      const m4 = lugar(l[0], y, l[1], 0, l[2], 0);
      for (const [nome, geo] of partes.concat(extras ? extras(l, i) : [])) o.por(materiais[nome], geo.clone(), m4);
    });
    o.fechar(motores);
    grupo.add(motores);
    return motores;
  }

  // ---------------------------------------------------------------- 1º estágio

  E.estagio1 = function () {
    const grupo = new T.Group(), o = obra(), R = 1.7, H = 10.7, N = 48;
    const { liso, chapa } = corpo(tinta1(), 128), { parede, cinta } = casca(R, H, N), branco = mBranco();
    // de baixo para cima: a saia dos motores, o tanque de querosene, a seção do meio, o tanque de oxigênio, a saia de cima e o anel
    o.por(chapa, parede(0, 1.3)).por(liso, parede(1.3, 4.0)).por(chapa, parede(4.0, 5.2)).por(liso, parede(5.2, 8.9)).por(chapa, parede(8.9, 10)).por(chapa, parede(10, H));
    for (const y of [1.3, 4.0, 5.2, 8.9, 10.0]) o.por(liso, cinta(y, 0.06, 0.028));
    // o anel é aberto em cima (ali dentro ficam as tubeiras do 2º estágio); no fundo, a tampa do tanque
    o.por(mEscuro(), torno([[R, H], [R - 0.04, H], [R - 0.04, H], [R - 0.04, 10], [R - 0.04, 10], [0, 10]], N));
    o.por(mBase(), torno([[0, 0], [R, 0]], N));                                             // o escudo de calor da base
    // as longarinas: na saia dos motores (nos quadrantes pretos) e em volta do anel
    const longa = new T.BoxGeometry(0.05, 1.14, 0.04), curta = new T.BoxGeometry(0.045, 0.56, 0.036);
    for (let k = 0; k < 4; k++) for (const d of [-18, -9, 0, 9, 18]) o.por(mPreto(), longa.clone(), naCasca((k * 90 + d) * GRAU, R + 0.01, 0.66));
    for (let i = 0; i < 24; i++) o.por(mNervura(), curta.clone(), naCasca((i + 0.5) * 15 * GRAU, R + 0.008, 10.36));
    // os dutos externos, de alto a baixo, e os foguetinhos de assentamento no anel
    for (const t of [62, 242]) o.por(branco, new T.BoxGeometry(0.15, 7.9, 0.06), naCasca(t * GRAU, R + 0.02, 5.5));
    for (let k = 0; k < 4; k++) o.por(branco, cunha(0.16, 0.05, 10.12, 10.6, 10.44, 0.07), naCasca((45 + k * 90) * GRAU, R, 0));
    // as 4 carenagens cônicas sobre os motores de fora, com as aletas
    const carenagem = new T.CylinderGeometry(0.06, 0.72, 2.5, 16, 1, true).rotateY(PI).translate(0, 1.25, 0);     // a emenda fica para dentro do corpo
    carenagem.applyMatrix4(new T.Matrix4().set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0.104, 1, 0, 0, 0, 0, 1));           // deita o cone para o corpo: o bico encosta na casca
    carenagem.computeVertexNormals();
    const tampa = new T.CircleGeometry(0.72, 16).rotateX(PI / 2);
    const aleta = placa([2.08, 0.04], [2.98, 0.04], [2.98, 0.4], [1.93, 1.3], 0.036, 0.012);
    for (let k = 0; k < 4; k++) {
      const t = (45 + k * 90) * GRAU;
      o.por(branco, carenagem.clone(), naCasca(t, 1.4, 0)).por(mBaseLisa(), tampa.clone(), naCasca(t, 1.4, 0.012)).por(branco, aleta.clone(), naCasca(t, 0, 0));
    }
    o.fechar(grupo);

    // os 5 motores (tipo F-1): o de fora com o duto do escape da turbina e os dois braços que o apontam
    const lugares = cincoMotores(1.22), F1 = { alt: 1.3, rs: 0.56, rg: 0.135, rc: 0.2, yg: 0.27, n: 24, colar: 0.52, gros: 0.06 };
    const materiais = { tubos: matTubos('tubosF1', 56, [0.3, 0.42, 0.53], 0.67), fuligem: mFuligem(), aco: mAco() };
    const motores = penduraMotores(grupo, motor(F1), lugares, 0, materiais, (l, i) => {
      const extras = [['aco', barra([0.25, 0, 0.05], [0.475, -0.75, 0.08], 0.058, 8, 0.07)], ['aco', barra([-0.2, 0, 0.1], [-0.31, -0.6, 0.16], 0.02, 5)], ['aco', barra([-0.1, 0, 0.2], [-0.16, -0.6, 0.31], 0.02, 5)]];
      if (i) for (const s of [-1, 1]) extras.push(['aco', barra([s * 0.42, 0, -0.42], [s * 0.2, -0.52, -0.2], 0.026, 6)], ['aco', barra([s * 0.42, 0, -0.42], [s * 0.31, -0.26, -0.31], 0.042, 6)]);
      return extras;
    });
    const fogo = jatos(lugares, { comp: 9, fora: [0.5, 0.62, 0.74, 0.74, 0.62, 0.36], dentro: [0.36, 0.42, 0.4, 0.28, 0.1], halo: [1.7, 2.1, 2.3, 1.9, 0.9],
      borda: { cor: 0xffa23a, cauda: 0xff5a18, forca: 0.95, cobre: 0.85 }, miolo: { cor: 0xfff4cf, cauda: 0xffc65c, forca: 1.25, cobre: 0.7, macio: 2 } });
    fogo.grupo.position.y = -1.3;
    grupo.add(fogo.grupo);
    return { grupo, altura: H, raio: R, motores, chama: fogo.grupo, animar: fogo.animar };
  };

  // ---------------------------------------------------------------- 2º estágio

  E.estagio2 = function () {
    const grupo = new T.Group(), o = obra(), R = 1.7, H = 7.7, N = 48;
    const { liso, chapa } = corpo(tinta2(), 128), { parede, cinta } = casca(R, H, N), branco = mBranco();
    // a saia de baixo, o tanque (com a faixa preta), a saia de cima e o cone que afina para o 3º estágio
    o.por(chapa, parede(0, 0.8)).por(liso, parede(0.8, 5.6)).por(chapa, parede(5.6, 6.5)).por(chapa, parede(6.5, H, R, 1.3));
    for (const y of [0.8, 5.6, 6.5]) o.por(liso, cinta(y, 0.06, 0.028));
    o.por(liso, cinta(H - 0.04, 0.04, 0.02, 1.3));
    o.por(mEscuro(), torno([[1.3, H], [1.26, H], [1.26, H], [1.66, 6.5], [1.66, 6.5], [0, 6.5]], N));   // o cone é oco: ali fica a tubeira do 3º estágio
    o.por(mBase(), torno([[0, 0], [R, 0]], N));
    o.por(branco, new T.BoxGeometry(0.13, 5.9, 0.05), naCasca(62 * GRAU, R + 0.018, 3.3));          // o duto externo
    for (let k = 0; k < 4; k++) o.por(branco, cunha(0.2, 0.12, 0.2, 1.6, 1.3, 0.09), naCasca((45 + k * 90) * GRAU, R, 0));   // as carenagens dos canos de hidrogênio
    o.fechar(grupo);

    const lugares = cincoMotores(0.98), J2 = { alt: 0.65, rs: 0.33, rg: 0.085, rc: 0.12, yg: 0.15, n: 16, colar: 0.3, gros: 0.032 };
    const materiais = { tubos: matTubos('tubosJ2', 56, [0.5, 0.68, 0.84]), fuligem: mFuligem(), aco: mAco() };
    const motores = penduraMotores(grupo, motor(J2), lugares, 0, materiais, () => [['aco', barra([0.15, 0, 0.03], [0.2, -0.3, 0.05], 0.032, 6, 0.04)]]);
    const fogo = jatos(lugares, { comp: 5, fora: [0.31, 0.5, 0.62, 0.55, 0.2], dentro: [0.2, 0.24, 0.16, 0.03], borda: { cor: 0x86b6ff, cauda: 0x4a78ff, forca: 0.2, cobre: 0.1 }, miolo: { cor: 0xd6e9ff, cauda: 0x9cc6ff, forca: 0.34, cobre: 0.1, macio: 2.4 } });
    fogo.grupo.position.y = -0.65;
    grupo.add(fogo.grupo);
    return { grupo, altura: H, raio: R, motores, chama: fogo.grupo, animar: fogo.animar };
  };

  // ---------------------------------------------------------------- 3º estágio

  E.estagio3 = function () {
    const grupo = new T.Group(), o = obra(), R = 1.3, H = 4.8, N = 40;
    const { liso, chapa } = corpo(tinta3(), 96), { parede, cinta } = casca(R, H, N), branco = mBranco();
    // a saia de baixo, o tanque, a saia de cima (com os quadrantes) e o anel de instrumentos
    o.por(chapa, parede(0, 0.6)).por(liso, parede(0.6, 3.8)).por(chapa, parede(3.8, 4.5)).por(liso, parede(4.5, H));
    for (const y of [0.6, 3.8, 4.5]) o.por(liso, cinta(y, 0.05, 0.024));
    // o anel é aberto em cima: por dentro, a prateleira das caixas de instrumentos e a tampa abaulada do tanque
    o.por(mEscuro(), torno([[R, H], [1.26, H], [1.26, H], [1.26, 4.5], [1.26, 4.5], [0.9, 4.62], [0.45, 4.72], [0, 4.75]], N));
    const painel = new T.BoxGeometry(0.2, 0.14, 0.03), caixinha = new T.BoxGeometry(0.26, 0.2, 0.1);
    for (let i = 0; i < 10; i++) o.por(mNervura(), painel.clone(), naCasca((18 + i * 36) * GRAU, R + 0.008, 4.65));
    for (let i = 0; i < 12; i++) o.por(i % 3 ? mNervura() : mOuro(), caixinha.clone(), naCasca(i * 30 * GRAU, 1.205, 4.64));
    // embaixo, o cone que segura o motor
    o.por(mBase(), torno([[0.2, -0.2], [1.27, 0]], N));
    o.por(branco, new T.BoxGeometry(0.12, 3.9, 0.045), naCasca(62 * GRAU, R + 0.016, 2.25));
    // os dois casulos dos jatinhos de manobra, na saia de baixo
    const bico = new T.CylinderGeometry(0.035, 0.012, 0.07, 8, 1, true);
    for (const t of [0, 180]) {
      o.por(branco, cunha(0.34, 0.26, 0.1, 0.98, 0.74, 0.2), naCasca(t * GRAU, R, 0));
      for (const s of [-1, 1]) o.por(mBocal(), bico.clone(), naCasca(t * GRAU, R, 0).multiply(lugar(s * 0.17, 0.42, 0.12, 0, 0, -s * PI / 2)));
    }
    o.fechar(grupo);

    const J2 = { alt: 0.8, rs: 0.46, rg: 0.11, rc: 0.16, yg: 0.2, n: 20, colar: 0.3, gros: 0.04 };
    const materiais = { tubos: matTubos('tubosJ2b', 64, [0.5, 0.68, 0.84]), fuligem: mFuligem(), aco: mAco() };
    const motores = penduraMotores(grupo, motor(J2), [[0, 0, 0]], -0.2, materiais, () => [['aco', barra([0.2, 0.04, 0.03], [0.27, -0.36, 0.05], 0.04, 6, 0.05)]]);
    const fogo = jatos([[0, 0]], { comp: 5, fora: [0.43, 0.7, 0.85, 0.7, 0.25], dentro: [0.28, 0.32, 0.2, 0.04], borda: { cor: 0x86b6ff, cauda: 0x4a78ff, forca: 0.2, cobre: 0.1 }, miolo: { cor: 0xd6e9ff, cauda: 0x9cc6ff, forca: 0.34, cobre: 0.1, macio: 2.4 } });
    fogo.grupo.position.y = -1.0;
    grupo.add(fogo.grupo);
    return { grupo, altura: H, raio: R, motores, chama: fogo.grupo, animar: fogo.animar };
  };

  // ---------------------------------------------------------------- adaptador (as 4 pétalas)

  E.adaptador = function () {
    const grupo = new T.Group(), H = 3.6, R0 = 1.3, R1 = 1.15, esp = 0.015, meia = 45 * GRAU - 0.003, n = 10;
    const fora = U.mat(0xffffff, { map: tintaPetala(), roughness: 0.6 }), dentro = U.mat(0x8f9a8c, { roughness: 0.7 });
    const raio = y => R0 + (R1 - R0) * y / H, setor = { de: -meia, ate: meia, u0: 0, u1: 1 }, inclina = -Math.atan((R0 - R1) / H);
    // uma pétala, feita no lado +Z com a dobradiça (o meio da beirada de baixo) na origem
    const gFora = torno([[R0, 0, 0], [R1, H, 1]], n, setor).translate(0, 0, -R0);
    const lista = [torno([[R1 - esp, H], [R0 - esp, 0]], n, setor), torno([[R1, H], [R1 - esp, H]], n, setor), torno([[R0 - esp, 0], [R0, 0]], n, setor)];
    for (const s of [-1, 1]) { const p = (r, y) => [r * Math.sin(s * meia), y, r * Math.cos(s * meia)]; lista.push(facetas([[p(R0, 0), p(R1, H), p(R1 - esp, H), p(R0 - esp, 0)]], [0, H / 2, R0])); }
    // as nervuras de dentro: 3 arcos e 4 montantes (rasos: o módulo lunar precisa de um cilindro livre de raio 1,1)
    for (const y of [0.5, 1.8, 3.1]) { const r = raio(y) - esp; lista.push(torno([[r + 0.002, y + 0.03], [r - 0.03, y + 0.03], [r - 0.03, y + 0.03], [r - 0.03, y - 0.03], [r - 0.03, y - 0.03], [r + 0.002, y - 0.03]], 8, setor)); }
    for (const t of [-32, -11, 11, 32]) lista.push(new T.BoxGeometry(0.036, 3.5, 0.026).applyMatrix4(naCasca(t * GRAU, raio(1.8) - esp - 0.013, 1.8).multiply(lugar(0, 0, 0, inclina, 0, 0))));
    const gDentro = junta(lista).translate(0, 0, -R0);
    const petalas = [];
    for (let k = 0; k < 4; k++) {
      const p = new T.Group(), t = k * 90 * GRAU;
      p.position.set(R0 * Math.sin(t), 0, R0 * Math.cos(t));
      p.rotation.order = 'YXZ';                   // primeiro abre (em x, a dobradiça), depois vai para o seu lado (em y)
      p.rotation.y = t;
      U.malha(p, gFora, fora); U.malha(p, gDentro, dentro);
      grupo.add(p); petalas.push(p);
    }
    const abrir = f => { for (const p of petalas) p.rotation.x = limita(f) * 110 * GRAU; };
    return { grupo, altura: H, petalas, abrir };
  };

  // ---------------------------------------------------------------- a nave Sabiá

  E.nave = function () {
    const grupo = new T.Group(), servico = new T.Group(), capsula = new T.Group(), R = 1.15, N = 48;
    grupo.add(servico, capsula);
    capsula.position.y = 2.2;

    // --- o módulo de serviço
    const o = obra(), prata = U.mat(0xffffff, { map: tintaServico(), metalness: 0.22, roughness: 0.4 }), aco = mAco();
    o.por(prata, torno([[R, 0, 0], [R, 2.2, 1]], N));
    o.por(mEscuro(), torno([[R, 2.2], [1.09, 2.2], [1.09, 2.2], [1.09, 2.0], [1.09, 2.0], [0, 2.0]], N));   // o rebaixo onde o escudo da cápsula se apoia
    o.por(mBase(), torno([[0, 0], [R, 0]], N));
    // os 4 conjuntos de jatinhos de manobra, cada um em cruz
    const jatinho = new T.CylinderGeometry(0.05, 0.018, 0.12, 8, 1, true), base = new T.BoxGeometry(0.2, 0.2, 0.07), eixoY = new T.Vector3(0, 1, 0);
    for (let k = 0; k < 4; k++) {
      const m4 = naCasca((45 + k * 90) * GRAU, R, 1.45);
      o.por(aco, base.clone(), m4);
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const d = new T.Vector3(x, y, 0.3).normalize();
        o.por(mBocal(), jatinho.clone(), m4.clone().multiply(new T.Matrix4().compose(new T.Vector3(x * 0.15, y * 0.15, 0.06), new T.Quaternion().setFromUnitVectors(eixoY, d), new T.Vector3(1, 1, 1))));
      }
    }
    // a portinhola do computador, no lado +Z, a 0,5 m da base
    const portinhola = U.mat(0xffffff, { map: tintaPortinhola(), roughness: 0.55 });
    o.por(portinhola, torno([[R + 0.008, 0.31, 0], [R + 0.008, 0.69, 1]], 6, { de: -13 * GRAU, ate: 13 * GRAU, u0: 0, u1: 1 }));
    o.por(aco, new T.BoxGeometry(0.03, 0.14, 0.03), lugar(0.2, 0.5, R + 0.02));
    for (const y of [0.38, 0.62]) o.por(aco, new T.BoxGeometry(0.035, 0.06, 0.02), lugar(-0.255, y, R - 0.022));
    o.fechar(servico);
    const compartimento = new T.Object3D();
    compartimento.position.set(0, 0.5, R);
    servico.add(compartimento);
    // a antena de alto ganho: 4 pratos numa haste, no lado +X (num grupo à parte: o jogo pode escondê-la)
    const antena = new T.Group(), oa = obra(), prato = U.mat(COR.branco, { roughness: 0.5, side: T.DoubleSide });
    const meio = new T.Vector3(0, 0.2, 0.6), frente = new T.Vector3(0, 0.5, 0.866), cima = new T.Vector3(0, 0.866, -0.5), giroPrato = new T.Quaternion().setFromUnitVectors(eixoY, frente);
    oa.por(aco, barra([0, 0, -0.03], [0, 0.17, 0.55], 0.024, 6));
    const cantos = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => meio.clone().addScaledVector(cima, y * 0.165).add(new T.Vector3(x * 0.165, 0, 0)));
    for (const c of cantos) {
      oa.por(prato, torno([[0, 0], [0.085, 0.014], [0.15, 0.048]], 10, { de: 0 }), new T.Matrix4().compose(c, giroPrato, new T.Vector3(1, 1, 1)));
      oa.por(aco, barra(c.toArray(), c.clone().addScaledVector(frente, 0.1).toArray(), 0.02, 5, 0.006));
    }
    oa.por(aco, barra(cantos[0].toArray(), cantos[2].toArray(), 0.012, 5)).por(aco, barra(cantos[1].toArray(), cantos[3].toArray(), 0.012, 5));
    oa.fechar(antena);
    antena.applyMatrix4(naCasca(90 * GRAU, R, 0.14));
    servico.add(antena);
    // o motor do módulo de serviço: um sino liso, escuro
    const sino = { tubos: unico('mSino', () => U.mat(0x6a655f, { metalness: 0.6, roughness: 0.4 })), fuligem: mFuligem(), aco };
    penduraMotores(servico, motor({ alt: 0.6, rs: 0.42, rg: 0.08, rc: 0.1, yg: 0.1, n: 24 }), [[0, 0, 0]], 0, sino);
    const fogo = jatos([[0, 0]], { comp: 2.5, fora: [0.39, 0.52, 0.46, 0.12], dentro: [0.2, 0.2, 0.03], borda: { cor: 0xa9caff, cauda: 0x6f97ff, forca: 0.22, cobre: 0.1 }, miolo: { cor: 0xf2f7ff, cauda: 0xbcd8ff, forca: 0.36, cobre: 0.1, macio: 2.4 } });
    fogo.grupo.position.y = -0.6;
    servico.add(fogo.grupo);

    // --- a cápsula (a origem é a base dela: fica em y = 2,2; o jogo a solta na reentrada)
    const oc = obra(), folha = U.mat(0xffffff, { map: tintaCapsula(), metalness: 0.25, roughness: 0.34 });
    const rc = y => R - 0.85 * y / 1.9;
    oc.por(folha, torno([[R, 0, 0], [0.3, 1.9, 1]], N));
    // o escudo térmico, por baixo (fica dentro do rebaixo do módulo de serviço até a cápsula se soltar)
    oc.por(unico('mEscudo', () => U.mat(0x2e2620, { roughness: 0.95 })), torno([[0, -0.16], [0.6, -0.135], [1.06, -0.075], [1.14, -0.03], [R, 0]], N));
    // o bico: a tampa e a sonda de acoplagem
    oc.por(aco, torno([[0.3, 1.9], [0.14, 1.9], [0.14, 1.9], [0.14, 1.96], [0.14, 1.96], [0.11, 1.99], [0.11, 1.99], [0.04, 2.22], [0.04, 2.22], [0.04, 2.27], [0.04, 2.27], [0, 2.27]], 16));
    // a escotilha, no lado -X: um painel saliente com a janelinha redonda e a alavanca
    oc.por(U.mat(0xffffff, { map: tintaEscotilha(), metalness: 0.2, roughness: 0.45 }), torno([[rc(0.42) + 0.012, 0.42, 0], [rc(1.08) + 0.012, 1.08, 1]], 6, { de: 246 * GRAU, ate: 294 * GRAU, u0: 0, u1: 1 }));
    oc.por(aco, new T.BoxGeometry(0.3, 0.035, 0.03), naCasca(270 * GRAU, rc(0.6) + 0.03, 0.6).multiply(lugar(0, 0, 0, -Math.atan(0.85 / 1.9), 0, 0)));
    oc.fechar(capsula);
    return { grupo, altura: 4.1, servico, capsula, chama: fogo.grupo, compartimento, antena, animar: fogo.animar };
  };

  // ---------------------------------------------------------------- a torre de escape

  E.torreDeEscape = function () {
    const grupo = new T.Group(), o = obra(), branco = mBranco(), aco = mAco();
    o.por(aco, torno([[0.24, 0], [0.3, 0], [0.3, 0], [0.3, 0.04], [0.3, 0.04], [0.24, 0.04]], 20, { de: 0 }));   // o aro que assenta no bico da cápsula
    // a treliça: 4 pernas nas diagonais, travadas em X
    const niveis = [0.03, 0.52, 1.01, 1.5], raioEm = y => 0.275 - 0.135 * (y - 0.03) / 1.47;
    const canto = (k, y) => { const a = (45 + k * 90) * GRAU, r = raioEm(y); return [r * Math.sin(a), y, r * Math.cos(a)]; };
    for (let k = 0; k < 4; k++) {
      o.por(aco, barra(canto(k, niveis[0]), canto(k, niveis[3]), 0.024, 6, 0.02));
      for (let i = 0; i < 3; i++) {
        o.por(aco, barra(canto(k, niveis[i]), canto(k + 1, niveis[i + 1]), 0.012, 5)).por(aco, barra(canto(k + 1, niveis[i]), canto(k, niveis[i + 1]), 0.012, 5));
        if (i) o.por(aco, barra(canto(k, niveis[i]), canto(k + 1, niveis[i]), 0.012, 5));
      }
    }
    // a saia com as 4 tubeiras inclinadas (para o jato passar longe da cápsula), o motor e a ponta
    o.por(branco, torno([[0.1, 1.42], [0.19, 1.5], [0.19, 1.5], [0.19, 1.62], [0.19, 1.62], [0.16, 1.66]], 16, { de: 0 }));
    o.por(mEscuro(), torno([[0, 1.43], [0.1, 1.42]], 16, { de: 0 }));
    o.por(branco, torno([[0.16, 1.62], [0.16, 2.6], [0.16, 2.6], [0.135, 2.68], [0.07, 2.76]], 16, { de: 0 }));
    o.por(mPreto(), torno([[0.164, 1.92], [0.164, 2.04]], 16, { de: 0 })).por(mVermelho(), torno([[0.164, 2.4], [0.164, 2.48]], 16, { de: 0 }));
    o.por(aco, torno([[0.07, 2.76], [0.03, 2.795], [0, 2.8]], 12, { de: 0 }));
    const saida = [], fora = [], dentro = [];
    for (let k = 0; k < 4; k++) {
      const s = Math.sin(k * 90 * GRAU), c = Math.cos(k * 90 * GRAU), boca = [0.31 * s, 1.37, 0.31 * c], d = [0.607 * s, -0.795, 0.607 * c];
      o.por(mBocal(), barra(boca, [0.165 * s, 1.56, 0.165 * c], 0.075, 10, 0.028));
      o.por(branco, placa([0.15, 2.46], [0.31, 2.5], [0.31, 2.58], [0.15, 2.64], 0.01, 0.005), new T.Matrix4().makeRotationY(k * 90 * GRAU));      // as aletinhas da ponta
      saida.push(boca);
      fora.push(barra(boca.map((v, i) => v + d[i] * 2.4), boca, 0.3, 10, 0.07)); dentro.push(barra(boca.map((v, i) => v + d[i] * 1.4), boca, 0.11, 8, 0.045));
    }
    for (const t of [45, 225]) { const s = Math.sin(t * GRAU), c = Math.cos(t * GRAU); o.por(mBocal(), barra([0.215 * s, 2.2, 0.215 * c], [0.15 * s, 2.29, 0.15 * c], 0.034, 8, 0.012)); }   // as 2 tubeiras que soltam a torre
    o.fechar(grupo);
    // os 4 jatos inclinados
    const chama = new T.Group(), materiais = [malhaDeJato(chama, fora, matJato({ cor: 0xffa23a, cauda: 0xff6a20, forca: 0.95, cobre: 0.8 }), 2), malhaDeJato(chama, dentro, matJato({ cor: 0xfff4cf, cauda: 0xffc65c, forca: 1.2, cobre: 0.6, macio: 2 }), 3)];
    chama.visible = false;
    grupo.add(chama);
    const animar = t => tremer(materiais, t);
    return { grupo, altura: 2.8, chama, animar };
  };

  // ---------------------------------------------------------------- os paraquedas

  E.paraquedas = function () {
    const grupo = new T.Group(), gomos = 16, RV = 2.4, ALTO = 1.7, BORDA = 7.6;
    // o pano: gomos laranja e brancos, com as frestas em anel (transparentes)
    const pano = unico('pano', () => {
      const t = U.textura(512, 128, (g, l, a) => {
        for (let i = 0; i < gomos; i++) { g.fillStyle = i % 2 ? '#f4f1e8' : '#f0691c'; g.fillRect(i * l / gomos, 0, l / gomos, a); g.fillStyle = 'rgba(60,40,30,0.45)'; g.fillRect(i * l / gomos, 0, 2, a); }
        g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, a * 0.5, l, a * 0.5);
        g.clearRect(0, a * 0.3, l, 4); g.clearRect(0, a * 0.56, l, 4); g.clearRect(0, 0, l, 5);
      });
      t.wrapS = T.RepeatWrapping;
      return t;
    });
    const mVela = U.mat(0xffffff, { map: pano, side: T.DoubleSide, alphaTest: 0.5, roughness: 0.9, emissive: 0xffffff, emissiveMap: pano, emissiveIntensity: 0.28 });
    const perfil = [0, 22, 44, 62, 76, 85].map(a => [RV * Math.cos(a * GRAU), ALTO * Math.sin(a * GRAU), a / 85]);
    const gVela = torno(perfil, gomos * 2, { de: 0, u0: 0, u1: 1 }), pos = gVela.attributes.position;
    for (let i = 0; i < pos.count; i++) {                                                     // cada gomo estufa entre as cordas
      const x = pos.getX(i), z = pos.getZ(i), estufa = 1 + 0.04 * Math.abs(Math.sin(Math.atan2(x, z) * gomos / 2));
      pos.setXYZ(i, x * estufa, pos.getY(i) - 0.07 * (1 - Math.abs(Math.sin(Math.atan2(x, z) * gomos / 2))) * (1 - pos.getY(i) / ALTO), z * estufa);
    }
    gVela.computeVertexNormals();
    const pontos = [];
    for (let i = 0; i < gomos; i++) { const a = i * VOLTA / gomos; pontos.push(0, 0, 0, RV * Math.sin(a), BORDA - 0.07, RV * Math.cos(a)); }
    const gCordas = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pontos, 3));
    const mCordas = new T.LineBasicMaterial({ color: 0xe6e1d6 });
    const velas = [];
    for (let k = 0; k < 3; k++) {
      const p = new T.Group(), vela = U.malha(p, gVela, mVela, 0, BORDA, 0);
      p.add(new T.LineSegments(gCordas, mCordas));
      p.rotation.order = 'YXZ'; p.rotation.y = (30 + k * 120) * GRAU;
      grupo.add(p); velas.push({ p, vela });
    }
    // 0 = murchos (tiras compridas e juntas), 1 = cheios (abertos e inclinados para fora)
    const abrir = f => {
      f = limita(f);
      const cheio = f * f * (3 - 2 * f), larg = 0.06 + 0.94 * cheio;
      for (const { p, vela } of velas) { p.scale.set(larg, 1, larg); p.rotation.x = (4 + 19 * cheio) * GRAU; vela.scale.y = 2.4 - 1.4 * cheio; }
    };
    abrir(1);
    return { grupo, abrir };
  };

  // ---------------------------------------------------------------- a fumaça do lançamento

  E.fumacaDoLancamento = function () {
    const grupo = new T.Group(), n = 64, sorte = U.aleatorio(1969), dados = [];
    // Tufos: bolas claras numa malha só, iluminadas pelo sol do jogo (a fumaça escurece junto com o dia) e sem fazer
    // sombra. A beirada de cada bola é transparente: uma se funde na outra e a nuvem fica macia, sem contorno de bola.
    const material = U.mat(0xffffff, { roughness: 1, emissive: 0x5a5854, transparent: true, depthWrite: false });
    material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n\tgl_FragColor.a *= smoothstep(0.05, 0.6, abs(dot(normalize(vNormal), normalize(vViewPosition))));'); };
    const tufos = new T.InstancedMesh(new T.SphereGeometry(1, 10, 6), material, n);
    tufos.userData.semSombra = true;
    tufos.frustumCulled = false;                  // os tufos andam: a caixa de corte da malha não vale
    tufos.renderOrder = 4;                        // depois dos jatos: a fumaça fica na frente do fogo que a atravessa
    for (let i = 0; i < n; i++) {
      const a = sorte();
      dados.push({ ang: i * 2.39996 + sorte() * 0.6, vel: 0.045 + sorte() * 0.05, fase: sorte(), tam: 1.5 + sorte() * 1.4, sobe: sorte() * sorte(), alcance: 0.22 + 0.78 * a * a, tom: 0.86 + 0.14 * sorte() });
    }
    grupo.add(tufos);
    const m4 = new T.Matrix4(), pos = new T.Vector3(), giro = new T.Quaternion(), esc = new T.Vector3(), cor = new T.Color(), quente = new T.Color(0xffc48a), eixo = new T.Vector3(0, 1, 0);
    // forca: 0 = nada, 1 = a ignição inteira. Cada tufo nasce no pé da mesa (ainda aceso pelo fogo), cresce, corre
    // para o lado rente ao chão, sobe um pouco e some longe; os de alcance curto ficam fervendo em volta da mesa.
    function animar(t, forca) {
      const f = limita(forca === undefined ? 1 : forca);
      grupo.visible = f > 0.01;
      if (!grupo.visible) return;
      for (let i = 0; i < n; i++) {
        const d = dados[i], vida = ((t * d.vel + d.fase) % 1 + 1) % 1, longe = 1 - (1 - vida) * (1 - vida);
        const dist = 1.4 + (2.5 + 15.5 * f) * longe * d.alcance;
        const tam = d.tam * (0.3 + 0.7 * f) * (0.5 + 1.3 * longe * (0.4 + 0.6 * d.alcance)) * Math.min(1, vida * 8) * Math.min(1, (1 - vida) * 4);
        pos.set(Math.sin(d.ang) * dist, tam * 0.42 + d.sobe * f * longe * 5, Math.cos(d.ang) * dist);
        esc.set(tam, tam * 0.78, tam);
        tufos.setMatrixAt(i, m4.compose(pos, giro.setFromAxisAngle(eixo, d.ang + t * 0.2), esc));
        tufos.setColorAt(i, cor.setScalar(d.tom).lerp(quente, Math.max(0, 1 - vida * 5) * 0.7 * f));
      }
      tufos.instanceMatrix.needsUpdate = true;
      tufos.instanceColor.needsUpdate = true;
    }
    animar(0, 0);
    return { grupo, animar };
  };

  // ---------------------------------------------------------------- para conferir

  // A pilha inteira sobre uma mesa imaginária (y = 2,4), empilhada pelas alturas. Devolve as peças pelo nome.
  E.pilhaDeTeste = function () {
    const grupo = new T.Group(), pecas = {};
    let y = 2.4;
    for (const nome of ['estagio1', 'estagio2', 'estagio3', 'adaptador', 'nave', 'torreDeEscape']) {
      const p = pecas[nome] = E[nome]();
      p.grupo.position.y = y;
      grupo.add(p.grupo);
      y += p.altura;
    }
    return Object.assign({ grupo, altura: y, animar: t => { for (const p of Object.values(pecas)) if (p.animar) p.animar(t); } }, pecas);
  };
  // A decolagem: a pilha com os motores do 1º estágio acesos e a fumaça no chão (animar(t) mexe o fogo e a fumaça).
  E.lancamentoDeTeste = function () {
    const pilha = E.pilhaDeTeste(), fumaca = E.fumacaDoLancamento(), grupo = new T.Group();
    pilha.estagio1.chama.visible = true;
    grupo.add(pilha.grupo, fumaca.grupo);
    const animar = t => { pilha.animar(t); fumaca.animar(t, 1); };
    animar(0);
    return { grupo, pilha, fumaca, animar };
  };
  // A cápsula solta, com os paraquedas presos no bico (a descida no mar).
  E.capsulaDeTeste = function () {
    const nave = E.nave(), paraquedas = E.paraquedas(), grupo = new T.Group();
    nave.capsula.position.y = 0;
    paraquedas.grupo.position.y = 1.9;
    grupo.add(nave.capsula, paraquedas.grupo);
    return { grupo, capsula: nave.capsula, paraquedas, abrir: paraquedas.abrir };
  };
})();

/* O espaço (desafio 10) — a base de lançamento: a torre com o guindaste e o elevador, a mesa de
 * lançamento, o berço das peças, a placa de estrada e os prédios (casa de força, oficina, abastecimento,
 * console do guindaste). O cenário, os mastros e o relógio da contagem ficam em modelos-2b-cenario.js.
 *
 * Inspiração: o Complexo 39 do Cabo Canaveral no tempo do Saturno V, em tamanho reduzido. Todo prédio tem
 * a frente virada para +Z e a origem no centro da planta, no chão. Nada aqui tem luz nem relógio próprio:
 * o que acende é emissivo e o que se mexe com o tempo está em animar(t).
 */
(() => {
  'use strict';
  const T = THREE, E = window.espacoModelos = window.espacoModelos || {}, U = E.util, C = U.COR, PI = Math.PI;

  // ---------- ferramentas ----------
  const CX = new T.BoxGeometry(1, 1, 1), CILS = {}, EY = new T.Vector3(0, 1, 0);
  const m4 = new T.Matrix4(), m3 = new T.Matrix3(), v3 = new T.Vector3(), p3 = new T.Vector3(), d3 = new T.Vector3(), s3 = new T.Vector3(), q4 = new T.Quaternion(), eu = new T.Euler(), cor3 = new T.Color();
  const cilGeo = n => CILS[n] || (CILS[n] = new T.CylinderGeometry(0.5, 0.5, 1, n));
  const preguica = f => { let v; return () => v || (v = f()); };       // só cria (textura, material) quando alguém pede

  // Lote: junta muitas peças paradas numa malha só (uma chamada de desenho), cada peça com a sua cor nos vértices.
  function Lote() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.su = 1; this.sv = 1; }
  Lote.prototype = {
    rep(su, sv) { this.su = su; this.sv = sv === undefined ? su : sv; return this; },   // repetição da textura nas próximas peças
    porM(geo, cor, m) {
      const P = geo.attributes.position, N = geo.attributes.normal, UV = geo.attributes.uv, base = this.p.length / 3;
      m3.getNormalMatrix(m); cor3.set(cor);
      for (let k = 0; k < P.count; k++) {
        v3.fromBufferAttribute(P, k).applyMatrix4(m); this.p.push(v3.x, v3.y, v3.z);
        v3.fromBufferAttribute(N, k).applyMatrix3(m3).normalize(); this.n.push(v3.x, v3.y, v3.z);
        this.u.push(UV ? UV.getX(k) * this.su : 0, UV ? UV.getY(k) * this.sv : 0); this.c.push(cor3.r, cor3.g, cor3.b);
      }
      if (geo.index) for (let k = 0; k < geo.index.count; k++) this.i.push(base + geo.index.getX(k));
      else for (let k = 0; k < P.count; k++) this.i.push(base + k);
      return this;
    },
    por(geo, cor, x, y, z, rx, ry, rz, sx, sy, sz) {
      m4.compose(p3.set(x || 0, y || 0, z || 0), q4.setFromEuler(eu.set(rx || 0, ry || 0, rz || 0)), s3.set(sx || 1, sy || 1, sz || 1));
      return this.porM(geo, cor, m4);
    },
    caixa(cor, l, a, p, x, y, z, rx, ry, rz) { return this.por(CX, cor, x, y, z, rx, ry, rz, l, a, p); },
    cil(cor, r, alt, x, y, z, rx, ry, rz, n) { return this.por(cilGeo(n || 12), cor, x, y, z, rx, ry, rz, r * 2, alt, r * 2); },
    // uma barra de um ponto a outro: caixa de lado e, ou tubo de diâmetro e com n lados
    barra(cor, ax, ay, az, bx, by, bz, e, n) {
      d3.set(bx - ax, by - ay, bz - az); const c = d3.length(); q4.setFromUnitVectors(EY, d3.normalize());
      m4.compose(p3.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), q4, s3.set(e, c, e));
      return this.porM(n ? cilGeo(n) : CX, cor, m4);
    },
    geo() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
      g.setIndex(this.i); return g;
    },
    malha(pai, material, x, y, z) { return U.malha(pai, this.geo(), material, x, y, z); },
  };
  // Barras: as barras que se repetem (treliça, cerca) como instâncias de uma caixa só.
  function Barras() { this.l = []; }
  Barras.prototype = {
    por(ax, ay, az, bx, by, bz, e, e2) { this.l.push([ax, ay, az, bx, by, bz, e, e2 || e]); return this; },
    malha(pai, material, geo) {
      const im = new T.InstancedMesh(geo || CX, material, this.l.length);
      this.l.forEach((b, k) => {
        d3.set(b[3] - b[0], b[4] - b[1], b[5] - b[2]); const c = d3.length(); q4.setFromUnitVectors(EY, d3.normalize());
        im.setMatrixAt(k, m4.compose(p3.set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2), q4, s3.set(b[6], c, b[7])));
      });
      im.receiveShadow = true; pai.add(im); return im;
    },
  };

  // ---------- materiais e texturas comuns ----------
  const pintado = preguica(() => U.mat(0xffffff, { vertexColors: true, roughness: 0.62, metalness: 0.15 }));   // aço pintado, em lote
  const zarcao = preguica(() => U.mat(C.torre, { roughness: 0.6, metalness: 0.2 }));
  const texConcreto = preguica(() => {
    const t = U.textura(256, 256, (g, l, a) => {
      const r = U.aleatorio(71); g.fillStyle = '#e9e7e1'; g.fillRect(0, 0, l, a);
      for (let k = 0; k < 2600; k++) { const v = 150 + r() * 105 | 0; g.fillStyle = `rgba(${v},${v},${v - 6},${0.10 + r() * 0.25})`; g.fillRect(r() * l, r() * a, 1 + r() * 2.5, 1 + r() * 2.5); }
      for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(90,88,80,${0.03 + r() * 0.05})`; g.beginPath(); g.ellipse(r() * l, r() * a, 10 + r() * 40, 6 + r() * 22, r() * 3, 0, 7); g.fill(); }
    });
    t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  });
  const concreto = preguica(() => U.mat(0xffffff, { vertexColors: true, map: texConcreto(), roughness: 0.93 }));
  const texFaixas = preguica(() => {                                // amarelo e preto de segurança, em diagonal
    const t = U.textura(128, 128, (g, l) => {
      g.fillStyle = '#f2c230'; g.fillRect(0, 0, l, l); g.fillStyle = '#17181b';
      for (let k = -1; k < 3; k++) { g.beginPath(); g.moveTo(k * 64, l); g.lineTo(k * 64 + 32, l); g.lineTo(k * 64 + 32 + l, 0); g.lineTo(k * 64 + l, 0); g.fill(); }
    });
    t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  });
  const faixas = preguica(() => U.mat(0xffffff, { vertexColors: true, map: texFaixas(), roughness: 0.6 }));
  const texGrade = preguica(() => {                                 // piso de grade: de perto vaza, de longe fecha (57% de barra)
    const t = U.textura(64, 64, (g, l) => { g.clearRect(0, 0, l, l); g.fillStyle = '#ffffff'; g.fillRect(0, 0, l, 11); g.fillRect(0, l - 11, l, 11); g.fillRect(0, 0, 11, l); g.fillRect(l - 11, 0, 11, l); });
    t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  });
  const grade = preguica(() => U.mat(0xffffff, { vertexColors: true, map: texGrade(), alphaTest: 0.5, side: T.DoubleSide, roughness: 0.55, metalness: 0.45 }));
  const texTela = preguica(() => {                                  // tela de arame (elevador, alambrado): fios em losango
    const t = U.textura(64, 64, (g, l) => { g.clearRect(0, 0, l, l); g.strokeStyle = "#ffffff"; g.lineWidth = 6; for (const s of [-1, 1]) for (let k = -1; k < 3; k++) { g.beginPath(); g.moveTo(k * 32, s > 0 ? 0 : l); g.lineTo(k * 32 + l, s > 0 ? l : 0); g.stroke(); } });
    t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  });
  const tela = preguica(() => U.mat(0xffffff, { vertexColors: true, map: texTela(), transparent: true, alphaTest: 0.03, depthWrite: false, side: T.DoubleSide, roughness: 0.5, metalness: 0.5 }));   // de longe vira um véu, não uma parede
  const PLANO = new T.PlaneGeometry(1, 1);

  // Um letreiro: texto em letras grossas numa textura (prop = largura / altura da chapa); '\n' quebra a linha.
  function texLetreiro(texto, prop, o) {
    o = o || {};
    const L = o.px || 1024, A = Math.max(32, Math.round(L / prop));
    return U.textura(L, A, g => {
      g.fillStyle = o.fundo || '#f4f1e6'; g.fillRect(0, 0, L, A);
      const b = Math.max(3, Math.round(A * 0.05));
      if (o.borda !== null) { g.strokeStyle = o.borda || o.letra || '#16181c'; g.lineWidth = b; g.strokeRect(b * 1.3, b * 1.3, L - b * 2.6, A - b * 2.6); }
      const linhas = String(texto).split('\n'), fonte = t => { g.font = '900 ' + t + 'px Arial, Helvetica, sans-serif'; };
      let f = A * 0.7 / linhas.length, maior = 0;
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = o.letra || '#16181c';
      fonte(f); for (const s of linhas) maior = Math.max(maior, g.measureText(s).width);
      if (maior > L * 0.86) { f *= L * 0.86 / maior; fonte(f); }
      linhas.forEach((s, k) => g.fillText(s, L / 2, A / 2 + (k - (linhas.length - 1) / 2) * f * 1.14 + f * 0.05));
    });
  }
  function letreiro(pai, texto, l, a, x, y, z, o) {
    const m = U.malha(pai, new T.PlaneGeometry(l, a), U.mat(0xffffff, { map: texLetreiro(texto, l / a, o), roughness: 0.6 }), x, y, z);
    if (o && o.ry) m.rotation.y = o.ry;
    if (o && o.rx) m.rotation.x = o.rx;
    return m;
  }

  // ---------- a placa de estrada ----------
  E.placa = function (texto, opcoes) {
    const o = Object.assign({ fundo: '#1d6b3a', letra: '#fff', altura: 1.6, tamanho: 0.3 }, opcoes), grupo = new T.Group();
    const linhas = String(texto).split('\n'), med = document.createElement('canvas').getContext('2d');
    med.font = '900 100px Arial, Helvetica, sans-serif';
    let maior = 0; for (const s of linhas) maior = Math.max(maior, med.measureText(s).width);
    const em = o.tamanho / 0.716;                                   // a maiúscula da Arial tem 0,716 do corpo
    const largura = Math.max(0.8, maior / 100 * em + o.tamanho * 1.7), alt = o.tamanho * (0.9 + 1.25 * linhas.length);
    const ppm = Math.min(300, 2048 / largura), L = Math.round(largura * ppm), A = Math.round(alt * ppm);
    const tex = U.textura(L, A, g => {
      g.fillStyle = o.fundo; g.fillRect(0, 0, L, A);
      g.strokeStyle = o.letra; g.lineWidth = o.tamanho * 0.09 * ppm; const b = o.tamanho * 0.16 * ppm; g.strokeRect(b, b, L - 2 * b, A - 2 * b);
      g.fillStyle = o.letra; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = '900 ' + em * ppm + 'px Arial, Helvetica, sans-serif';
      linhas.forEach((s, k) => g.fillText(s, L / 2, A / 2 + (k - (linhas.length - 1) / 2) * o.tamanho * 1.25 * ppm + o.tamanho * 0.5 * ppm));
    });
    const lote = new Lote(), topo = o.altura + alt / 2, px = largura < 1.4 ? largura * 0.3 : largura / 2 - 0.3;
    lote.caixa(0xd9dcdf, largura, alt, 0.03, 0, o.altura, -0.016);  // a chapa (o verso é alumínio)
    for (const s of [-1, 1]) { lote.caixa(0x7d848b, 0.07, topo - 0.03, 0.07, s * px, (topo - 0.03) / 2, -0.066); lote.caixa(0x7d848b, 0.3, 0.05, 0.3, s * px, 0.025, -0.066); }
    lote.malha(grupo, pintado());
    U.malha(grupo, new T.PlaneGeometry(largura, alt), U.mat(0xffffff, { map: tex, roughness: 0.55 }), 0, o.altura, 0);
    return { grupo, largura };
  };

  // Torno: gira um perfil [[raio, y], ...] em volta de Y, com as quinas vivas. O perfil anda no sentido
  // anti-horário (sobe por fora, desce por dentro) para as faces olharem para fora da peça.
  Lote.prototype.torno = function (cor, pts, n, x, y, z) {
    cor3.set(cor); x = x || 0; y = y || 0; z = z || 0;
    for (let s = 0; s + 1 < pts.length; s++) {
      const r0 = pts[s][0], y0 = pts[s][1], r1 = pts[s + 1][0], y1 = pts[s + 1][1], c = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / c, ny = -(r1 - r0) / c;
      for (let k = 0; k < n; k++) {
        const base = this.p.length / 3;
        for (const [r, yy, kk, vv] of [[r0, y0, k, 0], [r1, y1, k, 1], [r1, y1, k + 1, 1], [r0, y0, k + 1, 0]]) {
          const a = kk / n * 2 * PI, ca = Math.cos(a), sa = Math.sin(a);
          this.p.push(x + r * ca, y + yy, z + r * sa); this.n.push(nr * ca, ny, nr * sa); this.u.push(kk / n * this.su, vv * this.sv); this.c.push(cor3.r, cor3.g, cor3.b);
        }
        this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
    return this;
  };
  // uma peça posta em volta do eixo: x para fora (raio r, ângulo a), com inclinação rz
  Lote.prototype.radial = function (cor, l, alt, p, r, y, a, rz) { return this.caixa(cor, l, alt, p, r * Math.cos(a), y, r * Math.sin(a), 0, -a, rz || 0); };

  // ---------- a mesa de lançamento ----------
  E.mesaDeLancamento = function () {
    const grupo = new T.Group(), lc = new Lote(), lp = new Lote(), lf = new Lote();
    // o anel em que o foguete assenta: furo de 1,45 para as chamas, topo em 2,4
    lc.rep(10, 1).torno(0xc4c1b8, [[2.9, 1.62], [3.0, 1.72], [3.0, 2.2]], 48).torno(0x8c8f93, [[3.0, 2.4], [1.45, 2.4]], 48).torno(0x55524d, [[1.45, 2.4], [1.45, 1.62], [2.9, 1.62]], 48);
    lf.rep(94, 1).torno(0xffffff, [[3.0, 2.2], [3.0, 2.4]], 48);             // a borda de segurança
    // as 4 pernas maciças, nas diagonais (a vala das chamas passa entre as duas do norte)
    const perna = new T.CylinderGeometry(0.9 * Math.SQRT1_2, 1.1 * Math.SQRT1_2, 1.62, 4);
    for (let k = 0; k < 4; k++) {
      const a = PI / 4 + k * PI / 2, cx = 1.62 * Math.sign(Math.cos(a)), cz = 1.62 * Math.sign(Math.sin(a));
      lc.rep(1.2, 1.6).por(perna, 0xbfbcb3, cx, 0.81, cz, 0, PI / 4, 0);
      lc.caixa(0xa9a69d, 1.5, 0.16, 1.5, cx, 0.08, cz);
      // o braço de retenção: sapata, garra inclinada até a saia do foguete (raio 1,7) e o cilindro que a solta
      lp.radial(0x3c4046, 0.95, 0.3, 0.62, 2.32, 2.55, a).radial(0x4a4f56, 0.34, 0.5, 0.5, 2.55, 2.9, a);
      lp.radial(0xd8a81e, 0.9, 0.22, 0.4, 2.16, 3.05, a, -0.42).radial(0x2a2c30, 0.14, 0.34, 0.46, 1.8, 3.02, a);
      lp.barra(0xb9bec4, 2.74 * Math.cos(a), 2.75, 2.74 * Math.sin(a), 2.3 * Math.cos(a), 3.1, 2.3 * Math.sin(a), 0.11, 10);
      lp.barra(0x6e747b, 3.08 * Math.cos(a), 0, 3.08 * Math.sin(a), 3.08 * Math.cos(a), 1.5, 3.08 * Math.sin(a), 0.09, 8);   // a subida da água
    }
    lp.por(new T.TorusGeometry(3.08, 0.05, 6, 48), 0x6e747b, 0, 1.5, 0, PI / 2);                       // o anel do dilúvio de água
    for (let k = 0; k < 16; k++) { const a = k / 16 * 2 * PI + 0.2; lp.barra(0xb9bec4, 3.08 * Math.cos(a), 1.5, 3.08 * Math.sin(a), 2.96 * Math.cos(a), 1.38, 2.96 * Math.sin(a), 0.05, 6); }
    // escada de marinheiro no lado da torre (oeste) e as caixas de ligação
    for (const s of [-0.22, 0.22]) lp.caixa(0xd8a81e, 0.05, 2.5, 0.05, -3.06, 1.25, s);
    for (let k = 0; k < 8; k++) lp.caixa(0xd8a81e, 0.04, 0.04, 0.44, -3.06, 0.3 + k * 0.3, 0);
    lp.caixa(0x70767d, 0.5, 0.7, 0.3, 0, 0.9, 3.0).caixa(0xd8a81e, 0.3, 0.2, 0.05, 0, 1.0, 3.16);
    // o defletor: a cunha que joga as chamas para o norte (-Z), e a vala rasa de 12 m
    const cunha = new T.Shape(); cunha.moveTo(0, 0); cunha.lineTo(3.7, 0); cunha.lineTo(3.7, 1.3); cunha.lineTo(3.2, 1.3); cunha.lineTo(0, 0.06);
    lc.rep(0.5, 0.5).por(new T.ExtrudeGeometry(cunha, { depth: 2.1, bevelEnabled: false }), 0x47443f, 1.05, 0.02, -2.4, 0, -PI / 2, 0);
    lc.rep(1.5, 6).caixa(0x4b4843, 2.9, 0.06, 12, 0, 0.03, -8.3);
    for (const s of [-1, 1]) lc.rep(6, 0.3).caixa(0xb3b0a7, 0.32, 0.55, 12, s * 1.61, 0.275, -8.3);
    lc.rep(1.5, 0.5).caixa(0x5a5752, 3.54, 0.1, 1.5, 0, 0.42, -14.6, 0.6).caixa(0xb3b0a7, 3.54, 0.55, 0.3, 0, 0.275, -14.45 - 0.75);
    lc.malha(grupo, concreto()); lp.malha(grupo, pintado()); lf.malha(grupo, faixas());
    return { grupo, altura: 2.4, raio: 3.0 };
  };

  // ---------- o berço de uma peça no pátio ----------
  E.suporteDePeca = function (raio, altura) {
    raio = raio || 1.7; altura = altura || 1.4;
    const grupo = new T.Group(), lp = new Lote(), lf = new Lote(), ri = raio - 0.13, re = raio + 0.22, e = 0.2, n = raio < 1.1 ? 4 : 6, rp = raio + 0.05;
    lp.torno(0xe0b422, [[re, altura], [ri, altura]], 32).torno(0x2a2c30, [[ri, altura], [ri, altura - e], [re, altura - e]], 32);
    lf.rep(Math.round(2 * PI * re / e), 1).torno(0xffffff, [[re, altura - e], [re, altura]], 32);
    for (let k = 0; k < n; k++) {
      const a = (k + 0.5) / n * 2 * PI, x = Math.cos(a), z = Math.sin(a), pe = rp + 0.14;
      lp.barra(0xe0b422, pe * x, 0.05, pe * z, rp * x, altura - e, rp * z, 0.13);                       // a perna, um pouco aberta
      lp.radial(0x2a2c30, 0.34, 0.05, 0.34, pe, 0.025, a);
      // as mãos-francesas da perna ao anel: curtas, para não cruzarem o miolo, onde pendem as tubeiras da peça
      for (const s of [-1, 1]) { const c = a + s * 0.32, ym = altura * 0.42, rm = pe + (rp - pe) * ym / (altura - e); lp.barra(0x2a2c30, rm * x, ym, rm * z, rp * Math.cos(c), altura - e, rp * Math.sin(c), 0.05); }
      lp.radial(0x2a2c30, 0.08, 0.26, 0.3, raio + 0.17, altura + 0.1, a, -0.25);                       // a guia que centra a peça (por fora dela)
    }
    lp.malha(grupo, pintado()); lf.malha(grupo, faixas());
    return { grupo, altura };
  };

  // ---------- a torre de lançamento ----------
  const metalInst = preguica(() => U.mat(0xffffff, { roughness: 0.62, metalness: 0.1 }));   // a cor vem de cada instância
  // as barras como InstancedMesh colorido: cada barra pode ter a sua cor (b[8]) ou a padrão
  Barras.prototype.colorida = function (pai, corPadrao) {
    const im = this.malha(pai, metalInst());
    this.l.forEach((b, k) => im.setColorAt(k, cor3.set(b[8] === undefined ? corPadrao : b[8])));
    return im;
  };
  E.torre = function () {
    const grupo = new T.Group(), B = new Barras(), lp = new Lote(), lg = new Lote(), H = 38, M = 2.2, EMB = 31.5, GALV = 0x9da3a9, AM = 0xe9b820;
    const andares = [3.5, 7.5, 11.5, 15.5, 19.5, 23.5, 27.5, 31.5, 35.5], niveis = [0].concat(andares, [H]), pisos = andares.concat([H]);
    const cantos = [[-M, M], [M, M], [M, -M], [-M, -M]];             // faces: 0 sul, 1 leste, 2 norte, 3 oeste
    const farol = U.mat(0x5a1512, { emissive: 0xff1a0a, emissiveIntensity: 0, roughness: 0.4 }), lente = U.mat(0xc9ced2, { emissive: 0xfff1cf, emissiveIntensity: 0, roughness: 0.3 });
    const lf = new Lote(), ll = new Lote();                          // os faróis vermelhos e as lentes dos refletores
    for (const [x, z] of cantos) { B.por(x, 0, z, x, H + 1.1, z, 0.36); lp.caixa(0xb9b6ad, 0.95, 0.3, 0.95, x, 0.15, z); lf.cil(0xffffff, 0.13, 0.26, x, H + 1.23, z); }
    // guarda-corpo: corrimão, barra do meio e montantes
    const corr = (x0, z0, x1, z1, y, cor) => {
      B.por(x0, y + 1.05, z0, x1, y + 1.05, z1, 0.06, 0.06, cor).por(x0, y + 0.55, z0, x1, y + 0.55, z1, 0.04, 0.04, cor);
      const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.1));
      for (let j = 0; j <= n; j++) { const x = x0 + (x1 - x0) * j / n, z = z0 + (z1 - z0) * j / n; B.por(x, y, z, x, y + 1.05, z, 0.05, 0.05, cor); }
    };
    const piso = (x0, x1, z0, z1, y, l) => (l || lg).rep((x1 - x0) / 0.13, (z1 - z0) / 0.13).por(PLANO, 0xa9afb5, (x0 + x1) / 2, y, (z0 + z1) / 2, -PI / 2, 0, 0, x1 - x0, z1 - z0, 1);
    // um lance da escada: degraus, as duas longarinas e os corrimãos
    const lance = (x, z0, y0, z1, y1) => {
      const n = Math.max(4, Math.round((y1 - y0) / 0.21));
      for (let j = 1; j <= n; j++) { const z = z0 + (z1 - z0) * (j - 0.5) / n, y = y0 + (y1 - y0) * j / n - 0.02; B.por(x - 0.33, y, z, x + 0.33, y, z, 0.04, Math.abs(z1 - z0) / n * 0.92, GALV); }
      for (const s of [-0.35, 0.35]) {
        B.por(x + s, y0 - 0.12, z0, x + s, y1 - 0.12, z1, 0.04, 0.2).por(x + s, y0 + 0.95, z0, x + s, y1 + 0.95, z1, 0.045);
        for (const f of [0, 0.5, 1]) { const z = z0 + (z1 - z0) * f, y = y0 + (y1 - y0) * f; B.por(x + s, y, z, x + s, y + 0.95, z, 0.04); }
      }
    };
    niveis.forEach((y0, i) => {
      const y1 = niveis[i + 1];
      for (let k = 0; k < 4; k++) {
        const a = cantos[k], b = cantos[(k + 1) % 4];
        if (i) B.por(a[0], y0 - 0.11, a[1], b[0], y0 - 0.11, b[1], 0.22);                               // a viga do andar
        if (y1 === undefined) continue;
        // no andar de embarque as faces sul e leste ficam livres até 2 m (o robô passa por elas): o X vai só em cima
        const ya = (y0 === EMB && k < 2) ? y0 + 2.05 : y0;
        if (ya > y0) B.por(a[0], ya, a[1], b[0], ya, b[1], 0.16);
        B.por(a[0], ya, a[1], b[0], y1 - 0.22, b[1], 0.12).por(b[0], ya, b[1], a[0], y1 - 0.22, a[1], 0.12);
      }
      if (y1 === undefined) return;
      const ym = (y0 + y1) / 2;                                      // a escada em ziguezague, na faixa oeste
      lance(-1.72, 1.5, y0, -1.5, ym); lance(-1.0, -1.5, ym, 1.5, y1);
      piso(-M, -0.65, -M, -1.5, ym); corr(-0.65, -1.5, -0.65, 1.5, y1);
    });
    for (const y of pisos) {
      piso(-0.65, M, -M, M, y + 0.01); piso(-M, -0.65, 1.5, M, y + 0.01); piso(-M, -0.65, -M, -1.5, y + 0.01);
      for (let k = 0; k < 4; k++) {
        const a = cantos[k], b = cantos[(k + 1) % 4];
        if (y === EMB && k === 0) { corr(-M, M, -0.8, M, y); corr(0.8, M, M, M, y); }                   // o vão da cabine
        else if (y === EMB && k === 1) { corr(M, M, M, 0.7, y); corr(M, -0.7, M, -M, y); }              // o vão da passarela
        else corr(a[0], a[1], b[0], b[1], y);
      }
    }
    piso(-0.8, 0.8, M, 2.3, EMB + 0.01);                             // a soleira entre a torre e a cabine
    for (const s of [-0.8, 0.8]) B.por(s, EMB, M, s, EMB + 2.05, M, 0.08, 0.08, AM);                    // o marco do vão da cabine
    // tubulações que sobem pela face norte e dobram até a dobradiça de cada braço
    const NB = [6, 12, 19.5, 26.5], tubos = [[-1.35, 0xe9ebed, 0.2], [-0.95, 0xa8aeb4, 0.2], [-0.6, 0xd9a520, 0.12]];
    tubos.forEach(([x, cor, d], j) => {
      const z = -2.52;
      lp.barra(cor, x, 0.35, z, x, NB[3] - 0.3 - j * 0.16, z, d, 10).barra(cor, x, 0.35, z, x, 0.35, -4.2, d, 10);
      NB.forEach(y => { const yy = y - 0.3 - j * 0.16, zz = z - 0.02 - j * 0.02; lp.barra(cor, x, yy, zz, 2.5 + j * 0.14, yy, zz, d * 0.8, 8).barra(cor, 2.5 + j * 0.14, yy, zz, 2.5 + j * 0.14, yy, -1.3, d * 0.8, 8); });
    });
    lp.caixa(0x6a7077, 1.5, 0.9, 0.7, -0.95, 0.5, -4.2).caixa(0x2f3236, 0.5, 35.4, 0.07, 1.1, 17.8, -2.44);  // o coletor no pé e a calha dos cabos
    for (const y of pisos) lp.caixa(0x2f3236, 1.3, 0.1, 0.34, -0.97, y - 0.5, -2.5);                   // as braçadeiras
    // o elevador de cremalheira na face sul: os dois mastros, as amarrações e a casa de máquinas
    for (const s of [-0.95, 0.95]) {
      B.por(s, 0, 3.05, s, 35.6, 3.05, 0.14, 0.14, 0x4a5058);
      for (const y of pisos) if (y < H) B.por(s, y - 0.11, M, s, y - 0.11, 3.05, 0.09, 0.09, 0x4a5058).por(s, y - 0.11, 3.05, s * 2.3, y - 0.11, M, 0.07, 0.07, 0x4a5058);
    }
    B.por(-1.02, 35.5, 3.05, 1.02, 35.5, 3.05, 0.18, 0.18, 0x4a5058);
    lp.caixa(0x22252a, 0.05, 35.4, 0.07, 0.86, 17.8, 3.05).caixa(0x5d646c, 1.0, 0.6, 0.8, 0, 35.9, 3.05).caixa(AM, 1.02, 0.1, 0.82, 0, 36.25, 3.05);
    // o pórtico da entrada, no chão, com o botão de chamada no poste da direita, a 1,1 m
    for (const s of [-1.04, 1.04]) lp.caixa(AM, 0.1, 3.05, 0.1, s, 1.525, 4.0);
    lp.caixa(AM, 2.18, 0.1, 0.1, 0, 3.0, 4.0).caixa(0x2a2c30, 0.12, 0.06, 0.2, 1.2, 1.1, 4.0);
    lp.por(U.caixaSuave(0.36, 0.46, 0.16, 0.03), AM, 1.38, 1.1, 4.02).cil(0x17181b, 0.11, 0.03, 1.38, 1.07, 4.11, PI / 2, 0, 0, 20);
    letreiro(grupo, 'ELEVADOR', 2.0, 0.5, 0, 2.68, 4.06, { fundo: '#f2c230' });
    letreiro(grupo, 'CHAMAR', 0.5, 0.17, 1.38, 1.5, 4.03, { px: 256, fundo: '#ffffff', letra: '#c7362b' });
    const botao = U.malha(grupo, new T.CylinderGeometry(0.075, 0.075, 0.05, 20), U.luminoso({ color: 0xff3524 }), 1.38, 1.07, 4.13);
    botao.rotation.x = PI / 2;
    // faróis vermelhos a meia altura e refletores virados para o foguete (leste)
    for (const [x, z] of cantos) lf.cil(0xffffff, 0.12, 0.24, x * 1.14, 19.75, z * 1.14);
    for (const y of [11.5, 23.5, 35.5]) for (const s of [-1, 1]) {
      lp.caixa(0x2a2c30, 0.3, 0.42, 0.52, M + 0.42, y + 1.55, s * 2.0, 0, 0, -0.35).barra(0x2a2c30, M, y + 1.3, s * 2.0, M + 0.36, y + 1.45, s * 2.0, 0.07);
      ll.caixa(0xffffff, 0.03, 0.34, 0.44, M + 0.57, y + 1.5, s * 2.0, 0, 0, -0.35);
    }
    // o pedestal do guindaste no convés de cima
    lp.caixa(0x4a5058, 2.6, 0.12, 3.0, 0.7, H + 0.07, 0).torno(0x3c4046, [[1.12, 0.12], [1.12, 0.5], [0.95, 0.6], [0, 0.6]], 28, 0, H, 0);
    B.colorida(grupo, C.torre); lp.malha(grupo, pintado()); lg.malha(grupo, grade());
    lf.malha(grupo, farol).userData.semSombra = true; ll.malha(grupo, lente).userData.semSombra = true;
    const Z = C.torre;

    // a cabine do elevador: vazada de sul a norte (entra-se pelo sul no chão e sai-se pelo norte lá em cima)
    const elevador = new T.Group(), le = new Lote(), lt = new Lote();
    elevador.position.set(0, 0, 3.05);
    le.caixa(0x4d5259, 1.5, 0.05, 1.5, 0, 0.015, 0).caixa(AM, 1.56, 0.07, 1.56, 0, 2.3, 0).caixa(0x5d646c, 0.5, 0.3, 0.42, 0.42, 2.48, 0);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) le.caixa(AM, 0.08, 2.3, 0.08, sx * 0.71, 1.15, sz * 0.71);
      le.caixa(AM, 0.06, 0.06, 1.42, sx * 0.71, 1.05, 0).caixa(AM, 0.05, 0.14, 1.42, sx * 0.71, 0.11, 0).caixa(AM, 0.06, 0.1, 1.42, sx * 0.71, 2.2, 0);
      le.caixa(0x17181b, 1.42, 0.12, 0.06, 0, 2.2, sx * 0.71);
      lt.rep(13, 21).por(PLANO, 0xd4d8db, sx * 0.72, 1.16, 0, 0, PI / 2, 0, 1.36, 2.1, 1);
    }
    le.malha(elevador, pintado()); lt.malha(elevador, tela()).userData.semSombra = true;
    grupo.add(elevador);

    // o braço de acesso: passarela de 1,4 m com guarda-corpo, tirantes e a sala branca na ponta.
    // Origem na dobradiça (2,2; 31,5; -0,7): aqui x vai de 0 a 5,2 e a passarela fica entre z = 0 e z = 1,4.
    const acesso = new T.Group(), la = new Lote(), lga = new Lote(), W = 0xf3f3ee;
    acesso.position.set(M, EMB, -0.7);
    piso(0, 3.45, 0, 1.4, 0.012, lga);
    for (const z of [0, 1.4]) {
      la.barra(Z, 0, -0.07, z, 5.2, -0.07, z, 0.12).barra(Z, 0, -0.95, z, 5.2, -0.4, z, 0.1);
      for (let j = 0; j <= 6; j++) { const x = j * 0.86, yb = -0.95 + 0.55 * x / 5.2; la.barra(Z, x, -0.07, z, x, yb, z, 0.07); if (j < 6) la.barra(Z, x, yb, z, x + 0.86, -0.07, z, 0.06); }
      la.barra(AM, 0, 1.0, z, 3.4, 1.0, z, 0.06).barra(AM, 0, 0.5, z, 3.4, 0.5, z, 0.04).caixa(AM, 3.4, 0.12, 0.03, 1.7, 0.08, z);
      for (let j = 0; j <= 4; j++) la.caixa(AM, 0.05, 1.0, 0.05, 0.04 + j * 0.83, 0.5, z);
      la.barra(0x8d949c, 0.03, 3.9, z, 3.45, 2.26, z, 0.05, 6);                                         // os tirantes
    }
    for (let j = 0; j <= 6; j++) { const x = j * 0.86, yb = -0.95 + 0.55 * x / 5.2; la.barra(Z, x, -0.07, 0, x, -0.07, 1.4, 0.07).barra(Z, x, yb, 0, x, yb, 1.4, 0.06); }
    la.cil(0x3c4046, 0.09, 2.3, 0, 0.1, -0.03);
    la.caixa(W, 1.8, 0.06, 1.8, 4.3, -0.018, 0.7).caixa(W, 1.8, 0.06, 1.8, 4.3, 2.17, 0.7);            // a sala branca: piso e teto,
    for (const s of [-1, 1]) {
      la.caixa(W, 1.8, 2.2, 0.06, 4.3, 1.1, 0.7 + s * 0.87).caixa(0x2b3a4a, 0.7, 0.5, 0.02, 4.3, 1.4, 0.7 + s * 0.905);   // paredes com janela,
      la.caixa(W, 0.06, 2.2, 0.3, 3.43, 1.1, 0.7 + s * 0.75).caixa(0x2a2c30, 0.09, 2.2, 0.09, 5.2, 1.1, 0.7 + s * 0.86);  // a porta de 1,2 m e a vedação
      la.caixa(Z, 1.8, 0.12, 0.03, 4.3, 0.9, 0.7 + s * 0.905);
    }
    la.caixa(W, 0.06, 0.3, 1.2, 3.43, 2.05, 0.7).caixa(0x2a2c30, 0.09, 0.09, 1.8, 5.2, 2.16, 0.7);
    letreiro(acesso, 'SALA BRANCA', 1.16, 0.24, 3.395, 2.05, 0.7, { px: 512, ry: -PI / 2, fundo: '#ffffff', letra: '#c7362b' });
    la.malha(acesso, pintado()); lga.malha(acesso, grade());
    grupo.add(acesso);

    // os 4 braços umbilicais: treliça que afina até o foguete, mangueiras por cima e a placa de engate na ponta.
    // Origem na dobradiça (2,2; y; -1,2); o braço corre centrado em z = 1,2 daqui (o eixo do foguete).
    const bracos = NB.map(y => {
      const g = new T.Group(), l = new Lote(), L = (y > 20.8 ? 5.0 : 4.6) - 0.1, zc = 1.2, x0 = 0.14, x1 = L - 0.18, n = 5;
      const sec = f => [0.62 - 0.24 * f, 0.5 - 0.2 * f];           // meia largura e meia altura (f = 0 na raiz, 1 na ponta)
      g.position.set(M, y, -1.2);
      for (const sz of [-1, 1]) for (const sy of [-1, 1]) { const a = sec(0), b = sec(1); l.barra(Z, x0, sy * a[1], zc + sz * a[0], x1, sy * b[1], zc + sz * b[0], 0.1); }
      for (let j = 0; j <= n; j++) {
        const f = j / n, x = x0 + (x1 - x0) * f, [w, h] = sec(f);
        l.barra(Z, x, -h, zc - w, x, h, zc - w, 0.06).barra(Z, x, -h, zc + w, x, h, zc + w, 0.06).barra(Z, x, h, zc - w, x, h, zc + w, 0.06).barra(Z, x, -h, zc - w, x, -h, zc + w, 0.06);
        if (j < n) {
          const xb = x0 + (x1 - x0) * (j + 1) / n, [w2, h2] = sec((j + 1) / n), s = j % 2 ? 1 : -1;
          l.barra(Z, x, -s * h, zc - w, xb, s * h2, zc - w2, 0.05).barra(Z, x, -s * h, zc + w, xb, s * h2, zc + w2, 0.05).barra(Z, x, h, zc - s * w, xb, h2, zc + s * w2, 0.05);
        }
      }
      l.cil(0x3c4046, 0.1, 1.5, 0, 0, 0, 0, 0, 0, 10);                                                  // a dobradiça e as orelhas
      for (const sy of [-0.5, 0.5]) l.barra(Z, 0, sy, 0, x0, sy, zc - 0.62, 0.11).barra(Z, 0, sy, 0, x0 + 1.1, sy * 0.9, zc - 0.56, 0.08);
      l.caixa(0xb9bec4, 0.1, 0.66, 0.7, L - 0.05, 0, zc).caixa(0x2a2c30, 0.06, 0.2, 0.2, L - 0.02, 0.12, zc - 0.18).caixa(0x2a2c30, 0.06, 0.2, 0.2, L - 0.02, -0.1, zc + 0.16);
      [[-0.24, 0x1d1f23], [0, 0xe9ebed], [0.24, 0x1d1f23]].forEach(([dz, cor]) => {                      // as mangueiras
        const z = zc + dz, c = new T.CatmullRomCurve3([[0.05, 0.58, z - 0.3], [L * 0.3, 0.5, z], [L * 0.7, 0.4, z], [L - 0.5, 0.36, z], [L - 0.22, 0.24, z], [L - 0.1, 0.05, z]].map(p => new T.Vector3(p[0], p[1] + 0.07, p[2])));
        l.porM(new T.TubeGeometry(c, 14, 0.055, 6), cor, m4.identity());
      });
      l.malha(g, pintado()); grupo.add(g);
      return g;
    });

    // o guindaste martelo: gira em (0; 38,6; 0); a lança (14 m) aponta para +X e a contra-lança (5 m) leva o contrapeso
    const giro = new T.Group(), gi = new Lote(), gf = new Lote(), YL = 1.9, HL = 1.3, WL = 0.55, topo = x => YL + (x <= 10 ? HL : HL - (x - 10) / 4 * (HL - 0.45));
    giro.position.set(0, H + 0.6, 0);
    gi.torno(0x3c4046, [[1.05, 0], [1.05, 0.22], [0.8, 0.34], [0, 0.34]], 24).caixa(AM, 1.3, 1.6, 1.3, 0, 1.1, 0);
    for (const s of [-WL, WL]) gi.barra(AM, -5, YL, s, 14, YL, s, 0.15);
    for (let j = 0; j <= 19; j++) {
      const x = -5 + j, yt = topo(x);
      gi.barra(AM, x, YL, -WL, x, yt, -WL, 0.07).barra(AM, x, YL, WL, x, yt, WL, 0.07).barra(AM, x, yt, -WL, x, yt, WL, 0.07).barra(AM, x, YL, -WL, x, YL, WL, 0.07);
      if (j < 19) {
        const yb = topo(x + 1), s = j % 2 ? 1 : -1;
        for (const z of [-WL, WL]) gi.barra(AM, x, yt, z, x + 1, yb, z, 0.13).barra(AM, x, s > 0 ? YL : yt, z, x + 1, s > 0 ? yb : YL, z, 0.06);
        gi.barra(AM, x, yt, -s * WL, x + 1, yb, s * WL, 0.05);
      }
    }
    for (let k = 0; k < 4; k++) gi.caixa(k % 2 ? 0x7d7f82 : 0x94969a, 0.3, 1.5, 1.5, -4.75 + k * 0.34, 1.75, 0);                 // o contrapeso em lajes
    gi.caixa(0xdfe2e4, 1.9, 0.95, 1.0, -2.3, YL + HL + 0.5, 0).caixa(0x3c4046, 2.0, 0.07, 1.1, -2.3, YL + HL + 1.0, 0).caixa(0x2a2c30, 0.02, 0.7, 0.4, -1.34, YL + HL + 0.42, 0);   // a casa do guincho
    // a cabine do operador, ao lado da lança (o vidro é só uma cor escura e lisa, para não custar outra chamada)
    gi.por(U.caixaSuave(1.3, 1.5, 1.2, 0.05), 0xf1f1ec, 1.3, 1.25, 1.26).caixa(AM, 1.4, 0.08, 1.3, 1.3, 2.02, 1.26);
    gi.caixa(0x24384c, 0.02, 0.75, 0.96, 1.955, 1.45, 1.26).caixa(0x24384c, 0.9, 0.7, 0.02, 1.35, 1.45, 1.865).caixa(0x24384c, 0.02, 0.4, 0.96, 1.955, 0.82, 1.26);
    // a cabeça com os tirantes e o para-raios no topo
    const AP = YL + HL + 2.4;
    for (const [x, z] of [[-0.55, -WL], [0.55, -WL], [0.55, WL], [-0.55, WL]]) gi.barra(AM, x, YL + HL, z, 0, AP, 0, 0.1);
    for (const z of [-WL, WL]) gi.barra(0x4a5058, 0, AP, 0, 9, YL + HL, z, 0.05, 6).barra(0x4a5058, 0, AP, 0, -4.6, YL + HL, z, 0.05, 6);
    gi.barra(0xb9bec4, 0, AP, 0, 0, AP + 4.6, 0, 0.07, 6).barra(0xb9bec4, 0, AP + 4.6, 0, 0, AP + 5.6, 0, 0.025, 6);
    gf.cil(0xffffff, 0.12, 0.22, 0, AP + 0.25, 0.22).cil(0xffffff, 0.11, 0.2, 14, topo(14) + 0.17, 0).cil(0xffffff, 0.11, 0.2, -5, YL + HL + 0.17, 0);
    gi.malha(giro, pintado()); gf.malha(giro, farol).userData.semSombra = true;
    const carrinho = new T.Group(), ca = new Lote(), cb = new Lote(), gh = new Lote(), gancho = new T.Group();
    ca.caixa(0x3c4046, 0.9, 0.26, 0.9, 0, YL - 0.3, 0).cil(0x22252a, 0.15, 0.3, 0, YL - 0.4, 0, PI / 2, 0, 0, 14);
    for (const s of [-1, 1]) { ca.caixa(AM, 0.9, 0.5, 0.05, 0, YL - 0.12, s * 0.66); for (const x of [-0.3, 0.3]) ca.cil(0x22252a, 0.09, 0.08, x, YL + 0.16, s * 0.6, PI / 2, 0, 0, 10); }
    ca.malha(carrinho, pintado());
    for (const s of [-0.07, 0.07]) cb.cil(0x22252a, 0.018, 1, s, -0.5, 0, 0, 0, 0, 6);
    const cabo = cb.malha(carrinho, pintado(), 0, YL - 0.48, 0);
    // o moitão com o gancho: a origem é o fundo do gancho, onde a carga pendura
    gh.por(U.caixaSuave(0.44, 0.5, 0.26, 0.05), AM, 0, 0.62, 0).cil(0x22252a, 0.17, 0.3, 0, 0.66, 0, PI / 2, 0, 0, 14).cil(0x8d949c, 0.04, 0.2, 0, 0.3, 0, 0, 0, 0, 8);
    gh.por(new T.TorusGeometry(0.13, 0.04, 8, 14, PI * 1.5), 0x8d949c, 0, 0.09, 0, 0, 0, PI / 2).caixa(0x17181b, 0.45, 0.08, 0.27, 0, 0.5, 0);
    gh.malha(gancho, pintado());
    carrinho.add(gancho); giro.add(carrinho); grupo.add(giro);
    function por(angulo, raio, descida) {
      giro.rotation.y = angulo || 0;
      carrinho.position.x = Math.min(13.5, Math.max(3, raio === undefined ? 9 : raio));
      const d = Math.max(0, descida || 0);
      gancho.position.y = 0.5 - d; cabo.scale.y = YL - 0.48 - (0.5 - d + 0.87);                           // o cabo estica do carrinho ao moitão
    }
    por(0, 9, 0);
    function luzes(ligadas) {
      farol.emissiveIntensity = ligadas ? 3 : 0; farol.color.set(ligadas ? 0xff3020 : 0x5a1512);
      lente.emissiveIntensity = ligadas ? 2.4 : 0;
    }
    return { grupo, altura: H, elevador, bracos, acesso, guindaste: { giro, carrinho, cabo, gancho, alturaDaLanca: H + 0.6 + 0.5, por }, luzes };
  };

  // ---------- os prédios ----------
  const texZinco = preguica(() => {                                 // chapa ondulada: 4 ondas por ladrilho (0,4 m)
    const t = U.textura(64, 64, (g, l) => { const gr = g.createLinearGradient(0, 0, l, 0); for (let k = 0; k <= 8; k++) gr.addColorStop(k / 8, k % 2 ? '#ffffff' : '#aeb3b8'); g.fillStyle = gr; g.fillRect(0, 0, l, l); });
    t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  });
  const zinco = preguica(() => U.mat(0xffffff, { vertexColors: true, map: texZinco(), roughness: 0.45, metalness: 0.3 }));
  const ESF = new T.SphereGeometry(0.5, 16, 12), ESF8 = new T.SphereGeometry(0.5, 8, 6), CALOTA = new T.SphereGeometry(0.5, 16, 6);
  const lampada = cor => U.mat(0x2a2a2a, { emissive: cor, emissiveIntensity: 0, roughness: 0.35 });
  // um isolador de louça: discos empilhados, feitos no torno
  const isolador = (lote, x, y, z, n, r) => { const pts = []; for (let k = 0; k < n; k++) pts.push([r * 0.45, k * 0.14], [r, k * 0.14 + 0.03], [r, k * 0.14 + 0.08]); pts.push([r * 0.45, n * 0.14], [0, n * 0.14]); return lote.torno(0x7a3b22, pts, 10, x, y, z); };

  E.casaDeForca = function () {
    const grupo = new T.Group(), lc = new Lote(), lp = new Lote(), lf = new Lote(), lt = new Lote();
    // a casa (x de -3 a 1) e o pátio do transformador (x de 1 a 3), debaixo da mesma laje; topo em 3,4
    lc.rep(2, 1.6).caixa(0xd2cfc6, 4.0, 3.2, 5.0, -1.0, 1.6, 0).rep(3, 0.2).caixa(0xa5a299, 4.08, 0.35, 5.08, -1.0, 0.175, 0);
    lc.rep(3, 2.5).caixa(0xbdbab1, 6.4, 0.2, 5.4, 0, 3.3, 0).rep(1, 2.5).caixa(0x9f9c93, 2.0, 0.1, 5.0, 2.0, 0.05, 0);
    for (const z of [-2.32, 2.32]) lc.rep(0.2, 1.6).caixa(0xd2cfc6, 0.3, 3.2, 0.3, 2.85, 1.6, z);
    lf.rep(16, 1).caixa(0xffffff, 4.0, 0.25, 0.03, -1.0, 2.95, 2.505);                                  // a faixa de perigo no alto da frente
    // a porta de aço
    lp.caixa(0x3f5a4c, 0.95, 2.05, 0.06, -2.1, 1.025, 2.52).caixa(0x2a2c30, 1.07, 2.13, 0.04, -2.1, 1.065, 2.505).caixa(0xb9bec4, 0.05, 0.16, 0.06, -1.75, 1.05, 2.57);
    // o quadro elétrico (1,0 x 1,4), com a chave-faca no meio, a 1,1 m do chão
    lp.caixa(0x7d848b, 1.0, 1.4, 0.16, 0, 1.25, 2.58).caixa(0x1d1f23, 0.86, 1.24, 0.02, 0, 1.25, 2.665);
    lp.caixa(0xc77a3a, 0.18, 0.1, 0.1, 0, 1.54, 2.72).caixa(0xc77a3a, 0.18, 0.1, 0.1, 0, 0.7, 2.72).caixa(0xc77a3a, 0.2, 0.12, 0.08, 0, 1.1, 2.71).caixa(0x3c4046, 0.6, 0.04, 0.34, 0, 1.97, 2.67);
    for (const y of [0.51, 1.99]) lf.rep(5, 0.5).caixa(0xffffff, 1.04, 0.08, 0.2, 0, y, 2.6);
    const alavanca = new T.Group(), la = new Lote();
    alavanca.position.set(0, 1.1, 2.74);
    la.caixa(0xd98a45, 0.07, 0.5, 0.03, 0, 0.25, 0).cil(0xd0342a, 0.04, 0.34, 0, 0.52, 0.02, 0, 0, PI / 2, 12).caixa(0x1d1f23, 0.05, 0.1, 0.05, 0, 0.47, 0.02);
    la.malha(alavanca, pintado()); grupo.add(alavanca);
    const vermelha = lampada(0xff2412), verde = lampada(0x2cff4a);
    U.malha(grupo, ESF, vermelha, -0.28, 1.76, 2.69).scale.setScalar(0.15); U.malha(grupo, ESF, verde, 0.28, 1.76, 2.69).scale.setScalar(0.15);
    letreiro(grupo, 'CHAVE GERAL', 1.0, 0.24, 0, 2.2, 2.51, { px: 512, fundo: '#f2c230' });
    letreiro(grupo, 'LIGA', 0.26, 0.1, 0.27, 1.54, 2.68, { px: 128, fundo: '#ffffff', borda: null });
    letreiro(grupo, 'DESLIGA', 0.26, 0.1, 0.27, 0.7, 2.68, { px: 128, fundo: '#ffffff', borda: null });
    function por(f) {                                               // 0: para baixo e para fora (desligada); 1: para cima, na garra
      f = Math.min(1, Math.max(0, f || 0));
      alavanca.rotation.x = 0.06 + (1 - f) * 2.5;
      vermelha.emissiveIntensity = f < 0.5 ? 3 : 0; vermelha.color.set(f < 0.5 ? 0xff3020 : 0x4a1512);
      verde.emissiveIntensity = f < 0.5 ? 0 : 3; verde.color.set(f < 0.5 ? 0x123f1a : 0x30ff50);
    }
    por(0);
    // a placa em cima, na frente
    lp.caixa(0x2a2c30, 5.9, 1.08, 0.08, 0, 3.96, 2.52);
    for (const x of [-2.6, 2.6]) lp.caixa(0x2a2c30, 0.1, 0.9, 0.1, x, 3.85, 2.42, -0.5);
    letreiro(grupo, 'CASA DE FORÇA', 5.8, 1.0, 0, 3.96, 2.565, { fundo: '#f2c230' });
    // o transformador: tanque com aletas, o conservador de óleo e as 3 buchas, ligadas aos isoladores da parede
    lp.caixa(0x5b6a61, 1.1, 1.5, 1.5, 2.0, 0.95, -0.3).caixa(0x4a574f, 1.2, 0.08, 1.6, 2.0, 1.74, -0.3).caixa(0x3c4046, 1.3, 0.1, 1.7, 2.0, 0.15, -0.3);
    for (let k = 0; k < 8; k++) for (const s of [-1, 1]) lp.caixa(0x52605a, 0.04, 1.1, 0.26, 1.55 + k * 0.13, 0.95, -0.3 + s * 0.88);
    lp.cil(0x5b6a61, 0.2, 1.3, 2.38, 2.12, -0.3, PI / 2, 0, 0, 12).caixa(0x4a574f, 0.08, 0.3, 0.08, 2.38, 1.9, -0.75).caixa(0x4a574f, 0.08, 0.3, 0.08, 2.38, 1.9, 0.15);
    for (let k = 0; k < 3; k++) {
      const z = -0.75 + k * 0.45;
      isolador(lp, 1.72, 1.78, z, 5, 0.11); isolador(lp, 1.02, 2.7, z, 2, 0.1);
      lp.barra(0x1d1f23, 1.72, 2.5, z, 1.14, 2.92, z, 0.025, 5).barra(0x1d1f23, 1.14, 2.92, z, 1.02, 2.95, z, 0.025, 5);
    }
    // o alambrado do pátio, com o aviso
    lt.rep(16, 20).por(PLANO, 0xc9cdd1, 1.9, 1.05, 2.32, 0, 0, 0, 1.6, 2.0, 1).rep(46, 20).por(PLANO, 0xc9cdd1, 2.86, 1.05, 0, 0, PI / 2, 0, 4.4, 2.0, 1);
    lp.caixa(0x6e747b, 1.6, 0.05, 0.05, 1.9, 2.07, 2.32).caixa(0x6e747b, 0.05, 0.05, 4.4, 2.86, 2.07, 0).caixa(0x6e747b, 0.06, 2.1, 0.06, 1.12, 1.05, 2.32);
    letreiro(grupo, 'PERIGO\nALTA TENSÃO', 1.2, 0.6, 1.95, 1.3, 2.35, { px: 512, fundo: '#f2c230' });
    // a saída da linha: um poste curto na laje, com cruzeta e isoladores
    lp.cil(0x8d949c, 0.07, 1.7, -1.0, 4.25, -1.6).caixa(0x8d949c, 1.7, 0.09, 0.09, -1.0, 4.9, -1.6);
    for (const x of [-1.75, -1.0, -0.25]) isolador(lp, x, 4.95, -1.6, 2, 0.09);
    lc.malha(grupo, concreto()); lp.malha(grupo, pintado()); lf.malha(grupo, faixas()); lt.malha(grupo, tela()).userData.semSombra = true;
    return { grupo, largura: 6, fundo: 5, chave: { alavanca, por } };
  };

  E.oficina = function () {
    const grupo = new T.Group(), lz = new Lote(), lp = new Lote(), lc = new Lote(), lf = new Lote(), AM = 0xe9b820, PAR = 0xb4c4ce, r = U.aleatorio(907);
    const yt = z => 3.45 + z * 0.9 / 7;                             // o telhado de meia-água: alto na frente (+Z), baixo no fundo
    lc.rep(3, 2.4).caixa(0xa9a69d, 9, 0.04, 7, 0, 0, 0);
    // paredes de chapa: o fundo e as duas laterais em trapézio; a frente é toda aberta
    lz.rep(22, 1).caixa(PAR, 9, 3.0, 0.08, 0, 1.5, -3.46);
    const lado = new T.Shape(); lado.moveTo(-3.5, 0); lado.lineTo(3.5, 0); lado.lineTo(3.5, 3.9); lado.lineTo(-3.5, 3.0);
    const gl = new T.ExtrudeGeometry(lado, { depth: 0.08, bevelEnabled: false });
    lz.rep(2.5, 1).por(gl, PAR, 4.5, 0, 0, 0, -PI / 2, 0).por(gl, PAR, -4.42, 0, 0, 0, -PI / 2, 0);
    lz.rep(24, 1).caixa(0xd6dbde, 9.6, 0.06, 7.76, 0, 3.5, 0, -Math.atan(0.9 / 7)).rep(22, 1).caixa(PAR, 9, 0.8, 0.08, 0, 3.5, 3.46);
    for (const z of [-3.2, -1.1, 1.1, 3.2]) lp.caixa(0x596069, 9, 0.14, 0.1, 0, yt(z) - 0.1, z);       // as terças
    for (const x of [-4.38, 4.38]) { lp.caixa(0x596069, 0.2, 3.85, 0.2, x, 1.925, 3.38); lf.rep(1, 4).caixa(0xffffff, 0.23, 0.9, 0.23, x, 0.45, 3.38); }
    for (const x of [-2.2, 2.2]) lp.caixa(0xf5f5ee, 1.7, 0.06, 0.16, x, 3.1, 0.4).caixa(0xf5f5ee, 1.7, 0.06, 0.16, x, 2.95, -2.0);   // as luminárias
    lp.caixa(0x2a2c30, 4.4, 1.1, 0.07, 0, 3.62, 3.52);
    letreiro(grupo, 'OFICINA', 4.3, 1.0, 0, 3.62, 3.56, { fundo: '#1d3f8f', letra: '#ffffff' });
    // a parede do fundo: o quadro de ferramentas e o armário vermelho
    const quadro = U.textura(512, 196, (g, l, a) => {
      const q = U.aleatorio(5); g.fillStyle = '#c9a36a'; g.fillRect(0, 0, l, a); g.fillStyle = 'rgba(60,40,20,0.4)';
      for (let y = 10; y < a; y += 16) for (let x = 10; x < l; x += 16) g.fillRect(x, y, 2, 2);
      for (let k = 0; k < 9; k++) {
        const x = 34 + k * 55, h = 70 + q() * 70; g.fillStyle = k % 3 ? '#3c4046' : '#b5302a'; g.fillRect(x - 5, 32, 10, h); g.fillStyle = '#7d848b';
        if (k % 2) { g.beginPath(); g.arc(x, 30, 15, 0, 7); g.fill(); g.fillStyle = '#c9a36a'; g.fillRect(x - 5, 10, 10, 16); } else g.fillRect(x - 19, 22, 38, 17);
      }
    });
    U.malha(grupo, new T.PlaneGeometry(3.4, 1.3), U.mat(0xffffff, { map: quadro, roughness: 0.8 }), -1.9, 1.8, -3.41);
    lp.caixa(0xb5302a, 1.3, 0.95, 0.55, -3.6, 0.5, -3.1).caixa(0x8a221d, 1.34, 0.05, 0.59, -3.6, 1.0, -3.1);
    for (let k = 0; k < 4; k++) lp.caixa(0x2a2c30, 1.1, 0.02, 0.02, -3.6, 0.2 + k * 0.2, -2.82).caixa(0xb9bec4, 0.3, 0.03, 0.03, -3.6, 0.28 + k * 0.2, -2.81);
    lp.cil(0x2c5f9e, 0.29, 0.88, -4.05, 0.46, -1.7, 0, 0, 0, 16).cil(0xd9a520, 0.29, 0.88, -4.05, 0.46, -1.0, 0, 0, 0, 16);   // tambores
    // as prateleiras na parede da direita, com caixas
    for (const z of [-3.25, -1.85, -0.45]) for (const x of [3.9, 4.36]) lp.caixa(0x596069, 0.05, 2.4, 0.05, x, 1.2, z);
    for (let k = 0; k < 4; k++) {
      const y = 0.3 + k * 0.62; lp.caixa(0x8d949c, 0.52, 0.04, 2.86, 4.13, y, -1.85);
      for (let z = -3.1; z < -0.7;) { const w = 0.3 + r() * 0.4, h = 0.2 + r() * 0.3; lp.caixa([0x9b6a3c, 0x2c5f9e, 0xb5302a, 0x6f8a4a, 0xc9a36a, 0x596069][r() * 6 | 0], 0.4, h, w, 4.13, y + 0.02 + h / 2, z + w / 2); z += w + 0.08 + r() * 0.2; }
    }
    // o motor de foguete no cavalete: a tubeira em sino, a câmara, a turbobomba dourada
    const ex = 1.9, ez = -2.0;
    lp.torno(0x70767d, [[0.44, 0], [0.4, 0.22], [0.3, 0.48], [0.18, 0.72], [0.14, 0.82]], 20, ex, 0.5, ez).torno(0x2a2420, [[0.13, 0.82], [0.17, 0.72], [0.29, 0.48], [0.39, 0.22], [0.43, 0]], 20, ex, 0.5, ez);
    lp.cil(0x8d949c, 0.19, 0.44, ex, 1.54, ez, 0, 0, 0, 16).cil(0x3c4046, 0.27, 0.07, ex, 1.8, ez, 0, 0, 0, 16).por(ESF, C.ouro, ex + 0.36, 1.5, ez, 0, 0, 0, 0.34, 0.34, 0.34);
    lp.barra(0xb9bec4, ex + 0.36, 1.4, ez, ex + 0.3, 0.75, ez + 0.1, 0.06, 8).barra(0xb9bec4, ex - 0.2, 1.7, ez, ex - 0.34, 0.95, ez - 0.12, 0.05, 8).por(new T.TorusGeometry(0.31, 0.03, 6, 20), 0xb9bec4, ex, 0.98, ez, PI / 2);
    const cv = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    cv.forEach(([sx, sz], k) => {
      const [nx, nz] = cv[(k + 1) % 4];
      lp.barra(AM, ex + sx * 0.75, 0.02, ez + sz * 0.75, ex + sx * 0.36, 1.84, ez + sz * 0.36, 0.08).barra(AM, ex + sx * 0.36, 1.84, ez + sz * 0.36, ex + nx * 0.36, 1.84, ez + nz * 0.36, 0.08);
      lp.barra(AM, ex + sx * 0.6, 0.75, ez + sz * 0.6, ex + nx * 0.6, 0.75, ez + nz * 0.6, 0.05);
    });
    // a bancada comprida na boca do galpão (tampo em 0,78) e as 4 posições dos objetos
    lp.caixa(0x9b6a3c, 4.0, 0.06, 0.8, 2.2, 0.75, 2.9).caixa(0x596069, 3.8, 0.04, 0.6, 2.2, 0.24, 2.9).caixa(0x596069, 3.86, 0.08, 0.04, 2.2, 0.68, 2.56).caixa(0x596069, 3.86, 0.08, 0.04, 2.2, 0.68, 3.24);
    for (const x of [0.3, 4.1]) for (const z of [2.57, 3.23]) lp.caixa(0x596069, 0.07, 0.72, 0.07, x, 0.36, z);
    lp.caixa(0x3d5a7a, 0.14, 0.14, 0.22, 0.34, 0.85, 2.72).caixa(0x8d949c, 0.2, 0.05, 0.05, 0.34, 0.9, 2.86);   // o torno de bancada, no canto
    const bancada = [0.85, 1.75, 2.65, 3.55].map(x => ({ x, y: 0.78, z: 2.9 }));
    // a vaga do rover, pintada no piso
    for (const s of [-1, 1]) lp.caixa(AM, 0.08, 0.012, 1.9, -2.2 + s * 1.3, 0.026, 1.0).caixa(AM, 2.68, 0.012, 0.08, -2.2, 0.026, 1.0 + s * 0.95);
    lc.malha(grupo, concreto()); lz.malha(grupo, zinco()); lp.malha(grupo, pintado()); lf.malha(grupo, faixas());
    return { grupo, largura: 9, fundo: 7, bancada, vaga: { x: -2.2, z: 1.0 } };
  };

  // Remendo curvo com o desenho virado para +Z, para pintar letras num tanque: num cilindro deitado (eixo X;
  // u = x em metros) ou numa esfera (u = longitude em radianos); a = ângulo de elevação. u cresce com x, v com a altura.
  function remendo(R, esfera, u0, u1, a0, a1) {
    const n = 10, p = [], nm = [], uv = [], idx = [];
    for (let j = 0; j <= n; j++) for (let k = 0; k <= n; k++) {
      const u = u0 + (u1 - u0) * k / n, a = a0 + (a1 - a0) * j / n, ca = Math.cos(a), sa = Math.sin(a), nx = esfera ? Math.sin(u) * ca : 0, nz = esfera ? Math.cos(u) * ca : ca;
      p.push(esfera ? R * nx : u, R * sa, R * nz); nm.push(nx, sa, nz); uv.push(k / n, j / n);
    }
    for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) { const a = j * (n + 1) + k, c = a + n + 1; idx.push(a, a + 1, c + 1, a, c + 1, c); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nm, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); return g;
  }

  E.abastecimento = function () {
    const grupo = new T.Group(), lc = new Lote(), lp = new Lote(), lf = new Lote(), VM = 0xb5302a, AZ = 0x1d5fae, BR = 0xf4f6f7, CINZA = 0x596069;
    // a mureta de contenção em volta dos tanques
    for (const s of [-1, 1]) lc.rep(8, 0.3).caixa(0xbdbab1, 11.8, 0.3, 0.16, 0, 0.15, s > 0 ? 2.3 : -3.9).rep(4, 0.3).caixa(0xbdbab1, 0.16, 0.3, 6.2, s * 5.9, 0.15, -0.8);
    // o tanque de combustível: cilindro deitado, vermelho, sobre duas selas (à esquerda, do lado da bomba dele)
    const fx = -3.0, fy = 2.1, fz = -1.4;
    lp.cil(VM, 1.3, 4.4, fx, fy, fz, 0, 0, PI / 2, 28);
    for (const s of [-1, 1]) {
      lp.por(CALOTA, VM, fx + s * 2.2, fy, fz, 0, 0, PI / 2, 2.6, 1.0, 2.6).cil(0x2a2c30, 1.32, 0.12, fx + s * 1.3, fy, fz, 0, 0, PI / 2, 28);
      lc.rep(1, 1).caixa(0xbdbab1, 0.5, 1.3, 2.3, fx + s * 1.3, 0.65, fz);
    }
    lp.cil(CINZA, 0.3, 0.3, fx + 0.6, fy + 1.36, fz, 0, 0, 0, 14).cil(0x2a2c30, 0.36, 0.05, fx + 0.6, fy + 1.53, fz, 0, 0, 0, 14);
    U.malha(grupo, remendo(1.31, false, -1.9, 1.9, -0.08, 0.6), U.mat(0xffffff, { map: texLetreiro('COMBUSTÍVEL', 3.8 / 0.89, { fundo: '#b5302a', letra: '#ffffff' }), roughness: 0.6 }), fx, fy, fz);
    // a esfera de oxigênio líquido: branca, com geada embaixo, sobre 6 pernas (à direita)
    const ox = 2.9, oy = 3.6, oz = -0.7, R = 2.6;
    const texEsfera = U.textura(256, 128, (g, l, a) => {
      const q = U.aleatorio(33), gr = g.createLinearGradient(0, 0, 0, a); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.55, '#f6f8f9'); gr.addColorStop(0.8, '#d9e8f1'); gr.addColorStop(1, '#c5dcea');
      g.fillStyle = gr; g.fillRect(0, 0, l, a); g.fillStyle = '#1d5fae'; g.fillRect(0, a * 0.49, l, a * 0.035);
      for (let k = 0; k < 900; k++) { const y = a * (0.56 + q() * q() * 0.44); g.fillStyle = `rgba(255,255,255,${0.3 + q() * 0.6})`; g.fillRect(q() * l, y, 1 + q() * 3, 1 + q() * 4); }
    });
    U.malha(grupo, new T.SphereGeometry(R, 28, 16), U.mat(0xffffff, { map: texEsfera, roughness: 0.38 }), ox, oy, oz);
    U.malha(grupo, remendo(R + 0.012, true, -0.62, 0.62, 0.13, 0.57), U.mat(0xffffff, { map: texLetreiro('OXIGÊNIO\nLÍQUIDO', 3.0 / 1.14, { fundo: '#fbfcfc', letra: '#1d3f8f', borda: null }), roughness: 0.4 }), ox, oy, oz);
    for (let k = 0; k < 6; k++) {
      const a = (k + 0.5) / 6 * 2 * PI, b = (k + 1.5) / 6 * 2 * PI, x = ox + 2.5 * Math.cos(a), z = oz + 2.5 * Math.sin(a), x2 = ox + 2.5 * Math.cos(b), z2 = oz + 2.5 * Math.sin(b);
      lp.barra(0xdfe2e4, x, 0, z, x, oy, z, 0.26, 12).barra(0x8d949c, x, 0.3, z, x2, 2.6, z2, 0.05, 6).barra(0x8d949c, x2, 0.3, z2, x, 2.6, z, 0.05, 6);
      lc.caixa(0xa5a299, 0.6, 0.2, 0.6, x, 0.1, z);
    }
    lp.cil(CINZA, 0.22, 0.5, ox, oy + R + 0.15, oz, 0, 0, 0, 12).barra(0xdfe2e4, ox, oy + R + 0.3, oz, ox + 0.7, oy + R + 0.7, oz, 0.1, 8);   // o respiro, no topo
    // as tubulações: de cada tanque à bomba dele, atrás do pedestal, e daí para o chão (rumo à torre)
    const tubo = (cor, pts, d) => { for (let k = 0; k + 1 < pts.length; k++) lp.barra(cor, pts[k][0], pts[k][1], pts[k][2], pts[k + 1][0], pts[k + 1][1], pts[k + 1][2], d, 10); for (const q of pts) lp.por(ESF8, cor, q[0], q[1], q[2], 0, 0, 0, d * 1.15, d * 1.15, d * 1.15); };
    tubo(0xc9ccd0, [[fx + 1.2, fy - 1.2, fz], [fx + 1.2, 0.45, fz], [fx + 1.2, 0.45, 3.2], [-1.5, 0.45, 3.2]], 0.2);
    tubo(BR, [[ox, oy - R + 0.05, oz], [ox, 0.5, oz], [ox, 0.5, 3.2], [1.5, 0.5, 3.2]], 0.24);
    [[-1.5, VM, 0xc9ccd0], [1.5, AZ, BR]].forEach(([x, cor, ct]) => {
      const s = Math.sign(x);
      lp.caixa(0x3c4046, 0.9, 0.12, 0.6, x, 0.06, 3.15).cil(cor, 0.24, 0.6, x - s * 0.05, 0.45, 3.2, 0, 0, PI / 2, 14).caixa(CINZA, 0.3, 0.4, 0.4, x - s * 0.5, 0.4, 3.2);
      tubo(ct, [[x - s * 0.72, 0.45, 3.2], [x - s * 1.05, 0.45, 3.2], [x - s * 1.05, 0.02, 3.2]], 0.18);
      lp.por(new T.TorusGeometry(0.16, 0.025, 6, 16), 0xd0342a, x + s * 0.75, 0.78, 3.2, PI / 2).barra(CINZA, x + s * 0.75, 0.5, 3.2, x + s * 0.75, 0.78, 3.2, 0.05, 6);   // o registro
    });
    // o pórtico das placas: ABASTECIMENTO em cima e o nome de cada bomba por cima do pedestal dela
    for (const x of [-3.62, 3.62]) { lp.caixa(CINZA, 0.14, 3.65, 0.14, x, 1.825, 3.86); lf.rep(1, 4).caixa(0xffffff, 0.17, 0.8, 0.17, x, 0.4, 3.86); }
    lp.caixa(CINZA, 7.3, 0.12, 0.12, 0, 2.72, 3.86).caixa(0x2a2c30, 7.1, 0.9, 0.06, 0, 3.2, 3.9).caixa(0x2a2c30, 2.84, 1.0, 0.06, -1.5, 2.18, 3.9).caixa(0x2a2c30, 2.84, 1.0, 0.06, 1.5, 2.18, 3.9);
    letreiro(grupo, 'ABASTECIMENTO', 7.0, 0.82, 0, 3.2, 3.94, { fundo: '#f2c230' });
    letreiro(grupo, 'BOMBA DE\nCOMBUSTÍVEL', 2.76, 0.94, -1.5, 2.18, 3.94, { fundo: '#b5302a', letra: '#ffffff' });
    letreiro(grupo, 'BOMBA DE\nOXIGÊNIO', 2.76, 0.94, 1.5, 2.18, 3.94, { fundo: '#1d5fae', letra: '#ffffff' });
    // os dois pedestais de comando (1,0 x 1,1 m; a face da frente em z = 4,0): mostrador redondo e alavanca
    const texMostrador = U.textura(256, 256, (g, l) => {
      g.fillStyle = '#fbfbf6'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
      g.lineWidth = 20; g.strokeStyle = '#2f9e4a'; g.beginPath(); g.arc(128, 128, 96, PI * 0.75, PI * 1.85); g.stroke(); g.strokeStyle = '#d0342a'; g.beginPath(); g.arc(128, 128, 96, PI * 1.85, PI * 2.25); g.stroke();
      g.strokeStyle = '#16181c'; g.lineWidth = 7; for (let k = 0; k <= 10; k++) { const a = PI * 0.75 + k * PI * 0.15; g.beginPath(); g.moveTo(128 + 78 * Math.cos(a), 128 + 78 * Math.sin(a)); g.lineTo(128 + 112 * Math.cos(a), 128 + 112 * Math.sin(a)); g.stroke(); }
    });
    const matMostrador = U.mat(0xffffff, { map: texMostrador, roughness: 0.4 }), DISCO = new T.CircleGeometry(0.17, 28);
    const bombas = [[-1.5, VM, VM, 'COMBUSTÍVEL', '#b5302a'], [1.5, BR, AZ, 'OXIGÊNIO', '#1d5fae']].map(([x, corpo, cor, nome, fundo]) => {
      const zf = 4.0;
      lp.caixa(corpo, 1.0, 1.1, 0.44, x, 0.55, zf - 0.22).caixa(cor, 1.02, 0.22, 0.46, x, 0.11, zf - 0.22).caixa(0x2a2c30, 1.04, 0.05, 0.48, x, 1.105, zf - 0.22);
      lp.caixa(0x22252a, 0.92, 0.56, 0.02, x, 0.6, zf + 0.008).cil(0x2a2c30, 0.2, 0.04, x - 0.24, 0.62, zf + 0.02, PI / 2, 0, 0, 24).caixa(0x3c4046, 0.12, 0.44, 0.05, x + 0.26, 0.6, zf + 0.03);
      letreiro(grupo, nome, 0.94, 0.17, x, 0.99, zf + 0.004, { px: 512, fundo, letra: '#ffffff', borda: null });
      U.malha(grupo, DISCO, matMostrador, x - 0.24, 0.62, zf + 0.042);
      const ponteiro = new T.Group(), alavanca = new T.Group(), a1 = new Lote(), a2 = new Lote();
      ponteiro.position.set(x - 0.24, 0.62, zf + 0.05); alavanca.position.set(x + 0.26, 0.6, zf + 0.05);
      a1.caixa(0xd0342a, 0.022, 0.15, 0.008, 0, 0.055, 0).cil(0x16181c, 0.025, 0.014, 0, 0, 0, PI / 2, 0, 0, 12); a1.malha(ponteiro, pintado());
      a2.cil(0xb9bec4, 0.022, 0.34, 0, 0.17, 0, 0, 0, 0, 8).por(ESF8, cor, 0, 0.36, 0, 0, 0, 0, 0.11, 0.11, 0.11).cil(0x2a2c30, 0.05, 0.1, 0, 0, 0, 0, 0, PI / 2, 10); a2.malha(alavanca, pintado());
      grupo.add(ponteiro, alavanca);
      const b = { alavanca, ponteiro, por(f) { alavanca.rotation.x = 2.0 - 1.4 * Math.min(1, Math.max(0, f || 0)); }, medidor(f) { ponteiro.rotation.z = 2.36 - 4.72 * Math.min(1, Math.max(0, f || 0)); } };
      b.por(0); b.medidor(0);
      return b;
    });
    lc.malha(grupo, concreto()); lp.malha(grupo, pintado()); lf.malha(grupo, faixas());
    // os fiapos de vapor do oxigênio: no respiro do topo e junto da geada, embaixo
    const texVapor = U.textura(64, 64, g => { const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
    const q = U.aleatorio(77), fiapos = [];
    for (let k = 0; k < 7; k++) {
      const sp = new T.Sprite(new T.SpriteMaterial({ map: texVapor, transparent: true, depthWrite: false, opacity: 0 })), alto = k < 4;
      sp.userData = { semSombra: true, x: alto ? ox + 0.7 : ox + (q() - 0.5) * 2.4, y: alto ? oy + R + 0.75 : oy - R + 0.1 + q() * 0.5, z: alto ? oz : oz + (q() - 0.5) * 2.4, sobe: alto ? 1.6 : -0.9, vel: 0.16 + q() * 0.1, fase: q(), lado: 0.5 + q(), tam: alto ? 0.7 : 1.1 };
      grupo.add(sp); fiapos.push(sp);
    }
    function animar(t) {
      for (const sp of fiapos) {
        const d = sp.userData, f = (t * d.vel + d.fase) % 1;
        sp.position.set(d.x + f * d.lado + Math.sin(t * 1.3 + d.fase * 9) * 0.12 * f, d.y + f * d.sobe, d.z + Math.sin(t * 0.9 + d.fase * 5) * 0.15 * f);
        sp.scale.setScalar(d.tam * (0.5 + 1.6 * f)); sp.material.opacity = Math.sin(PI * f) * 0.55;
      }
    }
    animar(0);
    return { grupo, largura: 12, fundo: 8, bombas, animar };
  };

  E.consoleDoGuindaste = function () {
    const grupo = new T.Group(), lp = new Lote(), lf = new Lote(), AM = 0xe9b820, PR = 0x22252a;
    // a cobertura de 2,2 x 2,0 sobre 4 postes de 2,4 m
    for (const x of [-1.03, 1.03]) for (const z of [-0.93, 0.93]) { lp.caixa(AM, 0.1, 2.4, 0.1, x, 1.2, z); lf.rep(1, 5).caixa(0xffffff, 0.12, 0.6, 0.12, x, 0.3, z); }
    lp.caixa(AM, 2.3, 0.1, 2.1, 0, 2.45, 0).caixa(PR, 2.34, 0.05, 2.14, 0, 2.38, 0).caixa(PR, 3.1, 0.84, 0.06, 0, 2.94, 1.0);
    for (const x of [-1.2, 1.2]) lp.barra(PR, x, 2.5, 0.4, x, 3.2, 0.98, 0.05);
    letreiro(grupo, 'GUINDASTE', 3.0, 0.76, 0, 2.94, 1.04, { fundo: '#f2c230' });
    lp.barra(0xb9bec4, 0.8, 2.5, -0.7, 0.8, 3.5, -0.7, 0.035, 6);                                        // a antena do comando
    // o console: pedestal de 1,6 m, tampo inclinado com alavancas e botões, e a tela por trás do tampo
    lp.caixa(0x4a5058, 1.4, 0.82, 0.46, 0, 0.41, -0.12).caixa(AM, 1.6, 0.14, 0.6, 0, 0.84, -0.06).caixa(PR, 1.6, 0.07, 0.72, 0, 0.99, 0.0, 0.36).caixa(AM, 1.5, 0.1, 0.5, 0, 0.05, -0.12);
    lf.rep(6, 0.6).caixa(0xffffff, 1.42, 0.14, 0.02, 0, 0.6, 0.12);
    const noTampo = (x, z) => [x, 1.03 - z * Math.tan(0.36), z];                                        // um ponto em cima do tampo inclinado
    for (const x of [-0.5, 0.5]) { const p = noTampo(x, 0.05); lp.cil(0x8d949c, 0.02, 0.26, p[0], p[1] + 0.12, p[2] + 0.03, 0.3, 0, 0, 8).por(ESF, 0xd0342a, p[0], p[1] + 0.26, p[2] + 0.07, 0, 0, 0, 0.1, 0.1, 0.1).cil(PR, 0.07, 0.04, p[0], p[1] + 0.01, p[2], 0.36, 0, 0, 12); }
    [[-0.16, 0x2f9e4a], [0, 0xd0342a], [0.16, AM]].forEach(([x, cor]) => { const p = noTampo(x, 0.12); lp.cil(cor, 0.045, 0.05, p[0], p[1] + 0.02, p[2], 0.36, 0, 0, 14); });
    lp.caixa(PR, 1.04, 0.64, 0.1, 0, 1.47, -0.4, 0.12).caixa(0x4a5058, 0.12, 0.3, 0.1, 0, 1.12, -0.38);
    const texTela = U.textura(512, 284, (g, l, a) => {
      g.fillStyle = '#06131c'; g.fillRect(0, 0, l, a); g.strokeStyle = 'rgba(60,200,140,0.25)'; g.lineWidth = 1;
      for (let x = 0; x < l; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, a); g.stroke(); } for (let y = 0; y < a; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(l, y); g.stroke(); }
      g.fillStyle = '#4dffa6'; g.font = '900 64px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.fillText('GUINDASTE', l / 2, 120); g.font = '700 40px Arial, Helvetica, sans-serif'; g.fillStyle = '#ffc94d'; g.fillText('SEM ENERGIA', l / 2, 200);
    });
    const tela = U.malha(grupo, new T.PlaneGeometry(0.9, 0.5), U.luminoso({ map: texTela }), 0, 1.47, -0.343);
    tela.rotation.x = 0.12; tela.userData.semSombra = true;
    lp.malha(grupo, pintado()); lf.malha(grupo, faixas());
    return { grupo, largura: 2.2, fundo: 2.0, tela };
  };


})();

/* O espaço (desafio 10) — o cenário da base de lançamento e três objetos do pátio.
 *
 *   cenarioDaBase()      o chão (capim, calçada, círculo chamuscado, pista de brita), a cerca, as árvores, a
 *                        casamata do controle, os morros, a vila ao longe, as nuvens e o céu. Origem: o eixo do foguete.
 *   mastroDeLuz(altura)  o poste treliçado dos refletores.
 *   relogioDeContagem()  o relógio da contagem regressiva.
 *   mastroDaBandeira()   o mastro com a bandeira da vila.
 *
 * x para leste, z para sul, metros. O piso de quem anda é y = 0: é o topo da calçada. O capim fica 5 cm abaixo e
 * o que é posto por cima (a pista, a tinta) fica 2 cm acima, sempre com polygonOffset: de longe, camadas coladas tremem.
 * Nada aqui tem luz nem relógio próprio: o que acende é emissivo e o que se mexe com o tempo está em animar(t).
 */
(() => {
  'use strict';
  const T = THREE, E = window.espacoModelos = window.espacoModelos || {}, U = E.util, PI = Math.PI;

  // ---------- ferramentas ----------
  const CX = new T.BoxGeometry(1, 1, 1), CILS = {}, EY = new T.Vector3(0, 1, 0);
  const m4 = new T.Matrix4(), mB = new T.Matrix4(), m3 = new T.Matrix3(), v3 = new T.Vector3(), p3 = new T.Vector3(), d3 = new T.Vector3(), s3 = new T.Vector3(), q4 = new T.Quaternion(), eu = new T.Euler(), cor3 = new T.Color(), cor4 = new T.Color();
  const cilGeo = n => CILS[n] || (CILS[n] = new T.CylinderGeometry(0.5, 0.5, 1, n));
  const preguica = f => { let v; return () => v || (v = f()); };       // só cria (textura, geometria, material) quando alguém pede, e uma vez só
  const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const matriz = (x, y, z, ry, s) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromAxisAngle(EY, ry || 0), new T.Vector3(s || 1, s || 1, s || 1));
  const semSombra = m => { m.userData.semSombra = true; return m; };

  // Lote: junta muitas peças paradas numa malha só (uma chamada de desenho), cada peça com a sua cor nos vértices.
  function Lote() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.su = 1; this.sv = 1; this.b = null; }
  Lote.prototype = {
    rep(su, sv) { this.su = su; this.sv = sv === undefined ? su : sv; return this; },   // repetição da textura nas próximas peças
    base(m) { this.b = m || null; return this; },                                        // as próximas peças entram no lugar dado por esta matriz
    porM(geo, cor, m) {                                                                  // cor = null: a geometria já traz as cores
      if (this.b) m = mB.multiplyMatrices(this.b, m);
      const P = geo.attributes.position, N = geo.attributes.normal, UV = geo.attributes.uv, K = cor === null ? geo.attributes.color : null, base = this.p.length / 3;
      m3.getNormalMatrix(m); if (!K) cor3.set(cor);
      for (let k = 0; k < P.count; k++) {
        v3.fromBufferAttribute(P, k).applyMatrix4(m); this.p.push(v3.x, v3.y, v3.z);
        v3.fromBufferAttribute(N, k).applyMatrix3(m3).normalize(); this.n.push(v3.x, v3.y, v3.z);
        this.u.push(UV ? UV.getX(k) * this.su : 0, UV ? UV.getY(k) * this.sv : 0);
        if (K) this.c.push(K.getX(k), K.getY(k), K.getZ(k)); else this.c.push(cor3.r, cor3.g, cor3.b);
      }
      if (geo.index) for (let k = 0; k < geo.index.count; k++) this.i.push(base + geo.index.getX(k));
      else for (let k = 0; k < P.count; k++) this.i.push(base + k);
      return this;
    },
    por(geo, cor, x, y, z, rx, ry, rz, sx, sy, sz) {
      m4.compose(p3.set(x || 0, y || 0, z || 0), q4.setFromEuler(eu.set(rx || 0, ry || 0, rz || 0)), s3.set(sx || 1, sy || 1, sz || 1));
      return this.porM(geo, cor, m4);
    },
    caixa(cor, l, a, p, x, y, z, rx, ry, rz) { return this.por(CX, cor, x, y, z, rx, ry, rz, l, a, p); },
    cil(cor, r, alt, x, y, z, rx, ry, rz, n) { return this.por(cilGeo(n || 12), cor, x, y, z, rx, ry, rz, r * 2, alt, r * 2); },
    // uma barra de um ponto a outro: caixa de lado e, ou tubo de diâmetro e com n lados
    barra(cor, ax, ay, az, bx, by, bz, e, n) {
      d3.set(bx - ax, by - ay, bz - az); const c = d3.length(); q4.setFromUnitVectors(EY, d3.normalize());
      m4.compose(p3.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), q4, s3.set(e, c, e));
      return this.porM(n ? cilGeo(n) : CX, cor, m4);
    },
    // uma face solta, de 3 ou 4 pontos [x, y, z] no sentido anti-horário de quem a vê de fora
    face(cor, pts, uvs) {
      const base = this.p.length / 3, w = pts.map(q => { const v = new T.Vector3(q[0], q[1], q[2]); return this.b ? v.applyMatrix4(this.b) : v; });
      const nn = new T.Vector3().subVectors(w[1], w[0]).cross(new T.Vector3().subVectors(w[2], w[0])).normalize();
      cor3.set(cor);
      w.forEach((v, k) => { this.p.push(v.x, v.y, v.z); this.n.push(nn.x, nn.y, nn.z); this.u.push(uvs ? uvs[k][0] * this.su : 0, uvs ? uvs[k][1] * this.sv : 0); this.c.push(cor3.r, cor3.g, cor3.b); });
      this.i.push(base, base + 1, base + 2); if (w.length > 3) this.i.push(base, base + 2, base + 3);
      return this;
    },
    // --- o que fica deitado no chão, de face para cima; a textura corre com o chão (u = x, v = z) ---
    ponto(x, y, z, r, g, b) { this.p.push(x, y, z); this.n.push(0, 1, 0); this.u.push(x * this.su, z * this.sv); this.c.push(r, g, b); return this.p.length / 3 - 1; },
    quad(cor, y, ax, az, bx, bz, cx, cz, dx, dz, cor2) {             // (a e b com a cor; c e d com cor2, se houver)
      const sobe = (bz - az) * (cx - ax) - (bx - ax) * (cz - az) > 0, pts = [[ax, az, 0], [bx, bz, 0], [cx, cz, 1], [dx, dz, 1]];
      if (!sobe) pts.reverse();                                        // a ordem que deixa a face para cima
      cor3.set(cor); cor4.set(cor2 === undefined ? cor : cor2);
      const i = pts.map(q => { const k = q[2] ? cor4 : cor3; return this.ponto(q[0], y, q[1], k.r, k.g, k.b); });
      this.i.push(i[0], i[1], i[2], i[0], i[2], i[3]);
      return this;
    },
    ret(cor, y, x0, z0, x1, z1, cor2) { return this.quad(cor, y, x0, z0, x1, z0, x1, z1, x0, z1, cor2); },
    linha(cor, y, ax, az, bx, bz, larg) {
      const c = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / c * larg / 2, nz = (bx - ax) / c * larg / 2;
      return this.quad(cor, y, ax + nx, az + nz, bx + nx, bz + nz, bx - nx, bz - nz, ax - nx, az - nz);
    },
    tracejada(cores, y, ax, az, bx, bz, larg, passo) {                // traços que se alternam nas cores dadas
      const c = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(c / passo));
      for (let k = 0; k < n; k++) this.linha(cores[k % cores.length], y, ax + (bx - ax) * k / n, az + (bz - az) * k / n, ax + (bx - ax) * (k + 1) / n, az + (bz - az) * (k + 1) / n, larg);
      return this;
    },
    arco(cor, y, cx, cz, r0, r1, a0, a1, n) {
      for (let k = 0; k < n; k++) {
        const a = a0 + (a1 - a0) * k / n, b = a0 + (a1 - a0) * (k + 1) / n, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
        this.quad(cor, y, cx + r0 * ca, cz + r0 * sa, cx + r0 * cb, cz + r0 * sb, cx + r1 * cb, cz + r1 * sb, cx + r1 * ca, cz + r1 * sa);
      }
      return this;
    },
    // um retângulo de "não pare aqui": o contorno e as riscas em diagonal
    zebrado(cor, y, x0, z0, x1, z1, passo, larg) {
      this.ret(cor, y, x0, z0, x1, z0 + larg).ret(cor, y, x0, z1 - larg, x1, z1).ret(cor, y, x0, z0, x0 + larg, z1).ret(cor, y, x1 - larg, z0, x1, z1);
      for (let c = x0 - z1 + passo; c < x1 - z0; c += passo) {        // as retas x - z = c, cortadas no retângulo
        const xa = Math.max(x0, z0 + c), xb = Math.min(x1, z1 + c);
        if (xb - xa > larg) this.linha(cor, y, xa, xa - c, xb, xb - c, larg);
      }
      return this;
    },
    geo() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
      g.setIndex(this.i); return g;
    },
  };
  // Barras: as barras que se repetem (os postes e os canos da cerca) como instâncias de uma caixa só.
  function Barras() { this.l = []; }
  Barras.prototype = {
    por(ax, ay, az, bx, by, bz, e, e2) { this.l.push([ax, ay, az, bx, by, bz, e, e2 || e]); return this; },
    malha(pai, material) {
      const im = new T.InstancedMesh(CX, material, this.l.length);
      this.l.forEach((b, k) => {
        d3.set(b[3] - b[0], b[4] - b[1], b[5] - b[2]); const c = d3.length(); q4.setFromUnitVectors(EY, d3.normalize());
        im.setMatrixAt(k, m4.compose(p3.set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2), q4, s3.set(b[6], c, b[7])));
      });
      im.receiveShadow = true; pai.add(im); return im;
    },
  };
  // Muitas cópias de uma geometria: lista de { x, y, z, ry, sx, sy, sz, cor }.
  function instancias(pai, geo, material, lista) {
    const im = new T.InstancedMesh(geo, material, lista.length);
    lista.forEach((o, k) => {
      const sx = o.sx || 1;
      im.setMatrixAt(k, m4.compose(p3.set(o.x, o.y || 0, o.z), q4.setFromAxisAngle(EY, o.ry || 0), s3.set(sx, o.sy || sx, o.sz || sx)));
      if (o.cor !== undefined) im.setColorAt(k, cor3.set(o.cor));
    });
    im.receiveShadow = true; pai.add(im); return im;
  }

  // ---------- formas que se repetem ----------
  // prisma de telhado: 1 de largura (x), 1 de altura (base em y = 0, cumeeira em y = 1), 1 de comprimento (z)
  const PRISMA = preguica(() => { const g = new T.CylinderGeometry(1, 1, 1, 3).rotateX(-PI / 2).scale(1 / Math.sqrt(3), 1 / 1.5, 1).translate(0, 1 / 3, 0).toNonIndexed(); g.computeVertexNormals(); return g; });
  // tronco de pirâmide de base quadrada (1 x 1 embaixo, 0,94 em cima, 1 de altura): as paredes inclinadas da casamata
  const FRUSTO = preguica(() => { const g = new T.CylinderGeometry(0.94 * Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1).rotateY(PI / 4).toNonIndexed(); g.computeVertexNormals(); return g; });
  const PIRAMIDE = preguica(() => { const g = new T.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(PI / 4).toNonIndexed(); g.computeVertexNormals(); return g; });
  // o prato da antena: uma casca de parábola, com as duas faces (a de dentro é a mesma, virada)
  const PRATO = preguica(() => {
    const fora = new T.LatheGeometry([[0.06, 0], [0.4, 0.053], [0.75, 0.188], [1.1, 0.403]].map(p => new T.Vector2(p[0], p[1])), 20), dentro = fora.clone();
    const I = dentro.index.array, N = dentro.attributes.normal;
    for (let k = 0; k < I.length; k += 3) { const t = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = t; }
    for (let k = 0; k < N.count; k++) N.setXYZ(k, -N.getX(k), -N.getY(k), -N.getZ(k));
    return [fora, dentro];
  });

  // ---------- materiais e texturas comuns ----------
  const pintado = preguica(() => U.mat(0xffffff, { vertexColors: true, roughness: 0.62, metalness: 0.15 }));   // aço pintado, em lote
  const texParede = preguica(() => {                                 // o concreto das paredes (o mesmo grão do dos prédios)
    const t = U.textura(256, 256, (g, l, a) => {
      const r = U.aleatorio(71); g.fillStyle = '#e9e7e1'; g.fillRect(0, 0, l, a);
      for (let k = 0; k < 2600; k++) { const v = 150 + r() * 105 | 0; g.fillStyle = `rgba(${v},${v},${v - 6},${0.10 + r() * 0.25})`; g.fillRect(r() * l, r() * a, 1 + r() * 2.5, 1 + r() * 2.5); }
      for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(90,88,80,${0.03 + r() * 0.05})`; g.beginPath(); g.ellipse(r() * l, r() * a, 10 + r() * 40, 6 + r() * 22, r() * 3, 0, 7); g.fill(); }
    });
    t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  });
  const concreto = preguica(() => U.mat(0xffffff, { vertexColors: true, map: texParede(), roughness: 0.93 }));
  // um borrão macio (mancha de terra, de fuligem, de nuvem...): cor 'r,g,b' e a força no meio
  function borrao(g, x, y, rx, ry, giro, rgb, alfa) {
    g.save(); g.translate(x, y); g.rotate(giro); g.scale(1, ry / rx);
    const d = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    d.addColorStop(0, `rgba(${rgb},${alfa})`); d.addColorStop(0.55, `rgba(${rgb},${alfa * 0.55})`); d.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = d; g.beginPath(); g.arc(0, 0, rx, 0, 7); g.fill(); g.restore();
  }
  function texLetreiro(texto, L, A, fundo, letra) {
    return U.textura(L, A, g => {
      g.fillStyle = fundo; g.fillRect(0, 0, L, A);
      const b = Math.max(3, Math.round(A * 0.06)); g.strokeStyle = letra; g.lineWidth = b; g.strokeRect(b * 1.4, b * 1.4, L - b * 2.8, A - b * 2.8);
      let f = A * 0.62; const fonte = () => { g.font = '900 ' + f + 'px Arial, Helvetica, sans-serif'; };
      fonte(); const larg = g.measureText(texto).width; if (larg > L * 0.84) { f *= L * 0.84 / larg; fonte(); }
      g.fillStyle = letra; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(texto, L / 2, A / 2 + f * 0.05);
    });
  }

  // ---------- o relevo ----------
  const HORIZONTE = '#cfe3f5';                                       // a cor do céu no horizonte (a mesma da névoa do jogo)
  const AFUNDA = 0.05;                                               // o capim fica 5 cm abaixo do piso de quem anda
  const VILA = { x: 250, z: 250, fx: -Math.SQRT1_2, fz: -Math.SQRT1_2, lx: Math.SQRT1_2, lz: -Math.SQRT1_2 };   // (fx, fz): a vila olha para a base
  const SOL = { x: 0.66, z: 0.75 };                                  // de onde vem o sol do jogo, visto de cima (sudeste), a uns 45 graus de altura
  // A altura do terreno: plano em volta da base; morros entre 500 e 900 m (com um vale ao sul, por onde a pista
  // passa); e o morrinho da vila, com o alto inclinado para as casas de trás aparecerem por cima das da frente.
  function alturaDoChao(x, z) {
    const r = Math.hypot(x, z);
    let h = 0;
    if (r > 430 && r < 990) {
      const faixa = suave(430, 640, r) * (1 - suave(800, 990, r)), vale = z > 0 ? suave(70, 250, Math.abs(x)) : 1;
      const n = U.ruidoFractal(x / 240 + 31, z / 240 + 17, 7, 3);
      h = faixa * vale * (10 + 95 * n * n);
    }
    const dx = x - VILA.x, dz = z - VILA.z, d = Math.hypot(dx, dz);
    if (d < 150) h += (24 + 0.18 * Math.max(-75, Math.min(75, -(dx * VILA.fx + dz * VILA.fz)))) * (1 - suave(58, 150, d));
    return h;
  }
  // um lugar da vila: s = metros para trás (morro acima), l = metros para o lado
  const naVila = (s, l) => { const x = VILA.x - VILA.fx * s + VILA.lx * l, z = VILA.z - VILA.fz * s + VILA.lz * l; return { x, z, y: alturaDoChao(x, z) - AFUNDA }; };
  const RUMO_DA_VILA = Math.atan2(VILA.fx, VILA.fz);                 // o giro que vira a frente (+Z) de uma casa para a base

  // ---------- as texturas do cenário ----------
  const texCeu = preguica(() => U.textura(1024, 512, (g, l, a) => {  // o degradê do azul ao horizonte claro; do horizonte para baixo, uma cor só
    const d = g.createLinearGradient(0, 0, 0, a);
    d.addColorStop(0, '#2c6cc0'); d.addColorStop(0.2, '#4b8cd5'); d.addColorStop(0.36, '#7fb3e4'); d.addColorStop(0.46, '#b3d3ef'); d.addColorStop(0.5, HORIZONTE); d.addColorStop(1, HORIZONTE);
    g.fillStyle = d; g.fillRect(0, 0, l, a);
    // o sol, no rumo de onde vem a luz do jogo (a 45 graus de altura a esfera estica a textura para os lados: daí a elipse)
    const fi = Math.atan2(SOL.z, -SOL.x), sx = fi / (2 * PI) * l, sy = (90 - 45) / 180 * a, R = a * 0.1;
    g.save(); g.translate(sx, sy); g.scale(1.41, 1);
    const s = g.createRadialGradient(0, 0, 0, 0, 0, R);
    s.addColorStop(0, 'rgba(255,255,248,1)'); s.addColorStop(0.07, 'rgba(255,253,236,1)'); s.addColorStop(0.11, 'rgba(255,250,226,0.5)'); s.addColorStop(0.35, 'rgba(255,248,222,0.16)'); s.addColorStop(1, 'rgba(255,246,216,0)');
    g.fillStyle = s; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.restore();
  }));
  const texCapim = preguica(() => {                                  // um ladrilho de 8 m de capim, sem nada que se reconheça de um para o outro
    const t = U.textura(512, 512, (g, l) => {
      const r = U.aleatorio(11), tons = ['#5a7440', '#6f8a50', '#788f56', '#526a3a', '#8a9562', '#667f48'];   // (verdes apagados: a luz forte do dia já os aviva)
      g.fillStyle = '#66804a'; g.fillRect(0, 0, l, l);
      for (let k = 0; k < 5000; k++) { g.fillStyle = tons[r() * 6 | 0]; g.globalAlpha = 0.2 + r() * 0.3; g.fillRect(r() * l, r() * l, 2 + r() * 5, 2 + r() * 5); }
      g.lineWidth = 1.3; g.lineCap = 'round';
      for (let k = 0; k < 15000; k++) {                               // os fios, vistos de cima: tracinhos para todo lado
        const x = r() * l, y = r() * l, a = r() * 7, c = 3 + r() * 6;
        g.strokeStyle = tons[r() * 6 | 0]; g.globalAlpha = 0.5 + r() * 0.5;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * c, y + Math.sin(a) * c); g.stroke();
      }
      g.globalAlpha = 1;
    });
    t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 16; return t;
  });
  // As manchas do terreno inteiro (2800 m numa textura só, que multiplica o capim por até 2): é o que tira a cara
  // de ladrilho — capim mais seco, mais escuro, terra batida, a mata nos morros, o aceiro da cerca, o caminho da vila.
  const texManchas = preguica(() => {
    const t = U.textura(512, 512, (g, l) => {
      const r = U.aleatorio(5), px = m => m / 2800 * l, em = v => (v / 2800 + 0.5) * l;
      g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, l, l);
      const largas = ['84,108,80', '176,160,110', '150,150,126', '100,124,84', '168,150,104'], miudas = ['186,166,108', '86,108,82', '170,150,112', '96,118,88', '214,150,118'];
      for (let k = 0; k < 300; k++) borrao(g, r() * l, r() * l, px(50 + r() * 260), px(40 + r() * 160), r() * 3, largas[r() * 5 | 0], 0.2 + r() * 0.3);
      for (let k = 0; k < 2600; k++) borrao(g, r() * l, r() * l, px(8 + r() * 26), px(7 + r() * 16), r() * 3, miudas[r() * 5 | 0], 0.2 + r() * 0.3);
      for (let k = 0; k < 2200; k++) {                                // a mata: verde-escuro onde o morro é alto
        const a = r() * 2 * PI, d = 440 + r() * 560, x = d * Math.cos(a), z = d * Math.sin(a), corte = 16 + r() * 30;
        if (alturaDoChao(x, z) > corte) borrao(g, em(x), em(z), px(14 + r() * 30), px(12 + r() * 20), r() * 3, '64,92,58', 0.3 + r() * 0.25);
      }
      for (let k = 0; k < 60; k++) { const a = r() * 2 * PI, d = 50 + r() * 130; borrao(g, em(d * Math.cos(a)), em(8 + d * Math.sin(a)), px(8 + r() * 16), px(6 + r() * 10), r() * 3, '170,150,116', 0.12 + r() * 0.16); }
      g.strokeStyle = 'rgba(156,150,112,0.55)'; g.lineWidth = 2.6; g.strokeRect(em(-40), em(-30), px(80), px(76));          // o aceiro: capim roçado em volta da cerca
      g.strokeStyle = 'rgba(150,140,110,0.4)'; g.lineWidth = 4; g.beginPath(); g.moveTo(em(0), em(40)); g.lineTo(em(0), em(1400)); g.stroke();   // a beira da pista
      g.strokeStyle = 'rgba(200,172,128,0.9)'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath();                          // o caminho de terra que sobe para a vila
      g.moveTo(em(4), em(118)); g.bezierCurveTo(em(70), em(128), em(120), em(200), em(196), em(206)); g.lineTo(em(232), em(232)); g.stroke();
    });
    t.colorSpace = T.NoColorSpace; t.flipY = false; return t;        // (números, não cores; e a linha de cima do desenho é o norte)
  });
  // ...e as malhas miúdas (de 2 a 14 m), que se repetem espelhadas a cada 190 m: é o que se vê do alto da torre.
  const texMalhas = preguica(() => {
    const t = U.textura(256, 256, (g, l) => {
      const r = U.aleatorio(19), tons = ['190,170,104', '80,104,76', '150,156,118', '92,116,84', '236,140,116', '176,160,100'];   // seco, escuro, claro, escuro, terra, seco
      g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, l, l);
      for (let k = 0; k < 800; k++) borrao(g, r() * l, r() * l, 3 + r() * 16, 2.5 + r() * 9, r() * 3, tons[r() * 6 | 0], 0.3 + r() * 0.4);
    });
    t.wrapS = t.wrapT = T.MirroredRepeatWrapping; t.colorSpace = T.NoColorSpace; return t;
  });
  const texLaje = preguica(() => {                                   // 2 x 2 lajes de concreto claro, com as juntas, o grão, manchas e trincas
    const t = U.textura(1024, 1024, (g, l) => {
      const r = U.aleatorio(23), m = l / 2;
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const v = 186 + Math.round((r() - 0.5) * 12); g.fillStyle = `rgb(${v},${v - 3},${v - 11})`; g.fillRect(i * m, j * m, m, m); }
      for (let k = 0; k < 30000; k++) { const v = 120 + r() * 110 | 0; g.fillStyle = `rgba(${v},${v},${v - 8},${0.06 + r() * 0.16})`; g.fillRect(r() * l, r() * l, 1 + r() * 2.2, 1 + r() * 2.2); }
      for (let k = 0; k < 46; k++) borrao(g, r() * l, r() * l, 24 + r() * 90, 14 + r() * 50, r() * 3, '74,70,62', 0.03 + r() * 0.07);
      g.strokeStyle = 'rgba(58,56,50,0.4)'; g.lineWidth = 1.2;
      for (let k = 0; k < 8; k++) { let x = r() * l, y = r() * l; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 8; s++) { x += (r() - 0.5) * 70; y += (r() - 0.3) * 46; g.lineTo(x, y); } g.stroke(); }
      for (const p of [0, m, l]) {                                    // a junta: o sulco escuro e a quina que pega luz
        g.fillStyle = 'rgba(46,44,40,0.85)'; g.fillRect(p - 1.5, 0, 3, l); g.fillRect(0, p - 1.5, l, 3);
        g.fillStyle = 'rgba(255,255,250,0.16)'; g.fillRect(p + 1.5, 0, 2, l); g.fillRect(0, p + 1.5, l, 2);
      }
    });
    t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 16; t.offset.set(0, 18 / 11.2); return t;   // (as juntas caem nas beiras da calçada)
  });
  const texBrita = preguica(() => {                                  // 9 m de pista: a largura inteira cabe numa volta da textura
    const t = U.textura(1024, 1024, (g, l) => {
      const r = U.aleatorio(37), tons = ['#8f8676', '#b9b0a0', '#c9c2b4', '#7d7566', '#a39a88', '#d4cec2', '#9a9080'];
      g.fillStyle = '#9a917f'; g.fillRect(0, 0, l, l);
      g.fillStyle = 'rgba(62,56,48,0.5)'; for (let k = 0; k < 14000; k++) { g.beginPath(); g.arc(r() * l, r() * l, 1 + r() * 1.6, 0, 7); g.fill(); }   // os vãos escuros entre as pedras
      for (let k = 0; k < 56000; k++) { g.fillStyle = tons[r() * 7 | 0]; g.globalAlpha = 0.55 + r() * 0.45; const s = 1.2 + r() * 2.7; g.beginPath(); g.ellipse(r() * l, r() * l, s, s * (0.6 + r() * 0.4), r() * 3, 0, 7); g.fill(); }   // as pedras, de 2 a 7 cm
      g.globalAlpha = 1;
      for (const c of [0.3, 0.7]) { const d = g.createLinearGradient((c - 0.1) * l, 0, (c + 0.1) * l, 0); d.addColorStop(0, 'rgba(84,78,68,0)'); d.addColorStop(0.5, 'rgba(84,78,68,0.22)'); d.addColorStop(1, 'rgba(84,78,68,0)'); g.fillStyle = d; g.fillRect((c - 0.1) * l, 0, 0.2 * l, l); }   // as duas trilhas batidas
      for (const s of [0, 1]) { const d = g.createLinearGradient(s * l, 0, s ? l - 68 : 68, 0); d.addColorStop(0, 'rgba(82,72,56,0.6)'); d.addColorStop(1, 'rgba(82,72,56,0)'); g.fillStyle = d; g.fillRect(s ? l - 68 : 0, 0, 68, l); }   // as beiras de terra
    });
    t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 16; t.offset.set(0.5, 0); return t;            // (o meio da textura no eixo da pista)
  });
  const texAlambrado = preguica(() => {                              // a tela da cerca, como opacidade: de perto são fios, de longe vira um véu
    const t = U.textura(64, 64, (g, l) => { g.fillStyle = '#000000'; g.fillRect(0, 0, l, l); g.strokeStyle = '#ffffff'; g.lineWidth = 3.6; for (const s of [-1, 1]) for (let k = -1; k < 3; k++) { g.beginPath(); g.moveTo(k * 32, s > 0 ? 0 : l); g.lineTo(k * 32 + l, s > 0 ? l : 0); g.stroke(); } });
    t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.NoColorSpace; return t;
  });
  const texNuvens = preguica(() => {                                 // quatro nuvens (2 x 2), como opacidade
    const t = U.textura(512, 512, (g, l) => {
      const r = U.aleatorio(88), m = l / 2;
      g.fillStyle = '#000000'; g.fillRect(0, 0, l, l);
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
        const cx = i * m + m / 2, cy = j * m + m / 2;
        for (let k = 0; k < 34; k++) {                                // um monte de flocos em volta de um miolo comprido
          const a = r() * 2 * PI, d = Math.sqrt(r()), raio = 20 + r() * 26;
          borrao(g, cx + Math.cos(a) * d * (m / 2 - 52), cy + Math.sin(a) * d * (m / 2 - 78), raio, raio * (0.7 + r() * 0.3), r() * 3, '255,255,255', 0.5 + r() * 0.3);
        }
      }
    });
    t.colorSpace = T.NoColorSpace; return t;
  });
  const texSombra = preguica(() => { const t = U.textura(64, 64, g => { g.fillStyle = '#000000'; g.fillRect(0, 0, 64, 64); borrao(g, 32, 32, 31, 31, 0, '255,255,255', 1); }); t.colorSpace = T.NoColorSpace; return t; });
  const texFachada = preguica(() => U.textura(256, 128, (g, l, a) => {   // metade esquerda: a frente (porta e duas janelas); direita: o lado
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, l, a);
    g.fillStyle = '#c4c4c4'; g.fillRect(0, a - 18, l, 18);                // o barrado
    const janela = (x, y, w, h) => { g.fillStyle = '#b4b4b4'; g.fillRect(x - 3, y - 3, w + 6, h + 6); g.fillStyle = '#2f3d4d'; g.fillRect(x, y, w, h); g.fillStyle = '#b4b4b4'; g.fillRect(x + w / 2 - 1, y, 2, h); };
    g.fillStyle = '#4a2f1d'; g.fillRect(55, a - 84, 18, 84);
    janela(14, 42, 24, 40); janela(90, 42, 24, 40); janela(128 + 52, 42, 24, 40);
  }));
  const texTelha = preguica(() => {
    const t = U.textura(64, 64, (g, l) => {
      g.fillStyle = '#b4573b'; g.fillRect(0, 0, l, l);
      for (let x = 0; x < l; x += 16) { const d = g.createLinearGradient(x, 0, x + 16, 0); d.addColorStop(0, 'rgba(60,20,10,0.45)'); d.addColorStop(0.35, 'rgba(255,190,150,0.2)'); d.addColorStop(1, 'rgba(60,20,10,0.25)'); g.fillStyle = d; g.fillRect(x, 0, 16, l); }
      g.fillStyle = 'rgba(50,18,8,0.35)'; for (let y = 0; y < l; y += 16) g.fillRect(0, y, l, 2);
    });
    t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  });

  // ---------- as geometrias do cenário (feitas uma vez, na primeira chamada) ----------
  // O chão: um disco em leque. Os morros e o morrinho da vila são o próprio disco levantado, assim não há emenda.
  const geoChao = preguica(() => {
    const RAIOS = [18, 40, 70, 110, 160, 210, 240, 260, 280, 300, 320, 340, 360, 380, 400, 420, 440, 470, 510, 550, 590, 630, 670, 710, 750, 790, 830, 870, 910, 950, 990, 1060, 1160, 1280, 1400], NA = 96;
    const pos = [0, -AFUNDA, 0], uv = [0, 0], idx = [];
    for (const r of RAIOS) for (let k = 0; k < NA; k++) { const a = k / NA * 2 * PI, x = r * Math.cos(a), z = r * Math.sin(a); pos.push(x, alturaDoChao(x, z) - AFUNDA, z); uv.push(x / 8, z / 8); }
    for (let k = 0; k < NA; k++) idx.push(0, 1 + (k + 1) % NA, 1 + k);
    for (let j = 0; j + 1 < RAIOS.length; j++) for (let k = 0; k < NA; k++) { const a = 1 + j * NA + k, b = 1 + j * NA + (k + 1) % NA, c = b + NA, d = a + NA; idx.push(a, b, d, b, c, d); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  });
  // A calçada (x de -30 a 30, z de -18 a 38) com um furo redondo, e o círculo chamuscado encaixado no furo: tudo num
  // plano só (y = 0), sem uma coisa por cima da outra. A fuligem é a cor dos vértices do círculo.
  const geoPavimento = preguica(() => {
    const l = new Lote().rep(1 / 10, 1 / 11.2), N = 64, RC = 14, aro = [];
    for (let k = 0; k < N; k++) { const a = k / N * 2 * PI; aro.push([RC * Math.cos(a), RC * Math.sin(a)]); }
    const forma = new T.Shape([[-30, 18], [30, 18], [30, -38], [-30, -38]].map(p => new T.Vector2(p[0], p[1])));   // (no plano da forma, y = -z)
    forma.holes.push(new T.Path(aro.map(p => new T.Vector2(p[0], -p[1]))));
    const chapa = new T.ShapeGeometry(forma), P = chapa.attributes.position, base = l.p.length / 3;
    for (let k = 0; k < P.count; k++) l.ponto(P.getX(k), 0, -P.getY(k), 1, 1, 1);
    for (let k = 0; k < chapa.index.count; k++) l.i.push(base + chapa.index.getX(k));
    // o círculo: mais escuro para o meio e para o norte (para onde o defletor joga a chama), com raias que saem do eixo
    const tom = (r, a) => {
      const raia = U.ruidoFractal(Math.cos(a) * 3.2 + 10 + r * 0.03, Math.sin(a) * 3.2 + 10, 3, 2);
      let v = 0.40 + 0.38 * suave(1, 14, r);
      v += (raia - 0.5) * 0.2 * suave(0, 6, r) - 0.13 * Math.max(0, -Math.sin(a)) * suave(0, 5, r) * (1 - suave(9, 16, r) * 0.5);
      cor3.setRGB(v, v * 0.98, v * 0.94, T.SRGBColorSpace);
      return cor3;
    };
    const aneis = [14, 12.4, 10.4, 8, 5.5, 3], linhas = aneis.map(r => aro.map((p, k) => { const c = tom(r, k / N * 2 * PI); return l.ponto(p[0] * r / RC, 0, p[1] * r / RC, c.r, c.g, c.b); }));
    const c0 = tom(0, 0), meio = l.ponto(0, 0, 0, c0.r, c0.g, c0.b);
    for (let j = 0; j + 1 < linhas.length; j++) for (let k = 0; k < N; k++) { const a = linhas[j + 1][k], b = linhas[j + 1][(k + 1) % N], c = linhas[j][(k + 1) % N], d = linhas[j][k]; l.i.push(a, b, d, b, c, d); }
    const dentro = linhas[linhas.length - 1];
    for (let k = 0; k < N; k++) l.i.push(meio, dentro[(k + 1) % N], dentro[k]);
    return l.geo();
  });
  // A pista de brita: do pé da mesa de lançamento para o sul, pelo portão, até sumir na névoa do horizonte.
  const geoPista = preguica(() => {
    const l = new Lote().rep(1 / 9, 1 / 9), Y = 0.025;
    l.ret(0x6f6f6f, Y, -4.5, 3.3, 4.5, 8, 0xa8a8a8).ret(0xa8a8a8, Y, -4.5, 8, 4.5, 14, 0xffffff);              // perto da mesa, a brita também é chamuscada
    for (const [z0, z1] of [[14, 40], [40, 200], [200, 600], [600, 1000], [1000, 1400]]) l.ret(0xffffff, Y, -4.5, z0, 4.5, z1);
    return l.geo();
  });
  // A tinta no chão: o anel de perigo, as beiras da pista, a moldura da calçada, o pátio das peças, as vagas e as áreas zebradas.
  const geoTinta = preguica(() => {
    const l = new Lote(), Y = 0.02, AM = 0xd9ae2b, BR = 0xdedcd3, VM = 0xb5392d, g = a => a * PI / 180;
    for (let k = 0; k < 72; k++) {                                   // vermelho e branco em volta do círculo chamuscado, aberto onde a pista passa
      const a0 = k / 72 * 2 * PI, a1 = (k + 1) / 72 * 2 * PI, am = (a0 + a1) / 2;
      if (Math.sin(am) > 0 && Math.abs(14.4 * Math.cos(am)) < 5.4) continue;
      l.arco(k % 2 ? BR : VM, Y, 0, 0, 14.25, 14.6, a0, a1, 2);
    }
    for (const s of [-1, 1]) l.ret(AM, Y, s * 4.68, 14.0, s * 4.83, 38);                                        // as beiras da pista
    const bx = 29.3, z0 = -17.3, z1 = 37.3, e = 0.12;                                                           // a moldura branca da calçada
    l.ret(BR, Y, -bx, z0, bx, z0 + e).ret(BR, Y, -bx, z0, -bx + e, z1).ret(BR, Y, bx - e, z0, bx, z1).ret(BR, Y, -bx, z1 - e, -5.2, z1).ret(BR, Y, 5.2, z1 - e, bx, z1);
    // o pátio das peças: a faixa em arco a oeste da torre (que fica em x = -8,5, z = 0), onde as peças esperam o guindaste
    const tx = -8.5, a0 = g(80), a1 = g(238);
    l.arco(AM, Y, tx, 0, 7.8, 7.95, a0, a1, 40).arco(AM, Y, tx, 0, 14.05, 14.2, a0, a1, 56);
    for (const a of [a0, a1]) l.linha(AM, Y, tx + 7.8 * Math.cos(a), 7.8 * Math.sin(a), tx + 14.2 * Math.cos(a), 14.2 * Math.sin(a), 0.15);
    l.zebrado(AM, Y, -23, 17.2, -15, 20.3, 1.1, 0.14);                                                          // a boca da oficina
    l.zebrado(AM, Y, 12.4, 19.4, 14.35, 22.6, 0.8, 0.12);                                                       // a porta da casa de força
    const t = [13.4, -10.6, 24.6, 4.6], cores = [VM, BR];                                                       // a área dos tanques: vermelho e branco
    l.tracejada(cores, Y, t[0], t[1], t[2], t[1], 0.18, 1.2).tracejada(cores, Y, t[2], t[1], t[2], t[3], 0.18, 1.2).tracejada(cores, Y, t[2], t[3], t[0], t[3], 0.18, 1.2).tracejada(cores, Y, t[0], t[3], t[0], t[1], 0.18, 1.2);
    for (const z of [29.2, 31.8, 34.4, 37.0]) l.ret(BR, Y, 11, z - 0.06, 16.4, z + 0.06);                       // as vagas diante do controle
    return l.geo();
  });
  // A cerca de alambrado: x de -34 a 34, z de -24 a 40, com o portão aberto no sul (x de -5 a 5).
  const CERCA = preguica(() => {
    const B = new Barras(), tela = new Lote(), X = 34, Z0 = -24, Z1 = 40, A = 2.1, TOPO = 2.42, PE = -AFUNDA, MALHA = 0.14;
    const pano = (ax, y0, az, bx, y1, bz) => { const c = Math.hypot(bx - ax, bz - az); tela.face(0xffffff, [[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], [[0, 0], [c / MALHA, 0], [c / MALHA, (y1 - y0) / MALHA], [0, (y1 - y0) / MALHA]]); };
    const lado = (ax, az, bx, bz, n, k0, k1) => {
      pano(ax, PE + 0.05, az, bx, A, bz);
      B.por(ax, A, az, bx, A, bz, 0.045).por(ax, 0.03, az, bx, 0.03, bz, 0.022);                               // o cano de cima e o arame de baixo
      for (const y of [2.2, 2.3, 2.4]) B.por(ax, y, az, bx, y, bz, 0.022);                                      // três fios de arame farpado
      for (let k = k0; k <= k1; k++) B.por(ax + (bx - ax) * k / n, PE, az + (bz - az) * k / n, ax + (bx - ax) * k / n, TOPO, az + (bz - az) * k / n, 0.065);
    };
    lado(-X, Z0, X, Z0, 22, 0, 22); lado(X, Z0, X, Z1, 21, 1, 20); lado(-X, Z0, -X, Z1, 21, 1, 20);
    lado(-X, Z1, -5, Z1, 9, 0, 8); lado(X, Z1, 5, Z1, 9, 0, 8);
    for (const s of [-1, 1]) {
      B.por(s * 5, PE, Z1, s * 5, 2.62, Z1, 0.14);                                                              // o mourão do portão
      // a folha, aberta para fora (para o sul) e um pouco além do esquadro
      const dx = 0.174 * s, dz = 0.985, L = 4.85, P = f => [s * 5 + dx * (0.12 + f * L), Z1 + dz * (0.12 + f * L)], a = P(0), b = P(1), m = P(0.5);
      B.por(a[0], 0.1, a[1], a[0], 2.08, a[1], 0.055).por(b[0], 0.1, b[1], b[0], 2.08, b[1], 0.055).por(m[0], 0.1, m[1], m[0], 2.08, m[1], 0.04);
      B.por(a[0], 0.1, a[1], b[0], 0.1, b[1], 0.055).por(a[0], 2.08, a[1], b[0], 2.08, b[1], 0.055).por(a[0], 0.1, a[1], b[0], 2.08, b[1], 0.03);
      pano(a[0], 0.1, a[1], b[0], 2.08, b[1]);
    }
    return { barras: B, tela: tela.geo() };
  });
  // As árvores: tronco e copa numa geometria só, com as cores nos vértices (a de cada árvore entra por cima, na instância).
  function copaGeo(detalhe, semente, tom) {
    const g = new T.IcosahedronGeometry(1, detalhe), P = g.attributes.position, N = g.attributes.normal, cores = new Float32Array(P.count * 3);
    for (let k = 0; k < P.count; k++) {
      v3.fromBufferAttribute(P, k).normalize();
      const f = detalhe ? 0.84 + 0.34 * U.ruido(v3.x * 1.9 + 7, v3.y * 1.9 + v3.z * 2.7 + 7, semente) : 1;      // a copa não é uma bola certinha
      N.setXYZ(k, v3.x, v3.y, v3.z); P.setXYZ(k, v3.x * f, v3.y * f * 0.86, v3.z * f);
      cor3.set(tom).multiplyScalar(0.66 + 0.34 * suave(-0.9, 0.9, v3.y));                                        // mais escura por baixo, onde a luz não entra
      cores[k * 3] = cor3.r; cores[k * 3 + 1] = cor3.g; cores[k * 3 + 2] = cor3.b;
    }
    g.setAttribute('color', new T.BufferAttribute(cores, 3));
    return g;
  }
  const tronco = n => new T.CylinderGeometry(0.42, 0.55, 1, n, 1, true);
  const geoArvore = preguica(() => {                                  // a de perto: 6,7 m, a copa em dois gomos
    const l = new Lote().por(tronco(6), 0x5e4630, 0, 1.5, 0, 0, 0, 0, 0.5, 3.0, 0.5);
    l.porM(copaGeo(1, 21, 0x5a9742), null, m4.compose(p3.set(0, 4.5, 0), q4.identity(), s3.set(2.5, 2.3, 2.5)));
    l.porM(copaGeo(0, 22, 0x528d3d), null, m4.compose(p3.set(1.3, 3.6, 0.7), q4.identity(), s3.set(1.5, 1.3, 1.5)));
    return l.geo();
  });
  const geoArvoreLonge = preguica(() => {                             // a de longe: o mesmo vulto com um quarto dos triângulos
    const l = new Lote().por(tronco(5), 0x5e4630, 0, 1.3, 0, 0, 0, 0, 0.5, 2.6, 0.5);
    l.porM(copaGeo(0, 23, 0x56923f), null, m4.compose(p3.set(0, 4.2, 0), q4.identity(), s3.set(2.5, 2.5, 2.5)));
    return l.geo();
  });
  // Onde fica cada árvore (só fora da cerca) e a sombra de cada uma. As sombras são pintadas no capim (o sol do jogo
  // não muda de lugar), e por isso as árvores do leste e do sul ficam mais longe da cerca: a sombra cai para noroeste.
  const ARVORES = preguica(() => {
    const r = U.aleatorio(301), perto = [], longe = [], sombras = [];
    const livre = (x, z, lista, dmin) => lista.every(o => Math.hypot(o.x - x, o.z - z) > dmin);
    const tinta = () => cor3.setRGB(0.82 + r() * 0.36, 0.86 + r() * 0.28, 0.72 + r() * 0.4).clone();
    const sombra = (x, z, s) => {                                    // o borrão da copa e o risco do tronco, no chão plano
      const hc = 4.4 * s, rc = 2.6 * s, ry = Math.atan2(-SOL.x, -SOL.z);
      sombras.push({ x: x - SOL.x * hc, y: 0.02 - AFUNDA, z: z - SOL.z * hc, ry, sx: rc * 2.3, sy: 1, sz: rc * 3.1 }, { x: x - SOL.x * hc * 0.45, y: 0.02 - AFUNDA, z: z - SOL.z * hc * 0.45, ry, sx: 0.7 * s, sy: 1, sz: hc * 1.0 });
    };
    for (let k = 0; k < 6000 && perto.length < 40; k++) {
      const x = (r() - 0.5) * 360, z = 8 + (r() - 0.5) * 360;
      if (x > -44 && x < 50 && z > -34 && z < 56) continue;          // fora da cerca, com folga
      if (z > 30 && x > -9 && x < 15) continue;                      // nem na pista, nem com a sombra em cima dela
      if (Math.hypot(x, z - 8) > 178 || U.ruidoFractal(x / 70 + 9, z / 70 + 3, 12, 2) < 0.5 || !livre(x, z, perto, 7.5)) continue;   // em capões
      const s = 0.8 + r() * 0.6;
      perto.push({ x, y: -AFUNDA - 0.1, z, ry: r() * 7, sx: s, sy: s * (0.9 + r() * 0.25), cor: tinta() });
      sombra(x, z, s);
    }
    for (let k = 0; k < 9000 && longe.length < 84; k++) {
      const a = r() * 2 * PI, d = 170 + r() * 330, x = d * Math.cos(a), z = d * Math.sin(a);
      if ((z > 0 && Math.abs(x) < 14) || Math.hypot(x - VILA.x, z - VILA.z) < 66) continue;
      if (U.ruidoFractal(x / 110 + 4, z / 110 + 8, 15, 2) < 0.52 || !livre(x, z, longe, 9)) continue;
      const s = 0.85 + r() * 0.7, h = alturaDoChao(x, z);
      longe.push({ x, y: h - AFUNDA - 0.4, z, ry: r() * 7, sx: s, cor: tinta() });
      if (h < 0.01) sombra(x, z, s);
    }
    for (const [s0, l0] of [[-52, -10], [-50, 22], [-26, -31], [-25, 8], [-1, -24], [0, 31], [24, -41], [25, 40], [46, 2], [47, -30], [-30, 47], [8, 52]]) {   // as da vila, entre as casas
      const p = naVila(s0, l0), s = 0.8 + r() * 0.5;
      longe.push({ x: p.x, y: p.y - 0.4, z: p.z, ry: r() * 7, sx: s, cor: tinta() });
    }
    return { perto, longe, sombras };
  });
  // As casas da vila: as paredes (com a cor de cada uma na instância) e o telhado de duas águas, em geometrias separadas.
  const geoCasa = preguica(() => {                                    // 7 x 3,2 x 6 m (antes do aumento), a frente para +Z; as paredes descem 1,5 m para cobrir o desnível do morro
    const l = new Lote(), W = 3.5, D = 3, H = 3.2, B = -1.5, R = 1.7, vb = B / H, fr = [[0, vb], [0.5, vb], [0.5, 1], [0, 1]], ld = [[0.5, vb], [1, vb], [1, 1], [0.5, 1]], liso = [[0.52, 0.97], [0.54, 0.97], [0.53, 0.99]];
    l.face(0xffffff, [[-W, B, D], [W, B, D], [W, H, D], [-W, H, D]], fr).face(0xffffff, [[W, B, -D], [-W, B, -D], [-W, H, -D], [W, H, -D]], fr);
    l.face(0xffffff, [[W, B, D], [W, B, -D], [W, H, -D], [W, H, D]], ld).face(0xffffff, [[-W, B, -D], [-W, B, D], [-W, H, D], [-W, H, -D]], ld);
    l.face(0xffffff, [[W, H, D], [W, H, -D], [W, H + R, 0]], liso).face(0xffffff, [[-W, H, -D], [-W, H, D], [-W, H + R, 0]], liso);   // as empenas
    return l.geo();
  });
  const geoTelhado = preguica(() => {                                 // beiral de 40 cm; a cumeeira corre na largura da casa
    const l = new Lote(), W = 3.9, D = 3.5, H = 3.1, R = 1.9, uv = [[0, 0], [8, 0], [8, 4], [0, 4]];
    l.face(0xffffff, [[-W, H, D], [W, H, D], [W, H + R, 0], [-W, H + R, 0]], uv).face(0xffffff, [[W, H, -D], [-W, H, -D], [-W, H + R, 0], [W, H + R, 0]], uv);
    return l.geo();
  });
  const CASAS = preguica(() => {
    const r = U.aleatorio(77), casas = [], telhados = [];
    const cores = ['#f2c94c', '#f4f1e6', '#f29bb5', '#5c8fd6', '#f4f1e6', '#7fcfc0', '#f4f1e6', '#f2a65a', '#f4f1e6', '#5c8fd6', '#f2c94c', '#f29bb5', '#f4f1e6', '#c3a6e0'];
    const lugares = [[-38, -32], [-38, -16], [-38, 0], [-38, 16], [-38, 32], [-13, -40], [-13, -24], [-13, 24], [-13, 40], [12, -30], [12, -13], [12, 31], [36, -24], [36, 22]];
    lugares.forEach(([s, l], k) => {
      const p = naVila(s + (r() - 0.5) * 3, l + (r() - 0.5) * 3), ry = RUMO_DA_VILA + (r() - 0.5) * 0.3, G = 1.4, sx = G * (0.9 + r() * 0.25), sy = G * (0.95 + r() * 0.15), tom = 0.86 + r() * 0.24;   // (G: casas 40% maiores, para se lerem de longe)
      casas.push({ x: p.x, y: p.y, z: p.z, ry, sx, sy, sz: G, cor: cores[k] });
      telhados.push({ x: p.x, y: p.y, z: p.z, ry, sx, sy, sz: G, cor: cor3.setRGB(tom, tom, tom).clone() });
    });
    return { casas, telhados };
  });
  // Os sólidos parados do cenário, em três lotes: concreto e aço pintado (fazem sombra) e o que está longe (não faz).
  const SOLIDOS = preguica(() => {
    const lc = new Lote(), lp = new Lote(), ll = new Lote(), CONC = 0xc4c1b8, BORDA = 0xb3b0a7;
    // a beirada da laje da calçada, até o capim
    lc.rep(30, 0.2).caixa(BORDA, 60.2, 0.08, 0.1, 0, -0.04, -18.05).caixa(BORDA, 60.2, 0.08, 0.1, 0, -0.04, 38.05).caixa(BORDA, 0.1, 0.08, 56, -30.05, -0.04, 10).caixa(BORDA, 0.1, 0.08, 56, 30.05, -0.04, 10);
    // a casamata do controle, em (22; 33): construída com a frente para +Z e girada para a frente dar para oeste
    const mc = matriz(22, 0, 33, -PI / 2);
    lc.base(mc).rep(6, 1.2).por(FRUSTO(), CONC, 0, 1.45, 0, 0, 0, 0, 5.0, 2.9, 5.6);                             // as paredes grossas, inclinadas
    lc.rep(3, 0.3).caixa(BORDA, 5.6, 0.34, 6.2, 0, 3.07, 0.05);                                                 // a laje do teto, com beiral
    lc.rep(1, 1).caixa(CONC, 1.5, 2.3, 0.5, -1.35, 1.15, 2.62).caixa(CONC, 2.7, 0.9, 0.5, 1.0, 1.72, 2.6).caixa(BORDA, 1.7, 0.1, 0.9, -1.35, 0.05, 3.2);   // o portal, a moldura da janela e o degrau
    lp.base(mc).caixa(0x586672, 0.98, 2.06, 0.06, -1.35, 1.07, 2.88).caixa(0xd8a81e, 0.05, 0.18, 0.05, -1.0, 1.05, 2.93);   // a porta de aço e o puxador
    lp.caixa(0x1c2833, 2.3, 0.5, 0.05, 1.0, 1.72, 2.86).caixa(0xd9dcdf, 2.34, 0.52, 0.08, 0, 2.6, 2.7);        // o vidro escuro da janela estreita e a chapa da placa
    lp.caixa(0x2a2c30, 0.3, 0.1, 0.16, -1.35, 2.42, 2.9);                                                        // a luminária da porta
    lp.caixa(0xd9dcdf, 1.0, 0.6, 0.7, -1.3, 3.54, -1.6).caixa(0x3c4046, 0.9, 0.04, 0.6, -1.3, 3.86, -1.6);      // o ar-condicionado no teto
    lp.barra(0xb9bec4, -2.3, 3.24, 2.5, -2.3, 6.8, 2.5, 0.04, 6).cil(0x3c4046, 0.07, 0.3, -2.3, 3.39, 2.5);     // a antena de vareta
    lp.cil(0x8d949c, 0.11, 1.0, 1.2, 3.74, -1.2).caixa(0x4a5058, 0.5, 0.12, 0.5, 1.2, 3.3, -1.2);               // o pedestal da parabólica
    const md = new T.Matrix4().compose(new T.Vector3(1.2, 4.3, -1.2), new T.Quaternion().setFromUnitVectors(EY, new T.Vector3(-0.533, 0.766, 0.353).normalize()), new T.Vector3(1, 1, 1));
    lp.base(new T.Matrix4().multiplyMatrices(mc, md));                                                          // a parabólica, apontada para o céu por cima do foguete
    lp.porM(PRATO()[0], 0xdfe2e4, m4.identity()).porM(PRATO()[1], 0xf3f3ee, m4.identity());
    for (let k = 0; k < 3; k++) { const a = k * 2 * PI / 3 + 0.5; lp.barra(0x8d949c, 1.08 * Math.cos(a), 0.4, 1.08 * Math.sin(a), 0, 0.98, 0, 0.03); }
    lp.cil(0x3c4046, 0.09, 0.22, 0, 0.95, 0, 0, 0, 0, 8).cil(0x4a5058, 0.17, 0.26, 0, -0.1, 0, 0, 0, 0, 10);
    lp.base(null);
    // a igrejinha da vila: a nave, a torre com o campanário e a cruz
    const pi = naVila(20, 4), BRANCO = 0xf4f1e6, TELHA = 0xa9523a;
    ll.base(matriz(pi.x, pi.y, pi.z, RUMO_DA_VILA, 1.3));                                                       // (um pouco maior que o natural, como as casas: é para ser lida de 350 m)
    ll.caixa(BRANCO, 7.5, 6.5, 13, 0, 1.75, -3).por(PRISMA(), TELHA, 0, 5, -3, 0, 0, 0, 8.3, 2.6, 13.8);
    ll.caixa(BRANCO, 3.8, 15.5, 3.8, 0, 6.25, 5).caixa(0x1d3f8f, 3.9, 0.35, 3.9, 0, 10.1, 5).caixa(BRANCO, 4.1, 0.3, 4.1, 0, 14.15, 5);
    ll.caixa(0x2a2f38, 1.2, 1.9, 3.86, 0, 12.1, 5).caixa(0x2a2f38, 3.86, 1.9, 1.2, 0, 12.1, 5);                 // as janelas do sino
    ll.por(PIRAMIDE(), TELHA, 0, 16.4, 5, 0, 0, 0, 4.1, 4.2, 4.1);
    ll.caixa(BRANCO, 0.16, 1.7, 0.16, 0, 19.2, 5).caixa(BRANCO, 0.9, 0.16, 0.16, 0, 19.5, 5);                   // a cruz
    ll.caixa(0x4a2f1d, 1.5, 2.6, 0.1, 0, 1.3, 6.92).cil(0x2a2f38, 0.6, 0.1, 0, 6.6, 6.9, PI / 2, 0, 0, 14);     // a porta e a janela redonda
    ll.base(null);
    return { concreto: lc.geo(), pintado: lp.geo(), longe: ll.geo(), placa: new T.Vector3(0, 2.6, 2.745).applyMatrix4(mc) };
  });
  const NUVENS = [   // x, z, altura, comprimento, largura, giro
    [-520, -640, 520, 430, 250, 0.3], [380, -860, 600, 520, 290, -0.2], [900, -260, 560, 390, 230, 0.5], [-940, 120, 640, 560, 310, 0.1], [-300, 760, 540, 440, 260, -0.4],
    [640, 560, 700, 600, 330, 0.2], [-1100, -700, 720, 520, 300, 0.6], [150, -330, 760, 340, 210, -0.1], [1150, 420, 620, 460, 270, 0.35]];

  // ---------- o cenário ----------
  E.cenarioDaBase = function () {
    const grupo = new T.Group(), NEVOA = new T.Color(HORIZONTE), uNevoa = { value: NEVOA.clone() };
    // A névoa do horizonte, cozida no material do chão e da pista. São duas contas, e vale a que encobre mais:
    // a da beirada — longe do eixo da base o chão vira a cor do céu no horizonte, até ficar igual a ela na beira
    // do disco (de cima, o disco não mostra a beira); e a do ar — o que está longe de quem olha esmaece (os morros),
    // menos quando se olha do alto, onde o ar é ralo. Vai depois do tom de cor, porque o céu não passa por ele.
    // Com `manchas`, as duas texturas de manchas entram por cima do capim.
    function comNevoa(material, manchas) {
      material.onBeforeCompile = sh => {
        sh.uniforms.uNevoa = uNevoa;
        if (manchas) { sh.uniforms.tManchas = { value: texManchas() }; sh.uniforms.tMalhas = { value: texMalhas() }; }
        sh.vertexShader = 'varying vec2 vCen;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvCen = position.xz;');
        let f = 'varying vec2 vCen;\nuniform vec3 uNevoa;\n' + (manchas ? 'uniform sampler2D tManchas;\nuniform sampler2D tMalhas;\n' : '') + sh.fragmentShader;
        if (manchas) f = f.replace('#include <map_fragment>', '#include <map_fragment>\n\tdiffuseColor.rgb *= texture2D( tManchas, vCen / 2800.0 + 0.5 ).rgb * 2.0 * texture2D( tMalhas, mat2( 0.84, 0.54, -0.54, 0.84 ) * vCen / 190.0 ).rgb * 2.0;');
        sh.fragmentShader = f.replace('#include <fog_fragment>', [
          'float nevBeira = smoothstep( 850.0, 1390.0, length( vCen ) );',
          'float nevLonge = length( vViewPosition ) / 800.0;',
          'float nevAr = 1.0 - exp( - nevLonge * nevLonge * exp( - max( cameraPosition.y, 0.0 ) / 400.0 ) );',
          'gl_FragColor.rgb = mix( gl_FragColor.rgb, linearToOutputTexel( vec4( uNevoa, 1.0 ) ).rgb, 1.0 - ( 1.0 - nevBeira ) * ( 1.0 - nevAr ) );',
          '#include <fog_fragment>'].join('\n\t'));
      };
      material.customProgramCacheKey = () => manchas ? 'cenario-nevoa-manchas' : 'cenario-nevoa';
      return material;
    }
    // o céu: pintado por dentro, desenhado antes de tudo e sem gravar profundidade (as estrelas do jogo aparecem através
    // dele). A cor dos vértices é o que escurecer() mexe: a metade de cima é o céu; a de baixo, a bruma sobre o chão.
    const geoCeu = new T.SphereGeometry(1600, 24, 12), posCeu = geoCeu.attributes.position, corCeu = new T.Float32BufferAttribute(new Float32Array(posCeu.count * 3).fill(1), 3);
    geoCeu.setAttribute('color', corCeu);
    const ceu = new T.Mesh(geoCeu, U.luminoso({ map: texCeu(), vertexColors: true, side: T.BackSide, fog: false, depthWrite: false }));
    ceu.renderOrder = -1000; semSombra(ceu); grupo.add(ceu);
    // o chão, a calçada, a pista e a tinta
    semSombra(U.malha(grupo, geoChao(), comNevoa(U.mat(0xffffff, { map: texCapim(), roughness: 1 }), true)));
    semSombra(U.malha(grupo, geoPavimento(), U.mat(0xffffff, { map: texLaje(), vertexColors: true, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })));
    semSombra(U.malha(grupo, geoPista(), comNevoa(U.mat(0xffffff, { map: texBrita(), vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 }))));
    semSombra(U.malha(grupo, geoTinta(), U.mat(0xffffff, { vertexColors: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 })));
    // a cerca: os postes e os canos fazem sombra; a tela, não (na sombra ela viraria um borrão)
    const cerca = CERCA();
    cerca.barras.malha(grupo, U.mat(0xb4bac0, { roughness: 0.55, metalness: 0.2 }));
    const tela = semSombra(U.malha(grupo, cerca.tela, U.mat(0xbcc2c8, { alphaMap: texAlambrado(), transparent: true, depthWrite: false, side: T.DoubleSide, roughness: 0.5, metalness: 0.2 })));
    tela.renderOrder = -1;
    // as árvores e as sombras delas
    const arvores = ARVORES(), verde = U.mat(0xffffff, { vertexColors: true, roughness: 1 });
    semSombra(instancias(grupo, geoArvore(), verde, arvores.perto));
    semSombra(instancias(grupo, geoArvoreLonge(), verde, arvores.longe));
    const sombras = instancias(grupo, new T.PlaneGeometry(1, 1).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: 0x0b1408, alphaMap: texSombra(), transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), arvores.sombras);
    sombras.receiveShadow = false; sombras.renderOrder = -3;
    // a vila
    const casas = CASAS();
    semSombra(instancias(grupo, geoCasa(), U.mat(0xffffff, { map: texFachada(), roughness: 0.9 }), casas.casas));
    semSombra(instancias(grupo, geoTelhado(), U.mat(0xffffff, { map: texTelha(), roughness: 0.85, side: T.DoubleSide }), casas.telhados));
    // a casamata do controle, a beirada da calçada, a igrejinha
    const solidos = SOLIDOS();
    U.malha(grupo, solidos.concreto, concreto()); U.malha(grupo, solidos.pintado, pintado()); semSombra(U.malha(grupo, solidos.longe, pintado()));
    const placa = U.malha(grupo, new T.PlaneGeometry(2.2, 0.42), U.mat(0xffffff, { map: texLetreiro('CONTROLE', 512, 98, '#1d3f8f', '#ffffff'), roughness: 0.55 }), solidos.placa.x, solidos.placa.y, solidos.placa.z);
    placa.rotation.y = -PI / 2;
    // as nuvens: chapas deitadas de três camadas (o miolo cinzento por baixo, o branco por cima), que o vento leva para leste
    const camadas = [], nPos = [], nUv = [], nCor = [], nIdx = [], sorte = U.aleatorio(64);
    NUVENS.forEach((n, i) => {
      for (const [dy, esc, cinza, solta] of [[32, 0.8, 1, 50], [16, 1, 1, 0], [0, 0.5, 0.88, 0]]) {             // (de cima para baixo: é a ordem certa para quem olha do chão)
        const q = camadas.length, cel = (i + q) % 4, u0 = (cel % 2) * 0.5 + 0.006, v0 = (cel >> 1) * 0.5 + 0.006, u1 = u0 + 0.488, v1 = v0 + 0.488;
        camadas.push({ x: n[0] + (sorte() - 0.5) * solta, z: n[1] + (sorte() - 0.5) * solta, y: n[2] + dy, mc: n[3] * esc / 2, ml: n[4] * esc / 2, cos: Math.cos(n[5]), sen: Math.sin(n[5]) });
        nPos.push(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0); nUv.push(u0, v0, u1, v0, u1, v1, u0, v1);
        for (let k = 0; k < 4; k++) nCor.push(cinza, cinza * 1.02, cinza * 1.06);
        nIdx.push(q * 4, q * 4 + 2, q * 4 + 1, q * 4, q * 4 + 3, q * 4 + 2);
      }
    });
    const geoNuvens = new T.BufferGeometry(), posNuvens = new T.Float32BufferAttribute(nPos, 3);
    geoNuvens.setAttribute('position', posNuvens); geoNuvens.setAttribute('uv', new T.Float32BufferAttribute(nUv, 2)); geoNuvens.setAttribute('color', new T.Float32BufferAttribute(nCor, 3)); geoNuvens.setIndex(nIdx);
    geoNuvens.boundingSphere = new T.Sphere(new T.Vector3(0, 600, 0), 2600);                                    // (elas andam: a esfera cobre o caminho inteiro)
    const nuvens = new T.Mesh(geoNuvens, U.luminoso({ alphaMap: texNuvens(), vertexColors: true, transparent: true, opacity: 0.94, depthWrite: false, side: T.DoubleSide }));
    nuvens.renderOrder = -2; semSombra(nuvens); grupo.add(nuvens);
    function animar(t) {
      const LIM = 1400, VENTO = 2.6;
      camadas.forEach((c, q) => {
        const x = ((c.x + VENTO * t + LIM) % (2 * LIM) + 2 * LIM) % (2 * LIM) - LIM, f = suave(LIM, LIM - 260, Math.abs(x));   // some encolhendo na volta, lá longe
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], k) => { const dx = a * c.mc * f, dz = b * c.ml * f; posNuvens.setXYZ(q * 4 + k, x + dx * c.cos - dz * c.sen, c.y, c.z + dx * c.sen + dz * c.cos); });
      });
      posNuvens.needsUpdate = true;
    }
    animar(0);
    // f = 0: o céu de dia; f = 1: o preto do espaço. Escurece o céu (o azul vai embora por último), do horizonte para
    // cima. Do horizonte para baixo fica a bruma sobre o chão, que é o que esconde a beira do disco: ela não apaga, só
    // vai do claro do horizonte para o tom da terra vista de longe — lá de cima vê-se o chão claro debaixo de um céu
    // preto, e não uma ilha verde no escuro. As nuvens somem aos poucos.
    const TERRA_LONGE = new T.Color('#9bb8a8'), bruma = new T.Color();
    function escurecer(f) {
      f = Math.min(1, Math.max(0, Number(f) || 0));
      const k = (1 - f) * (1 - f), r = Math.pow(k, 1.3), g = Math.pow(k, 1.12);
      bruma.copy(NEVOA).lerp(TERRA_LONGE, suave(0, 0.7, f)).multiplyScalar(1 - 0.25 * f);
      const br = bruma.r / NEVOA.r, bg = bruma.g / NEVOA.g, bb = bruma.b / NEVOA.b;
      for (let i = 0; i < posCeu.count; i++) { if (posCeu.getY(i) > 1) corCeu.setXYZ(i, r, g, k); else corCeu.setXYZ(i, br, bg, bb); }
      corCeu.needsUpdate = true;
      uNevoa.value.copy(bruma);
      nuvens.material.opacity = 0.94 * Math.max(0, 1 - f * 1.5);
      nuvens.visible = nuvens.material.opacity > 0.01;
    }
    return { grupo, ceu, escurecer, animar, alturaDoChao, controle: { x1: 19.1, x2: 24.9, z1: 30.4, z2: 35.6 } };
  };

  // ---------- o poste de luz ----------
  const MASTROS = {};
  function geosDoMastro(H) {
    if (MASTROS[H]) return MASTROS[H];
    const l = new Lote(), lentes = new Lote(), GALV = 0x9da3a9, ESC = 0x2a2c30, yb = 0.45, yt = H - 1.5, lb = 0.36, lt = 0.2;
    const meia = y => lb + (lt - lb) * (y - yb) / (yt - yb), cantos = a => [[-a, -a], [a, -a], [a, a], [-a, a]];
    l.caixa(0xb9b6ad, 0.92, yb, 0.92, 0, yb / 2, 0);                                                            // a sapata de concreto
    for (const [x, z] of cantos(1)) l.barra(GALV, x * lb, yb, z * lb, x * lt, yt, z * lt, 0.075).caixa(ESC, 0.16, 0.03, 0.16, x * lb, yb + 0.015, z * lb);
    const n = Math.max(3, Math.round((yt - yb) / 1.55));             // a treliça: um quadro por nível e uma diagonal por face, alternando
    for (let j = 0; j <= n; j++) {
      const y0 = yb + (yt - yb) * j / n, y1 = yb + (yt - yb) * (j + 1) / n, c0 = cantos(meia(y0)), c1 = cantos(meia(y1));
      for (let k = 0; k < 4; k++) {
        const k2 = (k + 1) % 4;
        l.barra(GALV, c0[k][0], y0, c0[k][1], c0[k2][0], y0, c0[k2][1], 0.045);
        if (j < n) { if ((j + k) % 2) l.barra(GALV, c0[k][0], y0, c0[k][1], c1[k2][0], y1, c1[k2][1], 0.04); else l.barra(GALV, c0[k2][0], y0, c0[k2][1], c1[k][0], y1, c1[k][1], 0.04); }
      }
    }
    // a escada de marinheiro na face de trás
    for (const s of [-0.17, 0.17]) l.barra(GALV, s, yb + 0.2, -lb - 0.07, s, yt, -lt - 0.07, 0.035);
    for (let y = yb + 0.5; y < yt - 0.1; y += 0.45) l.caixa(GALV, 0.34, 0.028, 0.028, 0, y, -meia(y) - 0.07);
    // a plataforma de manutenção, atrás dos refletores, com o guarda-corpo
    l.caixa(0x5d646c, 1.7, 0.06, 1.25, 0, yt + 0.03, -0.3);
    for (const [x, z] of [[-0.82, -0.9], [0.82, -0.9], [-0.82, 0.3], [0.82, 0.3]]) l.caixa(GALV, 0.045, 1.0, 0.045, x, yt + 0.56, z);
    l.caixa(GALV, 1.68, 0.045, 0.045, 0, yt + 1.05, -0.9).caixa(GALV, 0.045, 0.045, 1.24, -0.82, yt + 1.05, -0.3).caixa(GALV, 0.045, 0.045, 1.24, 0.82, yt + 1.05, -0.3).caixa(GALV, 1.68, 0.035, 0.035, 0, yt + 0.55, -0.9);
    // o quadro dos refletores: duas fileiras de quatro, viradas para +Z e para baixo
    const zq = 0.26, T0 = 0.5;
    for (const x of [-1.72, 1.72]) l.caixa(GALV, 0.07, 1.42, 0.07, x, H - 0.69, zq).barra(GALV, x, yt + 0.12, zq, Math.sign(x) * lt, yt - 1.3, lt, 0.05);
    for (const y of [H - 1.36, H - 0.69, H - 0.02]) l.caixa(GALV, 3.5, 0.06, 0.06, 0, y, zq);
    for (const y of [H - 1.0, H - 0.34]) for (const x of [-1.26, -0.42, 0.42, 1.26]) {
      l.caixa(GALV, 0.08, 0.34, 0.2, x, y, zq + 0.1).caixa(ESC, 0.62, 0.5, 0.3, x, y, zq + 0.3, T0).caixa(ESC, 0.66, 0.03, 0.2, x, y + 0.127, zq + 0.62, T0);   // o garfo, a caixa e a aba
      lentes.caixa(0xffffff, 0.54, 0.42, 0.02, x, y - 0.155 * Math.sin(T0), zq + 0.3 + 0.155 * Math.cos(T0), T0);
    }
    l.caixa(0x6a7077, 0.42, 0.56, 0.2, 0, 1.5, lb + 0.08).barra(ESC, 0.1, 1.78, lb + 0.02, lt + 0.02, yt, lt + 0.02, 0.035, 6);   // o quadro de força e o cabo que sobe
    l.barra(0xb9bec4, 0, H, zq, 0, H + 1.3, zq, 0.035, 6).cil(0xc7362b, 0.08, 0.16, 0.5, H + 0.1, zq);          // o para-raios e a lâmpada de topo
    return (MASTROS[H] = { estrutura: l.geo(), lentes: lentes.geo() });
  }
  E.mastroDeLuz = function (altura) {
    const H = altura || 22, geos = geosDoMastro(H), grupo = new T.Group();
    const lente = U.mat(0xc9ced2, { emissive: 0xfff1cf, emissiveIntensity: 0, roughness: 0.3 });               // (um material por poste: cada um acende sozinho)
    U.malha(grupo, geos.estrutura, pintado());
    semSombra(U.malha(grupo, geos.lentes, lente));
    function luz(ligada) { lente.emissiveIntensity = ligada ? 3 : 0; lente.color.set(ligada ? 0xfff4d6 : 0xc9ced2); }
    return { grupo, altura: H, luz };
  };

  // ---------- o relógio da contagem ----------
  // Sete segmentos, mais a haste do meio (inteira, h, ou curta, i) para o T e o +.
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', T: 'ah', '+': 'gi' };
  function casasDaContagem(L, texto) {                               // onde cai cada letra, numa tela de L pontos de largura
    const LD = L * 0.076, VAO = L * 0.0215, LP = L * 0.033, lista = [];
    let total = -VAO; for (const ch of texto) total += (ch === ':' ? LP : LD) + VAO;
    let x = (L - total) / 2;
    for (const ch of texto) { const w = ch === ':' ? LP : LD; lista.push({ ch, x, w }); x += w + VAO; }
    return lista;
  }
  function pintaContagem(g, L, A, texto) {
    const AD = A * 0.58, e = AD * 0.115, y = (A - AD) / 2, ym = y + AD / 2, yf = y + AD;
    g.setTransform(1, 0, 0, 1, 0, 0); g.shadowBlur = 0; g.fillStyle = '#070707'; g.fillRect(0, 0, L, A);
    g.transform(1, 0, -0.09, 1, 0.09 * A / 2, 0);                    // os algarismos um pouco deitados, como nos mostradores
    const hor = (x0, x1, yy) => { g.beginPath(); g.moveTo(x0, yy); g.lineTo(x0 + e / 2, yy - e / 2); g.lineTo(x1 - e / 2, yy - e / 2); g.lineTo(x1, yy); g.lineTo(x1 - e / 2, yy + e / 2); g.lineTo(x0 + e / 2, yy + e / 2); g.fill(); };
    const ver = (xx, y0, y1) => { g.beginPath(); g.moveTo(xx, y0); g.lineTo(xx + e / 2, y0 + e / 2); g.lineTo(xx + e / 2, y1 - e / 2); g.lineTo(xx, y1); g.lineTo(xx - e / 2, y1 - e / 2); g.lineTo(xx - e / 2, y0 + e / 2); g.fill(); };
    const seg = (s, x, w) => {
      const x0 = x + e * 0.62, x1 = x + w - e * 0.62, f = e * 0.12;
      if (s === 'a') hor(x0, x1, y + e / 2); else if (s === 'g') hor(x0, x1, ym); else if (s === 'd') hor(x0, x1, yf - e / 2);
      else if (s === 'f') ver(x + e / 2, y + e * 0.6, ym - f); else if (s === 'e') ver(x + e / 2, ym + f, yf - e * 0.6);
      else if (s === 'b') ver(x + w - e / 2, y + e * 0.6, ym - f); else if (s === 'c') ver(x + w - e / 2, ym + f, yf - e * 0.6);
      else if (s === 'h') ver(x + w / 2, y + e * 0.9, yf - e * 0.1); else if (s === 'i') ver(x + w / 2, y + AD * 0.24, yf - AD * 0.24);
    };
    const casas = casasDaContagem(L, texto);
    g.fillStyle = '#1d1204';                                         // os segmentos apagados, que mal se veem
    for (const c of casas) if (c.ch !== ':' && c.ch !== ' ') for (const s of 'abcdefg') seg(s, c.x, c.w);
    g.fillStyle = '#ffb21e'; g.shadowColor = '#ff8400'; g.shadowBlur = A * 0.07;   // os acesos, em âmbar
    for (const c of casas) {
      if (c.ch === ':') { for (const yy of [y + AD * 0.3, y + AD * 0.7]) { g.beginPath(); g.arc(c.x + c.w / 2, yy, e * 0.62, 0, 7); g.fill(); } continue; }
      for (const s of SEG[c.ch] || '') seg(s, c.x, c.w);
    }
    g.setTransform(1, 0, 0, 1, 0, 0); g.shadowBlur = 0;
  }
  E.relogioDeContagem = function () {
    const grupo = new T.Group(), lc = new Lote(), lp = new Lote(), PRETO = 0x17181b, ALU = 0xb9bec4, PADRAO = 'T-00:00:10';
    lc.rep(4, 0.4).caixa(0xc4c1b8, 4.5, 0.26, 0.74, 0, 0.13, 0);                                                // a base baixa de concreto
    for (const x of [-1.55, 1.55]) lp.caixa(0x4a5058, 0.34, 0.38, 0.36, x, 0.45, 0).caixa(0x2a2c30, 0.46, 0.03, 0.48, x, 0.275, 0);   // os dois pés de aço
    lp.por(U.caixaSuave(4.2, 1.3, 0.36, 0.035), PRETO, 0, 1.27, 0);                                             // o painel preto
    lp.caixa(ALU, 4.2, 0.045, 0.03, 0, 1.897, 0.19).caixa(ALU, 4.2, 0.045, 0.03, 0, 0.643, 0.19).caixa(ALU, 0.045, 1.21, 0.03, -2.077, 1.27, 0.19).caixa(ALU, 0.045, 1.21, 0.03, 2.077, 1.27, 0.19);   // a moldura da frente
    for (const x of [-1.2, 1.2]) lp.caixa(0x2a2c30, 0.9, 0.5, 0.02, x, 1.3, -0.185);                             // as grades de ventilação, atrás
    for (const x of [-1.2, 1.2]) for (let k = 0; k < 5; k++) lp.caixa(0x4a5058, 0.8, 0.025, 0.02, x, 1.12 + k * 0.09, -0.195);
    lp.barra(0x2a2c30, 1.85, 0.62, -0.12, 1.85, 0.26, -0.12, 0.05, 8);                                          // o cabo de força que desce para a base
    U.malha(grupo, lc.geo(), concreto()); U.malha(grupo, lp.geo(), pintado());
    // o mostrador: 3,9 x 0,975 m (4 para 1). A legenda fica numa tira à parte, pintada no painel (com a tela apagada ela continua lá).
    const tex = U.textura(1024, 256, g => pintaContagem(g, 1024, 256, PADRAO)), fino = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };
    const tela = new T.Mesh(new T.PlaneGeometry(3.9, 0.975), U.luminoso(Object.assign({ map: tex }, fino)));
    tela.position.set(0, 1.36, 0.184); grupo.add(tela);
    const legenda = U.textura(1024, 42, (g, l, a) => {
      g.fillStyle = '#17181b'; g.fillRect(0, 0, l, a);
      const c = casasDaContagem(l, PADRAO); g.fillStyle = '#d9dcdf'; g.font = '700 26px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      ['HORAS', 'MINUTOS', 'SEGUNDOS'].forEach((s, k) => { const p = c[2 + k * 3], q = c[3 + k * 3]; g.fillText(s, (p.x + q.x + q.w) / 2, a / 2 + 2); });
    });
    U.malha(grupo, new T.PlaneGeometry(3.9, 0.16), U.mat(0xffffff, Object.assign({ map: legenda, roughness: 0.7 }, fino)), 0, 0.765, 0.183);
    // escreve outro texto no mostrador, com os mesmos algarismos (por exemplo 'T-00:00:09' ou 'T+00:01:30')
    function mostrar(texto) { pintaContagem(tex.image.getContext('2d'), 1024, 256, String(texto)); tex.needsUpdate = true; tela.material.map = tex; }
    return { grupo, largura: 4.2, tela, mostrar };
  };

  // ---------- o mastro da bandeira ----------
  E.mastroDaBandeira = function () {
    const grupo = new T.Group(), lp = new Lote(), ACO = 0xd9dcdf, H = 8, L = 2.1, A = 1.45, X0 = 0.07, Y0 = H - 0.14 - A;
    lp.cil(0xb9b6ad, 0.24, 0.12, 0, 0.06, 0, 0, 0, 0, 16).cil(0x8d949c, 0.1, 0.1, 0, 0.17, 0, 0, 0, 0, 12);    // a base de concreto e o colar
    lp.por(new T.CylinderGeometry(0.035, 0.055, H, 12), ACO, 0, H / 2, 0);                                      // o mastro, mais fino em cima
    lp.por(new T.SphereGeometry(0.075, 12, 8), 0xc9962a, 0, H + 0.06, 0);                                       // a bola dourada
    lp.barra(0xe9ebed, 0.07, 1.25, 0, 0.055, H - 0.1, 0, 0.012, 5).caixa(0x8d949c, 0.03, 0.05, 0.14, 0.075, 1.22, 0).caixa(0x8d949c, 0.06, 0.05, 0.05, 0.04, H - 0.1, 0);   // a adriça, o cunho e a roldana
    U.malha(grupo, lp.geo(), pintado());
    // o pano: preso no mastro pelo lado de -X, solto para +X (o vento vem do oeste, como o das nuvens)
    const NX = 16, NY = 8, geo = new T.PlaneGeometry(L, A, NX, NY), P = geo.attributes.position, repouso = Float32Array.from(P.array);
    const pano = U.malha(grupo, geo, U.mat(0xffffff, { map: U.textura(512, 350, (g, l, a) => U.bandeira(g, 0, 0, l, a)), side: T.DoubleSide, roughness: 0.85 }), X0 + L / 2, Y0 + A / 2, 0);
    function animar(t) {
      for (let k = 0; k < P.count; k++) {
        const x = repouso[k * 3], y = repouso[k * 3 + 1], u = x / L + 0.5, v = y / A + 0.5, solta = Math.min(1, u * 2.5);   // (u = 0 no mastro: ali o pano não sai do lugar)
        const z = solta * (0.15 * Math.sin(7.5 * u - 5.4 * t + 1.1 * v) + 0.06 * Math.sin(13 * u - 8.3 * t - 2.3 * v) + 0.05 * u * Math.sin(2.1 * t));
        P.setXYZ(k, x - 0.05 * u * u * (1 + Math.sin(3.1 * t + 2 * v)), y - 0.11 * u * u + 0.025 * u * Math.sin(9 * u - 6.2 * t), z);
      }
      P.needsUpdate = true; geo.computeVertexNormals();
    }
    animar(0);
    return { grupo, altura: H, pano, animar };
  };
})();

/* O espaço (desafio 10) — o módulo lunar "Gavião", o rover "Tatu" e os objetos da missão.
 *
 * Inspirados no módulo lunar da Apollo, no jipe lunar (LRV) das Apollo 15–17 e nos rovers robóticos.
 * Metros, +Y para cima, a frente dos veículos é -Z. Nada de luz nem de relógio aqui dentro: o que se
 * mexe com o tempo está em animar(t). As peças paradas de cada parte são juntadas numa malha só por
 * material (ver `lote`), para o modelo custar poucas chamadas de desenho.
 */
(() => {
  'use strict';
  const T = THREE, E = window.espacoModelos = window.espacoModelos || {}, U = E.util;
  const PI = Math.PI, COR = U.COR;
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const mistura = (a, b, f) => a + (b - a) * f;
  const limita = f => Math.max(0, Math.min(1, f === undefined ? 1 : Number(f) || 0));
  const suave = f => f * f * (3 - 2 * f);

  // O que é igual em todas as cópias (texturas, materiais, geometrias) é feito uma vez só.
  const guardado = {};
  const unico = (nome, cria) => guardado[nome] || (guardado[nome] = cria());

  // ---------- geometrias de medida 1, esticadas na hora de usar ----------
  const G = {
    caixa: () => unico('gCaixa', () => new T.BoxGeometry(1, 1, 1)),
    cil: () => unico('gCil', () => new T.CylinderGeometry(1, 1, 1, 12)),
    cil6: () => unico('gCil6', () => new T.CylinderGeometry(1, 1, 1, 6, 1, true)),      // escora fina: sem tampas
    cil20: () => unico('gCil20', () => new T.CylinderGeometry(1, 1, 1, 20)),
    esfera: () => unico('gEsfera', () => new T.SphereGeometry(1, 12, 8)),
    cone: () => unico('gCone', () => new T.CylinderGeometry(0.45, 1, 1, 10, 1, true)),  // tubeirinha aberta
  };

  // Junta geometrias (já sem índice) numa só.
  function juntar(lista) {
    let n = 0;
    for (const g of lista) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let o = 0;
    for (const g of lista) {
      const c = g.attributes.position.count;
      pos.set(g.attributes.position.array.subarray(0, c * 3), o * 3);
      if (g.attributes.normal) nor.set(g.attributes.normal.array.subarray(0, c * 3), o * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array.subarray(0, c * 2), o * 2);
      o += c;
      g.dispose();
    }
    const r = new T.BufferGeometry();
    r.setAttribute('position', new T.BufferAttribute(pos, 3));
    r.setAttribute('normal', new T.BufferAttribute(nor, 3));
    r.setAttribute('uv', new T.BufferAttribute(uv, 2));
    return r;
  }
  // Um lote de peças paradas: cada material vira uma malha só (uma chamada de desenho em vez de dezenas).
  function lote() {
    const porMat = new Map(), m4 = new T.Matrix4(), q = new T.Quaternion(), eu = new T.Euler(), p = new T.Vector3(), s = new T.Vector3(), cima = V(0, 1, 0), d = new T.Vector3();
    const L = {
      m4(geo, material, m) {
        const g = geo.index ? geo.toNonIndexed() : geo.clone();
        g.applyMatrix4(m);
        if (!porMat.has(material)) porMat.set(material, []);
        porMat.get(material).push(g);
        return L;
      },
      // peça em (x, y, z), girada (rx, ry, rz) e esticada (sx, sy, sz)
      por(geo, material, x, y, z, rx, ry, rz, sx, sy, sz) {
        if (sx === undefined) sx = 1;
        if (sy === undefined) sy = sx;
        if (sz === undefined) sz = sx;
        m4.compose(p.set(x || 0, y || 0, z || 0), q.setFromEuler(eu.set(rx || 0, ry || 0, rz || 0)), s.set(sx, sy, sz));
        return L.m4(geo, material, m4);
      },
      caixa(material, x, y, z, l, a, f, rx, ry, rz) { return L.por(G.caixa(), material, x, y, z, rx, ry, rz, l, a, f); },
      // um tubo de raio r do ponto a ao ponto b (r2: o raio na ponta b, se for diferente)
      tubo(material, a, b, r, geo) {
        d.subVectors(b, a);
        const c = d.length();
        q.setFromUnitVectors(cima, d.normalize());
        m4.compose(p.addVectors(a, b).multiplyScalar(0.5), q, s.set(r, c, r));
        return L.m4(geo || G.cil6(), material, m4);
      },
      fechar(pai) {
        const malhas = [];
        for (const [material, lista] of porMat) { const m = U.malha(pai, juntar(lista), material); malhas.push(m); }
        porMat.clear();
        return malhas;
      },
    };
    return L;
  }

  // ---------- texturas ----------
  // Folha metálica amassada: um mosaico de facetas de tons vizinhos, com vincos. Serve de cor e de relevo.
  const folhaTex = (nome, base, tons, vinco) => unico(nome, () => {
    const t = U.textura(256, 256, (g, l, a) => {
      const r = U.aleatorio(71);
      g.fillStyle = base; g.fillRect(0, 0, l, a);
      for (let i = 0; i < 560; i++) {
        const x = r() * l, y = r() * a, s = 10 + r() * 36;
        g.globalAlpha = 0.3 + r() * 0.5; g.fillStyle = tons[(r() * tons.length) | 0];
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * s * 2, y + (r() - 0.5) * s * 2); g.lineTo(x + (r() - 0.5) * s * 2, y + (r() - 0.5) * s * 2); g.fill();
      }
      g.globalAlpha = 0.45; g.strokeStyle = vinco; g.lineWidth = 1;
      for (let i = 0; i < 80; i++) { const x = r() * l, y = r() * a; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 70, y + (r() - 0.5) * 70); g.stroke(); }
    });
    t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  });
  const tOuro = () => folhaTex('tOuro', '#c8952a', ['#eab73e', '#b07a1a', '#f6d370', '#91600f', '#d9a12d', '#c18a1f', '#ffe9a6'], '#6a4408');
  const tPrata = () => folhaTex('tPrata', '#b9bec4', ['#d9dde2', '#9aa0a8', '#eef1f4', '#848b94', '#c6cbd1', '#a9afb7'], '#5d646c');
  // Tela de arame (rodas do rover, prato da antena): fios cruzados sobre o vazio.
  const tTela = () => unico('tTela', () => {
    const t = U.textura(64, 64, (g, l, a) => {
      g.clearRect(0, 0, l, a); g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.lineCap = 'square';
      for (let k = -1; k < 3; k++) { g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32 + 64, 64); g.stroke(); g.beginPath(); g.moveTo(k * 32 + 64, 0); g.lineTo(k * 32, 64); g.stroke(); }
    });
    t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  });
  // Chapa com as emendas e os rebites (a cabine do estágio de subida, o chassi do rover).
  const tChapa = () => unico('tChapa', () => {
    const t = U.textura(256, 256, (g, l, a) => {
      const r = U.aleatorio(5);
      g.fillStyle = '#c4c8cd'; g.fillRect(0, 0, l, a);
      for (let i = 0; i < 40; i++) { g.globalAlpha = 0.10 + r() * 0.12; g.fillStyle = r() < 0.5 ? '#e4e7ea' : '#9da3aa'; g.fillRect((r() * 4 | 0) * 64, (r() * 4 | 0) * 64, 64, 64); }
      g.globalAlpha = 1; g.strokeStyle = '#6f757c'; g.lineWidth = 2;
      for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64, a); g.stroke(); g.beginPath(); g.moveTo(0, k * 64); g.lineTo(l, k * 64); g.stroke(); }
      g.fillStyle = '#7d838a';
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) { g.fillRect(i * 64 + 7 + k * 16, j * 64 + 5, 3, 3); g.fillRect(i * 64 + 5, j * 64 + 7 + k * 16, 3, 3); }
    });
    t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  });
  // Placa com o emblema da vila e um nome.
  const tPlaca = nome => unico('tPlaca' + nome, () => U.textura(512, 192, (g, l, a) => {
    g.fillStyle = '#f1f1ec'; g.fillRect(0, 0, l, a);
    g.strokeStyle = '#1b1d21'; g.lineWidth = 8; g.strokeRect(4, 4, l - 8, a - 8);
    U.emblema(g, 96, a / 2, 70);
    g.fillStyle = '#1b1d21'; g.font = 'bold 104px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(nome, 338, a / 2 + 6, 300);
  }));
  const tBandeira = () => unico('tBandeira', () => U.textura(512, 340, (g, l, a) => U.bandeira(g, 0, 0, l, a)));
  // Degradê que some para um lado (chamas, facho de luz): branco em cima, transparente embaixo.
  const tSome = () => unico('tSome', () => U.textura(8, 64, (g, l, a) => {
    const d = g.createLinearGradient(0, 0, 0, a);
    d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(0.35, 'rgba(255,255,255,0.45)'); d.addColorStop(1, 'rgba(255,255,255,0)');
    g.clearRect(0, 0, l, a); g.fillStyle = d; g.fillRect(0, 0, l, a);
  }));

  // ---------- materiais ----------
  const M = {
    ouro: () => unico('mOuro', () => U.mat(0xffffff, { map: tOuro(), bumpMap: tOuro(), bumpScale: 2.2, metalness: 0.4, roughness: 0.38, flatShading: true })),
    cobre: () => unico('mCobre', () => U.mat(0xff9c58, { map: tOuro(), bumpMap: tOuro(), bumpScale: 2.2, metalness: 0.4, roughness: 0.4, flatShading: true })),
    prata: () => unico('mPrata', () => U.mat(0xffffff, { map: tPrata(), bumpMap: tPrata(), bumpScale: 2, metalness: 0.45, roughness: 0.35, flatShading: true })),
    chapa: () => unico('mChapa', () => U.mat(0xffffff, { map: tChapa(), metalness: 0.3, roughness: 0.5, flatShading: true })),
    alu: () => unico('mAlu', () => U.mat(0xc9ced4, { metalness: 0.45, roughness: 0.42 })),
    aluEscuro: () => unico('mAluEscuro', () => U.mat(0x6b727a, { metalness: 0.5, roughness: 0.45 })),
    preto: () => unico('mPreto', () => U.mat(0x17191c, { roughness: 0.6, metalness: 0.1 })),
    branco: () => unico('mBranco', () => U.mat(COR.branco, { roughness: 0.55 })),
    laranja: () => unico('mLaranja', () => U.mat(COR.laranja, { roughness: 0.55 })),
    vermelho: () => unico('mVermelho', () => U.mat(COR.vermelho, { roughness: 0.45 })),
    vidro: () => unico('mVidro', () => U.mat(0x2a4763, { roughness: 0.12, metalness: 0.25 })),
    tubeira: () => unico('mTubeira', () => U.mat(0x4a4e55, { roughness: 0.5, metalness: 0.55, side: T.DoubleSide })),
    tela: () => unico('mTela', () => U.mat(0xd3d7dc, { map: tTela(), alphaTest: 0.5, side: T.DoubleSide, metalness: 0.35, roughness: 0.5 })),
    telaOuro: () => unico('mTelaOuro', () => U.mat(0xe9b63e, { map: tTela(), alphaTest: 0.5, side: T.DoubleSide, metalness: 0.4, roughness: 0.45 })),
    placa: nome => unico('mPlaca' + nome, () => U.mat(0xffffff, { map: tPlaca(nome), roughness: 0.6 })),
  };
  // Placa plana com textura, virada para +Z (gire-a na hora de pôr).
  const gPlano = () => unico('gPlano', () => new T.PlaneGeometry(1, 1));

  // ==================== a bandeira da vila na Lua ====================
  E.bandeira = function () {
    const grupo = new T.Group(), L = lote(), alu = M.alu();
    L.tubo(alu, V(0, -0.02, 0), V(0, 2.0, 0), 0.014, G.cil());
    L.tubo(alu, V(-0.02, 1.97, 0), V(0.93, 1.97, 0), 0.009, G.cil());      // a haste de cima segura o pano: na Lua não venta
    L.por(G.cil(), M.aluEscuro(), 0, 0.03, 0, 0, 0, 0, 0.032, 0.06, 0.032);
    L.por(G.esfera(), alu, 0, 2.0, 0, 0, 0, 0, 0.022);
    L.fechar(grupo);
    // o pano: ondulado como ficou ao ser desenrolado, e parado
    const geo = new T.PlaneGeometry(0.9, 0.6, 24, 8), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + 0.45, y = p.getY(i), solto = (0.3 - y) / 0.6;
      p.setZ(i, (0.008 + 0.03 * x) * Math.sin(x * 11 + y * 3) * (0.35 + 0.65 * solto) + 0.012 * Math.sin(x * 23 - y * 7) * solto);
    }
    geo.computeVertexNormals();
    U.malha(grupo, geo, unico('mPano', () => U.mat(0xffffff, { map: tBandeira(), side: T.DoubleSide, roughness: 0.85 })), 0.47, 1.662, 0);
    return { grupo, altura: 2.0 };
  };

  // ==================== as pedras de amostra ====================
  const ROCHAS = {
    basalto: { semente: 11, detalhe: 2, rug: 0.92, met: 0.02, fundo: '#4b4c53', pintas: [['#1a1a1e', 150, 2.2], ['#2b2c31', 90, 3.2], ['#63646c', 60, 2]] },
    anortosito: { semente: 23, detalhe: 1, rug: 0.28, met: 0.08, fundo: '#f3f1ea', pintas: [['#ffffff', 60, 7], ['#dfe3e6', 50, 6], ['#cfd6dc', 26, 3]] },
    brecha: { semente: 37, detalhe: 2, rug: 0.85, met: 0.02, fundo: '#a2523a', pintas: [['#6a2f24', 46, 9], ['#d59a72', 30, 7], ['#e7d2b0', 16, 4], ['#3d2622', 30, 4]] },
  };
  E.rochaDeAmostra = function (tipo) {
    const R = ROCHAS[tipo] || ROCHAS.basalto, nome = ROCHAS[tipo] ? tipo : 'basalto';
    const feito = unico('rocha-' + nome, () => {
      // icosaedro deformado: cada ponto sai ou entra conforme o ruído do lugar (a mesma semente dá a mesma pedra)
      const geo = new T.IcosahedronGeometry(1, R.detalhe), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const k = 0.72 + 0.5 * U.ruidoFractal(x * 1.5 + z * 0.9 + 9, y * 1.5 - z * 1.1 + 9, R.semente, 3) + 0.1 * U.ruido(x * 5 + y * 3 + 20, z * 5 - y * 2 + 20, R.semente + 3);
        p.setXYZ(i, x * k * 0.165, y * k * 0.118, z * k * 0.145);
      }
      geo.center(); geo.computeVertexNormals(); geo.computeBoundingBox();
      const b = geo.boundingBox;
      const tex = U.textura(128, 128, (g, l, a) => {
        const r = U.aleatorio(R.semente * 7);
        g.fillStyle = R.fundo; g.fillRect(0, 0, l, a);
        for (const [cor, quantos, tam] of R.pintas) {
          g.fillStyle = cor;
          for (let i = 0; i < quantos; i++) {
            const x = r() * l, y = r() * a, s = tam * (0.5 + r());
            g.globalAlpha = 0.55 + r() * 0.45; g.beginPath();
            if (nome === 'basalto') g.arc(x, y, s, 0, 7);            // furinhos redondos
            else { g.moveTo(x, y - s); g.lineTo(x + s * (0.5 + r()), y + s * r()); g.lineTo(x - s * (0.4 + r()), y + s * (0.3 + r())); }   // cacos e cristais
            g.fill();
          }
        }
      });
      return { geo, mat: U.mat(0xffffff, { map: tex, roughness: R.rug, metalness: R.met, flatShading: true }), raio: Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2, alt: b.max.y - b.min.y };
    });
    const grupo = new T.Group();
    U.malha(grupo, feito.geo, feito.mat);
    return { grupo, raio: feito.raio, alt: feito.alt, tipo: nome };
  };

  // ==================== a mancha de solo laranja ====================
  E.soloLaranja = function () {
    const grupo = new T.Group(), r = U.aleatorio(404);
    const geo = new T.CircleGeometry(1.2, 48), p = geo.attributes.position;
    for (let i = 1; i < p.count; i++) {                          // a beirada irregular
      const a = Math.atan2(p.getY(i), p.getX(i)), k = 0.8 + 0.2 * U.ruidoFractal(Math.cos(a) * 2 + 3, Math.sin(a) * 2 + 3, 9, 3);
      p.setXY(i, p.getX(i) * k, p.getY(i) * k);
    }
    geo.rotateX(-PI / 2);
    const tex = unico('tSolo', () => U.textura(256, 256, (g, l, a) => {
      const d = g.createRadialGradient(l / 2, a / 2, 0, l / 2, a / 2, l / 2), q = U.aleatorio(77);
      d.addColorStop(0, 'rgba(255,122,26,1)'); d.addColorStop(0.45, 'rgba(240,112,30,0.95)'); d.addColorStop(0.8, 'rgba(205,110,50,0.55)'); d.addColorStop(1, 'rgba(180,110,70,0)');
      g.clearRect(0, 0, l, a); g.fillStyle = d; g.fillRect(0, 0, l, a);
      g.globalCompositeOperation = 'source-atop';                // os grãos só onde há mancha
      for (let i = 0; i < 1400; i++) { g.fillStyle = ['#ffb347', '#c9541a', '#ff8f2e', '#8f3d14', '#ffd08a'][(q() * 5) | 0]; g.globalAlpha = 0.25 + q() * 0.5; g.fillRect(q() * l, q() * a, 1 + q() * 2.5, 1 + q() * 2.5); }
    }));
    const disco = U.malha(grupo, geo, U.mat(0xffffff, { map: tex, emissive: 0xff6a10, emissiveMap: tex, emissiveIntensity: 0.22, transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 0, 0.006, 0);
    disco.userData.semSombra = true;
    // os grânulos soltos, mais juntos no meio
    const L = lote(), tetra = unico('gTetra', () => new T.TetrahedronGeometry(1, 0));
    const vivo = unico('mSoloVivo', () => U.mat(0xff7a1f, { roughness: 0.8, flatShading: true })), queimado = unico('mSoloQueimado', () => U.mat(0xb5521a, { roughness: 0.9, flatShading: true }));
    for (let i = 0; i < 110; i++) {
      const a = r() * PI * 2, d = Math.pow(r(), 0.7) * 0.95, s = 0.007 + r() * 0.011;
      L.por(tetra, r() < 0.65 ? vivo : queimado, Math.cos(a) * d, 0.006 + s * 0.45, Math.sin(a) * d, r() * 3, r() * 3, r() * 3, s * 1.5, s, s * 1.5);
    }
    L.fechar(grupo);
    return { grupo, raio: 1.2 };
  };

  // ==================== o afloramento de gelo ====================
  E.gelo = function () {
    const grupo = new T.Group(), L = lote(), r = U.aleatorio(808);
    // brilho próprio leve: ele fica no fundo de uma cratera aonde o sol não chega
    const cristal = unico('mGelo', () => U.mat(0xd3f0ff, { emissive: 0x2f86c4, emissiveIntensity: 0.6, roughness: 0.12, metalness: 0.1, flatShading: true }));
    const geada = unico('mGeada', () => U.mat(0xeaf6ff, { emissive: 0x3d7fae, emissiveIntensity: 0.3, roughness: 0.6, flatShading: true }));
    const gCristal = unico('gCristal', () => new T.LatheGeometry([new T.Vector2(0.001, -0.5), new T.Vector2(1, -0.42), new T.Vector2(1, 0.22), new T.Vector2(0.001, 0.5)], 6));
    for (let i = 0; i < 11; i++) {
      const a = r() * PI * 2, d = i === 0 ? 0 : 0.03 + r() * 0.17, h = i === 0 ? 0.5 : 0.16 + r() * 0.3, l = 0.03 + r() * 0.04, tomba = i === 0 ? 0.08 : 0.15 + r() * 0.7;
      L.por(gCristal, cristal, Math.cos(a) * d, h * 0.22, Math.sin(a) * d, 0, -a, -tomba, l, h, l);   // meio enterrado: o pé fica abaixo do chão
    }
    L.por(unico('gIco1', () => new T.IcosahedronGeometry(1, 1)), geada, 0, 0.005, 0, 0, 0.4, 0, 0.27, 0.045, 0.23);
    L.fechar(grupo);
    return { grupo };
  };

  // ==================== a marca de um lugar no chão ====================
  E.marcadorDeLocal = function (cor) {
    const c = cor === undefined || cor === null ? 0x34e36a : cor, grupo = new T.Group();
    const mAro = U.luminoso({ color: c, transparent: true, opacity: 0.95 });
    const mVeu = U.luminoso({ color: c, transparent: true, opacity: 0.16, depthWrite: false, side: T.DoubleSide });
    const mFacho = U.luminoso({ color: c, map: tSome(), transparent: true, opacity: 0.5, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending });
    const aro = U.malha(grupo, unico('gAro', () => new T.TorusGeometry(0.9, 0.035, 6, 56).rotateX(PI / 2)), mAro, 0, 0.04, 0);
    const veu = U.malha(grupo, unico('gVeu', () => new T.RingGeometry(0.55, 0.9, 48).rotateX(-PI / 2)), mVeu, 0, 0.02, 0);
    // o facho: forte no pé, sumindo para cima (o degradê é de cima para baixo: o cilindro vai de ponta-cabeça)
    const facho = U.malha(grupo, unico('gFacho', () => new T.CylinderGeometry(0.045, 0.045, 6, 12, 1, true).rotateX(PI).translate(0, 3, 0)), mFacho);
    for (const m of [aro, veu, facho]) { m.userData.semSombra = true; m.receiveShadow = false; }
    return {
      grupo,
      animar(t) {
        const k = 0.5 + 0.5 * Math.sin(t * 2.4);
        mAro.opacity = 0.72 + 0.28 * k; mVeu.opacity = 0.1 + 0.1 * k; mFacho.opacity = 0.36 + 0.2 * k;
        facho.scale.set(1 + 0.25 * k, 1, 1 + 0.25 * k);
      },
    };
  };

  // ==================== a estação científica (o sismógrafo) ====================
  E.sismografo = function () {
    const grupo = new T.Group(), L = lote(), ouro = M.ouro(), prata = M.prata(), alu = M.alu(), branco = M.branco();
    // a saia prateada estendida no chão, enrugada, subindo um pouco para o meio
    const saia = new T.RingGeometry(0.1, 0.7, 28, 5), p = saia.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), d = Math.hypot(x, y) / 0.7;
      p.setZ(i, 0.006 + 0.07 * (1 - d) * (1 - d) + (d > 0.98 ? 0 : 0.022 * U.ruido(x * 9 + 5, y * 9 + 5, 3)));
    }
    saia.rotateX(-PI / 2);
    L.por(saia, prata, 0, 0, 0);
    // o sismômetro: o tambor e o chapéu, como um cogumelo
    L.por(G.cil20(), prata, 0, 0.15, 0, 0, 0, 0, 0.1, 0.2, 0.1);
    L.por(G.esfera(), ouro, 0, 0.25, 0, 0, 0, 0, 0.21, 0.085, 0.21);
    L.por(G.cil(), alu, 0, 0.335, 0, 0, 0, 0, 0.035, 0.03, 0.035);
    L.por(G.esfera(), branco, 0, 0.36, 0, 0, 0, 0, 0.028);
    // a central: caixa de folha dourada sobre pés, com o radiador branco em cima e a antena apontada para a Terra
    const cx = 1.2, cz = -0.25;
    for (const [dx, dz] of [[-0.17, -0.12], [0.17, -0.12], [-0.17, 0.12], [0.17, 0.12]]) L.tubo(alu, V(cx + dx * 1.15, 0, cz + dz * 1.15), V(cx + dx, 0.14, cz + dz), 0.012);
    L.caixa(ouro, cx, 0.26, cz, 0.42, 0.26, 0.32);
    L.caixa(branco, cx, 0.4, cz, 0.46, 0.022, 0.36);
    L.caixa(M.preto(), cx, 0.27, cz - 0.163, 0.2, 0.12, 0.006);
    L.tubo(alu, V(cx, 0.4, cz), V(cx, 0.68, cz), 0.014);
    L.caixa(M.aluEscuro(), cx, 0.69, cz, 0.06, 0.05, 0.06);
    L.tubo(branco, V(cx, 0.69, cz), V(cx - 0.07, 0.86, cz + 0.05), 0.032, G.cil());
    L.tubo(alu, V(cx, 0.69, cz), V(cx - 0.078, 0.885, cz + 0.056), 0.008);
    // a fita do cabo, deitada no chão, da central ao sismômetro
    const fita = unico('mFita', () => U.mat(0xe9dfc2, { roughness: 0.7 }));
    let antes = null;
    for (let i = 0; i <= 8; i++) {
      const f = i / 8, x = mistura(cx - 0.2, 0.12, f), z = mistura(cz, 0, f) + 0.12 * Math.sin(f * PI * 2), y = f > 0.45 ? 0.012 + 0.07 * Math.pow((f - 0.45) / 0.55, 2) : 0.012, agora = V(x, i === 0 ? 0.16 : y, z);
      if (antes) { const d = agora.clone().sub(antes); L.por(G.caixa(), fita, (antes.x + agora.x) / 2, (antes.y + agora.y) / 2, (antes.z + agora.z) / 2, 0, Math.atan2(-d.z, d.x), Math.atan2(d.y, Math.hypot(d.x, d.z)), d.length() + 0.01, 0.004, 0.036); }
      antes = agora;
    }
    L.fechar(grupo);
    // os dois painéis solares, cada um na sua dobradiça no alto da central
    const solar = unico('mSolar', () => U.mat(0xffffff, { roughness: 0.3, metalness: 0.35, map: U.textura(128, 128, (g, l, a) => {
      g.fillStyle = '#16284f'; g.fillRect(0, 0, l, a);
      g.strokeStyle = '#8fa3c7'; g.lineWidth = 2;
      for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32, a); g.stroke(); g.beginPath(); g.moveTo(0, k * 32); g.lineTo(l, k * 32); g.stroke(); }
      g.strokeStyle = '#2b4a8a'; g.lineWidth = 1;
      for (let k = 0; k < 16; k++) { g.beginPath(); g.moveTo(k * 8 + 4, 0); g.lineTo(k * 8 + 4, a); g.stroke(); }
    }) }));
    const gPainel = unico('gPainelSolar', () => { const Lp = lote(); Lp.caixa(solar, 0.19, 0, 0, 0.34, 0.012, 0.32); const g = new T.Group(); const m = Lp.fechar(g)[0]; return m.geometry; });
    const paineis = [];
    for (const lado of [1, -1]) {
      const eixo = new T.Group(), dobra = new T.Group();
      eixo.position.set(cx + lado * 0.235, 0.385, cz); eixo.rotation.y = lado > 0 ? 0 : PI;
      eixo.add(dobra); U.malha(dobra, gPainel, solar); U.malha(dobra, G.caixa(), alu, 0.19, -0.009, 0).scale.set(0.35, 0.006, 0.33);
      grupo.add(eixo); paineis.push(dobra);
    }
    // 0: painéis dobrados para baixo, junto à caixa; 1: abertos, um pouco erguidos para o sol
    const abrir = f => { f = limita(f); for (const d of paineis) d.rotation.z = mistura(-PI / 2, 0.2, suave(f)); };
    abrir(1);
    return { grupo, abrir };
  };

  // ==================== o módulo lunar "Gavião" ====================
  // Peças iguais em várias cópias (as 4 pernas): montadas uma vez, e cada cópia usa a mesma geometria.
  const molde = (nome, monta) => unico(nome, () => { const L = lote(); monta(L); return L.fechar(new T.Group()); });
  const copia = (pai, moldes) => moldes.map(m => U.malha(pai, m.geometry, m.material));
  // Uma face do corpo octogonal, amassada: a grade de pontos entra e sai um pouco, e cada triângulo
  // pega a luz de um jeito (é o que faz a folha dourada parecer folha).
  function faceAmassada(ang, larg, y0, y1, dist, r, forca) {
    const nu = 5, nv = 4, pos = [], uv = [], nx = Math.cos(ang), nz = Math.sin(ang), P = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, borda = i === 0 || i === nu || j === 0 || j === nv, e = dist + (borda ? 0 : (r() - 0.35) * forca), s = (u - 0.5) * larg;
      P.push([nx * e - nz * s, mistura(y0, y1, v), nz * e + nx * s, u, v]);
    }
    const em = (i, j) => P[j * (nu + 1) + i];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const q of [em(i, j), em(i, j + 1), em(i + 1, j), em(i + 1, j), em(i, j + 1), em(i + 1, j + 1)]) { pos.push(q[0], q[1], q[2]); uv.push(q[3], q[4]); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  }
  const triangulo = pts => { const s = new T.Shape(); s.moveTo(pts[0][0], pts[0][1]); s.lineTo(pts[1][0], pts[1][1]); s.lineTo(pts[2][0], pts[2][1]); return new T.ShapeGeometry(s); };
  const gPrato = () => unico('gPrato', () => new T.SphereGeometry(1, 14, 4, 0, PI * 2, 0, 0.9));       // calota: o prato das antenas
  const mPrato = () => unico('mPrato', () => U.mat(0xe4e7ea, { side: T.DoubleSide, metalness: 0.3, roughness: 0.5 }));

  E.moduloLunar = function () {
    const grupo = new T.Group(), descida = new T.Group(), subida = new T.Group();
    subida.position.y = 1.5;
    grupo.add(descida, subida);
    const ouro = M.ouro(), cobre = M.cobre(), preto = M.preto(), alu = M.alu(), escuro = M.aluEscuro(), chapa = M.chapa(), prata = M.prata(), tubeira = M.tubeira(), vidro = M.vidro();
    const r = U.aleatorio(1969);

    // ---------- o estágio de descida ----------
    const D = lote(), LARG = 1.6 * Math.tan(PI / 8);
    // as 8 faces (0 = +X, 2 = +Z, 4 = -X, 6 = -Z, a frente): folha dourada, cobre e um painel preto atrás do rover
    const faces = [ouro, preto, ouro, cobre, ouro, cobre, ouro, ouro];
    for (let k = 0; k < 8; k++) D.por(faceAmassada(k * PI / 4, LARG, 0.75, 1.5, 0.8, r, faces[k] === preto ? 0.012 : 0.042), faces[k]);
    const g8 = unico('g8', () => new T.CylinderGeometry(1, 1, 1, 8));
    D.por(g8, escuro, 0, 1.49, 0, 0, PI / 8, 0, 0.866, 0.02, 0.866);
    D.por(g8, ouro, 0, 0.765, 0, 0, PI / 8, 0, 0.862, 0.03, 0.862);
    // painéis presos nas faces: (face k, deslocamento ao longo dela, altura do centro, largura, altura, material)
    const painel = (k, s, y, l, a, material) => { const an = k * PI / 4, e = 0.816; D.caixa(material, Math.cos(an) * e - Math.sin(an) * s, y, Math.sin(an) * e + Math.cos(an) * s, l, a, 0.02, 0, -(an + PI / 2), 0); };
    painel(7, 0, 1.14, 0.5, 0.46, preto);
    painel(3, 0.05, 1.2, 0.4, 0.34, prata); painel(3, -0.12, 0.9, 0.22, 0.14, preto);
    painel(5, 0, 0.93, 0.5, 0.2, preto);
    painel(2, 0.2, 1.38, 0.18, 0.12, preto); painel(4, -0.2, 1.38, 0.18, 0.12, preto); painel(0, 0.2, 1.38, 0.18, 0.12, preto);
    // o motor de descida: a tubeira em sino, por baixo
    D.por(unico('gSino', () => new T.LatheGeometry([[0.12, 0.75], [0.19, 0.62], [0.27, 0.45], [0.33, 0.3], [0.35, 0.25]].map(p => new T.Vector2(p[0], p[1])), 20)), tubeira, 0, 0, 0);
    D.por(G.cil20(), ouro, 0, 0.725, 0, 0, 0, 0, 0.23, 0.06, 0.23);
    // as 4 pernas: frente (-Z, a da escada), direita (+X), trás (+Z), esquerda (-X). No lugar de cada uma, +X é para fora.
    const ROT = [PI / 2, 0, -PI / 2, PI], AX = 0.98, AY = 1.36;
    const gira = (ry, x, y, z) => V(x * Math.cos(ry) + z * Math.sin(ry), y, -x * Math.sin(ry) + z * Math.cos(ry));
    for (const ry of ROT) {
      const topo = gira(ry, AX, AY, 0);
      D.por(G.esfera(), alu, topo.x, topo.y, topo.z, 0, 0, 0, 0.066);
      for (const s of [-1, 1]) {                          // a treliça que segura o alto da perna, estreita para o rover caber ao lado
        D.tubo(ouro, gira(ry, 0.8, 1.46, s * 0.2), topo, 0.024);
        D.tubo(ouro, gira(ry, 0.8, 0.8, s * 0.12), topo, 0.022);
        D.tubo(escuro, gira(ry, 0.8, 1.46, s * 0.2), gira(ry, 0.8, 0.8, s * 0.12), 0.014);
      }
    }
    // a varanda em cima da perna da frente, com os corrimãos que sobem até a escotilha
    D.caixa(alu, 0, 1.475, -0.925, 0.44, 0.025, 0.29);
    D.caixa(escuro, 0, 1.489, -0.925, 0.4, 0.006, 0.25);
    for (const s of [-1, 1]) {
      D.tubo(alu, V(s * 0.2, 1.48, -1.06), V(s * 0.23, 1.76, -1.0), 0.013);
      D.tubo(alu, V(s * 0.23, 1.76, -1.0), V(s * 0.24, 1.9, -0.775), 0.013);
      D.tubo(alu, V(s * 0.21, 1.48, -0.82), V(s * 0.235, 1.83, -0.89), 0.01);
    }
    // o berço do rover, na quina de trás à direita (entre a perna da direita e a de trás)
    const bd = V(Math.SQRT1_2, 0, Math.SQRT1_2), bt = V(-Math.SQRT1_2, 0, Math.SQRT1_2);
    const noBerco = (rad, y, tan) => bd.clone().multiplyScalar(rad).addScaledVector(bt, tan).setY(y);
    for (const s of [-1, 1]) {
      D.tubo(escuro, noBerco(0.8, 0.8, s * 0.24), noBerco(1.04, 0.425, s * 0.28), 0.016);
      D.tubo(escuro, noBerco(0.8, 1.44, s * 0.24), noBerco(0.83, 1.44, s * 0.24), 0.02);
    }
    D.tubo(escuro, noBerco(1.04, 0.425, -0.28), noBerco(1.04, 0.425, 0.28), 0.016);
    D.fechar(descida);
    // a plaquinha com o nome e o emblema (na quina da frente, à esquerda) e a bandeira (na da frente, à direita)
    const naFace = (k, y, l, a, material) => { const an = k * PI / 4, m = U.malha(descida, gPlano(), material, Math.cos(an) * 0.848, y, Math.sin(an) * 0.848); m.rotation.y = PI / 2 - an; m.scale.set(l, a, 1); return m; };
    naFace(5, 1.24, 0.54, 0.2, M.placa('GAVIÃO'));
    naFace(7, 1.14, 0.39, 0.26, unico('mBandeiraChapa', () => U.mat(0xffffff, { map: tBandeira(), roughness: 0.6 })));
    const baia = new T.Object3D();
    baia.position.set(0.746, 0.45, 0.746);
    baia.rotation.y = PI / 4;                             // o lado fino do rover dobrado (o Z dele) encosta na face; a frente dele fica para dentro
    descida.add(baia);

    // as peças das pernas que se mexem
    const mSup = molde('pernaSup', L => {
      L.tubo(ouro, V(0, 0, 0), V(0, -0.97, 0), 0.05, G.cil());
      L.por(G.cil(), ouro, 0, -0.95, 0, 0, 0, 0, 0.058, 0.05, 0.058);
    });
    const mEscada = molde('pernaEscada', L => {
      const x = 0.085;
      for (const s of [-1, 1]) L.tubo(alu, V(x, -0.03, s * 0.115), V(x, -0.96, s * 0.115), 0.012);
      for (let i = 0; i < 8; i++) L.tubo(alu, V(x, -0.1 - i * 0.117, -0.115), V(x, -0.1 - i * 0.117, 0.115), 0.011);
      for (const y of [-0.08, -0.5, -0.92]) for (const s of [-1, 1]) L.tubo(alu, V(x, y, s * 0.115), V(0.03, y, s * 0.03), 0.008);
    });
    const mHaste = molde('pernaHaste', L => L.tubo(alu, V(0, 0.03, 0), V(0, 0.86, 0), 0.032, G.cil()));
    const mSapata = molde('pernaSapata', L => {
      L.por(new T.LatheGeometry([[0.001, -0.08], [0.17, -0.08], [0.225, -0.055], [0.245, -0.012], [0.228, -0.012], [0.16, -0.05], [0.001, -0.055]].map(p => new T.Vector2(p[0], p[1])), 18), ouro, 0, 0, 0);
      L.por(G.esfera(), ouro, 0, -0.02, 0, 0, 0, 0, 0.05);
    });
    const mV = molde('pernaV', L => { for (const s of [-1, 1]) L.tubo(alu, V(0, 0, s * 0.12), V(1, 0, 0), 0.02); });
    const pecas = [];
    ROT.forEach((ry, k) => {
      const g = new T.Group(), pivo = new T.Group(), haste = new T.Group(), sapata = new T.Group();
      g.rotation.y = ry; pivo.position.set(AX, AY, 0);
      descida.add(g); g.add(pivo); pivo.add(haste); haste.add(sapata);
      copia(pivo, mSup); if (k === 0) copia(pivo, mEscada);
      copia(haste, mHaste); copia(sapata, mSapata);
      const v = copia(g, mV)[0]; v.position.set(0.8, 0.8, 0);
      pecas.push({ pivo, haste, sapata, v });
    });
    // 1: abertas (a sapata a 2,2 m do eixo, no chão); 0: recolhidas (a escora encolhe e gira para junto do corpo: tudo no raio 1,1)
    const ANG1 = Math.atan2(2.2 - AX, AY - 0.08), COMP1 = Math.hypot(2.2 - AX, AY - 0.08), ANG0 = Math.atan2(0.85 - AX, AY - 0.4), COMP0 = Math.hypot(0.85 - AX, AY - 0.4);
    function pernas(f) {
      f = limita(f);
      const ang = mistura(ANG0, ANG1, f), comp = mistura(COMP0, COMP1, f), qx = AX + 0.92 * Math.sin(ang) - 0.8, qy = AY - 0.92 * Math.cos(ang) - 0.8;
      for (const p of pecas) {
        p.pivo.rotation.z = ang; p.haste.position.y = -comp; p.sapata.rotation.z = -ang;      // a sapata fica sempre deitada
        p.v.rotation.z = Math.atan2(qy, qx); p.v.scale.x = Math.hypot(qx, qy);
      }
    }
    pernas(1);

    // ---------- o estágio de subida (a origem é a base dele) ----------
    const S = lote();
    // a cabine: um cilindro deitado, de frente para trás, com a cara chata virada para -Z
    S.por(unico('gCabine', () => new T.CylinderGeometry(0.6, 0.6, 0.5, 14)), chapa, 0, 0.68, -0.45, PI / 2, 0, 0);
    const JAN = [[0.09, 0.96], [0.45, 0.96], [0.13, 0.64]], jx = 0.2233, jy = 0.8533;      // as duas janelas triangulares
    for (const s of [-1, 1]) {
      S.por(triangulo(JAN.map(p => [(jx + (p[0] - jx) * 1.2) * s, jy + (p[1] - jy) * 1.2])), preto, 0, 0, -0.706, 0, PI, 0);
      S.por(triangulo(JAN.map(p => [p[0] * s, p[1]])), vidro, 0, 0, -0.713, 0, PI, 0);
    }
    S.caixa(preto, 0, 0.38, -0.704, 0.42, 0.42, 0.02);                      // a escotilha quadrada, embaixo das janelas
    S.caixa(alu, 0, 0.38, -0.712, 0.35, 0.35, 0.02);
    S.tubo(preto, V(-0.1, 0.4, -0.728), V(0.1, 0.4, -0.728), 0.012, G.cil());
    S.por(G.cil(), vidro, 0, 0.47, -0.722, PI / 2, 0, 0, 0.035, 0.006, 0.035);
    // a seção do meio, com o túnel de acoplagem no topo (raio 0,3; o topo fica a 3,0 do chão)
    S.caixa(chapa, 0, 0.65, 0.03, 1.0, 1.06, 0.5);
    S.caixa(chapa, 0, 1.2, 0.02, 0.8, 0.1, 0.56);
    S.caixa(preto, 0, 0.07, 0, 0.96, 0.1, 0.9);
    S.caixa(preto, 0, 0.95, 0.03, 1.012, 0.2, 0.36);
    S.por(G.cil20(), alu, 0, 1.3, 0, 0, 0, 0, 0.3, 0.392, 0.3);
    S.por(G.cil20(), preto, 0, 1.46, 0, 0, 0, 0, 0.314, 0.03, 0.314);
    S.por(G.cil20(), escuro, 0, 1.497, 0, 0, 0, 0, 0.24, 0.006, 0.24);
    // o compartimento de trás (os equipamentos), com o painel preto
    S.caixa(chapa, 0, 0.7, 0.45, 0.9, 0.7, 0.34);
    S.caixa(preto, 0, 0.74, 0.622, 0.72, 0.44, 0.012);
    S.caixa(ouro, 0, 0.4, 0.628, 0.8, 0.12, 0.02);
    for (const x of [-0.22, 0, 0.22]) S.caixa(alu, x, 0.74, 0.632, 0.16, 0.3, 0.012);
    // os tanques de lado, facetados (o da esquerda mais para fora, como no de verdade)
    const ico = unico('gIco1', () => new T.IcosahedronGeometry(1, 1));
    S.por(ico, chapa, -0.63, 0.48, 0.03, 0.3, 0, 0, 0.3);
    S.por(ico, chapa, 0.6, 0.5, 0.05, 0, 0.5, 0, 0.3);
    // os 4 conjuntos de jatinhos de manobra, nas quinas
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const qx = 0.57 * sx, qz = 0.57 * sz, qy = 0.98;
      S.tubo(escuro, V(0.42 * sx, qy + 0.08, 0.2 * sz), V(qx, qy, qz), 0.014);
      S.tubo(escuro, V(0.42 * sx, qy - 0.25, 0.2 * sz), V(qx, qy, qz), 0.014);
      S.tubo(escuro, V(0.2 * sx, qy + 0.05, 0.25 * sz), V(qx, qy, qz), 0.012);
      S.caixa(escuro, qx, qy, qz, 0.09, 0.09, 0.09);
      S.por(G.cone(), tubeira, qx, qy + 0.085, qz, PI, 0, 0, 0.036, 0.08, 0.036);
      S.por(G.cone(), tubeira, qx, qy - 0.085, qz, 0, 0, 0, 0.036, 0.08, 0.036);
      S.por(G.cone(), tubeira, qx + 0.085 * sx, qy, qz, 0, 0, sx * PI / 2, 0.036, 0.08, 0.036);
      S.por(G.cone(), tubeira, qx, qy, qz + 0.085 * sz, -sz * PI / 2, 0, 0, 0.036, 0.08, 0.036);
    }
    // a antena de radar (na frente, em cima da cabine), o prato de comunicação (atrás, à direita) e as antenas de vareta
    S.caixa(escuro, 0, 1.32, -0.44, 0.14, 0.1, 0.12);
    S.por(gPrato(), mPrato(), 0, 1.37, -0.66, PI / 2, 0, 0, 0.16);
    S.tubo(escuro, V(0, 1.37, -0.5), V(0, 1.37, -0.6), 0.012);
    const rumo = V(0.5, 0.75, 0.3).normalize(), polo = V(0.58, 1.31, 0.31), eu = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), rumo.clone().negate()));
    S.tubo(escuro, V(0.4, 1.16, 0.2), polo, 0.016);
    S.por(gPrato(), mPrato(), polo.x + rumo.x * 0.2, polo.y + rumo.y * 0.2, polo.z + rumo.z * 0.2, eu.x, eu.y, eu.z, 0.2);
    S.tubo(escuro, polo, polo.clone().addScaledVector(rumo, 0.11), 0.01);
    for (const [a, b] of [[V(-0.3, 1.2, 0.3), V(-0.34, 1.49, 0.36)], [V(-0.35, 1.15, -0.35), V(-0.4, 1.47, -0.4)]]) {
      S.tubo(alu, a, b, 0.008);
      S.tubo(alu, a.clone().lerp(b, 0.72), b, 0.02, G.cil());
    }
    // a tubeira do motor de subida, por baixo (escondida no estágio de descida enquanto estão encaixados)
    S.por(G.cone(), tubeira, 0, -0.1, 0, 0, 0, 0, 0.17, 0.24, 0.17);
    S.fechar(subida);

    // ---------- as chamas (apagadas por padrão) ----------
    const fogo = (cor, opacidade) => U.luminoso({ color: cor, map: tSome(), transparent: true, opacity: opacidade, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending });
    const semSombra = m => { m.userData.semSombra = true; m.receiveShadow = false; m.castShadow = false; return m; };
    // a de descida: no vácuo o jato abre largo e quase não se vê
    const chamaDescida = new T.Group(), mJatoD = fogo(0xcfe2ff, 0.34), mMioloD = fogo(0xf4f8ff, 0.5);
    chamaDescida.position.y = 0.25; chamaDescida.visible = false; chamaDescida.userData.semSombra = true;
    semSombra(U.malha(chamaDescida, unico('gJatoD', () => new T.CylinderGeometry(0.33, 0.95, 2.0, 18, 1, true).translate(0, -1.0, 0)), mJatoD));
    semSombra(U.malha(chamaDescida, unico('gMioloD', () => new T.CylinderGeometry(0.2, 0.42, 1.3, 14, 1, true).translate(0, -0.65, 0)), mMioloD));
    descida.add(chamaDescida);
    // a de subida: curta, com as faíscas do que ela arranca do estágio de baixo
    const chamaSubida = new T.Group(), mJatoS = fogo(0xffd9a0, 0.85), mMioloS = fogo(0xffffff, 0.9);
    chamaSubida.position.y = -0.22; chamaSubida.visible = false; chamaSubida.userData.semSombra = true;
    semSombra(U.malha(chamaSubida, unico('gJatoS', () => new T.CylinderGeometry(0.16, 0.34, 0.7, 14, 1, true).translate(0, -0.35, 0)), mJatoS));
    semSombra(U.malha(chamaSubida, unico('gMioloS', () => new T.CylinderGeometry(0.1, 0.05, 0.4, 10, 1, true).translate(0, -0.2, 0)), mMioloS));
    const NF = 28, rf = U.aleatorio(2024), dados = [], gFaiscas = new T.BufferGeometry(), pf = new T.BufferAttribute(new Float32Array(NF * 3), 3);
    for (let i = 0; i < NF; i++) { const a = rf() * PI * 2, d = 0.25 + rf() * 0.75; dados.push([Math.cos(a) * d, Math.sin(a) * d, 0.4 + rf() * 0.8, 1.1 + rf() * 1.6, rf()]); }
    gFaiscas.setAttribute('position', pf);
    const faiscas = new T.Points(gFaiscas, new T.PointsMaterial({ color: 0xffc46a, size: 0.055, sizeAttenuation: true, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }));
    faiscas.frustumCulled = false; faiscas.userData.semSombra = true;
    chamaSubida.add(faiscas);
    subida.add(chamaSubida);

    function animar(t) {
      t = Number(t) || 0;
      const a = 1 + 0.05 * Math.sin(t * 41) + 0.04 * Math.sin(t * 67 + 1.3), b = 1 + 0.07 * Math.sin(t * 53 + 0.7) + 0.03 * Math.sin(t * 89);
      chamaDescida.scale.set(a, b, a); mJatoD.opacity = 0.32 + 0.05 * Math.sin(t * 29); mMioloD.opacity = 0.46 + 0.08 * Math.sin(t * 37 + 2);
      chamaSubida.scale.set(b, a + 0.12 * Math.sin(t * 31), b); mJatoS.opacity = 0.75 + 0.15 * Math.sin(t * 47);
      for (let i = 0; i < NF; i++) {                      // cada faísca sai do bocal e se afasta, sempre de novo
        const d = dados[i], fase = (((t * d[3] + d[4]) % 1) + 1) % 1;
        pf.setXYZ(i, d[0] * fase * 0.7, -0.1 - fase * d[2], d[1] * fase * 0.7);
      }
      pf.needsUpdate = true;
    }
    animar(0);
    return { grupo, altura: 3.0, descida, subida, pernas, baia, chamaDescida, chamaSubida, animar };
  };

  // ==================== a vitrine (só para a bancada de prévia: várias peças lado a lado) ====================
  // 'rochas': as três pedras; 'baia': o módulo com um vulto do tamanho do rover dobrado na baia; senão, os objetos da Lua.
  E.vitrineLunar = function (qual) {
    const grupo = new T.Group(), por = (o, x, y, z) => { o.grupo.position.set(x, y || 0, z || 0); grupo.add(o.grupo); return o; };
    const pedras = (x, z, passo) => ['basalto', 'anortosito', 'brecha'].forEach((t, i) => { const p = E.rochaDeAmostra(t); por(p, x + i * passo, p.alt / 2, z); });
    if (qual === 'rochas') { pedras(-0.5, 0, 0.5); return { grupo }; }
    if (qual === 'baia') {
      const m = E.moduloLunar();
      grupo.add(m.grupo);
      U.malha(m.baia, G.caixa(), U.mat(0x3fa7ff, { transparent: true, opacity: 0.6 }), 0, 0.65, 0).scale.set(1.25, 1.3, 0.45);
      return Object.assign({}, m, { grupo });
    }
    const marca = por(E.marcadorDeLocal(), -2.7, 0, 0.2);
    por(E.bandeira(), -1.3, 0, -0.7); por(E.sismografo(), 0.5, 0, -0.5); por(E.soloLaranja(), 0.1, 0, 1.9); por(E.gelo(), 2.9, 0, 0.7);
    pedras(-1.6, 0.8, 0.45);
    return { grupo, animar: marca.animar };
  };
})();

/* O espaço (desafio 10) — o rover lunar "Tatu" e os objetos que o robô carrega na mão, na base.
 *
 * O Tatu vem do jipe lunar (LRV) das Apollo 15–17 (o chassi de alumínio que dobra, as rodas de tela de
 * arame com as travessas em V, os para-lamas, a antena de guarda-chuva) e dos rovers robóticos (o mastro
 * com a cabeça de duas lentes, o braço). Metros, +Y para cima, a frente é -Z, a origem no chão, no meio
 * das quatro rodas. Nada de luz nem de relógio aqui dentro. As peças paradas de cada parte são juntadas
 * numa malha só por material (ver `lote`), cada peça com a sua cor nos vértices.
 *
 * Dobrado (dobrar(1)), ele vira um embrulho de 1,24 x 1,27 x 0,45 m com o meio na origem: as abas da frente
 * e de trás do chassi viram 180 graus por cima do meio, as rodas deitam em cima de tudo, o mastro dobra no
 * joelho e deita, e o Tatu fica com os dois olhos espiando por entre as rodas de trás — como o bicho.
 */
(() => {
  'use strict';
  const T = THREE, E = window.espacoModelos = window.espacoModelos || {}, U = E.util;
  const PI = Math.PI, COR = U.COR;
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const mistura = (a, b, f) => a + (b - a) * f;
  const limita = f => Math.max(0, Math.min(1, f === undefined ? 1 : Number(f) || 0));
  const suave = f => f * f * (3 - 2 * f);
  const trecho = (f, a, b) => suave(Math.max(0, Math.min(1, (f - a) / (b - a))));   // 0 antes de a, 1 depois de b

  // O que é igual em todas as cópias (texturas, materiais, geometrias) é feito uma vez só.
  const guardado = {};
  const unico = (nome, cria) => guardado[nome] || (guardado[nome] = cria());

  // As cores das peças (vão nos vértices: um material só serve a todas).
  const K = {
    alu: 0xc9ced4, aluEsc: 0x6b727a, aco: 0x9aa1a8, preto: 0x17191c, grafite: 0x3a4048, branco: COR.branco,
    laranja: COR.laranja, vermelho: COR.vermelho, fogo: 0xd92b20, cobre: 0xb87333, azul: 0x16284f, amarelo: 0xffe14d,
    verde: 0x7d8f7e, cinza: 0x8d949c,
  };
  const corDe = h => unico('cor' + h, () => new T.Color(h));

  // ---------- geometrias de medida 1, esticadas na hora de usar ----------
  const G = {
    caixa: () => unico('gCaixa', () => new T.BoxGeometry(1, 1, 1)),
    cil: () => unico('gCil', () => new T.CylinderGeometry(1, 1, 1, 12)),
    cil8: () => unico('gCil8', () => new T.CylinderGeometry(1, 1, 1, 8)),
    cil16: () => unico('gCil16', () => new T.CylinderGeometry(1, 1, 1, 16)),
    cil6: () => unico('gCil6', () => new T.CylinderGeometry(1, 1, 1, 6, 1, true)),      // escora fina: sem tampas
    anel: () => unico('gAnel', () => new T.CylinderGeometry(1, 1, 1, 24, 1, true)),
    cone: () => unico('gCone', () => new T.CylinderGeometry(0.5, 1, 1, 10)),
    esfera: () => unico('gEsfera', () => new T.SphereGeometry(1, 12, 8)),
    plano: () => unico('gPlano', () => new T.PlaneGeometry(1, 1)),
  };

  // Junta geometrias (já sem índice) numa só; a cor de cada uma (userData.cor) vai para os vértices.
  function juntar(lista) {
    let n = 0;
    for (const g of lista) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), cor = new Float32Array(n * 3);
    let o = 0;
    for (const g of lista) {
      const c = g.attributes.position.count, k = g.userData.cor;
      pos.set(g.attributes.position.array.subarray(0, c * 3), o * 3);
      if (g.attributes.normal) nor.set(g.attributes.normal.array.subarray(0, c * 3), o * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array.subarray(0, c * 2), o * 2);
      for (let i = o; i < o + c; i++) { cor[i * 3] = k ? k.r : 1; cor[i * 3 + 1] = k ? k.g : 1; cor[i * 3 + 2] = k ? k.b : 1; }
      o += c;
      g.dispose();
    }
    const r = new T.BufferGeometry();
    r.setAttribute('position', new T.BufferAttribute(pos, 3));
    r.setAttribute('normal', new T.BufferAttribute(nor, 3));
    r.setAttribute('uv', new T.BufferAttribute(uv, 2));
    r.setAttribute('color', new T.BufferAttribute(cor, 3));
    return r;
  }
  // Um lote de peças paradas: cada material vira uma malha só (uma chamada de desenho em vez de dezenas).
  function lote() {
    const porMat = new Map(), m4 = new T.Matrix4(), q = new T.Quaternion(), eu = new T.Euler(), p = new T.Vector3(), s = new T.Vector3(), cima = V(0, 1, 0), d = new T.Vector3();
    const L = {
      m4(geo, material, cor, m) {
        const g = geo.index ? geo.toNonIndexed() : geo.clone();
        g.applyMatrix4(m);
        g.userData = { cor: cor == null ? null : corDe(cor) };       // (objeto novo: o clone divide o userData com o original)
        if (!porMat.has(material)) porMat.set(material, []);
        porMat.get(material).push(g);
        return L;
      },
      // peça em (x, y, z), girada (rx, ry, rz) e esticada (sx, sy, sz)
      por(geo, material, cor, x, y, z, rx, ry, rz, sx, sy, sz) {
        if (sx === undefined) sx = 1;
        if (sy === undefined) sy = sx;
        if (sz === undefined) sz = sx;
        m4.compose(p.set(x || 0, y || 0, z || 0), q.setFromEuler(eu.set(rx || 0, ry || 0, rz || 0)), s.set(sx, sy, sz));
        return L.m4(geo, material, cor, m4);
      },
      caixa(material, cor, x, y, z, l, a, f, rx, ry, rz) { return L.por(G.caixa(), material, cor, x, y, z, rx, ry, rz, l, a, f); },
      // cilindro de raio r e comprimento c, deitado no eixo 'x' ou 'z' (ou em pé)
      cil(material, cor, x, y, z, r, c, eixo, geo) { return L.por(geo || G.cil(), material, cor, x, y, z, eixo === 'z' ? PI / 2 : 0, 0, eixo === 'x' ? PI / 2 : 0, r, c, r); },
      // um tubo de raio r do ponto a ao ponto b
      tubo(material, cor, a, b, r, geo) {
        d.subVectors(b, a);
        const c = d.length();
        q.setFromUnitVectors(cima, d.normalize());
        m4.compose(p.addVectors(a, b).multiplyScalar(0.5), q, s.set(r, c, r));
        return L.m4(geo || G.cil6(), material, cor, m4);
      },
      // uma peça plana (virada para +Z) com o meio em c, o lado +X dela em ex e o lado +Y em ey
      base(geo, material, cor, c, ex, ey, sx, sy) {
        const ez = new T.Vector3().crossVectors(ex, ey);
        return L.m4(geo, material, cor, new T.Matrix4().makeBasis(ex.clone().multiplyScalar(sx), ey.clone().multiplyScalar(sy === undefined ? sx : sy), ez).setPosition(c));
      },
      // fecha o lote em `pai`; (ox, oy, oz): a origem de `pai`, nas medidas em que as peças foram postas
      fechar(pai, ox, oy, oz) {
        const malhas = [];
        for (const [material, lista] of porMat) {
          const g = juntar(lista);
          if (ox || oy || oz) g.translate(-(ox || 0), -(oy || 0), -(oz || 0));
          malhas.push(U.malha(pai, g, material));
        }
        porMat.clear();
        return malhas;
      },
    };
    return L;
  }
  const grupoEm = (pai, x, y, z) => { const g = new T.Group(); g.position.set(x, y, z); pai.add(g); return g; };
  // Uma chapa curva em volta do eixo X: o perfil [[raio, x], ...] varrido do ângulo a0 ao a1 (0 = em cima,
  // positivo para +Z), com as duas faces (frente e verso), para não precisar de material de dois lados.
  function arcoDeChapa(perfil, a0, a1, n) {
    const J = perfil.length, pos = [], ind = [];
    for (let i = 0; i <= n; i++) { const a = mistura(a0, a1, i / n), c = Math.cos(a), s = Math.sin(a); for (const [r, x] of perfil) pos.push(x, r * c, r * s); }
    for (let i = 0; i < n; i++) for (let j = 0; j < J - 1; j++) { const a = i * J + j, b = a + J; ind.push(a, b, a + 1, b, b + 1, a + 1); }
    const frente = new T.BufferGeometry();
    frente.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    frente.setIndex(ind);
    frente.computeVertexNormals();
    const verso = frente.clone(), iv = verso.index.array, nv = verso.attributes.normal.array;
    for (let k = 0; k < iv.length; k += 3) { const t = iv[k + 1]; iv[k + 1] = iv[k + 2]; iv[k + 2] = t; }
    for (let k = 0; k < nv.length; k++) nv[k] = -nv[k];
    const a = frente.toNonIndexed(), b = verso.toNonIndexed();
    a.userData = {}; b.userData = {};
    frente.dispose(); verso.dispose();
    return juntar([a, b]);
  }

  // ---------- texturas ----------
  // Folha metálica amassada: um mosaico de facetas de tons vizinhos, com vincos (a mesma do módulo lunar).
  const tOuro = () => unico('tOuro', () => {
    const tons = ['#eab73e', '#b07a1a', '#f6d370', '#91600f', '#d9a12d', '#c18a1f', '#ffe9a6'];
    const t = U.textura(256, 256, (g, l, a) => {
      const r = U.aleatorio(71);
      g.fillStyle = '#c8952a'; g.fillRect(0, 0, l, a);
      for (let i = 0; i < 560; i++) {
        const x = r() * l, y = r() * a, s = 10 + r() * 36;
        g.globalAlpha = 0.3 + r() * 0.5; g.fillStyle = tons[(r() * tons.length) | 0];
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * s * 2, y + (r() - 0.5) * s * 2); g.lineTo(x + (r() - 0.5) * s * 2, y + (r() - 0.5) * s * 2); g.fill();
      }
      g.globalAlpha = 0.45; g.strokeStyle = '#6a4408'; g.lineWidth = 1;
      for (let i = 0; i < 80; i++) { const x = r() * l, y = r() * a; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 70, y + (r() - 0.5) * 70); g.stroke(); }
    });
    t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  });
  // Chapa de alumínio com as emendas e os rebites (o tampo do chassi).
  const tChapa = () => unico('tChapa', () => {
    const t = U.textura(256, 256, (g, l, a) => {
      const r = U.aleatorio(5);
      g.fillStyle = '#c4c8cd'; g.fillRect(0, 0, l, a);
      for (let i = 0; i < 40; i++) { g.globalAlpha = 0.10 + r() * 0.12; g.fillStyle = r() < 0.5 ? '#e4e7ea' : '#9da3aa'; g.fillRect((r() * 4 | 0) * 64, (r() * 4 | 0) * 64, 64, 64); }
      g.globalAlpha = 1; g.strokeStyle = '#6f757c'; g.lineWidth = 2;
      for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64, a); g.stroke(); g.beginPath(); g.moveTo(0, k * 64); g.lineTo(l, k * 64); g.stroke(); }
      g.fillStyle = '#7d838a';
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) { g.fillRect(i * 64 + 7 + k * 16, j * 64 + 5, 3, 3); g.fillRect(i * 64 + 5, j * 64 + 7 + k * 16, 3, 3); }
    });
    t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  });
  // A banda da roda (um trecho que se repete na volta): a tela de arame trançado, a travessa em V e os dois
  // aros das beiradas. Os vazios levam a cor do arame quase sem opacidade: sem isso a roda escurece de longe.
  const tRoda = () => unico('tRoda', () => {
    const t = U.textura(128, 256, (g, l, a) => {
      g.clearRect(0, 0, l, a);
      g.fillStyle = 'rgba(223,226,230,0.03)'; g.fillRect(0, 0, l, a);
      g.strokeStyle = '#dfe2e6'; g.lineWidth = 3.6; g.lineCap = 'square';
      for (let k = -17; k <= 24; k++) { g.beginPath(); g.moveTo(k * 16, 0); g.lineTo(k * 16 + a, a); g.stroke(); g.beginPath(); g.moveTo(k * 16, 0); g.lineTo(k * 16 - a, a); g.stroke(); }
      g.fillStyle = '#c3c8ce'; g.strokeStyle = '#7c838b'; g.lineWidth = 3; g.lineJoin = 'miter';
      g.beginPath(); g.moveTo(8, 38); g.lineTo(60, 128); g.lineTo(8, 218); g.lineTo(54, 218); g.lineTo(106, 128); g.lineTo(54, 38); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#6f757c';
      for (const [x, y] of [[36, 60], [60, 100], [72, 128], [60, 156], [36, 196]]) g.fillRect(x - 3, y - 3, 6, 6);      // os rebites da travessa
      g.fillStyle = '#f0f1f3'; g.fillRect(0, 0, l, 15); g.fillRect(0, a - 15, l, 15);                                    // os aros
    });
    t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  });
  // Um gomo do prato da antena: a tela, com a vareta em cada beirada e os aros (de baixo para cima: do cubo à borda).
  const tAntena = () => unico('tAntena', () => U.textura(128, 256, (g, l, a) => {
    g.clearRect(0, 0, l, a);
    g.fillStyle = 'rgba(255,255,255,0.03)'; g.fillRect(0, 0, l, a);
    g.strokeStyle = '#ffffff'; g.lineWidth = 3.2; g.lineCap = 'square';
    for (let k = -17; k <= 24; k++) { g.beginPath(); g.moveTo(k * 16, 0); g.lineTo(k * 16 + a, a); g.stroke(); g.beginPath(); g.moveTo(k * 16, 0); g.lineTo(k * 16 - a, a); g.stroke(); }
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 7, a); g.fillRect(l - 7, 0, 7, a);
    g.fillRect(0, 0, l, 8); g.fillRect(0, 84, l, 4); g.fillRect(0, 168, l, 4);
  }));
  // O raio da bateria, de altura 1, com o meio em (0, 0).
  const PONTOS_DO_RAIO = [[0.18, 0.5], [-0.26, -0.06], [-0.02, -0.06], [-0.18, -0.5], [0.26, 0.06], [0.02, 0.06]];
  function raio2d(g, cx, cy, a) {
    g.beginPath();
    PONTOS_DO_RAIO.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](cx + p[0] * a, cy - p[1] * a));
    g.closePath(); g.fill();
  }
  // Os rótulos do rover, numa folha só: a placa com o emblema e o nome, "AMOSTRAS", "BATERIA" e a faixa zebrada.
  const ROTULO = { tatu: [0, 0, 512, 192], amostras: [0, 192, 256, 96], bateria: [256, 192, 256, 96], faixa: [0, 288, 512, 48], faixaCurta: [0, 288, 280, 48] };
  const tRotulos = () => unico('tRotulos', () => U.textura(512, 384, g => {
    g.fillStyle = '#f1f1ec'; g.fillRect(0, 0, 512, 384);
    g.strokeStyle = '#1b1d21'; g.lineWidth = 8; g.strokeRect(4, 4, 504, 184);
    U.emblema(g, 96, 96, 70);
    g.fillStyle = '#1b1d21'; g.font = 'bold 104px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('TATU', 338, 102, 300);
    g.fillStyle = '#ffffff'; g.fillRect(0, 192, 256, 96);
    g.strokeStyle = '#1d3f8f'; g.lineWidth = 6; g.strokeRect(4, 196, 248, 88);
    g.fillStyle = '#1d3f8f'; g.font = 'bold 40px Arial, sans-serif'; g.fillText('AMOSTRAS', 128, 242, 226);
    g.fillStyle = '#f2c230'; g.fillRect(256, 192, 256, 96);
    g.strokeStyle = '#1b1d21'; g.strokeRect(260, 196, 248, 88);
    g.fillStyle = '#1b1d21'; raio2d(g, 296, 240, 62);
    g.font = 'bold 40px Arial, sans-serif'; g.fillText('BATERIA', 408, 242, 176);
    g.save(); g.beginPath(); g.rect(0, 288, 512, 48); g.clip();
    g.fillStyle = '#f2c230'; g.fillRect(0, 288, 512, 48); g.fillStyle = '#1b1d21';
    for (let x = -48; x < 512; x += 40) { g.beginPath(); g.moveTo(x, 336); g.lineTo(x + 20, 336); g.lineTo(x + 68, 288); g.lineTo(x + 48, 288); g.fill(); }
    g.restore();
  }));
  // Um plano de medida 1 que mostra só um dos rótulos da folha.
  const gRot = nome => unico('gRot' + nome, () => {
    const [x, y, l, a] = ROTULO[nome], g = new T.PlaneGeometry(1, 1), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + 1 + uv.getX(i) * (l - 2)) / 512, 1 - (y + 1 + (1 - uv.getY(i)) * (a - 2)) / 384);
    return g;
  });
  // O painel do computador de bordo (tipo o DSKY da Apollo): as luzes de aviso, o mostrador verde e o teclado.
  const tPainel = () => unico('tPainel', () => U.textura(256, 192, (g, l, a) => {
    g.fillStyle = '#23272a'; g.fillRect(0, 0, l, a);
    g.strokeStyle = '#8f9a90'; g.lineWidth = 4; g.strokeRect(2, 2, l - 4, a - 4);
    const luzes = ['#f2c230', '#3a3f3c', '#f4f4ee', '#3a3f3c', '#3a3f3c', '#f2c230', '#f4f4ee', '#3a3f3c'];
    luzes.forEach((c, i) => { g.fillStyle = c; g.fillRect(14 + (i % 2) * 50, 14 + (i >> 1) * 22, 44, 17); });
    g.fillStyle = '#07120a'; g.fillRect(124, 12, 120, 90);
    g.fillStyle = '#1f7a37'; g.fillRect(130, 16, 34, 9); g.fillRect(204, 16, 34, 9); g.fillRect(130, 44, 34, 9);
    g.fillStyle = '#62ff84'; g.font = 'bold 19px Consolas, monospace'; g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillText('63', 136, 36); g.fillText('16', 210, 36); g.fillText('68', 136, 64);
    g.font = 'bold 15px Consolas, monospace'; g.fillText('+01969', 176, 60); g.fillText('-00720', 176, 76); g.fillText('+00011', 176, 92);
    const teclas = [['VERBO', '+', '7', '8', '9', 'LIMPA', 'ENTRA'], ['NOME', '-', '4', '5', '6', 'SEGUE', 'ZERA'], ['', '0', '1', '2', '3', 'TECLA', '']];
    g.textAlign = 'center';
    teclas.forEach((linha, j) => linha.forEach((t, i) => {
      if (!t) return;
      const x = 12 + i * 33.5, y = 112 + j * 25;
      g.fillStyle = '#c9cec6'; g.fillRect(x, y, 30, 21);
      g.fillStyle = '#16191a'; g.font = t.length > 1 ? 'bold 8px Arial, sans-serif' : 'bold 16px Arial, sans-serif';
      g.fillText(t, x + 15, y + 11.5, 28);
    }));
  }));
  // O rótulo do extintor e a plaquinha da caixa de ferramentas.
  const tExtintor = () => unico('tExtintor', () => U.textura(256, 128, (g, l, a) => {
    g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, l, a);
    g.strokeStyle = '#b3241b'; g.lineWidth = 8; g.strokeRect(4, 4, l - 8, a - 8);
    g.fillStyle = '#b3241b'; g.font = 'bold 38px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('EXTINTOR', l / 2, 44, 220);
    g.beginPath(); g.moveTo(128, 70); g.quadraticCurveTo(152, 92, 140, 112); g.quadraticCurveTo(128, 120, 116, 112); g.quadraticCurveTo(104, 92, 128, 70); g.fill();   // a chama
    g.fillStyle = '#1b1d21'; g.fillRect(24, 84, 70, 6); g.fillRect(24, 98, 70, 6); g.fillRect(162, 84, 70, 6); g.fillRect(162, 98, 70, 6);
  }));
  const tFerramentas = () => unico('tFerramentas', () => U.textura(256, 64, (g, l, a) => {
    g.fillStyle = '#e9e9e2'; g.fillRect(0, 0, l, a);
    g.strokeStyle = '#1b1d21'; g.lineWidth = 5; g.strokeRect(3, 3, l - 6, a - 6);
    g.fillStyle = '#1b1d21'; g.font = 'bold 30px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('FERRAMENTAS', l / 2, a / 2 + 2, 232);
  }));

  // ---------- materiais ----------
  const M = {
    pint: () => unico('mPint', () => U.mat(0xffffff, { vertexColors: true, roughness: 0.6 })),                              // o que é pintado
    metal: () => unico('mMetal', () => U.mat(0xffffff, { vertexColors: true, metalness: 0.45, roughness: 0.42 })),          // o que é metal nu
    ouro: () => unico('mOuro', () => U.mat(0xffffff, { map: tOuro(), bumpMap: tOuro(), bumpScale: 2.2, metalness: 0.4, roughness: 0.38, flatShading: true })),
    chapa: () => unico('mChapa', () => U.mat(0xffffff, { map: tChapa(), metalness: 0.3, roughness: 0.5, flatShading: true })),
    roda: () => unico('mRoda', () => U.mat(0xffffff, { map: tRoda(), vertexColors: true, alphaTest: 0.4, side: T.DoubleSide, metalness: 0.3, roughness: 0.5 })),
    antena: () => unico('mAntena', () => U.mat(0xe9b63e, { map: tAntena(), alphaTest: 0.4, side: T.DoubleSide, metalness: 0.4, roughness: 0.45 })),
    rotulos: () => unico('mRotulos', () => U.mat(0xffffff, { map: tRotulos(), roughness: 0.6 })),
    vidro: () => unico('mVidro', () => U.mat(0x0b1118, { roughness: 0.12, metalness: 0.7 })),
    luzAzul: () => unico('mLuzAzul', () => U.luminoso({ color: 0x59d8ff })),
  };

  // ---------- as peças que se repetem ----------
  const RAIO = 0.32;                                // o raio das rodas
  // A roda de tela: a banda (um perfil girado em volta do eixo X), o cubo com a calota, os raios e o aro de
  // dentro (o batente). Tudo com um material só: o que não é tela aponta para um ponto cheio da textura.
  const gRoda = () => unico('gRoda', () => {
    const perfil = [[0.250, -0.086, 0], [0.272, -0.088, 0.05], [0.303, -0.084, 0.17], [0.318, -0.055, 0.32], [0.32, 0, 0.5], [0.318, 0.055, 0.68], [0.303, 0.084, 0.83], [0.272, 0.088, 0.95], [0.250, 0.086, 1]];
    const VOLTAS = 18, torno = new T.LatheGeometry(perfil.map(p => new T.Vector2(p[0], p[1])), 26), uvT = torno.attributes.uv;
    for (let i = 0; i < uvT.count; i++) uvT.setXY(i, uvT.getX(i) * VOLTAS, perfil[i % perfil.length][2]);
    torno.rotateZ(-PI / 2);
    const pneu = torno.toNonIndexed(), pecas = [pneu], m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
    pneu.userData = {}; torno.dispose();
    const peca = (geo, cor, x, y, z, rx, rz, sx, sy, sz) => {
      const g = geo.index ? geo.toNonIndexed() : geo.clone(), uv = g.attributes.uv;
      g.applyMatrix4(m.compose(V(x, y, z), q.setFromEuler(e.set(rx, 0, rz)), V(sx, sy, sz)));
      for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, 0.02);            // um ponto do aro (cheio) da textura
      g.userData = { cor: corDe(cor) };
      pecas.push(g);
    };
    peca(G.cil(), K.aluEsc, 0.015, 0, 0, 0, PI / 2, 0.07, 0.11, 0.07);                              // o cubo (com o motor)
    peca(G.cil(), K.alu, 0.074, 0, 0, 0, PI / 2, 0.088, 0.012, 0.088);                              // a calota
    peca(G.cil8(), K.laranja, 0.082, 0, 0, 0, PI / 2, 0.036, 0.012, 0.036);
    for (let k = 0; k < 8; k++) { const a = k * PI / 4; peca(G.caixa(), K.alu, 0.074, 0.16 * Math.cos(a), 0.16 * Math.sin(a), a, 0, 0.006, 0.2, 0.024); }   // os raios
    peca(G.anel(), K.aluEsc, 0.035, 0, 0, 0, PI / 2, 0.2, 0.06, 0.2);                               // o batente
    return juntar(pecas);
  });
  // O para-lama: uma calha em volta de um terço da roda, mais comprida para o lado do meio do rover (lado = +1: para +Z).
  const gParaLama = lado => unico('gParaLama' + lado, () => arcoDeChapa([[0.304, -0.096], [0.334, -0.096], [0.334, 0.096], [0.304, 0.096]], lado > 0 ? -0.52 : -1.4, lado > 0 ? 1.4 : 0.52, 12));
  const gRaio = () => unico('gRaio', () => new T.ShapeGeometry(new T.Shape(PONTOS_DO_RAIO.map(p => new T.Vector2(p[0], p[1])))));
  // Um arco de alça (meia rosca), no plano XY, com as pontas no eixo X.
  const gAlca = () => unico('gAlca', () => new T.TorusGeometry(1, 0.22, 6, 10, PI));

  // A bateria (a mesma na mão do robô e encaixada no rover): laranja, com as pontas pretas, a alça e o raio.
  // O meio do corpo fica em (0, y, 0); com a alça ela vai de y - 0,075 a y + 0,115.
  function fazBateria(pai, y) {
    const L = lote(), pint = M.pint(), metal = M.metal(), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
    L.caixa(pint, K.laranja, 0, y, 0, 0.21, 0.15, 0.18);
    for (const s of [-1, 1]) {
      L.caixa(pint, K.preto, s * 0.1275, y, 0, 0.045, 0.156, 0.186);
      L.caixa(pint, K.preto, s * 0.075, y + 0.09, 0, 0.014, 0.03, 0.014);            // os pés da alça
      L.cil(metal, K.cobre, s * 0.045, y + 0.08, 0.06, 0.012, 0.012, null, G.cil8());   // os bornes
      // o raio nos dois lados compridos: o contorno preto por trás, o amarelo na frente
      L.base(gRaio(), pint, K.preto, V(0, y, s * 0.0904), s > 0 ? X : X.clone().negate(), Y, 0.132);
      L.base(gRaio(), pint, K.amarelo, V(0, y, s * 0.0909), s > 0 ? X : X.clone().negate(), Y, 0.1);
    }
    L.caixa(pint, K.preto, 0, y + 0.108, 0, 0.164, 0.014, 0.018);                    // a alça
    L.base(gRaio(), pint, K.preto, V(0, y + 0.0754, 0), X, Z.clone().negate(), 0.132);  // ...e o raio em cima
    L.base(gRaio(), pint, K.amarelo, V(0, y + 0.0759, 0), X, Z.clone().negate(), 0.1);
    L.fechar(pai);
  }

  // ---------- o rover ----------
  // As medidas (a frente é -Z). O chassi tem 2,0 m: o meio vai de ZF a ZT, e as duas abas dobram por cima dele.
  const YD = 0.41;                                  // o tampo do chassi (por baixo fica o vão livre de 0,35)
  const ZF = -0.74, ZT = 0.50, YH = 0.48;           // as dobradiças das abas da frente e de trás
  const XR = 0.63, ZR = 0.70;                       // onde ficam as rodas
  const YC = 0.5734, ZC = -0.12;                    // o meio do embrulho, com tudo dobrado (vai parar na origem)
  const MA = 0.4925, MC = 0.5025, MH = 0.0275;      // o mastro: da base ao joelho, do joelho à cabeça, e o recuo da dobradiça do joelho

  E.rover = function () {
    const grupo = new T.Group(), corpo = new T.Group();
    grupo.add(corpo);
    const pint = M.pint(), metal = M.metal(), ouro = M.ouro(), chapa = M.chapa(), rot = M.rotulos();
    const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), nX = V(-1, 0, 0), nZ = V(0, 0, -1);
    const mFarol = U.mat(0x23272c, { emissive: 0xfff0c8, emissiveIntensity: 0, roughness: 0.2 });   // (de cada rover: acende e apaga)
    const mLuz = U.luminoso({ color: 0xff3b30 });

    // ---------- o meio do chassi ----------
    const Lm = lote();
    for (const s of [-1, 1]) {
      Lm.caixa(metal, K.alu, s * 0.37, 0.38, -0.12, 0.06, 0.06, 1.24);                 // as longarinas
      Lm.caixa(metal, K.alu, s * 0.57, 0.38, 0, 0.06, 0.06, 0.72);                     // a beirada da parte larga
      Lm.caixa(metal, K.alu, 0, 0.38, s * 0.33, 1.2, 0.06, 0.06);                      // as travessas
      Lm.caixa(metal, K.alu, 0, 0.38, s > 0 ? 0.465 : -0.705, 0.68, 0.05, 0.05);
      Lm.tubo(metal, K.aluEsc, V(s * 0.40, 0.372, -0.30), V(s * 0.54, 0.372, 0), 0.014);   // as escoras
      Lm.tubo(metal, K.aluEsc, V(s * 0.40, 0.372, 0.30), V(s * 0.54, 0.372, 0), 0.014);
      Lm.caixa(metal, K.alu, s * 0.604, 0.435, 0, 0.012, 0.17, 0.72);                  // a saia do lado, com a placa do nome
      Lm.base(gRot('tatu'), rot, null, V(s * 0.6105, 0.435, 0), s > 0 ? nZ : Z, Y, 0.44, 0.165);
      Lm.caixa(ouro, null, s * 0.485, 0.3535, 0, 0.17, 0.006, 0.6);                    // a manta por baixo
      Lm.caixa(metal, K.aluEsc, s * 0.405, 0.38, -ZR, 0.02, 0.1, 0.12);                // o apoio da suspensão da frente
      // o radiador de cada lado, com as aletas
      Lm.caixa(pint, K.branco, s * 0.5, 0.445, 0, 0.13, 0.066, 0.56);
      for (let k = -3; k <= 3; k++) Lm.caixa(pint, K.grafite, s * 0.5, 0.4795, k * 0.075, 0.11, 0.004, 0.02);
      // o painel solar atrás da caixa de equipamentos (baixo: a aba de trás deita por cima dele)
      Lm.caixa(metal, K.azul, s * 0.2, 0.416, 0.185, 0.3, 0.008, 0.3);
      for (let k = -1; k <= 1; k++) { Lm.caixa(pint, K.branco, s * 0.2, 0.4205, 0.185 + k * 0.1, 0.3, 0.002, 0.005); Lm.caixa(pint, K.branco, s * 0.2 + k * 0.1, 0.4205, 0.185, 0.005, 0.002, 0.3); }
      // as dobradiças das abas
      for (const zh of [ZF, ZT]) {
        Lm.caixa(metal, K.aluEsc, s * 0.37, 0.452, zh + (zh < 0 ? 0.012 : -0.012), 0.05, 0.085, 0.01);
        Lm.cil(metal, K.aco, s * 0.37, YH, zh, 0.016, 0.085, 'x', G.cil8());
      }
      // as paredes da caixa de equipamentos, em volta do encaixe da bateria
      Lm.caixa(ouro, null, s * 0.2075, 0.49, -0.27, 0.105, 0.14, 0.34);
      Lm.caixa(ouro, null, 0, 0.49, s > 0 ? -0.1375 : -0.4025, 0.31, 0.14, 0.075);
      Lm.base(gRot('faixaCurta'), rot, null, V(s * 0.166, 0.5615, -0.27), Z, X, 0.19, 0.022);
      Lm.base(gRot('faixa'), rot, null, V(0, 0.5615, s > 0 ? -0.164 : -0.376), X, nZ, 0.354, 0.022);
      Lm.cil(metal, K.cobre, s * 0.09, 0.428, -0.27, 0.018, 0.012, null, G.cil8());    // os contatos, no fundo do encaixe
      Lm.caixa(mLuz, null, s * 0.215, 0.572, -0.42, 0.07, 0.022, 0.022);               // a luz do encaixe (verde ou vermelha)
    }
    Lm.caixa(chapa, null, 0, 0.4085, 0, 1.2, 0.007, 0.72);                              // o tampo: a parte larga e as duas estreitas
    Lm.caixa(chapa, null, 0, 0.4085, (ZF - 0.36) / 2, 0.8, 0.007, -0.36 - ZF);
    Lm.caixa(chapa, null, 0, 0.4085, (ZT + 0.36) / 2, 0.8, 0.007, ZT - 0.36);
    Lm.caixa(ouro, null, 0, 0.3535, -0.12, 0.66, 0.006, 1.18);                          // a manta dourada por baixo...
    Lm.base(gRot('tatu'), rot, null, V(0, 0.3498, -0.12), X, Z, 0.5, 0.1875);           // ...com a placa (é o que se vê com ele dobrado)
    Lm.caixa(ouro, null, 0, 0.415, -0.27, 0.52, 0.01, 0.34);                            // o fundo da caixa de equipamentos
    Lm.caixa(pint, K.preto, 0, 0.4212, -0.27, 0.31, 0.003, 0.19);
    Lm.base(gRot('bateria'), rot, null, V(0, 0.487, -0.4405), nX, Y, 0.24, 0.09);
    Lm.caixa(metal, K.aluEsc, 0, 0.425, 0.44, 0.09, 0.026, 0.09);                       // o pé do mastro
    for (const s of [-1, 1]) Lm.caixa(metal, K.aluEsc, s * 0.036, 0.452, 0.44, 0.012, 0.05, 0.045);
    Lm.tubo(pint, K.laranja, V(0, 0.424, -0.1), V(0, 0.424, 0.395), 0.006);             // o fio da caixa ao mastro
    Lm.fechar(corpo);
    const batG = grupoEm(corpo, 0, 0, -0.27);
    fazBateria(batG, 0.495);

    // ---------- a aba da frente (com os faróis e o braço) ----------
    const abaF = grupoEm(corpo, 0, YH, ZF), Lf = lote();
    for (const s of [-1, 1]) {
      Lf.caixa(metal, K.alu, s * 0.37, 0.38, -0.875, 0.06, 0.06, 0.25);
      Lf.caixa(metal, K.aluEsc, s * 0.37, 0.452, ZF - 0.014, 0.05, 0.085, 0.01);
      Lf.cil(pint, K.preto, s * 0.3, 0.452, -0.985, 0.042, 0.07, 'z');                 // os faróis
      Lf.cil(metal, K.aco, s * 0.3, 0.452, -1.019, 0.046, 0.008, 'z');
      Lf.cil(mFarol, null, s * 0.3, 0.452, -1.022, 0.037, 0.006, 'z');
    }
    Lf.caixa(metal, K.alu, 0, 0.38, -0.97, 0.8, 0.06, 0.06);                            // a travessa do nariz
    Lf.caixa(chapa, null, 0, 0.4085, -0.875, 0.8, 0.007, 0.25);
    Lf.base(gRot('tatu'), rot, null, V(0, 0.38, -1.0008), nX, Y, 0.155, 0.058);
    Lf.cil(pint, K.grafite, 0.04, 0.425, -0.9, 0.05, 0.03);                             // a torre do ombro do braço
    Lf.cil(pint, K.grafite, 0.04, 0.45, -0.9, 0.03, 0.03);
    Lf.fechar(abaF, 0, YH, ZF);

    // O braço: o ombro vira (em y) e levanta (em x); recolhido, fica atravessado na beirada da frente, com o
    // antebraço dobrado ao lado do braço. Ângulos no plano do braço: 0 = para a frente, positivo para cima.
    const viraG = grupoEm(abaF, 0.04, 0.47 - YH, -0.9 - ZF), ombroG = grupoEm(viraG, 0, 0, 0), cotoveloG = grupoEm(ombroG, 0, 0, -0.5), pulsoG = grupoEm(cotoveloG, 0.055, 0, -0.5);
    lote().cil(pint, K.grafite, 0, 0, 0, 0.036, 0.07, 'x').cil(pint, K.branco, 0, 0, -0.25, 0.02, 0.44, 'z').cil(pint, K.laranja, 0, 0, -0.25, 0.0215, 0.05, 'z')
      .cil(pint, K.grafite, 0.0275, 0, -0.5, 0.031, 0.115, 'x').tubo(pint, K.preto, V(-0.024, 0, -0.04), V(-0.024, 0, -0.47), 0.005).fechar(ombroG);
    lote().cil(pint, K.branco, 0.055, 0, -0.25, 0.018, 0.44, 'z').cil(pint, K.grafite, 0.055, 0, -0.5, 0.027, 0.06, 'x').fechar(cotoveloG);
    lote().caixa(pint, K.laranja, 0, 0, -0.042, 0.05, 0.046, 0.06).fechar(pulsoG);
    const dedoS = grupoEm(pulsoG, 0, 0.016, -0.07), dedoI = grupoEm(pulsoG, 0, -0.016, -0.07), ponta = new T.Object3D();
    lote().caixa(pint, K.grafite, 0, 0.003, -0.05, 0.03, 0.007, 0.1).caixa(pint, K.grafite, 0, -0.004, -0.096, 0.03, 0.014, 0.008).fechar(dedoS);          // o dedo de cima
    lote().caixa(metal, K.aco, 0, -0.003, -0.05, 0.05, 0.005, 0.1).caixa(metal, K.aco, -0.0235, 0.004, -0.05, 0.003, 0.016, 0.09).caixa(metal, K.aco, 0.0235, 0.004, -0.05, 0.003, 0.016, 0.09).fechar(dedoI);   // a pá
    ponta.position.set(0, 0, -0.17); pulsoG.add(ponta);
    // esticado: a ponta no chão, 0,9 m adiante da frente do rover (a conta dos dois segmentos de 0,5 m)
    const MAO = 0.17, T3 = -0.96, pr = 1.0 - MAO * Math.cos(T3), py = 0.01 - 0.47 - MAO * Math.sin(T3), pd = Math.hypot(pr, py);
    const T1 = Math.atan2(py, pr) + Math.acos(Math.min(1, pd)), T2 = Math.atan2(py - 0.5 * Math.sin(T1), pr - 0.5 * Math.cos(T1));

    // ---------- a aba de trás (com a caixa de amostras e a antena) ----------
    const abaT = grupoEm(corpo, 0, YH, ZT), Lt = lote(), caixa = new T.Object3D();
    for (const s of [-1, 1]) {
      Lt.caixa(metal, K.alu, s * 0.37, 0.38, 0.755, 0.06, 0.06, 0.49);
      Lt.caixa(metal, K.aluEsc, s * 0.37, 0.452, ZT + 0.014, 0.05, 0.085, 0.01);
      Lt.caixa(chapa, null, s * 0.29, 0.4085, 0.73, 0.22, 0.007, 0.42);                // o tampo (com um vão no meio: é onde a cabeça se encaixa, dobrada)
      Lt.caixa(pint, K.vermelho, s * 0.33, 0.38, 1.002, 0.06, 0.03, 0.006);            // as lanternas
    }
    Lt.caixa(metal, K.alu, 0, 0.38, 0.97, 0.8, 0.06, 0.06);
    Lt.caixa(metal, K.alu, 0, 0.385, 0.66, 0.68, 0.04, 0.04);
    Lt.caixa(chapa, null, 0, 0.4085, 0.795, 0.36, 0.007, 0.29);
    // a caixa de amostras: branca, com a tampa, o trinco e a alça
    Lt.caixa(pint, K.branco, -0.21, 0.462, 0.77, 0.24, 0.1, 0.24);
    Lt.caixa(pint, K.branco, -0.21, 0.5235, 0.77, 0.252, 0.023, 0.252);
    Lt.caixa(pint, K.grafite, -0.21, 0.5125, 0.77, 0.244, 0.004, 0.244);
    Lt.caixa(metal, K.aco, -0.21, 0.503, 0.898, 0.045, 0.04, 0.008);
    Lt.caixa(pint, K.laranja, -0.21, 0.525, 0.8975, 0.07, 0.016, 0.006);
    Lt.caixa(pint, K.grafite, -0.21, 0.5405, 0.72, 0.11, 0.008, 0.016);
    for (const s of [-1, 1]) Lt.caixa(metal, K.aco, -0.21 + s * 0.08, 0.512, 0.642, 0.03, 0.02, 0.008);
    Lt.base(gRot('amostras'), rot, null, V(-0.21, 0.5353, 0.805), X, nZ, 0.2, 0.075);
    Lt.caixa(metal, K.aluEsc, 0.27, 0.43, 0.96, 0.07, 0.036, 0.07);                     // o pé da antena
    Lt.fechar(abaT, 0, YH, ZT);
    caixa.position.set(-0.21, 0.47 - YH, 0.77 - ZT); abaT.add(caixa);

    // A antena de guarda-chuva: o mastro (que deita), o garfo que vira (azimute) e o prato que levanta (elevação).
    const antG = grupoEm(abaT, 0.27, 0.465 - YH, 0.96 - ZT), antMastro = grupoEm(antG, 0, 0, 0), azG = grupoEm(antMastro, 0, 0.445, 0), elG = grupoEm(azG, -0.085, 0, 0);
    lote().cil(metal, K.aco, 0, 0, 0, 0.018, 0.05, 'x', G.cil8()).cil(metal, K.alu, 0, 0.2, 0, 0.018, 0.4).cil(metal, K.aluEsc, 0, 0.42, 0, 0.03, 0.05).tubo(metal, K.preto, V(0.022, 0.03, 0), V(0.022, 0.39, 0), 0.005).fechar(antMastro);
    lote().caixa(metal, K.aluEsc, -0.035, 0, 0, 0.09, 0.03, 0.036).cil(metal, K.aco, -0.062, 0, 0, 0.024, 0.03, 'x').fechar(azG);
    lote().cil(metal, K.aluEsc, 0, 0, -0.05, 0.038, 0.035, 'z').caixa(metal, K.aluEsc, 0, 0, -0.02, 0.03, 0.03, 0.04).tubo(metal, K.alu, V(0, 0, -0.06), V(0, 0, -0.33), 0.007)
      .cil(metal, K.branco, 0, 0, -0.335, 0.02, 0.035, 'z', G.cil8()).fechar(elG);
    // o prato: 12 varetas e os gomos de tela entre elas, numa malha só, que muda de forma ao abrir
    const prato = (() => {
      const N = 12, S = 3, r0 = 0.035, C = 0.3785, n = N * 2 * (S + 1), pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), ind = [];
      for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) for (let j = 0; j <= S; j++) { const v = (i * 2 + k) * (S + 1) + j; uv[v * 2] = k; uv[v * 2 + 1] = j / S; }
      for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) { const a = i * 2 * (S + 1) + j, b = a + S + 1; ind.push(a, b, a + 1, b, b + 1, a + 1); }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
      geo.setIndex(ind);
      const malha = U.malha(elG, geo, M.antena());
      return {
        malha,
        por(f) {                                  // 0: as varetas juntas, para a frente; 1: o prato aberto (raio 0,4)
          const alfa = mistura(1.535, 0.267, f), ca = Math.cos(alfa), sa = Math.sin(alfa);
          for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) for (let j = 0; j <= S; j++) {
            const v = ((i * 2 + k) * (S + 1) + j) * 3, fi = (i + k) / N * 2 * PI, t = j / S, r = r0 + C * t * ca;
            pos[v] = r * Math.cos(fi); pos[v + 1] = r * Math.sin(fi); pos[v + 2] = -0.06 - (C * t * sa - f * 0.084 * t * (1 - t));
          }
          geo.attributes.position.needsUpdate = true;
          geo.computeVertexNormals();
          geo.computeBoundingSphere();
        },
      };
    })();

    // ---------- as rodas ----------
    // Cada roda tem o seu conjunto (a roda que gira, o para-lama, a suspensão). As da frente prendem no meio do
    // chassi e deitam por cima dele; as de trás prendem na aba de trás, deitam por baixo dela e viram com ela.
    const rodas = [], conjuntos = [];
    function fazRoda(pai, ox, oy, oz, lado, frente) {
      const ext = frente ? 1 : -1, de = V(lado * XR - ox, RAIO - oy, (frente ? -ZR : ZR) - oz);
      const ate = frente ? V(lado * 0.318 - ox, 0.706 - oy, -0.44 - oz) : V(lado * 0.305 - ox, 0.254 - oy, 0.8 - oz);
      const conj = grupoEm(pai, de.x, de.y, de.z), gira = new T.Group();
      conj.add(gira);
      const roda = U.malha(gira, gRoda(), M.roda());
      if (lado < 0) roda.rotation.y = PI;          // a calota para fora
      const Lp = lote();
      Lp.por(gParaLama(ext), pint, K.laranja);
      Lp.caixa(pint, K.grafite, -lado * 0.078, 0, 0, 0.045, 0.13, 0.05);                 // a manga de eixo
      Lp.cil(pint, K.grafite, -lado * 0.048, 0, 0, 0.022, 0.03, 'x', G.cil8());
      for (const a of [-0.3 * ext, 0.75 * ext]) Lp.tubo(pint, K.cinza, V(-lado * 0.1, 0.02, 0), V(-lado * 0.099, 0.312 * Math.cos(a), 0.312 * Math.sin(a)), 0.007);   // os suportes do para-lama
      Lp.fechar(conj);
      // a suspensão: dois braços e o amortecedor, num plano só (dobrada, ela cabe deitada dentro da roda)
      const susp = grupoEm(conj, -lado * 0.058, 0, 0), Ls = lote(), i = -lado;
      Ls.tubo(metal, K.alu, V(i * 0.02, 0.05, 0), V(i * 0.17, 0.085, 0), 0.011);
      Ls.tubo(metal, K.alu, V(i * 0.02, -0.045, 0), V(i * 0.17, 0.03, 0), 0.013);
      Ls.tubo(metal, K.aco, V(i * 0.085, -0.01, 0), V(i * 0.165, 0.14, 0), 0.008);
      Ls.tubo(metal, K.aluEsc, V(i * 0.105, 0.028, 0), V(i * 0.15, 0.112, 0), 0.017);
      Ls.caixa(metal, K.aluEsc, i * 0.17, 0.07, 0, 0.02, 0.16, 0.04);
      Ls.fechar(susp);
      rodas.push(gira);
      conjuntos.push({ conj, susp, de, ate, frente, rolo: ext * lado * PI / 2, vira: ext * lado * PI / 2, desvio: frente ? V(lado * 0.08, 0.1, 0) : V(0, -0.04, 0) });
    }
    fazRoda(corpo, 0, 0, 0, -1, true); fazRoda(corpo, 0, 0, 0, 1, true);
    fazRoda(abaT, 0, YH, ZT, -1, false); fazRoda(abaT, 0, YH, ZT, 1, false);

    // ---------- o mastro e a cabeça ----------
    const mastG = grupoEm(corpo, 0, 0.455, 0.44), joelhoG = grupoEm(mastG, 0, MA, MH), cabeca = grupoEm(joelhoG, 0, MC, -MH), olho = new T.Object3D();
    lote().cil(metal, K.aco, 0, 0, 0, 0.02, 0.058, 'x', G.cil8()).cil(metal, K.alu, 0, MA / 2, 0, 0.022, MA).cil(metal, K.aluEsc, 0, 0.1, 0, 0.027, 0.022).cil(metal, K.aluEsc, 0, 0.3, 0, 0.027, 0.022)
      .caixa(metal, K.aluEsc, 0, MA - 0.014, 0.012, 0.052, 0.045, 0.062).tubo(metal, K.preto, V(0.027, 0.03, 0), V(0.027, MA - 0.04, 0), 0.005).fechar(mastG);
    const Lj = lote();
    Lj.cil(metal, K.aco, 0, 0, 0, 0.015, 0.064, 'x', G.cil8());
    Lj.cil(metal, K.alu, 0, (MC - 0.1) / 2, -MH, 0.018, MC - 0.1);
    Lj.cil(metal, K.aluEsc, 0, MC - 0.105, -MH, 0.03, 0.04);                             // o motor que vira a cabeça
    Lj.caixa(metal, K.aluEsc, 0, MC - 0.078, -MH, 0.334, 0.018, 0.05);                   // a forquilha
    for (const s of [-1, 1]) { Lj.caixa(metal, K.aluEsc, s * 0.161, MC - 0.035, -MH, 0.012, 0.1, 0.04); Lj.cil(metal, K.aco, s * 0.158, MC, -MH, 0.018, 0.02, 'x', G.cil8()); }
    Lj.fechar(joelhoG);
    const Lc = lote();
    Lc.por(unico('gCabeca', () => U.caixaSuave(0.3, 0.13, 0.19, 0.018)), pint, K.branco);
    Lc.caixa(pint, K.preto, 0, 0, -0.096, 0.265, 0.098, 0.004);
    Lc.caixa(pint, K.grafite, 0, 0, 0.097, 0.2, 0.08, 0.006);
    Lc.cil(pint, K.grafite, 0, -0.034, -0.1, 0.011, 0.012, 'z', G.cil8());
    for (const s of [-1, 1]) {
      Lc.cil(pint, K.grafite, s * 0.064, 0, -0.118, 0.04, 0.05, 'z');                    // as duas lentes: os olhos
      Lc.caixa(pint, K.branco, s * 0.064, 0.046, -0.122, 0.092, 0.008, 0.05, 0.1);       // ...com a pálpebra
      Lc.cil(M.vidro(), null, s * 0.064, 0, -0.1445, 0.033, 0.004, 'z');
      Lc.cil(pint, 0x4f9ad6, s * 0.064 + 0.009, 0.009, -0.1468, 0.009, 0.002, 'z', G.cil8());
    }
    Lc.por(G.esfera(), M.luzAzul(), null, 0, 0.04, -0.097, 0, 0, 0, 0.011);              // a luzinha
    Lc.fechar(cabeca);
    olho.position.set(0, 0, -0.155); cabeca.add(olho);

    // ---------- o que se mexe ----------
    const st = { dobra: 0, aberta: 0, az: 0, el: 1.25, est: 0, garra: 0 };
    function aplicarAntena() {
      const s1 = trecho(st.dobra, 0, 0.18);       // dobrando: o prato fecha e vira para o pé do mastro, que deita
      prato.por(st.aberta * (1 - s1));
      azG.rotation.y = mistura(st.az, PI, s1);
      elG.rotation.x = mistura(st.el, -PI / 2, s1);
      antMastro.rotation.x = -PI / 2 * trecho(st.dobra, 0.1, 0.3);
    }
    function aplicarBraco() {
      const e = st.est * (1 - trecho(st.dobra, 0, 0.2));
      const t1 = mistura(0, T1, e) + 0.5 * Math.sin(PI * e), t2 = mistura(PI, T2, suave(e)), t3 = t2 + mistura(0, T3 - T2, e);   // (no meio do caminho o braço passa por cima)
      viraG.rotation.y = PI / 2 * (1 - trecho(e, 0, 0.5));
      ombroG.rotation.x = t1; cotoveloG.rotation.x = t2 - t1; pulsoG.rotation.x = t3 - t2;
      dedoS.rotation.x = mistura(-0.14, 0.5, st.garra); dedoI.rotation.x = mistura(0.14, -0.35, st.garra);
    }
    function aplicarDobra() {
      const d = st.dobra;
      // 1º o mastro, a antena e o braço; 2º a aba da frente e as rodas de trás; 3º as rodas da frente e a aba de trás;
      // por último o embrulho fica em pé (o nariz para baixo, o tampo para -Z) e o meio dele vai para a origem.
      const sm = trecho(d, 0.03, 0.3), s2 = trecho(d, 0.22, 0.48), s3 = trecho(d, 0.46, 0.74), sp = trecho(d, 0.72, 1);
      mastG.rotation.x = -PI / 2 * sm; joelhoG.rotation.x = PI * sm;
      abaF.rotation.x = PI * s2; abaT.rotation.x = -PI * s3;
      for (const c of conjuntos) {
        const s = c.frente ? s3 : s2, b = Math.sin(PI * s);
        c.conj.position.set(mistura(c.de.x, c.ate.x, s) + c.desvio.x * b, mistura(c.de.y, c.ate.y, s) + c.desvio.y * b, mistura(c.de.z, c.ate.z, s) + c.desvio.z * b);
        c.conj.rotation.z = c.rolo * s;
        c.conj.scale.setScalar(1 - 0.055 * s);      // (as rodas de tela cedem um pouco: sem isso as quatro não cabem lado a lado)
        c.susp.rotation.y = c.vira * s;
      }
      const a = -PI / 2 * sp, ca = Math.cos(a), sa = Math.sin(a);
      corpo.rotation.x = a;
      corpo.position.set(0, YC * (1 - sp) - (YC * ca - ZC * sa), ZC * (1 - sp) - (YC * sa + ZC * ca));
      aplicarAntena(); aplicarBraco();
    }
    const api = {
      grupo, rodas, cabeca, olho, caixa,
      girarRodas(d) { const a = (Number(d) || 0) / RAIO; for (const r of rodas) r.rotation.x -= a; },
      antena: {
        grupo: antG,
        abrir(f) { st.aberta = limita(f); aplicarAntena(); },
        apontar(azimute, elevacao) { st.az = Number(azimute) || 0; st.el = Number(elevacao) || 0; aplicarAntena(); },
      },
      braco: { ponta, por(estendido, garra) { st.est = limita(estendido); if (garra !== undefined) st.garra = limita(garra); aplicarBraco(); } },
      farois(ligados) { mFarol.emissiveIntensity = ligados ? 3 : 0; mFarol.color.set(ligados ? 0xfff6e0 : 0x23272c); },
      bateria(posta) { batG.visible = !!posta; mLuz.color.set(posta ? 0x34e36a : 0xff3b30); },
      dobrar(f) { st.dobra = limita(f); aplicarDobra(); },
    };
    api.bateria(false);
    aplicarDobra();
    return api;
  };

  // ---------- os objetos que o robô carrega na mão (a origem no centro) ----------
  E.bateria = function () {
    const grupo = new T.Group();
    fazBateria(grupo, -0.02);
    return { grupo, raio: 0.16, alt: 0.19 };
  };

  // O computador de bordo: a caixa verde-acinzentada com a frente inclinada, o mostrador e o teclado.
  E.computadorDeBordo = function () {
    const grupo = new T.Group(), L = lote(), pint = M.pint(), metal = M.metal();
    const mPainel = unico('mPainel', () => U.mat(0xffffff, { map: tPainel(), emissive: 0xffffff, emissiveMap: tPainel(), emissiveIntensity: 0.22, roughness: 0.5 }));
    const gCorpo = unico('gComputador', () => {
      const perfil = new T.Shape([[0.1, -0.11], [-0.1, -0.11], [-0.1, 0.11], [-0.05, 0.11], [0.1, -0.04]].map(p => new T.Vector2(p[0], p[1])));
      const g = new T.ExtrudeGeometry(perfil, { depth: 0.244, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 });
      g.rotateY(PI / 2);
      return g.center();
    });
    L.por(gCorpo, pint, K.verde);
    L.base(G.plano(), mPainel, null, V(0, 0.0414, -0.0314), V(-1, 0, 0), V(0, Math.SQRT1_2, Math.SQRT1_2), 0.235, 0.176);
    for (const s of [-1, 1]) {
      L.por(gAlca(), pint, K.preto, s * 0.13, 0, 0.035, 0, 0, -s * PI / 2, 0.03);       // as alças dos lados
      L.caixa(metal, K.aco, s * 0.09, -0.112, 0.04, 0.03, 0.012, 0.1);                   // os trilhos de encaixe
    }
    L.cil(metal, K.aco, 0.05, -0.03, 0.112, 0.022, 0.02, 'z');                           // os conectores, atrás
    L.cil(metal, K.aco, -0.05, -0.03, 0.112, 0.016, 0.02, 'z');
    L.caixa(pint, K.laranja, 0, 0.1195, 0.078, 0.12, 0.004, 0.03);
    L.fechar(grupo);
    return { grupo, raio: 0.17, alt: 0.236 };
  };

  // A caixa de ferramentas: vermelha, comprida, com a tampa chanfrada, a alça e os dois fechos.
  E.caixaDeFerramentas = function () {
    const grupo = new T.Group(), L = lote(), pint = M.pint(), metal = M.metal(), y0 = -0.0925;
    const mPlaca = unico('mFerramentas', () => U.mat(0xffffff, { map: tFerramentas(), roughness: 0.6 }));
    const gTampa = unico('gTampaFerramentas', () => {
      const perfil = new T.Shape([[-0.076, 0], [0.076, 0], [0.056, 0.041], [-0.056, 0.041]].map(p => new T.Vector2(p[0], p[1])));
      const g = new T.ExtrudeGeometry(perfil, { depth: 0.332, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 });
      g.rotateY(PI / 2);
      return g.center();
    });
    L.por(unico('gCorpoFerramentas', () => U.caixaSuave(0.34, 0.1, 0.16, 0.01)), pint, K.vermelho, 0, y0 + 0.05, 0);
    L.caixa(pint, K.preto, 0, y0 + 0.102, 0, 0.342, 0.005, 0.162);
    L.por(gTampa, pint, K.fogo, 0, y0 + 0.129, 0);
    for (const s of [-1, 1]) {
      L.caixa(metal, K.aco, s * 0.1, y0 + 0.098, -0.082, 0.035, 0.045, 0.008);          // os fechos
      L.caixa(metal, K.aco, s * 0.1, y0 + 0.1, 0.081, 0.04, 0.02, 0.006);               // as dobradiças
      L.caixa(metal, K.aco, s * 0.065, y0 + 0.16, 0, 0.012, 0.024, 0.014);              // os pés da alça
      L.caixa(metal, K.aco, s * 0.166, y0 + 0.012, 0, 0.012, 0.024, 0.164);             // as cantoneiras
    }
    L.caixa(pint, K.preto, 0, y0 + 0.176, 0, 0.15, 0.016, 0.022);                        // a alça
    L.base(G.plano(), mPlaca, null, V(0, y0 + 0.048, -0.0806), V(-1, 0, 0), V(0, 1, 0), 0.15, 0.0375);
    L.fechar(grupo);
    return { grupo, raio: 0.18, alt: 0.185 };
  };

  // O extintor: o cilindro vermelho em pé, com a válvula, o gatilho, o manômetro, a mangueira e o bico.
  E.extintor = function () {
    const grupo = new T.Group(), L = lote(), pint = M.pint(), metal = M.metal(), y0 = -0.17;
    const mRotulo = unico('mExtintor', () => U.mat(0xffffff, { map: tExtintor(), roughness: 0.55 }));
    L.cil(pint, K.fogo, 0, y0 + 0.13, 0, 0.055, 0.24, null, G.cil16());
    L.por(G.esfera(), pint, K.fogo, 0, y0 + 0.25, 0, 0, 0, 0, 0.055, 0.04, 0.055);       // a calota
    L.cil(pint, K.preto, 0, y0 + 0.007, 0, 0.057, 0.014, null, G.cil16());               // o pé
    L.cil(metal, K.aco, 0, y0 + 0.295, 0, 0.018, 0.03);                                  // o gargalo
    L.caixa(pint, K.preto, 0, y0 + 0.315, 0, 0.04, 0.03, 0.05);                          // a válvula
    L.caixa(pint, K.preto, 0, y0 + 0.334, 0.04, 0.022, 0.008, 0.11, 0.1);                // o gatilho
    L.caixa(pint, K.preto, 0, y0 + 0.306, 0.045, 0.022, 0.008, 0.09, -0.22);             // a alça
    L.cil(pint, K.amarelo, 0, y0 + 0.326, 0.02, 0.005, 0.05, 'x', G.cil8());             // o pino
    L.cil(pint, K.preto, 0.027, y0 + 0.315, 0, 0.02, 0.014, 'x');                        // o manômetro
    L.cil(pint, K.branco, 0.035, y0 + 0.315, 0, 0.016, 0.003, 'x');
    L.caixa(pint, K.vermelho, 0.037, y0 + 0.321, 0, 0.002, 0.014, 0.003, 0.6);           // (o ponteiro)
    L.tubo(pint, K.preto, V(-0.018, y0 + 0.315, 0), V(-0.068, y0 + 0.303, 0), 0.009, G.cil8());   // a mangueira
    L.tubo(pint, K.preto, V(-0.066, y0 + 0.31, 0), V(-0.066, y0 + 0.16, 0), 0.009, G.cil8());
    L.por(G.cone(), pint, K.preto, -0.068, y0 + 0.13, 0, 0, 0, 0, 0.02, 0.07, 0.02);     // o bico
    L.caixa(metal, K.aco, -0.058, y0 + 0.2, 0, 0.012, 0.012, 0.032);                     // a presilha da mangueira
    L.m4(unico('gRotuloExtintor', () => new T.CylinderGeometry(0.0556, 0.0556, 0.1, 12, 1, true, PI - 1.1, 2.2)), mRotulo, null, new T.Matrix4().makeTranslation(0, y0 + 0.11, 0));
    L.fechar(grupo);
    return { grupo, raio: 0.09, alt: 0.34 };
  };
})();

/* O espaço (desafio 10) — os astros e o chão da Lua.
 *
 *   E.terra(raio)            → { grupo, nuvens, animar(t) }       o Atlântico virado para +Z
 *   E.luaGlobo(raio)         → { grupo }                          o lado visível virado para +Z
 *   E.estrelas(raio)         → { grupo, brilho(f) }
 *   E.sol(raio)              → { grupo }
 *   E.terrenoLunar(opcoes)   → { grupo, altura(x, z), pedras, crateras }
 *   E.rastros(maximo, altura)→ { grupo, marcar(x, z, rumo), limpar() }
 *   E.poeira()               → { grupo, animar(t, forca) }
 *
 * Tudo é desenhado aqui (canvas e contas): não há arquivo de imagem. E.tempos guarda quanto cada um levou (ms).
 */
(() => {
  'use strict';
  const T = THREE, E = window.espacoModelos = window.espacoModelos || {}, U = E.util;
  const RAD = Math.PI / 180, DUAS_PI = Math.PI * 2;
  const limita = (v, a, b) => v < a ? a : v > b ? b : v;
  const suave = (a, b, v) => { const t = limita((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const tempos = E.tempos = E.tempos || {};
  const agora = () => performance.now();

  // ---------------------------------------------------------------- ferramentas daqui

  // Uma tela de rascunho (ler = true: a que vai ser lida de volta, ponto a ponto).
  function tela(l, a, ler) {
    const c = document.createElement('canvas');
    c.width = l; c.height = a;
    return { c, g: c.getContext('2d', ler ? { willReadFrequently: true } : undefined) };
  }
  // dados = true: relevo ou aspereza (números, não cor: sem conversão de sRGB).
  function texturaDe(c, dados, repete) {
    const t = new T.CanvasTexture(c);
    t.colorSpace = dados ? T.NoColorSpace : T.SRGBColorSpace;
    t.anisotropy = 8;
    if (repete) t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  }

  // Ruído suave em três dimensões, por tabela (32³ valores sorteados uma vez). Amostrado na esfera,
  // não tem emenda no meridiano nem aperto nos polos, e é bem mais rápido que fazer contas por ponto.
  let tabela = null;
  function preparaTabela() {
    if (tabela) return;
    const r = U.aleatorio(90210);
    tabela = new Float32Array(32768);
    for (let i = 0; i < 32768; i++) tabela[i] = r();
  }
  function ruido3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), t = tabela;
    let fx = x - xi, fy = y - yi, fz = z - zi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    const x0 = xi & 31, x1 = (xi + 1) & 31, y0 = (yi & 31) << 5, y1 = ((yi + 1) & 31) << 5, z0 = (zi & 31) << 10, z1 = ((zi + 1) & 31) << 10;
    const a = t[z0 | y0 | x0], b = t[z0 | y1 | x0], c = t[z1 | y0 | x0], d = t[z1 | y1 | x0];
    const ab = a + (t[z0 | y0 | x1] - a) * fx, cd = b + (t[z0 | y1 | x1] - b) * fx, ef = c + (t[z1 | y0 | x1] - c) * fx, gh = d + (t[z1 | y1 | x1] - d) * fx;
    const frente = ab + (cd - ab) * fy, fundo = ef + (gh - ef) * fy;
    return frente + (fundo - frente) * fz;
  }
  function fractal3(x, y, z, oitavas) {
    let soma = 0, peso = 0.5, total = 0;
    for (let i = 0; i < oitavas; i++) { soma += peso * ruido3(x, y, z); total += peso; x = x * 2.03 + 11.7; y = y * 2.03 + 5.3; z = z * 2.03 + 23.1; peso *= 0.5; }
    return soma / total;
  }
  // Ruído suave em duas dimensões que se repete a cada n células (para um ladrilho emendar no outro).
  function ruidoCiclico(n, semente) {
    const r = U.aleatorio(semente), tab = new Float32Array(n * n);
    for (let i = 0; i < tab.length; i++) tab[i] = r();
    return (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y);
      let fx = x - xi, fy = y - yi;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      const x0 = ((xi % n) + n) % n, x1 = (x0 + 1) % n, y0 = (((yi % n) + n) % n) * n, y1 = (y0 + n) % (n * n);
      const a = tab[y0 + x0], c = tab[y1 + x0];
      return (a + (tab[y0 + x1] - a) * fx) * (1 - fy) + (c + (tab[y1 + x1] - c) * fx) * fy;
    };
  }

  // Um ladrilho de granulado (256 x 256, do cinza ao branco): multiplicado sobre uma pintura, tira a cara de tinta lisa.
  let graoGuardado = null;
  function grao() {
    if (graoGuardado) return graoGuardado;
    const n = 256, t = tela(n, n), img = t.g.createImageData(n, n), d = img.data;
    const r1 = ruidoCiclico(128, 11), r2 = ruidoCiclico(32, 12), r3 = ruidoCiclico(8, 13), r = U.aleatorio(14);
    for (let y = 0, k = 0; y < n; y++) for (let x = 0; x < n; x++, k += 4) {
      const v = 0.34 * r() + 0.3 * r1(x / 2, y / 2) + 0.22 * r2(x / 8, y / 8) + 0.14 * r3(x / 32, y / 32);
      d[k] = d[k + 1] = d[k + 2] = 150 + 105 * v; d[k + 3] = 255;
    }
    t.g.putImageData(img, 0, 0);
    return graoGuardado = t.c;
  }

  // Os carimbos: bolas de beirada macia e a cratera (o fundo escuro = baixo, o anel claro = a borda levantada).
  let carimbosGuardados = null;
  function carimbos() {
    if (carimbosGuardados) return carimbosGuardados;
    const bola = cor => {
      const t = tela(32, 32), g = t.g.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, `rgba(${cor},1)`); g.addColorStop(0.5, `rgba(${cor},0.6)`); g.addColorStop(1, `rgba(${cor},0)`);
      t.g.fillStyle = g; t.g.fillRect(0, 0, 32, 32);
      return t.c;
    };
    // o desenho cobre até 1,5 raio (a borda da cratera fica a 2/3 do carimbo)
    const cratera = chata => {
      const t = tela(64, 64), g = t.g, R = 64 / 3;
      let gr = g.createRadialGradient(32, 32, 0, 32, 32, R * 0.97);
      if (chata) { gr.addColorStop(0, 'rgba(0,0,0,0.52)'); gr.addColorStop(0.68, 'rgba(0,0,0,0.5)'); gr.addColorStop(0.9, 'rgba(0,0,0,0.2)'); }
      else { gr.addColorStop(0, 'rgba(0,0,0,0.62)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.5)'); gr.addColorStop(0.85, 'rgba(0,0,0,0.18)'); }
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      gr = g.createRadialGradient(32, 32, R * 0.62, 32, 32, R * 1.5);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.36, 'rgba(255,255,255,0.5)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.2)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      if (chata) {                                  // o pico no meio das crateras grandes
        gr = g.createRadialGradient(32, 32, 0, 32, 32, R * 0.2);
        gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      }
      return t.c;
    };
    return carimbosGuardados = { escura: bola('0,0,0'), clara: bola('255,255,255'), cratera: cratera(false), crateraChata: cratera(true) };
  }

  // O mapa de normais tirado de um mapa de alturas em tons de cinza (esferico: imagem equiretangular, que
  // dá a volta de lado e aperta nos polos; senão, um ladrilho que se repete). No three r160 a força do
  // bumpMap muda com o tamanho da textura na tela (de perto some, de longe exagera); a do mapa de normais, não.
  function normaisDe(t, forca, esferico) {
    const l = t.c.width, a = t.c.height, o = t.g.getImageData(0, 0, l, a).data, saida = tela(l, a), img = saida.g.createImageData(l, a), d = img.data;
    for (let j = 0, k = 0; j < a; j++) {
      const linha = j * l * 4, cima = (j ? j - 1 : esferico ? 0 : a - 1) * l * 4, baixo = (j < a - 1 ? j + 1 : esferico ? a - 1 : 0) * l * 4;
      const fx = esferico ? forca / Math.max(0.15, Math.cos((0.5 - (j + 0.5) / a) * Math.PI)) : forca;
      for (let i = 0; i < l; i++, k += 4) {
        const dx = (o[linha + (i < l - 1 ? i + 1 : 0) * 4] - o[linha + (i ? i - 1 : l - 1) * 4]) * fx, dy = (o[baixo + i * 4] - o[cima + i * 4]) * forca;
        const inv = 127 / Math.sqrt(dx * dx + dy * dy + 1);
        d[k] = 128 - dx * inv; d[k + 1] = 128 + dy * inv; d[k + 2] = 128 + inv; d[k + 3] = 255;
      }
    }
    saida.g.putImageData(img, 0, 0);
    return texturaDe(saida.c, true, !esferico);
  }

  // Quebra cada trecho de um contorno em pedaços com um desvio sorteado: a costa deixa de parecer um polígono.
  function costa(pontos, sorteio, niveis, fechado) {
    let p = pontos;
    for (let n = 0; n < niveis; n++) {
      const q = [], total = p.length / 2, ate = fechado ? total : total - 1;
      for (let i = 0; i < ate; i++) {
        const j = (i + 1) % total, ax = p[2 * i], ay = p[2 * i + 1], bx = p[2 * j], by = p[2 * j + 1], d = (sorteio() - 0.5) * 0.3;
        q.push(ax, ay, (ax + bx) / 2 - (by - ay) * d, (ay + by) / 2 + (bx - ax) * d);
      }
      if (!fechado) q.push(p[p.length - 2], p[p.length - 1]);
      p = q;
    }
    return p;
  }

  // ---------------------------------------------------------------- a Terra

  // Os contornos, em longitude e latitude (graus), bem simplificados. A América do Sul e a África têm mais pontos.
  const TERRAS = [
    // América do Sul
    [-77.3, 8.7, -75.5, 10.6, -74.2, 11.3, -72.3, 11.9, -71.3, 12.4, -71.9, 11.5, -71.6, 10.7, -70.2, 11.4, -69.9, 12.2, -68.3, 10.6, -66, 10.6, -64, 10.4, -62, 10.7, -61.8, 9.8, -60.8, 8.6, -59, 7.9, -57.5, 6.3, -55.9, 5.9, -54, 5.8, -52.5, 5, -51.2, 4.2, -50, 1.5, -50.3, 0.2, -48.5, -0.3, -48, -0.7, -46, -1, -44.5, -2.3, -43, -2.4, -41.5, -2.9, -40, -2.8, -38.5, -3.7, -37.3, -4.7, -35.3, -5.2, -34.9, -6.5, -34.8, -8, -35.3, -9.3, -36.4, -10.5, -37.4, -11.5, -38.5, -13, -39, -14.8, -39.1, -17, -39.7, -18.5, -40.2, -20.3, -41, -21.9, -42, -23, -43.2, -23, -44.7, -23.3, -46.3, -24, -48, -25.3, -48.6, -26.5, -48.6, -28, -49.7, -29.3, -50.8, -31, -52.1, -32.2, -53.4, -33.7, -54.9, -34.9, -56.2, -34.9, -58.4, -34, -57.2, -35.5, -56.7, -36.4, -57.5, -38, -59, -38.7, -61.5, -39, -62.2, -38.8, -62.2, -40.6, -65, -41, -65, -42.2, -63.6, -42.6, -65, -43.2, -65.3, -45, -67.5, -46, -65.8, -47.2, -67.6, -49, -68.9, -50.3, -69.2, -51.6, -68.4, -52.4, -68.2, -53.4, -66.5, -54.3, -65.1, -54.7, -66.8, -55.2, -67.3, -55.9, -69.5, -55.3, -71.5, -54.6, -73.5, -53.2, -74.7, -52.2, -75.4, -50.5, -75.6, -48.5, -75.6, -46.8, -74.4, -45.5, -74.2, -43.2, -73.9, -41.8, -73.5, -39.9, -73.7, -37.6, -73.1, -36.8, -72.4, -35.3, -71.6, -33, -71.3, -29.9, -70.8, -27.1, -70.4, -23.6, -70.15, -20.2, -70.3, -18.5, -71.3, -17.6, -72, -17, -75.2, -15.4, -76.3, -13.8, -77.1, -12.1, -78.6, -9.1, -79, -8.1, -79.9, -6.8, -81.1, -5.8, -81.3, -4.7, -80.5, -3.5, -79.9, -2.6, -81, -2.2, -80.7, -0.95, -80.05, 0.07, -79.65, 0.97, -78.8, 1.8, -77.1, 3.9, -77.5, 5.5, -77.35, 6.6, -77.9, 7.2],
    // África
    [-5.9, 35.7, -5.3, 35.8, -2.9, 35.2, -1, 35.3, -0.6, 35.7, 3, 36.8, 5, 36.8, 7.8, 36.9, 9.9, 37.3, 11, 37, 10.6, 35.8, 10.9, 35, 10.1, 33.9, 11.1, 33.2, 13.2, 32.9, 15.2, 32.4, 15.8, 31.3, 17.5, 30.9, 19.2, 30.3, 20, 31, 20.1, 32.4, 21.7, 32.9, 23.2, 32.2, 25.2, 31.6, 27.3, 31.4, 29, 30.9, 30, 31.3, 31, 31.6, 32.3, 31.3, 32.5, 30, 33.8, 27.2, 35.6, 23.9, 37.2, 21, 37.2, 19.6, 38.5, 18, 39.5, 15.6, 41.2, 14.6, 42.8, 12.9, 43.3, 12.4, 43.3, 11.6, 45, 10.4, 47, 11.1, 49, 11.3, 51.3, 11.8, 51.1, 10.4, 50.2, 8.2, 49, 6, 48, 4.5, 46.5, 2.6, 45.3, 2, 43.5, 0.3, 42, -1.2, 41, -2, 40.2, -3, 39.7, -4.1, 39.2, -5.5, 39.3, -6.8, 39.5, -8.5, 40.4, -10.3, 40.6, -12.5, 40.8, -14.5, 40, -16.2, 38.2, -17.3, 36.9, -17.9, 35.5, -19.5, 34.9, -19.8, 35.4, -21.5, 35.5, -23.9, 33.5, -25.2, 32.6, -26, 32.9, -27.5, 32.4, -28.6, 31, -29.9, 30, -31.3, 28.3, -32.8, 27.9, -33, 25.7, -34, 23.4, -34.1, 22.1, -34.2, 20, -34.8, 18.5, -34.3, 18.3, -32.7, 18.3, -31.5, 17.3, -30, 16.5, -28.6, 15.2, -26.6, 14.5, -24.5, 14.5, -22.9, 13.4, -20.5, 12, -18, 11.8, -16.5, 12.2, -15.1, 12.5, -13.4, 13.4, -12.3, 13.8, -10.7, 13.2, -8.8, 12.3, -6.1, 12.2, -5, 11.8, -4.6, 11.1, -3.9, 9.7, -2.4, 8.8, -0.7, 9.3, 0.4, 9.6, 1.1, 9.8, 2.3, 9.7, 3.9, 8.9, 4.5, 8.3, 4.5, 7, 4.4, 6, 4.3, 5, 5.8, 4.4, 6.3, 3.4, 6.4, 1.2, 6.1, -0.2, 5.5, -2, 4.8, -3.2, 5.1, -4, 5.3, -5.5, 5, -7.5, 4.4, -9, 5, -10.8, 6.3, -12.5, 7.4, -13.2, 8.5, -13.7, 9.5, -14.8, 10.8, -15.6, 11.9, -16.7, 12.4, -16.8, 13.4, -17.5, 14.7, -16.5, 16, -16.2, 18, -16.2, 19.4, -17, 20.9, -16.2, 23, -15.9, 23.7, -14.9, 24.7, -14.5, 26.1, -13.2, 27.7, -12.9, 27.9, -11.1, 28.8, -10.2, 29.4, -9.6, 30.4, -9.8, 31.5, -9.2, 32.6, -7.6, 33.6, -6.8, 34, -6, 35.2],
    // América do Norte e Central
    [-168, 65.6, -164, 66.5, -162.6, 66.9, -166.8, 68.3, -162, 70.2, -156.6, 71.3, -150, 70.5, -143, 70.1, -136, 69, -128, 70.3, -122, 69.8, -115, 68.9, -108, 68, -100, 68, -96, 68.5, -94.5, 71.8, -90, 69, -85.5, 69.5, -82, 69.5, -81.5, 67, -84.5, 66, -87, 65.2, -88, 64, -91, 63, -93.5, 61.5, -94.5, 59, -92.5, 57, -88, 56.5, -85, 55.3, -82.3, 55.1, -82, 53, -80, 51.3, -79, 52.5, -78.8, 54.5, -76.8, 55.8, -76.5, 57.2, -78.5, 58.7, -77.5, 60, -78.2, 62.3, -74, 62.2, -71.5, 61.2, -69.8, 60.8, -69.6, 59, -68, 58.3, -66, 58.8, -64.6, 60.3, -62.5, 58, -61.5, 56.5, -59.5, 55, -57.5, 54.2, -56, 53, -55.7, 52, -57, 51.4, -59.5, 50.3, -63.5, 50.3, -66.5, 50.2, -68.7, 49, -70, 47.6, -68, 48.6, -65, 49.2, -64.3, 48.8, -65, 47.8, -64.5, 46.2, -63, 45.8, -61.5, 45.7, -60.4, 47, -59.8, 46, -61, 45.3, -63.5, 44.6, -65.8, 43.5, -66.2, 43.8, -64.8, 45.3, -67, 45.1, -69, 44.2, -70.2, 43.6, -70.7, 42.6, -70, 41.7, -71.5, 41.4, -73.9, 40.6, -74.2, 39.5, -75, 38.6, -75.9, 37, -75.6, 35.3, -77, 34.6, -78, 33.9, -79.5, 32.9, -81, 32, -81.4, 30.4, -80.6, 28.4, -80.1, 26.7, -80.3, 25.3, -81.2, 25.2, -81.8, 26.3, -82.7, 27.8, -82.8, 29.2, -84, 30.1, -85.5, 29.8, -87.2, 30.4, -89, 30.3, -89.4, 29.2, -91, 29.3, -93.5, 29.8, -95, 29.2, -97.2, 27.8, -97.3, 25.9, -97.8, 23, -97.8, 22.3, -96.4, 19.5, -94.5, 18.2, -92, 18.6, -90.8, 19.3, -90.5, 20.8, -90, 21.2, -88, 21.5, -87, 21.5, -87.5, 19.8, -87.8, 18.3, -88.3, 16.8, -88.6, 15.9, -87.5, 15.8, -86, 15.9, -84, 15.6, -83.2, 15, -83.5, 12.5, -83.7, 11, -82.8, 9.6, -81.5, 9, -80, 9.2, -79, 9.5, -77.9, 8.9, -77.3, 8.7, -77.2, 7.6, -77.9, 7.2, -78.5, 8.2, -79.5, 8.9, -80.4, 8.2, -80, 7.4, -81.5, 7.6, -82.9, 8.2, -83.7, 8.5, -85, 9.8, -85.8, 10.9, -87.4, 12.9, -89.8, 13.5, -91.5, 14, -93.5, 15.5, -94.8, 16.2, -96.5, 15.7, -98.5, 16.3, -99.9, 16.8, -102, 17.9, -104.3, 19, -105.5, 20.4, -105.3, 21.5, -106.4, 23.2, -108, 25, -109.4, 26, -110.5, 27.3, -112.2, 29, -113, 31, -114.8, 31.8, -114.7, 30, -113, 28, -111.5, 26, -110.3, 24.2, -109.5, 23.2, -110, 22.9, -112, 24.8, -112.3, 26, -114, 27.2, -115, 27.8, -114.3, 28.7, -115.8, 30.4, -116.7, 31.8, -117.2, 32.7, -118.4, 33.8, -120.5, 34.5, -121.9, 36.6, -122.5, 37.8, -123.8, 39.5, -124.3, 40.4, -124.2, 42, -124, 44.5, -124, 46.2, -124.7, 48.4, -123.2, 49.2, -125, 50.3, -127.5, 51, -128.5, 52.5, -130.3, 54.5, -131.5, 55.5, -133.5, 57.5, -135.5, 58.5, -137.5, 58.7, -139.7, 59.6, -143.5, 60, -146.5, 60.8, -148.5, 60, -150, 59.3, -151.8, 59.2, -151.3, 60.5, -150, 61.2, -152.5, 60.2, -153.8, 59, -154.5, 57.8, -156.5, 57, -158.5, 56, -160.5, 55.3, -163.5, 54.8, -161, 56, -158, 57.5, -157.2, 58.8, -160, 58.8, -162, 59, -162, 60, -165, 60.6, -166, 61.8, -164.5, 63, -161, 63.5, -161, 64.5, -163.5, 64.5, -166.5, 64.6],
    // Europa e Ásia (do noroeste da Espanha, pelo norte, até dar a volta)
    [-9.2, 43.2, -8, 43.7, -5, 43.5, -3, 43.4, -1.6, 43.4, -1.2, 44.6, -1.2, 46, -2.2, 47.2, -4.5, 47.9, -4.8, 48.4, -3, 48.8, -1.6, 48.6, -1.7, 49.7, 0.1, 49.5, 1.6, 50.5, 2.5, 51.1, 3.6, 51.5, 4.5, 52.5, 4.8, 53, 6.9, 53.5, 8.5, 53.6, 8.6, 54.9, 8.1, 55.6, 8.2, 57, 10.6, 57.7, 10.3, 56.5, 10, 55.2, 9.8, 54.5, 11, 54, 12.5, 54.4, 14.2, 53.9, 16.5, 54.5, 18.6, 54.7, 19.9, 54.4, 21, 55.5, 21, 57, 22.5, 57.7, 24.1, 57, 24.4, 58.4, 23.5, 59.2, 24.8, 59.4, 28, 59.5, 30.2, 59.9, 28.5, 60.5, 25, 60.2, 22.3, 60, 21.3, 61, 21.5, 63, 24.5, 64.8, 25.4, 65, 24.1, 65.8, 22, 65.5, 21, 64.5, 19, 63.2, 17.3, 62.3, 17.2, 60.7, 18.6, 60.1, 18.1, 59.3, 16.7, 58, 16.4, 56.7, 14.3, 55.4, 13, 55.4, 12.6, 56.2, 11.9, 57.7, 11.2, 59, 10.7, 59.9, 9.5, 59, 8, 58.1, 6.6, 58.1, 5.5, 59, 5, 61, 5.3, 62, 7, 63, 10, 63.9, 11.5, 65, 13, 66.5, 14.5, 68, 17, 69, 19, 70, 22, 70.5, 25.8, 71.1, 28.5, 71, 31, 70.3, 30, 69.7, 33, 69.4, 36, 69.1, 40, 67.8, 41.2, 66.6, 38.5, 66.1, 34.5, 66.5, 32.4, 67.1, 33.5, 66, 34.8, 64.5, 37.5, 63.9, 38, 64.5, 40.5, 64.6, 40, 66, 42.5, 66.4, 44.2, 66, 43.3, 68.6, 46, 68, 46.5, 66.8, 50, 68, 54, 68.3, 57, 68.6, 60.5, 69.8, 64.5, 69.3, 67, 68.8, 67, 71, 68.5, 73, 72.5, 73, 73, 71, 72, 68.5, 74, 68.5, 75, 72, 77.5, 72.5, 80.5, 72, 81, 73.5, 86, 73.8, 87, 75, 95, 76, 100, 76.5, 104.3, 77.7, 110, 76.7, 113.5, 75.6, 111, 74, 113.5, 73.6, 120, 73, 123.5, 73.5, 127, 73.3, 130, 71, 133, 71.5, 137, 71.3, 140, 72.5, 146, 72.3, 150, 71.5, 153, 70.9, 160, 69.7, 164, 69.7, 170, 69.9, 171, 69, 177, 69.5, 180, 68.8, 184, 67.5, 188, 66.9, 190.2, 66.1, 187, 64.4, 184.5, 65.4, 181, 66.3, 178.5, 65.3, 177.5, 64.7, 179.2, 62.3, 175, 61.5, 170.5, 60, 166, 60.2, 164, 59.8, 163, 58, 162, 56.2, 163.3, 56, 161.8, 54.5, 160, 53.2, 158.5, 52.8, 156.7, 51, 155.7, 53, 156, 55, 155.6, 57, 157, 58, 159.5, 59.5, 162, 61.5, 164, 62.5, 160.5, 61.8, 160, 60.8, 156.5, 61.5, 154.5, 59.5, 151, 59.2, 146, 59.3, 143, 59.3, 140, 57.8, 137.5, 54.6, 135.3, 54.7, 137.5, 54, 140.5, 53.2, 141.4, 51.5, 140.5, 49, 139, 47, 136.5, 44.8, 133.5, 42.8, 131.9, 43.1, 130.6, 42.3, 129.8, 41.5, 129.2, 40.6, 127.6, 39.8, 127.5, 39.2, 128.5, 38.3, 129.4, 36.5, 129.3, 35.2, 127.5, 34.6, 126.3, 34.6, 126.5, 36.5, 126.6, 37.5, 125, 38, 125.3, 39.5, 124.3, 40, 121.6, 38.9, 122.2, 40.6, 121, 40.9, 119.6, 39.9, 117.8, 39, 118.9, 37.7, 119.9, 37.2, 121.4, 37.6, 122.5, 37.4, 120.4, 36.1, 119.3, 34.8, 120.9, 32.5, 121.9, 31.2, 121, 30.5, 121.8, 29.9, 120.8, 28, 119.5, 25.9, 118.1, 24.5, 116.7, 23.3, 114.2, 22.3, 112, 21.7, 110.4, 21.2, 110.2, 20.3, 109.7, 21.5, 108.3, 21.6, 107, 20.8, 105.8, 19, 106.6, 17.5, 108.2, 16.1, 109.2, 13.8, 109.3, 12.2, 107.1, 10.4, 106.5, 9.5, 105, 8.6, 104.9, 10, 103.5, 10.6, 102.5, 12, 100.9, 13.4, 99.9, 11.5, 99.3, 9.3, 100.5, 7.2, 102.2, 6.2, 103.4, 4.2, 103.4, 2.5, 104.2, 1.4, 103.4, 1.5, 101.3, 2.9, 100.3, 5.4, 99.6, 6.5, 98.3, 7.9, 98.5, 10, 98.6, 12, 97.7, 14.5, 97.6, 16.5, 96.2, 16.6, 95.3, 15.8, 94.3, 16, 94.4, 18, 93.4, 20, 92, 21.5, 91.8, 22.3, 90.5, 22.3, 89, 21.7, 87, 21.3, 86.4, 19.9, 84.1, 18.3, 82.3, 16.7, 80.3, 15, 80.3, 13.1, 79.8, 10.3, 79, 9.3, 77.5, 8.1, 76.3, 9.9, 75.5, 11.9, 74.8, 12.9, 73.8, 15.4, 72.8, 19, 72.7, 21, 72.5, 22, 71, 20.8, 70, 21, 69, 22.3, 70.2, 23, 68.2, 23.7, 67, 24.8, 64.5, 25.3, 61.5, 25.2, 59, 25.4, 57, 26.8, 56.3, 27.1, 54.5, 26.6, 52.5, 27.6, 50.8, 29, 49.5, 30.2, 48.5, 30, 48, 29.3, 48.7, 28, 50.2, 26.5, 50.3, 25.5, 50.8, 24.8, 50.8, 25.5, 51.2, 26.1, 51.6, 25.3, 51.3, 24.5, 53, 24.1, 54.4, 24.5, 55.3, 25.3, 56.3, 26.3, 56.4, 24.8, 58.6, 23.6, 59.8, 22.5, 58.5, 20.4, 57.7, 19, 56.3, 17.9, 54.1, 17, 52.2, 16, 49.1, 14.5, 45, 12.8, 43.5, 12.7, 42.9, 14.8, 42.5, 16.9, 41, 19.1, 39.2, 21.5, 38, 24.1, 36.5, 26.2, 35, 28.1, 34.9, 29.5, 34.3, 27.8, 33, 28.8, 32.6, 29.9, 32.3, 31.2, 34.2, 31.3, 35, 32.8, 35.5, 33.9, 35.8, 35.5, 36.2, 36.6, 34.6, 36.8, 32.5, 36.1, 30.7, 36.9, 29.1, 36.7, 27.4, 37, 26.3, 38.3, 26.9, 39.5, 26.2, 40, 26, 40.7, 24.4, 40.9, 23.8, 40, 22.9, 40.5, 22.9, 39.3, 24, 38, 23.1, 36.5, 22.5, 36.4, 21.7, 36.8, 21.3, 37.8, 21.1, 38.3, 20.7, 38.9, 20, 39.7, 19.4, 40.5, 19.5, 41.5, 18.5, 42.4, 17, 43, 16.4, 43.5, 15.2, 44.2, 14.4, 45.3, 13.9, 44.8, 13.7, 45.7, 12.3, 45.4, 12.3, 44.3, 13.5, 43.6, 14.2, 42.5, 16.2, 41.9, 15.9, 41.5, 17, 41.1, 18.5, 40.1, 18.4, 39.8, 17.2, 40.4, 16.6, 39.8, 17.1, 39, 16.5, 38.4, 15.7, 37.9, 15.9, 38.7, 16, 39, 15.6, 40.1, 14.9, 40.2, 14.3, 40.8, 13, 41.2, 12.2, 41.8, 11, 42.4, 10.5, 42.9, 10.3, 43.5, 9.8, 44.1, 8.9, 44.4, 8.2, 43.9, 7.3, 43.7, 6, 43.1, 5.4, 43.3, 4, 43.5, 3.1, 43, 3.2, 42.4, 3.2, 41.9, 2.2, 41.4, 0.9, 40.7, 0, 40, -0.3, 39.5, 0.2, 38.8, -0.5, 38.3, -0.7, 37.6, -2.2, 36.7, -4.4, 36.7, -5.3, 36.2, -5.6, 36.1, -6.3, 36.5, -6.4, 36.9, -7.4, 37.2, -8.9, 37, -8.8, 38.4, -9.5, 38.8, -8.9, 40.2, -8.7, 41.2, -8.9, 42.1],
    // Austrália
    [142.5, -10.7, 143.8, -14.5, 145.3, -15.5, 145.8, -16.9, 146.8, -19.2, 148.8, -20.5, 149.2, -21.2, 150.5, -23.4, 152.4, -24.9, 153.2, -25.9, 153.5, -28.2, 153, -30.5, 152.5, -32.2, 151.3, -33.8, 150.2, -36, 149.9, -37.5, 147.5, -38, 146.3, -39.1, 145, -38.2, 143.5, -38.8, 141, -38.1, 139.7, -36.9, 138.5, -35.6, 138.5, -34.8, 137.8, -32.6, 137, -34, 135.9, -34.7, 134.2, -33, 133.5, -32.1, 131.2, -31.5, 129, -31.6, 126, -32.3, 124, -33, 121.9, -33.9, 120, -33.9, 117.9, -35, 116, -34.8, 115.1, -34.3, 115.8, -32, 115, -30, 114.6, -28.8, 113.7, -26.2, 113.5, -25.5, 113.7, -23, 114.2, -21.8, 116.7, -20.6, 118.6, -20.3, 121, -19.5, 122.2, -18, 122.9, -16.5, 124.5, -15.5, 125, -14.5, 126.8, -13.8, 128.2, -14.8, 129.5, -15, 129.8, -13.5, 130.8, -12.4, 132.6, -11.4, 135, -12.2, 136.9, -12.2, 136, -13.5, 135.5, -15, 137.5, -16, 139.5, -17.5, 140.5, -17.5, 141, -16, 141.7, -13.5, 141.6, -12.5, 142, -11],
    // Groenlândia
    [-73, 78.2, -68, 80, -60, 81.9, -45, 82.8, -32, 83.5, -20, 82, -12, 81.5, -18, 79.5, -19, 77, -21.5, 74.5, -22, 72, -22, 70.3, -26.5, 68.5, -33, 67.5, -37.5, 65.7, -40.5, 64, -42.5, 61.5, -43.9, 59.9, -46.5, 60.6, -48.5, 61.5, -50.5, 63, -52, 64.8, -53.6, 67, -51, 69, -54.5, 70.5, -56, 73, -58.5, 75.5, -66.5, 76, -70.5, 77],
    // Madagascar
    [49.3, -12, 50.5, -15.4, 49.8, -17, 49.4, -18.2, 48.5, -21, 47.6, -24, 47, -25, 45.2, -25.6, 44, -24.8, 43.6, -23.4, 43.3, -21.8, 44.4, -20, 44, -18, 44.3, -16.3, 46.3, -15.7, 47.9, -14.3, 48.8, -12.8],
    // Grã-Bretanha e Irlanda
    [-5.7, 50.1, -3.5, 50.3, -1, 50.7, 1.4, 51.2, 1.7, 52.7, 0.3, 53, 0.1, 53.6, -1.2, 54.6, -1.6, 55.5, -2.2, 56, -2, 57.6, -4, 57.6, -3.1, 58.6, -5, 58.6, -5.8, 57.3, -6.2, 56.5, -5.3, 55.6, -4.9, 54.8, -3.2, 54.9, -3.6, 54.4, -3, 53.4, -4.6, 53.3, -4.2, 52.8, -5.3, 51.9, -3.2, 51.4, -4.2, 51.2],
    [-10, 51.7, -8, 51.7, -6.2, 52.2, -6, 53.3, -5.6, 54.5, -6.5, 55.2, -8.2, 55.1, -10, 54.2, -9.5, 53.2, -10.3, 52.1],
    // Islândia
    [-24.3, 65.5, -22.5, 66.4, -18, 66.2, -14.7, 66.2, -13.6, 65, -15.5, 64.2, -18.8, 63.4, -22.5, 63.8, -22, 64.6, -24, 64.9],
    // Japão: Honshu, Hokkaido, Kyushu
    [130.9, 34, 132.5, 35.5, 135.5, 35.7, 137, 37.4, 138.5, 37.4, 139.9, 39.5, 140, 40.6, 141.4, 41.4, 142, 39.5, 141, 38.3, 140.8, 36, 139.8, 35, 138.8, 34.7, 137, 34.6, 136.8, 34.3, 135.8, 33.5, 135.2, 34.6, 133, 34.3, 132.3, 33.9],
    [140.3, 41.5, 141.2, 42.4, 143.3, 42, 145.6, 43.3, 144.3, 44, 141.9, 45.5, 141.6, 43.5, 140, 42.5],
    [130.9, 33.9, 131.9, 33.2, 131.4, 31.4, 130.6, 31.2, 130.2, 32.3, 129.7, 33.2],
    // Sri Lanka
    [79.9, 9.7, 81.2, 8.5, 81.9, 7, 81, 6.2, 80.1, 6, 79.8, 7.5],
    // Sumatra, Java, Bornéu, Nova Guiné
    [95.3, 5.6, 97.5, 5.2, 98.7, 3.7, 100.5, 2.2, 103.5, 0, 103.8, -1, 106, -3, 105.9, -5.8, 104.6, -5.9, 102.3, -3.9, 100.4, -1, 98.8, 1.7, 97, 3.2, 96, 4.5],
    [105.2, -6.8, 106.1, -5.9, 108.5, -6.7, 110.8, -6.4, 112.7, -7, 114.5, -7.7, 114.4, -8.7, 111, -8.3, 108.5, -7.8, 106.5, -7.4],
    [109.3, -0.1, 109, 1.5, 109.6, 2, 111.5, 2.5, 113, 3.2, 115, 5, 116.7, 7, 119.2, 5.3, 117.8, 3.5, 118, 1, 119, 1, 117.5, 0, 116.8, -1.3, 116.2, -3.5, 114.6, -4.1, 114.6, -3.3, 111.7, -3.4, 110.2, -2.9, 110, -1.3],
    [131.2, -0.8, 134, -0.8, 134.5, -2.8, 135.5, -3.3, 137.8, -1.5, 141, -2.6, 143.6, -3.6, 145.8, -5.2, 147.9, -6.7, 147, -7, 148.5, -9, 150.5, -10.4, 147.2, -9.5, 144.5, -7.7, 143.3, -8.5, 141, -9.1, 139, -8.1, 137.7, -8.4, 138.5, -6.9, 136.5, -4.7, 133.5, -3.8, 132.8, -4, 132, -2.9, 131, -1.4],
    // Filipinas: Luzon, Mindanao e as do meio
    [120.6, 18.5, 122.2, 18.4, 122.2, 16, 121.6, 14.2, 124, 12.9, 122.5, 13.6, 120.9, 13.8, 120.2, 14.8, 119.9, 16.3, 120.4, 17.5],
    [122, 7, 123.5, 8.6, 125.4, 9.8, 126.5, 8, 126.2, 6.4, 125.4, 5.6, 124.2, 6.2, 123, 7.5],
    [123.5, 11, 125.5, 12.5, 125.2, 10, 123, 9.5, 122, 10.8, 122.5, 11.8],
    // Tasmânia e Nova Zelândia (norte e sul)
    [144.7, -40.7, 148.3, -40.9, 148, -42.5, 147, -43.6, 146, -43.5, 145.2, -42.2],
    [172.7, -34.4, 174.5, -36, 175.5, -36.6, 176, -37.6, 178.5, -37.7, 177, -39.5, 176.5, -40.5, 175.3, -41.6, 174.8, -41.3, 175, -40, 173.8, -39.3, 174.7, -38, 174.5, -37, 173, -35.2],
    [172.7, -40.5, 174, -41, 174.2, -41.8, 173, -43, 173.1, -43.8, 171.2, -44.5, 170.7, -45.9, 169, -46.6, 168.3, -46.6, 166.5, -46, 166.5, -45.5, 168, -44.2, 170, -43.2, 171.3, -42.3, 172, -41],
    // ilhas do Ártico canadense: Baffin, Victoria, Ellesmere, Banks, Devon; e a Terra Nova
    [-80, 73.7, -76, 72.8, -71, 71, -67.5, 69.5, -61.3, 66.6, -64.5, 65, -66, 62.5, -65, 61.8, -70, 62.7, -73.5, 64.3, -77.5, 64.4, -78, 65.5, -74, 66, -73, 68, -77, 69.5, -80, 70, -85, 70, -88.5, 71.5, -89.5, 73.5, -85, 73.8],
    [-117, 69, -105, 68.6, -101, 69.5, -104.5, 71.5, -108, 73, -114, 73.2, -118.5, 71.5],
    [-80, 76.3, -76, 78.5, -63, 81.5, -63, 82.6, -75, 83.1, -88, 82, -90, 80, -86, 78, -88, 76.5],
    [-125.5, 71.2, -121, 71.5, -117.5, 73.5, -121, 74.5, -124.5, 74.2],
    [-80.5, 75, -92, 74.6, -93, 76.5, -81, 76],
    [-59.3, 47.6, -55.5, 46.9, -53, 46.7, -52.7, 47.6, -53.5, 49.3, -55.8, 50, -55.5, 51.6, -57.3, 50.5, -58.4, 49],
    // Cuba e Hispaniola
    [-84.9, 21.9, -82.5, 23.1, -80, 23, -77, 21.5, -74.2, 20.2, -77.7, 19.9, -78.5, 21, -81.5, 22, -83.5, 22.2],
    [-74.4, 18.5, -72.8, 19.9, -69.9, 19.6, -68.4, 18.6, -70.5, 18.2, -71.7, 17.8],
  ];
  // A costa da Antártida (aberta: fecha pelo polo).
  const ANTARTIDA = [-180, -78, -165, -78, -150, -77, -140, -75.5, -125, -74, -110, -74.5, -100, -73, -90, -73, -78, -73, -70, -70, -68, -67, -62, -64.5, -57, -63.3, -59, -65, -61.5, -68, -61, -72, -60, -75, -60, -77, -45, -78, -35, -78, -28, -76, -20, -73.5, -12, -71.5, 0, -70, 10, -70, 20, -70, 30, -69.5, 38, -69.5, 45, -67.8, 55, -66.5, 62, -67.5, 70, -68.5, 72, -69.5, 78, -68, 85, -66.5, 95, -66, 105, -66.5, 115, -66.5, 125, -66.5, 135, -66, 142, -67, 150, -68.5, 160, -70, 165, -71, 170, -72, 168, -76, 165, -78, 180, -78];
  // Ilhas compridas, feitas de um traço: [largura em graus, pontos...]
  const ILHAS_TRACO = [
    [1.5, 119.8, -5.4, 120.1, -2.6, 120, 0.4, 122, 1, 124.8, 1.4], [1.2, 120.6, -2, 123.2, -0.9], [1.2, 121, -2.6, 122.4, -4.6],   // Celebes
    [0.8, 115, -8.4, 117.5, -8.6, 120, -8.6, 122.8, -8.5], [0.8, 123.8, -10.1, 126.8, -8.6], [0.8, 127.8, 1.6, 128, -0.4], [0.6, 128.2, -3.2, 130.4, -3.3],
    [1.3, 52.5, 71, 56, 73.5, 60, 75.5, 67, 76.6],                                  // Nova Zembla
    [1, 142.5, 46.3, 142.8, 49.5, 143, 52, 142.6, 54.2],                            // Sacalina
    [1, -128, 50.6, -125.5, 49.4, -123.8, 48.6],                                    // Vancouver
    [0.5, 117.3, 8.3, 119.3, 10.5], [0.5, 23.6, 35.3, 26.2, 35.1], [0.8, 148.6, -5.6, 150.5, -5.9, 152, -4.5], [0.5, 155, -6.4, 158, -8.2, 161, -10],
    [0.5, 164.2, -20.3, 166.8, -22.2], [0.4, -172, 52.3, -166, 53.8, -160, 55], [0.35, 146, 44.5, 150, 46.5, 154, 49.3],
    [0.35, -61.6, 15.8, -61, 14, -61.4, 12.2], [0.5, 12.6, 38, 15.5, 38.1, 15, 37],
  ];
  // Ilhas pequenas, redondas: longitude, latitude, raio em longitude, raio em latitude.
  const ILHAS = [109.7, 19.2, 1, 0.8, 121, 23.7, 0.7, 1.6, 133.5, 33.7, 1.3, 0.6, 17, 78.6, 5, 1.4, 98, 79.5, 4, 1.2, 142, 75.2, 5, 0.9, 9.1, 42.2, 0.45, 0.85, 9, 40.1, 0.7, 1.2,
    14.2, 37.5, 1, 0.5, 33.3, 35, 1, 0.35, -77.3, 18.15, 0.9, 0.3, -66.5, 18.2, 0.7, 0.25, -59.3, -51.7, 1.3, 0.5, -155.5, 19.6, 0.6, 0.55, 178, -17.8, 0.6, 0.5, -61.3, 10.4, 0.5, 0.4,
    53.9, 12.5, 0.6, 0.2, -16.5, 28.3, 0.5, 0.25, -14, 28.5, 0.4, 0.3, -23.6, 15.1, 0.4, 0.3, 56.5, -20.7, 0.6, 0.3, -77.8, 24.3, 0.4, 0.9, -63, 49.5, 1.2, 0.25, -153.3, 57.4, 1, 0.5,
    -132.3, 53.3, 0.6, 0.9, 55, 80.7, 4, 0.5, 18.5, 57.5, 0.3, 0.6, 2.9, 39.6, 0.5, 0.3, 120, -9.7, 0.9, 0.3, -36.8, -54.4, 0.8, 0.25, -91, -0.6, 0.5, 0.4, -95, 72.8, 2.5, 1.2, -111, 75.6, 5, 0.8, -99, 73, 2, 1];
  // Mares de dentro e lagos (recortados das terras).
  const AGUAS = [
    [28.9, 41.3, 31.4, 41.2, 33.3, 42, 35.2, 42, 36.3, 41.3, 38.4, 40.9, 41.6, 41.6, 41, 43, 39.7, 43.6, 37.8, 44.7, 36.6, 45.1, 35.4, 45, 34.2, 44.5, 33.5, 44.6, 32.5, 45.4, 33.6, 46.1, 32, 46.5, 30.7, 46.5, 29.7, 45.2, 28.6, 44.2, 27.9, 43.2, 27.9, 42],   // Negro
    [49, 46.5, 51.5, 46.9, 53, 46.5, 53, 45.2, 51, 44.5, 50.3, 44.3, 52.5, 42.5, 52.8, 41.2, 52.9, 40, 53.6, 39, 54, 37.3, 52, 36.7, 50, 37.4, 48.9, 38.4, 49.5, 40.3, 48.5, 41.9, 47.5, 43, 47, 44.5, 47.5, 45.6],   // Cáspio
    [-92, 46.7, -88, 48.8, -85, 47.8, -84.5, 46.5, -87.5, 46.5, -90.5, 46.6], [-87.8, 41.7, -86.2, 42, -85, 45.8, -87.8, 45], [-84.5, 45.9, -80, 45.5, -81.5, 43, -83.5, 43.8],   // Grandes Lagos
    [-83.3, 41.7, -79, 42.9, -80.5, 42.1], [-79.7, 43.3, -76.3, 44, -76.5, 43.4], [31.8, 0.3, 34, 0.2, 34, -2.4, 32, -2.6],
  ];
  // Onde é seco: longitude, latitude, raio em longitude, raio em latitude, força, e a cor da terra ali.
  const SECOS = [
    [9, 23.5, 37, 13, 1.25, 206, 178, 126], [46, 22.5, 16, 13, 1.2, 204, 172, 120], [58, 31, 12, 8, 1, 186, 152, 104], [62, 42, 14, 7, 0.95, 186, 156, 108],
    [94, 41, 24, 8, 1.05, 190, 160, 114], [88, 33, 13, 5, 0.8, 152, 138, 104], [71, 27, 5, 5, 0.95, 200, 168, 116], [46, 7, 7, 7, 0.85, 184, 146, 96],
    [19, -24.5, 9, 9, 1, 190, 148, 98], [132, -25, 20, 10.5, 1.2, 180, 112, 72], [-70.6, -22, 2.8, 11, 1.1, 196, 166, 122], [-68.5, -44.5, 5, 9, 0.9, 152, 138, 100],
    [-40, -8.5, 5, 5.5, 0.36, 150, 142, 90], [-109, 30.5, 10, 9, 1, 190, 154, 108], [-111, 41, 9, 6, 0.75, 156, 142, 102], [33, 38.8, 9, 3.5, 0.5, 156, 142, 100],
    [-3.5, 39.5, 5, 3.5, 0.5, 158, 144, 100], [66, 48, 16, 5, 0.6, 154, 144, 100], [22, -31, 6, 3.5, 0.6, 160, 140, 98], [-101, 39, 6, 9, 0.45, 150, 142, 98],
  ];
  // O verde das terras conforme a latitude (com um tanto de ruído): [latitude, r, g, b].
  const VERDES = [[0, 34, 82, 36], [10, 42, 90, 38], [18, 86, 112, 52], [30, 104, 116, 60], [42, 68, 102, 50], [54, 44, 80, 46], [63, 56, 84, 56], [70, 118, 118, 98], [80, 196, 198, 192]];
  // As serras: [largura em graus, cor, pontos...]
  const SERRAS = [
    [1.9, 'rgba(118,98,76,0.55)', -71, 9, -74.5, 5, -78.3, -1.5, -77, -9, -73, -14, -68.6, -17.5, -68.3, -24, -69.8, -30, -70.3, -36, -71.5, -42, -72.8, -48, -72.2, -51.5],
    [0.5, 'rgba(238,238,232,0.5)', -77.4, -8.5, -73, -14, -68.8, -17, -69.9, -30, -70.3, -34, -71.4, -42, -73, -49.5],
    [2.2, 'rgba(112,98,78,0.42)', -135, 60, -128, 56, -120, 51.5, -115, 46.5, -110.5, 43.5, -106.5, 39.5, -106, 35], [1.6, 'rgba(118,100,78,0.4)', -107.5, 29, -105, 24, -101, 19.5],
    [0.5, 'rgba(236,236,230,0.4)', -152, 62.8, -146, 63.3, -140, 60.6, -134, 58.6], [0.45, 'rgba(236,236,230,0.3)', -119, 51.5, -115.5, 47.5, -110, 43.6, -106.5, 39.5],
    [1.1, 'rgba(120,108,88,0.5)', 6.5, 45, 10, 46.8, 14, 47.2], [0.45, 'rgba(240,240,236,0.55)', 6.8, 45.4, 10, 46.7, 13, 47.1],
    [1.2, 'rgba(126,112,90,0.5)', 40, 43.5, 44, 42.6, 47, 41.5], [0.4, 'rgba(240,240,236,0.5)', 41, 43.3, 44.5, 42.6],
    [3, 'rgba(132,116,94,0.5)', 72, 36.5, 77, 34, 82, 30.5, 87, 28.3, 92, 28.2, 97, 28.6], [1, 'rgba(244,244,240,0.7)', 73, 36, 77, 33.6, 82, 30, 87, 27.9, 92, 27.9, 96.5, 28.6],
    [1.6, 'rgba(128,114,92,0.5)', 70, 41, 80, 42.5, 88, 43.5], [0.4, 'rgba(240,240,236,0.5)', 72, 41.3, 80, 42.4, 86, 43.2],
    [1, 'rgba(110,104,86,0.35)', 59.5, 66, 59, 60, 58, 54], [1.5, 'rgba(134,116,90,0.45)', -8, 31, 2, 34.5, 9, 36],
    [1.2, 'rgba(120,116,104,0.45)', 6.5, 60, 9, 62, 14, 66, 20, 69], [1.6, 'rgba(140,120,94,0.45)', 46, 35, 50, 32, 54, 28.5],
    [2.2, 'rgba(96,104,70,0.4)', 36.5, 13, 38.5, 9, 39, 6], [1.2, 'rgba(112,104,80,0.35)', 28.5, -30.5, 30, -28.5, 31, -25],
    [1.3, 'rgba(100,108,80,0.3)', 147, -36.8, 150, -33, 152, -29], [0.5, 'rgba(30,74,112,0.55)', -73.5, -4.5, -68, -3, -60, -3.2, -55, -2.2, -50.8, -0.9],
    [0.5, 'rgba(58,104,52,0.85)', 32.6, 15.6, 31, 20, 32.8, 26, 31.2, 30.6], [0.9, 'rgba(58,104,52,0.6)', 30.3, 30.9, 31.9, 31.2],
  ];
  // As cidades (as luzes do lado da noite): longitude, latitude, tamanho.
  const CIDADES = [-74, 40.7, 3, -87.6, 41.9, 2, -118.2, 34, 3, -95.4, 29.8, 2, -80.2, 25.8, 2, -79.4, 43.7, 2, -99.1, 19.4, 3, -74.1, 4.7, 2, -77, -12, 2, -70.7, -33.4, 2, -58.4, -34.6, 3, -46.6, -23.5, 4,
    -43.2, -22.9, 3, -43.9, -19.9, 2, -47.9, -15.8, 2, -38.5, -13, 2, -34.9, -8, 2, -38.5, -3.7, 2, -51.2, -30, 2, -49.3, -25.4, 2, -60, -3.1, 1, -48.5, -1.4, 1, -66.9, 10.5, 2, -0.1, 51.5, 3, 2.3, 48.9, 3,
    -3.7, 40.4, 2, -9.1, 38.7, 1, 6, 51.3, 4, 9.2, 45.5, 2, 12.5, 41.9, 2, 13.4, 52.5, 2, 37.6, 55.8, 3, 29, 41, 3, 31.2, 30, 4, 3.4, 6.5, 3, 28, -26.2, 3, 36.8, -1.3, 1, 15.3, -4.3, 1, -7.6, 33.6, 1, 3, 36.7, 1,
    -17.4, 14.7, 1, 13.2, -8.8, 1, 38.7, 9, 1, 18.4, -33.9, 1, 51.4, 35.7, 2, 77.2, 28.6, 5, 72.9, 19.1, 4, 88.4, 22.6, 3, 78.5, 13, 3, 67, 24.9, 2, 90.4, 23.8, 3, 100.5, 13.8, 2, 106.8, -6.2, 3, 103.8, 1.4, 1,
    121, 14.6, 2, 113.5, 22.7, 4, 121.5, 31.2, 5, 116.4, 39.9, 4, 127, 37.5, 3, 139.7, 35.7, 5, 135.5, 34.7, 3, 151.2, -33.9, 2, 145, -37.8, 2, 55.3, 25.3, 1, 46.7, 24.7, 1, 44.4, 33.3, 1, 30.5, 50.4, 1,
    21, 52.2, 1, 18, 59.3, 1, -122.4, 37.8, 2, -122.3, 47.6, 1, -104.9, 39.7, 1, -84.4, 33.7, 2, -96.8, 32.8, 2, -73.6, 45.5, 1, 174.8, -36.9, 1, 115.9, -32, 1, 106.7, 10.8, 2, 105.8, 21, 2, 96.2, 16.8, 1,
    69.2, 41.3, 1, 73.1, 33.7, 2, 74.3, 31.5, 3];
  // ...e as regiões cheias de cidades pequenas: longitude, latitude, raio em longitude, raio em latitude, quantas luzes.
  const REGIOES = [12, 48, 18, 9, 240, -84, 38, 12, 9, 170, 79, 22, 9, 10, 210, 114, 32, 9, 10, 210, 134, 36, 8, 4, 50, -46, -21, 7, 6, 80, 3, 8, 8, 4, 40, 110, -7.3, 4, 1, 30, 31.2, 27, 0.6, 4, 40,
    -100, 20, 5, 3, 40, 40, 33, 10, 5, 50, 28, -27, 4, 3, 25, -62, -32, 6, 5, 30, -38, -8, 4, 6, 40];
  const LONGITUDE_DA_FRENTE = -17;                  // o meio do Atlântico, entre o Brasil e a África: é o que fica virado para +Z

  E.terra = function (raio) {
    const t0 = agora();
    raio = raio || 10;
    preparaTabela();
    const L = 2048, A = 1024, s = U.aleatorio(1500);
    const X = lon => (lon + 180) / 360 * L, Y = lat => (90 - lat) / 180 * A;

    // 1) os contornos viram caminhos de desenho (o que passa do meridiano 180 é desenhado dos dois lados)
    const poe = (cam, p, dx) => { for (let i = 0; i < p.length; i += 2) { const x = X(p[i]) + dx, y = Y(p[i + 1]); if (i) cam.lineTo(x, y); else cam.moveTo(x, y); } cam.closePath(); };
    // (um caminho por terra: juntas num só, duas que se encostam em sentidos contrários abririam um buraco)
    const caminhos = listas => listas.map(lista => {
      const cam = new Path2D(), p = costa(lista, s, 2, true);
      let menor = 999, maior = -999;
      for (let i = 0; i < p.length; i += 2) { menor = Math.min(menor, p[i]); maior = Math.max(maior, p[i]); }
      poe(cam, p, 0);
      if (maior > 180) poe(cam, p, -L);
      if (menor < -180) poe(cam, p, L);
      return cam;
    });
    const terras = caminhos(TERRAS), aguas = caminhos(AGUAS);
    {
      const p = costa(ANTARTIDA, s, 2, false), cam = new Path2D();
      cam.moveTo(-4, A + 4); cam.lineTo(-4, Y(p[1]));
      for (let i = 0; i < p.length; i += 2) cam.lineTo(X(p[i]), Y(p[i + 1]));
      cam.lineTo(L + 4, Y(p[p.length - 1])); cam.lineTo(L + 4, A + 4); cam.closePath();
      terras.push(cam);
    }
    {
      const cam = new Path2D();
      for (let i = 0; i < ILHAS.length; i += 4) {
        const x = X(ILHAS[i]), y = Y(ILHAS[i + 1]), rx = ILHAS[i + 2] * L / 360, ry = ILHAS[i + 3] * A / 180;
        cam.moveTo(x + rx, y); cam.ellipse(x, y, rx, ry, 0, 0, DUAS_PI);
      }
      terras.push(cam);
    }
    const traco = (g, p, de, largura, cor) => {
      g.strokeStyle = cor; g.lineWidth = largura * L / 360; g.lineCap = g.lineJoin = 'round';
      g.beginPath();
      for (let i = de; i < p.length; i += 2) g.lineTo(X(p[i]), Y(p[i + 1]));
      g.stroke();
    };
    // a máscara das terras (branco = terra), usada para recortar a pintura, a aspereza e as luzes
    const mascara = tela(L, A);
    mascara.g.fillStyle = '#fff';
    for (const cam of terras) mascara.g.fill(cam);
    for (const ilha of ILHAS_TRACO) traco(mascara.g, ilha, 1, ilha[0], '#fff');
    mascara.g.globalCompositeOperation = 'destination-out';
    for (const cam of aguas) mascara.g.fill(cam);
    traco(mascara.g, [103.8, 51.6, 106, 52.6, 108.5, 54.2, 109.8, 55.6], 0, 0.45, '#fff');   // o Baikal

    // 2) as cores, calculadas ponto a ponto numa imagem pequena (e depois esticadas): terra, mar e gelo do mar
    const BL = 384, BA = 192, tTerra = tela(BL, BA), tMar = tela(BL, BA), tGelo = tela(BL, BA);
    const iTerra = tTerra.g.createImageData(BL, BA), iMar = tMar.g.createImageData(BL, BA), iGelo = tGelo.g.createImageData(BL, BA);
    const dT = iTerra.data, dM = iMar.data, dG = iGelo.data;
    for (let j = 0, k = 0; j < BA; j++) {
      const lat = 90 - (j + 0.5) / BA * 180, cl = Math.cos(lat * RAD), y3 = Math.sin(lat * RAD), al = Math.abs(lat);
      for (let i = 0; i < BL; i++, k += 4) {
        const lon = (i + 0.5) / BL * 360 - 180, x3 = cl * Math.cos(lon * RAD), z3 = cl * Math.sin(lon * RAD);
        const n = fractal3(x3 * 3.1 + 7, y3 * 3.1 + 3, z3 * 3.1 + 5, 4), n2 = fractal3(x3 * 9.7 + 21, y3 * 9.7 + 13, z3 * 9.7 + 17, 3);
        // a terra: o verde da latitude...
        const tl = al + (n - 0.5) * 16;
        let f = 1;
        while (f < VERDES.length - 1 && VERDES[f][0] < tl) f++;
        const va = VERDES[f - 1], vb = VERDES[f], vt = limita((tl - va[0]) / (vb[0] - va[0]), 0, 1);
        let r = va[1] + (vb[1] - va[1]) * vt, g = va[2] + (vb[2] - va[2]) * vt, b = va[3] + (vb[3] - va[3]) * vt;
        // ...os desertos (ocre)...
        let seco = 0, sr = 0, sg = 0, sb = 0;
        for (let q = 0; q < SECOS.length; q++) {
          const d = SECOS[q], dx = (lon - d[0]) / d[2];
          if (dx > -1 && dx < 1) { const dy = (lat - d[1]) / d[3], w = d[4] * (1 - dx * dx - dy * dy); if (w > seco) { seco = w; sr = d[5]; sg = d[6]; sb = d[7]; } }
        }
        seco = suave(0.12, 0.6, seco + (n2 - 0.5) * 0.5);
        r += (sr - r) * seco; g += (sg - g) * seco; b += (sb - b) * seco;
        const claro = 0.84 + 0.32 * n2;
        r *= claro; g *= claro; b *= claro;
        // ...e o gelo (o norte gelado, a Groenlândia e a Antártida)
        const gx = (lon + 41) / 27, gy = (lat - 73) / 14.5;
        const gelo = Math.max(suave(69, 77, lat + (n - 0.5) * 10), suave(0.05, 0.3, 1 - gx * gx - gy * gy), lat < -58 ? 1 : 0), cg = 232 + 16 * n2;
        dT[k] = r + (cg - r) * gelo; dT[k + 1] = g + (cg + 3 - g) * gelo; dT[k + 2] = b + (cg + 7 - b) * gelo; dT[k + 3] = 255;
        // o mar: mais claro nos trópicos, mais escuro e cinzento perto dos polos
        const t1 = suave(8, 42, al), t2 = suave(48, 72, al), m = (n - 0.5) * 2;
        dM[k] = 13 - 5 * t1 + 6 * t2 + 6 * m; dM[k + 1] = 60 - 20 * t1 + 2 * t2 + 14 * m; dM[k + 2] = 128 - 28 * t1 - 18 * t2 + 18 * m; dM[k + 3] = 255;
        // o gelo do mar
        dG[k] = 234; dG[k + 1] = 240; dG[k + 2] = 247;
        dG[k + 3] = 255 * Math.max(suave(73, 79, lat + (n - 0.5) * 16), 0.9 * suave(62, 67, -lat + (n - 0.5) * 9));
      }
    }
    tTerra.g.putImageData(iTerra, 0, 0); tMar.g.putImageData(iMar, 0, 0); tGelo.g.putImageData(iGelo, 0, 0);

    // 3) a pintura das terras, recortada pela máscara
    const pintura = tela(L, A), gp = pintura.g;
    gp.imageSmoothingQuality = 'high';
    gp.drawImage(tTerra.c, 0, 0, L, A);
    for (const serra of SERRAS) traco(gp, serra, 2, serra[0], serra[1]);
    gp.globalCompositeOperation = 'multiply'; gp.globalAlpha = 0.75; gp.fillStyle = gp.createPattern(grao(), 'repeat'); gp.fillRect(0, 0, L, A);
    gp.globalAlpha = 1; gp.globalCompositeOperation = 'destination-in'; gp.drawImage(mascara.c, 0, 0);

    // 4) o mapa: mar, águas rasas em volta das terras, terras, gelo
    const mapa = tela(L, A), gm = mapa.g;
    gm.imageSmoothingQuality = 'high';
    gm.drawImage(tMar.c, 0, 0, L, A);
    gm.lineJoin = 'round'; gm.strokeStyle = 'rgba(60,150,200,0.12)';
    // (as ilhas miúdas, as últimas da lista, só levam a faixa estreita: a larga viraria um anel em volta de um ponto)
    for (const largura of [22, 12, 6]) { gm.lineWidth = largura; terras.forEach((cam, i) => { if (largura === 6 || i < terras.length - 1) gm.stroke(cam); }); }
    gm.globalCompositeOperation = 'multiply'; gm.globalAlpha = 0.3; gm.fillStyle = gm.createPattern(grao(), 'repeat'); gm.fillRect(0, 0, L, A);
    gm.globalAlpha = 1; gm.globalCompositeOperation = 'source-over';
    gm.drawImage(pintura.c, 0, 0);
    gm.drawImage(tGelo.c, 0, 0, L, A);

    // 5) a aspereza: o mar é liso e devolve o brilho do Sol; a terra e o gelo, não
    const aspero = tela(1024, 512);
    aspero.g.fillStyle = '#b0b0b0'; aspero.g.fillRect(0, 0, 1024, 512);
    aspero.g.drawImage(mascara.c, 0, 0, 1024, 512);
    aspero.g.drawImage(tGelo.c, 0, 0, 1024, 512);

    // 6) a noite: as luzes das cidades (só nas terras) sobre um resto bem fraco do mapa
    const luzes = tela(1024, 512), gl = luzes.g, sl = U.aleatorio(2024);
    const luz = (lon, lat, forte) => {
      gl.fillStyle = `rgba(255,${200 + 36 * sl() | 0},${130 + 60 * sl() | 0},${forte})`;
      const t = sl() < 0.3 ? 2 : 1;
      gl.fillRect(((lon + 540) % 360) / 360 * 1024, (90 - lat) / 180 * 512, t, t);
    };
    const sino = () => (sl() + sl() + sl() - 1.5) / 1.5;
    for (let i = 0; i < CIDADES.length; i += 3) {
      const peso = CIDADES[i + 2], espalha = 0.5 + 0.45 * peso;
      for (let k = 0; k < peso * 9; k++) luz(CIDADES[i] + sino() * espalha * 1.3, CIDADES[i + 1] + sino() * espalha, 0.55 + 0.45 * sl());
    }
    for (let i = 0; i < REGIOES.length; i += 5) for (let k = 0; k < REGIOES[i + 4]; k++) luz(REGIOES[i] + sino() * REGIOES[i + 2], REGIOES[i + 1] + sino() * REGIOES[i + 3], 0.3 + 0.5 * sl());
    gl.globalCompositeOperation = 'destination-in'; gl.drawImage(mascara.c, 0, 0, 1024, 512);
    const noite = tela(1024, 512);
    noite.g.fillStyle = '#000'; noite.g.fillRect(0, 0, 1024, 512);
    noite.g.globalAlpha = 0.07; noite.g.drawImage(mapa.c, 0, 0, 1024, 512);
    noite.g.globalAlpha = 1; noite.g.drawImage(luzes.c, 0, 0);

    const material = new T.MeshStandardMaterial({ map: texturaDe(mapa.c), roughnessMap: texturaDe(aspero.c, true), roughness: 1, metalness: 0, emissive: 0xffffff, emissiveMap: texturaDe(noite.c), fog: false });
    // as luzes da noite só aparecem no lado que o Sol (a primeira luz direcional) não ilumina
    material.onBeforeCompile = sh => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #if NUM_DIR_LIGHTS > 0
          totalEmissiveRadiance *= 1.0 - smoothstep( -0.22, 0.08, dot( normal, directionalLights[ 0 ].direction ) );
        #endif`);
    };
    const grupo = new T.Group();
    const globo = new T.Mesh(new T.SphereGeometry(raio, 128, 64), material);
    globo.rotation.y = -(LONGITUDE_DA_FRENTE + 90) * RAD;
    grupo.add(globo);

    // 7) as nuvens: uma casca branca, com a transparência calculada ponto a ponto (faixas do clima + ciclones)
    const NL = 768, NA = 384, tn = tela(NL, NA), iN = tn.g.createImageData(NL, NA), dN = iN.data, sc = U.aleatorio(77), ciclones = [];
    for (let k = 0; k < 17; k++) {
      const tropical = k >= 13, sul = k % 2 ? -1 : 1;
      const lat = sul * (tropical ? 14 + 8 * sc() : 36 + 22 * sc()) * RAD, lon = ((tropical ? k * 90 + 40 : k * 360 / 13) + sc() * 22) * RAD, r = (tropical ? 5 + 3 * sc() : 11 + 9 * sc()) * RAD;
      const cl = Math.cos(lat), sn = Math.sin(lat), co = Math.cos(lon), so = Math.sin(lon);
      ciclones.push({ x: cl * co, y: sn, z: cl * so, ex: -so, ez: co, nx: -sn * co, ny: cl, nz: -sn * so, r, cosR: Math.cos(r), sul, giro: (tropical ? 3.4 : 2 + 1.4 * sc()), bracos: tropical ? 2 : 1 + (sc() < 0.4 ? 1 : 0), fase: sc() * 6 });
    }
    for (let j = 0, k = 0; j < NA; j++) {
      const lat = 90 - (j + 0.5) / NA * 180, cl = Math.cos(lat * RAD), y3 = Math.sin(lat * RAD), al = Math.abs(lat);
      // quanto de nuvem em cada latitude: a faixa do equador, o céu limpo dos desertos, as tempestades das latitudes médias
      const e1 = (lat - 6) / 6, e2 = (al - 24) / 9, e3 = (al - 53) / 13;
      const clima = 0.2 * Math.exp(-e1 * e1) - 0.3 * Math.exp(-e2 * e2) + 0.42 * Math.exp(-e3 * e3) + 0.12 * suave(66, 86, al);
      for (let i = 0; i < NL; i++, k += 4) {
        const lon = (i + 0.5) / NL * DUAS_PI - Math.PI;
        let px = cl * Math.cos(lon), py = y3, pz = cl * Math.sin(lon), reforco = 0;
        for (let q = 0; q < ciclones.length; q++) {
          const c = ciclones[q], dt = px * c.x + py * c.y + pz * c.z;
          if (dt > c.cosR) {
            const ang = Math.acos(dt > 1 ? 1 : dt), t = 1 - ang / c.r;        // 0 na beirada do ciclone, 1 no olho
            const az = Math.atan2(px * c.nx + py * c.ny + pz * c.nz, px * c.ex + pz * c.ez);
            const braco = 0.5 + 0.5 * Math.cos(c.bracos * az + c.sul * c.giro * 2.4 * Math.log(ang / c.r + 0.03) + c.fase);
            reforco += Math.pow(t, 0.7) * (0.75 * braco * braco - 0.2) * (1 - suave(0.86, 1, t) * 0.9);
            // ...e o que está em volta é torcido junto (quanto mais perto do olho, mais gira)
            const a = c.sul * c.giro * t * t, ca = Math.cos(a), sa = Math.sin(a), u = dt * (1 - ca);
            const rx = px * ca + (c.y * pz - c.z * py) * sa + c.x * u, ry = py * ca + (c.z * px - c.x * pz) * sa + c.y * u, rz = pz * ca + (c.x * py - c.y * px) * sa + c.z * u;
            px = rx; py = ry; pz = rz;
          }
        }
        const wx = ruido3(px * 2.3 + 40, py * 2.3 + 11, pz * 2.3 + 7) - 0.5, wy = ruido3(px * 2.3 + 5, py * 2.3 + 71, pz * 2.3 + 29) - 0.5;
        const dens = fractal3(px * 3.4 + wx * 1.4, py * 5.1 + wy * 1.4, pz * 3.4 - wx * 1.4, 5);
        const limite = 0.58 - 0.2 * (clima + reforco);
        dN[k] = dN[k + 1] = dN[k + 2] = 255;
        dN[k + 3] = 238 * suave(limite, limite + 0.15, dens);
      }
    }
    tn.g.putImageData(iN, 0, 0);
    // (o empurrãozinho na profundidade evita que a casca brigue com o globo quando a Terra está longe e pequena)
    const nuvens = new T.Mesh(new T.SphereGeometry(raio * 1.012, 96, 48), new T.MeshStandardMaterial({ map: texturaDe(tn.c), transparent: true, depthWrite: false, roughness: 1, metalness: 0, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 }));
    nuvens.renderOrder = 1;
    grupo.add(nuvens);

    // 8) o ar: um brilho azul que engrossa na beirada do disco e passa um pouco dela, só do lado que o Sol ilumina
    const RAZAO = 1.03;
    const ar = new T.Mesh(new T.SphereGeometry(raio * RAZAO, 96, 48), new T.ShaderMaterial({
      uniforms: T.UniformsUtils.merge([T.UniformsLib.lights, { uRazao: { value: RAZAO } }]),
      lights: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -12,
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vVista;
        void main() {
          vec4 mv = modelViewMatrix * vec4( position, 1.0 );
          vNormal = normalize( normalMatrix * normal );
          vVista = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uRazao;
        varying vec3 vNormal;
        varying vec3 vVista;
        #if NUM_DIR_LIGHTS > 0
          struct DirectionalLight { vec3 direction; vec3 color; };
          uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
        #endif
        void main() {
          vec3 n = normalize( vNormal ), v = normalize( vVista );
          float c = clamp( dot( n, v ), 0.0, 1.0 );
          float b = sqrt( 1.0 - c * c ) * uRazao;                     // a que distância do centro o olhar passa (1 = a superfície)
          float h = clamp( ( b - 1.0 ) / ( uRazao - 1.0 ), 0.0, 1.0 );  // fora do disco: 0 na superfície, 1 no alto do ar
          float brilho = b < 1.0 ? 0.07 + 0.6 * pow( b, 7.0 ) : 0.67 * pow( 1.0 - h, 2.4 );
          float dia = 1.0;
          vec3 cor = vec3( 0.26, 0.52, 1.0 );
          #if NUM_DIR_LIGHTS > 0
            float sol = dot( n, directionalLights[ 0 ].direction );
            dia = smoothstep( -0.2, 0.3, sol );
            cor = mix( vec3( 1.0, 0.5, 0.26 ), cor, smoothstep( -0.12, 0.22, sol ) );   // a faixa do pôr do sol
          #endif
          gl_FragColor = vec4( cor * brilho * dia, 1.0 );
        }`,
    }));
    ar.renderOrder = 2;
    grupo.add(ar);
    for (const m of [globo, nuvens, ar]) m.userData.semSombra = true;

    tempos.terra = agora() - t0;
    return { grupo, nuvens, animar(t) { nuvens.rotation.y = t * 0.004; } };
  };

  // ---------------------------------------------------------------- o globo da Lua

  // Os mares (e os fundos escuros de algumas crateras): longitude, latitude, raio em graus, força.
  const MARES = [-58, 22, 17, 1, -52, 2, 12, 0.95, -62, 40, 9, 0.9, -44, -8, 7, 0.85,              // Tempestades
    -16, 33, 19, 1, -32, 45, 5, 0.9,                                                              // Chuvas e a baía do Arco-Íris
    18, 27, 11.5, 1, 31, 9, 12.5, 1, 24, 3, 6, 0.9, 38, 2, 6, 0.9,                                // Serenidade, Tranquilidade
    59, 17, 8.5, 1, 51, -6, 11, 0.95, 53, -16, 6, 0.85, 35, -15, 6, 1,                            // Crises, Fecundidade, Néctar
    -17, -21, 11.5, 0.95, -39, -24, 7, 1, -23, -10, 7, 0.9, -31, 8, 8, 0.85,                      // Nuvens, Humores, Conhecido, Ilhas
    4, 13, 4.5, 0.9, -8, 11, 5, 0.85, 0, 2, 3.2, 0.8,                                             // Vapores, baías do meio
    -30, 56, 5, 0.8, -12, 57, 5, 0.8, 6, 56, 5, 0.8, 24, 55, 5, 0.75, 38, 53, 4, 0.7, -48, 52, 7, 0.8, 30, 38, 4, 0.7,   // Frio
    -9.4, 51.6, 1.9, 1, -68.6, -5.2, 3.2, 1,                                                      // Platão, Grimaldi
    87, 1, 6, 0.85, 86, 13, 5, 0.75, 81, 57, 4, 0.75, 93, -39, 8, 0.6,                            // os da beirada leste
    -93, -19.5, 5, 0.9, 148, 27, 5.5, 0.95, 129, -20.4, 3.2, 1, 163, -34, 5, 0.8, 175, -37, 3, 0.6, -170, -53, 26, 0.3];   // o lado de lá
  // As crateras com nome: longitude, latitude, raio (graus), quantos raios claros, comprimento mínimo e máximo deles (graus), força.
  const CRATERAS_COM_NOME = [-11.2, -43.3, 1.4, 30, 12, 58, 1,       // Tycho
    -20.1, 9.6, 1.55, 24, 5, 18, 0.8, -38, 8.1, 0.6, 16, 3, 9, 0.75, -47.5, 23.7, 0.7, 14, 2, 7, 0.9,     // Copérnico, Kepler, Aristarco
    46.9, 16.1, 0.5, 10, 2, 7, 0.7, 61, -8.9, 2.2, 12, 3, 8, 0.4, 54, -32.5, 0.8, 14, 4, 14, 0.6, -10, 73.5, 0.85, 14, 4, 14, 0.6, 50.3, 61.7, 0.5, 10, 3, 9, 0.5,
    102.9, 36, 0.45, 22, 5, 22, 0.8, -163.3, 22, 1.2, 22, 6, 24, 0.8, -113.8, 18.3, 1.1, 16, 5, 18, 0.6, 123.3, -5.3, 0.5, 14, 3, 10, 0.6, -165, -10.4, 0.8, 16, 4, 14, 0.6,
    -14.1, -58.6, 3.7, 0, 0, 0, 0, -1.9, -9.2, 2.5, 0, 0, 0, 0, -2.8, -13.4, 1.8, 0, 0, 0, 0, 26.4, -11.4, 1.65, 0, 0, 0, 0, 60.4, -25.3, 2.9, 0, 0, 0, 0, -4, 29.7, 1.35, 0, 0, 0, 0,
    30, 31.8, 1.55, 0, 0, 0, 0, -40, -17.5, 1.8, 0, 0, 0, 0, -55, -44.4, 3.4, 0, 0, 0, 0, 4, -11.2, 2.1, 0, 0, 0, 0, -6.3, -50.5, 2.7, 0, 0, 0, 0, -21.8, -49.6, 2.4, 0, 0, 0, 0,
    -69, -66.5, 5, 0, 0, 0, 0, 81, -27, 3.3, 0, 0, 0, 0, -129, 2, 9, 0, 0, 0, 0, -157, -4.5, 7, 0, 0, 0, 0, -151, -36, 8.5, 0, 0, 0, 0, 141, 5.5, 5.2, 0, 0, 0, 0, 149, -20, 4.4, 0, 0, 0, 0,
    17.4, 50.2, 1.4, 0, 0, 0, 0, -11.3, 14.5, 0.95, 0, 0, 0, 0];

  E.luaGlobo = function (raio) {
    const t0 = agora();
    raio = raio || 10;
    preparaTabela();
    const L = 2048, A = 1024, s = U.aleatorio(1969), C = carimbos();
    const X = lon => (lon + 180) / 360 * L, Y = lat => (90 - lat) / 180 * A;

    // 1) ponto a ponto, numa imagem pequena: os mares (de contorno irregular), as manchas das terras altas e o relevo largo
    const BL = 512, BA = 256, tCor = tela(BL, BA), tAlt = tela(BL, BA), iC = tCor.g.createImageData(BL, BA), iA = tAlt.g.createImageData(BL, BA), dC = iC.data, dA = iA.data;
    const mar = new Float32Array(BL * BA), mares = [];
    for (let i = 0; i < MARES.length; i += 4) {
      const lo = MARES[i] * RAD, la = MARES[i + 1] * RAD, r = MARES[i + 2] * RAD;
      mares.push({ x: Math.cos(la) * Math.cos(lo), y: Math.sin(la), z: Math.cos(la) * Math.sin(lo), r, perto: Math.cos(Math.min(3.1, r * 1.5)), forca: MARES[i + 3] });
    }
    for (let j = 0, k = 0; j < BA; j++) {
      const lat = 90 - (j + 0.5) / BA * 180, cl = Math.cos(lat * RAD), y3 = Math.sin(lat * RAD);
      for (let i = 0; i < BL; i++, k += 4) {
        const lon = ((i + 0.5) / BL * 360 - 180) * RAD, x3 = cl * Math.cos(lon), z3 = cl * Math.sin(lon);
        const n = fractal3(x3 * 2.6 + 3, y3 * 2.6 + 9, z3 * 2.6 + 1, 4), n2 = fractal3(x3 * 8.3 + 17, y3 * 8.3 + 5, z3 * 8.3 + 27, 3);
        let m = -1, forca = 0;
        for (let q = 0; q < mares.length; q++) {
          const c = mares[q], dt = x3 * c.x + y3 * c.y + z3 * c.z;
          if (dt > c.perto) { const v = 1 - Math.acos(dt > 1 ? 1 : dt) / c.r; if (v > m) { m = v; forca = c.forca; } }
        }
        const mv = suave(-0.1, 0.1, m + (n - 0.5) * 0.5 + (n2 - 0.5) * 0.24) * forca;
        mar[j * BL + i] = mv;
        const alta = 156 + (n - 0.5) * 50 + (n2 - 0.5) * 30, baixa = 82 + (n - 0.5) * 22 + (n2 - 0.5) * 16, c = alta + (baixa - alta) * mv;
        dC[k] = c * (1 - 0.03 * mv); dC[k + 1] = c * 0.985; dC[k + 2] = c * (0.95 + 0.05 * mv); dC[k + 3] = 255;
        // os mares são planos e um pouco mais baixos; as terras altas, enrugadas
        dA[k] = dA[k + 1] = dA[k + 2] = 128 + ((n - 0.5) * 84 + (n2 - 0.5) * 44) * (1 - 0.8 * mv) - 18 * mv; dA[k + 3] = 255;
      }
    }
    tCor.g.putImageData(iC, 0, 0); tAlt.g.putImageData(iA, 0, 0);
    const marEm = (lon, lat) => mar[limita((90 - lat) / 180 * BA | 0, 0, BA - 1) * BL + limita((lon + 180) / 360 * BL | 0, 0, BL - 1)];

    // 2) a cor e o relevo em tamanho inteiro
    const cor = tela(L, A), alt = tela(L, A), gc = cor.g, ga = alt.g;
    gc.imageSmoothingQuality = 'high';
    gc.drawImage(tCor.c, 0, 0, L, A); ga.drawImage(tAlt.c, 0, 0, L, A);
    gc.globalCompositeOperation = 'multiply'; gc.globalAlpha = 0.5; gc.fillStyle = gc.createPattern(grao(), 'repeat'); gc.fillRect(0, 0, L, A);
    gc.globalCompositeOperation = 'source-over';
    ga.globalAlpha = 0.14; ga.fillStyle = ga.createPattern(grao(), 'repeat'); ga.fillRect(0, 0, L, A);
    // um carimbo no mapa equiretangular: mais largo quanto mais perto do polo, e repetido do outro lado se cruza a emenda
    const carimba = (g, img, lon, lat, r, alfa) => {
      const x = X(lon), y = Y(lat), ry = r * A / 180, rx = ry / Math.max(0.14, Math.cos(lat * RAD));
      g.globalAlpha = alfa;
      g.drawImage(img, x - rx, y - ry, rx * 2, ry * 2);
      if (x - rx < 0) g.drawImage(img, x - rx + L, y - ry, rx * 2, ry * 2); else if (x + rx > L) g.drawImage(img, x - rx - L, y - ry, rx * 2, ry * 2);
    };
    // as crateras sem nome, das maiores para as menores (nos mares, que são mais novos, há poucas)
    const sorteia = (quantas, rMin, rMax, expo, f) => {
      for (let k = 0; k < quantas; k++) {
        const lat = Math.asin(s() * 2 - 1) / RAD, lon = s() * 360 - 180, r = rMin + (rMax - rMin) * Math.pow(s(), expo), idade = s(), sorte = s();
        if (Math.abs(lat) > 86 || (marEm(lon, lat) > 0.5 && sorte < 0.74)) continue;
        f(lon, lat, r, idade, sorte);
      }
    };
    sorteia(120, 2.5, 7, 3, (lon, lat, r, idade) => { carimba(ga, C.crateraChata, lon, lat, r * 1.5, 0.55 + 0.4 * idade); carimba(gc, C.crateraChata, lon, lat, r * 1.5, 0.16); });
    sorteia(1500, 0.9, 2.5, 2, (lon, lat, r, idade) => { carimba(ga, C.cratera, lon, lat, r * 1.5, 0.45 + 0.5 * idade); carimba(gc, C.cratera, lon, lat, r * 1.5, 0.1 + 0.12 * idade); });
    sorteia(3600, 0.3, 0.9, 1.6, (lon, lat, r, idade, sorte) => {
      carimba(ga, C.cratera, lon, lat, r * 1.5, 0.4 + 0.5 * idade);
      if (sorte > 0.8) carimba(gc, C.clara, lon, lat, r * 2.2, 0.2 + 0.3 * idade);          // as novas têm um halo claro
    });
    // as com nome: a cratera, o halo e os raios claros (traços ao longo de círculos máximos, afinando)
    for (let i = 0; i < CRATERAS_COM_NOME.length; i += 7) {
      const [lon, lat, r, quantos, cMin, cMax, forca] = CRATERAS_COM_NOME.slice(i, i + 7);
      carimba(ga, r > 1.2 ? C.crateraChata : C.cratera, lon, lat, r * 1.5, 1);
      carimba(gc, C.cratera, lon, lat, r * 1.5, 0.3);
      if (!quantos) continue;
      carimba(gc, C.clara, lon, lat, r * 4.5 + cMin * 0.5, 0.85 * forca);
      carimba(gc, C.clara, lon, lat, r * 2.4, 0.9 * forca);
      const la = lat * RAD, lo = lon * RAD, cl = Math.cos(la), sn = Math.sin(la), co = Math.cos(lo), so = Math.sin(lo);
      gc.strokeStyle = '#fffdf6'; gc.lineCap = 'round';
      for (let k = 0; k < quantos; k++) {
        const az = (k + s() * 0.9) / quantos * DUAS_PI, comp = (cMin + (cMax - cMin) * Math.pow(s(), 2.2)) * RAD, grosso = (0.7 + 0.8 * s()) * (0.8 + r * 0.9) * (cMax > 40 ? 1.5 : 1);
        const tx = Math.cos(az) * -sn * co + Math.sin(az) * -so, ty = Math.cos(az) * cl, tz = Math.cos(az) * -sn * so + Math.sin(az) * co;
        let xa = 0, ya = 0;
        for (let p = 0; p <= 12; p++) {
          const d = r * RAD + (comp - r * RAD) * p / 12, cd = Math.cos(d), sd = Math.sin(d);
          const x3 = cl * co * cd + tx * sd, y3 = sn * cd + ty * sd, z3 = cl * so * cd + tz * sd;
          const x = X(Math.atan2(z3, x3) / RAD), y = Y(Math.asin(limita(y3, -1, 1)) / RAD);
          if (p && Math.abs(x - xa) < L / 2 && s() > 0.12) {            // (alguns trechos faltam: o raio é falhado)
            const alfa = 0.42 * forca * (1 - (p - 0.5) / 12) + 0.03, largo = grosso * (2.3 - 1.5 * p / 12) / Math.max(0.3, Math.cos(Math.asin(limita(y3, -1, 1))));
            gc.beginPath(); gc.moveTo(xa, ya); gc.lineTo(x, y);
            gc.globalAlpha = alfa * 0.4; gc.lineWidth = largo * 3; gc.stroke();      // o claro espalhado em volta do risco
            gc.globalAlpha = alfa; gc.lineWidth = largo; gc.stroke();
          }
          xa = x; ya = y;
        }
      }
    }
    gc.globalAlpha = 1;

    const material = new T.MeshStandardMaterial({ map: texturaDe(cor.c), normalMap: normaisDe(alt, 0.016, true), roughness: 0.96, metalness: 0, fog: false });
    const grupo = new T.Group(), globo = new T.Mesh(new T.SphereGeometry(raio, 128, 64), material);
    globo.rotation.y = -Math.PI / 2;                 // o meio do lado visível (longitude 0) virado para +Z
    globo.userData.semSombra = true;
    grupo.add(globo);
    tempos.luaGlobo = agora() - t0;
    return { grupo };
  };

  // ---------------------------------------------------------------- as estrelas e o Sol

  E.estrelas = function (raio) {
    const t0 = agora();
    raio = raio || 2000;
    preparaTabela();
    const grupo = new T.Group(), s = U.aleatorio(4242), materiais = [];
    const inclina = new T.Matrix4().makeRotationFromEuler(new T.Euler(1.02, 0.4, 0.55));     // a faixa da Via Láctea atravessada no céu
    const ponto = U.textura(32, 32, g => {
      const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    });
    const v = new T.Vector3();
    // três tamanhos: muitas miúdas, algumas médias, poucas grandes
    for (const [quantas, tamanho, forca] of [[1750, 1.8, 0.8], [600, 2.7, 0.92], [150, 4.2, 1]]) {
      const pos = new Float32Array(quantas * 3), cor = new Float32Array(quantas * 3);
      for (let i = 0; i < quantas; i++) {
        if (s() < 0.32) {                            // um terço delas se junta na faixa da Via Láctea
          const lon = s() * DUAS_PI, lat = (s() + s() + s() - 1.5) * 0.26;
          v.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)).applyMatrix4(inclina);
        } else { const y = s() * 2 - 1, a = s() * DUAS_PI, h = Math.sqrt(1 - y * y); v.set(h * Math.cos(a), y, h * Math.sin(a)); }
        const b = forca * (0.3 + 0.7 * Math.pow(s(), 1.8)), tipo = s();
        const c = tipo < 0.62 ? [1, 1, 1] : tipo < 0.8 ? [0.72, 0.83, 1] : tipo < 0.94 ? [1, 0.93, 0.74] : [1, 0.76, 0.56];
        pos[i * 3] = v.x * raio; pos[i * 3 + 1] = v.y * raio; pos[i * 3 + 2] = v.z * raio;
        cor[i * 3] = c[0] * b; cor[i * 3 + 1] = c[1] * b; cor[i * 3 + 2] = c[2] * b;
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('color', new T.BufferAttribute(cor, 3));
      const m = new T.PointsMaterial({ size: tamanho, sizeAttenuation: false, map: ponto, vertexColors: true, transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: T.AdditiveBlending });
      const pontos = new T.Points(geo, m);
      pontos.renderOrder = -9;
      grupo.add(pontos);
      materiais.push(m);
    }
    // a Via Láctea: uma faixa de claridade manchada, com as nuvens escuras de poeira no meio, bem fraca
    const via = U.textura(512, 256, (g, l, a) => {
      const img = g.createImageData(l, a), d = img.data;
      for (let j = 0, k = 0; j < a; j++) {
        const lat = 90 - (j + 0.5) / a * 180, cl = Math.cos(lat * RAD), y3 = Math.sin(lat * RAD);
        for (let i = 0; i < l; i++, k += 4) {
          d[k + 3] = 255;
          if (lat > 40 || lat < -40) continue;
          const lon = (i + 0.5) / l * 360 - 180, x3 = cl * Math.cos(lon * RAD), z3 = cl * Math.sin(lon * RAD);
          const n = fractal3(x3 * 4.6 + 2, y3 * 4.6 + 8, z3 * 4.6 + 4, 5), n2 = fractal3(x3 * 13 + 31, y3 * 13 + 3, z3 * 13 + 19, 3);
          const meio = Math.exp(-lon * lon / 1900), larga = lat / (11 + 6 * meio), fina = lat / 4.5;                // (o bojo fica na longitude 0)
          let b = (Math.exp(-larga * larga) * 0.6 + Math.exp(-fina * fina) * 0.5) * (0.2 + 1.5 * n * n) * (1 + 1.3 * meio);
          const faixa = (lat - 2.2 * Math.sin(lon * RAD * 3) - 1) / 2.6;
          b *= 1 - 0.8 * Math.exp(-faixa * faixa) * suave(0.4, 0.58, n2);
          b = Math.min(1, b * 0.2);
          d[k] = 255 * b * (0.8 + 0.2 * meio); d[k + 1] = 255 * b * 0.86; d[k + 2] = 255 * b * (1 - 0.22 * meio);
        }
      }
      g.putImageData(img, 0, 0);
    });
    const mVia = new T.MeshBasicMaterial({ map: via, side: T.BackSide, transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: T.AdditiveBlending });
    const faixa = new T.Mesh(new T.SphereGeometry(raio * 0.985, 40, 20), mVia);
    faixa.setRotationFromMatrix(inclina);
    faixa.renderOrder = -10;
    grupo.add(faixa);
    materiais.push(mVia);
    grupo.traverse(o => { o.userData.semSombra = true; });
    tempos.estrelas = agora() - t0;
    return {
      grupo,
      brilho(f) {
        f = limita(Number(f) || 0, 0, 1);
        for (const m of materiais) m.opacity = f;
        grupo.visible = f > 0.003;
      },
    };
  };

  E.sol = function (raio) {
    const t0 = agora();
    raio = raio || 10;
    const grupo = new T.Group(), s = U.aleatorio(606);
    // o clarão: um degradê que cai depressa em volta do disco, mais alguns riscos finos (o reflexo na lente)
    const clarao = U.textura(512, 512, (g, l) => {
      const m = l / 2, gr = g.createRadialGradient(m, m, 0, m, m, m);
      for (const [p, a] of [[0, 1], [0.05, 0.95], [0.085, 0.6], [0.13, 0.3], [0.22, 0.13], [0.38, 0.05], [0.62, 0.016], [1, 0]]) gr.addColorStop(p, `rgba(255,${246 - 34 * p | 0},${226 - 96 * p | 0},${a})`);
      g.fillStyle = gr; g.fillRect(0, 0, l, l);
      g.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 16; k++) {
        const ang = (k + s() * 0.7) / 16 * DUAS_PI, comp = m * (k % 4 ? 0.3 + 0.35 * s() : 0.8 + 0.18 * s());
        g.save(); g.translate(m, m); g.rotate(ang);
        for (const [grosso, alfa] of [[7, 0.05], [2.2, 0.16]]) {
          const risco = g.createLinearGradient(0, 0, comp, 0);
          risco.addColorStop(0, `rgba(255,240,214,${alfa})`); risco.addColorStop(1, 'rgba(255,240,214,0)');
          g.fillStyle = risco;
          g.beginPath(); g.moveTo(0, -grosso / 2); g.lineTo(comp, 0); g.lineTo(0, grosso / 2); g.fill();
        }
        g.restore();
      }
    });
    const disco = U.textura(128, 128, (g, l) => {
      const gr = g.createRadialGradient(l / 2, l / 2, 0, l / 2, l / 2, 60);
      gr.addColorStop(0, 'rgba(255,255,250,1)'); gr.addColorStop(0.82, 'rgba(255,253,240,1)'); gr.addColorStop(0.95, 'rgba(255,244,212,1)'); gr.addColorStop(1, 'rgba(255,236,190,0)');
      g.fillStyle = gr; g.fillRect(0, 0, l, l);
    });
    const figura = (mapa, tamanho, ordem) => {
      const f = new T.Sprite(new T.SpriteMaterial({ map: mapa, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
      f.scale.set(tamanho, tamanho, 1);
      f.renderOrder = ordem;
      f.userData.semSombra = true;
      grupo.add(f);
      return f;
    };
    figura(clarao, raio * 24, 3);                    // (o disco, de raio `raio`, fica a 1/12 do meio do clarão)
    figura(disco, raio * 2 * 64 / 60, 4);
    tempos.sol = agora() - t0;
    return { grupo };
  };

  // ---------------------------------------------------------------- o chão da Lua

  // A textura do regolito: um ladrilho de 6 m que se repete (cor + mapa de normais), com o granulado fino,
  // os furinhos, as crateras de um palmo e as pedrinhas. É sempre o mesmo, qualquer que seja a sorte.
  const LADRILHO = 6;
  let regolitoGuardado = null;
  function regolito() {
    if (regolitoGuardado) return regolitoGuardado;
    const t0 = agora();
    const N = 1024, s = U.aleatorio(555), C = carimbos(), cor = tela(N, N), rel = tela(N, N, true), gc = cor.g, gr = rel.g;
    gc.fillStyle = '#e4e0d8'; gc.fillRect(0, 0, N, N);
    gc.globalCompositeOperation = 'multiply'; gc.globalAlpha = 0.6; gc.fillStyle = gc.createPattern(grao(), 'repeat'); gc.fillRect(0, 0, N, N);
    gc.globalCompositeOperation = 'source-over';
    gr.fillStyle = '#707070'; gr.fillRect(0, 0, N, N);
    gr.globalAlpha = 0.3; gr.fillStyle = gr.createPattern(grao(), 'repeat'); gr.fillRect(0, 0, N, N);
    // desenha em (x, y) e, se passar da beirada, também do outro lado (o ladrilho emenda)
    const emenda = (x, y, r, f) => {
      for (const dx of (x < r ? [0, N] : x > N - r ? [0, -N] : [0])) for (const dy of (y < r ? [0, N] : y > N - r ? [0, -N] : [0])) f(x + dx, y + dy);
    };
    const poe = (g, img, x, y, r, alfa) => { g.globalAlpha = alfa; emenda(x, y, r, (px, py) => g.drawImage(img, px - r, py - r, r * 2, r * 2)); };
    for (let k = 0; k < 200; k++) {                                                              // crateras de um palmo (pequenas: as maiores apareciam repetidas, vistas do alto)
      const x = s() * N, y = s() * N, r = 5 + 19 * Math.pow(s(), 2.2), a = 0.5 + 0.5 * s();
      poe(gr, C.cratera, x, y, r * 1.5, a); poe(gc, C.cratera, x, y, r * 1.5, 0.16 * a);
    }
    for (let k = 0; k < 1300; k++) {                                                                                              // furinhos
      const x = s() * N, y = s() * N, r = 1.5 + 4 * s() * s(), a = 0.5 + 0.5 * s();
      poe(gr, C.escura, x, y, r * 1.6, 0.85 * a); poe(gc, C.escura, x, y, r * 1.4, 0.3 * a);
    }
    for (let k = 0; k < 750; k++) {                                                                                               // pedrinhas (de 1 a 3 cm), de quinas vivas
      const x = s() * N, y = s() * N, r = 1.4 + 4 * s() * s(), giro = s() * 6, lados = 4 + (s() * 3 | 0), tom = s();
      const forma = (g, px, py) => { g.beginPath(); for (let q = 0; q < lados; q++) { const a = giro + q / lados * DUAS_PI; g.lineTo(px + Math.cos(a) * r * (0.75 + 0.25 * ((q * 7) % 3) / 2), py + Math.sin(a) * r * (0.75 + 0.25 * ((q * 5) % 3) / 2)); } g.fill(); };
      gr.globalAlpha = 0.9; gr.fillStyle = '#e8e8e8'; emenda(x, y, r, (px, py) => forma(gr, px, py));
      gc.globalAlpha = 0.5; gc.fillStyle = tom < 0.6 ? '#f1eee8' : '#8f8b84'; emenda(x, y, r, (px, py) => forma(gc, px, py));
    }
    regolitoGuardado = { cor: texturaDe(cor.c, false, true), normal: normaisDe(rel, 0.02, false), grao: texturaDe(grao(), false, true) };
    tempos.regolito = agora() - t0;
    return regolitoGuardado;
  }

  // As formas das pedras: icosaedros amassados por ruído e cortados por alguns planos (caras lisas, de bloco quebrado).
  // Ficam com raio 1 no chão (a escala da pedra é o raio dela) e são sempre as mesmas.
  let pedrasGuardadas = null;
  function formasDePedra() {
    if (pedrasGuardadas) return pedrasGuardadas;
    preparaTabela();
    const forma = (detalhe, semente) => {
      const geo = new T.IcosahedronGeometry(1, detalhe), p = geo.attributes.position, r = U.aleatorio(semente);
      const ex = 0.82 + 0.36 * r(), ey = 0.5 + 0.32 * r(), ez = 0.82 + 0.36 * r(), o = r() * 20, planos = [];
      for (let k = 0, n = 3 + (r() * 3 | 0); k < n; k++) { const a = r() * DUAS_PI, y = r() * 1.3 - 0.3, h = Math.sqrt(1 - y * y); planos.push([Math.cos(a) * h, y, Math.sin(a) * h, 0.58 + 0.3 * r()]); }
      let maior = 0, alto = -9, baixo = 9;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        let k = 0.8 + 0.5 * (ruido3(x * 1.7 + o, y * 1.7 + o, z * 1.7 + o) - 0.5) + 0.16 * (ruido3(x * 4.3 + o, y * 4.3, z * 4.3 + o) - 0.5);
        for (const q of planos) { const d = x * q[0] + y * q[1] + z * q[2]; if (d * k > q[3]) k = q[3] / d; }
        const px = x * k * ex, py = y * k * ey, pz = z * k * ez;
        p.setXYZ(i, px, py, pz);
        maior = Math.max(maior, Math.hypot(px, pz)); alto = Math.max(alto, py); baixo = Math.min(baixo, py);
      }
      geo.scale(1 / maior, 1 / maior, 1 / maior);
      geo.computeVertexNormals();
      return { geo, alto: alto / maior, baixo: baixo / maior };
    };
    return pedrasGuardadas = [forma(2, 901), forma(2, 902), forma(1, 903), forma(1, 904), forma(0, 905)];
  }

  E.terrenoLunar = function (opcoes) {
    const t0 = agora();
    const o = opcoes || {}, sorte = (Number(o.sorte) | 0) || 1, s = U.aleatorio(sorte * 7919 + 13);
    const MEIO = 220, N = 256, PASSO = 2 * MEIO / N, N1 = N + 1;
    const grupo = new T.Group();

    // ---- as crateras: as pedidas pelo jogo e as de enfeite (sempre as mesmas para a mesma sorte)
    const limpos = (o.limpos || []).map(l => ({ x: +l.x, z: +l.z, raio: +l.raio }));
    const crateras = (o.crateras || []).map(c => ({ x: +c.x, z: +c.z, raio: +c.raio, fundo: +c.fundo, pedida: true, nova: 0.85 }));
    const pedidas = crateras.length;
    for (let tentativa = 0; tentativa < 2500 && crateras.length < pedidas + 86; tentativa++) {
      const raio = 1.5 + 7.5 * Math.pow(s(), 2.4), fundo = raio * (0.11 + 0.07 * s()), nova = s();
      let x = (s() * 2 - 1) * 190, z = (s() * 2 - 1) * 190;
      if (raio < 3.6) { x = Math.round(x / PASSO) * PASSO; z = Math.round(z / PASSO) * PASSO; }    // as pequenas, com o meio num vértice da malha (os quadros têm 1,7 m)
      if (limpos.some(l => Math.hypot(x - l.x, z - l.z) < l.raio + raio * 1.6 + 1)) continue;
      if (crateras.some(c => Math.hypot(x - c.x, z - c.z) < (c.pedida ? c.raio * 1.3 + raio : (c.raio + raio) * 0.85))) continue;
      crateras.push({ x, z, raio, fundo, pedida: false, nova });
    }
    for (const c of crateras) {
      c.borda = c.raio * 0.06; c.inv2 = 1 / (c.raio * c.raio);
      c.raios = c.nova > 0.6 && c.raio >= 3 ? 1 : 0;                  // as novas e maiores têm raios claros em volta
      c.alcance = c.raio * (c.raios ? 4.6 : 1.6);
    }
    // quem alcança cada célula de 20 m (para não percorrer todas as crateras a cada ponto)
    const CEL = 20, NC = 24, celulas = [];
    for (let i = 0; i < NC * NC; i++) celulas.push([]);
    const celula = v => limita((v + 240) / CEL | 0, 0, NC - 1);
    for (const c of crateras) for (let j = celula(c.z - c.alcance); j <= celula(c.z + c.alcance); j++) for (let i = celula(c.x - c.alcance); i <= celula(c.x + c.alcance); i++) celulas[j * NC + i].push(c);

    // ---- a altura, pela fórmula: ondulação larga (achatada nos círculos limpos) + miúdo + crateras
    const ondula = (x, z) => (U.ruidoFractal(x / 95 + 31.4, z / 95 + 17.2, sorte, 3) - 0.5) * 4;
    for (const l of limpos) { l.h = ondula(l.x, l.z); l.fim = l.raio + Math.max(8, l.raio * 0.6); }
    const formula = (x, z) => {
      const beira = Math.max(Math.abs(x), Math.abs(z));
      if (beira >= 214) return 0;
      let h = ondula(x, z);
      for (const l of limpos) { const d = Math.hypot(x - l.x, z - l.z); if (d < l.fim) h += (l.h - h) * (1 - suave(l.raio, l.fim, d)); }
      // perto da beirada a ondulação some aos poucos até o anel plano (uma rampa curta apareceria, vista de cima, como a borda de uma placa)
      if (beira > 140) h *= 1 - suave(140, 214, beira);
      let m = (U.ruido(x * 1.9 + 7.7, z * 1.9 + 3.1, sorte + 101) - 0.5) * 0.08;
      const lista = celulas[celula(z) * NC + celula(x)];
      for (let k = 0; k < lista.length; k++) {
        const c = lista[k], dx = x - c.x, dz = z - c.z, q = (dx * dx + dz * dz) * c.inv2;      // (distância / raio)²
        if (q >= 2.56) continue;
        if (q <= 1) m += -c.fundo + (c.fundo + c.borda) * q * (2 - q);                         // a bacia, arredondada no fundo e na borda
        else { const t = (Math.sqrt(q) - 1) / 0.6; m += c.borda * (1 - t * t * (3 - 2 * t)); }  // o manto jogado em volta, sumindo até 1,6 raio
      }
      return h + (beira > 196 ? m * (1 - suave(196, 214, beira)) : m);
    };
    // ...e o tom do chão: manchas, fundo de cratera mais escuro, borda, manto e raios mais claros
    const tomEm = (x, z) => {
      let t = 1 + (U.ruidoFractal(x / 38 + 5.5, z / 38 + 9.1, sorte + 55, 3) - 0.5) * 0.24 + (U.ruido(x / 3.3 + 1.2, z / 3.3 + 8.4, sorte + 77) - 0.5) * 0.09;
      const lista = celulas[celula(z) * NC + celula(x)];
      for (let k = 0; k < lista.length; k++) {
        const c = lista[k], dx = x - c.x, dz = z - c.z, q = (dx * dx + dz * dz) * c.inv2;
        if (q < 1) t += (0.05 + 0.1 * c.nova) * q * q * q - 0.17 * (1 - q) * Math.min(1, c.fundo / (c.raio * 0.2));
        else if (q < 21.2) {
          const d = Math.sqrt(q);
          if (d < 1.6) { const e = 1 - (d - 1) / 0.6; t += (0.05 + 0.1 * c.nova) * e * e; }
          if (c.raios) {
            const n = U.ruido(dx / (d * c.raio) * 2.6 + c.x, dz / (d * c.raio) * 2.6 + c.z, sorte + 9), some = 1 - (d - 1) / 3.6;
            t += 0.2 * c.nova * suave(0.52, 0.8, n) * some * some;
          }
        }
      }
      return t;
    };

    // ---- o campo de alturas (x e z de -220 a 220)
    const H = new Float32Array(N1 * N1), pos = new Float32Array(N1 * N1 * 3), nor = new Float32Array(N1 * N1 * 3), cor = new Float32Array(N1 * N1 * 3), uv = new Float32Array(N1 * N1 * 2);
    const TOM = [0.98, 0.955, 0.915];                 // o cinza um pouco castanho do regolito ao sol
    for (let j = 0, k = 0; j < N1; j++) for (let i = 0; i < N1; i++, k++) {
      const x = -MEIO + i * PASSO, z = -MEIO + j * PASSO, h = formula(x, z), beira = Math.max(Math.abs(x), Math.abs(z));
      H[k] = h;
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
      uv[k * 2] = x / LADRILHO; uv[k * 2 + 1] = z / LADRILHO;
      const t = 1 + (tomEm(x, z) - 1) * (1 - suave(170, 214, beira));
      cor[k * 3] = TOM[0] * t; cor[k * 3 + 1] = TOM[1] * t; cor[k * 3 + 2] = TOM[2] * t;
    }
    for (let j = 0, k = 0; j < N1; j++) for (let i = 0; i < N1; i++, k++) {                    // as normais, pela diferença entre os vizinhos
      const dx = (H[k + (i < N ? 1 : 0)] - H[k - (i ? 1 : 0)]) / ((i && i < N ? 2 : 1) * PASSO), dz = (H[k + (j < N ? N1 : 0)] - H[k - (j ? N1 : 0)]) / ((j && j < N ? 2 : 1) * PASSO);
      const inv = 1 / Math.sqrt(dx * dx + dz * dz + 1);
      nor[k * 3] = -dx * inv; nor[k * 3 + 1] = inv; nor[k * 3 + 2] = -dz * inv;
    }
    // cada quadro é cortado pela diagonal que liga os cantos de altura mais parecida (a borda das crateras fica menos serrilhada)
    const indices = new Uint32Array(N * N * 6), corte = new Uint8Array(N * N);
    for (let j = 0, q = 0, n = 0; j < N; j++) for (let i = 0; i < N; i++, q++) {
      const a = j * N1 + i, b = a + 1, c = a + N1, d = c + 1;
      if (Math.abs(H[a] - H[d]) < Math.abs(H[b] - H[c])) { corte[q] = 1; indices[n++] = a; indices[n++] = c; indices[n++] = d; indices[n++] = a; indices[n++] = d; indices[n++] = b; }
      else { indices[n++] = a; indices[n++] = c; indices[n++] = b; indices[n++] = b; indices[n++] = c; indices[n++] = d; }
    }
    // A altura do chão em (x, z): exatamente a da malha desenhada (os mesmos triângulos), sem conta pesada. Fora do campo, 0.
    function altura(x, z) {
      const gx = (x + MEIO) / PASSO, gz = (z + MEIO) / PASSO;
      if (!(gx >= 0 && gz >= 0 && gx < N && gz < N)) return 0;
      const i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, k = j * N1 + i, a = H[k], b = H[k + 1], c = H[k + N1], d = H[k + N1 + 1];
      if (corte[j * N + i]) return v >= u ? a + v * (c - a) + u * (d - c) : a + u * (b - a) + v * (d - b);
      return u + v <= 1 ? a + u * (b - a) + v * (c - a) : d + (1 - u) * (c - d) + (1 - v) * (b - d);
    }
    const R = regolito();
    const chao = new T.MeshStandardMaterial({ map: R.cor, normalMap: R.normal, vertexColors: true, roughness: 1, metalness: 0, fog: false });
    const geometria = (p, n, c, t, ind) => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(p, 3));
      if (n) g.setAttribute('normal', new T.BufferAttribute(n, 3));
      g.setAttribute('color', new T.BufferAttribute(c, 3));
      g.setAttribute('uv', new T.BufferAttribute(t, 2));
      g.setIndex(new T.BufferAttribute(ind, 1));
      return g;
    };
    const campo = new T.Mesh(geometria(pos, nor, cor, uv, indices), chao);
    campo.receiveShadow = true;
    grupo.add(campo);

    // ---- o longe: o anel plano (do campo até 2600 m) e, no meio dele, as montanhas arredondadas
    const NA = 256, ANEIS = [0, 880, 960, 1040, 1120, 1200, 1290, 1380, 1470, 1560, 1650, 1740, 1830, 2000, 2200, 2600];
    const montanha = (x, z, r) => {
      if (r < 890 || r > 2250) return 0;
      const cx = x / r, cz = z / r;
      const pe = 900 + 200 * U.ruido(cx * 3.1 + 9, cz * 3.1 + 4, sorte + 211);                // onde a planície encosta na serra
      const aberta = suave(0.3, 0.52, U.ruido(cx * 1.25 + 20, cz * 1.25 + 30, sorte + 222));  // em alguns rumos a serra se abre e a planície vai até o horizonte
      const sobe = Math.sin(limita((r - pe) / 620, 0, 1) * Math.PI / 2), desce = 1 - suave(1700, 2200, r);
      const macico = suave(0.26, 0.74, U.ruidoFractal(x / 560 + 3.3, z / 560 + 8.1, sorte + 300, 2));
      const miudo = U.ruido(x / 190 + 1.7, z / 190 + 6.2, sorte + 310) - 0.5;
      return sobe * desce * aberta * (105 + 275 * Math.pow(macico, 1.2) + 36 * miudo * (0.3 + macico));
    };
    const nl = NA * ANEIS.length, pl = new Float32Array(nl * 3), cl = new Float32Array(nl * 3), ul = new Float32Array(nl * 2), il = new Uint32Array(NA * (ANEIS.length - 1) * 6);
    for (let a = 0, k = 0; a < ANEIS.length; a++) for (let q = 0; q < NA; q++, k++) {
      const ang = q / NA * DUAS_PI, c = Math.cos(ang), sn = Math.sin(ang), r = a ? ANEIS[a] : 216 / Math.max(Math.abs(c), Math.abs(sn));
      const x = c * r, z = sn * r, h = a ? montanha(x, z, r) : 0;
      pl[k * 3] = x; pl[k * 3 + 1] = h - 0.03; pl[k * 3 + 2] = z;                             // (um nada abaixo do campo, que passa 4 m por cima da beirada do anel: sem fresta)
      ul[k * 2] = x / LADRILHO; ul[k * 2 + 1] = z / LADRILHO;
      const t = h > 0 ? 1.02 + 0.1 * Math.min(1, h / 300) + (U.ruido(x / 120 + 4, z / 120 + 2, sorte + 320) - 0.5) * 0.12 : 1;   // as montanhas são um pouco mais claras
      cl[k * 3] = TOM[0] * t; cl[k * 3 + 1] = TOM[1] * t; cl[k * 3 + 2] = TOM[2] * t;
    }
    for (let a = 0, n = 0; a < ANEIS.length - 1; a++) for (let q = 0; q < NA; q++) {
      const i0 = a * NA + q, i1 = a * NA + (q + 1) % NA, i2 = i0 + NA, i3 = i1 + NA;
      il[n++] = i0; il[n++] = i1; il[n++] = i2; il[n++] = i1; il[n++] = i3; il[n++] = i2;
    }
    const gl = geometria(pl, null, cl, ul, il);
    gl.computeVertexNormals();
    const longe = new T.Mesh(gl, chao);
    longe.userData.semSombra = true;                 // longe demais para o mapa de sombras
    grupo.add(longe);

    // ---- as pedras: perto das bordas das crateras e soltas pelo campo, nunca nos círculos limpos
    const sp = U.aleatorio(sorte * 31 + 7), lista = [];
    const livre = (x, z, folga) => Math.abs(x) < 205 && Math.abs(z) < 205 && !limpos.some(l => Math.hypot(x - l.x, z - l.z) < l.raio + folga);
    let pesoTotal = 0;
    for (const c of crateras) { c.peso = Math.pow(c.raio, 1.3) * (c.pedida ? 1.6 : 1); pesoTotal += c.peso; }
    const umaCratera = () => { let v = sp() * pesoTotal; for (const c of crateras) { v -= c.peso; if (v <= 0) return c; } return crateras[crateras.length - 1]; };
    for (let tentativa = 0; tentativa < 5000 && lista.length < 260; tentativa++) {
      const r = 0.15 + 1.45 * Math.pow(sp(), 3.5), ondeCai = sp(), a = sp() * DUAS_PI, u = sp(), v = sp();
      let x, z;
      if (ondeCai < 0.58 && crateras.length) { const c = umaCratera(), d = c.raio * (0.82 + 1.0 * u * u); x = c.x + Math.cos(a) * d; z = c.z + Math.sin(a) * d; }
      else { x = (u * 2 - 1) * 200; z = (v * 2 - 1) * 200; }
      if (!livre(x, z, r + 0.8) || lista.some(p => Math.hypot(p.x - x, p.z - z) < (p.r + r) * 0.95)) continue;
      lista.push({ x, z, r });
    }
    // o cascalho: pedrinhas de um palmo em volta das pedras maiores e das crateras (só enfeite: não entra na lista)
    const cascalho = [], grandes = lista.filter(p => p.r >= 0.4);
    for (let tentativa = 0; tentativa < 4000 && cascalho.length < 900; tentativa++) {
      const r = 0.045 + 0.1 * Math.pow(sp(), 2), ondeCai = sp(), a = sp() * DUAS_PI, u = sp(), v = sp();
      let x, z;
      if (ondeCai < 0.5 && grandes.length) { const p = grandes[u * grandes.length | 0]; const d = p.r * (1.15 + 3.5 * v * v); x = p.x + Math.cos(a) * d; z = p.z + Math.sin(a) * d; }
      else if (ondeCai < 0.8 && crateras.length) { const c = umaCratera(), d = c.raio * (0.8 + 0.9 * u * u); x = c.x + Math.cos(a) * d; z = c.z + Math.sin(a) * d; }
      else { x = (u * 2 - 1) * 200; z = (v * 2 - 1) * 200; }
      if (!livre(x, z, r + 0.3)) continue;
      cascalho.push({ x, z, r });
    }
    const formas = formasDePedra(), grupos = [[], [], [], [], cascalho];
    for (const p of lista) grupos[(p.r >= 0.7 ? 0 : 2) + (sp() < 0.5 ? 0 : 1)].push(p);
    const pedra = new T.MeshStandardMaterial({ map: R.grao, roughness: 0.94, metalness: 0, fog: false });
    const ajuda = new T.Object3D(), tinta = new T.Color();
    grupos.forEach((g, f) => {
      if (!g.length) return;
      const F = formas[f], malha = new T.InstancedMesh(F.geo, pedra, g.length);
      g.forEach((p, i) => {
        const alto = 0.8 + 0.4 * sp(), enterrada = 0.14 + 0.24 * sp(), tom = 0.68 + 0.34 * sp();
        ajuda.position.set(p.x, altura(p.x, p.z) - F.baixo * p.r * alto - enterrada * (F.alto - F.baixo) * p.r * alto, p.z);
        ajuda.rotation.set((sp() - 0.5) * 0.4, sp() * DUAS_PI, (sp() - 0.5) * 0.4);
        ajuda.scale.set(p.r, p.r * alto, p.r);
        ajuda.updateMatrix();
        malha.setMatrixAt(i, ajuda.matrix);
        malha.setColorAt(i, tinta.setRGB(tom, tom * 0.975, tom * 0.935));
      });
      malha.instanceMatrix.needsUpdate = true;
      malha.receiveShadow = true;
      malha.frustumCulled = false;                    // (as pedras estão espalhadas pelo campo todo)
      grupo.add(malha);
    });

    tempos.terrenoLunar = agora() - t0;
    return {
      grupo, altura,
      pedras: lista.filter(p => p.r >= 0.45).map(p => ({ x: p.x, z: p.z, r: p.r })),
      crateras: crateras.map(c => ({ x: c.x, z: c.z, raio: c.raio, fundo: c.fundo })),
    };
  };

  // ---------------------------------------------------------------- os rastros do rover

  E.rastros = function (maximo, altura) {
    maximo = Math.max(1, maximo | 0 || 600);
    const h = typeof altura === 'function' ? altura : () => 0;
    // um trecho: duas faixas de 0,26 m, a 1 m uma da outra, com 0,5 m de comprimento
    const LARG = 0.26, COMP = 0.5, pos = [], uv = [], ind = [];
    for (const lado of [-0.5, 0.5]) {
      const b = pos.length / 3;
      for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { pos.push(lado + (u - 0.5) * LARG, 0, (v - 0.5) * COMP); uv.push(u, v); }
      ind.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(ind);
    // a marca só escurece o chão (preto com transparência): o sulco e as travessas do pneu, 4 por trecho (um trecho emenda no outro)
    const marca = U.textura(64, 128, (g, l, a) => {
      const sulco = g.createLinearGradient(0, 0, l, 0);
      sulco.addColorStop(0, 'rgba(0,0,0,0)'); sulco.addColorStop(0.2, 'rgba(0,0,0,0.3)'); sulco.addColorStop(0.8, 'rgba(0,0,0,0.3)'); sulco.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sulco; g.fillRect(0, 0, l, a);
      g.fillStyle = 'rgba(0,0,0,0.4)';
      for (let k = 0; k < 4; k++) g.fillRect(l * 0.16, (k + 0.3) * a / 4, l * 0.68, a / 4 * 0.42);
    });
    const material = new T.MeshBasicMaterial({ map: marca, color: 0x000000, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const malha = new T.InstancedMesh(geo, material, maximo);
    malha.instanceMatrix.setUsage(T.DynamicDrawUsage);
    malha.count = 0;
    malha.frustumCulled = false;
    malha.userData.semSombra = true;
    malha.renderOrder = 1;
    const grupo = new T.Group();
    grupo.add(malha);
    const m = new T.Matrix4(), ex = new T.Vector3(), ey = new T.Vector3(), ez = new T.Vector3();
    let feitos = 0;
    return {
      grupo,
      marcar(x, z, rumo) {
        const c = Math.cos(rumo), s = Math.sin(rumo);                // o eixo das rodas é (c, -s); o rumo é (s, c)
        const esq = h(x - c * 0.5, z + s * 0.5), dir = h(x + c * 0.5, z - s * 0.5), frente = h(x + s * COMP / 2, z + c * COMP / 2), tras = h(x - s * COMP / 2, z - c * COMP / 2);
        // deitado no chão: inclina conforme a altura debaixo de cada roda e à frente e atrás
        ex.set(c, dir - esq, -s).normalize();
        ez.set(s * COMP, frente - tras, c * COMP).normalize();
        ey.crossVectors(ez, ex).normalize();
        ez.crossVectors(ex, ey);
        m.makeBasis(ex, ey, ez).setPosition(x, (esq + dir) / 2 + 0.015, z);
        malha.setMatrixAt(feitos % maximo, m);                       // cheio, reaproveita o mais antigo
        feitos++;
        malha.count = Math.min(feitos, maximo);
        malha.instanceMatrix.needsUpdate = true;
      },
      limpar() { feitos = 0; malha.count = 0; },
    };
  };

  // ---------------------------------------------------------------- a poeira do pouso

  E.poeira = function () {
    const QUANTOS = 420, s = U.aleatorio(808), grupo = new T.Group();
    // cada tufo são dois retângulos: um deitado no chão e um em pé, os dois ao comprido do raio em que ele corre
    const geo = new T.InstancedBufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 1, 0.5, -0.5, 1, -0.5, 0.5, 1, 0.5, 0.5, 1], 3));
    geo.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]);
    const sementes = new Float32Array(QUANTOS * 4);
    for (let i = 0; i < QUANTOS; i++) { sementes[i * 4] = (i + s()) / QUANTOS * DUAS_PI * 7; sementes[i * 4 + 1] = s(); sementes[i * 4 + 2] = s(); sementes[i * 4 + 3] = s(); }
    geo.setAttribute('semente', new T.InstancedBufferAttribute(sementes, 4));
    geo.instanceCount = QUANTOS;
    const material = new T.ShaderMaterial({
      uniforms: { uTempo: { value: 0 }, uForca: { value: 0 }, uCor: { value: new T.Color(0.86, 0.83, 0.78) } },
      transparent: true, depthWrite: false, side: T.DoubleSide, fog: false, toneMapped: false,
      vertexShader: `
        attribute vec4 semente;                     // ângulo, fase, velocidade, tamanho
        uniform float uTempo;
        uniform float uForca;
        varying vec2 vUv;
        varying float vEmPe;
        varying float vAlfa;
        void main() {
          // na Lua não há ar: cada tufo sai em linha reta, rente ao chão, e some lá adiante (sem redemoinho)
          float ciclo = fract( uTempo * mix( 0.5, 0.95, semente.z ) + semente.y );
          float alcance = mix( 5.0, 17.0, uForca ) * mix( 0.55, 1.0, semente.w );
          float d = 0.8 + ciclo * alcance;
          vec2 dir = vec2( cos( semente.x ), sin( semente.x ) );
          float comp = ( 1.0 + 3.4 * ciclo ) * mix( 0.8, 1.4, semente.w );
          float ao = d + position.x * comp;
          vec3 p;
          if ( position.z < 0.5 ) {
            float larg = position.y * ( 0.4 + 1.7 * ciclo );
            p = vec3( dir.x * ao - dir.y * larg, 0.05 + 0.03 * d, dir.y * ao + dir.x * larg );
          } else {
            p = vec3( dir.x * ao, 0.02 + ( position.y + 0.5 ) * ( 0.12 + 0.6 * ciclo ), dir.y * ao );
          }
          vUv = position.xy;
          vEmPe = position.z;
          vAlfa = uForca * smoothstep( 0.0, 0.1, ciclo ) * ( 1.0 - smoothstep( 0.5, 1.0, ciclo ) ) * mix( 0.3, 0.75, fract( semente.y * 7.3 ) );
          gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1.0 );
        }`,
      fragmentShader: `
        uniform vec3 uCor;
        varying vec2 vUv;
        varying float vEmPe;
        varying float vAlfa;
        void main() {
          float a = 1.0 - smoothstep( 0.2, 1.0, abs( vUv.x ) * 2.0 );
          if ( vEmPe < 0.5 ) a *= 1.0 - smoothstep( 0.15, 1.0, abs( vUv.y ) * 2.0 );
          else a *= 1.0 - smoothstep( -0.5, 0.5, vUv.y );             // em pé: denso embaixo, some em cima
          gl_FragColor = vec4( uCor, a * vAlfa );
        }`,
    });
    const tufos = new T.Mesh(geo, material);
    tufos.frustumCulled = false;
    tufos.renderOrder = 3;
    // o lençol: a claridade rasteira em volta do motor, riscada para fora
    const lencol = U.textura(256, 256, (g, l) => {
      const m = l / 2, gr = g.createRadialGradient(m, m, 0, m, m, m);
      gr.addColorStop(0, 'rgba(238,232,220,0.1)'); gr.addColorStop(0.16, 'rgba(238,232,220,0.75)'); gr.addColorStop(0.5, 'rgba(238,232,220,0.3)'); gr.addColorStop(1, 'rgba(238,232,220,0)');
      g.fillStyle = gr; g.fillRect(0, 0, l, l);
      g.globalCompositeOperation = 'destination-out';
      for (let k = 0; k < 90; k++) {
        const a = (k + s()) / 90 * DUAS_PI, grosso = 0.01 + 0.03 * s();
        g.fillStyle = `rgba(0,0,0,${0.25 + 0.5 * s()})`;
        g.beginPath(); g.moveTo(m, m); g.lineTo(m + Math.cos(a - grosso) * m, m + Math.sin(a - grosso) * m); g.lineTo(m + Math.cos(a + grosso) * m, m + Math.sin(a + grosso) * m); g.fill();
      }
    });
    const mLencol = new T.MeshBasicMaterial({ map: lencol, transparent: true, depthWrite: false, fog: false, toneMapped: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const chao = new T.Mesh(new T.PlaneGeometry(2, 2), mLencol);
    chao.rotation.x = -Math.PI / 2;
    chao.position.y = 0.04;
    chao.renderOrder = 2;
    grupo.add(chao, tufos);
    grupo.traverse(o => { o.userData.semSombra = true; });
    grupo.visible = false;
    return {
      grupo,
      animar(t, forca) {
        const f = limita(Number(forca) || 0, 0, 1);
        grupo.visible = f > 0.01;
        material.uniforms.uTempo.value = t;
        material.uniforms.uForca.value = f;
        mLencol.opacity = 0.75 * f;
        chao.scale.setScalar(4 + 11 * f);
      },
    };
  };
})();

/* O espaço (desafio 10) — a cabine da nave, vista do assento.
 *
 * É o que a iA vê na etapa 2 (a viagem): em cima, as três janelas; embaixo, o painel, com o mostrador do
 * computador de bordo no meio e a fileira dos oito botões de comando. A cabine é feita para um ponto de vista
 * só — os olhos do robô, na origem, olhando para -z — e anda presa à câmera dele: de fora da nave ela não
 * existe (o jogo a põe na camada do que só quem joga vê). Por isso nada aqui precisa caber no casco.
 * As cores são exatas (sem luz nem sombra), para o painel se ler igual de dia, no espaço e na sombra da Lua.
 */
(() => {
  'use strict';
  const T = THREE, E = window.espacoModelos = window.espacoModelos || {}, U = E.util;
  const BOTOES = ['IGNIÇÃO', 'SEPARAR\nESTÁGIO', 'EJETAR\nTORRE', 'MOTOR', 'ACOPLAR', 'TRANSFERIR', 'DESACOPLAR', 'TREM DE\nPOUSO'];

  E.cabine = function () {
    const grupo = new T.Group(), tinta = o => U.luminoso(o);
    const ZP = -0.62;                             // o plano do painel
    // a parede da frente, com as três janelas (cantos arredondados), e a espessura dela à vista nas beiradas
    const ZJ = -0.95, parede = new T.Shape();
    parede.moveTo(-1.9, -0.9); parede.lineTo(1.9, -0.9); parede.lineTo(1.9, 1.3); parede.lineTo(-1.9, 1.3); parede.closePath();
    const janelas = [[-1.04, -0.5], [-0.42, 0.42], [0.5, 1.04]], J1 = 0.075, J2 = 0.565;
    const arredondado = (x1, x2, y1, y2, r) => {
      const f = new T.Path();
      f.moveTo(x1 + r, y1); f.lineTo(x2 - r, y1); f.quadraticCurveTo(x2, y1, x2, y1 + r); f.lineTo(x2, y2 - r); f.quadraticCurveTo(x2, y2, x2 - r, y2);
      f.lineTo(x1 + r, y2); f.quadraticCurveTo(x1, y2, x1, y2 - r); f.lineTo(x1, y1 + r); f.quadraticCurveTo(x1, y1, x1 + r, y1);
      return f;
    };
    for (const [x1, x2] of janelas) parede.holes.push(arredondado(x1, x2, J1, J2, 0.07));
    const forro = U.textura(1024, 600, (g, l, a) => {   // o forro acolchoado da cabine
      g.fillStyle = '#8f9488'; g.fillRect(0, 0, l, a);
      for (let y = 0; y < a; y += 100) for (let x = (y / 100) % 2 ? -64 : 0; x < l; x += 128) {
        const d = g.createLinearGradient(x, y, x, y + 100);
        d.addColorStop(0, '#a2a79a'); d.addColorStop(1, '#7c8175');
        g.fillStyle = d; g.fillRect(x + 3, y + 3, 122, 94);
        g.fillStyle = '#5b6057'; for (const [px, py] of [[10, 10], [118, 10], [10, 90], [118, 90]]) { g.beginPath(); g.arc(x + px, y + py, 3, 0, 7); g.fill(); }
      }
    });
    forro.wrapS = forro.wrapT = T.RepeatWrapping; forro.repeat.set(0.55, 0.9);
    const frente = new T.Mesh(new T.ExtrudeGeometry(parede, { depth: 0.09, bevelEnabled: false, curveSegments: 6 }), [tinta({ map: forro }), tinta({ color: 0x33383d })]);
    frente.position.z = ZJ - 0.09;
    grupo.add(frente);
    // os aros das janelas, com os parafusos
    const aro = tinta({ color: 0x23272c }), parafuso = tinta({ color: 0xb9c0c6 }), geoParafuso = new T.CircleGeometry(0.008, 10);
    for (const [x1, x2] of janelas) {
      const f = new T.Shape(arredondado(x1 - 0.035, x2 + 0.035, J1 - 0.035, J2 + 0.035, 0.095).getPoints(8));
      f.holes.push(arredondado(x1, x2, J1, J2, 0.07));
      const m = new T.Mesh(new T.ShapeGeometry(f, 6), aro);
      m.position.z = ZJ + 0.002;
      grupo.add(m);
      for (let k = 0; k < 10; k++) {
        const u = k / 10, p = u < 0.35 ? [x1 + (x2 - x1) * (u / 0.35 * 0.8 + 0.1), J2 + 0.018] : u < 0.5 ? [x2 + 0.018, J1 + (J2 - J1) * ((u - 0.35) / 0.15 * 0.6 + 0.2)] : u < 0.85 ? [x2 - (x2 - x1) * ((u - 0.5) / 0.35 * 0.8 + 0.1), J1 - 0.018] : [x1 - 0.018, J1 + (J2 - J1) * ((u - 0.85) / 0.15 * 0.6 + 0.2)];
        U.malha(grupo, geoParafuso, parafuso, p[0], p[1], ZJ + 0.004);
      }
    }
    // os lados, o teto e o chão da cabine (o que aparece nas beiradas da imagem)
    const escuro = tinta({ color: 0x4e534c }), lado = new T.PlaneGeometry(1.4, 2.4);
    for (const s of [-1, 1]) { const m = U.malha(grupo, lado, escuro, s * 1.5, 0.2, -0.4); m.rotation.y = -s * Math.PI / 2 * 0.9; }
    U.malha(grupo, new T.PlaneGeometry(4, 1.6), tinta({ color: 0x3d423c }), 0, 1.1, -0.5).rotation.x = Math.PI / 2;
    // o painel: a chapa, com tudo o que é enfeite pintado nela (chaves, luzes, parafusos, letreiros)
    const PL = 1.9, PA = 0.6, PY = -0.3;          // largura, altura e o meio da chapa
    const chapa = U.textura(2048, 648, (g, l, a) => {
      const m = l / PL, X = x => (x + PL / 2) * m, Y = y => (PY + PA / 2 - y) * m;   // metros do painel → pontos da textura
      const d = g.createLinearGradient(0, 0, 0, a);
      d.addColorStop(0, '#3b4652'); d.addColorStop(1, '#27303a');
      g.fillStyle = d; g.fillRect(0, 0, l, a);
      g.strokeStyle = '#1a2028'; g.lineWidth = 3;
      for (const x of [-0.44, 0.44]) { g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), a); g.stroke(); }
      g.fillStyle = '#9aa7b3'; for (const x of [-0.92, -0.46, -0.42, 0.42, 0.46, 0.92]) for (const y of [-0.02, -0.57]) { g.beginPath(); g.arc(X(x), Y(y), 5, 0, 7); g.fill(); }
      const letreiro = (t, x, y, px, cor) => { g.font = `bold ${px}px Arial, sans-serif`; g.fillStyle = cor || '#c9d3dc'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, X(x), Y(y)); };
      // as molduras do mostrador e dos dois relógios
      g.fillStyle = '#12161b'; g.fillRect(X(-0.385), Y(-0.02), 0.77 * m, 0.32 * m);
      for (const [x, nome] of [[-0.58, 'COMBUSTÍVEL'], [-0.79, 'ENERGIA']]) { g.beginPath(); g.arc(X(x), Y(-0.13), 0.098 * m, 0, 7); g.fillStyle = '#12161b'; g.fill(); letreiro(nome, x, -0.245, 22); }
      // à direita: as luzes de aviso (enfeite) e uma fileira de chaves
      const acesas = { 0: '#35d26a', 3: '#35d26a', 5: '#f2c230', 6: '#35d26a', 10: '#35d26a', 11: '#35d26a' };
      for (let i = 0; i < 12; i++) { const x = 0.475 + (i % 4) * 0.092, y = -0.06 - Math.floor(i / 4) * 0.062; g.fillStyle = acesas[i] || '#1d242b'; g.fillRect(X(x) - 0.038 * m, Y(y) - 0.022 * m, 0.076 * m, 0.044 * m); g.strokeStyle = '#0c1014'; g.lineWidth = 3; g.strokeRect(X(x) - 0.038 * m, Y(y) - 0.022 * m, 0.076 * m, 0.044 * m); }
      letreiro("SISTEMAS", 0.613, -0.245, 22);
      for (const lado2 of [-1, 1]) for (let i = 0; i < 6; i++) {
        const x = lado2 * (0.44 + i * 0.066), y = -0.305;
        g.fillStyle = '#0f1318'; g.beginPath(); g.arc(X(x), Y(y), 0.018 * m, 0, 7); g.fill();
        g.strokeStyle = '#c9d3dc'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(X(x), Y(y)); g.lineTo(X(x), Y(y) - ((i * 7 + (lado2 > 0 ? 3 : 0)) % 3 ? 0.028 : -0.028) * m); g.stroke();
      }
      letreiro('COMPUTADOR DE BORDO', 0, -0.012, 18, '#8795a2');
    });
    U.malha(grupo, new T.BoxGeometry(PL, PA, 0.05), [tinta({ color: 0x1c2229 }), tinta({ color: 0x1c2229 }), tinta({ color: 0x1c2229 }), tinta({ color: 0x1c2229 }), tinta({ map: chapa }), tinta({ color: 0x1c2229 })], 0, PY, ZP - 0.025);
    U.malha(grupo, new T.BoxGeometry(2.3, 0.035, 0.2), tinta({ color: 0x14181d }), 0, 0.012, ZP + 0.06);    // a pala por cima do painel
    U.malha(grupo, new T.PlaneGeometry(2.6, 0.3), tinta({ color: 0x23272c }), 0, 0.05, ZJ + 0.001).position.y = -0.06;   // (o vão entre a pala e as janelas)
    // o mostrador do computador de bordo: o jogo desenha nele (tela.material.map)
    const tela = U.malha(grupo, new T.PlaneGeometry(0.74, 0.295), tinta({ color: 0x06120c }), 0, -0.1775, ZP + 0.002);
    // os dois relógios de ponteiro, à esquerda
    const fundoDoRelogio = U.textura(256, 256, (g, l) => {
      g.fillStyle = '#0c1014'; g.beginPath(); g.arc(l / 2, l / 2, l / 2 - 2, 0, 7); g.fill();
      for (let i = 0; i <= 10; i++) { const a = Math.PI * (0.75 + 1.5 * i / 10), r1 = l / 2 - 14, r2 = l / 2 - (i % 5 ? 30 : 42); g.strokeStyle = i < 2 ? '#ff5a4f' : '#e8eef2'; g.lineWidth = i % 5 ? 4 : 7; g.beginPath(); g.moveTo(l / 2 + Math.cos(a) * r1, l / 2 + Math.sin(a) * r1); g.lineTo(l / 2 + Math.cos(a) * r2, l / 2 + Math.sin(a) * r2); g.stroke(); }
    });
    const ponteiros = [-0.5, -0.705].map(x => {
      U.malha(grupo, new T.CircleGeometry(0.09, 32), tinta({ map: fundoDoRelogio }), x, -0.13, ZP + 0.002);
      const eixo = new T.Group();
      eixo.position.set(x, -0.13, ZP + 0.004);
      U.malha(eixo, new T.PlaneGeometry(0.012, 0.075), tinta({ color: 0xffa23a }), 0, 0.03, 0);
      U.malha(eixo, new T.CircleGeometry(0.012, 16), tinta({ color: 0xd9dee2 }), 0, 0, 0.001);
      grupo.add(eixo);
      return { eixo, por(f) { eixo.rotation.z = Math.PI * (0.75 - 1.5 * Math.max(0, Math.min(1, f))); } };
    });
    ponteiros.forEach(p => p.por(1));
    // os oito botões de comando: uma tecla para cada um, com o nome escrito e uma luz que acende
    const BL = 0.175, BA = 0.08, VAO = 0.022, BY = -0.415;
    const botoes = BOTOES.map((nome, i) => {
      const x = (i - 3.5) * (BL + VAO), g = new T.Group(), linhas = nome.split('\n');
      const face = aceso => U.textura(350, 160, (c, l, a) => {
        c.fillStyle = aceso ? '#ffd24a' : '#d7dde2'; c.beginPath(); c.roundRect ? c.roundRect(4, 4, l - 8, a - 8, 22) : c.rect(4, 4, l - 8, a - 8); c.fill();
        c.strokeStyle = aceso ? '#fff3c4' : '#7d8992'; c.lineWidth = 8; c.stroke();
        c.fillStyle = '#10151a'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = `bold ${linhas.length > 1 ? 50 : nome.length > 9 ? 46 : 56}px Arial, sans-serif`;
        linhas.forEach((t, k) => c.fillText(t, l / 2, a / 2 + 3 + (k - (linhas.length - 1) / 2) * 56, l - 30));
      });
      const apagada = tinta({ map: face(false) }), acesa = tinta({ map: face(true) });
      U.malha(g, new T.BoxGeometry(BL + 0.012, BA + 0.012, 0.012), tinta({ color: 0x0c1014 }), 0, 0, 0.006);
      const tecla = U.malha(g, new T.BoxGeometry(BL, BA, 0.022), [tinta({ color: 0x8b959d }), tinta({ color: 0x8b959d }), tinta({ color: 0xaab3ba }), tinta({ color: 0x6d777f }), apagada, tinta({ color: 0x8b959d })], 0, 0, 0.017);
      g.position.set(x, BY, ZP);
      grupo.add(g);
      return { nome: nome.replace('\n', ' '), grupo: g, tecla, x, y: BY, z: ZP + 0.03, largura: BL, altura: BA,
        luz(ligada) { tecla.material[4] = ligada ? acesa : apagada; },
        afundar(f) { tecla.position.z = 0.017 - 0.012 * f; } };
    });
    return { grupo, tela, botoes, ponteiros, plano: ZP };
  };
  E.cabine.BOTOES = BOTOES;
})();

/* O espaço (desafio 10) — a praça da vila, para a chegada.
 *
 * No fim da etapa 3 a cápsula desce de paraquedas na praça da vila, e o robô é recebido com festa. Esta é a
 * praça dessa cena: pequena, vista de um ponto só, feita para caber junto com a Lua na mesma página (a vila de
 * verdade, a dos desafios 4 a 6, é outro mundo, grande demais para montar aqui só para a despedida).
 */
(() => {
  'use strict';
  const T = THREE, E = window.espacoModelos = window.espacoModelos || {}, U = E.util;

  E.vilaDaChegada = function () {
    const grupo = new T.Group(), sorte = U.aleatorio(41);
    // o céu, o capim, a praça de pedrinhas, a rotatória e as quatro ruas
    const ceu = U.malha(grupo, new T.SphereGeometry(900, 24, 12), U.luminoso({ side: T.BackSide, fog: false, map: U.textura(16, 256, (g, l, a) => {
      const d = g.createLinearGradient(0, 0, 0, a);
      d.addColorStop(0, '#3f86d6'); d.addColorStop(0.5, '#a9d3f2'); d.addColorStop(0.52, '#cfe6f5'); d.addColorStop(1, '#cfe6f5');
      g.fillStyle = d; g.fillRect(0, 0, l, a);
    }) }), 0, 0, 0);
    ceu.userData.semSombra = true;
    const capim = U.textura(256, 256, (g, l, a) => { g.fillStyle = '#6aa04a'; g.fillRect(0, 0, l, a); for (let i = 0; i < 2200; i++) { g.fillStyle = ['#5c9140', '#78b055', '#4f8438'][Math.floor(sorte() * 3)]; g.fillRect(sorte() * l, sorte() * a, 2, 3 + sorte() * 4); } });
    capim.wrapS = capim.wrapT = T.RepeatWrapping; capim.repeat.set(60, 60);
    U.malha(grupo, new T.CircleGeometry(400, 40), U.mat(0xffffff, { map: capim, roughness: 1 }), 0, 0, 0).rotation.x = -Math.PI / 2;
    const pedrinhas = U.textura(256, 256, (g, l, a) => { g.fillStyle = '#b9ae9c'; g.fillRect(0, 0, l, a); for (let i = 0; i < 380; i++) { g.fillStyle = ['#a59a88', '#cabfad', '#9c917f', '#d6ccba'][Math.floor(sorte() * 4)]; g.beginPath(); g.arc(sorte() * l, sorte() * a, 4 + sorte() * 5, 0, 7); g.fill(); } });
    pedrinhas.wrapS = pedrinhas.wrapT = T.RepeatWrapping; pedrinhas.repeat.set(6, 6);
    const asfalto = U.mat(0x4a4d52, { roughness: 0.95 });
    U.malha(grupo, new T.RingGeometry(9, 13.5, 48), asfalto, 0, 0.02, 0).rotation.x = -Math.PI / 2;
    for (let k = 0; k < 4; k++) { const rua = U.malha(grupo, new T.PlaneGeometry(5, 120), asfalto, Math.sin(k * Math.PI / 2) * 73, 0.02, Math.cos(k * Math.PI / 2) * 73); rua.rotation.x = -Math.PI / 2; rua.rotation.z = k * Math.PI / 2; }
    U.malha(grupo, new T.CircleGeometry(9, 48), U.mat(0xffffff, { map: pedrinhas, roughness: 0.9 }), 0, 0.04, 0).rotation.x = -Math.PI / 2;
    // as casas em volta, com porta, janelas e telhado de telha
    const telha = U.mat(0xb5553a, { roughness: 0.85 }), fachada = cor => U.textura(256, 160, (g, l, a) => {
      g.fillStyle = cor; g.fillRect(0, 0, l, a);
      g.fillStyle = '#5b3a24'; g.fillRect(l / 2 - 20, a - 96, 40, 96);
      g.fillStyle = '#dff1fb'; g.strokeStyle = '#ffffff'; g.lineWidth = 6;
      for (const x of [40, l - 92]) { g.fillRect(x, 44, 52, 50); g.strokeRect(x, 44, 52, 50); }
    });
    ['#f2c94c', '#f29bb5', '#5c8fd6', '#f4f1e6', '#7fcfc0', '#f2a65a', '#c3a6e0', '#f4f1e6'].forEach((cor, i) => {
      const a = (i + 0.5) * Math.PI / 4, casa = new T.Group(), parede = U.mat(new T.Color(cor).getHex(), { roughness: 0.9 });
      const corpo = U.malha(casa, new T.BoxGeometry(7, 3.4, 6), [parede, parede, parede, parede, U.mat(0xffffff, { map: fachada(cor), roughness: 0.9 }), parede], 0, 1.7, 0);
      void corpo;
      const telhado = U.malha(casa, new T.ConeGeometry(5.6, 2.3, 4), telha, 0, 4.55, 0);
      telhado.rotation.y = Math.PI / 4; telhado.scale.set(1, 1, 0.9);
      casa.position.set(Math.sin(a) * 23, 0, Math.cos(a) * 23);
      casa.rotation.y = a + Math.PI;                // a frente de cada casa dá para a praça
      grupo.add(casa);
    });
    const tronco = U.mat(0x6b4a2f, { roughness: 1 }), copa = U.mat(0x3f8a45, { roughness: 1 });
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6 + 0.26, r = 15.5 + (i % 3) * 16, alto = 3 + sorte() * 1.6;
      U.malha(grupo, new T.CylinderGeometry(0.18, 0.26, alto, 8), tronco, Math.sin(a) * r, alto / 2, Math.cos(a) * r);
      U.malha(grupo, new T.SphereGeometry(1.5 + sorte() * 0.7, 12, 10), copa, Math.sin(a) * r, alto + 0.9, Math.cos(a) * r);
    }
    // a faixa de boas-vindas, entre dois postes
    const faixa = U.textura(1024, 160, (g, l, a) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, l, a); g.fillStyle = '#1d3f8f'; g.font = 'bold 104px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BEM-VINDO DE VOLTA!', l / 2, a / 2 + 6, l - 40); });
    for (const x of [-4.6, 4.6]) U.malha(grupo, new T.CylinderGeometry(0.07, 0.07, 5.6, 10), U.mat(U.COR.aco, { metalness: 0.5, roughness: 0.5 }), x, 2.8, -7.6);
    U.malha(grupo, new T.PlaneGeometry(9.2, 1.4), U.mat(0xffffff, { map: faixa, side: T.DoubleSide, roughness: 0.8 }), 0, 4.8, -7.6);
    // o povo da vila: cada um com a sua camisa, pulando de alegria; e o cachorro caramelo
    const pele = U.mat(0xd9a57c, { roughness: 0.9 }), calca = U.mat(0x3a4a66, { roughness: 1 }), gente = [];
    [[-3.4, -3.2, 0xc7362b], [-1.9, -4.4, 0xf2c230], [1.8, -4.6, 0x2e8b57], [3.5, -3.1, 0x8e5bd0], [-4.6, -0.8, 0xff8a3d], [4.7, -0.6, 0x1d9bd1], [0.2, -5.4, 0xf4f1e6]].forEach(([x, z, cor], i) => {
      const p = new T.Group(), camisa = U.mat(cor, { roughness: 0.9 });
      U.malha(p, new T.CylinderGeometry(0.2, 0.16, 0.8, 12), calca, 0, 0.4, 0);
      U.malha(p, new T.CylinderGeometry(0.24, 0.22, 0.62, 12), camisa, 0, 1.1, 0);
      U.malha(p, new T.SphereGeometry(0.17, 14, 12), pele, 0, 1.6, 0);
      const bracos = [-1, 1].map(lado => { const b = new T.Group(); b.position.set(lado * 0.26, 1.34, 0); U.malha(b, new T.CylinderGeometry(0.055, 0.05, 0.56, 8), camisa, 0, 0.28, 0); U.malha(b, new T.SphereGeometry(0.06, 8, 8), pele, 0, 0.58, 0); b.rotation.z = -lado * 0.5; p.add(b); return b; });
      p.position.set(x, 0, z);
      p.lookAt(0, 0, 1.5);
      grupo.add(p);
      gente.push({ p, bracos, fase: i * 0.9 });
    });
    const cao = new T.Group(), caramelo = U.mat(0xc98a45, { roughness: 0.95 });
    U.malha(cao, new T.BoxGeometry(0.26, 0.26, 0.6), caramelo, 0, 0.4, 0);
    U.malha(cao, new T.BoxGeometry(0.22, 0.22, 0.24), caramelo, 0, 0.6, -0.36);
    U.malha(cao, new T.BoxGeometry(0.1, 0.1, 0.14), U.mat(0x8a5a2a), 0, 0.56, -0.52);
    for (const [x, z] of [[-0.09, -0.22], [0.09, -0.22], [-0.09, 0.22], [0.09, 0.22]]) U.malha(cao, new T.BoxGeometry(0.07, 0.3, 0.07), caramelo, x, 0.15, z);
    for (const x of [-0.08, 0.08]) U.malha(cao, new T.BoxGeometry(0.06, 0.12, 0.05), U.mat(0x8a5a2a), x, 0.74, -0.3);
    const rabo = new T.Group(); rabo.position.set(0, 0.5, 0.3); U.malha(rabo, new T.BoxGeometry(0.05, 0.05, 0.26), caramelo, 0, 0.06, 0.12); cao.add(rabo);
    cao.position.set(2.3, 0, -1.6); cao.lookAt(0, 0, 1.5);
    grupo.add(cao);
    // os papeizinhos coloridos, caindo
    const N_PAPEIS = 260, posicoes = new Float32Array(N_PAPEIS * 3), cores = new Float32Array(N_PAPEIS * 3), semente = [];
    for (let i = 0; i < N_PAPEIS; i++) {
      semente.push([(sorte() - 0.5) * 16, sorte() * 9, (sorte() - 0.5) * 12 - 1, 0.6 + sorte() * 0.8, sorte() * 6]);
      const c = new T.Color([0xff5a4f, 0xffd24a, 0x4fe3ff, 0x7dffb0, 0xff8ad8, 0xffffff][i % 6]);
      cores.set([c.r, c.g, c.b], i * 3);
    }
    const geoPapeis = new T.BufferGeometry();
    geoPapeis.setAttribute('position', new T.BufferAttribute(posicoes, 3));
    geoPapeis.setAttribute('color', new T.BufferAttribute(cores, 3));
    const papeis = new T.Points(geoPapeis, new T.PointsMaterial({ size: 0.13, vertexColors: true, toneMapped: false }));
    papeis.frustumCulled = false; papeis.userData.semSombra = true;
    grupo.add(papeis);
    function animar(t) {
      for (const q of gente) { const pulo = Math.abs(Math.sin(t * 5 + q.fase)); q.p.position.y = 0.16 * pulo; q.bracos.forEach((b, k) => { b.rotation.z = (k ? -1 : 1) * (0.35 + 0.3 * Math.sin(t * 7 + q.fase)); }); }
      rabo.rotation.y = Math.sin(t * 14) * 0.7;
      cao.position.y = 0.05 * Math.abs(Math.sin(t * 6));
      for (let i = 0; i < N_PAPEIS; i++) { const s = semente[i]; posicoes[i * 3] = s[0] + Math.sin(t * 1.3 + s[4]) * 0.4; posicoes[i * 3 + 1] = (((s[1] - t * s[3]) % 9) + 9) % 9; posicoes[i * 3 + 2] = s[2]; }
      geoPapeis.attributes.position.needsUpdate = true;
    }
    animar(0);
    return { grupo, animar };
  };
})();

/* O espaço (desafio 10) — etapa 1: a montagem do foguete, na base de lançamento.
 *
 * O robô da vila anda pela base e monta o foguete "Caramelo V" em dez tarefas. As peças grandes esperam de
 * pé no pátio, em volta da torre, e quem as empilha na mesa de lançamento é o guindaste do alto da torre,
 * comandado de um console: o robô escolhe a peça, e a ordem certa é com ele. O que é do tamanho dele — a
 * bateria do rover, o computador de bordo — ele carrega na mão, da bancada da oficina até onde vai.
 *
 *   as tarefas:  1 ligar a energia (a chave geral, na casa de força);  2, 3 e 4 içar os três estágios;
 *                5 pôr a bateria no rover e mandá-lo embarcar no módulo lunar;  6 içar o módulo lunar
 *                (vai dentro do adaptador, no topo do 3º estágio);  7 instalar o computador de bordo na
 *                nave;  8 içar a nave (com a torre de escape);  9 abastecer (as duas bombas);
 *                10 subir de elevador, atravessar o braço de acesso e embarcar.
 *   a ordem:     só o que depende de outra coisa é cobrado (o 2º estágio depois do 1º; o módulo lunar só
 *                com o rover dentro; a nave só com o computador; as bombas só com o foguete inteiro).
 *                A bateria e o computador podem ser levados antes da hora: a tarefa já fica cumprida.
 *   os erros:    içar a peça fora de ordem, levar o objeto errado, abastecer antes da hora.
 *
 * Os lugares (x para leste, z para sul; com rumo 0 o robô olha para o norte): o foguete fica na origem e a
 * torre, a oeste dele; o pátio das peças é um arco em volta da torre; a oficina fica a sudoeste, a casa de
 * força a sudeste e os tanques a leste. O robô começa no sul, na pista, de frente para a mesa de lançamento.
 */
(() => {
  'use strict';
  const ETAPAS = window.espacoEtapas = window.espacoEtapas || {};
  const TORRE = { x: -8.5, z: 0 };
  const ANDAR = 31.5;                             // a altura do andar de embarque (o piso do braço de acesso)
  const MESA = 2.4;                               // a altura da mesa de lançamento: onde assenta o 1º estágio
  const noArco = graus => ({ x: TORRE.x + 11 * Math.cos(graus * Math.PI / 180), z: TORRE.z + 11 * Math.sin(graus * Math.PI / 180) });
  // As peças, na ordem em que sobem: onde esperam no pátio (o berço e a altura dele), a que altura assentam na pilha e
  // a altura da própria peça (onde o gancho a pega).
  const PECAS = [
    { id: 'e1', nome: '1º estágio', patio: noArco(220), berco: 1.6, raio: 1.7, pilha: MESA, alta: 10.7 },
    { id: 'e2', nome: '2º estágio', patio: noArco(190), berco: 1.0, raio: 1.7, pilha: MESA + 10.7, alta: 7.7 },
    { id: 'e3', nome: '3º estágio', patio: noArco(160), berco: 1.3, raio: 1.3, pilha: MESA + 18.4, alta: 5.0 },
    { id: 'lm', nome: 'módulo lunar', patio: noArco(128), berco: 0, raio: 2.3, pilha: MESA + 23.2 - 0.25, alta: 3.0 },
    { id: 'nave', nome: 'nave', patio: noArco(98), berco: 0.9, raio: 1.15, pilha: MESA + 26.8, alta: 6.9 },
  ];
  const LUGAR = {
    comeco: { x: 0, z: 31, rumo: 0 },
    console: { x: -2, z: 13 },
    forca: { x: 17, z: 21, giro: -Math.PI / 2 },   // (a frente da casa de força dá para oeste)
    oficina: { x: -19, z: 24, giro: Math.PI },     // (a da oficina, para o norte: para o pátio)
    tanques: { x: 19, z: -3, giro: -Math.PI / 2 },
    relogio: { x: 8, z: 17 },
    bandeira: { x: -8, z: 17.5 },
    rover: { x: -16.8, z: 23.0 },                  // o rover estacionado na vaga pintada da oficina, de frente para o norte (a porta)
    cerca: { x1: -33.4, x2: 33.4, z1: -23.4, z2: 39.4 },
  };
  ETAPAS.BASE = { TORRE, ANDAR, MESA, PECAS, LUGAR };
  ETAPAS.BASE_NA_BAIA = { y: 0.56, escala: 0.86 };    // o rover preso à baia do módulo lunar: a altura dele ali, e o tamanho (dobrado, vai um pouco menor do que é: as quinas passariam do adaptador do foguete)

  // Monta a base de lançamento em `N.api.grupo`: o cenário, a torre, os prédios e o foguete em peças. Serve à etapa 1
  // (as peças no pátio) e ao começo da etapa 2 (o foguete pronto na mesa). Devolve as peças para quem as mexe.
  ETAPAS.montarBase = function (N) {
    const { api, T, E, U } = N, g = new T.Group(), B = { blocos: [], cena: g };
    api.grupo.add(g);                             // (o chão, a torre e os prédios vão num grupo só: na viagem ele some quando a nave chega ao espaço)
    const por = (modelo, x, z, giro, y) => { modelo.grupo.position.set(x, y || 0, z); modelo.grupo.rotation.y = giro || 0; g.add(modelo.grupo); return modelo; };
    const retangulo = (nome, x1, x2, z1, z2) => { const b = { nome, x1, x2, z1, z2 }; B.blocos.push(b); api.blocos.push(b); return b; };
    const redondo = (nome, cx, cz, r) => { const b = { nome, cx, cz, r, x1: cx - r, x2: cx + r, z1: cz - r, z2: cz + r }; B.blocos.push(b); api.blocos.push(b); return b; };
    // o céu, o sol e a luz do dia
    api.camera.near = 0.12; api.camera.far = 3600; api.camera.updateProjectionMatrix();
    api.voador.near = 0.12; api.voador.far = 3600; api.voador.updateProjectionMatrix();
    api.lampada.visible = false; api.lampada.castShadow = false;   // (a lâmpada das salas não existe aqui: quem ilumina é o sol)
    api.luzGeral.color.set(0xcfe6ff); api.luzGeral.groundColor.set(0x8a8468); api.luzGeral.intensity = 0.95;
    api.cena.fog = new T.Fog(0xcfe3f5, 320, 2600);
    const sol = B.sol = new T.DirectionalLight(0xfff2dc, 2.6);
    sol.position.set(95, 150, 120);
    sol.castShadow = true;
    sol.shadow.mapSize.set(4096, 4096);
    Object.assign(sol.shadow.camera, { left: -72, right: 72, top: 72, bottom: -72, near: 20, far: 420 });
    sol.shadow.bias = -0.0005; sol.shadow.normalBias = 0.05;
    sol.target.position.set(-3, 0, 8);
    g.add(sol, sol.target);
    B.cenario = por(E.cenarioDaBase(), 0, 0);
    if (B.cenario.controle) retangulo('o prédio do controle', B.cenario.controle.x1, B.cenario.controle.x2, B.cenario.controle.z1, B.cenario.controle.z2);
    B.mesa = por(E.mesaDeLancamento(), 0, 0);
    redondo('a mesa de lançamento', 0, 0, 3.15);
    retangulo('a vala de chamas', -1.75, 1.75, -15.4, -2.3);   // (a vala sai para o norte, entre duas muretas)
    B.torre = por(E.torre(), TORRE.x, TORRE.z);
    retangulo('a torre', TORRE.x - 2.25, TORRE.x + 2.25, TORRE.z - 2.25, TORRE.z + 3.85);
    for (const lado of [-1, 1]) redondo('a torre', TORRE.x + lado * 1.04, TORRE.z + 4.0, 0.14);   // (os dois postes do pórtico do elevador)
    redondo('a torre', TORRE.x - 0.95, TORRE.z - 3.3, 1.1);                                       // (os tubos e o coletor, ao norte)
    // o pátio: um berço para cada peça que espera de pé (o módulo lunar espera sobre as próprias pernas)
    for (const p of PECAS) {
      if (p.berco) por(E.suporteDePeca(p.raio, p.berco), p.patio.x, p.patio.z);
      redondo(p.id === 'lm' ? 'o módulo lunar' : p.id === 'nave' ? 'a nave' : 'uma peça do foguete', p.patio.x, p.patio.z, p.id === 'lm' ? 2.45 : p.raio + 0.45);
    }
    // os prédios
    B.console = por(E.consoleDoGuindaste(), LUGAR.console.x, LUGAR.console.z);
    retangulo('o console do guindaste', LUGAR.console.x - 0.85, LUGAR.console.x + 0.85, LUGAR.console.z - 0.45, LUGAR.console.z + 0.36);
    for (const [dx, dz] of [[-1.03, -0.93], [1.03, -0.93], [-1.03, 0.93], [1.03, 0.93]]) redondo('o console do guindaste', LUGAR.console.x + dx, LUGAR.console.z + dz, 0.12);   // (os postes da cobertura)
    B.forca = por(E.casaDeForca(), LUGAR.forca.x, LUGAR.forca.z, LUGAR.forca.giro);
    retangulo('a casa de força', LUGAR.forca.x - 3.1, LUGAR.forca.x + 2.7, LUGAR.forca.z - 3.2, LUGAR.forca.z + 3.2);   // (a oeste, até a ponta da alavanca da chave)
    B.oficina = por(E.oficina(), LUGAR.oficina.x, LUGAR.oficina.z, LUGAR.oficina.giro);
    // (a oficina barra em dois pedaços: a metade da bancada, inteira; e a do rover, que deixa livre um vão de 90 cm para dentro
    // da porta — é dali que o robô alcança o rover, estacionado na vaga)
    retangulo('a oficina', LUGAR.oficina.x - 4.5, LUGAR.oficina.x - 0.2, LUGAR.oficina.z - 3.5, LUGAR.oficina.z + 3.5);
    retangulo('a oficina', LUGAR.oficina.x - 0.2, LUGAR.oficina.x + 4.5, LUGAR.oficina.z - 2.6, LUGAR.oficina.z + 3.5);
    redondo('uma coluna da oficina', LUGAR.oficina.x + 4.38, LUGAR.oficina.z - 3.38, 0.2);
    B.tanques = por(E.abastecimento(), LUGAR.tanques.x, LUGAR.tanques.z, LUGAR.tanques.giro);
    retangulo('os tanques', LUGAR.tanques.x - 4, LUGAR.tanques.x + 4, LUGAR.tanques.z - 6, LUGAR.tanques.z + 6);
    B.relogio = por(E.relogioDeContagem(), LUGAR.relogio.x, LUGAR.relogio.z);
    retangulo('o relógio da contagem', LUGAR.relogio.x - 2.15, LUGAR.relogio.x + 2.15, LUGAR.relogio.z - 0.4, LUGAR.relogio.z + 0.4);
    B.bandeira = por(E.mastroDaBandeira(), LUGAR.bandeira.x, LUGAR.bandeira.z);
    redondo('o mastro da bandeira', LUGAR.bandeira.x, LUGAR.bandeira.z, 0.25);
    B.mastros = [[27, 31, -2.3], [-27, 31, 2.3], [27, -15, -0.8], [-27, -17, 0.8]].map(([x, z, giro]) => { redondo('um poste de luz', x, z, 0.6); return por(E.mastroDeLuz(22), x, z, giro); });
    for (const [texto, x, z, giro] of [['← OFICINA', -7, 23.5, 0], ['CASA DE FORÇA →', 7.4, 23.5, 0], ['ABASTECIMENTO →', 9.5, 6.5, 0], ['BASE DE LANÇAMENTO DA VILA', -11, 38.6, 0]]) {
      const p = por(E.placa(texto, { fundo: '#1d3f8f' }), x, z, giro), meia = (p.largura || 3) / 2;
      retangulo('uma placa', x - meia, x + meia, z - 0.2, z + 0.2);
    }
    // o foguete, em peças
    const e1 = E.estagio1(), e2 = E.estagio2(), e3 = E.estagio3(), adaptador = E.adaptador(), modulo = E.moduloLunar(), nave = E.nave(), escape = E.torreDeEscape(), rover = E.rover();
    const terceiro = new T.Group(), topo = new T.Group();
    terceiro.add(e3.grupo, adaptador.grupo); adaptador.grupo.position.y = e3.altura;
    topo.add(nave.grupo, escape.grupo); escape.grupo.position.y = nave.altura;
    B.foguete = { e1, e2, e3, adaptador, modulo, nave, escape, rover };
    B.grupos = { e1: e1.grupo, e2: e2.grupo, e3: terceiro, lm: modulo.grupo, nave: topo };
    for (const p of PECAS) api.grupo.add(B.grupos[p.id]);
    api.grupo.add(rover.grupo);
    // Onde a peça fica: esperando no pátio ou assentada na pilha. (No pátio o módulo lunar fica com a baía do rover — que é numa
    // face diagonal dele, entre as pernas +X e +Z — virada para o sul, que é de onde o rover vem: daí o giro de 45 graus.)
    B.GIRO_NO_PATIO = -Math.PI / 4;
    B.noPatio = p => { const m = B.grupos[p.id]; m.position.set(p.patio.x, p.berco, p.patio.z); m.rotation.set(0, p.id === 'lm' ? B.GIRO_NO_PATIO : 0, 0); };
    B.naPilha = p => { const m = B.grupos[p.id]; m.position.set(0, p.pilha, 0); m.rotation.set(0, 0, 0); };
    // O rover preso à baía do módulo lunar, dobrado; ou solto, no chão.
    // (Preso, o rover vai um pouco menor do que é: dobrado, as quinas dele passariam do adaptador do foguete.)
    B.NA_BAIA = ETAPAS.BASE_NA_BAIA;
    B.roverNaBaia = () => { modulo.baia.add(rover.grupo); rover.grupo.position.set(0, B.NA_BAIA.y, 0); rover.grupo.rotation.set(0, 0, 0); rover.grupo.scale.setScalar(B.NA_BAIA.escala); rover.dobrar(1); };
    B.roverNoChao = (x, z, rumo) => { api.grupo.add(rover.grupo); rover.grupo.position.set(x, 0, z); rover.grupo.rotation.set(0, rumo || 0, 0); rover.grupo.scale.setScalar(1); rover.dobrar(0); };
    // O guindaste: aponta a lança para um ponto do chão (x, z) e põe o gancho na altura y.
    const guindaste = B.torre.guindaste;
    B.anguloPara = (x, z) => Math.atan2(-(z - TORRE.z), x - TORRE.x);
    B.raioPara = (x, z) => Math.hypot(x - TORRE.x, z - TORRE.z);
    B.gancho = (angulo, raio, y) => guindaste.por(angulo, raio, Math.max(0.4, guindaste.alturaDaLanca - y));
    B.viver = t => {
      B.bandeira.animar(t);
      if (B.tanques.animar) B.tanques.animar(t);
      if (B.cenario.animar) B.cenario.animar(t);
    };
    api.vila.focarSol = () => false;              // (as sombras do sol cobrem a base inteira: não seguem quem olha)
    Object.assign(api.VOO, { x1: -320, x2: 320, y1: 0.25, y2: 260, z1: -320, z2: 320 });
    return B;
  };

  ETAPAS[1] = function (N) {
    const { api, T, E, U } = N, B = ETAPAS.montarBase(N), F = B.foguete, e = api.estado;
    api.raiz.updateMatrixWorld(true);             // (os lugares dos alvos saem da posição dos prédios no mundo)
    Object.assign(e, { x: LUGAR.comeco.x, z: LUGAR.comeco.z, rumo: LUGAR.comeco.rumo });
    Object.assign(api.visual, { x: e.x, z: e.z, yaw: e.rumo * api.GIRO });
    // ---------- o que o jogo sabe ----------
    // empilhadas: quantas peças já estão na pilha (elas sobem na ordem de PECAS); noAlto: o robô está no andar de embarque.
    const s = { energia: false, empilhadas: 0, bateria: false, roverABordo: false, computador: false, bombas: [false, false], noAlto: false, embarcou: false, paraCima: false };
    const tarefas = [
      { texto: 'Ligar a energia da base' },
      { texto: 'Içar o 1º estágio para a mesa de lançamento' },
      { texto: 'Içar o 2º estágio' },
      { texto: 'Içar o 3º estágio' },
      { texto: 'Pôr a bateria no rover e mandá-lo embarcar no módulo lunar' },
      { texto: 'Içar o módulo lunar para dentro do foguete' },
      { texto: 'Instalar o computador de bordo na nave' },
      { texto: 'Içar a nave para o topo do foguete' },
      { texto: 'Abastecer o foguete: combustível e oxigênio' },
      { texto: 'Subir na torre e embarcar na nave' },
    ];
    const TAREFA_DA_PECA = { e1: 1, e2: 2, e3: 3, lm: 5, nave: 7 };
    const resp = (ok, mensagem) => api.resposta('pegar', ok, mensagem);

    // ---------- os objetos da bancada ----------
    // Quatro objetos na bancada da oficina; só dois servem (a bateria e o computador de bordo). O robô leva um de cada vez.
    const oficina = B.oficina.grupo, vagas = B.oficina.bancada.map(p => oficina.localToWorld(new T.Vector3(p.x, p.y, p.z)));
    const objetos = [['caixa de ferramentas', E.caixaDeFerramentas()], ['bateria', E.bateria()], ['extintor', E.extintor()], ['computador de bordo', E.computadorDeBordo()]].map(([nome, m], i) => {
      const o = { nome, malha: m.grupo, raio: m.raio || 0.18, alt: m.alt || 0.25, vaga: vagas[i], onde: 'bancada', x: vagas[i].x, z: vagas[i].z, y: vagas[i].y, guardado: false, ehObjeto: true };
      o.sombra = api.sombraNoChao(o.malha, o.raio, -o.alt / 2 + 0.004);
      o.contorno = api.contorno(o.malha, new T.BoxGeometry(2 * o.raio + 0.06, o.alt + 0.06, 2 * o.raio + 0.06), 0, 1);
      o.acao = () => `pegar: ${o.nome}`;
      o.usar = () => { api.segurar(o); o.onde = 'mao'; return resp(true, `pegou: ${o.nome}`); };
      api.grupo.add(o.malha);
      return o;
    });
    const naMao = () => e.segurando;
    function largar(o, onde, x, y, z) {             // o objeto sai da mão: para a bancada, para o chão ou para dentro de alguma coisa
      e.segurando = null;
      o.onde = onde;
      api.grupo.add(o.malha);
      o.malha.rotation.set(0, 0, 0);
      if (onde === 'instalado') { o.malha.visible = false; return; }
      Object.assign(o, { x, y, z });
    }
    // ---------- os alvos ----------
    const alvos = [];
    const alvo = a => { alvos.push(a); return a; };
    const acima = (x, y, z) => () => new T.Vector3(x, y, z);
    // a chave geral, na parede da casa de força
    const quadro = B.forca.grupo.localToWorld(new T.Vector3(0, 1.1, 2.75));
    const chave = alvo({ nome: 'chave geral', x: quadro.x, z: quadro.z, ponto: acima(quadro.x, 2.2, quadro.z), vale: () => !naMao(),
      contorno: N.moldura(B.forca.grupo, 1.06, 1.46, 0, 1.25, 2.7),
      acao: () => s.energia ? 'chave geral: ligada' : 'ligar a chave geral',
      usar() {
        if (s.energia) return resp(false, 'a chave geral já está ligada');
        s.energia = true;
        N.cumprir(0);
        N.encenar(1.6, t => { B.forca.chave.por(N.suave(t / 0.5)); B.torre.luzes(t > 0.9); N.somNaCena(0, 'ligar', chave); });
        return resp(true, 'ligou a chave geral');
      } });
    // o console do guindaste: sem energia, é um alvo só; com energia, as peças que esperam no pátio são as opções
    const posto = { x: LUGAR.console.x, z: LUGAR.console.z + 0.34 };
    const consoleMorto = alvo({ nome: 'console do guindaste', x: posto.x, z: posto.z, ponto: acima(posto.x, 1.95, posto.z - 0.6), vale: () => (!s.energia || s.empilhadas >= PECAS.length) && !naMao(),
      contorno: N.moldura(B.console.grupo, 0.96, 0.56, 0, 1.47, -0.3), acao: () => s.energia ? "console do guindaste: nada mais a içar" : "console do guindaste: sem energia",
      usar() { N.avisar(s.energia ? "O guindaste já içou todas as peças do foguete." : "O console do guindaste está apagado: a base está sem energia."); return resp(false, s.energia ? "nada a içar" : "console sem energia"); } });
    const opcoes = PECAS.map((p, i) => ({ nome: p.nome, peca: p, x: posto.x, z: posto.z, semMarca: true, contorno: { visible: false }, acao: `içar: ${p.nome}`, usar: () => icar(i) }));
    const noConsole = () => s.energia && s.empilhadas < PECAS.length && !naMao() && !s.noAlto && N.aoAlcance(posto);
    function icar(i) {
      const p = PECAS[i];
      if (i !== s.empilhadas) { N.errar(`O guindaste não içou ${artigo(p)}: antes vem ${artigo(PECAS[s.empilhadas])}.`); return resp(false, 'peça fora de ordem'); }
      if (p.id === 'lm' && !s.roverABordo) { N.errar('O guindaste não içou o módulo lunar: o rover ainda não embarcou nele.'); return resp(false, 'falta o rover'); }
      if (p.id === 'nave' && !s.computador) { N.errar('O guindaste não içou a nave: falta instalar nela o computador de bordo.'); return resp(false, 'falta o computador'); }
      s.empilhadas++;
      N.cumprir(TAREFA_DA_PECA[p.id]);
      cenaDoGuindaste(p);
      return resp(true, `o guindaste içou: ${p.nome}`);
    }
    const artigo = p => (p.id === 'nave' ? 'a ' : 'o ') + p.nome;
    // o rover, na vaga dele, dentro da oficina (a borda de destaque é um aro no chão, em volta dele: uma casca do tamanho do rover
    // inteiro pintava de azul tudo o que ficava entre as peças dele)
    const aroDoRover = new T.Mesh(new T.RingGeometry(1.42, 1.52, 56), api.luminoso({ color: 0x00e5ff, side: T.DoubleSide }));
    aroDoRover.rotation.x = -Math.PI / 2; aroDoRover.position.set(LUGAR.rover.x, 0.05, LUGAR.rover.z); aroDoRover.visible = false; aroDoRover.userData.semSombra = true;
    api.grupo.add(aroDoRover);
    const rover = alvo({ nome: 'rover', x: LUGAR.rover.x, z: LUGAR.rover.z - 1.0, ponto: acima(LUGAR.rover.x, 1.75, LUGAR.rover.z - 0.6), vale: () => !s.roverABordo,
      contorno: aroDoRover,
      acao: () => naMao() ? `pôr no rover: ${naMao().nome}` : s.bateria ? 'mandar o rover embarcar no módulo lunar' : 'ligar o rover',
      usar() {
        const o = naMao();
        if (o && o.nome !== 'bateria') { N.errar(`O rover não tem lugar para ${o.nome === 'caixa de ferramentas' ? 'a caixa de ferramentas' : 'o ' + o.nome}: ele precisa da bateria.`); return resp(false, 'objeto errado'); }
        if (o) { largar(o, 'instalado'); s.bateria = true; N.tocarSom('encaixe', rover); return resp(true, 'colocou a bateria no rover'); }
        if (!s.bateria) { N.avisar('O rover não ligou: está sem bateria.'); return resp(false, 'rover sem bateria'); }
        s.roverABordo = true;
        N.cumprir(4);
        cenaDoRover();
        return resp(true, 'o rover foi embarcar no módulo lunar');
      } });
    // a nave, no berço dela: a portinhola do computador de bordo, no lado sul
    const naveNoPatio = PECAS[4].patio;
    const portinhola = alvo({ nome: 'nave', x: naveNoPatio.x, z: naveNoPatio.z + 1.15, ponto: acima(naveNoPatio.x, 2.1, naveNoPatio.z + 1.2), vale: () => s.empilhadas < 5 && (!!naMao() || !s.computador),
      contorno: N.moldura(F.nave.grupo, 0.5, 0.44, 0, 0.5, 1.2),
      acao: () => naMao() ? `instalar na nave: ${naMao().nome}` : 'portinhola do computador de bordo: vazia',
      usar() {
        const o = naMao();
        if (!o) { N.avisar('A portinhola da nave está vazia: falta o computador de bordo.'); return resp(false, 'falta o computador'); }
        if (o.nome !== 'computador de bordo') { N.errar(`${o.nome === 'bateria' ? 'A bateria' : o.nome === 'extintor' ? 'O extintor' : 'A caixa de ferramentas'} não serve na nave: ela precisa do computador de bordo.`); return resp(false, 'objeto errado'); }
        largar(o, 'instalado');
        s.computador = true;
        N.cumprir(6);
        N.tocarSom('encaixe', portinhola);
        return resp(true, 'colocou o computador de bordo na nave');
      } });
    // as duas bombas, na frente dos tanques
    const bombas = [['bomba de combustível', -1.5], ['bomba de oxigênio', 1.5]].map(([nome, lado], i) => {
      const p = B.tanques.grupo.localToWorld(new T.Vector3(lado, 1.0, 4.0));
      const b = alvo({ nome, x: p.x, z: p.z, ponto: acima(p.x, 1.6, p.z), vale: () => !naMao(), contorno: N.moldura(B.tanques.grupo, 1.06, 1.16, lado, 0.56, 4.07),
        acao: () => s.bombas[i] ? `${nome}: ligada` : `ligar a ${nome}`,
        usar() {
          if (s.bombas[i]) return resp(false, 'a bomba já está ligada');
          if (!s.energia) { N.avisar('A bomba não ligou: a base está sem energia.'); return resp(false, 'bomba sem energia'); }
          if (s.empilhadas < PECAS.length) { N.errar('A bomba não ligou: o foguete ainda não está inteiro na mesa de lançamento.'); return resp(false, 'foguete incompleto'); }
          s.bombas[i] = true;
          if (s.bombas[0] && s.bombas[1]) N.cumprir(8);
          N.encenar(2.6, t => { B.tanques.bombas[i].por(N.suave(t / 0.4)); B.tanques.bombas[i].medidor(N.suave(N.trecho(t, 0.3, 2.5))); N.somNaCena(0.1, 'bomba', b); });
          return resp(true, `ligou a ${nome}`);
        } });
      return b;
    });
    // o elevador da torre, embaixo e no alto; e a escotilha da nave, na ponta do braço de acesso
    const porta = { x: TORRE.x, z: TORRE.z + 3.85 }, bordaDoElevador = [N.moldura(B.torre.elevador, 1.42, 2.2, 0, 1.15, 0.78), N.moldura(B.torre.elevador, 1.42, 2.2, 0, 1.15, -0.78)];
    const elevador = alvo({ nome: 'elevador', x: porta.x, z: porta.z, ponto: () => new T.Vector3(porta.x, (s.noAlto ? ANDAR : 0) + 1.6, porta.z), vale: () => !naMao(),
      alcance: 1.6, contorno: { set visible(v) { bordaDoElevador[0].visible = v && !s.noAlto; bordaDoElevador[1].visible = v && s.noAlto; } },   // (a moldura da entrada: a do sul, no chão; a do norte, no alto)
      acao: () => s.noAlto ? 'descer de elevador' : 'subir de elevador',
      usar() {
        if (!s.energia) { N.avisar('O elevador não se mexeu: a base está sem energia.'); return resp(false, 'elevador sem energia'); }
        const de = { x: e.x, z: e.z, chao: s.noAlto ? ANDAR : 0 };
        s.noAlto = !s.noAlto;
        s.paraCima = false;
        if (s.noAlto) Object.assign(e, { x: TORRE.x, z: TORRE.z + 3.05, rumo: 0 }); else Object.assign(e, { x: TORRE.x, z: TORRE.z + 4.35, rumo: 4 });
        cenaDoElevador(de, s.noAlto);
        return resp(true, s.noAlto ? 'subiu de elevador' : 'desceu de elevador');
      } });
    elevador.z = porta.z;
    const escotilha = alvo({ nome: 'escotilha', x: -1.2, z: 0, ponto: acima(-1.5, ANDAR + 1.55, 0), vale: () => s.noAlto, alcance: 1.6, contorno: { visible: false },
      acao: () => s.empilhadas < PECAS.length ? 'ponta do braço de acesso: a nave não está aqui' : 'entrar na nave',
      usar() {
        if (s.empilhadas < PECAS.length) { N.avisar('O braço de acesso termina no ar: a nave ainda não está no topo do foguete.'); return resp(false, 'sem a nave'); }
        if (!(s.bombas[0] && s.bombas[1])) { N.avisar('A escotilha não abriu: o foguete ainda não foi abastecido.'); return resp(false, 'falta abastecer'); }
        s.embarcou = true;
        N.cumprir(9);
        N.encenar(2.4, t => { api.visual.x = N.mistura(e.x, -0.9, N.suave(t / 1.6)); });
        return resp(true, 'entrou na nave');
      } });
    // com um objeto na mão: devolvê-lo à bancada, ou soltá-lo no chão
    const centroDaBancada = oficina.localToWorld(new T.Vector3(2.2, 0.78, 2.9));
    const bancada = alvo({ nome: 'bancada', x: centroDaBancada.x, z: centroDaBancada.z, alcance: 2.6, ponto: acima(centroDaBancada.x, 1.25, centroDaBancada.z), vale: () => !!naMao(), contorno: { visible: false },
      acao: () => `pôr na bancada: ${naMao().nome}`,
      usar() { const o = naMao(); largar(o, 'bancada', o.vaga.x, o.vaga.y, o.vaga.z); return resp(true, `colocou na bancada: ${o.nome}`); } });
    const chao = { nome: 'o chão', x: 0, z: 0, contorno: { visible: false }, acao: 'soltar no chão',
      ponto() { const v = N.frente(); return new T.Vector3(e.x + v.fx * 0.75, 0.1, e.z + v.fz * 0.75); },
      usar() {
        const o = naMao(), v = N.frente(), x = e.x + v.fx * 0.75, z = e.z + v.fz * 0.75;
        if (barraNoChao(x, z, o.raio)) return resp(false, 'sem espaço para soltar aqui');
        largar(o, 'chao', x, o.alt / 2, z);
        return resp(true, `soltou: ${o.nome}`);
      } };

    function candidatos() {
      if (s.embarcou) return [];
      if (noConsole()) return opcoes.filter((o, i) => i >= s.empilhadas);
      const perto = alvos.filter(a => a.vale() && N.aoAlcance(a)).sort((a, b) => N.centralidade(b) - N.centralidade(a));
      if (naMao()) return s.noAlto ? perto : [...perto, chao];
      const soltos = objetos.filter(o => (o.onde === 'bancada' || o.onde === 'chao') && !s.noAlto && N.aoAlcance(o)).sort((a, b) => N.centralidade(b) - N.centralidade(a));
      return [...perto, ...soltos].slice(0, 9);
    }
    function usar() {
      const a = api.alvoAtual();
      api.esquecerAlvo();
      if (!a) return resp(false, 'nada ao alcance');
      return a.usar();
    }

    // ---------- andar ----------
    const RAIO = 0.35;
    function barraNoChao(x, z, raio) {
      const r = raio === undefined ? RAIO : raio, c = LUGAR.cerca;
      if (x < c.x1 + r || x > c.x2 - r || z < c.z1 + r || z > c.z2 - r) return 'a cerca';
      for (const b of B.blocos) if (b.r ? Math.hypot(x - b.cx, z - b.cz) < b.r + r : x > b.x1 - r && x < b.x2 + r && z > b.z1 - r && z < b.z2 + r) return b.nome;
      for (const o of objetos) if (o.onde === 'chao' && Math.hypot(x - o.x, z - o.z) < o.raio + r) return 'um objeto';
      if (!s.roverABordo && Math.abs(x - LUGAR.rover.x) < 0.75 + r && Math.abs(z - LUGAR.rover.z) < 1.1 + r) return 'o rover';
      return '';
    }
    // No andar de embarque só há o piso da torre (da cabine do elevador até o meio dela) e o braço de acesso.
    // (da cabine para o norte, pelo vão da face sul da torre; e daí para leste, pelo meio do piso, pela passarela e pela sala branca)
    const barraNoAlto = (x, z) => (x >= TORRE.x - 0.31 && x <= TORRE.x + 0.46 && z >= -0.27 && z <= 3.31) || (x >= TORRE.x - 0.31 && x <= -1.84 && Math.abs(z) <= 0.27) ? '' : 'o guarda-corpo';
    const NOTAS = { andou: 'andou', barrado: 'andouBarrado', parado: 'passoBarrado' };
    const mover = (direcao, texto) => N.andar(direcao, texto, { passo: api.PASSO, maximo: 10, velocidade: 3.2, barra: (x, z) => s.noAlto ? barraNoAlto(x, z) : barraNoChao(x, z), notas: NOTAS });
    // O L: o robô ergue os olhos (para ver o foguete até o topo) ou volta a olhar para a frente.
    function botaoL() {
      s.paraCima = !s.paraCima;
      return api.resposta('levantar', true, s.paraCima ? 'olhando para cima' : 'olhando para a frente');
    }

    // ---------- as cenas ----------
    const REPOUSO = { angulo: 0.9, raio: 6, y: 34 };
    const ABERTO_NO_PATIO = 0.32;                  // (as pétalas do adaptador esperam meio abertas: abertas de todo, batiam nas peças vizinhas do pátio)
    const maisCurto = (de, para) => { let d = (para - de) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return de + d; };
    function cenaDoGuindaste(p) {
      const m = B.grupos[p.id], la = B.anguloPara(p.patio.x, p.patio.z), a0 = maisCurto(REPOUSO.angulo, la), a1 = maisCurto(a0, 0);
      const topoNoPatio = p.berco + p.alta, topoNaPilha = p.pilha + p.alta, voo = Math.max(16, p.pilha + 1.2) + p.alta + 1.4, modulo = p.id === 'lm';
      const dura = modulo ? 12.4 : 10.8;
      N.encenar(dura, t => {
        // o gancho: vai até a peça, sobe com ela, gira até o foguete, desce, solta e volta ao repouso
        const ida = N.suave(N.trecho(t, 0, 1.7)), sobe = N.suave(N.trecho(t, 2.5, 4.6)), gira = N.suave(N.trecho(t, 4.3, 7.4)), desce = N.suave(N.trecho(t, 7.2, 9.4)), volta = N.suave(N.trecho(t, 9.7, 10.8));
        const angulo = t < 4.3 ? N.mistura(REPOUSO.angulo, a0, ida) : t < 9.7 ? N.mistura(a0, a1, gira) : N.mistura(a1, maisCurto(a1, REPOUSO.angulo), volta);
        const raio = t < 4.3 ? N.mistura(REPOUSO.raio, 11, ida) : t < 9.7 ? N.mistura(11, 8.5, gira) : N.mistura(8.5, REPOUSO.raio, volta);
        const pegando = N.suave(N.trecho(t, 0.9, 2.3));
        let y = t < 2.5 ? N.mistura(REPOUSO.y, topoNoPatio + 0.25, pegando) : t < 7.2 ? N.mistura(topoNoPatio + 0.25, voo, sobe) : t < 9.7 ? N.mistura(voo, topoNaPilha + 0.25, desce) : N.mistura(topoNaPilha + 0.25, REPOUSO.y, volta);
        B.gancho(angulo, raio, y);
        if (t >= 2.5 && t < 9.5) {                 // a peça, pendurada no gancho
          const cx = TORRE.x + Math.cos(angulo) * raio, cz = TORRE.z - Math.sin(angulo) * raio;
          m.position.set(cx, y - 0.25 - p.alta, cz);
          if (modulo) { m.rotation.y = N.mistura(B.GIRO_NO_PATIO, 0, gira); F.modulo.pernas(1 - sobe); }
        } else if (t < 2.5) { B.noPatio(p); if (modulo) F.modulo.pernas(1); }
        if (modulo) F.adaptador.abrir(ABERTO_NO_PATIO * (1 - N.suave(N.trecho(t, 10.2, 12.2))));   // as pétalas do adaptador fecham em volta do módulo lunar
        N.somNaCena(0.1, 'guindaste', TORRE, 90); N.somNaCena(2.5, 'guindaste', TORRE, 90); N.somNaCena(5, 'guindaste', TORRE, 90); N.somNaCena(7.4, 'guindaste', TORRE, 90);
        N.somNaCena(2.4, 'batida', p.patio, 60); N.somNaCena(9.4, 'encaixe', { x: 0, z: 0 }, 90);
      });
    }
    function cenaDoRover() {
      const lm = PECAS[3].patio, de = LUGAR.rover, meio = { x: lm.x, z: lm.z + 5.2 }, fim = { x: lm.x, z: lm.z + 1.9 }, r = F.rover;
      const d1 = Math.hypot(meio.x - de.x, meio.z - de.z), d2 = Math.hypot(fim.x - meio.x, fim.z - meio.z), rumo1 = Math.atan2(-(meio.x - de.x), -(meio.z - de.z));
      let rodado = 0;
      const baia = F.modulo.baia.getWorldPosition(new T.Vector3());
      N.encenar(8.4, t => {
        const a = N.suave(N.trecho(t, 0.3, 3.6)), b = N.suave(N.trecho(t, 3.6, 5.4)), sobe = N.suave(N.trecho(t, 5.6, 8.2));
        const x = t < 3.6 ? N.mistura(de.x, meio.x, a) : N.mistura(meio.x, fim.x, b), z = t < 3.6 ? N.mistura(de.z, meio.z, a) : N.mistura(meio.z, fim.z, b);
        api.grupo.add(r.grupo);
        r.dobrar(sobe);
        r.grupo.scale.setScalar(N.mistura(1, B.NA_BAIA.escala, sobe));
        r.grupo.position.set(N.mistura(x, baia.x, sobe), N.mistura(0, baia.y + B.NA_BAIA.y, sobe), N.mistura(z, baia.z, sobe));
        r.grupo.rotation.set(0, t < 3.6 ? N.mistura(0, rumo1, N.suave(N.trecho(t, 0.3, 1.2))) : N.mistura(rumo1, 0, b), 0);
        const andado = a * d1 + b * d2;
        r.girarRodas(andado - rodado); rodado = andado;
        N.somNaCena(0.2, 'motor', de, 60); N.somNaCena(1.6, 'motor', meio, 60); N.somNaCena(3.4, 'motor', fim, 60); N.somNaCena(8.0, 'encaixe', fim, 60);
      });
    }
    function cenaDoElevador(de, sobe) {
      const cabine = { x: TORRE.x, z: TORRE.z + 3.05 }, vis = api.visual, y0 = sobe ? 0 : ANDAR, y1 = sobe ? ANDAR : 0, fora = { x: e.x, z: e.z };
      N.encenar(7.2, t => {
        const entra = N.suave(N.trecho(t, 0, 0.9)), anda = N.suave(N.trecho(t, 1.1, 6.3)), sai = N.suave(N.trecho(t, 6.4, 7.2));
        const y = N.mistura(y0, y1, anda);
        B.torre.elevador.position.y = y;
        vis.chao = y;
        vis.x = t < 6.4 ? N.mistura(de.x, cabine.x, entra) : N.mistura(cabine.x, fora.x, sai);
        vis.z = t < 6.4 ? N.mistura(de.z, cabine.z, entra) : N.mistura(cabine.z, fora.z, sai);
        N.somNaCena(1.1, 'guindaste', TORRE, 60); N.somNaCena(3.4, 'guindaste', TORRE, 60); N.somNaCena(6.3, 'encaixe', TORRE, 60);
      });
    }

    // ---------- pôr tudo no lugar ----------
    let relogioAceso = null;
    function posar() {
      B.forca.chave.por(s.energia ? 1 : 0);
      B.torre.luzes(s.energia);
      for (const m of B.mastros) m.luz(s.energia);
      PECAS.forEach((p, i) => { if (i < s.empilhadas) B.naPilha(p); else B.noPatio(p); });
      F.modulo.pernas(s.empilhadas > 3 ? 0 : 1);
      F.adaptador.abrir(s.empilhadas > 3 ? 0 : ABERTO_NO_PATIO);
      F.rover.bateria(s.bateria);
      if (s.roverABordo) B.roverNaBaia(); else B.roverNoChao(LUGAR.rover.x, LUGAR.rover.z, 0);
      B.gancho(REPOUSO.angulo, REPOUSO.raio, REPOUSO.y);
      B.tanques.bombas.forEach((b, i) => { b.por(s.bombas[i] ? 1 : 0); b.medidor(s.bombas[i] ? 1 : 0); });
      B.torre.elevador.position.y = s.noAlto ? ANDAR : 0;
      for (const o of objetos) if (o !== e.segurando && o.onde !== 'instalado') { o.malha.visible = true; o.malha.position.set(o.x, o.y + (o.onde === 'bancada' ? o.alt / 2 : 0), o.z); o.sombra.visible = o.onde === 'chao'; }
      if (relogioAceso !== s.energia) {            // o relógio da contagem e a tela do console só acendem com energia
        relogioAceso = s.energia;
        B.relogio.tela.visible = s.energia;
        if (s.energia) B.console.tela.material.map = telinha.textura;   // (sem energia, a tela do console mostra o aviso que veio com ela)
      }
    }
    // ---------- por cima da imagem: o mapa e o menu do guindaste ----------
    const mapa = N.painel(512, 512), menu = N.painel(600, 470);
    const NO_MAPA = [                             // [desenho, x, z] — os lugares que o mapa mostra
      ['mesa', 0, 0], ['torre', TORRE.x, TORRE.z], ['gancho', LUGAR.console.x, LUGAR.console.z], ['raio', LUGAR.forca.x - 1, LUGAR.forca.z],
      ['oficina', LUGAR.oficina.x, LUGAR.oficina.z - 1], ['gota', LUGAR.tanques.x - 1.5, LUGAR.tanques.z],
    ];
    function desenharMapa() {
      const v = N.frente(), ALCANCE_DO_MAPA = 38;
      mapa.malha.visible = !s.embarcou;
      mapa.desenhar([e.x.toFixed(2), e.z.toFixed(2), e.rumo, s.empilhadas, s.roverABordo, s.noAlto].join('|'), (g, L) => {
        const meio = L / 2, escala = (meio - 26) / ALCANCE_DO_MAPA;
        // (o robô no meio, olhando para cima: u = para a direita dele, w = para a frente)
        const lugar = (x, z) => { const dx = x - e.x, dz = z - e.z; return [meio + (-dx * v.fz + dz * v.fx) * escala, meio - (dx * v.fx + dz * v.fz) * escala]; };
        g.save();
        g.beginPath(); g.arc(meio, meio, meio - 6, 0, 7); g.fillStyle = 'rgba(12, 18, 24, 0.9)'; g.fill();
        g.clip();
        // a cerca e a pista
        const c = LUGAR.cerca, cantos = [[c.x1, c.z1], [c.x2, c.z1], [c.x2, c.z2], [c.x1, c.z2]].map(p => lugar(p[0], p[1]));
        g.beginPath(); cantos.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath();
        g.fillStyle = 'rgba(120, 128, 134, 0.35)'; g.fill(); g.strokeStyle = '#cfd8de'; g.lineWidth = 3; g.stroke();
        const p1 = lugar(0, 3.5), p2 = lugar(0, c.z2);
        g.beginPath(); g.moveTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]); g.strokeStyle = 'rgba(190, 170, 130, 0.6)'; g.lineWidth = 9 * escala; g.stroke();
        // as peças que esperam no pátio (pontos brancos) e os lugares
        PECAS.forEach((p, i) => { if (i < s.empilhadas) return; const q = lugar(p.patio.x, p.patio.z); g.beginPath(); g.arc(q[0], q[1], Math.max(7, p.raio * escala), 0, 7); g.fillStyle = '#ffffff'; g.fill(); });
        if (!s.roverABordo) { const q = lugar(LUGAR.rover.x, LUGAR.rover.z); g.fillStyle = '#ff8a3d'; g.fillRect(q[0] - 7, q[1] - 7, 14, 14); }
        for (const [desenho, x, z] of NO_MAPA) {
          let [px, py] = lugar(x, z);
          const longe = Math.hypot(px - meio, py - meio), teto = meio - 34;
          if (longe > teto) { px = meio + (px - meio) * teto / longe; py = meio + (py - meio) * teto / longe; }   // (fora do mapa: na beirada, do lado em que está)
          simbolo(g, desenho, px, py, s.empilhadas);
        }
        g.restore();
        g.beginPath(); g.arc(meio, meio, meio - 6, 0, 7); g.strokeStyle = '#ffd24a'; g.lineWidth = 5; g.stroke();
        // o robô: a seta do meio
        g.beginPath(); g.moveTo(meio, meio - 20); g.lineTo(meio + 13, meio + 14); g.lineTo(meio, meio + 6); g.lineTo(meio - 13, meio + 14); g.closePath();
        g.fillStyle = '#00e5ff'; g.fill(); g.strokeStyle = '#0a0e12'; g.lineWidth = 3; g.stroke();
      });
    }
    // Os desenhos do mapa (a iA fica sabendo de cada um no texto de início).
    function simbolo(g, desenho, x, y, empilhadas) {
      const R = 21;
      g.save(); g.translate(x, y); g.lineJoin = 'round'; g.lineCap = 'round';
      const disco = cor => { g.beginPath(); g.arc(0, 0, R, 0, 7); g.fillStyle = cor; g.fill(); g.strokeStyle = '#0a0e12'; g.lineWidth = 3; g.stroke(); };
      if (desenho === 'mesa') {                    // a mesa de lançamento: um aro; com o foguete começado, cheio
        g.beginPath(); g.arc(0, 0, R, 0, 7); g.fillStyle = empilhadas ? '#ffffff' : 'rgba(255,255,255,0.15)'; g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.stroke();
        if (empilhadas) { g.fillStyle = '#c7362b'; g.beginPath(); g.arc(0, 0, 8, 0, 7); g.fill(); }
      } else if (desenho === 'torre') {            // a torre: um quadrado vermelho com um X
        g.fillStyle = '#b5412c'; g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.fillRect(-17, -17, 34, 34); g.strokeRect(-17, -17, 34, 34);
        g.beginPath(); g.moveTo(-17, -17); g.lineTo(17, 17); g.moveTo(17, -17); g.lineTo(-17, 17); g.stroke();
      } else if (desenho === 'raio') {             // a casa de força: um raio
        disco('#f2c230');
        g.beginPath(); g.moveTo(4, -15); g.lineTo(-8, 2); g.lineTo(0, 2); g.lineTo(-4, 15); g.lineTo(9, -3); g.lineTo(1, -3); g.closePath(); g.fillStyle = '#0a0e12'; g.fill();
      } else if (desenho === 'gota') {             // os tanques: uma gota
        disco('#4aa3ff');
        g.beginPath(); g.moveTo(0, -14); g.quadraticCurveTo(12, 3, 0, 13); g.quadraticCurveTo(-12, 3, 0, -14); g.fillStyle = '#ffffff'; g.fill();
      } else if (desenho === 'gancho') {           // o console do guindaste: um gancho
        disco('#f2c230');
        g.beginPath(); g.moveTo(0, -14); g.lineTo(0, 2); g.arc(-5, 4, 5, 0, Math.PI); g.strokeStyle = '#0a0e12'; g.lineWidth = 5; g.stroke();
      } else {                                     // a oficina: uma chave de boca
        disco('#9aa1a8');
        g.strokeStyle = '#0a0e12'; g.lineWidth = 6; g.beginPath(); g.moveTo(-7, 8); g.lineTo(5, -5); g.stroke();
        g.beginPath(); g.arc(8, -8, 6, 0.4, 4.4); g.lineWidth = 4; g.stroke();
      }
      g.restore();
    }
    function desenharMenu() {
      const aberto = noConsole() && !N.jogo.fim;
      menu.malha.visible = aberto;
      if (!aberto) return;
      const lista = candidatos(), atual = api.alvoAtual();
      menu.desenhar([s.empilhadas, lista.indexOf(atual)].join('|'), (g, l, a) => listar(g, l, a, lista, atual));
    }
    function listar(g, l, a, lista, atual) {
      N.caixa(g, 4, 4, l - 8, a - 8, 26, 'rgba(12, 18, 24, 0.92)', '#00e5ff', 5);
      N.escrever(g, 'GUINDASTE', l / 2, 44, 40, '#ffffff', 'center');
      N.escrever(g, lista.length ? 'escolha a peça que vai subir' : 'o foguete está montado', l / 2, 88, 26, '#9eeaf5', 'center');
      lista.forEach((o, i) => {
        const y = 150 + i * 64, daVez = o === atual;
        g.beginPath(); g.arc(58, y, 24, 0, 7); g.fillStyle = daVez ? '#00e5ff' : '#ffffff'; g.fill();
        N.escrever(g, String(i + 1), 58, y + 2, 32, '#0a0e12', 'center');
        N.escrever(g, o.nome.toUpperCase(), 104, y + 2, 36, daVez ? '#00e5ff' : '#ffffff', 'left', l - 130);
      });
    }
    // A tela do próprio console mostra a mesma lista (as peças que ainda esperam no pátio), para quem olha de fora.
    const telinha = N.painel(600, 470);
    const desenharTelinha = () => telinha.desenhar(String(s.empilhadas), (g, l, a) => listar(g, l, a, opcoes.filter((o, i) => i >= s.empilhadas), null));

    return {
      tarefas, fecho: 'Foguete pronto, com o robô a bordo',
      mover, virar: lado => N.virar(lado), usar, botaoL, candidatos, posar,
      viver: t => B.viver(t),
      chao: () => s.noAlto ? ANDAR : 0,
      luz: () => ({ x: 0, y: 60, z: 0, forca: 0 }),
      corpo() { api.robo.visible = !s.embarcou; },
      olhar(camera) {
        if (s.embarcou && !N.cena) {              // a etapa acabou: a câmera da base mostra o foguete inteiro, pronto
          camera.position.set(25, 12, 47);
          camera.lookAt(-4, 17.5, 0);
        } else if (s.paraCima) camera.rotation.x = 0.6;
      },
      arrumarHUD(mh, aspecto) {
        const direita = mh * aspecto, lado = Math.min(0.72, 0.8 * aspecto);
        mapa.por(-aspecto + 0.02 + lado / 2, -0.97 + lado / 2, lado, mh);
        menu.por(-aspecto + 0.03 + 0.4 * 600 / 470, 0.2, 0.8, mh);
        void direita;
      },
      mostrar() { desenharMapa(); desenharMenu(); desenharTelinha(); },
      verDeFora() {
        const a = e.rumo * api.GIRO, chao = s.noAlto ? ANDAR : 0, x = e.x + Math.sin(a) * 5 + Math.cos(a) * 2, z = e.z + Math.cos(a) * 5 - Math.sin(a) * 2, y = chao + 2.6;
        return { x, y, z, yaw: Math.atan2(-(e.x - x), -(e.z - z)), pitch: Math.atan2(chao + 0.9 - y, Math.hypot(e.x - x, e.z - z)) };
      },
      cabeca: () => new T.Vector3(api.visual.x, 1.52 + api.visual.chao, api.visual.z),
      estado: s, base: B,
    };
  };
})();

/* O espaço (desafio 10) — etapa 2: a viagem, de dentro da nave.
 *
 * O robô vai sentado na cápsula e não sai do lugar: vê as janelas e o painel (ver a cabine, nos modelos). O
 * mostrador do computador de bordo diz o que está acontecendo, e a fileira de oito botões é o que o ESPACO
 * aperta (são sempre os oito alvos, do 1 ao 8, na ordem do painel). O perfil do voo é o da Apollo:
 *
 *   1 decolar (IGNIÇÃO);  2 soltar o 1º estágio (SEPARAR ESTÁGIO);  3 ejetar a torre de escape;
 *   4 soltar o 2º estágio e acelerar com o 3º até a velocidade de órbita (W: queima longa; S: curta);
 *   5 partir para a Lua: esperar (W) até o ponto da órbita oposto ao lado da Lua, e MOTOR;
 *   6 buscar o módulo lunar: soltar a nave do 3º estágio, virar de frente para ele (A, D), levar a mira ao
 *     alvo (W, S, Q, E) e ACOPLAR;
 *   7 corrigir o rumo: virar (A, D) até a rota passar pela Lua, e MOTOR;
 *   8 entrar na órbita da Lua: virar a nave de costas e frear (W: freada longa; S: curta);
 *   9 passar para o módulo lunar (TRANSFERIR), soltá-lo (DESACOPLAR) e abrir o TREM DE POUSO;
 *   10 pousar: frear (W), manter (Q ou E) ou soltar (S), passo a passo, e tocar o chão a no máximo 5 m/s.
 *
 * Nada depende do relógio: cada botão é um passo. O que erra (o botão que não é o da hora, a queima que passa
 * do ponto, a acoplagem fora do centro, o pouso duro) conta um erro, e a tarefa volta ao começo dela.
 *
 * O que se vê: a mesma frota de peças do foguete, que vai perdendo pedaços, posta num de cinco cenários — a
 * base (a subida), a órbita da Terra, o caminho, a órbita da Lua e o pouso. `pose()` diz como tudo fica a
 * partir do que o jogo sabe; `aplicar(P)` põe; e cada cena mistura a pose de antes com a de depois.
 */
(() => {
  'use strict';
  const ETAPAS = window.espacoEtapas = window.espacoEtapas || {};
  const G45 = Math.PI / 4;
  const LUA_NA_ORBITA = 2;                        // de que lado fica a Lua, em trechos de 45 graus da órbita (a nave começa no trecho 0)
  const ORBITA = { de: 6300, longa: 400, curta: 100, alvo: 7800, folga: 40 };
  const FREIO = { de: 2500, longa: 400, curta: 100, alvo: 1600, folga: 40 };
  const POUSO = { alt: 400, desce: 30, comb: 14, passo: 4, toque: 5 };   // altitude (m), velocidade de descida (m/s), combustível; cada passo vale 4 s
  const IGN = 0, SEP = 1, EJE = 2, MOT = 3, ACO = 4, TRA = 5, DES = 6, TRE = 7;

  ETAPAS[2] = function (N) {
    const { api, T, E, U } = N, B = ETAPAS.montarBase(N), F = B.foguete, L = ETAPAS.montarLua(N), BASE = ETAPAS.BASE;
    const { mistura, suave, trecho, entre } = N;
    // ---------- o que o jogo sabe ----------
    // fase: quantas tarefas já foram cumpridas (0 a 10); sub: o passo dentro da tarefa da vez.
    const v = { fase: 0, sub: 0, vel: 0, avanco: 0, giro: 0, mx: 0, my: 0, desvio: 0, alt: 0, desce: 0, comb: 0 };
    const tarefas = [
      { texto: 'Decolar' },
      { texto: 'Soltar o 1º estágio, que ficou vazio' },
      { texto: 'Ejetar a torre de escape' },
      { texto: 'Soltar o 2º estágio e acelerar até a velocidade de órbita' },
      { texto: 'Partir para a Lua, do ponto certo da órbita' },
      { texto: 'Soltar a nave, virar e acoplar no módulo lunar' },
      { texto: 'Corrigir o rumo para a rota passar pela Lua' },
      { texto: 'Virar a nave de costas e frear até a órbita da Lua' },
      { texto: 'Passar para o módulo lunar, soltá-lo e abrir o trem de pouso' },
      { texto: 'Pousar na Lua a no máximo 5 m/s' },
    ];

    // ---------- a frota ----------
    // As peças do foguete, numa pilha só (a origem é a base do 1º estágio; o eixo, +Y). O topo (a nave com a torre de
    // escape) mexe-se à parte, para a acoplagem; o módulo lunar muda de dono: vai no adaptador, no bico da nave, ou solto.
    const frota = new T.Group(), topo = B.grupos.nave, modulo = F.modulo.grupo, encaixe = new T.Object3D(), solto = new T.Group();
    api.grupo.add(frota, solto);
    frota.add(B.grupos.e1, B.grupos.e2, B.grupos.e3, topo);
    encaixe.position.set(0, F.nave.altura + 3.0, 0); encaixe.rotation.x = Math.PI;   // (acoplado, o módulo lunar fica de cabeça para baixo no bico da nave)
    topo.add(encaixe);
    B.roverNaBaia();
    F.rover.bateria(true);
    const fumaca = E.fumacaDoLancamento();
    B.cena.add(fumaca.grupo);
    const poeira = E.poeira();
    L.grupo.add(poeira.grupo);
    // o céu do espaço: as estrelas, o Sol, a Terra e a Lua (cada uma no seu grupo, que muda de lugar e de tamanho)
    const espaco = new T.Group(), estrelas = E.estrelas(4600), terra = E.terra(600), lua = E.luaGlobo(500), disco = E.sol(190);
    api.grupo.add(espaco);
    espaco.add(estrelas.grupo, terra.grupo, lua.grupo, disco.grupo);
    disco.grupo.position.set(3600, 1650, 2200);
    const solE = new T.DirectionalLight(0xffffff, 3.1);
    solE.position.set(240, 110, 150);
    solE.castShadow = true;
    solE.shadow.mapSize.set(2048, 2048);
    Object.assign(solE.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 60, far: 600 });
    solE.shadow.bias = -0.0006; solE.shadow.normalBias = 0.04;
    espaco.add(solE, solE.target);
    Object.assign(api.camera, { near: 0.1, far: 9000 }); api.camera.updateProjectionMatrix();
    Object.assign(api.voador, { near: 0.1, far: 9000 }); api.voador.updateProjectionMatrix();
    Object.assign(api.VOO, { x1: -2500, x2: 2500, y1: -900, y2: 3000, z1: -2500, z2: 2500 });
    const nevoa = api.cena.fog, corDaNevoa = new T.Color(0xcfe3f5), preto = new T.Color(0x000000);

    // ---------- a cabine ----------
    const cabine = E.cabine(), mostrador = document.createElement('canvas');
    mostrador.width = 1024; mostrador.height = 408;
    const texturaDoMostrador = new T.CanvasTexture(mostrador);
    texturaDoMostrador.colorSpace = T.SRGBColorSpace;
    cabine.tela.material = api.luminoso({ map: texturaDoMostrador });
    api.camera.add(cabine.grupo);
    const resp = (ok, mensagem) => api.resposta('pegar', ok, mensagem);
    const botoes = cabine.botoes.map((b, i) => ({ nome: b.nome, i, x: 0, z: 0, contorno: N.moldura(b.grupo, b.largura + 0.006, b.altura + 0.006, 0, 0, 0.032, 0.009),
      ponto: () => b.grupo.localToWorld(new T.Vector3(0, 0.066, 0.03)), acao: `apertar: ${b.nome}`, usar: () => apertarPainel(i) }));
    cabine.grupo.traverse(o => o.layers.set(2));  // (a cabine só existe para os olhos do robô: de fora vê-se a nave)
    // O casco em volta de quem olha não pode tapar a janela: vai para a camada do corpo do robô, que os olhos dele não veem e
    // quem assiste de fora vê. A cápsula, sempre; o estágio de subida do módulo lunar, só enquanto o robô está nele.
    F.nave.capsula.traverse(o => o.layers.set(1));
    let subidaEscondida = false;
    const esconderSubida = sim => { if (sim === subidaEscondida) return; subidaEscondida = sim; F.modulo.subida.traverse(o => o.layers.set(sim ? 1 : 0)); };
    let apertado = -1;                            // o botão que a cena em andamento mostra afundado e aceso

    // ---------- a pose: como tudo fica, a partir do que o jogo sabe ----------
    function pose() {
      const f = v.fase, P = { rig: 'base', alt: 0, tombo: 0, ceu: 0, estrelas: 0, terraGiro: 0, luaFi: 0, viagem: 0, e1: 0, e2: 0, e3: 0, les: 0, petalas: 0, lm: 0, pernas: 0, sep: 0,
        avanco: 0, naveX: 0, naveZ: 0, naveGiro: 0, rumo: 0, f1: 0, f2: 0, f3: 0, fles: 0, fsm: 0, fdesc: 0, fumaca: 0, bracos: 0, noModulo: 0, tremor: 0, poeira: 0, altLM: 0 };
      if (f >= 1) Object.assign(P, { alt: 600, tombo: 0.08, ceu: 0.3, bracos: 1 });
      if (f >= 2) Object.assign(P, { alt: 1100, tombo: 0.4, ceu: 0.65, e1: 1, f2: 1 });
      if (f >= 3) Object.assign(P, { alt: 1500, tombo: 0.7, ceu: 0.9, les: 1, f2: 0 });
      if (f > 3 || (f === 3 && v.sub >= 1)) Object.assign(P, { rig: 'terra', alt: 0, tombo: 0, ceu: 1, estrelas: 1, e2: 1, terraGiro: -v.avanco * G45, luaFi: (LUA_NA_ORBITA - v.avanco) * G45 });
      if (f >= 5) Object.assign(P, { rig: 'viagem', viagem: 0.3 });
      if (f === 5 && v.sub >= 1) Object.assign(P, { petalas: 1, avanco: 14, naveGiro: v.giro * G45, naveX: v.mx * 0.3 * Math.cos(v.giro * G45), naveZ: v.my * 0.3 });
      if (f >= 6) Object.assign(P, { viagem: 0.62, lm: 1, e3: 1, petalas: 1, rumo: -v.desvio * 0.07 });
      if (f >= 7) Object.assign(P, { rig: 'lua', rumo: 0, naveGiro: v.giro * G45 });
      if (f > 8 || (f === 8 && v.sub >= 1)) P.noModulo = 1;
      if (f > 8 || (f === 8 && v.sub >= 2)) Object.assign(P, { lm: 2, sep: 12 });
      if (f >= 9) Object.assign(P, { rig: 'pouso', pernas: 1, altLM: v.alt });
      return P;
    }
    let posta = pose();                           // a pose que está na tela (a câmera sai dela)
    const qx = a => new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), a);
    // (as janelas ficam acima do meio da imagem — embaixo está o painel. Por isso os olhos apontam uns 17 graus abaixo do bico da nave:
    // o que está bem à frente dela — a torre de escape, o módulo lunar na acoplagem, a Lua — aparece no meio da janela do meio.)
    const DEITADA = qx(-Math.PI / 2), OLHOS_DA_NAVE = qx(Math.PI / 2 - 0.3), OLHOS_DO_MODULO = qx(-0.36);
    const EM_ORBITA = qx(-0.25).multiply(DEITADA);   // (em órbita a nave voa com o bico um pouco para baixo: o horizonte fica à vista nas janelas)
    // Em órbita, o globo de baixo fica deitado: o equador dele passa debaixo da nave, na direção do voo, e o globo gira em torno
    // do próprio eixo conforme ela anda. (De pé, a nave voaria por cima do polo: na Terra, um chão todo branco de gelo; e é nos
    // polos que o desenho do globo fica espremido.) Na Terra, o voo começa por cima do norte do Brasil.
    const ALINHA = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 1, 1).normalize(), -2 * Math.PI / 3), qGiro = new T.Quaternion(), EIXO_Y = new T.Vector3(0, 1, 0);
    const deitarGlobo = (grupo, giro) => grupo.quaternion.copy(ALINHA).multiply(qGiro.setFromAxisAngle(EIXO_Y, giro));
    function aplicar(P) {
      posta = P;
      const base = P.rig === 'base', pouso = P.rig === 'pouso', noEspaco = !base && !pouso;
      B.cena.visible = base;
      L.grupo.visible = pouso;
      espaco.visible = !pouso;
      terra.grupo.visible = lua.grupo.visible = noEspaco;
      solE.visible = noEspaco;
      estrelas.brilho(base ? Math.max(0, P.ceu * 1.6 - 0.6) : P.estrelas);
      if (base) {
        B.cenario.escurecer(P.ceu);
        nevoa.color.copy(corDaNevoa).lerp(preto, P.ceu);
        nevoa.near = 320 + 5000 * P.ceu; nevoa.far = 2600 + 30000 * P.ceu;
        api.luzGeral.intensity = mistura(0.95, 0.3, P.ceu);
        B.torre.bracos.forEach((b, i) => { b.rotation.y = P.bracos * (1.15 + 0.08 * i); });   // (os braços e a passarela recolhem para o norte)
        B.torre.acesso.rotation.y = P.bracos * 1.3;
        fumaca.animar(N.agora, P.fumaca);
        fumaca.grupo.visible = P.fumaca > 0.01;
        frota.position.set(P.alt * Math.sin(P.tombo) * 0.4, BASE.MESA + P.alt, 0);
        frota.quaternion.setFromAxisAngle(new T.Vector3(0, 0, 1), -P.tombo);
      } else {
        nevoa.near = 1e7; nevoa.far = 2e7;
        api.luzGeral.intensity = pouso ? 0.1 : 0.14;
        frota.position.set(0, 0, 0);
        frota.quaternion.copy(P.rig === 'viagem' ? DEITADA : EM_ORBITA);   // no espaço a frota voa deitada: o bico para -Z, e o +Z dela para cima
      }
      frota.visible = !pouso;
      if (P.rig === 'terra') {
        terra.grupo.scale.setScalar(1); terra.grupo.position.set(0, -640, 0); deitarGlobo(terra.grupo, 0.58 - P.terraGiro);
        lua.grupo.scale.setScalar(0.2); lua.grupo.position.set(0, 3400 * Math.cos(P.luaFi), -3400 * Math.sin(P.luaFi));
      } else if (P.rig === 'viagem') {
        terra.grupo.scale.setScalar(mistura(0.6, 0.1, P.viagem)); { const z = mistura(900, 3000, P.viagem); terra.grupo.position.set(-0.08 * z, 0.3 * z, z); }   // (atrás da nave e um pouco acima do eixo dela: aparece nas janelas quando a nave se vira para o módulo lunar) terra.grupo.rotation.set(0.3, 2.2, 0);
        lua.grupo.scale.setScalar(mistura(0.07, 0.5, P.viagem)); lua.grupo.position.set(240, 900, -3000); lua.grupo.rotation.set(0, 1.2, 0);
      } else if (P.rig === 'lua') {
        lua.grupo.scale.setScalar(1); lua.grupo.position.set(0, -562, 0); deitarGlobo(lua.grupo, 0.5);
        terra.grupo.scale.setScalar(0.1); terra.grupo.position.set(-500, 300, -2700); terra.grupo.rotation.set(0.3, 2.6, 0);
      }
      // as peças: o que já se soltou fica para trás, girando, e some
      const soltar = (m, y, quanto, lado) => { m.visible = quanto < 0.995; m.position.set(lado * quanto * 16, y - quanto * 46, 0); m.rotation.set(quanto * 0.9, 0, lado * quanto * 0.5); };
      soltar(B.grupos.e1, 0, P.e1, -1);
      soltar(B.grupos.e2, 10.7, P.e2, 1);
      soltar(B.grupos.e3, 18.4, P.e3, -1);
      F.adaptador.abrir(P.petalas);
      topo.position.set(P.naveX, 26.8 + P.avanco, P.naveZ);
      topo.rotation.set(0, 0, P.naveGiro + P.rumo);
      F.escape.grupo.visible = P.les < 0.995;
      F.escape.grupo.position.set(P.les * 30, F.nave.altura + P.les * 70, 0);
      F.escape.grupo.rotation.set(0, 0, -P.les * 1.3);
      // o módulo lunar: no adaptador (0), no bico da nave (1) ou solto (2)
      F.modulo.pernas(P.pernas);
      esconderSubida(P.noModulo >= 0.5);
      if (P.lm < 0.5) { B.grupos.e3.add(modulo); modulo.position.set(0, 4.8 - 0.25, 0); modulo.rotation.set(0, 0, 0); }
      else if (P.lm < 1.5) { encaixe.add(modulo); modulo.position.set(0, 0, 0); modulo.rotation.set(0, 0, 0); }
      else if (pouso) { solto.add(modulo); modulo.position.set(0, L.altura(0, 0) + P.altLM, 0); modulo.rotation.set(0, ETAPAS.LUA.rumoDoModulo, 0); }
      else {                                      // solto, na órbita da Lua: afasta-se da nave ao longo do eixo da acoplagem
        solto.add(modulo);
        encaixe.updateWorldMatrix(true, false);
        encaixe.getWorldPosition(modulo.position).add(new T.Vector3(0, -1, 0).applyQuaternion(encaixe.getWorldQuaternion(new T.Quaternion())).multiplyScalar(P.sep));
        encaixe.getWorldQuaternion(modulo.quaternion);
      }
      // as chamas
      F.e1.chama.visible = P.f1 > 0.5; F.e2.chama.visible = P.f2 > 0.5; F.e3.chama.visible = P.f3 > 0.5;
      F.escape.chama.visible = P.fles > 0.5; F.nave.chama.visible = P.fsm > 0.5; F.modulo.chamaDescida.visible = P.fdesc > 0.25;
      poeira.grupo.visible = pouso && P.poeira > 0.01;
      if (pouso) { poeira.grupo.position.set(0, L.altura(0, 0), 0); poeira.animar(N.agora, P.poeira); }
    }
    // Uma cena que leva da pose de antes à de agora: os números se misturam, e `ajuste(P, t, f)` acerta o que tem hora
    // certa (as chamas, a peça que se solta, o corte de um cenário para o outro).
    function transicao(antes, dur, ajuste, curva) {
      const depois = pose();
      N.encenar(dur, t => {
        const f = (curva || suave)(t / dur), P = {};
        for (const c in depois) P[c] = typeof depois[c] === 'number' ? mistura(antes[c], depois[c], f) : (f < 0.5 ? antes[c] : depois[c]);
        if (ajuste) ajuste(P, t, f, antes, depois);
        aplicar(P);
      });
    }
    const piscaBotao = (P, t, i) => { apertado = t < 0.45 ? i : -1; };

    // ---------- os botões do painel ----------
    const botaoErrado = i => { N.errar(`O botão ${cabine.botoes[i].nome} não é o desta hora: nada aconteceu.`); return resp(false, 'botão errado'); };
    function apertarPainel(i) {
      const f = v.fase, antes = pose();
      if (f === 0 && i === IGN) {                 // 1: a decolagem — contagem, ignição e a subida
        v.fase = 1; N.cumprir(0);
        transicao(antes, 11.5, (P, t, q, a, d) => {
          const sobe = trecho(t, 3, 11.5);
          P.alt = d.alt * sobe * sobe; P.tombo = d.tombo * sobe; P.ceu = d.ceu * sobe * sobe;
          P.bracos = suave(trecho(t, 0.2, 2.4));
          P.f1 = t > 2.3 && t < 10.9 ? 1 : 0; P.tremor = P.f1;
          P.fumaca = Math.min(trecho(t, 2.1, 3.6), 1 - trecho(t, 6.5, 11));
          contagem = t < 3 ? 3 - Math.floor(t) : 0;
          piscaBotao(P, t, i);
          N.somNaCena(0, 'bip'); N.somNaCena(1, 'bip'); N.somNaCena(2, 'bip'); N.somNaCena(2.3, 'foguete', null, 400); N.somNaCena(6.4, 'foguete', null, 400);
        }, x => x);
        return resp(true, 'apertou IGNIÇÃO: decolou');
      }
      if (f === 1 && i === SEP) {                 // 2: o 1º estágio fica para trás, e o 2º acende
        v.fase = 2; N.cumprir(1);
        transicao(antes, 7, (P, t) => { P.e1 = suave(trecho(t, 0.7, 6.2)); P.f2 = t > 1.9 ? 1 : 0; P.tremor = P.f2 * 0.5; piscaBotao(P, t, i); N.somNaCena(0.7, 'estalo', null, 400); N.somNaCena(1.9, 'foguete', null, 400); });
        return resp(true, 'apertou SEPARAR ESTÁGIO: soltou o 1º estágio');
      }
      if (f === 2 && i === EJE) {                 // 3: a torre de escape acende o motorzinho dela e vai embora
        v.fase = 3; N.cumprir(2);
        transicao(antes, 5.4, (P, t) => { P.les = suave(trecho(t, 0.4, 3.8)); P.fles = t > 0.4 && t < 1.9 ? 1 : 0; P.f2 = t < 4.6 ? 1 : 0; P.tremor = P.f2 * 0.4; piscaBotao(P, t, i); N.somNaCena(0.4, 'jato', null, 400); });
        return resp(true, 'apertou EJETAR TORRE: a torre de escape se foi');
      }
      if (f === 3 && v.sub === 0 && i === SEP) {  // 4, primeira parte: o 2º estágio fica para trás, e a nave chega ao espaço
        v.sub = 1; v.vel = ORBITA.de;
        transicao(antes, 8.4, (P, t, q, a, d) => {
          const corte = t >= 3.8;                 // (até aqui, a subida; daqui em diante, a órbita da Terra)
          P.rig = corte ? 'terra' : 'base';
          P.alt = mistura(a.alt, a.alt + 500, trecho(t, 0, 3.8)); P.tombo = mistura(a.tombo, 1.0, trecho(t, 0, 3.8)); P.ceu = mistura(a.ceu, 1, trecho(t, 0, 3.2));
          P.e2 = corte ? 1 : suave(trecho(t, 0.6, 3.7));
          P.estrelas = corte ? 1 : 0; P.terraGiro = d.terraGiro - 0.25 * (1 - trecho(t, 3.8, 8.4)); P.luaFi = d.luaFi;
          P.f3 = t > 1.6 && t < 7.4 ? 1 : 0; P.tremor = P.f3 * 0.3;
          piscaBotao(P, t, i);
          N.somNaCena(0.6, 'estalo', null, 400); N.somNaCena(1.6, 'foguete', null, 400);
        }, x => x);
        return resp(true, 'apertou SEPARAR ESTÁGIO: soltou o 2º estágio');
      }
      if (f === 4 && i === MOT) {                 // 5: a queima que tira a nave da órbita, rumo à Lua — só do ponto oposto ao lado dela
        if ((v.avanco - LUA_NA_ORBITA) % 8 !== 4) { N.errar('O computador cancelou a queima: deste ponto da órbita a nave não encontraria a Lua.'); return resp(false, 'fora do ponto de partida'); }
        v.fase = 5; v.sub = 0; N.cumprir(4);
        transicao(antes, 9, (P, t, q, a, d) => {
          const corte = t >= 5.2;
          P.rig = corte ? 'viagem' : 'terra';
          P.terraGiro = a.terraGiro - 0.5 * trecho(t, 0, 5.2); P.luaFi = a.luaFi;
          P.viagem = corte ? mistura(0, d.viagem, trecho(t, 5.2, 9)) : 0;
          P.f3 = t > 0.4 && t < 7.6 ? 1 : 0; P.tremor = P.f3 * 0.3;
          piscaBotao(P, t, i);
          N.somNaCena(0.4, 'foguete', null, 400); N.somNaCena(4, 'foguete', null, 400);
        }, x => x);
        return resp(true, 'apertou MOTOR: a nave partiu para a Lua');
      }
      if (f === 5 && v.sub === 0 && i === SEP) {  // 6, primeira parte: a nave se solta do 3º estágio e se afasta; o adaptador abre
        v.sub = 1; v.giro = 0; v.mx = -3; v.my = 2;
        transicao(antes, 5, (P, t) => { piscaBotao(P, t, i); N.somNaCena(0.1, 'estalo', null, 400); N.somNaCena(0.5, 'jato', null, 400); });
        return resp(true, 'apertou SEPARAR ESTÁGIO: a nave se soltou do 3º estágio');
      }
      if (f === 5 && v.sub === 1 && i === ACO) {  // 6, o fim: a acoplagem — de frente para o módulo lunar e com a mira no alvo
        if ((v.giro % 8 + 8) % 8 !== 4) { N.errar('A acoplagem falhou: a nave não está de frente para o módulo lunar.'); return resp(false, 'de costas para o módulo'); }
        if (v.mx || v.my) { N.errar('A acoplagem falhou: a mira não estava no alvo, a sonda bateu na beirada e a nave recuou.'); return resp(false, 'fora do centro'); }
        v.fase = 6; v.sub = 0; v.giro = 0; v.desvio = 3; N.cumprir(5);
        transicao(antes, 9, (P, t, q, a, d) => {
          // a nave avança até a sonda entrar no módulo; puxa-o para fora do adaptador; e vira de novo para a frente
          const toca = t >= 3;
          P.rig = 'viagem'; P.viagem = mistura(a.viagem, d.viagem, trecho(t, 5, 9));
          P.avanco = t < 3 ? mistura(14, 3.3, suave(t / 3)) : mistura(3.3, 13, suave(trecho(t, 3.6, 6)));
          P.naveGiro = mistura(4 * G45, 8 * G45, suave(trecho(t, 6, 8.6)));
          P.naveX = P.naveZ = 0; P.rumo = d.rumo * trecho(t, 6, 9);
          P.lm = toca ? 1 : 0; P.petalas = 1;
          P.e3 = suave(trecho(t, 5.2, 9)) * 0.999;
          piscaBotao(P, t, i);
          N.somNaCena(0.2, 'jato', null, 400); N.somNaCena(3, 'encaixe', null, 400); N.somNaCena(6, 'jato', null, 400);
        }, x => x);
        return resp(true, 'apertou ACOPLAR: a nave acoplou no módulo lunar');
      }
      if (f === 6 && i === MOT) {                 // 7: o toque de motor que acerta o rumo — só com a rota passando pela Lua
        if (v.desvio) { N.errar('O computador cancelou a queima: a rota não está passando pela Lua.'); return resp(false, 'rota fora da Lua'); }
        v.fase = 7; v.giro = 0; v.vel = FREIO.de; N.cumprir(6);
        transicao(antes, 7.5, (P, t, q, a, d) => {
          const corte = t >= 4.2;                 // (o resto do caminho passa num corte: a Lua já está aí)
          P.rig = corte ? 'lua' : 'viagem'; P.viagem = mistura(a.viagem, 1, trecho(t, 0, 4.2));
          P.fsm = t > 0.4 && t < 2.2 ? 1 : 0; P.tremor = P.fsm * 0.2; P.naveGiro = 0;
          piscaBotao(P, t, i);
          N.somNaCena(0.4, 'jato', null, 400);
        }, x => x);
        return resp(true, 'apertou MOTOR: rumo corrigido');
      }
      if (f === 8 && v.sub === 0 && i === TRA) {  // 9: o robô passa pelo túnel para o módulo lunar...
        v.sub = 1;
        transicao(antes, 1.4, (P, t) => { piscaBotao(P, t, i); N.somNaCena(0.5, 'abrir'); });
        return resp(true, 'apertou TRANSFERIR: o robô passou para o módulo lunar');
      }
      if (f === 8 && v.sub === 1 && i === DES) {  // ...o módulo se solta da nave, que fica na órbita...
        v.sub = 2;
        transicao(antes, 4.5, (P, t) => { P.lm = 2; P.noModulo = 1; piscaBotao(P, t, i); N.somNaCena(0.1, 'estalo', null, 400); N.somNaCena(0.6, 'jato', null, 400); });
        return resp(true, 'apertou DESACOPLAR: o módulo lunar se soltou da nave');
      }
      if (f === 8 && v.sub === 2 && i === TRE) {  // ...e abre as pernas: pronto para descer
        v.fase = 9; v.sub = 0; Object.assign(v, { alt: POUSO.alt, desce: POUSO.desce, comb: POUSO.comb }); N.cumprir(8);
        transicao(antes, 6, (P, t, q, a, d) => {
          const corte = t >= 3.4;                 // (a descida da órbita passa num corte: o módulo já está em cima do lugar do pouso)
          P.rig = corte ? 'pouso' : 'lua'; P.lm = 2; P.noModulo = 1; P.sep = a.sep;
          P.pernas = suave(trecho(t, 0.3, 2.4)); P.altLM = d.altLM;
          P.fdesc = corte ? 1 : 0;
          piscaBotao(P, t, i);
          N.somNaCena(0.3, 'guindaste', null, 400); N.somNaCena(2.4, 'encaixe', null, 400);
        }, x => x);
        return resp(true, 'apertou TREM DE POUSO: as pernas abriram');
      }
      if (f === 8 && i === DES) { N.errar('O robô ainda está na nave: se o módulo lunar se soltar agora, vai embora sem ele.'); return resp(false, 'fora de ordem'); }
      if (f === 8 && i === TRE) { N.errar('As pernas não abrem com o módulo lunar preso à nave.'); return resp(false, 'fora de ordem'); }
      return botaoErrado(i);
    }
    let contagem = 0;                             // (só de ver: a contagem regressiva, na decolagem)
    // O relógio grande da base acompanha: T-3, T-2, T-1 e, depois da decolagem, parado no zero.
    let noRelogio = '';
    const acertarRelogio = () => { const texto = contagem ? 'T-00:00:0' + contagem : v.fase ? 'T+00:00:00' : 'T-00:00:03'; if (texto !== noRelogio && B.relogio.mostrar) { noRelogio = texto; B.relogio.mostrar(texto); } };

    // ---------- W, S, Q e E: conforme a tarefa ----------
    const nada = (direcao, texto) => { N.avisar(texto || 'Esse botão não faz nada agora.'); return api.resposta(`mover ${direcao}`, false, 'não faz nada agora'); };
    const queima = (antes, dur, chama, som) => transicao(antes, dur, (P, t) => { P[chama] = t < dur - 0.25 ? 1 : 0; P.tremor = P[chama] * 0.25; N.somNaCena(0, som, null, 400); }, x => x);
    function mover(direcao, texto) {
      const f = v.fase, antes = pose(), longa = direcao === 'frente', curta = direcao === 'tras';
      if (f === 3 && v.sub === 1 && (longa || curta)) {              // 4: as queimas do 3º estágio, até a velocidade de órbita
        v.vel += longa ? ORBITA.longa : ORBITA.curta;
        if (v.vel > ORBITA.alvo + ORBITA.folga) { v.vel = ORBITA.de; N.errar(`A queima passou do ponto: a órbita ficaria alta demais. O computador desfez tudo: a velocidade voltou a ${ORBITA.de} m/s.`); }
        else if (v.vel >= ORBITA.alvo - ORBITA.folga) { v.fase = 4; v.sub = 0; v.avanco = 0; N.cumprir(3); }
        queima(antes, longa ? 1.9 : 0.9, 'f3', longa ? 'foguete' : 'jato');
        return api.resposta(`mover ${direcao}`, true, `queima ${longa ? 'longa' : 'curta'}: ${v.vel} m/s`);
      }
      if (f === 4 && longa) {                     // 5: esperar a nave andar na órbita (um trecho, ou os do texto)
        const n = N.passosDoTexto(texto, 8);
        v.avanco += n;
        transicao(antes, 0.5 + 0.7 * n, null, x => x);
        return api.resposta(`mover ${direcao}`, true, `esperou ${n} ${n === 1 ? 'trecho' : 'trechos'} da órbita`);
      }
      if (f === 5 && v.sub === 1) {               // 6: os jatinhos levam a mira (a nave) para os lados, para cima e para baixo
        const d = { frente: [0, 1], tras: [0, -1], esquerda: [-1, 0], direita: [1, 0] }[direcao];
        if (Math.abs(v.mx + d[0]) > 5 || Math.abs(v.my + d[1]) > 4) return nada(direcao, 'A mira não vai mais para esse lado.');
        v.mx += d[0]; v.my += d[1];
        transicao(antes, 0.55, (P, t) => { N.somNaCena(0, 'jato', null, 400); });
        return api.resposta(`mover ${direcao}`, true, `mira: ${v.mx}, ${v.my}`);
      }
      if (f === 7 && (longa || curta)) {          // 8: as freadas, com o motor apontado para a frente (a nave de costas)
        if ((v.giro % 8 + 8) % 8 !== 4) { N.errar('O motor não acendeu: ele não está apontado para a frente. Para frear, a nave tem de estar de costas.'); return api.resposta(`mover ${direcao}`, false, 'nave de frente'); }
        v.vel -= longa ? FREIO.longa : FREIO.curta;
        if (v.vel < FREIO.alvo - FREIO.folga) { v.vel = FREIO.de; N.errar(`A freada passou do ponto: lenta assim, a nave cairia na Lua. O computador desfez tudo: a velocidade voltou a ${FREIO.de} m/s.`); }
        else if (v.vel <= FREIO.alvo + FREIO.folga) { v.fase = 8; v.sub = 0; N.cumprir(7); }
        queima(antes, longa ? 1.9 : 0.9, 'fsm', longa ? 'foguete' : 'jato');
        return api.resposta(`mover ${direcao}`, true, `freada ${longa ? 'longa' : 'curta'}: ${v.vel} m/s`);
      }
      if (f === 9) return descer(direcao, antes);
      return nada(direcao);
    }
    // 10: um passo da descida. W freia 5 m/s (gasta 2), Q ou E mantém (gasta 1), S solta (5 m/s mais depressa, não gasta);
    // depois o módulo desce 4 s na velocidade nova. Sem combustível para o que foi pedido, ele cai solto.
    function descer(direcao, antes) {
      let quer = direcao === 'frente' ? 'frear' : direcao === 'tras' ? 'soltar' : 'manter';
      const custo = { frear: 2, manter: 1, soltar: 0 }[quer];
      if (v.comb < custo) { quer = 'soltar'; N.avisar('Sem combustível para isso: o módulo caiu solto neste passo.'); } else v.comb -= custo;
      v.desce = Math.max(0, v.desce + (quer === 'frear' ? -5 : quer === 'soltar' ? 5 : 0));
      const desceu = v.desce * POUSO.passo, chegou = v.alt - desceu <= 0, chama = quer === 'frear' ? 1 : quer === 'manter' ? 0.5 : 0;
      if (!chegou) {
        v.alt -= desceu;
        transicao(antes, 1.5, (P, t) => { P.fdesc = chama; P.poeira = P.altLM < 45 ? chama * (1 - P.altLM / 45) : 0; N.somNaCena(0, chama ? 'foguete' : 'jato', null, 400); });
        return api.resposta(`mover ${direcao}`, true, `${quer}: ${v.alt} m, ${v.desce} m/s`);
      }
      if (v.desce > POUSO.toque) {                // bateu: a descida recomeça
        N.errar(`O módulo lunar bateu no chão a ${v.desce} m/s: mais que os ${POUSO.toque} m/s que as pernas aguentam. A descida recomeçou do alto.`);
        Object.assign(v, { alt: POUSO.alt, desce: POUSO.desce, comb: POUSO.comb });
        transicao(antes, 1.2, (P, t, f) => { P.altLM = f < 0.5 ? mistura(antes.altLM, 0, f * 2) : POUSO.alt; P.poeira = f < 0.5 ? 1 : 0; N.somNaCena(0.5, 'batida', null, 400); }, x => x);
        return api.resposta(`mover ${direcao}`, false, 'pouso duro');
      }
      v.alt = 0; v.fase = 10; N.cumprir(9);
      transicao(antes, 3.4, (P, t) => { P.altLM = mistura(antes.altLM, 0, suave(trecho(t, 0, 1.6))); P.fdesc = t < 1.5 ? 1 : 0; P.poeira = Math.min(trecho(t, 0, 0.6), 1 - trecho(t, 1.6, 3.4)); N.somNaCena(0, 'foguete', null, 400); N.somNaCena(1.6, 'encaixe', null, 400); }, x => x);
      return api.resposta(`mover ${direcao}`, true, 'pousou');
    }
    // A e D: giram a nave 45 graus (na acoplagem e na freada) ou viram a rota um passo (na correção do rumo).
    function virar(lado) {
      const f = v.fase, antes = pose(), sinal = lado === 'esquerda' ? 1 : -1;
      if ((f === 5 && v.sub === 1) || f === 7) {
        v.giro += sinal;
        transicao(antes, 0.9, (P, t) => { N.somNaCena(0, 'jato', null, 400); });
        return api.resposta(`virar ${lado}`, true, 'girou a nave');
      }
      if (f === 6) {
        if (Math.abs(v.desvio - sinal) > 6) { N.avisar('A rota não vira mais para esse lado.'); return api.resposta(`virar ${lado}`, false, 'no limite'); }
        v.desvio -= sinal;                        // (A leva a rota para a esquerda; D, para a direita)
        transicao(antes, 0.5, (P, t) => { N.somNaCena(0, 'jato', null, 400); });
        return api.resposta(`virar ${lado}`, true, 'virou a rota');
      }
      N.avisar('A nave não gira agora.');
      return api.resposta(`virar ${lado}`, false, 'não gira agora');
    }
    const botaoL = () => { N.avisar('Esse botão não faz nada na nave.'); return api.resposta('levantar', false, 'não faz nada'); };
    function usar() {
      const a = api.alvoAtual();
      api.esquecerAlvo();
      return a ? a.usar() : resp(false, 'nada ao alcance');
    }

    // ---------- o mostrador do computador de bordo ----------
    let desenhado = null;
    function desenharMostrador() {
      const chave = [v.fase, v.sub, v.vel, v.avanco, v.giro, v.mx, v.my, v.desvio, v.alt, v.desce, v.comb, contagem].join('|');
      if (chave === desenhado) return;
      desenhado = chave;
      const g = mostrador.getContext('2d'), l = mostrador.width, a = mostrador.height, VERDE = '#7dffb0', AMBAR = '#ffd24a', CLARO = '#e8fff2', VERMELHO = '#ff6b5e', AZUL = '#7fd8ff';
      const t = (texto, x, y, px, cor, alinha, larg) => N.escrever(g, texto, x, y, px, cor || CLARO, alinha, larg);
      g.fillStyle = '#06120c'; g.fillRect(0, 0, l, a);
      g.strokeStyle = '#1f4a33'; g.lineWidth = 4; g.strokeRect(4, 4, l - 8, a - 8);
      const f = v.fase, cabecalho = titulo => { t(titulo, 24, 34, 30, VERDE); g.fillStyle = '#1f4a33'; g.fillRect(20, 56, l - 40, 3); };
      const rodape = texto => { g.fillStyle = 'rgba(255, 210, 74, 0.13)'; g.fillRect(12, a - 62, l - 24, 50); t(texto, l / 2, a - 36, 30, AMBAR, 'center', l - 48); };
      const barra = (nome, x, y, cheio, situacao, cor) => {      // um tanque: o nome, a barra e a situação
        t(nome, x, y, 32, CLARO);
        g.strokeStyle = CLARO; g.lineWidth = 3; g.strokeRect(x + 250, y - 18, 330, 36);
        g.fillStyle = cor; g.fillRect(x + 254, y - 14, 322 * cheio, 28);
        t(situacao, x + 600, y, 32, cor);
      };
      const faixaDeVelocidade = (R, deMin, ateMax, freando) => {  // a régua da velocidade, com a faixa do alvo em verde
        const x0 = 60, x1 = l - 60, y = 218, X = vel => x0 + (x1 - x0) * (vel - deMin) / (ateMax - deMin);
        g.fillStyle = '#12301f'; g.fillRect(x0, y - 20, x1 - x0, 40);
        g.fillStyle = '#1f9e55'; g.fillRect(X(R.alvo - R.folga), y - 20, X(R.alvo + R.folga) - X(R.alvo - R.folga), 40);
        g.strokeStyle = CLARO; g.lineWidth = 3; g.strokeRect(x0, y - 20, x1 - x0, 40);
        for (let m = Math.ceil(deMin / 200) * 200; m <= ateMax; m += 200) { g.fillStyle = CLARO; g.fillRect(X(m) - 1, y + 20, 3, m % 400 ? 9 : 16); if (!(m % 400)) t(String(m), X(m), y + 52, 24, '#9cc7ae', 'center'); }
        g.fillStyle = AMBAR; g.beginPath(); g.moveTo(X(v.vel), y - 22); g.lineTo(X(v.vel) - 15, y - 50); g.lineTo(X(v.vel) + 15, y - 50); g.closePath(); g.fill();
        g.fillRect(X(v.vel) - 2, y - 22, 4, 44);
        t(`VELOCIDADE: ${v.vel} m/s`, 60, 96, 44, AMBAR);
        t(`ALVO: ${R.alvo} m/s`, l - 60, 86, 32, VERDE, 'right');
        t(`(vale de ${R.alvo - R.folga} a ${R.alvo + R.folga})`, l - 60, 122, 24, VERDE, 'right');
      };
      if (f === 0) {
        cabecalho('LANÇAMENTO');
        if (contagem) t(`T - ${contagem}`, l / 2, 190, 150, AMBAR, 'center');
        else { t('FOGUETE PRONTO NA MESA DE LANÇAMENTO', l / 2, 120, 40, CLARO, 'center', l - 60); barra('1º ESTÁGIO', 90, 190, 1, 'CHEIO', VERDE); barra('2º ESTÁGIO', 90, 240, 1, 'CHEIO', VERDE); barra('3º ESTÁGIO', 90, 290, 1, 'CHEIO', VERDE); }
        rodape('ESPACO aperta o botão do painel que está em destaque');
      } else if (f <= 2 || (f === 3 && v.sub === 0)) {
        cabecalho('SUBIDA');
        t(`ALTITUDE: ${[0, 60, 110, 170][f]} km`, 90, 104, 38, AMBAR);
        t(`TORRE DE ESCAPE: ${f >= 3 ? 'EJETADA' : 'PRESA'}`, l - 70, 104, 28, f >= 3 ? VERDE : CLARO, 'right');
        barra('1º ESTÁGIO', 90, 170, 0, f >= 2 ? 'SOLTO' : 'VAZIO', f >= 2 ? '#6f8f7d' : VERMELHO);
        barra('2º ESTÁGIO', 90, 226, f >= 3 ? 0 : f === 2 ? 0.55 : 1, f >= 3 ? 'VAZIO' : f === 2 ? 'QUEIMANDO' : 'CHEIO', f >= 3 ? VERMELHO : VERDE);
        barra('3º ESTÁGIO', 90, 282, 1, 'CHEIO', VERDE);
        rodape(f === 2 ? 'o 2º estágio está queimando: é hora de ejetar a torre de escape' : 'estágio vazio é peso morto: solte-o');
      } else if (f === 3) {
        cabecalho('3º ESTÁGIO · ENTRADA EM ÓRBITA');
        faixaDeVelocidade(ORBITA, 6000, 8400, false);
        rodape(`W queima longa: +${ORBITA.longa} m/s · S queima curta: +${ORBITA.curta} m/s`);
      } else if (f === 4) {
        cabecalho('ÓRBITA DA TERRA · PARTIDA PARA A LUA');
        const cx = 250, cy = 205, R = 112;
        g.fillStyle = '#2f6fd0'; g.beginPath(); g.arc(cx, cy, 62, 0, 7); g.fill();
        t('TERRA', cx, cy, 26, '#ffffff', 'center');
        g.strokeStyle = '#3d7f5c'; g.lineWidth = 4; g.setLineDash([10, 9]); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke(); g.setLineDash([]);
        for (let k = 0; k < 8; k++) { const q = k * G45; g.fillStyle = '#3d7f5c'; g.beginPath(); g.arc(cx + Math.sin(q) * R, cy - Math.cos(q) * R, 6, 0, 7); g.fill(); }
        const qn = v.avanco * G45, nx = cx + Math.sin(qn) * R, ny = cy - Math.cos(qn) * R;   // a nave: anda no sentido dos ponteiros do relógio
        g.save(); g.translate(nx, ny); g.rotate(qn + Math.PI / 2);
        g.fillStyle = AMBAR; g.beginPath(); g.moveTo(0, -20); g.lineTo(13, 14); g.lineTo(-13, 14); g.closePath(); g.fill(); g.restore();
        t('NAVE', nx + (Math.sin(qn) >= 0 ? 26 : -26), ny - 28 * Math.cos(qn), 24, AMBAR, Math.sin(qn) >= 0 ? 'left' : 'right');
        const ql = LUA_NA_ORBITA * G45, lx = cx + Math.sin(ql) * 196, ly = cy - Math.cos(ql) * 196;
        g.strokeStyle = '#d9dee2'; g.lineWidth = 5; g.beginPath(); g.moveTo(cx + Math.sin(ql) * 132, cy - Math.cos(ql) * 132); g.lineTo(lx - 30 * Math.sin(ql), ly + 30 * Math.cos(ql)); g.stroke();
        g.fillStyle = '#d9dee2'; g.beginPath(); g.arc(lx, ly, 22, 0, 7); g.fill();
        t('LUA', lx, ly + 44, 24, '#d9dee2', 'center');
        t('A nave dá voltas na Terra,', 520, 110, 30); t('no sentido dos ponteiros', 520, 148, 30); t('do relógio.', 520, 186, 30);
        t('Ligue o MOTOR quando ela', 520, 238, 30, VERDE); t('estiver no ponto da órbita', 520, 276, 30, VERDE); t('OPOSTO ao lado da Lua.', 520, 314, 30, VERDE);
        rodape('W espera a nave andar um trecho da órbita (ou os trechos do texto)');
      } else if (f === 5 && v.sub === 0) {
        cabecalho('A CAMINHO DA LUA');
        t('O 3º estágio cumpriu a parte dele.', l / 2, 118, 36, CLARO, 'center');
        t('O módulo lunar vem atrás da nave,', l / 2, 176, 36, CLARO, 'center'); t('dentro do adaptador do 3º estágio.', l / 2, 222, 36, CLARO, 'center');
        t('Solte a nave do 3º estágio para ir buscá-lo.', l / 2, 290, 34, VERDE, 'center', l - 60);
        rodape('ESPACO aperta o botão do painel que está em destaque');
      } else if (f === 5) {
        cabecalho('ACOPLAGEM COM O MÓDULO LUNAR');
        const deFrente = (v.giro % 8 + 8) % 8 === 4;
        // à esquerda: a nave vista de cima, e para onde o bico dela aponta; o módulo lunar fica atrás (embaixo, no desenho)
        const cx = 170, cy = 190;
        g.fillStyle = '#c9982a'; g.fillRect(cx - 26, cy + 84, 52, 40); t('MÓDULO LUNAR', cx, cy + 142, 22, '#c9982a', 'center');
        g.save(); g.translate(cx, cy); g.rotate(-v.giro * G45);
        g.fillStyle = CLARO; g.fillRect(-20, -8, 40, 50); g.beginPath(); g.moveTo(0, -52); g.lineTo(22, -8); g.lineTo(-22, -8); g.closePath(); g.fill(); g.restore();
        t('NAVE (o bico é a ponta)', cx, 86, 22, CLARO, 'center');
        // à direita: a mira (a cruz, que é a nave) e o alvo (o círculo, que é o módulo lunar)
        const mx0 = 640, my0 = 196, q = 30;
        if (deFrente) {
          g.strokeStyle = '#1f4a33'; g.lineWidth = 2;
          for (let k = -5; k <= 5; k++) { g.beginPath(); g.moveTo(mx0 + k * q, my0 - 4 * q); g.lineTo(mx0 + k * q, my0 + 4 * q); g.stroke(); }
          for (let k = -4; k <= 4; k++) { g.beginPath(); g.moveTo(mx0 - 5 * q, my0 + k * q); g.lineTo(mx0 + 5 * q, my0 + k * q); g.stroke(); }
          g.strokeStyle = VERDE; g.lineWidth = 6; g.beginPath(); g.arc(mx0, my0, 20, 0, 7); g.stroke(); g.beginPath(); g.arc(mx0, my0, 5, 0, 7); g.fillStyle = VERDE; g.fill();
          const px = mx0 + v.mx * q, py = my0 - v.my * q;
          g.strokeStyle = AMBAR; g.lineWidth = 7; g.beginPath(); g.moveTo(px - 24, py); g.lineTo(px + 24, py); g.moveTo(px, py - 24); g.lineTo(px, py + 24); g.stroke();
          const lados = (n, a1, a2) => n ? `${Math.abs(n)} ${n < 0 ? a1 : a2}` : '';
          const onde = [lados(v.mx, 'à esquerda', 'à direita'), lados(v.my, 'abaixo', 'acima')].filter(Boolean).join(' e ');
          t(onde ? `MIRA: ${onde} do alvo` : 'MIRA NO ALVO: pode ACOPLAR', mx0, 70 + 16, 28, onde ? AMBAR : VERDE, 'center', 560);
          rodape('W S Q E levam a mira (a cruz) para cima, para baixo e para os lados');
        } else {
          t('O módulo lunar está atrás da nave.', mx0, 150, 32, CLARO, 'center', 600);
          t('Vire a nave até o bico apontar para ele.', mx0, 200, 32, VERDE, 'center', 600);
          rodape('A e D giram a nave 45 graus de cada vez');
        }
      } else if (f === 6) {
        cabecalho('CORREÇÃO DO RUMO');
        const tx = 110, ty = 250, lx = 880, ly = 150;
        g.fillStyle = '#2f6fd0'; g.beginPath(); g.arc(tx, ty, 44, 0, 7); g.fill(); t('TERRA', tx, ty + 66, 24, '#9cc7ae', 'center');
        g.fillStyle = '#d9dee2'; g.beginPath(); g.arc(lx, ly, 30, 0, 7); g.fill(); t('LUA', lx, ly - 52, 24, '#d9dee2', 'center');
        // a rota: sai da Terra, passa pela nave e chega perto da Lua — à direita de quem viaja é embaixo, no desenho
        const fim = { x: lx + v.desvio * 9, y: ly + v.desvio * 30 }, meioX = 500, meioY = 150 + v.desvio * 8;
        g.strokeStyle = v.desvio ? AMBAR : VERDE; g.lineWidth = 5; g.setLineDash([14, 10]);
        g.beginPath(); g.moveTo(tx + 44, ty - 10); g.quadraticCurveTo(meioX, meioY - 40, fim.x, fim.y); g.stroke(); g.setLineDash([]);
        g.beginPath(); g.arc(fim.x, fim.y, 9, 0, 7); g.fillStyle = v.desvio ? AMBAR : VERDE; g.fill();
        g.fillStyle = CLARO; g.beginPath(); g.arc(430, 186 + v.desvio * 3, 10, 0, 7); g.fill(); t('NAVE', 430, 222 + v.desvio * 3, 22, CLARO, 'center');
        t(v.desvio ? `A ROTA PASSA ${Math.abs(v.desvio)} ${Math.abs(v.desvio) === 1 ? 'PASSO' : 'PASSOS'} À ${v.desvio > 0 ? 'DIREITA' : 'ESQUERDA'} DA LUA` : 'A ROTA PASSA PELA LUA: ligue o MOTOR', l / 2, 96, 32, v.desvio ? AMBAR : VERDE, 'center', l - 60);
        rodape('A vira a rota um passo para a esquerda · D, para a direita');
      } else if (f === 7) {
        cabecalho('CHEGADA À LUA · FREADA');
        const deCostas = (v.giro % 8 + 8) % 8 === 4;
        faixaDeVelocidade(FREIO, 1200, 2800, true);
        t(`MOTOR APONTADO PARA ${deCostas ? 'A FRENTE: pode frear' : 'TRÁS: vire a nave de costas (meia-volta)'}`, l / 2, 314, 28, deCostas ? VERDE : VERMELHO, 'center', l - 60);
        rodape(deCostas ? `W freada longa: -${FREIO.longa} m/s · S freada curta: -${FREIO.curta} m/s` : 'A e D giram a nave 45 graus de cada vez');
      } else if (f === 8) {
        cabecalho('ÓRBITA DA LUA · PREPARAR A DESCIDA');
        const linha = (y, texto, feito) => { t(feito ? '✓' : '○', 120, y, 44, feito ? VERDE : AMBAR, 'center'); t(texto, 170, y, 36, feito ? VERDE : CLARO); };
        linha(120, 'O robô no módulo lunar', v.sub >= 1);
        linha(186, 'O módulo lunar solto da nave', v.sub >= 2);
        linha(252, 'O trem de pouso aberto', false);
        rodape('nessa ordem: um botão do painel para cada linha');
      } else if (f === 9) {
        cabecalho('DESCIDA PARA A LUA');
        t('ALTITUDE', 60, 104, 26, '#9cc7ae'); t(`${v.alt} m`, 60, 156, 70, AMBAR);
        t('DESCENDO A', 400, 104, 26, '#9cc7ae'); t(`${v.desce} m/s`, 400, 156, 70, v.desce > POUSO.toque ? AMBAR : VERDE);
        t('COMBUSTÍVEL', 760, 104, 26, '#9cc7ae'); t(String(v.comb), 760, 156, 70, v.comb < 4 ? VERMELHO : AMBAR);
        t(`Cada botão é um passo: o módulo desce ${POUSO.passo} × a velocidade (agora, ${v.desce * POUSO.passo} m).`, l / 2, 226, 28, CLARO, 'center', l - 60);
        t(`Toque o chão a no máximo ${POUSO.toque} m/s.`, l / 2, 264, 28, VERDE, 'center');
        t('W frear: -5 m/s, gasta 2 · Q ou E manter: gasta 1 · S soltar: +5 m/s, não gasta', l / 2, 308, 26, AMBAR, 'center', l - 40);
        rodape('o que vale é a velocidade DEPOIS do botão');
      } else {
        cabecalho('NA LUA');
        t('O GAVIÃO POUSOU', l / 2, 170, 90, VERDE, 'center', l - 80);
        t('Motor desligado. Tudo certo a bordo.', l / 2, 270, 36, CLARO, 'center');
      }
      texturaDoMostrador.needsUpdate = true;
    }

    // ---------- quem olha ----------
    const q = new T.Quaternion(), p = new T.Vector3();
    function foco() {                              // o que quem vê de fora acompanha: o foguete, a nave ou o módulo lunar
      if (posta.rig === 'base') return frota.localToWorld(p.set(0, 19, 0));
      if (posta.noModulo >= 0.5) return modulo.getWorldPosition(p);
      return topo.localToWorld(p.set(0, posta.lm >= 0.5 && posta.lm < 1.5 ? 4 : 1.5, 0));
    }
    function deFora(vista) {
      api.raiz.updateMatrixWorld(true);
      const c = foco().clone(), longe = posta.rig === 'base' ? 62 : posta.rig === 'pouso' ? 16 : posta.noModulo >= 0.5 ? 15 : posta.lm >= 0.5 ? 20 : 30;
      const a = 0.7 + N.agora * 0.045, x = c.x + Math.sin(a) * longe, z = c.z + Math.cos(a) * longe, y = c.y + longe * (posta.rig === 'base' ? 0.12 : 0.28);
      Object.assign(vista, { posta: true, x, y: posta.rig === 'base' || posta.rig === 'pouso' ? Math.max(y, 2.5) : y, z });
      vista.yaw = Math.atan2(-(c.x - vista.x), -(c.z - vista.z));
      vista.pitch = Math.atan2(c.y - vista.y, Math.hypot(c.x - vista.x, c.z - vista.z));
      return vista;
    }

    return {
      tarefas, fecho: 'O módulo lunar Gavião pousou na Lua', marcasVivas: true,
      mover, virar, usar, botaoL, candidatos: () => botoes,
      posar() { aplicar(pose()); apertado = -1; contagem = 0; },
      viver(t) {
        for (const peca of [F.e1, F.e2, F.e3, F.nave, F.modulo]) if (peca.animar) peca.animar(t);
        terra.animar(t);
        B.viver(t);
        cabine.botoes.forEach((b, i) => { b.luz(i === apertado); b.afundar(i === apertado ? 1 : 0); });
        cabine.ponteiros[0].por([1, 0.72, 0.6, 0.5, 0.42, 0.36, 0.33, 0.31, 0.24, 0.24, 0.2][v.fase] - (v.fase === 9 ? 0.2 * (1 - v.comb / POUSO.comb) : 0));
        cabine.ponteiros[1].por(0.86);
        desenharMostrador();
        acertarRelogio();
      },
      chao: () => 0,
      luz: () => ({ x: 0, y: 60, z: 0, forca: 0 }),
      corpo() { api.robo.visible = false; },
      olhar(camera) {
        const noModulo = posta.noModulo >= 0.5, dono = noModulo ? modulo : topo;
        dono.updateWorldMatrix(true, false);
        camera.position.copy(dono.localToWorld(noModulo ? p.set(0, 2.3, -0.3) : p.set(0, 2.75, 0)));
        camera.quaternion.copy(dono.getWorldQuaternion(q)).multiply(noModulo ? OLHOS_DO_MODULO : OLHOS_DA_NAVE);
        if (posta.tremor > 0.01) { const s = 0.012 * posta.tremor; camera.position.x += Math.sin(N.agora * 71) * s; camera.position.y += Math.sin(N.agora * 93 + 1) * s; }
      },
      arrumarHUD() { },
      mostrar() { desenharMostrador(); },
      vivo: () => false,
      seguir(vista) { deFora(vista); return true; },
      verDeFora: () => deFora({}),
      cabeca: () => foco().clone(),
      textoDoBotao: (botao, texto) => botao === 'W' && v.fase === 4 && N.passosDoTexto(texto, 8) > 1 ? String(N.passosDoTexto(texto, 8)) : '',
      estado: v, base: B, lua: L,
    };
  };
})();

/* O espaço (desafio 10) — etapa 3: o rover na Lua, e a volta para a vila.
 *
 * O módulo lunar está pousado, com o robô dentro; quem anda é o rover "Tatu", e a iA vê pela câmera do
 * mastro dele (a frente do rover aparece embaixo, na imagem). São dez tarefas:
 *
 *   1 soltar o rover do módulo lunar;  2 abrir a antena, de frente para a Terra;  3 fincar a bandeira;
 *   4 instalar a estação científica;  5 coletar a rocha escura (há três, de cores diferentes: a iA escolhe
 *   pelo que vê);  6 coletar o solo laranja, na borda da cratera rasa;  7 achar gelo no fundo da cratera
 *   escura (um medidor de sinal sobe conforme o rover chega perto) e perfurar;  8 fotografar o módulo
 *   lunar com a Terra ao fundo (o lugar e o lado para onde o rover olha é que fazem a foto);  9 levar as
 *   amostras ao módulo;  10 afastar o rover, de frente para o módulo, e dar o sinal da decolagem.
 * Depois da décima o módulo decola (o rover fica e filma, como nas Apollo 15 a 17), a cápsula volta à
 * Terra e desce de paraquedas na praça da vila: é uma cena só, sem botões.
 *
 * O rover anda em passos de meio metro (até 20 de uma vez) e vira de 45 em 45 graus. O mapa do canto fica
 * com ele no meio, olhando para cima; o disco verde é o lugar da tarefa da vez. A Terra fica sempre ao norte.
 * Os erros: a antena e a foto de costas para a Terra, a rocha errada, o furo sem gelo, o sinal de perto.
 */
(() => {
  'use strict';
  const ETAPAS = window.espacoEtapas = window.espacoEtapas || {};
  // O lugar do pouso e o que há em volta (x para leste, z para sul; a Terra fica ao norte e o Sol, baixo, a leste).
  const LUA = ETAPAS.LUA = {
    sorte: 7, rumoDoModulo: 0, limite: 105,
    rasa: { x: 22, z: 46, raio: 12, fundo: 2.6 },          // a cratera rasa, com o solo laranja na borda norte
    escura: { x: -60, z: -46, raio: 24, fundo: 7 },        // a cratera escura, com o gelo no fundo
    gelo: { x: -66, z: -52 },
    bandeira: { x: -6, z: -7 }, estacao: { x: -30, z: 16 }, solo: { x: 22, z: 33.3 },
    pedras: { x: 36, z: -24 },
    rochas: [{ tipo: 'anortosito', cor: 'clara', x: 34.6, z: -25.2 }, { tipo: 'basalto', cor: 'escura', x: 37.4, z: -23.4 }, { tipo: 'brecha', cor: 'avermelhada', x: 36.6, z: -26.6 }],
    rover: { x: 2.9, z: 2.9, rumo: 5 },                    // onde o rover fica depois de solto: a sudeste do módulo (a baia dele é nessa quina), de costas para ele
    terra: { azimute: 0, elevacao: 0.27 },                 // a Terra no céu: ao norte, uns 15 graus acima do horizonte (mais alta, ficaria fora da imagem do rover)
  };
  LUA.crateras = [LUA.rasa, LUA.escura, { x: 70, z: 24, raio: 18, fundo: 4 }, { x: -28, z: 72, raio: 15, fundo: 3.4 }, { x: 58, z: -72, raio: 22, fundo: 5.5 }, { x: -84, z: 30, raio: 14, fundo: 3 }];
  LUA.limpos = [{ x: 0, z: 0, raio: 14 }, { x: LUA.bandeira.x, z: LUA.bandeira.z, raio: 3 }, { x: LUA.estacao.x, z: LUA.estacao.z, raio: 5 }, { x: LUA.pedras.x, z: LUA.pedras.z, raio: 6 }, { x: LUA.solo.x, z: LUA.solo.z, raio: 2.5 }, { x: LUA.gelo.x, z: LUA.gelo.z, raio: 4 }];

  // Monta o chão da Lua, o céu dela e o sol rasante em `N.api.grupo` (num grupo próprio). Serve ao pouso, no fim da
  // etapa 2, e à etapa 3.
  ETAPAS.montarLua = function (N) {
    const { api, T, E } = N, grupo = new T.Group(), L = { grupo };
    api.grupo.add(grupo);
    const terreno = E.terrenoLunar({ crateras: LUA.crateras, limpos: LUA.limpos, sorte: LUA.sorte });
    grupo.add(terreno.grupo);
    L.altura = terreno.altura; L.pedras = terreno.pedras; L.terreno = terreno;
    const ceu = E.estrelas(4200);
    ceu.brilho(0.55);
    grupo.add(ceu.grupo);
    const longe = 2300, t = LUA.terra, terra = L.terra = E.terra(125);
    terra.grupo.position.set(-Math.sin(t.azimute) * Math.cos(t.elevacao) * longe, Math.sin(t.elevacao) * longe, -Math.cos(t.azimute) * Math.cos(t.elevacao) * longe);
    terra.grupo.rotation.set(0.35, 1.9, 0);
    grupo.add(terra.grupo);
    const disco = E.sol(120);
    disco.grupo.position.set(3300, 820, 700);
    grupo.add(disco.grupo);
    // o Sol, uns 14 graus acima do horizonte, a leste: as sombras dele acompanham quem olha (ver focar)
    const sol = L.sol = new T.DirectionalLight(0xfff8ee, 2.15), DIRECAO = new T.Vector3(3300, 820, 700).normalize();
    sol.castShadow = true;
    sol.shadow.mapSize.set(4096, 4096);
    Object.assign(sol.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 10, far: 700 });
    sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.06;
    grupo.add(sol, sol.target);
    let fx = NaN, fz = NaN;
    L.focar = (x, z) => {
      const gx = Math.round(x / 6) * 6, gz = Math.round(z / 6) * 6;
      if (gx === fx && gz === fz) return false;
      fx = gx; fz = gz;
      sol.target.position.set(gx, 0, gz);
      sol.position.set(gx, 0, gz).addScaledVector(DIRECAO, 340);
      sol.target.updateMatrixWorld();
      return true;
    };
    L.focar(0, 0);
    L.viver = tempo => terra.animar(tempo);
    return L;
  };

  ETAPAS[3] = function (N) {
    const { api, T, E } = N, L = ETAPAS.montarLua(N), e = api.estado, { mistura, suave, trecho } = N;
    Object.assign(api.camera, { near: 0.1, far: 9000 }); api.camera.updateProjectionMatrix();
    Object.assign(api.voador, { near: 0.1, far: 9000 }); api.voador.updateProjectionMatrix();
    Object.assign(api.VOO, { x1: -260, x2: 260, y1: -4, y2: 200, z1: -260, z2: 260 });
    api.lampada.visible = false; api.lampada.castShadow = false;
    api.luzGeral.color.set(0x8090a8); api.luzGeral.groundColor.set(0x56524c); api.luzGeral.intensity = 0.13;
    api.cena.fog = null;
    api.vila.focarSol = (x, z) => L.focar(x, z);
    Object.assign(e, { x: LUA.rover.x, z: LUA.rover.z, rumo: LUA.rover.rumo });
    Object.assign(api.visual, { x: e.x, z: e.z, yaw: e.rumo * api.GIRO, chao: L.altura(e.x, e.z) });
    // ---------- o que há na Lua ----------
    const g = L.grupo, chaoEm = (x, z) => L.altura(x, z);
    const modulo = E.moduloLunar(), rover = E.rover(), bandeira = E.bandeira(), estacao = E.sismografo(), solo = E.soloLaranja(), gelo = E.gelo(), rastros = E.rastros(900, L.altura);
    modulo.grupo.position.set(0, chaoEm(0, 0), 0); modulo.grupo.rotation.y = LUA.rumoDoModulo; modulo.pernas(1);
    rover.bateria(true);
    const assentar = (m, lugar, alto) => { m.position.set(lugar.x, chaoEm(lugar.x, lugar.z) + (alto || 0), lugar.z); g.add(m); };
    g.add(modulo.grupo, rover.grupo, rastros.grupo);
    assentar(bandeira.grupo, LUA.bandeira); assentar(estacao.grupo, LUA.estacao); assentar(solo.grupo, LUA.solo, 0.01); assentar(gelo.grupo, LUA.gelo);
    const marcas = { bandeira: E.marcadorDeLocal(0x34e36a), estacao: E.marcadorDeLocal(0x34e36a) };
    assentar(marcas.bandeira.grupo, LUA.bandeira, 0.03); assentar(marcas.estacao.grupo, LUA.estacao, 0.03);
    const rochas = LUA.rochas.map(r => { const m = E.rochaDeAmostra(r.tipo); assentar(m.grupo, r, m.alt * 0.4); return Object.assign({ m }, r); });
    const farol = new T.SpotLight(0xfff4dc, 0, 26, 0.6, 0.5, 1.2);   // os faróis do rover: acendem sozinhos na sombra da cratera escura
    rover.grupo.add(farol, farol.target);
    farol.position.set(0, 0.8, -1.0); farol.target.position.set(0, 0.2, -7);
    // a volta: a cápsula com os paraquedas, a Terra de perto e a praça da vila
    const volta = new T.Group(), capsula = E.nave(), velames = E.paraquedas(), praca = E.vilaDaChegada(), terraDePerto = E.terra(600), estrelasDaVolta = E.estrelas(4200);
    api.grupo.add(volta);
    volta.add(praca.grupo, capsula.capsula, terraDePerto.grupo, estrelasDaVolta.grupo);
    capsula.capsula.add(velames.grupo);
    velames.grupo.position.y = 1.9;
    const solDaVolta = new T.DirectionalLight(0xfff2dc, 2.5);
    solDaVolta.position.set(60, 110, 80); solDaVolta.castShadow = true; solDaVolta.shadow.mapSize.set(2048, 2048);
    Object.assign(solDaVolta.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 20, far: 320 });
    volta.add(solDaVolta, solDaVolta.target);
    volta.visible = false;

    // ---------- o que o jogo sabe ----------
    const s = { solto: false, antena: false, bandeira: false, estacao: false, rocha: false, solo: false, gelo: false, foto: false, entregue: false, voltou: false, farois: false };
    const tarefas = [
      { texto: 'Soltar o rover do módulo lunar' },
      { texto: 'Abrir a antena, com a Terra bem à frente' },
      { texto: 'Fincar a bandeira da vila no lugar marcado' },
      { texto: 'Instalar a estação científica no lugar marcado' },
      { texto: 'Coletar a rocha escura do campo de pedras' },
      { texto: 'Coletar o solo laranja da borda da cratera rasa' },
      { texto: 'Achar gelo no fundo da cratera escura e perfurar' },
      { texto: 'Fotografar o módulo lunar com a Terra ao fundo' },
      { texto: 'Levar as amostras ao módulo lunar' },
      { texto: 'Afastar o rover, de frente para o módulo, e dar o sinal' },
    ];
    const resp = (ok, mensagem) => api.resposta('pegar', ok, mensagem);
    const amostras = () => (s.rocha ? 1 : 0) + (s.solo ? 1 : 0) + (s.gelo ? 1 : 0);
    const ALCANCE = 2.7;                           // até onde o braço do rover chega, a partir do meio dele
    const ateOModulo = () => Math.hypot(e.x, e.z);
    // O ângulo entre o lado para onde o rover olha e o lugar (x, z): 0 = bem à frente.
    const desvioPara = (x, z) => { const v = N.frente(), dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz) || 1; return Math.acos(Math.max(-1, Math.min(1, (dx * v.fx + dz * v.fz) / d))); };
    const deFrenteParaATerra = () => ((e.rumo % 8) + 8) % 8 === 0;
    const sinalDoGelo = () => s.gelo ? 0 : Math.max(0, Math.min(8, 8 - Math.ceil(Math.max(0, Math.hypot(e.x - LUA.gelo.x, e.z - LUA.gelo.z) - 2.5) / 5)));
    const naCrateraEscura = () => Math.hypot(e.x - LUA.escura.x, e.z - LUA.escura.z) < LUA.escura.raio * 0.85;

    // ---------- os alvos ----------
    // As ferramentas do rover (a antena, a câmera, a broca, o sinal) valem em qualquer lugar: o número delas aparece embaixo,
    // em cima da frente do rover. O resto é o que está ao alcance do braço.
    const naFrente = lado => () => rover.grupo.localToWorld(new T.Vector3(lado * 0.42, 0.72, -1.25));
    const mexerOBraco = (dur, som) => N.encenar(dur, t => { rover.braco.por(Math.sin(Math.PI * Math.min(1, t / dur)), 0.6); N.somNaCena(0.3, som || 'pegar'); });
    const trava = { nome: 'trava do rover', x: 0, z: 0, contorno: { visible: false }, ponto: () => new T.Vector3(e.x, chaoEm(e.x, e.z) + 0.5, e.z), acao: 'soltar o rover do módulo lunar',
      usar() {
        s.solto = true; N.cumprir(0);
        const baia = modulo.baia.getWorldPosition(new T.Vector3()), y = chaoEm(e.x, e.z), rumo = e.rumo * api.GIRO, preso = rumo - Math.PI, NA_BAIA = ETAPAS.BASE_NA_BAIA;
        N.encenar(5.2, t => {
          // desce da baia, afasta-se, desdobra e dá meia-volta (preso, ele viaja de frente para o módulo)
          const desce = suave(trecho(t, 0.3, 2.6)), abre = suave(trecho(t, 1.6, 4.2)), vira = suave(trecho(t, 3.2, 5.2));
          g.add(rover.grupo);
          rover.dobrar(1 - abre);
          rover.grupo.scale.setScalar(mistura(NA_BAIA.escala, 1, abre));
          rover.grupo.position.set(mistura(baia.x, e.x, desce), mistura(baia.y + NA_BAIA.y, y, desce), mistura(baia.z, e.z, desce));
          rover.grupo.rotation.set(0, mistura(preso, rumo, vira), 0);
          N.somNaCena(0.2, 'estalo', null, 60); N.somNaCena(1.4, 'guindaste', null, 60); N.somNaCena(4.3, 'encaixe', null, 60);
        });
        return resp(true, 'soltou o rover');
      } };
    const ferramentas = [
      { nome: 'antena', vale: () => !s.antena, ponto: naFrente(-1), acao: 'abrir a antena e apontá-la para a Terra',
        usar() {
          if (!deFrenteParaATerra()) { N.errar('A antena abriu e não achou a Terra: ela tem de estar bem à frente do rover. A antena fechou de novo.'); return resp(false, 'de costas para a Terra'); }
          s.antena = true; N.cumprir(1);
          N.encenar(2.2, t => { rover.antena.abrir(suave(t / 1.4)); N.somNaCena(0.1, 'guindaste', null, 60); N.somNaCena(1.5, 'sino', null, 60); });
          return resp(true, 'abriu a antena');
        } },
      { nome: 'câmera', vale: () => !s.foto, ponto: naFrente(1), acao: 'tirar uma foto do que está à frente',
        usar() {
          const d = ateOModulo(), semModulo = desvioPara(0, 0) > 0.44 || d > 45;
          if (!deFrenteParaATerra()) { N.errar(semModulo ? 'A foto saiu sem a Terra e sem o módulo lunar.' : 'A foto saiu sem a Terra: ela não estava à frente do rover.'); return resp(false, 'sem a Terra'); }
          if (semModulo) { N.errar('A foto saiu com a Terra, mas sem o módulo lunar: ele não estava à frente do rover.'); return resp(false, 'sem o módulo'); }
          if (d < 8) { N.errar('A foto saiu cortada: de tão perto, o módulo lunar não coube com a Terra. Afaste o rover.'); return resp(false, 'perto demais'); }
          s.foto = true; N.cumprir(7);
          N.encenar(1.2, t => { clarao = 1 - trecho(t, 0.05, 0.9); N.somNaCena(0, 'foto', null, 60); });
          return resp(true, 'tirou a foto');
        } },
      { nome: 'broca', vale: () => !s.gelo && naCrateraEscura(), ponto: naFrente(0), acao: 'perfurar o chão aqui',
        usar() {
          const sinal = sinalDoGelo();
          mexerOBraco(2.4, 'broca');
          if (sinal < 8) { N.errar(`A broca não achou gelo aqui. Sinal do gelo: ${sinal} de 8.`); return resp(false, 'sem gelo'); }
          s.gelo = true; N.cumprir(6);
          return resp(true, 'perfurou e achou gelo');
        } },
      { nome: 'sinal', vale: () => s.entregue, ponto: naFrente(0), acao: 'dar o sinal da decolagem',
        usar() {
          if (ateOModulo() < 12) { N.errar('O robô não decolou: o rover está perto demais, e o jato do motor o derrubaria. Afaste-o a pelo menos 12 metros.'); return resp(false, 'perto demais'); }
          if (desvioPara(0, 0) > 0.44) { N.errar('O robô não decolou: a câmera do rover tem de filmar a decolagem. Vire o rover de frente para o módulo lunar.'); return resp(false, 'sem filmar'); }
          s.voltou = true; N.cumprir(9);
          cenaDaVolta();
          return resp(true, 'deu o sinal: o módulo lunar decolou — venceu');
        } },
    ];
    for (const f of ferramentas) { f.x = 0; f.z = 0; f.contorno = { visible: false }; }
    const lugares = [
      { nome: 'lugar da bandeira', x: LUA.bandeira.x, z: LUA.bandeira.z, vale: () => !s.bandeira, acao: 'fincar a bandeira',
        usar() { s.bandeira = true; N.cumprir(2); mexerOBraco(1.8, 'encaixe'); return resp(true, 'fincou a bandeira'); } },
      { nome: 'lugar da estação', x: LUA.estacao.x, z: LUA.estacao.z, vale: () => !s.estacao, acao: 'instalar a estação científica',
        usar() { s.estacao = true; N.cumprir(3); N.encenar(2.6, t => { rover.braco.por(Math.sin(Math.PI * Math.min(1, t / 1.6)), 0.6); estacao.abrir(suave(trecho(t, 1.2, 2.6))); N.somNaCena(0.6, 'encaixe'); N.somNaCena(1.4, 'guindaste', null, 60); }); return resp(true, 'instalou a estação científica'); } },
      { nome: 'solo laranja', x: LUA.solo.x, z: LUA.solo.z, vale: () => !s.solo, acao: 'coletar o solo',
        usar() { s.solo = true; N.cumprir(5); mexerOBraco(1.8); return resp(true, 'coletou o solo laranja'); } },
      { nome: 'módulo lunar', x: 0, z: 0, alcance: 5.2, alto: 1.7, vale: () => !s.entregue, acao: () => amostras() < 3 ? `entregar as amostras (há ${amostras()} de 3)` : 'entregar as amostras',
        usar() {
          if (amostras() < 3) { N.avisar(`A caixa de amostras ainda não está completa: há ${amostras()} de 3 (a rocha escura, o solo laranja e o gelo).`); return resp(false, 'faltam amostras'); }
          s.entregue = true; N.cumprir(8); mexerOBraco(2.2, 'encaixe');
          return resp(true, 'entregou as amostras');
        } },
      ...rochas.map(r => ({ nome: 'rocha', x: r.x, z: r.z, alto: 0.5, vale: () => !s.rocha, acao: 'pegar a rocha', rocha: r,
        usar() {
          mexerOBraco(1.8);
          if (r.tipo !== 'basalto') { N.errar(`O analisador recusou a rocha: ela é ${r.cor}, e a missão pede a escura. O braço a devolveu ao chão.`); return resp(false, 'rocha errada'); }
          s.rocha = true; N.cumprir(4);
          return resp(true, 'pegou a rocha escura');
        } })),
    ];
    for (const a of lugares) { a.ponto = () => new T.Vector3(a.x, chaoEm(a.x, a.z) + (a.alto || 0.9), a.z); a.contorno = { visible: false }; }
    // a borda de destaque do alvo da vez: um aro azul-claro no chão, em volta dele
    const aroComum = new T.RingGeometry(0.5, 0.58, 40), aroFino = new T.RingGeometry(2.72, 2.84, 72);   // (o do módulo lunar é grande e fino, em volta das sapatas)
    const aro = { grupo: new T.Mesh(aroComum, api.luminoso({ color: 0x00e5ff, side: T.DoubleSide, depthTest: false })) };
    aro.grupo.rotation.x = -Math.PI / 2; aro.grupo.renderOrder = 900; aro.grupo.userData.semSombra = true;
    g.add(aro.grupo);
    function candidatos() {
      if (!s.solto) return [trava];
      if (s.voltou) return [];
      const perto = lugares.filter(a => a.vale() && N.aoAlcance(a, a.alcance || ALCANCE)).sort((a, b) => N.centralidade(b) - N.centralidade(a));
      return [...perto, ...ferramentas.filter(f => f.vale())].slice(0, 9);
    }
    function usar() {
      const a = api.alvoAtual();
      api.esquecerAlvo();
      return a ? a.usar() : resp(false, 'nada ao alcance');
    }

    // ---------- andar ----------
    const RAIO = 0.9;
    function barra(x, z) {
      if (Math.abs(x) > LUA.limite || Math.abs(z) > LUA.limite) return 'o fim do alcance do rádio';
      if (Math.hypot(x, z) < 2.7 + RAIO) return 'o módulo lunar';
      for (const p of L.pedras) if (Math.hypot(x - p.x, z - p.z) < p.r + RAIO) return 'uma pedra';
      if (s.bandeira && Math.hypot(x - LUA.bandeira.x, z - LUA.bandeira.z) < 0.3 + RAIO) return 'a bandeira';
      if (s.estacao && Math.hypot(x - LUA.estacao.x, z - LUA.estacao.z) < 0.8 + RAIO) return 'a estação científica';
      return '';
    }
    const NOTAS = { andou: 'rodou', barrado: 'rodouBarrado', parado: 'rodaBarrada' };
    function mover(direcao, texto) {
      if (!s.solto) { N.avisar('O rover ainda está preso ao módulo lunar.'); return api.resposta(`mover ${direcao}`, false, 'rover preso'); }
      if (direcao === 'esquerda' || direcao === 'direita') { N.avisar('O rover não anda de lado: vire (A ou D) e ande para a frente.'); return api.resposta(`mover ${direcao}`, false, 'o rover não anda de lado'); }
      const saida = N.andar(direcao, texto, { passo: api.PASSO, maximo: 20, velocidade: 3.6, barra, notas: NOTAS,
        aoAndar(x0, z0, x1, z1) {
          const d = Math.hypot(x1 - x0, z1 - z0), rumo = Math.atan2(-(x1 - x0), -(z1 - z0)) + (direcao === 'tras' ? Math.PI : 0);
          for (let k = 0.25; k < d; k += 0.5) rastros.marcar(mistura(x0, x1, k / d), mistura(z0, z1, k / d), rumo);
          rodado.de = rodado.ate; rodado.ate += direcao === "tras" ? -d : d; rodado.cena = N.cena;
          if (!api.depressa()) api.som.efeito('motor', api.visual, 40);
        } });
      if (!s.gelo && (N.daVez() === 6 || sinalDoGelo() > 0)) N.avisar(`Sinal do gelo: ${sinalDoGelo()} de 8.`);
      return saida;
    }
    const rodado = { de: 0, ate: 0, posto: 0, cena: null };   // (quanto as rodas já giraram, para elas rodarem com o caminho)
    function virar(lado) {
      if (!s.solto) { N.avisar('O rover ainda está preso ao módulo lunar.'); return api.resposta(`virar ${lado}`, false, 'rover preso'); }
      return N.virar(lado);
    }
    function botaoL() {
      s.farois = !s.farois;
      return api.resposta('levantar', true, s.farois ? 'faróis ligados' : 'faróis desligados');
    }

    // ---------- a volta para a vila ----------
    // Uma cena só, em quatro tomadas: a decolagem vista pelo rover; a cápsula chegando à Terra; os paraquedas sobre a
    // praça; e o robô de volta, recebido com festa. A última é a que fica.
    const TOMADAS = [0, 6, 10.5, 16, 21];           // a hora em que cada tomada começa, e o fim
    let tomada = 0, clarao = 0;                    // (tomada: 0 = a Lua; 1 a 3 = as da volta; clarao: o da foto)
    const PRACA = { x: 0, y: -600, z: 0 };         // a praça fica longe da Lua, debaixo dela: só aparece na tomada dela
    volta.position.set(PRACA.x, PRACA.y, PRACA.z);
    function porAVolta(q, t) {
      // q: a tomada; t: os segundos desde que ela começou
      tomada = q;
      L.grupo.visible = q === 0;
      volta.visible = q > 0;
      praca.grupo.visible = q >= 2; terraDePerto.grupo.visible = estrelasDaVolta.grupo.visible = q === 1;
      solDaVolta.visible = q > 0;
      api.luzGeral.intensity = q >= 2 ? 0.95 : 0.13;
      if (q >= 2) { api.luzGeral.color.set(0xcfe6ff); api.luzGeral.groundColor.set(0x8a8468); } else { api.luzGeral.color.set(0x8090a8); api.luzGeral.groundColor.set(0x56524c); }
      if (q === 1) {                               // a cápsula, de escudo para a frente, com a Terra enchendo o céu
        terraDePerto.grupo.position.set(0, -760, -420); terraDePerto.grupo.rotation.set(0.5, 3.4 + t * 0.01, 0);
        capsula.capsula.position.set(mistura(18, -2, t / 4.5), mistura(60, 52, t / 4.5), mistura(30, 2, t / 4.5));
        capsula.capsula.rotation.set(2.3, 0.4, 0.2);
        velames.abrir(0); velames.grupo.visible = false;
      } else if (q >= 2) {                         // a descida de paraquedas e o pouso no meio da praça
        const desce = q === 2 ? suave(trecho(t, 0, 5.5)) : 1, y = mistura(46, 0.55, desce);
        capsula.capsula.position.set(0, y, 1.2);
        capsula.capsula.rotation.set(0, 0.6, q === 2 ? Math.sin(t * 1.3) * 0.06 * (1 - desce) : 0);
        velames.grupo.visible = q === 2 || t < 2.4;   // (no chão eles murcham, caem para o lado e somem)
        velames.abrir(q === 2 ? suave(trecho(t, 0, 1.6)) : mistura(1, 0.12, suave(trecho(t, 0, 2.2))));
        velames.grupo.rotation.z = q === 3 ? suave(trecho(t, 0, 2.5)) * 1.25 : 0;      // no chão, os velames murcham e caem para o lado
      }
    }
    function cenaDaVolta() {
      const subida = modulo.subida, y0 = subida.position.y;
      N.encenar(TOMADAS[4], t => {
        if (t < TOMADAS[1]) {                      // a decolagem: o estágio de subida vai embora, e o de descida fica
          porAVolta(0, t);
          const sobe = trecho(t, 0.8, 6);
          subida.position.y = y0 + 90 * sobe * sobe;
          modulo.chamaSubida.visible = t > 0.8;
          N.somNaCena(0.8, 'foguete', { x: 0, z: 0 }, 120);
        } else {
          subida.visible = false; modulo.chamaSubida.visible = false;
          const q = t < TOMADAS[2] ? 1 : t < TOMADAS[3] ? 2 : 3;
          porAVolta(q, t - TOMADAS[q]);
          N.somNaCena(TOMADAS[1] + 0.2, 'foguete', null, 9000); N.somNaCena(TOMADAS[2] + 0.3, 'abrir', null, 9000); N.somNaCena(TOMADAS[3], 'encaixe', null, 9000); N.somNaCena(TOMADAS[3] + 0.6, 'vitoria', null, 9000);
        }
      });
    }

    // ---------- pôr tudo no lugar ----------
    const eixoX = new T.Vector3(1, 0, 0), qInclinada = new T.Quaternion(), qRumo = new T.Quaternion(), cima = new T.Vector3(0, 1, 0);
    function posar() {
      const vis = api.visual;
      modulo.subida.visible = !s.voltou; modulo.chamaSubida.visible = false;
      if (!s.voltou) modulo.subida.position.y = alturaDaSubida;
      bandeira.grupo.visible = s.bandeira; estacao.grupo.visible = s.estacao; estacao.abrir(s.estacao ? 1 : 0);
      marcas.bandeira.grupo.visible = !s.bandeira; marcas.estacao.grupo.visible = !s.estacao;
      solo.grupo.visible = true; gelo.grupo.visible = true;
      for (const r of rochas) r.m.grupo.visible = !(s.rocha && r.tipo === 'basalto');
      rover.antena.abrir(s.antena ? 1 : 0);
      if (s.antena) rover.antena.apontar(-vis.yaw, LUA.terra.elevacao);   // (a antena continua virada para a Terra, que fica ao norte, para onde quer que o rover vire)
      rover.braco.por(0, 0);
      const acesos = s.solto && (s.farois || naCrateraEscura());
      rover.farois(acesos); farol.intensity = acesos ? 140 : 0;
      if (!s.solto) {                              // preso à baía do módulo lunar, dobrado
        modulo.baia.add(rover.grupo); rover.grupo.position.set(0, ETAPAS.BASE_NA_BAIA.y, 0); rover.grupo.rotation.set(0, 0, 0); rover.grupo.scale.setScalar(ETAPAS.BASE_NA_BAIA.escala); rover.dobrar(1);
      } else {                                     // no chão: na altura e na inclinação do terreno debaixo dele
        g.add(rover.grupo);
        rover.dobrar(0);
        rover.grupo.scale.setScalar(1);
        const y = chaoEm(vis.x, vis.z), fx = -Math.sin(vis.yaw), fz = -Math.cos(vis.yaw);
        const sobe = Math.atan2(chaoEm(vis.x + fx * 0.9, vis.z + fz * 0.9) - chaoEm(vis.x - fx * 0.9, vis.z - fz * 0.9), 1.8);
        const tomba = Math.atan2(chaoEm(vis.x - fz * 0.6, vis.z + fx * 0.6) - chaoEm(vis.x + fz * 0.6, vis.z - fx * 0.6), 1.2);
        rover.grupo.position.set(vis.x, y, vis.z);
        qRumo.setFromAxisAngle(cima, vis.yaw);
        qInclinada.setFromEuler(new T.Euler(sobe, 0, -tomba));
        rover.grupo.quaternion.copy(qRumo).multiply(qInclinada);
        const feito = rodado.de + (rodado.ate - rodado.de) * (N.cena && N.cena === rodado.cena ? Math.min(1, N.cena.t / N.cena.dur) : 1);   // (as rodas giram junto com a caminhada que se vê)
        rover.girarRodas(feito - rodado.posto); rodado.posto = feito;
      }
      clarao = 0;
      if (s.voltou) porAVolta(3, 99); else if (tomada) porAVolta(0, 0);
      // a borda do alvo da vez: um aro no chão, debaixo dele
      const alvo = s.solto && !s.voltou ? api.alvoAtual() : null, noChao = alvo && lugares.includes(alvo);
      aro.grupo.visible = !!noChao;
      if (noChao) { aro.grupo.position.set(alvo.x, chaoEm(alvo.x, alvo.z) + 0.05, alvo.z); const grande = alvo.nome === "módulo lunar"; aro.grupo.geometry = grande ? aroFino : aroComum; aro.grupo.scale.setScalar(grande ? 1 : alvo.nome === "rocha" ? 0.8 : 1.6); }
    }
    const alturaDaSubida = modulo.subida.position.y;

    // ---------- por cima da imagem: o mapa, o painel do rover e o clarão da foto ----------
    const mapa = N.painel(512, 512), painel = N.painel(760, 96), flash = N.painel(8, 8);
    flash.desenhar('branco', (c, l, a) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, l, a); });
    const LUGAR_DA_TAREFA = [null, null, LUA.bandeira, LUA.estacao, LUA.pedras, LUA.rasa, LUA.escura, null, { x: 0, z: 0 }, null];
    function desenharMapa() {
      const v = N.frente(), ALCANCE_DO_MAPA = 60, i = N.daVez(), destino = s.voltou ? null : LUGAR_DA_TAREFA[i];
      mapa.malha.visible = !s.voltou;
      mapa.desenhar([e.x.toFixed(2), e.z.toFixed(2), e.rumo, i, s.bandeira, s.estacao, s.rocha, s.solto].join('|'), (c, Lado) => {
        const meio = Lado / 2, raio = meio - 8, escala = (raio - 20) / ALCANCE_DO_MAPA;
        const lugar = (x, z) => { const dx = x - e.x, dz = z - e.z; return [meio + (-dx * v.fz + dz * v.fx) * escala, meio - (dx * v.fx + dz * v.fz) * escala]; };
        const naBeirada = (px, py, folga) => { const d = Math.hypot(px - meio, py - meio), teto = raio - folga; return d > teto ? [meio + (px - meio) * teto / d, meio + (py - meio) * teto / d, true] : [px, py, false]; };
        c.save();
        c.beginPath(); c.arc(meio, meio, raio, 0, 7); c.fillStyle = 'rgba(14, 16, 20, 0.9)'; c.fill(); c.clip();
        for (const k of LUA.crateras) {            // as crateras: aros (a escura, cheia de sombra)
          const [px, py] = lugar(k.x, k.z);
          c.beginPath(); c.arc(px, py, k.raio * escala, 0, 7);
          c.fillStyle = k === LUA.escura ? 'rgba(0, 0, 0, 0.85)' : 'rgba(150, 150, 146, 0.25)'; c.fill();
          c.strokeStyle = '#b9b9b4'; c.lineWidth = 3; c.stroke();
        }
        c.fillStyle = '#8f8f8a'; for (const p of L.pedras) { const [px, py] = lugar(p.x, p.z); c.beginPath(); c.arc(px, py, Math.max(2.5, p.r * escala), 0, 7); c.fill(); }
        // o módulo lunar: um losango dourado
        { const [px, py] = naBeirada(...lugar(0, 0), 16); c.save(); c.translate(px, py); c.rotate(Math.PI / 4); c.fillStyle = '#c9982a'; c.fillRect(-11, -11, 22, 22); c.strokeStyle = '#0a0e12'; c.lineWidth = 3; c.strokeRect(-11, -11, 22, 22); c.restore(); }
        if (destino) {                             // o lugar da tarefa da vez: o disco verde (na beirada, se está longe)
          const [px, py] = naBeirada(...lugar(destino.x, destino.z), 20);
          c.beginPath(); c.arc(px, py, 15, 0, 7); c.fillStyle = '#34e36a'; c.fill(); c.strokeStyle = '#0a0e12'; c.lineWidth = 4; c.stroke();
        }
        c.restore();
        c.beginPath(); c.arc(meio, meio, raio, 0, 7); c.strokeStyle = '#ffd24a'; c.lineWidth = 5; c.stroke();
        // a Terra: um disco azul na beirada, do lado em que ela está no céu (o norte)
        { const [px, py] = naBeirada(...lugar(e.x, e.z - 1000), 2); c.beginPath(); c.arc(px, py, 17, 0, 7); c.fillStyle = '#2f7de0'; c.fill(); c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.stroke(); N.escrever(c, 'T', px, py + 1, 22, '#ffffff', 'center'); }
        // o rover: a seta do meio
        c.beginPath(); c.moveTo(meio, meio - 20); c.lineTo(meio + 13, meio + 14); c.lineTo(meio, meio + 6); c.lineTo(meio - 13, meio + 14); c.closePath();
        c.fillStyle = '#00e5ff'; c.fill(); c.strokeStyle = '#0a0e12'; c.lineWidth = 3; c.stroke();
      });
    }
    function desenharPainel() {
      const sinal = sinalDoGelo(), mostraSinal = !s.gelo && s.solto && (N.daVez() === 6 || sinal > 0);
      painel.malha.visible = s.solto && !s.voltou;
      painel.desenhar([amostras(), mostraSinal ? sinal : -1, s.entregue].join('|'), (c, l, a) => {
        N.caixa(c, 3, 3, l - 6, a - 6, 20, 'rgba(10, 14, 18, 0.84)', '#00e5ff', 4);
        N.escrever(c, s.entregue ? 'AMOSTRAS: entregues' : `AMOSTRAS: ${amostras()} de 3`, 24, a / 2 + 2, 34, '#ffffff');
        if (!mostraSinal) return;
        N.escrever(c, 'GELO', 356, a / 2 + 2, 34, '#9eeaf5');
        for (let k = 0; k < 8; k++) { c.fillStyle = k < sinal ? '#7fd8ff' : 'rgba(255, 255, 255, 0.16)'; c.fillRect(456 + k * 30, 26, 22, a - 52); }
        N.escrever(c, `${sinal}/8`, l - 22, a / 2 + 2, 34, '#ffffff', 'right');
      });
    }

    const q = new T.Quaternion(), olhoDoRover = new T.Vector3(), paraBaixo = new T.Quaternion().setFromAxisAngle(eixoX, -0.14);
    return {
      tarefas, fecho: 'O robô voltou para a vila: missão cumprida!', marcasVivas: true,
      mover, virar, usar, botaoL, candidatos, posar,
      viver(t) { L.viver(t); marcas.bandeira.animar(t); marcas.estacao.animar(t); if (modulo.animar) modulo.animar(t); if (tomada >= 2) praca.animar(t); if (tomada === 1) terraDePerto.animar(t); },
      chao: (x, z) => s.voltou ? 0 : L.altura(x, z),
      luz: () => ({ x: 0, y: 60, z: 0, forca: 0 }),
      corpoAVista: () => tomada === 3,
      // O robô fica dentro do módulo lunar; só aparece na praça, na última tomada, de braços para o alto.
      corpo() {
        api.robo.visible = tomada === 3;
        if (tomada !== 3) return;
        api.robo.position.set(PRACA.x - 1.3, PRACA.y + 0.04, PRACA.z + 1.6);
        api.robo.rotation.set(0, Math.PI, 0);
        api.bracoDireito.rotation.x = 2.7; api.eu.ombroE.rotation.x = 2.7;
      },
      olhar(camera) {
        if (tomada === 1) { camera.position.set(PRACA.x + 6, PRACA.y + 58, PRACA.z + 16); camera.lookAt(capsula.capsula.getWorldPosition(olhoDoRover)); return; }
        if (tomada === 2) { camera.position.set(PRACA.x + 7, PRACA.y + 2.2, PRACA.z + 15); camera.lookAt(PRACA.x, PRACA.y + mistura(30, 3, suave(Math.min(1, (N.cena ? N.cena.t - TOMADAS[2] : 99) / 5.5))), PRACA.z); return; }
        if (tomada === 3) { camera.position.set(PRACA.x + 2.2, PRACA.y + 1.5, PRACA.z + 7.2); camera.lookAt(PRACA.x - 0.4, PRACA.y + 1.25, PRACA.z); return; }
        if (!s.solto && !N.cena) {                 // preso ao módulo: a câmera do rover olha para fora, por cima da baía
          camera.position.set(1.5, chaoEm(0, 0) + 1.9, 1.5);
          camera.rotation.set(-0.12, e.rumo * api.GIRO, 0);
          return;
        }
        rover.grupo.updateWorldMatrix(true, true);
        camera.position.copy(rover.olho.getWorldPosition(olhoDoRover));
        camera.quaternion.copy(rover.grupo.getWorldQuaternion(q)).multiply(paraBaixo);
      },
      arrumarHUD(mh, aspecto) {
        const lado = Math.min(0.72, 0.8 * aspecto), alt = 0.2;
        mapa.por(-aspecto + 0.02 + lado / 2, -0.97 + lado / 2, lado, mh);
        painel.por(aspecto - 0.02 - alt * 760 / 96 / 2, -0.97 + alt / 2, alt, mh);   // (no canto de baixo, à direita: no meio fica a frente do rover)
        flash.malha.scale.set(2.2 * mh * aspecto, 2.2 * mh, 1); flash.malha.position.set(0, 0, -1);
      },
      mostrar() { desenharMapa(); desenharPainel(); flash.malha.visible = clarao > 0.02; flash.malha.material.opacity = clarao; },
      vivo: () => false,
      seguir(vista) {
        if (!tomada) return false;                 // (na Lua, a câmera de fora vai atrás do rover, como atrás do robô)
        Object.assign(vista, { posta: true, x: PRACA.x + 9, y: PRACA.y + (tomada === 1 ? 62 : 5), z: PRACA.z + (tomada === 1 ? 22 : 13) });
        const alvo = tomada === 1 ? capsula.capsula.getWorldPosition(olhoDoRover) : olhoDoRover.set(PRACA.x, PRACA.y + 1.5, PRACA.z);
        vista.yaw = Math.atan2(-(alvo.x - vista.x), -(alvo.z - vista.z));
        vista.pitch = Math.atan2(alvo.y - vista.y, Math.hypot(alvo.x - vista.x, alvo.z - vista.z));
        return true;
      },
      verDeFora() {
        const a = e.rumo * api.GIRO, x = e.x + Math.sin(a) * 6 + Math.cos(a) * 2.5, z = e.z + Math.cos(a) * 6 - Math.sin(a) * 2.5, y = chaoEm(e.x, e.z) + 3;
        return { x, y, z, yaw: Math.atan2(-(e.x - x), -(e.z - z)), pitch: Math.atan2(chaoEm(e.x, e.z) + 0.9 - y, Math.hypot(e.x - x, e.z - z)) };
      },
      cabeca: () => tomada === 3 ? new T.Vector3(PRACA.x - 1.3, PRACA.y + 1.6, PRACA.z + 1.6) : new T.Vector3(api.visual.x, api.visual.chao + 1.9, api.visual.z),
      estado: s, lua: L, barra,
    };
  };
})();

/* O espaço (desafio 10) — o núcleo do jogo.
 *
 * A missão à Lua tem três etapas, cada uma com o seu mundo e dez tarefas:
 *   1, a montagem: o robô da vila, na base de lançamento, monta o foguete (ver "a base");
 *   2, a viagem:   de dentro da nave, do lançamento ao pouso na Lua (ver "a viagem");
 *   3, a Lua:      o rover, na superfície, até a volta para a vila (ver "a Lua").
 * A etapa vem no endereço da página (?missao=1, 2 ou 3) e cada uma é uma partida, com a sua gravação.
 *
 * Aqui fica o que as três têm em comum: a lista de tarefas e a tarefa da vez, os erros, o relógio, os
 * recados para a iA, as cenas, o que é desenhado por cima da imagem (a faixa da tarefa, os painéis) e
 * o jeito de andar. O jogo (jogo.js) chama este módulo nos pontos em que cada desafio é diferente.
 *
 * Duas regras valem para tudo:
 *   - o que um botão muda no jogo muda na hora, e só depende dos botões e da ordem em que vieram
 *     (nada depende do relógio): a gravação refaz a partida igual;
 *   - as cenas (o guindaste içando um estágio, o lançamento, o rover andando) são só o que se vê.
 *     Cada mundo sabe se pôr inteiro no lugar a partir do que o jogo diz (`posar`); a cena em
 *     andamento desenha por cima disso, e quando acaba — ou é cortada — fica o que `posar` põe.
 *     O botão que começa uma cena só termina quando ela acaba (ver apertar, em jogo.js).
 */
(() => {
  'use strict';
  const ETAPAS = window.espacoEtapas = window.espacoEtapas || {};
  const NOME_DA_ETAPA = { 1: 'a montagem', 2: 'a viagem', 3: 'a Lua' };

  window.espacoDoJogo = function (api) {
    const T = api.T, E = window.espacoModelos, U = E.util;
    const etapa = /^[1-3]$/.test(api.ENDERECO.get('missao') || '') ? Number(api.ENDERECO.get('missao')) : 1;
    const entre = (v, a, b) => Math.max(a, Math.min(b, v));
    const mistura = (a, b, f) => a + (b - a) * f;
    const suave = f => { f = entre(f, 0, 1); return f * f * (3 - 2 * f); };
    const trecho = (t, de, ate) => entre((t - de) / (ate - de), 0, 1);   // quanto do trecho de..ate já passou na hora t (0 a 1)
    const relogio = ms => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

    // ---------- as tarefas, os erros e os recados ----------
    // tarefas: [{ texto }], na ordem da lista; feitas: quais já foram cumpridas (uma tarefa pode ser cumprida fora da
    // ordem: a da vez é a primeira que falta). O relógio começa no primeiro botão.
    const jogo = { tarefas: [], feitas: [], erros: 0, comeco: null, fim: null, novidades: [] };
    const total = () => jogo.tarefas.length;
    const cumpridas = () => jogo.feitas.filter(Boolean).length;
    const daVez = () => { const i = jogo.feitas.indexOf(false); return i < 0 ? total() : i; };
    const tempo = () => jogo.comeco === null ? 0 : Math.round((jogo.fim !== null ? jogo.fim : api.hora()) - jogo.comeco);
    // O recado para a iA ler junto com a resposta do botão (as frases estão em ferramentas.json, em "notas").
    function notar(tipo, dados) {
      jogo.novidades.push(Object.assign({ tipo }, dados));
      if (jogo.novidades.length > 5) jogo.novidades.shift();
    }
    const tocarSom = (nome, onde, alcance) => { if (!api.depressa()) api.som.efeito(nome, onde || api.visual, alcance || 40); };
    function cumprir(i) {
      if (jogo.feitas[i] || jogo.fim !== null) return;
      jogo.feitas[i] = true;
      if (cumpridas() === total()) {              // a etapa inteira
        jogo.fim = api.hora();
        api.vencer();
        notar(`etapa${etapa}Cumprida`, { tempo: relogio(tempo()), erros: jogo.erros });
        tocarSom('vitoria');
        return;
      }
      notar('tarefaCumprida', { feitas: cumpridas(), total: total(), proxima: jogo.tarefas[daVez()].texto });
      tocarSom('tarefa');
    }
    // Uma escolha errada: conta um erro, e a iA fica sabendo por quê.
    function errar(motivo) {
      jogo.erros++;
      notar('espacoErro', { motivo, erros: jogo.erros });
      tocarSom('erro');
    }
    const avisar = texto => notar('espacoAviso', { texto });

    // ---------- as cenas ----------
    // Uma cena de cada vez: dura `dur` segundos, e `em(t)` desenha o instante t dela por cima do que o mundo pôs no
    // lugar. O relógio dela é o de quem assiste (ver passo): numa gravação em pausa, ela para.
    let cena = null, agora = 0;
    const PRESSA = Math.max(1, Math.min(60, Number(api.ENDERECO.get("pressa")) || 1));   // (?pressa=N: as cenas N vezes mais depressa — é para os testes)
    const esperando = [];
    function terminar() {
      if (!cena) return;
      clearTimeout(cena.prazo);
      cena = null;
      for (const ok of esperando.splice(0)) ok();
      api.acordar();
    }
    function encenar(dur, em) {
      if (cena) terminar();
      if (api.depressa() || !(dur > 0)) return;  // (a gravação pulando para outro ponto: fica só o que o jogo diz)
      const c = cena = { t: 0, dur, em, tocados: new Set(), prazo: 0 };
      // (se a página ficar em segundo plano o navegador para de desenhar: a cena acaba mesmo assim, para o botão da iA não ficar preso)
      if (!api.assistindo) c.prazo = setTimeout(() => { if (cena === c) terminar(); }, dur * 1000 / PRESSA + 1500);
      api.acordar(dur * 1000 + 600);
    }
    // Dentro de uma cena: toca um som uma vez só, quando ela chega ao instante `quando`.
    function somNaCena(quando, nome, onde, alcance) {
      if (!cena || cena.t < quando || cena.tocados.has(nome + quando)) return;
      cena.tocados.add(nome + quando);
      if (cena.t - quando < 0.6) tocarSom(nome, onde, alcance);
    }

    // ---------- o que vai por cima da imagem ----------
    // Um painel desenhado em canvas e preso à câmera do robô (camada 2: só na imagem de quem joga, como o
    // contador e o indicador dos alvos do jogo). `desenhar(chave, f)` só refaz o desenho quando a chave muda.
    function painel(l, a) {
      const canvas = document.createElement('canvas');
      canvas.width = l; canvas.height = a;
      const textura = new T.CanvasTexture(canvas);
      textura.colorSpace = T.SRGBColorSpace;
      const malha = new T.Mesh(new T.PlaneGeometry(1, 1), api.luminoso({ map: textura, transparent: true, depthTest: false, depthWrite: false }));
      malha.renderOrder = 999;
      malha.layers.set(2);
      malha.visible = false;
      api.camera.add(malha);
      const p = { canvas, textura, malha, chave: null, l, a,
        desenhar(chave, f) {
          if (chave === p.chave) return;
          p.chave = chave;
          const g = canvas.getContext('2d');
          g.clearRect(0, 0, l, a);
          f(g, l, a);
          textura.needsUpdate = true;
        },
        // Põe o painel na imagem: (x, y) = o meio dele, e `alt` = a altura, tudo em frações da meia altura da imagem (a 1 m da câmera).
        por(x, y, alt, mh) { malha.scale.set(alt * mh * l / a, alt * mh, 1); malha.position.set(x * mh, y * mh, -1); } };
      return p;
    }
    const caixa = (g, x, y, l, a, raio, fundo, borda, traco) => {
      g.beginPath();
      if (g.roundRect) g.roundRect(x, y, l, a, raio); else g.rect(x, y, l, a);
      if (fundo) { g.fillStyle = fundo; g.fill(); }
      if (borda) { g.strokeStyle = borda; g.lineWidth = traco || 4; g.stroke(); }
    };
    const escrever = (g, texto, x, y, px, cor, alinha, largura, peso) => {
      g.font = `${peso || 'bold'} ${px}px Arial, sans-serif`;
      g.fillStyle = cor; g.textAlign = alinha || 'left'; g.textBaseline = 'middle';
      if (largura) g.fillText(texto, x, y, largura); else g.fillText(texto, x, y);
    };
    // A faixa da tarefa: no alto, à esquerda (o canto de cima, à direita, é do indicador dos alvos).
    const faixa = painel(1280, 132);
    function desenharFaixa() {
      const i = daVez(), fim = jogo.fim !== null;
      faixa.malha.visible = true;
      faixa.desenhar([i, cumpridas(), jogo.erros, fim].join('|'), (g, l, a) => {
        caixa(g, 3, 3, l - 6, a - 6, 22, fim ? 'rgba(16, 92, 50, 0.92)' : 'rgba(10, 14, 18, 0.86)', fim ? '#7dffb0' : '#ffd24a', 5);
        const cabecalho = `MISSÃO À LUA · ETAPA ${etapa} · ` + (fim ? `AS ${total()} TAREFAS CUMPRIDAS` : `TAREFA ${i + 1} DE ${total()}`);
        escrever(g, cabecalho, 28, 36, 32, fim ? '#c9ffdd' : '#ffd24a', 'left', l - 56);
        escrever(g, fim ? mundo.fecho : jogo.tarefas[i].texto, 28, 90, 50, '#ffffff', 'left', l - 56);
      });
    }

    // ---------- andar ----------
    // Os passos de um botão de andar: um, ou o número que vem no texto (de 2 a `maximo`).
    const passosDoTexto = (texto, maximo) => { const n = Math.floor(Number(String(texto == null ? '' : texto).trim())); return n >= 2 ? Math.min(n, maximo) : 1; };
    const frente = giros => { const a = (api.estado.rumo + (giros || 0)) * api.GIRO; return { fx: -Math.sin(a), fz: -Math.cos(a) }; };
    // Anda para um dos quatro lados, sem virar. `o`: { passo, maximo, velocidade, barra(x, z) → o que barra ali ('' = nada),
    // notas: { andou, barrado, parado }, aoAndar(x0, z0, x1, z1) }. O jogo muda na hora; o que se vê é uma cena.
    function andar(direcao, texto, o) {
      const giros = { frente: 0, tras: 4, esquerda: 2, direita: -2 }[direcao];
      if (giros === undefined) return api.resposta(`mover ${direcao}`, false, 'direção inválida');
      const e = api.estado, v = frente(giros), pedidos = passosDoTexto(texto, o.maximo), x0 = e.x, z0 = e.z;
      let dados = 0, barra = '';
      for (let i = 0; i < pedidos && !barra; i++) {
        barra = o.barra(e.x + v.fx * o.passo, e.z + v.fz * o.passo);
        if (!barra) { e.x += v.fx * o.passo; e.z += v.fz * o.passo; dados++; continue; }
        let d = 0;                                // o passo que não cabe inteiro vai até encostar, de 5 em 5 cm
        while (d + 0.05 < o.passo && !o.barra(e.x + v.fx * (d + 0.05), e.z + v.fz * (d + 0.05))) d += 0.05;
        if (d > 0.04) { e.x += v.fx * d; e.z += v.fz * d; }
      }
      const andou = Math.hypot(e.x - x0, e.z - z0), plural = n => `${n} ${n === 1 ? 'passo' : 'passos'}`;
      if (barra && !dados) notar(o.notas.parado, { barra });
      else if (barra) notar(o.notas.barrado, { passos: plural(dados), pedidos: pedidos, barra });
      else notar(o.notas.andou, { passos: plural(dados) });
      if (andou > 0.01) {
        const x1 = e.x, z1 = e.z, vis = api.visual;
        encenar(Math.max(0.16, andou / o.velocidade), t => { const f = t / Math.max(0.16, andou / o.velocidade); vis.x = mistura(x0, x1, f); vis.z = mistura(z0, z1, f); });
        if (o.aoAndar) o.aoAndar(x0, z0, x1, z1);
      }
      return api.resposta(`mover ${direcao}`, andou > 0.01, andou > 0.01 ? (barra ? `ok — parou: há ${barra} no caminho` : 'ok') : `bloqueado: há ${barra} no caminho`);
    }
    function virar(lado) {
      api.estado.rumo += lado === 'esquerda' ? 1 : -1;
      return api.resposta(`virar ${lado}`, true, 'ok');
    }
    // Algo está ao alcance (a.alcance, ou o do jogo) e à frente (até uns 45 graus para cada lado)?
    function aoAlcance(a, alcance) {
      const e = api.estado, v = frente(), dx = a.x - e.x, dz = a.z - e.z, d = Math.hypot(dx, dz), ate = alcance || a.alcance || api.ALCANCE;
      return d <= ate + 1e-9 && (d < 0.05 || (dx * v.fx + dz * v.fz) / d >= 0.69);
    }
    // Quão no meio da imagem está o alvo (1 = bem no meio): é a ordem dos alvos, como no resto do jogo.
    function centralidade(a) {
      const e = api.estado, v = frente(), dx = a.x - e.x, dz = a.z - e.z, d = Math.hypot(dx, dz) || 1;
      return (dx * v.fx + dz * v.fz) / d;
    }
    // Uma moldura acesa em volta de um retângulo (largura l, altura a), para o alvo que está embutido num painel ou numa
    // parede: é a borda de destaque dele (some e aparece por `visible`).
    function moldura(pai, l, a, x, y, z, espessura) {
      const g = new T.Group(), e = espessura || 0.02, tinta = api.luminoso({ color: 0x00e5ff });
      for (const [bl, ba, bx, by] of [[l + 2 * e, e, 0, a / 2 + e / 2], [l + 2 * e, e, 0, -a / 2 - e / 2], [e, a, -l / 2 - e / 2, 0], [e, a, l / 2 + e / 2, 0]]) {
        const m = new T.Mesh(new T.BoxGeometry(bl, ba, e), tinta);
        m.position.set(bx, by, 0);
        m.userData.semMascara = true; m.userData.semSombra = true;
        g.add(m);
      }
      g.position.set(x, y, z);
      g.visible = false;
      pai.add(g);
      return g;
    }

    const N = { api, T, E, U, etapa, jogo, entre, mistura, suave, trecho, relogio, cumprir, errar, avisar, notar, tocarSom, encenar, somNaCena, painel, caixa, escrever,
      andar, virar, frente, aoAlcance, centralidade, moldura, passosDoTexto, daVez, cumpridas, total,
      get cena() { return cena; }, get agora() { return agora; } };

    // ---------- o mundo da etapa ----------
    if (typeof ETAPAS[etapa] !== 'function') throw new Error('espaco.js: falta a etapa ' + etapa);
    const mundo = ETAPAS[etapa](N);
    jogo.tarefas = mundo.tarefas;
    jogo.feitas = mundo.tarefas.map(() => false);
    U.fazSombra(api.grupo);

    return {
      etapa,
      mover: (direcao, texto) => mundo.mover(direcao, texto),
      virar: (lado, texto) => mundo.virar(lado, texto),
      usar: () => mundo.usar(),
      botaoL: () => mundo.botaoL(),
      candidatos: () => jogo.fim !== null ? [] : mundo.candidatos(),
      chao: (x, z) => mundo.chao(x, z),
      luz: () => mundo.luz(),
      // O relógio das cenas (dt: os segundos que passaram para quem assiste; t: a hora de verdade, para o que só enfeita).
      passo(dt, t) {
        agora = t;
        if (!cena) return;
        cena.t += dt * PRESSA;
        if (cena.t >= cena.dur) terminar();
      },
      // Põe o mundo como o jogo diz e, por cima, o instante da cena em andamento.
      animar(k) {
        mundo.posar(k);
        if (cena) cena.em(Math.min(cena.t, cena.dur));
        mundo.viver(agora);
      },
      corpo: () => mundo.corpo(),
      corpoAVista: () => !!(mundo.corpoAVista && mundo.corpoAVista()),   // (a câmera desta hora é de fora: o corpo do robô aparece na imagem)
      // (Onde os alvos andam junto com quem olha — os botões da cabine, as ferramentas do rover —, os números deles são postos de
      // novo a cada desenho: o jogo só os põe depois de cada botão, e a cena que vem em seguida leva a nave ou o rover para longe.)
      olhar(camera) { mundo.olhar(camera); if (mundo.marcasVivas && jogo.fim === null) { camera.updateMatrixWorld(true); api.marcarAlvos(); } },
      arrumarHUD(mh, aspecto) {
        const direita = mh * aspecto, largura = Math.min(0.26 * 1280 / 132, 1.94 * aspecto - 0.2 * 4.6 - 0.04);   // a faixa: 13% da altura da imagem, sem entrar no indicador dos alvos
        const alt = largura * 132 / 1280;
        faixa.malha.scale.set(largura * mh, alt * mh, 1);
        faixa.malha.position.set(-direita + (0.02 + largura / 2) * mh, (0.975 - alt / 2) * mh, -1);
        mundo.arrumarHUD(mh, aspecto);
      },
      tapam: () => [faixa.malha, ...(mundo.tapam ? mundo.tapam() : [])],
      mostrar() { desenharFaixa(); mundo.mostrar(); },
      vivo: () => !!cena || (mundo.vivo ? mundo.vivo() : false),
      ocupado: () => !!cena,
      aoFim: () => cena ? new Promise(ok => esperando.push(ok)) : null,
      assentar: () => terminar(),
      // O primeiro botão liga o relógio; e o recado de um botão vale até o botão seguinte (o do fim da etapa fica até a iA o ler).
      tocar() {
        if (jogo.comeco === null) jogo.comeco = api.hora();
        jogo.novidades = jogo.novidades.filter(r => /^etapa\dCumprida$/.test(r.tipo));
      },
      novidades() { const n = jogo.novidades; jogo.novidades = []; return n; },
      textoDoBotao: (botao, texto) => mundo.textoDoBotao ? mundo.textoDoBotao(botao, texto) : (['W', 'S', 'Q', 'E'].includes(botao) && passosDoTexto(texto, 99) > 1 ? String(passosDoTexto(texto, 99)) : ''),
      resumo: () => ({ etapa, feitas: cumpridas(), total: total(), erros: jogo.erros, tempo: tempo(), cumprida: jogo.fim !== null }),
      titulo: () => `missão à Lua · etapa ${etapa}: ${NOME_DA_ETAPA[etapa]}`,
      placar() {
        const i = daVez();
        return (jogo.fim !== null ? `etapa cumprida em ${relogio(tempo())}` : `tarefa ${i + 1} de ${total()}: ${jogo.tarefas[i].texto} · ${jogo.comeco === null ? 'esperando o primeiro botão' : relogio(tempo())}`)
          + ` · ${jogo.erros} ${jogo.erros === 1 ? 'erro' : 'erros'}`;
      },
      // Assistindo a uma gravação: se ela é de outra etapa, a página abre de novo nessa etapa.
      assistir(resumo) {
        const g = resumo && resumo.espaco && typeof resumo.espaco === 'object' ? Number(resumo.espaco.etapa) : 0;
        if (![1, 2, 3].includes(g) || g === etapa) return;
        const p = new URLSearchParams(location.search);
        p.set('missao', String(g));
        location.replace(location.pathname + '?' + p.toString());
      },
      trocarEtapa(d) {
        const para = entre(etapa + d, 1, 3);
        if (para === etapa) return;
        const p = new URLSearchParams(location.search);
        p.set('missao', String(para));
        location.search = p.toString();
      },
      seguir: (vista, dt) => mundo.seguir ? mundo.seguir(vista, dt) : false,
      verDeFora: () => mundo.verDeFora(),
      cabeca: () => mundo.cabeca(),
      mundo, jogo,
    };
  };
})();
