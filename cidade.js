/* O visual realista da cidade (desafios 4 a 6 e vila coletiva): a rua, as casas por dentro, as plantas, o céu, o carro, os bichos e a comida.
 *
 * É a outra metade de casas.js, que tem as ferramentas (os materiais com foto, a mão mecânica, as pessoas, o acabamento da imagem).
 * jogo.js constrói a cidade como sempre (ver criarVila) e, no fim, chama pronta(...) com o que fez; aqui cada coisa ganha o
 * material de verdade, e as mais simples são trocadas por outras no mesmo lugar e do mesmo tamanho. As regras, os alvos e por onde
 * o robô passa não mudam. As imagens e as malhas estão em cidade-arte.js.
 */
if (window.casasPartes) window.casasPartes.cidade = F => {
  'use strict';
  const { J, T, U, V, textura, melhorar, comFoto, oficina, juntar, caixaR, cil, esf, tubo, dado, suave, entre, metalicos, daArte, leitor, animados, NORMAL_DE_DOIS, salas } = F, { M, cena, raiz, renderer, luzGeral, lampada } = J;
  const { sin, cos, abs, min, max, PI, hypot, exp, floor, round, sqrt, atan2 } = Math, { nova, moldura, caixaDe, pintado, madeira, regra, comMapa } = salas;
  const std = o => new T.MeshStandardMaterial(o), fis = o => new T.MeshPhysicalMaterial(o), deFora = new Set();   // (deFora: os materiais da rua, que refletem o céu mesmo quando quem olha está dentro de casa)
  let C = null;                                 // o que jogo.js entrega no fim da construção (ver pronta)

  // ---------- o ruído e a escultura ----------
  const acasoDe = (x, y, z) => { const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - floor(s); };
  function ruido(x, y, z) {
    const i = floor(x), j = floor(y), k = floor(z), a = x - i, b = y - j, c = z - k, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), w = c * c * (3 - 2 * c), h = (p, q, r) => acasoDe(i + p, j + q, k + r), m = (p, q, t) => p + (q - p) * t;
    return m(m(m(h(0, 0, 0), h(1, 0, 0), u), m(h(0, 1, 0), h(1, 1, 0), u), v), m(m(h(0, 0, 1), h(1, 0, 1), u), m(h(0, 1, 1), h(1, 1, 1), u), v), w) * 2 - 1;
  }
  const montes = (x, y, z) => ruido(x, y, z) * 0.55 + ruido(x * 2.1 + 5, y * 2.1, z * 2.1) * 0.28 + ruido(x * 4.3, y * 4.3 + 9, z * 4.3) * 0.17;
  // Uma forma dada pela distância até a superfície dela (negativa por dentro) vira malha: um ponto por cubinho que a superfície atravessa.
  function esculpir(f, a, b, passo) {
    const n = [0, 1, 2].map(i => Math.ceil((b[i] - a[i]) / passo) + 1), [nx, ny, nz] = n, v = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), P = [], N = [], I = [], em = (i, j, k) => (k * ny + j) * nx + i;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[em(i, j, k)] = f(a[0] + i * passo, a[1] + j * passo, a[2] + k * passo);
    const CANTOS = [0, 1, 2, 3, 4, 5, 6, 7].map(c => [c & 1, c >> 1 & 1, c >> 2]), ARESTAS = []; for (let p = 0; p < 8; p++) for (const q of [1, 2, 4]) if (!(p & q)) ARESTAS.push([p, p | q]);
    const w = new Float32Array(8), e = passo * 0.4;
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let dentro = 0; for (let c = 0; c < 8; c++) { const q = CANTOS[c]; w[c] = v[em(i + q[0], j + q[1], k + q[2])]; if (w[c] < 0) dentro++; } if (!dentro || dentro === 8) continue;
      let x = 0, y = 0, z = 0, s = 0; for (const [p, q] of ARESTAS) if ((w[p] < 0) !== (w[q] < 0)) { const t = w[p] / (w[p] - w[q]), A = CANTOS[p], B = CANTOS[q]; x += A[0] + (B[0] - A[0]) * t; y += A[1] + (B[1] - A[1]) * t; z += A[2] + (B[2] - A[2]) * t; s++; }
      x = a[0] + (i + x / s) * passo; y = a[1] + (j + y / s) * passo; z = a[2] + (k + z / s) * passo; id[em(i, j, k)] = P.length / 3; P.push(x, y, z);
      const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = hypot(gx, gy, gz) || 1; N.push(gx / l, gy / l, gz / l);
    }
    const quad = (p, q, r, s, vira) => { if (min(p, q, r, s) < 0) return; if (vira) I.push(p, r, q, p, s, r); else I.push(p, q, r, p, r, s); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const d = v[em(i, j, k)] < 0;
      if (d !== v[em(i + 1, j, k)] < 0) quad(id[em(i, j - 1, k - 1)], id[em(i, j, k - 1)], id[em(i, j, k)], id[em(i, j - 1, k)], !d);
      if (d !== v[em(i, j + 1, k)] < 0) quad(id[em(i - 1, j, k - 1)], id[em(i - 1, j, k)], id[em(i, j, k)], id[em(i, j, k - 1)], !d);
      if (d !== v[em(i, j, k + 1)] < 0) quad(id[em(i - 1, j - 1, k)], id[em(i, j - 1, k)], id[em(i, j, k)], id[em(i - 1, j, k)], !d);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); return g;
  }
  const une = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, tira = (a, b, k) => -une(-a, b, k);   // (junta e recorta, com a emenda macia)
  const osso = (x, y, z, a, b, r1, r2) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = entre(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1); return hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - r1 - (r2 - r1) * t; };
  const ovo = (x, y, z, c, r) => { const k = hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]); return (k - 1) * min(r[0], r[1], r[2]); };
  const colorir = (g, f) => { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.set(f(p.getX(i), p.getY(i), p.getZ(i)), i * 3); g.setAttribute('color', new T.BufferAttribute(c, 3)); return g; };
  const torno = (pontos, n = 32) => new T.LatheGeometry(pontos.map(p => new T.Vector2(p[0], p[1])), n), amassar = (g, k, f, semente = 0) => { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = k * montes(x * f + semente, y * f, z * f + semente); p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d); } g.computeVertexNormals(); return F.costurar(g); };

  // ---------- as malhas prontas (a fruta, o violão, a caixa registradora...) ----------
  const feitas = {};
  function modelo(nome, extra = {}) {
    if (feitas[nome]) return feitas[nome];
    const d = daArte('malhas', nome), partes = d.partes.map(m => {
      const ler = leitor(m.dados), p = ler(Uint16Array, m.n * 3), pos = new Float32Array(m.n * 3), nor = ler(Int8Array, m.n * 4), n3 = new Float32Array(m.n * 3), q = ler(Uint16Array, m.n * 2), uv = new Float32Array(m.n * 2);
      for (let i = 0; i < m.n; i++) { for (let k = 0; k < 3; k++) { pos[i * 3 + k] = m.min[k] + p[i * 3 + k] / 65535 * (m.max[k] - m.min[k]); n3[i * 3 + k] = nor[i * 4 + k] / 127; } uv[i * 2] = m.uv[0] + q[i * 2] / 65535 * m.uv[2]; uv[i * 2 + 1] = 1 - (m.uv[1] + q[i * 2 + 1] / 65535 * m.uv[3]); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(n3, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(new T.BufferAttribute(ler(m.i32 ? Uint32Array : Uint16Array, m.i), 1));
      if (m.img < 0) { const vidro = fis({ color: 0xdfeef0, roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false }); return [g, vidro]; }   // (o visor)
      const img = 'm-' + nome + (m.img || ''), mat = std(Object.assign({ color: 0xffffff, roughness: 0.6, metalness: m.metal > 0.2 ? m.metal : 0 }, extra)); comMapa(mat, img, { repete: true }); if (nome === 'maca') mat.color.setRGB(2.1, 1.7, 1.6); if (m.alfa) { mat.alphaTest = 0.45; mat.side = T.DoubleSide; mat.alphaToCoverage = true; } return [g, mat];
    });
    return feitas[nome] = { tam: d.tam, partes };
  }
  function por(nome, pai, x, y, z, giro = 0, esc = 1, extra) { const g = new T.Group(); for (const [geo, mat] of modelo(nome, extra).partes) { const m = nova(g, geo, mat); if (mat.transparent) m.castShadow = false; } g.position.set(x, y, z); g.rotation.y = giro; if (typeof esc === 'number') g.scale.setScalar(esc); else g.scale.set(...esc); pai.add(g); return g; }

  // ---------- o céu, a hora do dia, a luz ----------
  // As fotos do céu são giradas até o sol delas ficar no lado de onde vem a luz do jogo. Entre uma hora e outra, elas se misturam.
  const HORAS = {
    dia: { sol: 4.3, cor: 0xfff0da, ceu: 1.15, nevoa: 1.0, postes: 0, janelas: 0, lampada: 1, luz: 0.24, fundo: 0x9a9a86, chao: 0.34 },
    tarde: { sol: 3.3, cor: 0xffa45e, ceu: 0.92, nevoa: 0.92, postes: 1.6, janelas: 0.5, lampada: 1.05, luz: 0.2, fundo: 0x8a7a6a, chao: 0.17 },
    noite: { sol: 0.42, cor: 0xa9bcf0, ceu: 0.22, nevoa: 0.16, postes: 6.5, janelas: 1.5, lampada: 1.0, luz: 0.12, fundo: 0x20242c, chao: 0.02 },
  }, NOMES = ['dia', 'tarde', 'noite'], pesos = V(1, 0, 0), agora = Object.assign({}, HORAS.dia, { cor: new T.Color(HORAS.dia.cor) }), giros = V(0, 0, 0), horizontes = [new T.Color(0.62, 0.74, 0.88), new T.Color(0.8, 0.6, 0.45), new T.Color(0.06, 0.08, 0.12)];
  const fotoDoCeu = NOMES.map(n => { const t = textura('ceu-' + n, { emPe: true }); t.generateMipmaps = false; t.minFilter = T.LinearFilter; t.anisotropy = 1; return t; });
  const ceu = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: { a: { value: fotoDoCeu[0] }, b: { value: fotoDoCeu[1] }, c: { value: fotoDoCeu[2] }, pesos: { value: pesos }, giros: { value: giros }, forca: { value: 1 }, chuva: { value: 0 }, tempo: U.tempo, nevoa: { value: new T.Color() } },
    vertexShader: 'varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vP; uniform sampler2D a, b, c; uniform vec3 pesos, giros, nevoa; uniform float forca, chuva, tempo;
      float ac(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float ru(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ac(i), ac(i + vec2(1.0, 0.0)), f.x), mix(ac(i + vec2(0.0, 1.0)), ac(i + 1.0), f.x), f.y); }
      vec3 foto(sampler2D t, vec3 d, float g) { vec2 u = vec2(atan(d.z, d.x) / 6.2831853 + g, 1.0 - min(acos(clamp(d.y, -1.0, 1.0)) / 3.14159265 / 0.56, 0.998)); vec3 x = textureLod(t, vec2(fract(u.x), u.y), 0.0).rgb; return x * (1.0 + 1.6 * smoothstep(0.72, 1.0, dot(x, vec3(0.3, 0.6, 0.1)))); }
      void main() {
        vec3 d = normalize(vP - cameraPosition), x = vec3(0.0); if (pesos.x > 0.002) x += foto(a, d, giros.x) * pesos.x; if (pesos.y > 0.002) x += foto(b, d, giros.y) * pesos.y; if (pesos.z > 0.002) x += foto(c, d, giros.z) * pesos.z; x *= forca;
        if (chuva > 0.002) { vec2 q = d.xz / max(d.y + 0.12, 0.05) * 1.1 + tempo * 0.012; float n = ru(q) * 0.5 + ru(q * 2.1 + 3.0) * 0.28 + ru(q * 4.3) * 0.16; vec3 cinza = nevoa * mix(0.55, 1.25, n) * mix(1.0, 0.8, smoothstep(0.1, 0.8, d.y)); x = mix(x, cinza, chuva * 0.94); }
        x = mix(x, nevoa, smoothstep(0.055, -0.012, d.y) * 0.85);
        gl_FragColor = vec4(x, 1.0);
      }` });
  // onde está o ponto mais claro da foto (o sol) e a cor da beirada de baixo (o horizonte, que é a da névoa)
  function lerCeu(i) {
    const img = fotoDoCeu[i].image; if (!img) return; const c = document.createElement('canvas'), L = c.width = 256, H = c.height = 72, g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, L, H); const d = g.getImageData(0, 0, L, H).data, luz = new Float32Array(L), h = [0, 0, 0];
    for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) { const k = (y * L + x) * 4, l = (d[k] * 0.3 + d[k + 1] * 0.6 + d[k + 2] * 0.1) / 255; luz[x] += l ** 8; if (y > H * 0.8 && y < H * 0.88) for (let j = 0; j < 3; j++) h[j] += (d[k + j] / 255) ** 2.2; }
    let melhor = 0, onde = 0; for (let x = 0; x < L; x++) { let s = 0; for (let j = -6; j <= 6; j++) s += luz[(x + j + L) % L]; if (s > melhor) { melhor = s; onde = x; } }
    const s = C.HORAS[NOMES[i]].sol, n = L * (Math.ceil(H * 0.88) - floor(H * 0.8) - 1); giros.setComponent(i, onde / L - atan2(s[2], s[0]) / (2 * PI)); horizontes[i].setRGB(...h.map(x => x / n));
  }
  // O que o céu ilumina e o que se reflete dele: refeito enquanto a hora muda.
  let ambienteDaRua = null, ambienteDeCasa = null, feitoCom = null; const cenaDoCeu = new T.Scene(), chaoDoCeu = new T.MeshBasicMaterial({ color: 0x8a8a78, toneMapped: false });
  { const b = new T.Mesh(new T.SphereGeometry(40, 32, 16), ceu), c = new T.Mesh(new T.CircleGeometry(39, 32), chaoDoCeu); c.rotation.x = -PI / 2; c.position.y = -1.4; cenaDoCeu.add(b, c); }
  function refletirCeu() {
    const g = new T.PMREMGenerator(renderer), antes = ambienteDaRua; chaoDoCeu.color.set(agora.fundo); chaoDoCeu.color.multiplyScalar(agora.chao / 0.34); ambienteDaRua = g.fromScene(cenaDoCeu, 0.01, 0.1, 60); g.dispose();
    for (const m of deFora) m.envMap = ambienteDaRua.texture; if (antes) { if (cena.environment === antes.texture) cena.environment = ambienteDaRua.texture; antes.dispose(); }
    feitoCom = [pesos.x, pesos.y, pesos.z, ceu.uniforms.chuva.value];
  }
  const corA = new T.Color(), corB = new T.Color();
  function hora(clima, dt) {
    if (!C) return;
    const h = HORAS[clima.hora], k = dt >= 1 ? 1 : 1 - exp(-dt * 1.5), m = clima.molhado, i = NOMES.indexOf(clima.hora), u = ceu.uniforms;
    for (const c of ['sol', 'ceu', 'nevoa', 'postes', 'janelas', 'lampada', 'luz', 'chao']) agora[c] += (h[c] - agora[c]) * k; agora.cor.lerp(corA.set(h.cor), k); agora.fundo = h.fundo;
    for (let j = 0; j < 3; j++) pesos.setComponent(j, pesos.getComponent(j) + ((i === j ? 1 : 0) - pesos.getComponent(j)) * k);
    u.forca.value = agora.ceu; u.chuva.value = m; corB.setRGB(0, 0, 0); for (let j = 0; j < 3; j++) corB.add(corA.copy(horizontes[j]).multiplyScalar(pesos.getComponent(j))); corB.multiplyScalar(agora.nevoa); const l = corB.r * 0.3 + corB.g * 0.6 + corB.b * 0.1; corB.lerp(corA.setRGB(l * 0.80, l * 0.86, l * 0.92), 0.85 * m); u.nevoa.value.copy(corB);
    C.sol.intensity = agora.sol * (1 - 0.88 * m); C.sol.color.copy(agora.cor); C.rebatida.intensity = 0; cena.fog.color.copy(corB); cena.fog.near = 40 - 28 * m; cena.fog.far = 300 - 190 * m;
    luzGeral.intensity = agora.luz * (1 - 0.3 * m); clima.lampada = agora.lampada; for (const p of C.luzesDosPostes) p.intensity = agora.postes; C.vidroDaRua.emissiveIntensity = agora.janelas * 0.10; globo.emissiveIntensity = 0.05 + agora.postes * 0.42;
    molhado.value = m; for (const q of quedas) q.color.setScalar((0.05 + 0.85 * min(1, agora.sol / 3.3 + 0.08)) * (1 - 0.5 * m));
    if (feitoCom && (hypot(pesos.x - feitoCom[0], pesos.y - feitoCom[1], pesos.z - feitoCom[2]) + abs(m - feitoCom[3]) > 0.07 || (k < 1 && hypot(1 - pesos.getComponent(i), 0) < 0.01 && hypot(pesos.x - feitoCom[0], pesos.y - feitoCom[1]) > 0.004))) refletirCeu();
  }
  // Dentro de cada cômodo, a luz rebatida é a dele: o cômodo, visto do meio, na primeira vez em que se entra nele.
  const comodos = {}, internos = new Set(); let nada = null, ondeEstou = null;
  // (semLuz: na vila coletiva, a casa 1 com a chave geral desligada, em que só entra a claridade das janelas)
  const semLuz = a => a.n <= 3 && !!C.vila.chave && !C.vila.chave.ligada, qualComodo = a => a.n + (semLuz(a) ? 'sem luz, ' + C.clima.hora : ''), penumbras = {}, abajures = [];
  function penumbra(h) {                         // (a claridade que sobra sem a lâmpada: a que entra pelas janelas naquela hora)
    if (!penumbras[h]) { const s = new T.Scene(), k = { dia: 0.5, tarde: 0.32, noite: 0.08 }[h] || 0.5; s.background = new T.Color(0.42 * k, 0.45 * k, 0.50 * k); const g = new T.PMREMGenerator(renderer); penumbras[h] = g.fromScene(s, 0.02); g.dispose(); }
    return penumbras[h];
  }
  function verComodo(a) {
    const qual = qualComodo(a); if (comodos[qual]) return comodos[qual];
    const alvo = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType }), olho = new T.CubeCamera(0.05, 9, alvo), x = (a.x1 + a.x2) / 2, z = (a.z1 + a.z2) / 2, antes = lampada.position.clone(), forca = lampada.intensity, amb = cena.environment;
    lampada.position.set(x, J.SALA.A - 0.35, z); lampada.intensity = 1.15 * agora.lampada * (semLuz(a) ? 0.1 : 1); { const base = semLuz(a) ? penumbra(C.clima.hora) : nada; cena.environment = base.texture; for (const m of internos) m.envMap = base.texture; }
    olho.position.set(x, 1.35, z); cena.add(olho); renderer.shadowMap.needsUpdate = true; olho.update(renderer, cena); cena.remove(olho); lampada.position.copy(antes); lampada.intensity = forca; cena.environment = amb; renderer.shadowMap.needsUpdate = true;
    const g = new T.PMREMGenerator(renderer); comodos[qual] = g.fromCubemap(alvo.texture).texture; g.dispose(); alvo.dispose(); return comodos[qual];
  }
  const naArea = (x, z) => { for (const a of Object.values(C.areas)) if (a.n !== 4 && a.n < 13 && x > a.x1 && x < a.x2 && z > a.z1 && z < a.z2) return a; return null; };
  function antes(cam) {                         // antes de cada desenho: quem olha está em casa ou na rua?
    if (!C || !ambienteDaRua) return; const p = cam.position, a = p.y < J.SALA.A && !C.dirigindo() ? naArea(p.x, p.z) : null, n = a ? qualComodo(a) : 4; if (abajures.length && C.vila.chave) { const k = C.vila.chave.ligada ? 0.62 : 0; for (const m of abajures) m.emissiveIntensity = k; } if (n === ondeEstou) return; ondeEstou = n;
    if (a) { ambienteDeCasa = verComodo(a); cena.environment = ambienteDeCasa; } else cena.environment = ambienteDaRua.texture;
    for (const m of internos) m.envMap = ambienteDeCasa;
  }
  function preparar() {
    NOMES.forEach((_, i) => lerCeu(i)); hora(C.clima, 1); refletirCeu();
    const s = new T.Scene(); s.background = new T.Color(0.46, 0.44, 0.40); const g = new T.PMREMGenerator(renderer); nada = g.fromScene(s, 0.02); g.dispose();
    cena.environment = ambienteDaRua.texture; for (const m of internos) m.envMap = nada.texture;
  }
  function ambiente() {
    ondeEstou = null; ambienteDeCasa = verComodo(naArea(J.camera.position.x, J.camera.position.z) || C.areas[{ 5: 7, 6: 11 }[J.DESAFIO] || 1]); antes(J.camera);
  }
  const molhado = { value: 0 }, quedas = [], globo = fis({ color: 0xfff3dc, roughness: 0.25, clearcoat: 0.6, emissive: 0xffd08a, emissiveIntensity: 0 }), rua = m => { deFora.add(m); return m; }, casa = m => { internos.add(m); return m; };

  // ---------- as plantas ----------
  // Folhas de verdade: raminhos recortados de fotos (quatro por imagem), postos aos punhados em volta dos galhos. A luz neles é a da copa
  // inteira (como se ela fosse uma bola macia), e o vento os balança de leve. `petala`: a cor das flores (o desenho é o de uma buganvília).
  const telhados = Array.from({ length: 11 }, () => new T.Vector4(9e3, 9e3, 9e3, 9e3)), LONGE = telhados.map(v => v.clone());
  function folhas(nome, petala, tom) {
    const m = std({ map: textura(nome, { solta: true }), alphaTest: 0.4, side: T.DoubleSide, roughness: 0.62, vertexColors: true, color: tom || 0xffffff }); m.alphaToCoverage = true; m.shadowSide = T.DoubleSide; rua(m);
    m.onBeforeCompile = p => {
      p.uniforms.uTempo = U.tempo; p.uniforms.uPetala = { value: new T.Color(petala || 0xffffff) };
      p.uniforms.uCasas = { value: m.userData.deDentro ? LONGE : telhados };
      p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTempo; uniform vec4 uCasas[ 11 ]; varying float vDentro;').replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 q = transformed;
        #ifdef USE_INSTANCING
          q = ( instanceMatrix * vec4( q, 1.0 ) ).xyz;
        #endif
        vDentro = 0.0; if ( q.y < 2.95 ) for ( int i = 0; i < 11; i ++ ) { vec4 k = uCasas[ i ]; if ( q.x > k.x && q.x < k.y && q.z > k.z && q.z < k.w ) vDentro = 1.0; }
        float s = sin( uTempo * 1.1 + q.x * 0.5 + q.z * 0.7 ) + 0.5 * sin( uTempo * 2.6 + q.x * 3.0 + q.y * 2.0 ); transformed += vec3( s, 0.3 * s, 0.7 * s ) * 0.011 * smoothstep( 0.0, 1.5, q.y ); }`);
      p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uPetala; varying float vDentro;').replace('#include <map_fragment>', `#include <map_fragment>
        if ( vDentro > 0.02 ) discard;
        { vec2 g = fwidth( vMapUv ) * 1024.0; diffuseColor.a *= 1.0 + 0.35 * max( 0.0, log2( max( g.x, g.y ) ) );${petala ? ' float k = smoothstep( 0.02, 0.16, diffuseColor.r - diffuseColor.g ); diffuseColor.rgb = mix( diffuseColor.rgb, uPetala * ( 0.30 + 0.95 * diffuseColor.r ), k );' : ' diffuseColor.rgb = pow( diffuseColor.rgb, vec3( 0.86 ) );'} }`)
        .replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    };
    m.customProgramCacheKey = () => 'folhas' + (petala ? 'f' : ''); return m;
  }
  // (os galhos das árvores que encostam numa casa não atravessam a parede: `telhados` são os cômodos, x1, x2, z1, z2; a planta do flat vive lá dentro)
  const DE_CASA = folhas('ramos', null, 0xe0f0c8); DE_CASA.userData.deDentro = true; casa(DE_CASA); deFora.delete(DE_CASA);
  const VERDE = folhas('ramos', null, 0xf0ffd8), ESCURA = folhas('ramos', null, 0xb8d8a8), FLORES = { amarelo: folhas('flores', 0xf7b80e), rosa: folhas('flores', 0xee7fae), roxo: folhas('flores', 0xb23ac0) };
  // Junta raminhos numa malha só. por(x, y, z, para fora, tamanho, claridade, de onde vem a luz)
  function ramagem(r) {
    const P = [], N = [], Q = [], K = [], c = V(), l = V(), n = V(), up = V();
    const f = (x, y, z, fx, fy, fz, tam, luz = 1, nx = fx, ny = fy, nz = fz) => {
      up.set(fx, fy, fz).normalize(); l.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(up).normalize(); n.set(nx, ny, nz).normalize();
      const u0 = r() < 0.5 ? 0 : 0.5, v0 = r() < 0.5 ? 0 : 0.5, w = tam * 0.5, k = luz * (0.85 + r() * 0.3), verts = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([a, b]) => { c.set(x, y, z).addScaledVector(l, a * w).addScaledVector(up, b * tam); return [c.x, c.y, c.z, u0 + (a + 1) / 4, v0 + b / 2, k * (0.72 + 0.28 * b)]; });
      for (const i of [0, 1, 2, 0, 2, 3]) { const v = verts[i]; P.push(v[0], v[1], v[2]); N.push(n.x, n.y, n.z); Q.push(v[3], v[4]); K.push(v[5], v[5], v[5]); }
    };
    f.pronta = () => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(Q, 2)); g.setAttribute('color', new T.Float32BufferAttribute(K, 3)); return g; };
    return f;
  }
  // Um punhado de raminhos em volta de um ponto, dentro de um raio.
  function punhado(f, r, x, y, z, raio, quantos, tam, topo = 0) {
    for (let i = 0; i < quantos; i++) { const b = r() * 2 - 1, a = r() * 6.283, s = sqrt(1 - b * b), dx = cos(a) * s, dy = b, dz = sin(a) * s, d = raio * (0.35 + 0.6 * r()), h = dy + topo; f(x + dx * d - dx * tam * 0.35, y + dy * d - dy * tam * 0.35, z + dz * d - dz * tam * 0.35, dx, dy + 0.35, dz, tam * (0.8 + r() * 0.45), entre(0.42 + 0.45 * d / raio + 0.26 * h, 0.3, 1.12), dx, dy + 0.45, dz); }
  }
  function galho(pontos, r0, r1, n = 10, lados = 9, raiz2 = 0) {
    const g = tubo(pontos, 1, n, lados), p = g.attributes.position, q = g.attributes.normal; for (let i = 0; i <= n; i++) { const t = i / n, rr = r0 + (r1 - r0) * t ** 0.8 + raiz2 * exp(-t * 14); for (let j = 0; j <= lados; j++) { const k = i * (lados + 1) + j; p.setXYZ(k, p.getX(k) + q.getX(k) * (rr - 1), p.getY(k) + q.getY(k) * (rr - 1), p.getZ(k) + q.getZ(k) * (rr - 1)); } } return g;
  }
  // Uma árvore do tamanho da do desenho simples: 3,3 m, com a copa de 1,1 m de raio.
  function modeloDeArvore(semente, simples) {
    const r = dado(semente), f = ramagem(r), pau = [], n = simples ? 6 : 10, torto = () => (r() - 0.5) * 0.16, topo = [torto(), 1.45, torto()];
    pau.push(galho([[0, -0.05, 0], [torto() * 0.6, 0.5, torto() * 0.6], [torto(), 1.0, torto()], topo], 0.125, 0.085, 12, 10, 0.06));
    for (let i = 0; i < n; i++) {
      const alto = i >= n - 2, a = i / (n - 2) * 6.283 + r() * 0.7, d = alto ? 0.18 * r() : 0.52 + r() * 0.16, x = cos(a) * d, z = sin(a) * d, y = alto ? 2.72 + 0.12 * (i % 2) : 2.05 + r() * 0.42, raio = alto ? 0.5 : 0.46 + r() * 0.1;
      pau.push(galho([[topo[0] * 0.8, 1.15 + r() * 0.3, topo[2] * 0.8], [x * 0.45 + torto() * 0.5, 1.62 + r() * 0.1, z * 0.45 + torto() * 0.5], [x, y - 0.1, z], [x * 1.18, y + 0.2, z * 1.18]], 0.05, 0.012, 9, 6)); punhado(f, r, x, y, z, raio, simples ? 26 : 46, simples ? 0.52 : 0.36, (y - 2.3) * 0.5);
    }
    return { pau: juntar(pau), copa: f.pronta() };
  }
  const CASCA = rua(comFoto('casca', { m: 0.9, foto: 0.85, relevo: 1.4, asp: [0.6, 0.35] }, { color: 0xd8c8b4 }));
  function plantar(g, lista) {
    const grupos = new Map(), m4 = new T.Matrix4(), q = new T.Quaternion(), cor = new T.Color(), acaso = dado(31);
    for (const [x, z, o] of lista) { const modeloN = o.simples ? 3 + floor(acaso() * 2) : floor(acaso() * 3), chave = modeloN + (o.flor || 'verde'); if (!grupos.has(chave)) grupos.set(chave, { n: modeloN, flor: o.flor, l: [] }); grupos.get(chave).l.push([x, z, o.escala || 1]); }
    const modelos = [];
    for (const { n, flor, l } of grupos.values()) {
      const m = modelos[n] || (modelos[n] = modeloDeArvore(77 + n * 13, n > 2)), a = new T.InstancedMesh(m.pau, CASCA, l.length), b = new T.InstancedMesh(m.copa, flor ? FLORES[flor] : VERDE, l.length);
      l.forEach(([x, z, e], i) => { m4.compose(V(x, 0, z), q.setFromAxisAngle(V(0, 1, 0), acaso() * 6.283), V(e, e * (0.95 + acaso() * 0.12), e)); a.setMatrixAt(i, m4); b.setMatrixAt(i, m4); const t = 0.86 + acaso() * 0.26; b.setColorAt(i, cor.setRGB(t * (0.92 + acaso() * 0.2), t, t * 0.9)); });
      for (const k of [a, b]) { k.castShadow = k.receiveShadow = true; k.computeBoundingSphere(); g.add(k); }
    }
  }
  // A flor miúda: cinco pétalas e o miolo.
  const FLORZINHA = (() => { const l = [], pet = new T.CircleGeometry(0.42, 8); pet.scale(0.8, 1, 1); pet.translate(0, 0.46, 0); { const p = pet.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, 0.35 * y * y); } } pet.computeVertexNormals(); for (let i = 0; i < 5; i++) l.push(pet.clone().rotateZ(i * 2 * PI / 5)); const g = juntar(l), n = g.attributes.position.count, meio = esf(0.17, 8, 6).translate(0, 0, 0.05).toNonIndexed(), t = juntar([g, meio]), c = new Float32Array(t.attributes.position.count * 3); for (let i = 0; i < c.length / 3; i++) c.set(i < n ? [1, 1, 1] : [1.1, 0.72, 0.12], i * 3); t.setAttribute('color', new T.BufferAttribute(c, 3)); return t; })();
  const PETALA = rua(std({ color: 0xffffff, roughness: 0.7, side: T.DoubleSide, vertexColors: true }));
  function florir(g, lista) {                   // lista: [x, y, z, raio, cor]
    if (!lista.length) return; const r = dado(12), n = lista.length * 3, m = new T.InstancedMesh(FLORZINHA, PETALA, n), m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), cor = new T.Color(); let i = 0;
    for (const [x, y, z, raio, c] of lista) for (let k = 0; k < 3; k++) { const a = r() * 6.283, d = raio * (k ? 0.9 : 0), s = raio * (0.62 + r() * 0.3); m4.compose(V(x + cos(a) * d, y + (r() - 0.3) * raio * 0.8, z + sin(a) * d), q.setFromEuler(e.set(-1.0 + (r() - 0.5) * 1.3, (r() - 0.5) * 3, r() * 6, 'YXZ')), V(s, s, s)); m.setMatrixAt(i, m4); m.setColorAt(i++, cor.set(c).multiplyScalar(0.8 + r() * 0.25)); }
    m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); g.add(m);
  }
  // Raminhos espalhados pela superfície de uma cerca viva.
  function arrepiar(f, r, m, porMetro, tam) {
    m.updateWorldMatrix(true, false); const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, p = geo.attributes.position, A = V(), B = V(), D = V(), n = V(), e1 = V(), e2 = V();
    for (let i = 0; i < p.count; i += 3) {
      A.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); B.fromBufferAttribute(p, i + 1).applyMatrix4(m.matrixWorld); D.fromBufferAttribute(p, i + 2).applyMatrix4(m.matrixWorld); n.crossVectors(e1.subVectors(B, A), e2.subVectors(D, A)); const area = n.length() / 2; if (area < 1e-6) continue; n.normalize(); if (n.y < -0.3) continue;
      let q = area * porMetro; q = floor(q) + (r() < q - floor(q) ? 1 : 0);
      for (let k = 0; k < q; k++) { let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const x = A.x + e1.x * u + e2.x * v, y = A.y + e1.y * u + e2.y * v, z = A.z + e1.z * u + e2.z * v; f(x - n.x * tam * 0.5, y - n.y * tam * 0.5, z - n.z * tam * 0.5, n.x + (r() - 0.5) * 1.2, n.y + r() * 0.8, n.z + (r() - 0.5) * 1.2, tam * (0.75 + r() * 0.5), entre(0.55 + y * 0.6, 0.5, 1.05), n.x, n.y + 0.5, n.z); }
    }
  }
  // O capim: tufos de folhas finas nos jardins, só onde se vê de perto.
  function capim(g) {
    const r = dado(5), P = [], N = [], K = [], c1 = [0.16, 0.27, 0.05], c2 = [0.50, 0.66, 0.20];
    for (let i = 0; i < 9; i++) { const a = r() * 6.283, d = r() * 0.05, h = 0.055 + r() * 0.055, x = cos(a) * d, z = sin(a) * d, b = r() * 6.283, cx = cos(b) * h * 0.5, cz = sin(b) * h * 0.5, w = 0.0035, lx = -sin(b) * w, lz = cos(b) * w, pts = [[x - lx, 0, z - lz, 0], [x + lx, 0, z + lz, 0], [x + cx * 0.35 + lx * 0.8, h * 0.6, z + cz * 0.35 + lz * 0.8, 0.6], [x + cx * 0.35 - lx * 0.8, h * 0.6, z + cz * 0.35 - lz * 0.8, 0.6], [x + cx, h, z + cz, 1]];
      for (const k of [0, 1, 2, 0, 2, 3, 3, 2, 4]) { const p = pts[k]; P.push(p[0], p[1], p[2]); N.push(0, 1, 0); for (let j = 0; j < 3; j++) K.push(c1[j] + (c2[j] - c1[j]) * p[3]); } }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(K, 3));
    const mat = rua(std({ color: 0xffffff, vertexColors: true, roughness: 0.75, side: T.DoubleSide })); mat.onBeforeCompile = p => { p.uniforms.uTempo = U.tempo; p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTempo;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 q = instanceMatrix[ 3 ].xyz; transformed.xz += vec2( 0.8, 0.5 ) * 0.10 * transformed.y * ( sin( uTempo * 1.3 + q.x + q.z * 0.7 ) + 0.4 * sin( uTempo * 3.7 + q.x * 5.0 ) ); }'); p.fragmentShader = p.fragmentShader.replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; mat.customProgramCacheKey = () => 'capim';
    const casas = [[-2.9, 8.3, -0.3, 4.3], [3.2, 8.8, 8.2, 12.8], [15.95, 26.95, -5.3, -0.7], [19.3, 23.8, 8.2, 12.8], [19.3, 25.5, -0.3, 4.3], [-4.5, 2.2, 8.2, 12.8], [7.45, 12.05, 13.3, 18.1], [-4.98, -3.02, 0.05, 4.2]], rua4 = C.areas[4], livre = (x, z) => abs(x - 14) > 2.4 && abs(z - 6.25) > 2.4 && !casas.some(c => x > c[0] && x < c[1] && z > c[2] && z < c[3]) && !rua4.partes.some(p => p.r ? hypot(x - p.cx, z - p.cz) < p.r + 0.1 : x > p.x1 - 0.1 && x < p.x2 + 0.1 && z > p.z1 - 0.1 && z < p.z2 + 0.1);
    const lugares = []; for (let i = 0; i < 60000 && lugares.length < 13000; i++) { const x = -6.5 + r() * 34, z = -7.5 + r() * 27; if (livre(x, z)) lugares.push([x, z]); }
    const m = new T.InstancedMesh(geo, mat, lugares.length), m4 = new T.Matrix4(), q = new T.Quaternion(), cor = new T.Color(); lugares.forEach(([x, z], i) => { const s = 0.7 + r() * 0.7; m4.compose(V(x, -0.02, z), q.setFromAxisAngle(V(0, 1, 0), r() * 6.283), V(s, s, s)); m.setMatrixAt(i, m4); const t = 0.75 + r() * 0.4; m.setColorAt(i, cor.setRGB(t * (0.9 + r() * 0.3), t, t * 0.8)); }); m.receiveShadow = true; m.computeBoundingSphere(); g.add(m);
  }

  // ---------- a rua: os telhados, os postes, os bancos, a escola ----------
  const barro = {};
  const telhaDe = cor => { if (barro[cor]) return barro[cor]; const c = new T.Color(cor), h = {}; c.getHSL(h); return barro[cor] = rua(melhorar(std({ color: h.h < 0.08 || h.h > 0.95 ? c.lerp(new T.Color(0xc07850), 0.5) : c.lerp(new T.Color(0x9a8a78), 0.35), roughness: 0.85 }), 'cimento', { m: 0.5, contraste: 0.9, relevo: 0.6, asp: [0.4, 0.5] })); };
  const fila = (pai, geo, mat, lista) => { if (!lista.length) return null; const m = new T.InstancedMesh(geo, mat, lista.length), m4 = new T.Matrix4(), q = new T.Quaternion(), um = V(1, 1, 1), cor = new T.Color(); lista.forEach(([p, giro, esc, tom], i) => { m4.compose(p, giro.isQuaternion ? giro : q.setFromEuler(giro), esc || um); m.setMatrixAt(i, m4); if (tom) m.setColorAt(i, cor.setScalar(tom)); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); pai.add(m); return m; };
  // As telhas da cumeeira e das quinas, as bocas das telhas no beiral e os caibros por baixo dele.
  function telhado(pai, { u1, u2, v1, v2, Y, h, cor }) {
    const mat = telhaDe(cor), r = dado(round(u1 * 7 + v1 * 13 + 99)), L = u2 - u1, W = v2 - v1, d = min(L, W) / 2, emX = L >= W, meio = [(u1 + u2) / 2, (v1 + v2) / 2], c1 = emX ? V(u1 + d, Y + h, meio[1]) : V(meio[0], Y + h, v1 + d), c2 = emX ? V(u2 - d, Y + h, meio[1]) : V(meio[0], Y + h, v2 - d);
    const capa = new T.CylinderGeometry(0.095, 0.078, 0.36, 10, 1, true, -PI / 2, PI); capa.rotateX(PI / 2).rotateZ(0); mat.side = T.DoubleSide;
    const l = [], olha = new T.Matrix4(), para = (a, b) => { const n = Math.ceil(a.distanceTo(b) / 0.31), dir = b.clone().sub(a).normalize(), cima = V(0, 1, 0), lado = V().crossVectors(cima, dir).normalize(), nor = V().crossVectors(dir, lado); olha.makeBasis(lado, nor, dir); const q = new T.Quaternion().setFromRotationMatrix(olha); for (let i = 0; i < n; i++) l.push([a.clone().addScaledVector(dir, (i + 0.5) * a.distanceTo(b) / n).add(V(0, -0.035 + 0.006 * (i % 2), 0)), q, null, 0.78 + r() * 0.4]); };
    para(c1, c2); for (const [x, z, c] of [[u1, v1, c1], [u2, v2, c2], ...(emX ? [[u1, v2, c1], [u2, v1, c2]] : [[u2, v1, c1], [u1, v2, c2]])]) para(V(x, Y, z), c);
    fila(pai, capa, mat, l);
    const boca = new T.CylinderGeometry(0.068, 0.058, 0.30, 9, 1, true, -PI / 2, PI).rotateX(PI / 2), b = [], incl = Math.atan2(h, d), passo = 0.165;
    for (const [n, em] of [[L, i => [V(u1 + i, Y, v1), 0]], [L, i => [V(u1 + i, Y, v2), PI]], [W, i => [V(u1, Y, v1 + i), PI / 2]], [W, i => [V(u2, Y, v1 + i), -PI / 2]]]) for (let i = passo / 2; i < n; i += passo) { const [p, g] = em(i); b.push([p.add(V(sin(g) * 0.10, 0.10 * Math.tan(incl) - 0.022, cos(g) * 0.10)), new T.Euler(-incl, g, 0, 'YXZ'), null, 0.72 + r() * 0.5]); }
    fila(pai, boca, mat, b);
    const caibro = [], pau = new T.BoxGeometry(0.045, 0.06, 0.16); for (const [n, em] of [[L, i => [u1 + i, v1 + 0.10, 0]], [L, i => [u1 + i, v2 - 0.10, 0]], [W, i => [u1 + 0.10, v1 + i, PI / 2]], [W, i => [u2 - 0.10, v1 + i, PI / 2]]]) for (let i = 0.2; i < n - 0.1; i += 0.42) { const [x, z, g] = em(i); caibro.push([V(x, Y - 0.108, z), new T.Euler(0, g, 0), null, 0.9 + r() * 0.2]); }
    fila(pai, pau, CAIBRO, caibro);
  }
  const CAIBRO = rua(comFoto('tabuas', { m: 0.8, foto: 0.6, contraste: 0.8 }, { color: 0x8a6240 })), FERRO = rua(std({ color: 0x232a2e, roughness: 0.52, metalness: 0.55, bumpMap: metalicos.escuro.bumpMap, bumpScale: 0.5 }));
  function poste(pai, x, z) {                   // de ferro fundido, com o globo de vidro leitoso na mesma altura
    const of = oficina(), p = [[0.001, 0], [0.145, 0], [0.145, 0.05], [0.125, 0.07], [0.125, 0.14], [0.105, 0.17], [0.110, 0.21], [0.085, 0.27], [0.060, 0.34], [0.068, 0.37], [0.056, 0.40], [0.046, 0.6], [0.040, 1.5], [0.036, 2.42], [0.052, 2.45], [0.052, 2.48], [0.036, 2.51], [0.036, 2.62], [0.060, 2.70], [0.095, 2.80], [0.120, 2.84], [0.118, 2.875], [0.001, 2.875]];
    of(torno(p, 24), FERRO); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; of(cil(0.0055, 0.0075, 1.9, 6), FERRO, cos(a) * 0.041, 1.45, sin(a) * 0.041); }
    of(torno([[0.10, 0], [0.125, 0.006], [0.11, 0.03], [0.06, 0.075], [0.03, 0.10], [0.018, 0.13], [0.026, 0.155], [0.012, 0.18], [0.001, 0.19]], 24), FERRO, 0, 3.155, 0); for (const l of [-1, 1]) of(tubo([[l * 0.035, 2.35, 0], [l * 0.13, 2.36, 0], [l * 0.16, 2.44, 0], [l * 0.10, 2.50, 0], [l * 0.085, 2.45, 0]], 0.008, 18, 7), FERRO);
    of(esf(0.165, 28, 20), globo, 0, 3.02, 0); const g = new T.Group(); g.position.set(x, 0, z); pai.add(g); of.pronta(g);
  }
  const RIPAS = rua(comFoto('tabuas', { m: 0.7, foto: 0.35, contraste: 0.9, relevo: 0.8, asp: [0.6, 0.2] }, { color: 0x9a6a3e }));
  function banco(b) {                           // os lados de ferro fundido, em curva, e as ripas de madeira
    const of = oficina(); for (let i = 0; i < 6; i++) of(caixaR(1.34, 0.026, 0.056, 0.008, 2), RIPAS, 0, 0.452 - 0.006 * sin(i / 5 * PI), -0.19 + i * 0.066); for (let i = 0; i < 5; i++) of(caixaR(1.34, 0.054, 0.024, 0.008, 2), RIPAS, 0, 0.555 + i * 0.068, 0.186 + i * 0.012, -0.17);
    for (const x of [-0.55, 0.55]) { of(tubo([[x, 0.012, -0.20], [x, 0.15, -0.165], [x, 0.30, -0.185], [x, 0.425, -0.20], [x, 0.430, 0], [x, 0.430, 0.155], [x, 0.60, 0.20], [x, 0.87, 0.250]], 0.016, 40, 8), FERRO); of(tubo([[x, 0.430, 0.155], [x, 0.30, 0.13], [x, 0.14, 0.165], [x, 0.012, 0.22]], 0.016, 20, 8), FERRO); of(tubo([[x, 0.17, -0.165], [x, 0.24, -0.06], [x, 0.19, 0.04], [x, 0.19, 0.145]], 0.009, 18, 6), FERRO); of(tubo([[x, 0.43, -0.19], [x, 0.56, -0.20], [x, 0.655, -0.14], [x, 0.645, 0.02], [x, 0.655, 0.205]], 0.013, 26, 8), FERRO); of(caixaR(0.036, 0.012, 0.36, 0.005, 2), RIPAS, x, 0.665, -0.02); for (const z of [-0.205, 0.225]) of(cil(0.024, 0.030, 0.016, 12), FERRO, x, 0.008, z); }
    of.pronta(b);
  }
  // Uma janela de fachada, com o quarto escuro atrás do vidro, folhas de veneziana e a floreira.
  const VIDRO = rua(fis({ color: 0x26323a, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.3 })), CAL = rua(pintado(std({ color: 0xf2efe6, roughness: 0.5 }), { mundo: true }));
  const persianas = {}, venezianaDe = cor => persianas[cor] || (persianas[cor] = rua(pintado(std({ color: cor, roughness: 0.45 }), { mundo: false })));
  function janelaDeFachada(p, x, y0, l, a, cor, of) {
    of(new T.BoxGeometry(l, a, 0.01), VIDRO, x, y0 + a / 2, 0.012); of(moldura(l - 0.02, a - 0.02, [[0, 0], [0, 0.030], [0.045, 0.034], [0.050, 0.05], [0.085, 0.05], [0.09, 0.012], [0.09, 0]]), CAL, x, y0 + a / 2, 0.008); of(caixaR(0.034, a, 0.034, 0.005, 2), CAL, x, y0 + a / 2, 0.024); of(caixaR(l, 0.034, 0.030, 0.005, 2), CAL, x, y0 + a * 0.55, 0.024); of(caixaR(l + 0.26, 0.05, 0.13, 0.010, 2), CAL, x, y0 - 0.09, 0.06);
    if (cor === undefined) return; const m = venezianaDe(cor); for (const s of [-1, 1]) { const w = l * 0.36, cx = x + s * (l / 2 + 0.10 + w / 2); of(moldura(w - 0.07, a - 0.07, [[0, 0], [0, 0.026], [0.035, 0.030], [0.036, 0]]), m, cx, y0 + a / 2, 0.004); for (let i = 0; i < 13; i++) of(new T.BoxGeometry(w - 0.06, 0.055, 0.008), m, cx, y0 + 0.07 + i * (a - 0.14) / 12, 0.014, -0.6); }
  }
  function porta(p, x, l, a, cor, of) {
    const m = venezianaDe(cor), P = [[-0.030, 0], [-0.026, 0.007], [-0.014, 0.009], [-0.004, 0.004], [0, 0]]; of(new T.BoxGeometry(l, a, 0.03), m, x, a / 2 + 0.03, 0.012);
    for (const s of [-1, 1]) for (const [y0, y1] of [[0.12, 0.38], [0.46, 0.92]]) { const L = l / 2 - 0.13, H = (y1 - y0) * a - 0.06; of(moldura(L, H, P), m, x + s * l / 4, (y0 + y1) / 2 * a + 0.03, 0.027); of(caixaR(L - 0.08, H - 0.08, 0.02, 0.006, 2), m, x + s * l / 4, (y0 + y1) / 2 * a + 0.03, 0.024); }
    of(new T.BoxGeometry(0.008, a, 0.034), FERRO, x, a / 2 + 0.03, 0.012); of(moldura(l, a * 2 + 0.06, [[0, 0], [0, 0.036], [0.08, 0.040], [0.095, 0.055], [0.11, 0.05], [0.115, 0]]), CAL, x, 0, 0.008); of(esf(0.022, 14, 10), M.latao, x + 0.05, 1.02, 0.055); of(cil(0.030, 0.030, 0.006, 18).rotateX(PI / 2), M.latao, x + 0.05, 1.02, 0.030); of(new T.BoxGeometry(l + 0.3, 0.05, 0.30), GRANITO, x, 0.025, 0.12);
  }
  const GRANITO = rua(comFoto('cimento', { m: 0.9, mundo: true, foto: 0, contraste: 0.7, relevo: 0.9, asp: [0.5, 0.35] }, { color: 0xb9b4a8 }));
  // A escola: o painel pintado sai, e entram a porta, as janelas, o letreiro e o barrado de verdade.
  function escola(p, L, altura, tecla) {
    const velho = p.children.find(m => m.isMesh && m.geometry.type === 'PlaneGeometry'); if (velho) p.remove(velho); const of = oficina(), azul = 0x2f5f9a;
    porta(p, 0, 0.96, 2.08, azul, of); for (const s of [-1, 1]) janelaDeFachada(p, s * 1.36, 1.0, 0.72, 1.02, azul, of);
    of(new T.BoxGeometry(L + 0.02, 0.40, 0.03), BARRADO, 0, 0.20, 0.006); of(caixaR(L - 0.5, 0.52, 0.06, 0.012, 2), venezianaDe(azul), 0, altura - 0.44, 0.03); of.pronta(p);
    const m = nova(p, new T.PlaneGeometry(L - 0.56, 0.46), rua(std({ roughness: 0.5, map: J.texturaCanvas(1024, 130, (c, l, a) => { c.fillStyle = '#2f5f9a'; c.fillRect(0, 0, l, a); c.strokeStyle = '#f3ecd8'; c.lineWidth = 4; c.strokeRect(8, 8, l - 16, a - 16); tecla(c, 'ESCOLA', l / 2, a / 2 + 5, 92, '#ffffff', l - 60); }) })), 0, altura - 0.44, 0.061); m.castShadow = false;
  }
  const BARRADO = rua(melhorar(std({ color: 0x3d6f9f, roughness: 0.8 }), 'reboco', { m: 1.4, mundo: true, contraste: 0.4, relevo: 0.8 }));

  // ---------- o carro ----------
  // A carroceria é esculpida (com os vãos das rodas e os para-lamas), pintada e envernizada; a cabine é a mesma de antes, para quem
  // vai dentro ver a rua do mesmo jeito, só que mais estreita em cima. As medidas de fora são as de sempre.
  function carro(c, hex) {
    const f = [...c.children]; if (f.length !== 43) return; const lat = [], tinta = rua(fis({ color: new T.Color(hex).multiplyScalar(0.72), metalness: 0.55, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25 })), dosDois = tinta.clone(); dosDois.side = T.DoubleSide; rua(dosDois);
    const preto = rua(std({ color: 0x15171a, roughness: 0.62 })), pneu = rua(std({ color: 0x141414, roughness: 0.92 })), cromo = rua(std({ color: 0xd4d8dc, metalness: 1, roughness: 0.14 })), liga = rua(std({ color: 0xaeb4ba, metalness: 0.9, roughness: 0.3 })), lente = rua(fis({ color: 0xf4f8fa, roughness: 0.03, transparent: true, opacity: 0.32, clearcoat: 1, depthWrite: false })), luz = rua(std({ color: 0xffffff, emissive: 0xfff2d6, emissiveIntensity: 1.4 })), freio = rua(fis({ color: 0x9a0f12, roughness: 0.12, clearcoat: 1, emissive: 0x6a0508, emissiveIntensity: 0.9 })), seta = rua(fis({ color: 0xc96a12, roughness: 0.15, clearcoat: 1, emissive: 0x5a2404, emissiveIntensity: 0.5 }));
    const smax = (a, b, k) => -une(-a, -b, k), larg = (x, y) => 0.728 - 0.075 * suave((abs(x) - 1.05) / 0.62) - 0.40 * max(0, y - 0.70) ** 2 - 0.35 * max(0, 0.45 - y) ** 2, alto = x => x > 0.9 ? 0.95 - 0.165 * ((x - 0.9) / 0.78) ** 1.7 : x < -1.35 ? 0.95 - 0.35 * (x + 1.35) ** 2 : 0.95, frente = (y, z) => 1.72 - 0.16 * (z / 0.73) ** 2 - 0.75 * max(0, y - 0.60) ** 2 - 0.5 * max(0, 0.42 - y) ** 2, atras = (y, z) => 1.68 - 0.10 * (z / 0.73) ** 2 - 0.55 * max(0, y - 0.68) ** 2 - 0.5 * max(0, 0.42 - y) ** 2;
    const forma = (x, y, z) => {
      const Z = abs(z); let d = smax(x > 0 ? x - frente(y, z) : -x - atras(y, z), Z - larg(x, y), 0.12); d = smax(d, smax(y - alto(x), 0.21 - y, 0.05), 0.085);
      d -= 0.007 * exp(-(((y - 0.735) / 0.022) ** 2)) * suave((1.5 - abs(x)) / 0.4);
      for (const rx of [-1.02, 1.04]) { const r = hypot(x - rx, y - 0.30); d = une(d, max(abs(r - 0.372) - 0.016, Z - 0.742, 0.24 - y, 0.5 - Z), 0.035); d = tira(d, max(r - 0.350, 0.44 - Z), 0.02); } return d;
    };
    const casco = esculpir(forma, [-1.82, 0.14, -0.84], [1.86, 1.02, 0.84], 0.0235), of = oficina(), zDe = (x, y) => { let a = 0.45, b = 0.85; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (forma(x, y, m) < 0) a = m; else b = m; } return a; }; of(casco, tinta);
    const afina = g => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) * (1 - 0.13 * suave((y - 0.93) / 0.46))); } g.computeVertexNormals(); return g; };
    const assar = m => { m.updateMatrix(); const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1); m.geometry = afina(g); };
    for (const i of [0, 2, 19, 20, 21, 22, 23, 25, 26, 27, 28, 29, 30, 31, 32, 34, 35, 36, 37, 38, 39, 40, 41]) c.remove(f[i]);
    for (let i = 3; i < 9; i++) { assar(f[i]); f[i].material = i % 3 === 0 ? dosDois : tinta; } for (let i = 13; i < 19; i++) { assar(f[i]); lat.push(f[i]); }
    const vidro = rua(fis({ color: 0x9fb8bc, roughness: 0.02, transparent: true, opacity: 0.20, clearcoat: 1, clearcoatRoughness: 0.01, depthWrite: false, side: T.DoubleSide, envMapIntensity: 1.2 })); for (const m of lat) m.material = vidro;
    { const t = caixaR(1.46, 0.055, 1.155, 0.026, 7), p = t.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.026 * (1 - (p.getZ(i) / 0.58) ** 2) * (1 - (p.getX(i) / 0.74) ** 2)); t.computeVertexNormals(); of(F.costurar(t), tinta, -0.36, 1.352, 0); of(new T.BoxGeometry(1.36, 0.01, 1.05), std({ color: 0xb9b6ae, roughness: 0.95 }), -0.36, 1.322, 0); }
    // as borrachas das janelas e as frestas das portas
    for (const s of [-1, 1]) {
      for (const J0 of [[[-1.36, 0.945], [-1.06, 1.27], [-0.44, 1.29], [-0.44, 0.945]], [[-0.36, 0.945], [-0.36, 1.29], [0.28, 1.29], [0.84, 0.945]]]) J0.forEach((a, i) => { const b = J0[(i + 1) % 4]; of(afina(tubo([[a[0], a[1], s * 0.634], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, s * 0.634], [b[0], b[1], s * 0.634]], 0.010, 6, 6)), preto); });
      const linha = (pts, r = 0.0042) => of(tubo(pts.map(([x, y]) => [x, y, s * (zDe(x, y) + 0.0004)]), r, 26, 5), preto);
      linha([[-0.40, 0.255], [-0.40, 0.4], [-0.40, 0.6], [-0.40, 0.8], [-0.40, 0.93]]); linha([[0.80, 0.93], [0.79, 0.8], [0.70, 0.6], [0.64, 0.4], [0.62, 0.255]]); linha([[-1.26, 0.93], [-1.10, 0.80], [-0.78, 0.68], [-0.66, 0.55], [-0.62, 0.40], [-0.62, 0.255]]); linha([[-0.62, 0.255], [-0.3, 0.255], [0.2, 0.255], [0.62, 0.255]]);
      for (const x of [-0.60, 0.60 - 0.36]) { const z = zDe(x, 0.82); of(caixaR(0.150, 0.022, 0.022, 0.010, 3), cromo, x, 0.822, s * (z + 0.016)); of(caixaR(0.110, 0.034, 0.010, 0.004, 2), preto, x, 0.822, s * z); }
      of(caixaR(0.115, 0.082, 0.150, 0.034, 5), tinta, 0.735, 1.010, s * 0.775); of(caixaR(0.012, 0.060, 0.118, 0.005, 2), cromo, 0.678, 1.010, s * 0.778); of(caixaR(0.05, 0.022, 0.12, 0.010, 2), preto, 0.75, 0.965, s * 0.68);
      of(caixaR(2.0 * 0.62, 0.045, 0.030, 0.012, 3), preto, 0.01, 0.235, s * 0.668);
      // o farol e a lanterna
      { const z = s * 0.50, x = frente(0.70, z); of(esf(1, 22, 14), cromo, x - 0.075, 0.695, z, 0, 0, 0, V(0.075, 0.058, 0.135)); of(esf(0.030, 16, 12), luz, x - 0.030, 0.695, z - s * 0.030); of(esf(0.022, 14, 10), luz, x - 0.045, 0.697, z + s * 0.050); of(esf(1, 24, 16), lente, x - 0.070, 0.695, z, 0, -s * 0.24, 0, V(0.090, 0.066, 0.148)); of(caixaR(0.03, 0.030, 0.075, 0.012, 3), seta, x - 0.035, 0.60, s * 0.545, 0, -s * 0.3, 0); }
      { const z = s * 0.545, x = -atras(0.74, z); of(caixaR(0.07, 0.175, 0.185, 0.030, 5), freio, x + 0.022, 0.735, z, 0, -s * 0.22, 0); of(caixaR(0.03, 0.030, 0.150, 0.010, 3), rua(fis({ color: 0xf0efe8, roughness: 0.15, clearcoat: 1 })), x - 0.004, 0.690, z, 0, -s * 0.22, 0); }
      of(caixaR(0.30, 0.014, 0.014, 0.004, 2), preto, 0.90, 0.985, s * 0.24, 0, s * 0.95, 0.10);   // o limpador do para-brisa
    }
    // a grade, a entrada de ar, os para-choques e as placas (que ficam onde estavam)
    of(caixaR(0.045, 0.075, 0.66, 0.018, 4), preto, 1.705, 0.690, 0); for (const y of [0.675, 0.706]) of(caixaR(0.012, 0.007, 0.60, 0.003, 2), cromo, 1.728, y, 0); of(cil(0.034, 0.034, 0.012, 24).rotateZ(PI / 2), cromo, 1.732, 0.690, 0); of(caixaR(0.05, 0.085, 0.80, 0.022, 4), preto, 1.690, 0.300, 0); of(caixaR(0.05, 0.10, 0.92, 0.022, 4), preto, -1.655, 0.290, 0); of(cil(0.022, 0.022, 0.10, 14).rotateZ(PI / 2), cromo, -1.70, 0.245, 0.38);
    for (const s of [-1, 1]) of(caixaR(0.022, 0.150, 0.44, 0.008, 2), preto, s > 0 ? 1.728 : -1.692, 0.44, 0); f[24].position.x = -1.7045; f[33].position.x = 1.7405; for (const i of [24, 33]) f[i].position.y = 0.44;
    // as rodas: o pneu, a roda de liga com cinco raios duplos, o disco do freio
    const P = [[0.196, -0.088], [0.212, -0.100], [0.262, -0.103], [0.288, -0.092], [0.299, -0.074], [0.300, -0.060], [0.2945, -0.057], [0.2945, -0.050], [0.300, -0.047], [0.300, -0.018], [0.2945, -0.015], [0.2945, -0.008], [0.300, -0.005]], perfil = [...P, ...P.slice().reverse().map(([r, y]) => [r, -y])];
    for (const rx of [-1.02, 1.04]) for (const s of [-1, 1]) {
      const r = oficina(), g = new T.Group(); g.position.set(rx, 0.30, s * 0.632); g.rotation.x = s * PI / 2; c.add(g); r(torno(perfil, 44), pneu); r(torno([[0.200, -0.088], [0.186, -0.080], [0.180, 0.05], [0.190, 0.086], [0.202, 0.094], [0.204, 0.086]], 44), dosLados(liga)); r(cil(0.135, 0.135, 0.012, 32), std({ color: 0x6d7276, metalness: 0.8, roughness: 0.35 }), 0, 0.012, 0); r(cil(0.17, 0.17, 0.01, 28), preto, 0, -0.03, 0);
      for (let i = 0; i < 5; i++) for (const d of [-0.13, 0.13]) { const a = i / 5 * 2 * PI + d; r(caixaR(0.150, 0.022, 0.026, 0.007, 3), liga, cos(a) * 0.112, 0.068, -sin(a) * 0.112, 0, a - d * 0.9, 0.05); } r(cil(0.046, 0.052, 0.036, 26), liga, 0, 0.068, 0); r(cil(0.026, 0.028, 0.010, 20), cromo, 0, 0.090, 0); for (let i = 0; i < 5; i++) { const a = (i + 0.5) / 5 * 2 * PI; r(cil(0.0055, 0.0055, 0.012, 6), cromo, cos(a) * 0.036, 0.088, sin(a) * 0.036); }
      r.pronta(g);
    }
    for (const m of of.pronta(c)) if (m.material === lente) { m.castShadow = false; m.renderOrder = 4; }
  }
  const dosLados = m => { const k = m.clone(); k.side = T.DoubleSide; return rua(k); };

  // ---------- os bichos da praça ----------
  // O pelo: dez cascas finas, cada uma um pouco para fora da outra, das quais só sobram os fios. A cor vem da foto e do desenho do corpo.
  const PELO = rua(comFoto('pelo', { m: 0.30, foto: 0.3, contraste: 1, relevo: 0.5, asp: [0.2, 0.7] }, { vertexColors: true, color: 0xd6a263 })), antesDoPelo = PELO.onBeforeCompile;
  PELO.onBeforeCompile = (p, r) => {
    antesDoPelo(p, r); p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nattribute float camada; varying float vCamada;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vCamada = camada; transformed += ( objectNormal + vec3( 0.0, -0.55, 0.25 ) * camada ) * camada * 0.0105;');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCamada; float fio( vec2 u ) { return fract( sin( dot( floor( u ), vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }').replace('#include <map_fragment>', '#include <map_fragment>\n { vec3 a = abs( vFace ); vec2 q = ( a.y >= a.x && a.y >= a.z ? vOnde.xz : a.x >= a.z ? vOnde.zy : vOnde.xy ) * 520.0; if ( vCamada > 0.02 && fio( q ) < vCamada * 0.98 ) discard; diffuseColor.rgb *= 0.62 + 0.5 * vCamada; }');
  }; PELO.customProgramCacheKey = () => 'pelo';
  function peludo(pai, geo, camadas = 10) {
    const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, r = new T.BufferGeometry(); for (const [nome, k] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) { const a = new Float32Array(n * k * camadas); for (let i = 0; i < camadas; i++) a.set(g.attributes[nome].array, i * n * k); r.setAttribute(nome, new T.BufferAttribute(a, k)); }
    const c = new Float32Array(n * camadas); for (let i = 0; i < camadas; i++) c.fill(i / (camadas - 1) * 0.94, i * n, (i + 1) * n); r.setAttribute('camada', new T.BufferAttribute(c, 1)); const m = nova(pai, r, PELO); m.castShadow = false; const s = nova(pai, g, std({ color: 0x8a5a2c })); s.material.colorWrite = false; s.material.depthWrite = false; return m;   // (a sombra é a do corpo liso: a segunda malha só serve para isso)
  }
  function cachorro({ cao, cabecaDoCao, rabo, lingua }) {
    const limpa = (g, fica) => { for (const m of [...g.children]) if (m.isMesh && m !== fica) g.remove(m); }; limpa(cao); limpa(cabecaDoCao, lingua); limpa(rabo);
    const caramelo = [1, 1, 1], creme = [1.30, 1.42, 1.62], escuro = [0.55, 0.50, 0.46], mis = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
    const corpo = esculpir((x, y, z) => {
      const X = abs(x); let d = osso(x, y, z, [0, 0.155, 0.100], [0, 0.335, -0.052], 0.098, 0.080); d = une(d, ovo(x, y, z, [0, 0.290, -0.090], [0.076, 0.092, 0.070]), 0.05); d = une(d, osso(x, y, z, [0, 0.36, -0.075], [0, 0.485, -0.122], 0.064, 0.054), 0.05);
      d = une(d, ovo(X, y, z, [0.082, 0.112, 0.070], [0.052, 0.090, 0.098]), 0.030); d = une(d, osso(X, y, z, [0.108, 0.036, 0.080], [0.112, 0.024, -0.055], 0.024, 0.023), 0.022); d = une(d, ovo(X, y, z, [0.112, 0.022, -0.072], [0.028, 0.021, 0.038]), 0.016);
      d = une(d, osso(X, y, z, [0.062, 0.275, -0.105], [0.058, 0.150, -0.142], 0.042, 0.026), 0.035); d = une(d, osso(X, y, z, [0.058, 0.150, -0.142], [0.058, 0.040, -0.150], 0.0245, 0.021), 0.012); return une(d, ovo(X, y, z, [0.058, 0.023, -0.170], [0.029, 0.022, 0.040]), 0.016);
    }, [-0.18, -0.02, -0.24], [0.18, 0.56, 0.24], 0.0115);
    colorir(corpo, (x, y, z) => { let c = mis(caramelo, creme, suave((-z - 0.115) / 0.05) * suave((y - 0.17) / 0.08) * suave((0.42 - y) / 0.06)); c = mis(c, creme, suave((0.075 - y) / 0.045) * 0.9); return mis(c, escuro, 0.35 * suave((z - 0.02) / 0.1) * suave((y - 0.22) / 0.1)); }); peludo(cao, corpo);
    for (const s of [-1, 1]) for (const [x, z] of [[0.058, -0.206], [0.112, -0.107]]) for (const d of [-0.011, 0, 0.011]) nova(cao, esf(0.0042, 8, 6), CASCO, s * x + d, 0.014, z).scale.set(1, 1, 1.8);
    const crista = nova(cao, new T.TorusGeometry(0.062, 0.0075, 10, 44), std({ color: 0xa3231f, roughness: 0.6 }), 0, 0.436, -0.103); crista.rotation.x = PI / 2 - 0.36; nova(cao, cil(0.013, 0.013, 0.003, 18).rotateX(PI / 2), M.latao, 0, 0.402, -0.161);   // a coleira
    const cabeca = esculpir((x, y, z) => {
      const X = abs(x); let d = ovo(x, y, z, [0, 0.014, 0.004], [0.074, 0.066, 0.082]); d = une(d, osso(x, y, z, [0, -0.012, -0.055], [0, -0.024, -0.142], 0.043, 0.0285), 0.040); d = une(d, ovo(X, y, z, [0.034, -0.016, -0.040], [0.034, 0.034, 0.040]), 0.025); d = une(d, ovo(X, y, z, [0.034, 0.048, -0.058], [0.022, 0.012, 0.018]), 0.022); d = une(d, osso(x, y, z, [0, -0.052, -0.040], [0, -0.062, -0.112], 0.026, 0.0165), 0.012);
      return tira(d, max(abs(y + 0.049) - 0.0045, z + 0.062, X - 0.05), 0.006);
    }, [-0.11, -0.11, -0.20], [0.11, 0.11, 0.11], 0.0078);
    colorir(cabeca, (x, y, z) => { let c = mis(caramelo, creme, suave((-z - 0.085) / 0.05) * suave((0.012 - y) / 0.03)); if (y < -0.045 && y > -0.054 && z < -0.05) c = [0.28, 0.17, 0.15]; return mis(c, escuro, 0.45 * suave((y - 0.0) / 0.02) * suave((-z - 0.10) / 0.04)); }); peludo(cabecaDoCao, cabeca, 7);
    const orelha = esculpir((x, y, z) => ovo(x, y, z, [0, -0.048, 0], [0.0125, 0.062, 0.036]) , [-0.03, -0.13, -0.05], [0.03, 0.03, 0.05], 0.0075); colorir(orelha, (x, y) => mis([0.80, 0.74, 0.70], escuro, suave(-y / 0.1)));
    for (const s of [-1, 1]) {
      const g = new T.Group(); g.position.set(s * 0.066, 0.056, 0.012); g.rotation.set(-0.25, s * 0.35, s * 0.42); cabecaDoCao.add(g); peludo(g, orelha, 7);
      const olho = new T.Group(); olho.position.set(s * 0.0365, 0.026, -0.0745); cabecaDoCao.add(olho); nova(olho, esf(0.0125, 18, 14), std({ color: 0x1b0f08, roughness: 0.6 }), 0, 0, 0.0015); nova(olho, esf(0.0112, 20, 16), OLHO, 0, 0, -0.0018);
    }
    { const n = esculpir((x, y, z) => tira(une(ovo(x, y, z, [0, 0, 0], [0.0185, 0.0125, 0.0130]), ovo(x, y, z, [0, -0.010, 0.002], [0.007, 0.010, 0.010]), 0.008), hypot(abs(x) - 0.0085, y + 0.001, z + 0.013) - 0.0042, 0.003), [-0.03, -0.03, -0.024], [0.03, 0.022, 0.024], 0.0035); nova(cabecaDoCao, n, FOCINHO, 0, -0.013, -0.168); }
    lingua.geometry = caixaR(0.030, 0.007, 0.066, 0.0034, 4); lingua.geometry.rotateX(-0.22); lingua.position.z = -0.128; lingua.material = std({ color: 0xc9596a, roughness: 0.35 });
    const cauda = esculpir((x, y, z) => { let d = osso(x, y, z, [0, -0.01, -0.03], [0, 0.055, 0.075], 0.027, 0.023); return une(d, osso(x, y, z, [0, 0.055, 0.075], [0, 0.150, 0.095], 0.023, 0.010), 0.02); }, [-0.05, -0.06, -0.08], [0.05, 0.19, 0.14], 0.010); colorir(cauda, (x, y) => mis(caramelo, creme, suave((y - 0.10) / 0.05))); peludo(rabo, cauda, 9);
  }
  const CASCO = std({ color: 0x2a211c, roughness: 0.4 }), OLHO = fis({ color: 0x2b1407, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02 }), FOCINHO = std({ color: 0x17100e, roughness: 0.32 });
  const PENA = rua(fis({ color: 0xffffff, vertexColors: true, roughness: 0.6, sheen: 0.4, sheenRoughness: 0.4, sheenColor: 0x7aa58c }));
  let doPombo = null;
  function pombo({ p, asas, cab }) {
    if (!doPombo) {
      const cinza = [0.27, 0.30, 0.35], claro = [0.42, 0.45, 0.50], chumbo = [0.10, 0.115, 0.145], verde = [0.06, 0.17, 0.12], roxo = [0.19, 0.09, 0.19], mis = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
      const corpo = colorir(esculpir((x, y, z) => { let d = ovo(x, y - 0.12 * (0.01 - z) * 0.5, z, [0, 0.094, 0.004], [0.050, 0.046, 0.088]); d = une(d, osso(x, y, z, [0, 0.112, -0.050], [0, 0.166, -0.080], 0.035, 0.0215), 0.03); return une(d, max(ovo(x, y, z, [0, 0.082, 0.118], [0.030, 0.0075, 0.066])), 0.02); }, [-0.07, 0.03, -0.12], [0.07, 0.21, 0.20], 0.0072), (x, y, z) => { const v = (1 + sin(x * 900 + z * 300) * sin(z * 700)) * 0.03; let c = mis(cinza, claro, suave((0.08 - y) / 0.03)); c = mis(c, y > 0.133 ? verde : roxo, suave((y - 0.108) / 0.02) * suave((-z - 0.035) / 0.02)); return mis(c, chumbo, suave((z - 0.155) / 0.012)).map(k => k + v * 0.6); });
      const cabeca = colorir(esculpir((x, y, z) => une(ovo(x, y, z, [0, 0, 0], [0.0205, 0.0205, 0.0235]), osso(x, y, z, [0, -0.002, -0.014], [0, -0.006, -0.028], 0.010, 0.006), 0.01), [-0.03, -0.03, -0.045], [0.03, 0.03, 0.03], 0.0055), () => [0.16, 0.18, 0.225]);
      const asa = colorir(esculpir((x, y, z) => ovo(x, y + 0.10 * (x - 0.05) ** 2 * 6, z, [0.060, 0, 0.026 + 0.0], [0.070 + 0.02 * suave(z / 0.05), 0.0095, 0.050 + 0.030 * suave((z) / 0.06)]), [-0.02, -0.04, -0.04], [0.16, 0.03, 0.13], 0.0085), (x, y, z) => { const b = max(exp(-(((z - 0.052 - 0.1 * x * x) / 0.0065) ** 2)), exp(-(((z - 0.080 - 0.1 * x * x) / 0.0065) ** 2))); return mis(mis(claro, cinza, 0.3), chumbo, max(b, suave((x - 0.095) / 0.02) * 0.9)); });
      doPombo = { corpo, cabeca, asa, bico: cil(0.0012, 0.0052, 0.022, 10).rotateX(-PI / 2 - 0.25), pe: std({ color: 0xb5453f, roughness: 0.6 }), olho: fis({ color: 0xc4541a, roughness: 0.1, clearcoat: 1 }) };
    }
    const d = doPombo; for (const m of [...p.children]) if (m.isMesh && m !== cab) p.remove(m); nova(p, d.corpo, PENA); cab.geometry = d.cabeca; cab.material = PENA; nova(cab, d.bico, CASCO, 0, -0.007, -0.036); nova(cab, esf(0.0042, 8, 6), std({ color: 0xe8e4da, roughness: 0.6 }), 0, 0.001, -0.029).scale.set(1.3, 0.7, 1);
    for (const s of [-1, 1]) { nova(cab, esf(0.0040, 12, 8), d.olho, s * 0.0180, 0.004, -0.008); nova(cab, esf(0.0021, 8, 6), CASCO, s * 0.0205, 0.004, -0.0085); nova(p, cil(0.0032, 0.0028, 0.048, 8), d.pe, s * 0.018, 0.026, 0.012); for (const a of [-0.5, 0, 0.5, PI]) nova(p, cil(0.0022, 0.0016, a === PI ? 0.013 : 0.022, 6).rotateX(-PI / 2).translate(0, 0, a === PI ? -0.0065 : -0.011).rotateY(a), d.pe, s * 0.018, 0.0035, 0.012); }
    asas.forEach((o, i) => { for (const m of [...o.children]) o.remove(m); const m = nova(o, d.asa, PENA, 0, 0, -0.01); if (!i) m.scale.x = -1; });
  }
  // O braço que chega a um lugar, com a mão e os dedos postos nele: serve para quem toca violão e para quem leva a mão à testa.
  // Põe o nó do dedo do meio em `no`, com a mão apontada para `f` e o indicador para o lado `s`; o cotovelo vai para o lado de `polo`.
  // (`pontas`: onde fica a ponta de cada dedo)
  function mover(O, d, l, no, f, s, polo, pontas) {
    const P = n => V(...d.ossos.find(o => o.n === n).p), Q = () => new T.Quaternion(), dir = (p, q) => q.clone().sub(p).normalize(), reto = (v, u) => v.addScaledVector(u, -v.dot(u)).normalize();
    const base = (f, s) => { f = f.clone().normalize(); s = reto(s.clone(), f); return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(f, s, V().crossVectors(f, s))); };
    const S = P('upperarm_' + l), C = P('lowerarm_' + l), H = P('hand_' + l), M = P('middle_01_' + l), L1 = S.distanceTo(C), L2 = C.distanceTo(H), f0 = dir(H, M), s0 = reto(P('index_01_' + l).sub(P('pinky_01_' + l)), f0), palma = V().crossVectors(f0, s0).multiplyScalar(l === 'l' ? 1 : -1);
    const alvo = no.clone().addScaledVector(f.clone().normalize(), -H.distanceTo(M)), r = alvo.clone().sub(S), D = min(r.length(), L1 + L2 - 0.003); r.normalize(); reto(polo, r);
    const a = (L1 * L1 - L2 * L2 + D * D) / (2 * D), C2 = S.clone().addScaledVector(r, a).addScaledVector(polo, sqrt(max(0, L1 * L1 - a * a))), H2 = S.clone().addScaledVector(r, D);
    const q1 = Q().setFromUnitVectors(dir(S, C), dir(S, C2)), qm = base(f, s).multiply(base(f0, s0).invert()), d1 = dir(C, H).applyQuaternion(q1), q2 = Q().setFromUnitVectors(d1, dir(C2, H2)).multiply(q1);
    { const e = dir(C2, H2), t = qm.clone().multiply(q2.clone().invert()), k = 2 * Math.atan2(V(t.x, t.y, t.z).dot(e), t.w); q2.premultiply(Q().setFromAxisAngle(e, Math.atan2(sin(k), cos(k)) * 0.5)); }   // (o antebraço divide com o pulso o giro da mão)
    O['upperarm_' + l].quaternion.copy(q1); O['lowerarm_' + l].quaternion.copy(q1.clone().invert().multiply(q2)); O['lowerarm_' + l].userData.base = O['lowerarm_' + l].quaternion.clone(); O['hand_' + l].quaternion.copy(q2.clone().invert().multiply(qm));
    // Cada dedo dobra nas três juntas até a ponta chegar ao lugar dela, começando de solto e sem dobrar para trás.
    for (const [dedo, ponta] of Object.entries(pontas)) {
      const nos = [1, 2, 3].map(i => `${dedo}_0${i}_${l}`), p = nos.map(P), polegar = dedo === 'thumb'; p.push(p[2].clone().addScaledVector(dir(p[1], p[2]), polegar ? 0.026 : 0.021));
      const quer = ponta.clone().sub(H2).applyQuaternion(qm.clone().invert()).add(H), eixo = p.slice(0, 3).map((q, i) => V().crossVectors(dir(q, p[i + 1]), polegar ? s0.clone().negate().addScaledVector(palma, 0.5) : palma).normalize()), lado = polegar ? f0 : palma;
      const giros = v => [Q().setFromAxisAngle(lado, v[1]).multiply(Q().setFromAxisAngle(eixo[0], v[0])), Q().setFromAxisAngle(eixo[1], v[2]), Q().setFromAxisAngle(eixo[2], polegar ? v[3] : v[2] * 0.6)];
      const custo = v => { const q = Q(), t = p[0].clone(); giros(v).forEach((r, i) => { q.multiply(r); t.add(p[i + 1].clone().sub(p[i]).applyQuaternion(q)); }); return t.distanceToSquared(quer) + 2e-6 * (v[0] * v[0] + 4 * v[1] * v[1] + (v[2] - 0.6) ** 2 + (v[3] - 0.3) ** 2); };
      const faixa = polegar ? [[-0.7, 0.9], [-1.4, 1.4], [-0.1, 1.0], [-0.2, 1.1]] : [[-0.5, 1.5], [-0.3, 0.3], [0.05, 1.75], [0, 0]], v = [0.3, 0, 0.6, polegar ? 0.3 : 0]; let c = custo(v);
      for (let passo = 0.4; passo > 0.004; passo *= 0.6) for (let n = 0; n < 6; n++) for (let i = 0; i < 4; i++) for (const e of [-passo, passo]) { const w = v.slice(); w[i] = min(faixa[i][1], max(faixa[i][0], w[i] + e)); const k = custo(w); if (k < c) { c = k; v[i] = w[i]; } }
      giros(v).forEach((q, i) => { O[nos[i]].quaternion.copy(q); O[nos[i]].userData.base = q; O[nos[i]].userData.eixo = eixo[i]; });
    }
  }

  // O violão, no colo de quem toca, com o braço na altura da mão esquerda.
  // (a boca do violão fica em `boca`. Os dois braços são dobrados até as mãos chegarem nele: a direita dele por cima da caixa, com os dedos
  //  nas cordas, entre a boca e o cavalete; a esquerda por baixo do braço do violão, com o polegar atrás e as pontas dos dedos nas cordas)
  function violao(corpo, O, d) {
    const E = 1.9, boca = V(-0.02, 0.905, -0.150), mao = V(-0.465, 1.055, -0.262), y = mao.clone().sub(boca).normalize(), z = V(0.05, 0.12, -1), x = V().crossVectors(y, z).normalize(); z.crossVectors(x, y);
    const g = por('violao', corpo, 0, 0, 0, 0, E); g.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)); g.position.copy(boca).addScaledVector(y, -0.17 * E);
    const rumo = (a, b, c) => V().addScaledVector(x, a).addScaledVector(y, b).addScaledVector(z, c), lugar = (a, b, c) => rumo(a, b, c).add(g.position);   // (no violão: a = para o lado das cordas finas, b = ao longo do braço, c = para a frente, em metros)
    const N = 0.350 * E, F = 0.050, B = 0.122 * E;
    mover(O, d, 'l', lugar(0.052, N, 0.032), rumo(-0.45, 0.10, 0.85), rumo(0, 1, 0.1), V(-0.7, -1, 0.3), { index: lugar(-0.012, N + 0.034, F), middle: lugar(0.000, N + 0.010, F), ring: lugar(0.011, N - 0.012, F), pinky: lugar(0.022, N - 0.034, F + 0.006), thumb: lugar(-0.008, N + 0.012, 0.000) });
    mover(O, d, 'r', lugar(-0.020, B, 0.098), rumo(0.85, 0.45, -0.10), rumo(-0.4, 1, 0), V(1, 0.30, -0.35), { index: lugar(0.014, B + 0.030, F + 0.002), middle: lugar(0.024, B + 0.012, F + 0.002), ring: lugar(0.034, B - 0.006, F + 0.003), pinky: lugar(0.042, B - 0.024, F + 0.010), thumb: lugar(-0.026, B + 0.062, F + 0.003) });
  }

  // ---------- a água e as pedras (a hidrelétrica e a cachoeira) ----------
  const RUIDO = 'float ac( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); } float ru( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( ac( i ), ac( i + vec2( 1.0, 0.0 ) ), f.x ), mix( ac( i + vec2( 0.0, 1.0 ) ), ac( i + 1.0 ), f.x ), f.y ); }';
  function aguaViva(m) {
    Object.assign(m, { map: null, roughness: 0.07, metalness: 0, envMapIntensity: 1.15, bumpMap: null }); m.color.set(0x1d4a4c); m.userData.foto = 'agua'; rua(m);
    m.onBeforeCompile = p => {
      p.uniforms.uTempo = U.tempo; p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo;').replace('#include <project_vertex>', '#include <project_vertex>\nvMundo = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTempo; varying vec3 vMundo; ' + RUIDO + ' float onda( vec2 q ) { return ru( q * 1.1 + uTempo * vec2( 0.35, 0.12 ) ) + 0.5 * ru( q * 2.7 - uTempo * vec2( 0.2, 0.5 ) ) + 0.25 * ru( q * 6.1 + uTempo * vec2( 0.9, -0.6 ) ); }')
        .replace('#include <normal_fragment_maps>', '{ vec2 q = vMundo.xz; float e = 0.05, h = onda( q ), d = 1.0 / ( 1.0 + 0.004 * dot( vViewPosition, vViewPosition ) ); normal = normalize( normal + ( viewMatrix * vec4( vec3( h - onda( q + vec2( e, 0.0 ) ), 0.0, h - onda( q + vec2( 0.0, e ) ) ) * 3.2 * d, 0.0 ) ).xyz ); diffuseColor.rgb *= 0.8 + 0.4 * h; }');
    }; m.customProgramCacheKey = () => 'agua'; m.needsUpdate = true;
  }
  function aguaQueCai(t) {                      // a mesma textura que corre, com fios de água no lugar dos riscos
    const c = document.createElement('canvas'), g = c.getContext('2d'), r = dado(17), L = c.width = 512, A = c.height = 512; g.fillStyle = '#8fb3bd'; g.fillRect(0, 0, L, A); g.lineCap = 'round';
    for (let i = 0; i < 2600; i++) { const x = r() * L, y = r() * A, h = 20 + r() * r() * 220, w = 0.5 + r() * 2.6, k = r(); g.strokeStyle = k < 0.24 ? `rgba(66,104,112,${0.05 + r() * 0.22})` : `rgba(255,255,255,${0.05 + r() * 0.42})`; g.lineWidth = w; for (const d of [0, A]) { g.beginPath(); g.moveTo(x, y - d); g.bezierCurveTo(x + (r() - 0.5) * 7, y + h * 0.3 - d, x + (r() - 0.5) * 7, y + h * 0.7 - d, x + (r() - 0.5) * 6, y + h - d); g.stroke(); } }
    t.image = c; t.needsUpdate = true;
  }
  const PEDRA = rua(comFoto('rocha', { m: 3.4, mundo: true, foto: 0.55, contraste: 1, relevo: 1.3, asp: [0.6, 0.35], larga: true }, { color: 0x8d8478 })), PEDRA2 = rua(comFoto('rocha', { m: 2.2, mundo: true, foto: 0.35, contraste: 1, relevo: 1.3, asp: [0.6, 0.3] }, { color: 0xa39a8c }));
  const MATA = rua(melhorar(std({ color: 0x4a6832, roughness: 1 }), 'sebe', { m: 5.5, mundo: true, foto: 0.1, contraste: 0.95, relevo: 1.2, asp: [0, 1], larga: true })), MOITA = rua(melhorar(std({ color: 0x4c7034, roughness: 1 }), 'sebe', { m: 1.8, mundo: true, foto: 0.4, contraste: 1, relevo: 1.4, asp: [0.2, 0.8] }));
  function natureza(g, vila) {
    const lista = []; g.traverse(m => { if (m.isMesh) lista.push(m); }); let n = 0;
    for (const m of lista) {
      const mats = [].concat(m.material), k = mats[0], cor = k.color && k.color.getHex(), tipo = m.geometry.type;
      for (const a of mats) if (a.userData.lado === 7 && a.userData.foto !== 'agua') aguaViva(a);
      if (cor === 0x77736b || cor === 0x8d897f) {
        const mat = cor === 0x77736b ? PEDRA : PEDRA2;
        if (tipo === 'IcosahedronGeometry') { const r = m.geometry.parameters.radius; m.geometry = amassar(new T.IcosahedronGeometry(r, r > 1.4 ? 6 : 4), r * 0.55, 0.9 / r, n++ * 7.3); m.material = mat; }
        else if (tipo === 'BoxGeometry' && m.geometry.parameters.depth > 50) {
          const b = new T.BoxGeometry(24, 13, 62, 4, 26, 124), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (x > -11.9) continue; const k2 = suave((abs(z) - 2.6) / 1.6), camada = (y * 0.55 + montes(3, y * 0.2, z * 0.12) * 1.5) % 1; p.setX(i, x - k2 * (0.5 + 1.5 * montes(1, y * 0.24, z * 0.17) + 0.55 * montes(7, y * 0.9, z * 0.7) - 0.35 * suave((abs(camada - 0.5) - 0.36) / 0.1))); } b.computeVertexNormals(); m.geometry = b; m.material = mat;
        } else m.material = mat;
      } else if (cor === 0x6e9e58) { if (tipo === 'SphereGeometry') { m.geometry = amassar(new T.SphereGeometry(1, 64, 32), 0.10, 3.1, n++ * 3.7); m.material = MATA; } else m.material = mats.map(a => a.color.getHex() === 0x6e9e58 ? MATA : a); }
      else if (cor === 0x4a8f44 && tipo === 'SphereGeometry') { m.geometry = amassar(new T.SphereGeometry(1, 36, 22), 0.28, 2.4, n++ * 5.1); m.material = MOITA; }
      else if (k.isMeshBasicMaterial && k.map && vila.aguas.caem.some(a => a.textura === k.map)) quedas.push(k);
    }
    for (const a of vila.aguas.caem) aguaQueCai(a.textura);
    const espuma = rua(std({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.6, depthWrite: false })); espuma.onBeforeCompile = p => { p.uniforms.uTempo = U.tempo; p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo;').replace('#include <project_vertex>', '#include <project_vertex>\nvMundo = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;'); p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTempo; varying vec3 vMundo; ' + RUIDO).replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n{ float b = abs( dot( normal, normalize( vViewPosition ) ) ); vec2 q = vMundo.xz * 2.2 + vMundo.y; diffuseColor.a *= pow( b, 1.7 ) * smoothstep( 0.25, 0.75, ru( q + vec2( 0.0, uTempo * 1.6 ) ) * 0.6 + ru( q * 2.6 - uTempo ) * 0.4 ); }'); }; espuma.customProgramCacheKey = () => 'espuma';
    for (const m of vila.aguas.espumas) { m.geometry = new T.SphereGeometry(m.geometry.parameters.radius * 1.15, 24, 14); m.material = espuma; m.castShadow = false; } for (const n2 of vila.aguas.nevoas) n2.sprite.material.toneMapped = true;
  }

  // ---------- os móveis ----------
  const pano = (cor, o, extra) => casa(melhorar(fis(Object.assign({ color: cor, roughness: 0.92, sheen: 0.35, sheenRoughness: 0.6, sheenColor: 0xffffff }, extra)), 'linho', Object.assign({ m: 0.5, contraste: 0.55, relevo: 0.8, asp: [0.1, 0.85] }, o)));
  const veludo = cor => casa(melhorar(fis({ color: cor, roughness: 0.82, sheen: 1, sheenRoughness: 0.38, sheenColor: new T.Color(cor).lerp(new T.Color(0xffffff), 0.45) }), 'veludo', { m: 0.6, contraste: 0.7, relevo: 0.7, asp: [0.1, 0.75] })), louca = casa(fis({ color: 0xf6f5f0, roughness: 0.09, clearcoat: 0.8, clearcoatRoughness: 0.03, side: T.DoubleSide }));
  const branca = pano(0xf0ede4), tacos = nome => casa(comFoto(nome, { m: 0.8, foto: 0.85, relevo: 0.8, asp: [0.7, 0.08] })), carvalho = tacos('carvalho'), nogueira = tacos('nogueira'), latao2 = casa(std({ color: 0xc9a052, metalness: 1, roughness: 0.22, bumpMap: metalicos.aco.bumpMap, bumpScale: 0.08 }));
  // dobras de pano: um inchado irregular por cima, mais marcado perto da beirada
  const dobras = (g, k, f, s = 0) => { const p = g.attributes.position; g.computeBoundingBox(); const b = g.boundingBox; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (y < b.min.y + 0.01) continue; const risco = 1 - abs(ruido(x * f + s + z * f * 0.35, 1.7, z * f * 0.6)) * 2; p.setY(i, y + k * (risco * 0.7 + montes(x * f * 0.6 + s, 0, z * f * 0.6))); } g.computeVertexNormals(); return F.costurar(g); };
  const travesseiro = (l, a, p, s) => { const g = caixaR(l, a, p, a * 0.46, 9, 0.02), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i) / (l / 2), z = q.getZ(i) / (p / 2), k = (1 - 0.55 * abs(x) ** 3) * (1 - 0.55 * abs(z) ** 3); q.setY(i, q.getY(i) * k + 0.006 * montes(x * 2.4 + s, 3, z * 2.4)); } g.computeVertexNormals(); return F.costurar(g); };
  // Uma cama com a cabeceira em z = zc; o corpo dela vai para +z.
  function cama(g, x, zc, l, comp, o) {
    const of = oficina(), base = o.base; of(caixaR(l + 0.06, 0.20, comp + 0.02, 0.022, 3), base, x, 0.21, zc + 0.05 + comp / 2); for (const dx of [-1, 1]) for (const z of [0.14, comp - 0.06]) of(cil(0.026, 0.018, 0.11, 14), o.pe, x + dx * (l / 2 - 0.05), 0.055, zc + z);
    of(caixaR(l, 0.20, comp - 0.05, 0.050, 6), branca, x, 0.40, zc + 0.05 + comp / 2);
    const ed = dobras(caixaR(l + 0.085, 0.115, comp * 0.66, 0.05, 15), 0.011, 6.5, x), q = ed.attributes.position; for (let i = 0; i < q.count; i++) { const px = q.getX(i), c = suave((abs(px) - l / 2 + 0.03) / 0.07); if (c > 0 && q.getY(i) < 0.02) q.setY(i, q.getY(i) - c * (0.13 + 0.012 * sin(q.getZ(i) * 21))); } ed.computeVertexNormals(); of(F.costurar(ed), o.edredom, x, 0.515, zc + comp * 0.68);
    of(dobras(caixaR(l + 0.095, 0.05, 0.26, 0.022, 9), 0.006, 9, 3), branca, x, 0.572, zc + comp * 0.385); if (o.manta) of(dobras(caixaR(l + 0.13, 0.07, 0.44, 0.03, 11), 0.008, 8, 5), o.manta, x, 0.565, zc + comp - 0.33);
    const n = l > 1.3 ? [-l / 4, l / 4] : [0]; for (const [i, dx] of n.entries()) { of(travesseiro(min(0.66, l * 0.66), 0.17, 0.42, i * 3), branca, x + dx, 0.575, zc + 0.30, -0.20, 0.05 * (i ? -1 : 1), 0); if (o.almofada) of(travesseiro(0.40, 0.15, 0.36, 9 + i), o.almofada, x + dx * 0.9, 0.700, zc + 0.46, -1.02, 0.1 * (i ? -1 : 1), 0); }
    if (o.cabeceira === 'madeira') { of(caixaR(l + 0.06, 0.92, 0.045, 0.012, 3), base, x, 0.47, zc + 0.032); of(caixaR(l + 0.12, 0.05, 0.075, 0.016, 3), base, x, 0.945, zc + 0.040); of(moldura(l - 0.16, 0.30, [[-0.02, 0], [-0.016, 0.008], [0, 0.012], [0.014, 0.008], [0.018, 0]]), base, x, 0.735, zc + 0.053); }
    else { of(caixaR(l + 0.30, 1.30, 0.075, 0.032, 4), base, x, 0.75, zc + 0.040); const cols = 6, w = (l + 0.24) / cols; for (let i = 0; i < cols; i++) for (let k = 0; k < 3; k++) of(caixaR(w - 0.004, 0.275, 0.07, 0.034, 5, 0.012), base, x + (i - (cols - 1) / 2) * w, 0.62 + k * 0.279 + 0.10, zc + 0.080); for (let i = 1; i < cols; i++) for (let k = 0; k < 2; k++) of(esf(0.013, 14, 10), latao2, x + (i - cols / 2) * w, 0.86 + k * 0.279, zc + 0.108); }
    of.pronta(g);
  }
  function cortina(m, cor) {                    // no lugar do retângulo liso: pano com pregas, que cai do varão
    const [l, a] = caixaDe(m), g = new T.PlaneGeometry(l * 1.05, a, 72, 24), p = g.attributes.position, s = m.position.x * 3; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) / a + 0.5, n = (x / l + 0.5) * 6.283 * round(l / 0.066); p.setZ(i, 0.021 * sin(n + 0.5 * sin(y * 4 + s)) * (0.75 + 0.35 * (1 - y)) + 0.012 * ruido(x * 6 + s, y * 3, 2)); p.setX(i, x * (0.94 + 0.10 * (1 - y))); } g.computeVertexNormals(); m.geometry = g; m.material = pano(cor, { m: 0.4 }, { side: T.DoubleSide }); m.material.shadowSide = T.DoubleSide; m.castShadow = true;
  }
  let vasoFeito = null;
  function vasoSanitario(g, x, z, giro) {       // a bacia, o assento, a caixa e o botão
    if (!vasoFeito) { const s = V(1, 1, 1.32), b = torno([[0.0, 0], [0.118, 0], [0.122, 0.02], [0.104, 0.06], [0.100, 0.13], [0.128, 0.24], [0.172, 0.33], [0.186, 0.375], [0.182, 0.392], [0.162, 0.394], [0.146, 0.378], [0.130, 0.31], [0.080, 0.235], [0.001, 0.215]], 40), t = new T.TorusGeometry(0.166, 0.021, 12, 44).rotateX(PI / 2); vasoFeito = { b: b.scale(s.x, s.y, s.z), t: t.scale(1, 0.55, 1.30) }; }
    const of = oficina(), k = new T.Group(); k.position.set(x, 0, z); k.rotation.y = giro; g.add(k); of(vasoFeito.b, louca, 0, 0, 0.02); of(vasoFeito.t, CREME, 0, 0.402, 0.02); of(caixaR(0.20, 0.36, 0.18, 0.05, 5), louca, 0, 0.19, -0.16); of(caixaR(0.40, 0.33, 0.165, 0.035, 5), louca, 0, 0.555, -0.185); of(caixaR(0.415, 0.035, 0.18, 0.012, 3), louca, 0, 0.735, -0.185); of(cil(0.022, 0.022, 0.008, 22), M.inox, 0, 0.756, -0.185); const tampa = torno([[0.001, 0.010], [0.15, 0.010], [0.178, 0.004], [0.182, -0.006], [0.001, -0.006]], 40).scale(1, 1, 1.28); of(tampa, CREME, 0, 0.62, -0.075, PI / 2 - 0.12, 0, 0); of.pronta(k);
  }
  const CREME = casa(fis({ color: 0xf2efe6, roughness: 0.25, clearcoat: 0.4 }));
  function sofa(g, x, z) {
    const of = oficina(), v = veludo(0x1f5f4f), r = veludo(0xdcaeb7); of(caixaR(1.98, 0.20, 0.82, 0.05, 5), v, x, 0.245, z); of(caixaR(1.98, 0.62, 0.20, 0.085, 6), v, x, 0.62, z + 0.325, 0.08); of(caixaR(1.60, 0.02, 0.76, 0.008, 2), v, x, 0.35, z);
    for (const s of [-1, 1]) { of(caixaR(0.19, 0.44, 0.84, 0.075, 6), v, x + s * 0.90, 0.47, z); of(caixaR(0.795, 0.165, 0.66, 0.062, 9, 0.022), v, x + s * 0.402, 0.425, z - 0.075); of(caixaR(0.795, 0.42, 0.17, 0.075, 9, 0.02), v, x + s * 0.402, 0.69, z + 0.215, 0.14); of(travesseiro(0.40, 0.15, 0.40, 4 + s), r, x + s * 0.56, 0.66, z + 0.06, -1.20, s * 0.22, 0); for (const dz of [-0.35, 0.33]) of(cil(0.018, 0.011, 0.145, 14), latao2, x + s * 0.88, 0.072, z + dz); }
    of.pronta(g);
  }

  // ---------- as estantes: rótulos sem nada escrito, para não se confundirem com o que se lê no jogo ----------
  const folhaDeRotulos = {};
  function rotulos(chave, cores) {              // uma folha de 4 x n desenhos, dois por cor
    if (folhaDeRotulos[chave]) return folhaDeRotulos[chave];
    const n = cores.length, c = document.createElement('canvas'), g = c.getContext('2d'), r = dado(n * 91), Q = 256; c.width = Q * 2; c.height = Q * n;
    cores.forEach((hex, i) => { for (let k = 0; k < 2; k++) {
      const x = k * Q, y = i * Q, cor = new T.Color(hex), h = {}; cor.getHSL(h); const tom = (l, s = 1) => '#' + new T.Color().setHSL(h.h, min(1, h.s * s), entre(l, 0, 1)).getHexString(); g.save(); g.beginPath(); g.rect(x, y, Q, Q); g.clip(); const d = g.createLinearGradient(x, y, x, y + Q); d.addColorStop(0, tom(h.l * 0.92)); d.addColorStop(1, tom(h.l * 0.7)); g.fillStyle = d; g.fillRect(x, y, Q, Q);
      if (k) { g.fillStyle = tom(0.93, 0.6); g.beginPath(); g.ellipse(x + Q / 2, y + Q * 0.42, Q * 0.40, Q * 0.25, 0, 0, 7); g.fill(); g.strokeStyle = tom(0.35); g.lineWidth = 4; g.stroke(); } else { g.fillStyle = tom(0.94, 0.5); g.fillRect(x, y + Q * 0.20, Q, Q * 0.42); g.fillStyle = tom(0.30); g.fillRect(x, y + Q * 0.185, Q, 5); g.fillRect(x, y + Q * 0.615, Q, 5); }
      const f = r(); g.fillStyle = tom(0.42, 1.2);      // a figura: folhas, uma espiga ou gomos
      if (f < 0.34) for (let j = 0; j < 7; j++) { g.save(); g.translate(x + Q * 0.5, y + Q * 0.44); g.rotate((j - 3) * 0.42); g.beginPath(); g.ellipse(0, -Q * 0.10, Q * 0.030, Q * 0.085, 0, 0, 7); g.fill(); g.restore(); } else if (f < 0.67) for (let j = 0; j < 5; j++) { g.beginPath(); g.arc(x + Q * (0.36 + 0.07 * j), y + Q * (0.41 + 0.05 * (j % 2)), Q * 0.052, 0, 7); g.fill(); } else { g.beginPath(); g.moveTo(x + Q * 0.30, y + Q * 0.52); g.quadraticCurveTo(x + Q * 0.5, y + Q * 0.16, x + Q * 0.70, y + Q * 0.52); g.fill(); g.fillStyle = tom(0.8); g.fillRect(x + Q * 0.34, y + Q * 0.50, Q * 0.32, 5); }
      g.fillStyle = tom(0.96, 0.4); for (let j = 0; j < 3; j++) g.fillRect(x + Q * 0.18, y + Q * (0.72 + j * 0.055), Q * (0.32 + 0.3 * r()), 4); g.fillStyle = '#f6f6f2'; g.fillRect(x + Q * 0.74, y + Q * 0.76, Q * 0.17, Q * 0.13); g.fillStyle = '#222'; for (let j = 0; j < 13; j++) g.fillRect(x + Q * (0.752 + j * 0.0112), y + Q * 0.77, 1 + r() * 1.6, Q * 0.10); g.restore();
    } });
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const m = casa(fis({ map: t, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3 })); return folhaDeRotulos[chave] = { m, uv: (g, hex, k) => { const i = max(0, cores.indexOf(hex)), a = g.attributes.uv; for (let j = 0; j < a.count; j++) a.setXY(j, (k + a.getX(j)) / 2, 1 - (i + 1 - a.getY(j)) / n); return g; } };
  }
  const PAES = {};
  const crosta = (nome, m, cor, extra = {}) => { const k = nome + cor; return PAES[k] || (PAES[k] = casa(melhorar(std({ color: cor, roughness: 0.7 }), nome, Object.assign({ m, foto: 0.75, contraste: 1, relevo: 1.2, asp: [0.5, 0.35] }, extra)))); };
  const filao = (l, r, s) => esculpir((x, y, z) => { let d = une(ovo(x, y, z, [0, 0, 0], [l, r * 0.82, r]), y + r * 0.62 > 0 ? 9 : 9, 0.01); for (let i = -1; i <= 1; i++) { const u = x - i * l * 0.42 + z * 0.9; d = max(d, -(max(abs(u) - r * 0.10, r * 0.60 - y + abs(z) * 0.30))); } d += 0.0035 * montes(x * 26 + s, y * 26, z * 26); return max(d, -y - r * 0.60); }, [-l - 0.02, -r, -r - 0.015], [l + 0.02, r + 0.015, r + 0.015], r / 7.5);
  function estantes(g, nome, meshes) {          // troca as caixinhas de uma loja por embalagens, latas, frascos ou pães
    const cores = [...new Set(meshes.map(m => m.material.color.getHex()))], r = dado(meshes.length), of = oficina(), lata = casa(std({ color: 0xc9cdd0, metalness: 0.95, roughness: 0.3 })), branco = casa(fis({ color: 0xf4f4f0, roughness: 0.35, clearcoat: 0.4 })), papel = nome === 'padaria' ? null : rotulos(nome, cores), pc = [crosta('pao-frances', 0.12, 0xffffff), crosta('pao-frances', 0.16, 0xd8b088), crosta('pao-de-queijo', 0.14, 0xf0c890)], pf = nome === 'padaria' ? [filao(0.085, 0.042, 1), filao(0.095, 0.036, 5)] : null, bola = nome === 'padaria' ? amassar(new T.IcosahedronGeometry(1, 4), 0.16, 1.7, 2) : null, croissant = nome === 'padaria' ? modelo('croissant').partes[0] : null, cesto = nome === 'padaria' ? torno([[0, 0], [0.062, 0], [0.068, 0.006], [0.074, 0.05], [0.078, 0.052], [0.078, 0.058], [0.070, 0.056], [0.064, 0.012], [0, 0.010]], 26) : null;
    meshes.forEach((m, i) => {
      const redonda = m.geometry.type === 'CylinderGeometry', alt = m.geometry.parameters.height, hex = m.material.color.getHex(), p = m.position, y0 = p.y - alt / 2, k = r() < 0.5 ? 0 : 1, gira = m.rotation.y + (r() - 0.5) * 0.12; g.remove(m);
      if (nome === 'padaria') {
        if (redonda) { of(cesto, M.palha, p.x, y0, p.z); for (let j = 0; j < 4; j++) of(bola, pc[2], p.x + cos(j * 2.1) * 0.026 * (j < 3), y0 + 0.034 + (j === 3 ? 0.034 : 0), p.z + sin(j * 2.1) * 0.026 * (j < 3), r() * 3, r() * 3, 0, V(0.031, 0.027, 0.031)); } else if (i % 3 === 0) of(croissant[0], croissant[1], p.x, y0, p.z, 0, r() * 0.8 + 0.3, 0, 0.92); else for (let j = 0; j < (alt > 0.2 ? 2 : 1); j++) of(pf[i % 2], pc[i % 2], p.x, y0 + 0.027 + j * 0.052, p.z, 0, PI / 2 + (r() - 0.5) * 0.5, 0); return;
      }
      if (redonda && nome === 'farmacia') { of(torno([[0, 0], [0.036, 0], [0.040, 0.005], [0.040, alt * 0.66], [0.034, alt * 0.76], [0.018, alt * 0.82], [0.018, alt * 0.84], [0, alt * 0.84]], 24), branco, p.x, y0, p.z); of(papel.uv(cil(0.0406, 0.0406, alt * 0.46, 26, true), hex, k), papel.m, p.x, y0 + alt * 0.34, p.z, 0, gira + PI, 0); of(cil(0.0235, 0.0235, alt * 0.17, 22), branco, p.x, y0 + alt * 0.915, p.z); }
      else if (redonda) { of(papel.uv(cil(0.0525, 0.0525, alt - 0.012, 30, true), hex, k), papel.m, p.x, p.y, p.z, 0, gira + PI, 0); for (const s of [0, 1]) { of(torno([[0, 0.002], [0.044, 0.002], [0.046, 0.0065], [0.0535, 0.0065], [0.0545, 0.003], [0.0535, -0.002], [0.052, -0.004]], 30), lata, p.x, y0 + (s ? alt - 0.006 : 0.006), p.z, s ? 0 : PI); } }
      else if (alt > 0.2 && k && nome !== 'farmacia') { const q = new T.BoxGeometry(0.125, alt, 0.085, 7, 9, 5), a = q.attributes.position; for (let j = 0; j < a.count; j++) { const t = a.getY(j) / alt + 0.5, x = a.getX(j) / 0.0625, w = 1 - 0.93 * suave((t - 0.74) / 0.2); a.setZ(j, a.getZ(j) * w * (0.9 + 0.22 * sin(t * PI)) ); a.setX(j, a.getX(j) * (1 - 0.06 * sin(t * PI)) + 0.002 * ruido(a.getY(j) * 60 + i, x, 1)); } q.computeVertexNormals(); of(papel.uv(q, hex, k), papel.m, p.x, p.y, p.z, 0, gira, 0); }   // um pacote, fechado em cima
      else of(papel.uv(new T.BoxGeometry(0.13, alt, 0.1), hex, k), papel.m, p.x, p.y, p.z, 0, gira, 0);
    });
    for (const m of of.pronta(g)) m.receiveShadow = true;
  }
  function livros(g, lista) {                   // cada livro ganha uma lombada da foto; os que eram de uma cor continuam puxando para ela
    const r = dado(66), pos = [], of = oficina(), capa = casa(std({ map: textura('livros', { solta: true }), roughness: 0.62 })), folha = casa(std({ color: 0xe9dfc6, roughness: 0.95 }));
    for (const m of lista) { const p = m.geometry.attributes.position, lum = {}; m.material.color.getHSL(lum); for (let i = 0; i < p.count; i += 36) { const b = new T.Box3(); for (let k = 0; k < 36; k++) b.expandByPoint(V(p.getX(i + k), p.getY(i + k), p.getZ(i + k))); pos.push([b, lum]); } g.remove(m); }
    for (const [b, lum] of pos) { const t = b.getSize(V()), c = b.getCenter(V()), n = floor(entre((lum.s < 0.2 ? 0.93 : lum.h * 0.95 + (r() - 0.5) * 0.10), 0, 0.99) * 25), q = new T.BoxGeometry(t.x, t.y, t.z), u = q.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (n + 0.10 + 0.80 * u.getX(i)) / 25, 0.012 + 0.976 * u.getY(i)); of(q, capa, c.x, c.y, c.z); of(new T.BoxGeometry(t.x * 0.94, 0.002, t.z * 0.82), folha, c.x, b.max.y + 0.0004, c.z); }
    of.pronta(g);
  }
  function caixote(g, x, z, fruta) {            // de ripas, com as frutas dentro
    const of = oficina(), m = CAIBRO; for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) { of(new T.BoxGeometry(0.48, 0.082, 0.012), RIPAS, x, 0.055 + i * 0.105, z + s * 0.224); of(new T.BoxGeometry(0.012, 0.082, 0.436), RIPAS, x + s * 0.234, 0.055 + i * 0.105, z); } for (const t of [-1, 1]) of(new T.BoxGeometry(0.034, 0.32, 0.034), m, x + s * 0.212, 0.16, z + t * 0.202); } of(new T.BoxGeometry(0.45, 0.012, 0.42), RIPAS, x, 0.16, z);
    of.pronta(g); const r = dado(round(x * 100)), l = []; for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) l.push([x - 0.168 + i * 0.084 + (r() - 0.5) * 0.012, 0.262 + r() * 0.012 + 0.022 * (1 - hypot(i - 2, k - 2) / 3), z - 0.156 + k * 0.078 + (r() - 0.5) * 0.012]); for (let i = 0; i < 9; i++) l.push([x - 0.125 + (i % 3) * 0.12 + (r() - 0.5) * 0.02, 0.335 + r() * 0.01, z - 0.11 + floor(i / 3) * 0.11 + (r() - 0.5) * 0.02]);
    const partes = fruta === 'laranja' ? [[LARANJA(), CASCA_DE_LARANJA, 1]] : modelo('maca').partes.map(([a, b]) => [a, b, 0.92]); for (const [geo, mat, e] of partes) fila(g, geo, mat, l.map(([a, b, c]) => [V(a, b - (fruta === 'laranja' ? 0 : 0.038), c), new T.Euler((r() - 0.5) * 0.7, r() * 6, (r() - 0.5) * 0.7), V(e, e, e), 0.88 + r() * 0.2]));
  }
  let laranjaFeita = null; const LARANJA = () => laranjaFeita || (laranjaFeita = amassar(new T.IcosahedronGeometry(0.041, 5), 0.0012, 90)), CASCA_DE_LARANJA = casa(fis({ color: 0xe0700f, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.5 }));

  // ---------- os objetos de pegar ----------
  // Os rótulos são os de sempre (o jogo se lê por eles); muda o que está em volta. As medidas também são as de sempre: a borda de destaque já existe.
  const VIDRO_FINO = casa(fis({ color: 0xe8f4f6, roughness: 0.03, transparent: true, opacity: 0.26, clearcoat: 1, clearcoatRoughness: 0.01, depthWrite: false, side: T.DoubleSide, envMapIntensity: 1.5 })), AGUA = casa(fis({ color: 0xbfe0ea, roughness: 0.02, transparent: true, opacity: 0.42, clearcoat: 1 }));
  function deCaixa(m, l, a, p, r, estufa) {     // uma caixa com o rótulo nas faces da frente e de trás, quinas macias e (nos sacos) a barriga cheia
    const velhos = m.material, g = new T.BoxGeometry(l, a, p, 14, 18, 8), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i) / (l / 2), y = q.getY(i) / (a / 2), z = q.getZ(i) / (p / 2), c = [x * (l / 2 - r), y * (a / 2 - r), z * (p / 2 - r)], d = V(q.getX(i) - entre(q.getX(i), -l / 2 + r, l / 2 - r), q.getY(i) - entre(q.getY(i), -a / 2 + r, a / 2 - r), q.getZ(i) - entre(q.getZ(i), -p / 2 + r, p / 2 - r)); void c; if (d.lengthSq() > 1e-12) { const k = d.clone().normalize().multiplyScalar(r); q.setXYZ(i, entre(q.getX(i), -l / 2 + r, l / 2 - r) + k.x, entre(q.getY(i), -a / 2 + r, a / 2 - r) + k.y, entre(q.getZ(i), -p / 2 + r, p / 2 - r) + k.z); } if (estufa) estufa(q, i, x, y, z); }
    g.computeVertexNormals(); const grupos = g.groups; F.costurar(g); g.groups = grupos; m.geometry = g; return velhos;
  }
  const foscoDe = (cores, f) => { const feito = new Map(); return m => { if (!feito.has(m)) feito.set(m, f(m)); return feito.get(m); }; };
  function objeto(o) {
    const m = o.malha, n = o.nome, tira = f => { for (const k of [...m.children]) if (k.isMesh && k.material !== M.contorno && !k.material.isMeshBasicMaterial && (!f || f(k))) m.remove(k); }, prato = () => { m.geometry = torno([[0, -0.0465], [0.055, -0.0465], [0.060, -0.0445], [0.085, -0.036], [0.100, -0.0305], [0.1005, -0.0285], [0.096, -0.0285], [0.082, -0.0325], [0.060, -0.0390], [0, -0.0395]], 48); m.material = louca; };
    const troca = f => { m.material = Array.isArray(m.material) ? m.material.map(foscoDe(0, f)) : f(m.material); };
    if (/^(arroz|farinha|açúcar)$/.test(n)) {
      deCaixa(m, 0.16, 0.22, 0.10, 0.012, (q, i, x, y, z) => { const t = (y + 1) / 2, fecha = suave((t - 0.80) / 0.2), b = 0.007 * sin(t * PI) * (1 - 0.6 * x * x); q.setZ(i, q.getZ(i) * (1 - 0.72 * fecha) + Math.sign(z) * b * abs(z) + 0.0012 * ruido(x * 5, y * 8, z * 2)); q.setX(i, q.getX(i) * (1 + 0.02 * sin(t * PI) - 0.02 * fecha) + 0.001 * ruido(y * 9, z * 3, x)); });
      troca(k => casa(melhorar(std({ color: k.map ? 0xffffff : 0xf1e3c4, map: k.map || null, roughness: 0.9 }), 'kraft', { m: 0.16, contraste: 1.1, relevo: 1.3, asp: [0.2, 0.75], foto: 0 }))); const of = oficina(), k = casa(std({ color: 0xcdbb95, roughness: 0.9 })); of(caixaR(0.150, 0.016, 0.040, 0.005, 3), k, 0, 0.104, 0); for (let i = 0; i < 12; i++) of(new T.BoxGeometry(0.006, 0.0012, 0.042), std({ color: 0xf6f2e6, roughness: 0.9 }), -0.066 + i * 0.012, 0.1035, 0.0004); of.pronta(m);
    } else if (/^(pó de café|chocolate|biscoito)$/.test(n)) {
      const cafe = n === 'pó de café'; deCaixa(m, 0.17, 0.20, 0.035, 0.006, (q, i, x, y, z) => { const t = abs(y), beira = suave((t - 0.80) / 0.16), b = cafe ? 0.006 : n === 'biscoito' ? 0.010 : 0.002; q.setZ(i, q.getZ(i) * (1 - 0.90 * beira) + Math.sign(z) * abs(z) * b * (1 - x * x * 0.8) * (1 - y * y) + (n === 'chocolate' ? 0 : 0.0016 * ruido(x * 7, y * 9, z) * (1 - beira))); q.setX(i, q.getX(i) * (1 - 0.018 * (1 - beira) * (n === 'chocolate' ? 0 : 1))); });
      troca(k => casa(fis({ color: k.map ? 0xffffff : k.color, map: k.map || null, roughness: 0.34, metalness: 0.12, clearcoat: 0.5, clearcoatRoughness: 0.28, bumpMap: metalicos.aco.bumpMap, bumpScale: 0.25 })));
    } else if (/^(xarope|analgésico|antiácido)$/.test(n)) {
      deCaixa(m, 0.20, 0.14, 0.05, 0.0022); troca(k => casa(fis({ color: k.map ? 0xffffff : k.color, map: k.map || null, roughness: 0.36, clearcoat: 0.45, clearcoatRoughness: 0.18 }))); const of = oficina(), d = std({ color: 0x3a3a3a, roughness: 0.9 }); for (const x of [-0.0994]) of(new T.BoxGeometry(0.0016, 0.132, 0.0008), d, x, 0, 0.0246); of(new T.BoxGeometry(0.194, 0.0006, 0.0008), d, 0, 0.0699, 0.0215); of.pronta(m);
    } else if (n === 'ovos') {
      tira(); const papelao = casa(melhorar(std({ color: 0xa79a86, roughness: 0.98 }), 'cimento', { m: 0.10, contraste: 0.8, relevo: 1.2, asp: [0, 0.97] })), of = oficina(), cova = (x, z) => { let k = 0; for (let i = 0; i < 6; i++) k = max(k, 1 - hypot(x - (-0.066 + (i % 3) * 0.066), z - (i < 3 ? -0.032 : 0.032)) / 0.036); return k; };
      const b = new T.BoxGeometry(0.2, 0.06, 0.13, 40, 6, 26), q = b.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), t = (y + 0.03) / 0.06; if (y > 0.029) q.setY(i, y - 0.030 * sqrt(max(0, cova(x, z))) + 0.008 * suave(1 - cova(x, z) * 4) * (abs(x) < 0.092 && abs(z) < 0.058 ? 1 : 0)); q.setX(i, x * (0.88 + 0.12 * t)); q.setZ(i, z * (0.86 + 0.14 * t)); } b.computeVertexNormals(); m.geometry = F.costurar(b).translate(0, -0.02, 0); m.material = papelao;
      const casca = casa(fis({ color: 0xffffff, vertexColors: true, roughness: 0.5, sheen: 0.2 })), ovo1 = (s, c) => { const g = esf(0.0265, 26, 20), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 0.0265, k = 1 - 0.13 * y; p.setXYZ(i, p.getX(i) * k, p.getY(i) * 1.30, p.getZ(i) * k); } g.computeVertexNormals(); return colorir(F.costurar(g), (x, y, z) => { const v = acasoDe(round(x * 1400) + s, round(y * 1400), round(z * 1400)) > 0.96 ? 0.82 : 1; return c.map(k => k * v); }); };
      for (let i = 0; i < 6; i++) { const k = i % 3 === 1 ? [0.80, 0.55, 0.38] : [0.86, 0.66, 0.50]; const e = nova(m, ovo1(i * 7, k), casca, -0.066 + (i % 3) * 0.066, 0.021, i < 3 ? -0.032 : 0.032); e.rotation.set(0.06 * (i % 2 ? 1 : -1), i, 0.05); }
    } else if (n === 'queijo') {
      const g = esculpir((x, y, z) => { let d = max(abs(x) - 0.074, abs(y) - 0.029, abs(z) - 0.049) - 0.006; for (const [a, b, c, r] of [[-0.05, 0.02, 0.056, 0.013], [0.012, -0.010, 0.058, 0.016], [0.056, 0.016, 0.055, 0.010], [-0.030, 0.036, 0.010, 0.012], [0.035, 0.038, -0.020, 0.015], [-0.020, -0.018, 0.056, 0.008], [0.081, 0.004, 0.010, 0.012], [0.002, 0.036, 0.036, 0.007], [-0.082, 0.0, -0.01, 0.012]]) d = tira2(d, hypot(x - a, y - b, z - c) - r, 0.003); return d; }, [-0.09, -0.045, -0.065], [0.09, 0.045, 0.065], 0.0042); m.geometry = g; m.material = casa(fis({ color: 0xffd257, roughness: 0.42, clearcoat: 0.15, emissive: 0x4a3206, emissiveIntensity: 0.5 })); const c = oficina(); c(caixaR(0.161, 0.071, 0.004, 0.002, 2), std({ color: 0xc98a24, roughness: 0.6 }), 0, 0, -0.0545); c.pronta(m);
    } else if (n === 'maçã') { tira(); const [g, mat] = modelo('maca').partes[0]; m.geometry = g.clone().translate(0, -0.0427, 0).scale(0.90, 0.95, 0.90); m.material = mat; }
    else if (n === 'copo' || n === 'copo de água') {
      tira(); m.geometry = torno([[0, -0.0535], [0.0275, -0.0535], [0.0300, -0.050], [0.0372, 0.058], [0.0385, 0.060], [0.0400, 0.058], [0.0325, -0.056], [0.0305, -0.0595], [0, -0.0595]], 44); m.material = VIDRO_FINO; if (n !== 'copo') { const a = nova(m, torno([[0, -0.052], [0.0285, -0.052], [0.0300, -0.049], [0.0356, 0.033], [0.0346, 0.0315], [0, 0.0315]], 40), AGUA); a.renderOrder = -1; a.castShadow = false; }
    } else if (n === 'garrafão' || n === 'água da cachoeira') {
      tira(); const pl = casa(fis({ color: 0x9fcde2, roughness: 0.08, transparent: true, opacity: 0.34, clearcoat: 1, depthWrite: false, side: T.DoubleSide })), pts = [[0.001, -0.146], [0.072, -0.149], [0.092, -0.145], [0.0995, -0.130]]; for (let i = 0; i < 4; i++) { const y = -0.105 + i * 0.044; pts.push([0.0995, y - 0.014], [0.0955, y - 0.008], [0.0955, y], [0.0995, y + 0.006]); } pts.push([0.0995, 0.048], [0.094, 0.074], [0.075, 0.094], [0.045, 0.108], [0.034, 0.118], [0.034, 0.150]); m.geometry = torno(pts, 44); m.material = pl;
      const of = oficina(), az = casa(fis({ color: 0x1b5db0, roughness: 0.4, clearcoat: 0.4 })); of(cil(0.040, 0.040, 0.030, 30), az, 0, 0.165, 0); for (let i = 0; i < 30; i++) of(new T.BoxGeometry(0.003, 0.026, 0.003), az, cos(i / 30 * 6.283) * 0.040, 0.165, sin(i / 30 * 6.283) * 0.040, 0, -i / 30 * 6.283, 0); of(tubo([[0.088, 0.060, 0], [0.128, 0.064, 0], [0.134, 0.020, 0], [0.096, 0.006, 0]], 0.0095, 22, 10), az); of.pronta(m); if (n !== 'garrafão') { const a = nova(m, torno([[0, -0.143], [0.088, -0.141], [0.0945, -0.128], [0.0945, 0.046], [0.088, 0.064], [0, 0.064]], 40), casa(fis({ color: 0x6fb6d6, roughness: 0.02, transparent: true, opacity: 0.55, clearcoat: 1 }))); a.renderOrder = -1; a.castShadow = false; }
    } else if (n === 'pão francês') { tira(); prato(); const p = nova(m, filao(0.086, 0.043, 3), crosta('pao-frances', 0.13, 0xffffff), 0, -0.010, 0); p.rotation.y = 0.45; }
    else if (n === 'pão de queijo') { tira(); prato(); [[-0.042, -0.006, 0.022], [0.042, -0.006, 0.020], [0.001, -0.006, -0.045], [0, 0.038, 0]].forEach(([x, y, z], i) => { const g = amassar(new T.IcosahedronGeometry(0.036, 5), 0.0085, 30, i * 3), p = nova(m, g.scale(1.04, 0.90, 1.04), crosta('pao-de-queijo', 0.10, 0xffe2a8, { foto: 0.85, relevo: 1.4 }), x, y, z); p.rotation.set(0, i * 1.3, 0); }); }
    else if (n === 'sonho') {
      tira(); prato(); const massa = crosta('pao-frances', 0.30, 0xc78a48, { foto: 0.15, contraste: 0.55, relevo: 0.5 }), of = oficina(), meia = amassar(torno([[0, 0.030], [0.022, 0.029], [0.042, 0.023], [0.055, 0.012], [0.0585, 0], [0.052, -0.004], [0, -0.004]], 40), 0.0022, 30, 4), creme = casa(fis({ color: 0xf6e3a0, roughness: 0.28, clearcoat: 0.5 })), acucar = casa(std({ color: 0xf8f6f0, roughness: 1 })); of(meia, massa, 0, 0.012, 0); of(meia, massa, 0, -0.008, 0, PI, 0, 0, V(1, 0.9, 1)); of(amassar(new T.TorusGeometry(0.047, 0.0125, 14, 60).rotateX(PI / 2), 0.004, 60, 2), creme, 0, 0.002, 0); of(cil(0.045, 0.045, 0.02, 30), creme, 0, 0.002, 0);
      const r = dado(9); for (let i = 0; i < 260; i++) { const a = r() * 6.283, d = 0.050 * sqrt(r()), y = 0.012 + 0.030 * sqrt(max(0, 1 - (d / 0.060) ** 2)); of(new T.TetrahedronGeometry(0.0009 + r() * 0.0014), acucar, cos(a) * d, y, sin(a) * d, r() * 3, r() * 3, 0); } of.pronta(m);
    } else if (n === 'café') {
      tira(); m.geometry = torno([[0, -0.034], [0.019, -0.034], [0.021, -0.038], [0.024, -0.038], [0.029, -0.030], [0.0395, -0.006], [0.0435, 0.029], [0.0425, 0.0305], [0.0410, 0.029], [0.0370, -0.004], [0.026, -0.028], [0, -0.030]], 44); m.material = louca; const of = oficina(); of(torno([[0, -0.0395], [0.030, -0.0395], [0.040, -0.0375], [0.066, -0.0285], [0.0668, -0.027], [0.064, -0.027], [0.040, -0.0345], [0, -0.0365]], 48), louca); of(tubo([[0.0395, 0.018, 0], [0.056, 0.020, 0], [0.063, 0.008, 0], [0.054, -0.008, 0], [0.036, -0.010, 0]], 0.0042, 26, 10), louca); of(torno([[0, 0.0222], [0.033, 0.0222], [0.0402, 0.0232]], 40), casa(fis({ color: 0x1f0d05, roughness: 0.12, clearcoat: 1 }))); of(new T.TorusGeometry(0.0372, 0.0022, 8, 44).rotateX(PI / 2).scale(1, 0.5, 1), casa(std({ color: 0x8a5a2e, roughness: 0.5 })), 0, 0.0232, 0); of.pronta(m);
    } else if (n === 'massa') { tira(); m.material = louca; const h = new T.RingGeometry(0.0001, 0.128, 64, 26).rotateX(-PI / 2), p = h.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = hypot(x, z), a = atan2(z, x); p.setY(i, 0.0045 * sin(a + r * 120) * suave(r / 0.03) * suave((0.128 - r) / 0.03) + 0.002 * montes(x * 40, 1, z * 40)); } h.computeVertexNormals(); nova(m, h, casa(fis({ color: 0x4a2412, roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.2, side: T.DoubleSide })), 0, 0.036, 0); }
    else if (n === 'bolo' || n === 'bolo queimado') {
      tira(); const q = n !== 'bolo', r1 = q ? 0.106 : 0.111, alto = q ? 0.080 : 0.090, g = amassar(torno([[0, -alto / 2], [r1 + 0.003, -alto / 2], [r1 + 0.004, -alto / 2 + 0.006], [r1, 0], [r1 - 0.001, alto / 2 - 0.010], [r1 - 0.010, alto / 2 - 0.001], [r1 * 0.6, alto / 2 + (q ? 0.004 : 0.002)], [0, alto / 2 + (q ? 0.010 : 0.003)]].flatMap((p, i, l) => i ? [[(p[0] + l[i - 1][0]) / 2, (p[1] + l[i - 1][1]) / 2], p] : [p]), 60), q ? 0.006 : 0.0024, 42); m.geometry = g; m.material = q ? casa(melhorar(std({ color: 0x1c1613, roughness: 1 }), 'bolo', { m: 0.16, foto: 0, contraste: 1.6, relevo: 2, asp: [0, 1] })) : casa(comFoto('bolo', { m: 0.20, foto: 0.95, relevo: 1.4, asp: [0.2, 0.75] }));
      nova(m, torno([[0, -0.0595], [0.075, -0.0595], [0.082, -0.0575], [0.125, -0.0515], [0.145, -0.0455], [0.1455, -0.0435], [0.140, -0.0435], [0.118, -0.0480], [0, -0.0490]], 60), louca); if (q) return;
      const rosa = casa(fis({ color: 0xeab4c4, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.25, sheen: 0.4 })), cob = new T.LatheGeometry([[0, 0.0585], [0.06, 0.0580], [0.095, 0.0565], [0.109, 0.0530], [0.1155, 0.0450], [0.1165, 0.034], [0.1150, 0.024], [0.1125, 0.022]].flatMap((p, i, l) => i ? [[(p[0] + l[i - 1][0]) / 2, (p[1] + l[i - 1][1]) / 2], p] : [p]).map(p => new T.Vector2(...p)), 120), p = cob.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = atan2(z, x), b = suave((0.050 - y) / 0.028); p.setY(i, y - b * 0.024 * suave(0.5 + 0.9 * ruido(cos(a) * 4.2, sin(a) * 4.2, 3) + 0.35 * sin(a * 11)) + (b ? 0 : 0.0016 * sin(hypot(x, z) * 150 + a))); } cob.computeVertexNormals(); nova(m, F.costurar(cob), rosa);
      const of = oficina(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; for (let k = 0; k < 4; k++) of(new T.TorusGeometry(0.0105 - k * 0.0026, 0.0048, 8, 18).rotateX(PI / 2), rosa, cos(a) * 0.087, 0.0610 + k * 0.0040, sin(a) * 0.087); } const cereja = casa(fis({ color: 0x9c0f16, roughness: 0.12, clearcoat: 1 })); of(esf(0.0165, 24, 18), cereja, 0, 0.0735, 0); of(tubo([[0, 0.087, 0], [0.004, 0.100, 0.002], [0.012, 0.110, 0.003]], 0.0011, 10, 6), std({ color: 0x5a6a24, roughness: 0.7 })); const r = dado(4), cg = [0xd8a02a, 0x4a9a6a, 0xc8372d, 0xf6f2e8, 0x3d6fa8]; for (let i = 0; i < 70; i++) { const a = r() * 6.283, d = 0.022 + r() * 0.050; of(new T.CapsuleGeometry(0.0011, 0.0048, 3, 6).rotateZ(PI / 2), GRANULADO[i % 5] || (GRANULADO[i % 5] = std({ color: cg[i % 5], roughness: 0.4 })), cos(a) * d, 0.0598, sin(a) * d, 0, r() * 3, 0); } of.pronta(m);
    } else return;
    m.traverse(k => { if (k.isMesh && k.material.isMeshStandardMaterial) { k.receiveShadow = true; if (!k.material.transparent) k.castShadow = true; } }); m.layers.mask && m.traverse(k => { if (k.isMesh && k !== m && k.material.isMeshStandardMaterial) k.layers.mask = m.layers.mask; });
  }
  const GRANULADO = [], tira2 = (a, b, k) => -une(-a, b, k);

  // ---------- os materiais, pela cor que a peça tem no desenho simples ----------
  const rebocoDeFora = (m, o) => rua(melhorar(m, 'reboco', Object.assign({ m: 1.9, mundo: true, contraste: 0.55, relevo: 1.0, asp: [0.3, 0.62] }, o))), metalPintado = (m, metal = 0.3, asp = 0.48) => { Object.assign(m, { metalness: metal, roughness: asp, bumpMap: metalicos.escuro.bumpMap, bumpScale: 0.35 }); m.userData.foto = 'metal'; m.needsUpdate = true; return m; };
  regra(0xcfccc3, m => rua(melhorar(m, 'cimento', { m: 0.9, mundo: true, contraste: 0.7, relevo: 0.9, asp: [0.5, 0.35], cor: 0xaaa69c }))); regra(0xefe8da, m => rua(pintado(m, { mundo: true, m: 1.2, contraste: 0.4 })));
  regra([0xc98f4e, 0x4f7563, 0xfaf3f0, 0x2f7d5b, 0x6f93b5], m => rebocoDeFora(m, { contraste: 0.75 })); regra(0x7a4a2a, m => { if (m.roughness > 0.85) rebocoDeFora(m, { contraste: 0.75 }); else rua(melhorar(m, 'tabuas', { m: 0.7, mundo: true, foto: 0.3, contraste: 1, cor: 0x8a5a38 })); });
  regra(0x2f3a40, m => { rua(metalPintado(m, 0.5, 0.52)); m.color.set(0x232a2e); }); regra([0x1f5a43, 0x3d4a54, 0x4a3324, 0x2b2f3a, 0x55606b, 0x2f4a5c], m => { metalPintado(m, 0.25, 0.42); });
  regra(0xf7f5ee, m => rua(pintado(m, { mundo: true, m: 0.6, contraste: 0.55 }))); regra(0x8b939a, m => rua(metalPintado(m, 0.85, 0.45))); regra(0x9a7148, m => rua(melhorar(m, 'tabuas', { m: 1.5, mundo: true, foto: 0.55, contraste: 1, relevo: 1, asp: [0.6, 0.3], cor: 0xa9835c })));
  regra(0x8f8d86, m => rua(melhorar(m, 'concreto', { m: 4.5, mundo: true, contraste: 1, relevo: 0.8, asp: [0.4, 0.5] }))); regra(0x6b4a2f, m => rua(melhorar(m, 'casca', { m: 0.5, foto: 0.8 })));
  regra(0x8f6a45, m => casa(madeira(m, 'carvalho', { m: 0.9, foto: 0.35, cor: 0x9a7048 }))); regra(0xc49a6c, m => casa(madeira(m, 'carvalho', { m: 0.8, cor: 0xb98d60 }))); regra(0xf4f2ec, m => pintado(m, { m: 0.9, asp: [0.25, 0.20] }));
  regra(0xd4af61, m => casa(Object.assign(m, { roughness: 0.22, bumpMap: metalicos.aco.bumpMap, bumpScale: 0.08, needsUpdate: true })) && m.color.set(0xc9a052)); regra(0xf7f4ee, m => casa(m) && (m.roughness = 0.2));
  for (const c of [0x1f5f4f, 0x27365a, 0xe6bfc6, 0xd9a441]) regra(c, m => casa(melhorar(m, 'veludo', { m: 0.6, contraste: 0.7, relevo: 0.7, asp: [0.1, 0.75] })));
  regra(0x1f2a44, m => casa(pintado(m))); regra(0x2a3858, (m, k) => { casa(pintado(m)); salas.portinha(k); }); regra(0xf3f1ec, m => casa(melhorar(m, 'marmore', { m: 1.3, mundo: true, foto: 0.8, contraste: 1.1, asp: [0, 0.10], reflexo: 1.1 }))); regra(0xf7f7f4, m => casa(m) && (m.roughness = 0.1));
  regra(0xf3f1ea, m => casa(melhorar(m, 'azulejo', { m: 0.72, mundo: true, foto: 0.5, relevo: 1, asp: [0.6, -0.02], cor: 0xe9e6dc }))); regra(0x4a4e53, m => metalPintado(m, 0.7, 0.4)); regra(0xd9d4c8, m => casa(pintado(m, { mundo: true })));
  regra([0x6fa8c7, 0xf1ece2], m => casa(melhorar(m, 'pelucia', { m: 0.5, mundo: true, contraste: 1.1, relevo: 1.4, asp: [0, 1] }))); regra(0x7a5a3a, m => rua(melhorar(m, 'vime', { m: 0.16, mundo: true, foto: 0.1, contraste: 1, relevo: 1.4, cor: 0x7a5c3c }))); regra([0xc8372d, 0xf2c230], m => { if (!m.userData.foto && m.roughness === 0.5) metalPintado(m, 0.1, 0.38); });
  regra([0x2f9d7a, 0x1f6b4a], m => metalPintado(m, 0.1, 0.4)); regra([0xc8553d, 0x1f4e5a], (m, k) => { pintado(m, { m: 0.9 }); if (k.geometry.type === 'BoxGeometry' && caixaDe(k)[1] > 1.5) salas.almofadar(k); });

  // ---------- a cidade pronta: jogo.js entrega o que fez, e cada coisa ganha a sua cara ----------
  function pronta(c) {
    C = c; const { g, vila, plantado } = c; g.updateMatrixWorld(true);
    const todas = []; g.traverse(m => { if (m.isMesh) todas.push(m); });
    const cor = m => m.material && m.material.color ? m.material.color.getHex() : -1, tipo = m => m.geometry.type, onde = new Map(), b3 = new T.Box3(); const caixaNoMundo = m => { if (!onde.has(m)) onde.set(m, new T.Box3().setFromObject(m)); return onde.get(m); }; void b3;
    // as peças que cabem neste pedaço da cidade (e que passam no filtro) saem, para dar lugar a outras
    const dentro = (x1, x2, y1, y2, z1, z2, f) => todas.filter(m => { if (!m.parent || (f && !f(m))) return false; const b = caixaNoMundo(m); return b.min.x >= x1 && b.max.x <= x2 && b.min.y >= y1 && b.max.y <= y2 && b.min.z >= z1 && b.max.z <= z2; }), some = lista => { for (const m of lista) m.parent.remove(m); return lista; }, emG = m => m.parent === g;

    // o céu, os muros, o chão
    c.materialDoCeu.visible = false; for (const m of todas) if (m.material === c.materialDoCeu) { m.material = ceu; m.renderOrder = -10; }
    for (const m of Object.values(c.guardados)) {
      const h = m.color.getHex(); if (m.userData.foto) continue; m.map = null;
      if (Object.keys(c.guardados).find(k => c.guardados[k] === m)[0] === 't') { const t = {}; m.color.getHSL(t); const barroVermelho = t.h < 0.09 || t.h > 0.95; rua(melhorar(m, 'telha', { m: 2.4, uv: true, mundo: true, foto: barroVermelho ? 0.62 : 0, contraste: 1.05, relevo: 1.5, asp: [0.5, 0.45], cor: barroVermelho ? h : new T.Color(h).lerp(new T.Color(0x9a8c7c), 0.45) })); }
      else if (h === 0xb7b4ab) rua(melhorar(m, 'concreto', { m: 5, mundo: true, foto: 0, contraste: 1.1, relevo: 1, asp: [0.4, 0.55], cor: 0x8b877c })); else if (h === 0xd9d4c7) rua(melhorar(m, 'cimento', { m: 0.8, mundo: true, contraste: 0.75, relevo: 0.9, asp: [0.4, 0.45], cor: 0xb8b2a4 })); else rebocoDeFora(m);
    }
    rua(melhorar(c.asfalto, 'asfalto-gasto', { m: 4.2, mundo: true, foto: 0, contraste: 0.62, relevo: 0.55, asp: [0.6, 0.35], larga: true, mapa: null, cor: 0x6e6b66 })); rua(melhorar(c.calcada, 'calcada', { m: 1.9, mundo: true, foto: 0, contraste: 0.95, relevo: 1.1, asp: [0.6, 0.35], mapa: null, cor: 0xb0a898 })); rua(melhorar(c.grama, 'gramado', { m: 2.6, mundo: true, foto: 0.8, contraste: 1, relevo: 1.2, asp: [0.2, 0.75], larga: true, mapa: null, cor: 0x76884c }));
    rua(melhorar(c.tinta, 'asfalto-gasto', { m: 1.7, mundo: true, contraste: 0.9, relevo: 0.6, asp: [0.3, 0.45], cor: 0xdcdad0 })); rua(melhorar(c.mosaico.material, 'praca', { m: 1.25, mundo: true, contraste: 0.85, relevo: 1.2, asp: [0.6, 0.3], cor: 0xd6cdbb })); rua(melhorar(c.sebeMat, 'sebe', { m: 0.9, mundo: true, foto: 0.55, contraste: 1.05, relevo: 1.6, asp: [0.5, 0.35], mapa: null, cor: 0x4f7a34 }));
    const nossos = c.asfalto.userData.uniformes; animados.push(() => { nossos.fQ.value.set(0.6 - 0.35 * molhado.value, 0.35 - 0.28 * molhado.value, 0, 0); nossos.fP.value.w = 0.9 - 0.45 * molhado.value; });

    // os pisos e as paredes do flat
    casa(melhorar(c.marmore, 'marmore', { m: 2.4, mundo: true, foto: 0.9, contraste: 1, relevo: 0.4, asp: [0, 0.09], mapa: null, reflexo: 1.1 })); casa(melhorar(c.marmoreVerde, 'marmore', { m: 2.4, mundo: true, foto: 0, contraste: 1.6, asp: [0, 0.10], mapa: null, cor: 0x7f9d8e })); casa(melhorar(c.madeiraEscura, 'taco-escuro', { m: 2, mundo: true, foto: 0.85, relevo: 1, asp: [0.8, -0.05], mapa: null, cor: 0xc8a888 }));
    const A = J.SALA.A, creme = salas.hex(0xe6dccb), claro = salas.hex(0xf4f0e6), ouro = salas.hex(0xb9924a), { cana, dentroDe } = salas;
    const quadro = (x, y, y0, y1) => { const d = dentroDe(x, y, 0.10, 0.90, y0, y1); return cana(d - 0.016, 0.034, 0.013) + cana(d - 0.052, 0.012, 0.005); };
    salas.vestirParede(c.chique.parede, salas.paredeDeRelevo(1, 512, 1536, (x, y) => (y < 0.17 ? 0.016 - 0.008 * suave((y - 0.13) / 0.04) : 0) + (y > A - 0.15 ? 0.012 + cana(y - (A - 0.15), 0.03, 0.008) : 0) + quadro(x, y, 1.02, 2.28) + quadro(x, y, 0.30, 0.86) + cana(y - 0.94, 0.045, 0.012), (x, y) => y < 0.17 || y > A - 0.15 ? claro : abs(y - (A - 0.165)) < 0.008 ? ouro : creme));
    casa(c.chique.parede); melhorar(c.chique.lisa, 'reboco', { m: 1.6, mundo: true, contraste: 0.22, relevo: 0.4, asp: [0.5, 0.36] }); comMapa(c.tapeteChique, 'tapete-persa', { asp: [0.2, 0.8], relevo: 1.1 }); casa(c.tapeteChique);
    for (const m of [M.parede, M.paredeLisa, M.teto, M.rodape, M.piso, M.ladrilho, M.azulejo, M.tapete, M.nogueira, M.palha, M.palhaEscura, M.quadro, M.arte, c.chique.lisa]) casa(m);

    // o que o robô vê de perto: as árvores, as cercas vivas, os canteiros
    plantar(g, plantado.arvores); Object.values(c.areas).filter(a => a.n !== 4 && a.n < 13).slice(0, 11).forEach((a, i) => telhados[i].set(a.x1 - 0.07, a.x2 + 0.07, a.z1 - 0.07, a.z2 + 0.07));
    const r = dado(3), f = ramagem(r), escuras = ramagem(r), deCasa = ramagem(r), flores = plantado.flores.slice();
    for (const m of todas) if (m.material === c.sebeMat) arrepiar(f, r, m, 85, 0.15);
    for (const [x, z, raio, n] of plantado.moitas) { for (let i = 0; i < 5; i++) { const a = i * 1.3 + r(), d = i ? raio * 0.5 : 0; punhado(i % 2 ? f : escuras, r, x + cos(a) * d, raio * (0.42 + 0.12 * r()), z + sin(a) * d, raio * 0.62, 17, raio * 0.62, 0.2); } for (let i = 0; i < (n || 0); i++) { const a = r() * 6.283, d = sqrt(r()) * raio * 0.85; flores.push([x + cos(a) * d, raio * (1.10 - 0.55 * (d / raio) ** 2), z + sin(a) * d, 0.042, c.CORES_DAS_FLORES[floor(r() * c.CORES_DAS_FLORES.length)]]); } }
    for (const m of todas) if (cor(m) === 0x2f6b3a && tipo(m) === 'IcosahedronGeometry') { const p = m.getWorldPosition(V()), k = m.geometry.parameters.radius, buxo = k > 0.17; punhado(naArea(p.x, p.z) ? deCasa : buxo ? escuras : f, r, p.x, p.y, p.z, k * (buxo ? 1.0 : 1.1), buxo ? 90 : 9, buxo ? 0.13 : 0.24, 0.1); some([m]); }
    // as floreiras: bolinhas de cor viram flores no meio das folhas
    for (const m of todas) if (m.parent === g && tipo(m) === 'SphereGeometry' && [0.1, 0.09, 0.085].includes(m.geometry.parameters.radius) && m.position.y > 0.3 && m.position.y < 1.1) { const p = m.position; punhado(f, r, p.x, p.y - 0.03, p.z, 0.075, 9, 0.13, 0.3); for (let i = 0; i < 4; i++) flores.push([p.x + (r() - 0.5) * 0.20, p.y + 0.035 + r() * 0.045, p.z + (r() - 0.5) * 0.12, 0.036, cor(m)]); some([m]); }
    for (const [k, mat] of [[f, VERDE], [escuras, ESCURA], [deCasa, DE_CASA]]) { const m = nova(g, k.pronta(), mat); m.geometry.computeBoundingSphere(); } florir(g, flores); capim(g); natureza(g, vila);
    por('bueiro', g, 1.2, -0.052, 5.55, 0.4); por('bueiro', g, 13.55, -0.052, -2.4, 1.1); por('bueiro', g, 21.6, -0.052, 6.8, 2.0);

    // a nossa casa
    some(dentro(0, 1.12, 0, 0.98, 0, 2.2, m => emG(m) && !m.material.isMeshBasicMaterial && caixaDe(m)[1] < 0.95 && m.position.x < 1)); cama(g, 0.58, 0.07, 0.94, 1.98, { base: nogueira, pe: nogueira, cabeceira: 'madeira', edredom: pano(0x34608f, { contraste: 0.8 }) });
    for (const m of dentro(2.6, 4, 0, 2.1, 0, 0.7, k => cor(k) === 0xc49a6c || (k.material.userData && k.material.userData.visto && tipo(k) === 'ExtrudeGeometry'))) if (caixaDe(m)[1] > 1.5) salas.portinha(m);
    for (const m of todas) { const k = cor(m); if (m.parent !== g) continue; if (k === 0xe8d9c0 && tipo(m) === 'BoxGeometry') cortina(m, 0xe6d8c0); else if (k === 0xe6bfc6 && tipo(m) === 'ExtrudeGeometry' && caixaDe(m)[1] > 1.5) cortina(m, 0xd8a8b2); }
    some(dentro(-2.6, -1.9, 0, 0.9, 1.4, 2.1, emG)); vasoSanitario(g, -2.24, 1.75, PI / 2); some(dentro(25.9, 26.7, 0, 0.9, -3.3, -2.5, emG)); vasoSanitario(g, 26.26, -2.9, -PI / 2);
    for (const m of todas) if (m.parent && m.material.isMeshBasicMaterial && tipo(m) === 'CylinderGeometry' && [0xffe6bd, 0xffe9c4].includes(cor(m))) { const q = m.geometry.parameters; m.geometry = cil(q.radiusTop, q.radiusBottom, q.height, 40, true); m.material = casa(melhorar(std({ color: 0xf3e2c2, emissive: 0xffc98a, emissiveIntensity: 0.62, roughness: 0.9, side: T.DoubleSide }), 'linho', { m: 0.22, contraste: 0.7, relevo: 0.8, asp: [0, 0.9] })); m.castShadow = false; { const p = m.getWorldPosition(V()), a = naArea(p.x, p.z); if (a && a.n <= 3) abajures.push(m.material); } }
    // as lojas
    const deEstante = (m, x1, x2) => m.parent === g && m.material.isMeshStandardMaterial && m.position.x > x1 && m.position.x < x2 && m.position.z > 8.6 && m.position.z < 12.5 && ((tipo(m) === 'BoxGeometry' && m.geometry.parameters.width === 0.13 && m.geometry.parameters.depth === 0.1) || (tipo(m) === 'CylinderGeometry' && m.geometry.parameters.radiusTop === 0.055 && m.geometry.parameters.radiusBottom === 0.055));
    estantes(g, 'mercado', todas.filter(m => deEstante(m, 3.5, 8.5))); estantes(g, 'farmacia', todas.filter(m => deEstante(m, 19.6, 23.5))); estantes(g, 'padaria', todas.filter(m => deEstante(m, -4.2, 1.9)));
    some(dentro(4, 5.2, 0, 0.5, 8.5, 9.2, m => emG(m) && !m.material.transparent && (tipo(m) === 'SphereGeometry' || (tipo(m) === 'BoxGeometry' && m.geometry.parameters.height === 0.32)))); caixote(g, 4.32, 8.9, 'laranja'); caixote(g, 4.84, 8.9, 'maca');
    for (const [x, y, z, giro] of [[7.83, 0.765, 10.32, PI / 2], [22.92, 0.765, 10.5, PI / 2], [-1.24, 0.765, 10.2, 0]]) { some(todas.filter(m => m.parent === g && (cor(m) === 0x3a4046 || (m.material.isMeshBasicMaterial && cor(m) === 0x9fe8b0)) && hypot(m.position.x - x, m.position.z - z) < 0.3)); por('caixa-registradora', g, x, y, z, giro, 0.38, { roughness: 0.5 }); }
    { const paes = todas.filter(m => m.parent === g && tipo(m) === 'SphereGeometry' && m.position.z > 8.6 && m.position.z < 10.8 && m.position.x < 0 && m.position.x > -4.2 && m.scale.y === 0.7), of = oficina(), cr = modelo('croissant').partes[0], fl = [filao(0.085, 0.040, 11), filao(0.10, 0.036, 21)], q = [crosta('pao-frances', 0.13, 0xffffff), crosta('pao-frances', 0.16, 0xd8b088)]; paes.forEach((m, i) => { const p = m.position; if (p.z > 10 && i % 2) of(cr[0], cr[1], p.x, 0.905, p.z, 0, r() * 0.7, 0, 1.0); else of(fl[i % 2], q[i % 2], p.x, p.z > 10 ? 0.93 : p.y, p.z, (r() - 0.5) * 0.2, (p.z > 10 ? 0 : PI / 2) + (r() - 0.5) * 0.4, (r() - 0.5) * 0.15); }); some(paes); of.pronta(g); }

    // o flat
    some(dentro(17.2, 19.4, 0, 1.0, -2.0, -1.0, m => emG(m) && !m.material.isMeshBasicMaterial)); sofa(g, 18.3, -1.49);
    for (const m of todas) if (m.parent === g && tipo(m) === 'CylinderGeometry' && cor(m) === 0x1f5f4f) { m.geometry = caixaR(0.34, 0.09, 0.34, 0.043, 8, 0.012); const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / 0.17, z = p.getZ(i) / 0.17, k = max(abs(x), abs(z)) / max(1e-6, hypot(x, z)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } m.geometry.computeVertexNormals(); m.geometry = F.costurar(m.geometry); m.material = veludo(0x1f5f4f); }
    some(dentro(22.3, 24.5, 0, 1.5, -5.0, -2.8, m => emG(m) && !m.material.isMeshBasicMaterial && caixaNoMundo(m).min.x > 22.34)); cama(g, 23.33, -4.93, 1.62, 2.06, { base: veludo(0x27365a), pe: latao2, cabeceira: 'estofada', edredom: pano(0xf0ebe0, { contraste: 0.45 }), manta: pano(0xc79032, { m: 0.25, contraste: 1.1, relevo: 1.3 }), almofada: veludo(0xd8a8b2) });
    for (const m of todas) if (m.parent === g && tipo(m) === 'CylinderGeometry' && m.geometry.parameters.radiusTop === 0.5 && m.geometry.parameters.radiusBottom === 0.42) { m.geometry = torno([[0, -0.29], [0.24, -0.29], [0.27, -0.24], [0.33, -0.17], [0.42, 0.0], [0.462, 0.18], [0.475, 0.245], [0.498, 0.262], [0.505, 0.278], [0.495, 0.292], [0.470, 0.292], [0.450, 0.276], [0.425, 0.14], [0.37, -0.03], [0.25, -0.14], [0, -0.16]], 64); m.material = louca; }

    // a sala da casa azul
    livros(g, todas.filter(m => m.parent === g && tipo(m) === 'BufferGeometry' && !m.material.map && caixaNoMundo(m).min.x > 24.7 && caixaNoMundo(m).max.x < 25.2 && caixaNoMundo(m).min.z > 1 && caixaNoMundo(m).max.z < 2.5));

    // o resto da rua
    if (c.escola) escola(c.escola.p, c.escola.L, c.escola.altura, c.letras); rua(metalPintado(c.ferro, 0.5, 0.52)); c.ferro.color.set(0x232a2e);
    rua(Object.assign(c.vidroDaRua, { roughness: 0.03, metalness: 0, opacity: 0.16, envMapIntensity: 1.4 })); c.vidroDaRua.color.set(0xd6e6ea);
    for (const o of c.objetos) objeto(o); if (vila.tigela) { vila.tigela.malha.material = louca; }
    // as peças que ainda não têm material próprio ganham o da cor delas (os frisos das paredes, as portas, as portinhas)
    for (const m of todas) if (m.parent && m.isMesh) { if (m.material === M.porta && tipo(m) === 'BoxGeometry' && caixaDe(m)[1] > 1.5) salas.almofadar(m); else if (m.material === M.tapete) salas.tapete(m); else if (m.material === c.tapeteChique) salas.tapete(m); }
    salas.vestir(g); g.traverse(m => { if (m.isMesh && m.material.isMeshStandardMaterial && !m.material.transparent && m.material !== M.teto) m.receiveShadow = true; });
    lampada.shadow.radius = 2; lampada.shadow.normalBias = 0.045; lampada.shadow.bias = -0.0036;   // (rente às superfícies compridas, a sombra da lâmpada fazia listras)
  }
  return { preparar, ambiente, antes, hora, pronta, violao, mover, cachorro, pombo, carro, telhado, poste, banco, get C() { return C; }, comodos };
};
