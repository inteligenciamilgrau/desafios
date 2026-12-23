/* O visual realista dos zumbis (desafios 8 e 9).
 *
 * As regras, os botões, a conta de onde cada zumbi está e o que a iA lê continuam todos em jogo.js. Aqui fica só o que se
 * vê: os zumbis de corpo inteiro, com esqueleto; o campo de noite, com lua, névoa rasteira, capim e mata; a pistola com
 * lanterna; as construções das missões; e o acabamento da imagem (o brilho das luzes, o contraste, a beirada mais escura).
 *
 * jogo.js chama window.zumbisReais.montar(...) e usa o que ele devolve. As imagens e as malhas estão em zumbis-arte.js, num
 * arquivo só, embutidas em texto: assim a página também funciona aberta com duplo clique, sem servidor. Os dois arquivos só
 * são carregados nos desafios 8 e 9 (ver index.html). Com ?visual=simples no endereço vale o desenho antigo, de blocos, que
 * é mais leve; ele também vale se zumbis-arte.js não estiver lá.
 */
(() => {
  'use strict';
  const T = window.THREE, ARTE = window.zumbisArte, ENDERECO = new URLSearchParams(location.search);
  if (!T || !ARTE || !/^[89]$/.test(ENDERECO.get('desafio') || '') || ENDERECO.get('visual') === 'simples') return;
  const DEPURAR = ENDERECO.has('depurar');

  // ---------- as imagens e as malhas ----------
  const bytesDe = texto => { const s = atob(texto), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
  const esperas = [], imagens = {};
  // A textura fica pronta quando a imagem acaba de ser lida (uma fração de segundo depois de a página abrir).
  function textura(nome, opcoes) {
    const o = opcoes || {}, chave = nome + JSON.stringify(o);
    if (imagens[chave]) return imagens[chave];
    const t = new T.Texture(), img = new Image();
    t.colorSpace = o.dados ? T.NoColorSpace : T.SRGBColorSpace;
    t.wrapS = o.espelha ? T.MirroredRepeatWrapping : o.solta ? T.ClampToEdgeWrapping : T.RepeatWrapping;
    t.wrapT = o.solta || o.espelha ? T.ClampToEdgeWrapping : T.RepeatWrapping;
    t.anisotropy = o.nitidez || 8;
    if (o.repete) t.repeat.set(o.repete[0], o.repete[1]);
    img.src = 'data:image/webp;base64,' + ARTE.imagens[nome];
    esperas.push(img.decode().then(() => { t.image = img; t.needsUpdate = true; }).catch(() => { }));
    return imagens[chave] = t;
  }
  // As malhas vêm em números inteiros pequenos (ver _zumbis/empacotar.py): aqui voltam a ser metros.
  const MALHAS = {};
  for (const [nome, m] of Object.entries(ARTE.malhas)) {
    const juntas = m.juntas.map(j => new T.Vector3(...j)), geos = {};
    for (const nivel of ['alto', 'baixo']) {
      const d = m[nivel], b = bytesDe(d.dados).buffer, n = d.n, geo = new T.BufferGeometry();
      let onde = 0;
      const ler = (Tipo, quantos) => { const v = new Tipo(b, onde, quantos); onde += v.byteLength; onde += (4 - onde % 4) % 4; return v; };
      const p = ler(Uint16Array, n * 3), pos = new Float32Array(n * 3);
      for (let i = 0; i < n * 3; i++) pos[i] = d.min[i % 3] + p[i] / 65535 * (d.max[i % 3] - d.min[i % 3]);
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new T.BufferAttribute(ler(Int8Array, n * 4), 4, true));
      geo.setAttribute('uv', new T.BufferAttribute(ler(Uint16Array, n * 2), 2, true));
      geo.setAttribute('skinIndex', new T.BufferAttribute(ler(Uint8Array, n * 4), 4));
      geo.setAttribute('skinWeight', new T.BufferAttribute(ler(Uint8Array, n * 4), 4, true));
      geo.setIndex(new T.BufferAttribute(ler(Uint16Array, d.i), 1));
      geo.addGroup(0, d.pele, 0);
      geo.addGroup(d.pele, d.i - d.pele, 1);    // (o fim da lista são os olhos)
      geos[nivel] = geo;
    }
    MALHAS[nome] = { ossos: m.ossos, pais: m.pais, juntas, geos, inversas: juntas.map(j => new T.Matrix4().makeTranslation(-j.x, -j.y, -j.z)) };
  }
  const prontos = { ok: false, espera: null };
  window.zumbisProntos = prontos;               // (ponte.js espera por isto antes de receber o primeiro botão da iA: a primeira imagem dela já sai completa)

  // ---------- as contas de todo dia ----------
  const { sin, cos, abs, min, max, PI, hypot, floor, sqrt, exp } = Math;
  const entre = (v, a, b) => max(a, min(b, v)), mistura = (a, b, f) => a + (b - a) * f, suave = f => { f = entre(f, 0, 1); return f * f * (3 - 2 * f); };
  const V = (x, y, z) => new T.Vector3(x, y, z);
  function dado(semente) { let a = semente >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // Junta várias geometrias numa só (todas com posição, normal e uv), para cada coisa do campo ser um desenho só.
  function juntar(lista) {
    let nv = 0, ni = 0;
    for (const g of lista) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const p = new Float32Array(nv * 3), n = new Float32Array(nv * 3), u = new Float32Array(nv * 2), idx = new Uint32Array(ni);
    let v = 0, i = 0;
    for (const g of lista) {
      const q = g.attributes.position.count;
      p.set(g.attributes.position.array, v * 3); n.set(g.attributes.normal.array, v * 3); u.set(g.attributes.uv.array, v * 2);
      if (g.index) for (let k = 0; k < g.index.count; k++) idx[i++] = g.index.array[k] + v; else for (let k = 0; k < q; k++) idx[i++] = k + v;
      v += q;
    }
    const s = new T.BufferGeometry();
    s.setAttribute('position', new T.BufferAttribute(p, 3)); s.setAttribute('normal', new T.BufferAttribute(n, 3)); s.setAttribute('uv', new T.BufferAttribute(u, 2)); s.setIndex(new T.BufferAttribute(idx, 1));
    return s;
  }
  // O uv de uma peça reta, em metros: a textura tem o mesmo tamanho em todas as faces, seja qual for o tamanho da peça.
  function uvEmMetros(geo, metros, desloca) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal, u = new Float32Array(p.count * 2), d = desloca || 0;
    for (let i = 0; i < p.count; i++) {
      const ax = abs(n.getX(i)), ay = abs(n.getY(i)), az = abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const [a, b] = ay > ax && ay > az ? [x, z] : ax > az ? [z, y] : [x, y];
      u[i * 2] = a / metros + d; u[i * 2 + 1] = b / metros + d * 1.7;
    }
    g.setAttribute('uv', new T.BufferAttribute(u, 2));
    return g;
  }
  // Um ruído liso no plano (0 a 1), de período 256.
  const TABELA = (() => { const r = dado(77), t = new Float32Array(65536); for (let i = 0; i < 65536; i++) t[i] = r(); return t; })();
  function ruido(x, y) {
    const i = floor(x), j = floor(y), f = suave(x - i), g = suave(y - j), t = (a, b) => TABELA[((b & 255) << 8) | (a & 255)];
    return mistura(mistura(t(i, j), t(i + 1, j), f), mistura(t(i, j + 1), t(i + 1, j + 1), f), g);
  }

  // ---------- a névoa ----------
  // A névoa do three.js só conta a distância. Esta também fica rente ao chão, mais densa embaixo, e clareia na direção da lua. Vale para
  // todos os materiais da página (os pedaços de programa são trocados antes de qualquer um ser montado).
  const LUA = V(-0.44, 0.47, -0.80).normalize();   // para que lado está a lua: na frente de onde o robô começa, um pouco à esquerda
  const C = T.ShaderChunk, n3 = v => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vRaio;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vRaio = transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG
    uniform vec3 fogColor; varying vec3 vRaio;   // (vRaio: do olho até este ponto. A distância é medida aqui, em cada ponto: medida nos cantos, um triângulo grande como o chão sairia errado)
    #ifdef FOG_EXP2
      uniform float fogDensity;
    #else
      uniform float fogNear; uniform float fogFar;
    #endif
    vec4 aNevoa() {
      #ifdef FOG_EXP2
        float d = max(length(vRaio), 0.001); vec3 r = vRaio / d;
        float longe = 1.0 - exp(-pow(d * fogDensity, 1.45));
        // a camada rente ao chão: quanto do caminho do olhar passa por ela (a densidade cai para 1/e a cada 0,75 m de altura)
        float k = 1.35, y0 = max(cameraPosition.y, 0.0), dy = r.y * d, t = abs(dy) < 0.001 ? d : d * (1.0 - exp(-k * dy)) / (k * dy);
        float baixa = 1.0 - exp(-0.034 * exp(-k * y0) * 4.0 * max(t, 0.0) * smoothstep(1.5, 9.0, d));
        float lua = pow(max(dot(r, ${n3(LUA)}), 0.0), 6.0);
        vec3 cor = fogColor * (1.0 + 1.5 * lua) + vec3(0.02, 0.03, 0.045) * baixa * (0.5 + 1.6 * lua);
        return vec4(cor, 1.0 - (1.0 - longe) * (1.0 - min(baixa, 0.85)));
      #else
        return vec4(fogColor, smoothstep(fogNear, fogFar, length(vRaio)));
      #endif
    }
  #endif`;
  C.fog_fragment = '#ifdef USE_FOG\n vec4 nev = aNevoa(); gl_FragColor.rgb = mix(gl_FragColor.rgb, nev.rgb, nev.a);\n#endif';

  function montar(J) {
    // (J: o que jogo.js empresta — a cena, as câmeras, o desenhista, o estado; ver "o visual realista" em jogo.js)
    const { cena, camera, voador, renderer, luzGeral, lampada, campanha, ZUMBI, GIRO } = J;
    if (DEPURAR) renderer.debug.checkShaderErrors = true;
    const CAMADA_DAS_MAOS = 20;                 // só os olhos do robô veem a pistola de perto; quem olha de fora vê o robô com a dele
    const agoraS = () => performance.now() / 1000;
    const tempo = { value: 0 };                 // (o relógio do vento e da névoa: só enfeite, não é o do jogo)
    const luminoso = o => new T.MeshBasicMaterial(Object.assign({ toneMapped: false }, o));
    const malha = (pai, geo, mat, x, y, z, sombra) => { const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = sombra !== false; m.receiveShadow = true; pai.add(m); return m; };
    // Um material com a textura também fazendo o relevo: o claro e o escuro da foto viram altos e baixos, e a luz rasante os mostra.
    function solido(nome, o) {
      const { relevo = 2, repete, ...resto } = o || {}, t = textura(nome, repete ? { repete } : {});
      return new T.MeshStandardMaterial(Object.assign({ map: t, bumpMap: t, bumpScale: relevo, roughness: 0.92, metalness: 0, envMapIntensity: 0.5 }, resto));
    }

    // ---------- as luzes ----------
    luzGeral.color.set(0x7d95c4); luzGeral.groundColor.set(0x1a1d18); luzGeral.intensity = 0.62;
    lampada.castShadow = false;
    const luar = new T.DirectionalLight(0xa9c2ff, 2.1);
    luar.castShadow = true;
    luar.shadow.mapSize.set(2048, 2048);
    Object.assign(luar.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 130 });
    luar.shadow.bias = -0.0006; luar.shadow.normalBias = 0.05; luar.shadow.radius = 2.2;
    cena.add(luar, luar.target);
    // A lanterna, debaixo do cano da pistola: clareia para onde o robô olha, e quem está no facho faz sombra comprida atrás.
    const lanterna = new T.SpotLight(0xfff0d2, 90, 60, 0.52, 0.62, 0.9);
    lanterna.castShadow = true;
    lanterna.shadow.mapSize.set(1024, 1024);
    Object.assign(lanterna.shadow.camera, { near: 0.9, far: 46 });
    lanterna.shadow.bias = -0.0012; lanterna.shadow.normalBias = 0.03; lanterna.shadow.radius = 2;
    lanterna.map = (() => {                     // o desenho do facho: o miolo claro, um anel e umas manchas da lente
      const c = document.createElement('canvas'), L = c.width = c.height = 256, g = c.getContext('2d'), d = g.createRadialGradient(L / 2, L / 2, 0, L / 2, L / 2, L / 2), r = dado(4);
      d.addColorStop(0, '#fff'); d.addColorStop(0.26, '#f3efe6'); d.addColorStop(0.36, '#a29e95'); d.addColorStop(0.62, '#6d6a64'); d.addColorStop(0.72, '#7a766f'); d.addColorStop(0.8, '#45433f'); d.addColorStop(1, '#000');
      g.fillStyle = d; g.fillRect(0, 0, L, L);
      for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(0,0,0,${0.03 + 0.05 * r()})`; g.lineWidth = 2 + 5 * r(); g.beginPath(); g.arc(L / 2 + (r() - 0.5) * 12, L / 2 + (r() - 0.5) * 12, r() * L * 0.42, r() * 6, r() * 6 + 2); g.stroke(); }
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
    })();
    cena.add(lanterna, lanterna.target);
    const clarao = new T.PointLight(0xffc46b, 0, 26, 1.35);
    cena.add(clarao);
    const reflexo = new T.PointLight(0xffe9cf, 0.75, 1.3, 1.0);   // o que a lanterna devolve para a mão de quem a segura: só alcança a pistola
    reflexo.position.set(-0.16, 0.16, -0.42); camera.add(reflexo);

    // ---------- o céu ----------
    // As nuvens (uma foto que dá a volta inteira), a lua por trás delas e o clarão em volta dela.
    const matDoCeu = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false, toneMapped: false,
      uniforms: { nuvens: { value: textura('ceu', { nitidez: 4 }) }, lua: { value: textura('lua', { solta: true }) }, tempo },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `uniform sampler2D nuvens, lua; uniform float tempo; varying vec3 vDir;
        float a(float v) { return clamp(v, 0.0, 1.0); }
        void main() {
          vec3 d = normalize(vDir), L = ${n3(LUA)};
          float az = atan(d.x, -d.z) / 6.2831853, el = asin(clamp(d.y, -1.0, 1.0));
          float u = az + 0.58 - ${(Math.atan2(LUA.x, -LUA.z) / (2 * PI)).toFixed(5)} + tempo * 0.00022;
          vec2 q = vec2(u, clamp(el / 1.12, 0.004, 0.996));
          vec3 n = textureGrad(nuvens, q, vec2(dFdx(vDir.x), dFdx(vDir.y)) * 0.0008, vec2(dFdy(vDir.x), dFdy(vDir.y)) * 0.0008).rgb;
          n = pow(n, vec3(1.12)) * 0.95;
          float brilho = dot(n, vec3(0.3, 0.5, 0.2)), cima = smoothstep(0.75, 1.12, el);
          n = mix(n, vec3(0.006, 0.010, 0.018), cima);
          float ang = acos(clamp(dot(d, L), -1.0, 1.0));
          vec3 ld = normalize(cross(vec3(0.0, 1.0, 0.0), L)), lc = cross(L, ld);
          vec2 p = vec2(-dot(d, ld), dot(d, lc)) / 0.047;
          vec4 disco = texture2D(lua, p * 0.46 + 0.5);
          float dentro = step(max(abs(p.x), abs(p.y)), 1.08) * step(0.0, dot(d, L)) * disco.a;
          vec3 cor = n * (1.0 + 2.2 * exp(-ang * 5.0));
          cor = mix(cor, disco.rgb * vec3(1.0, 0.97, 0.9) * 2.6 * (1.0 - 0.45 * a(brilho * 2.0)), dentro);
          cor += vec3(0.30, 0.38, 0.52) * (0.30 * exp(-ang * 9.0) + 0.85 * exp(-ang * 34.0)) * (1.0 - dentro);
          // rente ao horizonte, a névoa: a mesma cor que o campo tem lá longe
          float nev = exp(-max(el, 0.0) * 9.0); vec3 cn = vec3(0.030, 0.043, 0.064) * (1.0 + 1.5 * pow(max(dot(d, L), 0.0), 6.0));
          gl_FragColor = vec4(mix(cor, cn, nev * 0.96), 1.0);
        }`,
    });
    const ceu = new T.Mesh(new T.SphereGeometry(50, 48, 32), matDoCeu);
    ceu.frustumCulled = false; ceu.renderOrder = -10;

    // ---------- os materiais do campo ----------
    const pedra = solido('pedra', { relevo: 3, color: 0xc4cad2 }), casca = solido('casca', { relevo: 4, color: 0x8f8a86 }), madeira = solido('madeira', { relevo: 3, color: 0x9d9890 });
    const concreto = solido('concreto', { relevo: 2.4, color: 0xa9aeb4 }), telha = solido('telha', { relevo: 1.8, color: 0xa8a49e, roughness: 0.75, metalness: 0.25 }), juta = solido('juta', { relevo: 3, color: 0xb5ab98 });
    const amarelo = solido('metal', { relevo: 1.6, color: 0xb0aaa0, roughness: 0.6, metalness: 0.25 }), tabuas = solido('tabuas', { relevo: 1.5, color: 0xb4b8b6 });
    const ferro = solido('metal', { relevo: 1.2, color: 0x43464b, roughness: 0.55, metalness: 0.6 }), borracha = new T.MeshStandardMaterial({ color: 0x121314, roughness: 0.85 });
    // As pedras são tortas e não têm um uv que preste: nelas a foto é projetada pelos três lados.
    const rocha = new T.MeshStandardMaterial({ color: 0xaab0b8, roughness: 0.95, envMapIntensity: 0.5 });
    rocha.onBeforeCompile = s => {
      s.uniforms.foto = { value: textura('pedra') };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo, vNorm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundo = (modelMatrix * vec4(position, 1.0)).xyz; vNorm = normalize(mat3(modelMatrix) * normal);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo, vNorm; uniform sampler2D foto;')
        .replace('#include <map_fragment>', `vec3 pesos = pow(abs(vNorm), vec3(4.0)); pesos /= pesos.x + pesos.y + pesos.z;
          vec3 f3 = texture2D(foto, vMundo.zy * 0.62).rgb * pesos.x + texture2D(foto, vMundo.xz * 0.62).rgb * pesos.y + texture2D(foto, vMundo.xy * 0.62).rgb * pesos.z;
          diffuseColor.rgb *= f3; float altura3 = dot(f3, vec3(0.33));`)
        .replace('#include <normal_fragment_maps>', `{ vec3 sx = normalize(dFdx(-vViewPosition)), sy = normalize(dFdy(-vViewPosition)), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          vec3 gr = sign(det) * (dFdx(altura3) * r1 + dFdy(altura3) * r2) * 2.2; normal = normalize(abs(det) * normal - gr); }`);
    };
    // O chão: duas fotos (capim seco e lama), misturadas em manchas; a lama é molhada e reflete o céu.
    const matDoChao = new T.MeshStandardMaterial({ color: 0xb4b8b8, roughness: 1, map: textura('chao', { nitidez: 16 }), envMapIntensity: 1 });
    matDoChao.onBeforeCompile = s => {
      s.uniforms.lama = { value: textura('lama', { nitidez: 16 }) };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vChao;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvChao = (modelMatrix * vec4(position, 1.0)).xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec2 vChao; uniform sampler2D lama; float molhado = 0.0, alturaDoChao = 0.0;
          float sorte2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float liso(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sorte2(i), sorte2(i + vec2(1, 0)), f.x), mix(sorte2(i + vec2(0, 1)), sorte2(i + vec2(1, 1)), f.x), f.y); }
          float manchas(vec2 p) { return 0.5 * liso(p) + 0.3 * liso(p * 2.3 + 7.0) + 0.2 * liso(p * 5.1 + 3.0); }
          vec2 roda2(vec2 p, float a) { return vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a)); }`)
        .replace('#include <map_fragment>', `
          vec2 p = vChao; float m1 = manchas(p * 0.21), m2 = manchas(p * 0.055 + 31.0);
          vec3 c1 = texture2D(map, p / 2.6).rgb, c2 = texture2D(map, roda2(p, 1.1) / 4.3).rgb, l1 = texture2D(lama, roda2(p, 0.4) / 2.9).rgb;
          vec3 cap = mix(c1, c2, smoothstep(0.35, 0.65, manchas(p * 0.5 + 11.0)));
          float quantaLama = smoothstep(0.56, 0.72, m1 + 0.22 * (dot(l1, vec3(0.6)) - dot(cap, vec3(0.6))) + 0.25 * (m2 - 0.5));
          vec3 chao = mix(cap, l1 * 0.85, quantaLama) * (0.62 + 0.76 * m2);
          alturaDoChao = dot(chao, vec3(0.4)); molhado = quantaLama * smoothstep(0.60, 0.80, m1) * smoothstep(0.42, 0.20, dot(l1, vec3(0.4))); chao *= 1.0 - 0.45 * molhado;
          diffuseColor.rgb *= chao;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.97, 0.52, molhado);')
        .replace('#include <normal_fragment_maps>', `{ vec3 sx = normalize(dFdx(-vViewPosition)), sy = normalize(dFdy(-vViewPosition)), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1), perto = exp(-length(vViewPosition) * 0.07);
          vec3 gr = sign(det) * (dFdx(alturaDoChao) * r1 + dFdy(alturaDoChao) * r2) * 3.2 * perto * (1.0 - 0.8 * molhado); normal = normalize(abs(det) * normal - gr); }`);
    };

    // ---------- as árvores mortas ----------
    // Cada árvore é um tronco torto que se divide em galhos, e os galhos em ramos: uma malha só, com cinco feitios que se repetem virados.
    function feitioDeArvore(semente, alto, grosso) {
      const r = dado(semente), pos = [], nor = [], uv = [], idx = [], eixoY = V(0, 1, 0), a = V(), b = V();
      function ramo(origem, dir, comp, raio, nivel) {
        const lados = nivel === 0 ? 11 : nivel === 1 ? 7 : nivel === 2 ? 5 : 3, passos = nivel === 0 ? 11 : nivel === 1 ? 8 : nivel === 2 ? 5 : 3, d = dir.clone().normalize(), p = origem.clone(), giro = r() * 6.28;
        let anel = -1; const pontos = [];
        for (let i = 0; i <= passos; i++) {
          const f = i / passos, rr = raio * (nivel === 0 ? (1 - 0.72 * f) * (1 + 0.9 * exp(-f * 11)) : (1 - 0.85 * f)) + 0.004;
          a.copy(abs(d.y) > 0.9 ? V(1, 0, 0) : eixoY).cross(d).normalize(); b.copy(d).cross(a);
          const base = pos.length / 3;
          for (let j = 0; j <= lados; j++) {
            const t = j / lados * 2 * PI + giro, calombo = nivel === 0 ? 1 + 0.16 * sin(t * 3 + f * 5) + 0.10 * sin(t * 5 - f * 9) + (f < 0.12 ? 0.35 * max(0, sin(t * 4 + 1)) * (1 - f / 0.12) : 0) : 1, c = cos(t), s = sin(t);
            pos.push(p.x + (a.x * c + b.x * s) * rr * calombo, p.y + (a.y * c + b.y * s) * rr * calombo, p.z + (a.z * c + b.z * s) * rr * calombo);
            nor.push(a.x * c + b.x * s, a.y * c + b.y * s, a.z * c + b.z * s);
            uv.push(j / lados * max(1, Math.round(raio * 9)), f * comp / 1.5);
          }
          if (anel >= 0) for (let j = 0; j < lados; j++) idx.push(anel + j, base + j, anel + j + 1, anel + j + 1, base + j, base + j + 1);
          anel = base; pontos.push([p.clone(), d.clone(), rr, f]);
          const treme = nivel === 0 ? 0.13 : 0.30;
          d.x += (r() - 0.5) * treme * 2; d.z += (r() - 0.5) * treme * 2; d.y += (r() - 0.5) * treme + (nivel > 0 ? 0.05 : 0.02); d.normalize();
          p.addScaledVector(d, comp / passos);
        }
        if (nivel >= 3) return;
        const quantos = nivel === 0 ? 9 : nivel === 1 ? 6 : 4;
        for (let i = 0; i < quantos; i++) {
          const f = nivel === 0 ? 0.34 + 0.64 * (i + r() * 0.7) / quantos : 0.25 + 0.75 * (i + r()) / quantos, q = pontos[min(passos, Math.round(f * passos))], ang = i * 2.4 + r() * 1.3, abre = nivel === 0 ? 0.75 + 0.45 * r() : 0.5 + 0.6 * r();
          a.copy(abs(q[1].y) > 0.9 ? V(1, 0, 0) : eixoY).cross(q[1]).normalize(); b.copy(q[1]).cross(a);
          const nd = q[1].clone().multiplyScalar(cos(abre)).addScaledVector(a, sin(abre) * cos(ang)).addScaledVector(b, sin(abre) * sin(ang));
          ramo(q[0], nd, comp * (nivel === 0 ? 0.52 - 0.25 * f + 0.12 * r() : 0.5 + 0.15 * r()), max(0.005, q[2] * (0.42 + 0.25 * r())), nivel + 1);
        }
      }
      ramo(V(0, -0.12, 0), V((r() - 0.5) * 0.2, 1, (r() - 0.5) * 0.2), alto, grosso, 0);
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      return g;
    }
    let feitios = null;
    function arvore(pai, x, z, giro, tamanho, qual) {
      feitios = feitios || [[11, 6.4, 0.27], [23, 7.2, 0.30], [37, 5.6, 0.24], [58, 8.0, 0.33], [71, 6.8, 0.28]].map(f => feitioDeArvore(...f));
      const m = malha(pai, feitios[abs(qual) % feitios.length], casca, x, 0, z);
      m.rotation.y = giro; m.scale.setScalar(tamanho);
      return m;
    }

    // ---------- pedras, lápides e cercas ----------
    const rochas = [1, 2, 3].map(s => {
      const g = new T.IcosahedronGeometry(1, 12), p = g.attributes.position, r = dado(s * 91), cortes = [];
      for (let i = 0; i < 9; i++) cortes.push([V(r() - 0.5, r() * 0.9 - 0.25, r() - 0.5).normalize(), 0.62 + 0.3 * r()]);   // (faces quebradas: planos que aparam a bola)
      const v = V();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        let f = 1;
        for (const [n, d] of cortes) { const e = v.dot(n); if (e * f > d) f = mistura(f, d / e, 0.86); }
        f += 0.10 * (ruido(v.x * 2.2 + 9 * s, v.y * 2.2 + v.z * 1.7) - 0.5) + 0.05 * (ruido(v.x * 6 + v.y * 3, v.z * 6 + 5 * s) - 0.5);
        p.setXYZ(i, v.x * f, v.y * f, v.z * f);
      }
      // (as faces do icosaedro não dividem vértices: a normal lisa sai da média de quem está no mesmo lugar)
      g.computeVertexNormals();
      const n = g.attributes.normal, mapa = new Map(), ch = i => `${Math.round(p.getX(i) * 400)},${Math.round(p.getY(i) * 400)},${Math.round(p.getZ(i) * 400)}`;
      for (let i = 0; i < p.count; i++) { const k = ch(i), q = mapa.get(k) || [0, 0, 0]; q[0] += n.getX(i); q[1] += n.getY(i); q[2] += n.getZ(i); mapa.set(k, q); }
      for (let i = 0; i < p.count; i++) { const q = mapa.get(ch(i)), l = hypot(...q) || 1; n.setXYZ(i, q[0] / l, q[1] / l, q[2] / l); }
      return g;
    });
    // As lápides: uma de topo redondo, uma de ombros, uma cruz; a pedra gasta e um pouco afundada no chão.
    const lapides = (() => {
      const extr = (f, fundo) => { const g = new T.ExtrudeGeometry(f, { depth: fundo, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 14 }); g.translate(0, 0, -fundo / 2); return uvEmMetros(g, 1.1, 0.3); };
      const a = new T.Shape(); a.moveTo(-0.27, -0.1); a.lineTo(-0.27, 0.66); a.absarc(0, 0.66, 0.27, PI, 0, true); a.lineTo(0.27, -0.1); a.closePath();
      const b = new T.Shape(); b.moveTo(-0.28, -0.1); b.lineTo(-0.28, 0.62); b.quadraticCurveTo(-0.17, 0.62, -0.17, 0.72); b.absarc(0, 0.72, 0.17, PI, 0, true); b.quadraticCurveTo(0.17, 0.62, 0.28, 0.62); b.lineTo(0.28, -0.1); b.closePath();
      const c = new T.Shape(); for (const [x, y] of [[-0.075, -0.1], [-0.075, 0.58], [-0.27, 0.58], [-0.27, 0.74], [-0.075, 0.74], [-0.075, 1.06], [0.075, 1.06], [0.075, 0.74], [0.27, 0.74], [0.27, 0.58], [0.075, 0.58], [0.075, -0.1]]) c.lineTo(x, y);
      const pe = uvEmMetros(new T.BoxGeometry(0.74, 0.16, 0.34), 1.1); pe.translate(0, 0.05, 0);
      return [juntar([extr(a, 0.13), pe]), juntar([extr(b, 0.12), pe]), juntar([extr(c, 0.12), pe])];
    })();
    function lapide(pai, x, z, giro, torta, qual) {
      const m = malha(pai, lapides[abs(qual) % 3], pedra, x, 0, z);
      m.rotation.set((torta - 0.5) * 0.18, giro, (torta - 0.5) * 0.22);
      return m;
    }
    function cerca(pai) {
      const X = campanha.X + 0.6, z1 = campanha.Z1 - 0.6, z2 = campanha.Z2 + 0.6, r = dado(31), pecas = [], um = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
      const poe = (geo, x, y, z, rx, ry, rz) => { um.compose(V(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), V(1, 1, 1)); pecas.push(geo.applyMatrix4(um)); };
      const mourao = () => uvEmMetros(new T.CylinderGeometry(0.055 + 0.02 * r(), 0.075 + 0.015 * r(), 1.42 + 0.2 * r(), 7).toNonIndexed(), 1.6, r());
      const trilho = c => uvEmMetros(new T.BoxGeometry(0.11, 0.04, c + 0.16).rotateZ(PI / 2), 1.6, r());
      const lance = (ax, az, bx, bz) => {
        const c = hypot(bx - ax, bz - az), giro = Math.atan2(bx - ax, bz - az);
        poe(mourao(), ax, 0.62, az, (r() - 0.5) * 0.14, r() * 6, (r() - 0.5) * 0.14);
        for (const y of [0.46, 0.96]) if (r() > 0.07) poe(trilho(c), (ax + bx) / 2, y + (r() - 0.5) * 0.06, (az + bz) / 2, r() < 0.08 ? 0.24 : (r() - 0.5) * 0.05, giro, 0);   // (aqui e ali falta uma tábua, ou uma caiu de um lado)
      };
      const nl = Math.round((z2 - z1) / 2.04), nf = Math.round(2 * X / 2.09);
      for (let i = 0; i < nl; i++) for (const l of [-X, X]) lance(l, z1 + (z2 - z1) * i / nl, l, z1 + (z2 - z1) * (i + 1) / nl);
      for (let i = 0; i < nf; i++) for (const p of [z1, z2]) lance(-X + 2 * X * i / nf, p, -X + 2 * X * (i + 1) / nf, p);
      malha(pai, juntar(pecas), madeira);
    }

    // ---------- o capim ----------
    // Milhares de tufos, cada um com dois recortes de foto cruzados, que balançam com o vento.
    const matDoCapim = new T.MeshStandardMaterial({ map: textura('capim', { solta: true, nitidez: 4 }), alphaTest: 0.42, side: T.DoubleSide, roughness: 1, color: 0x9fa59a, envMapIntensity: 0.3 });
    matDoCapim.alphaToCoverage = true;
    matDoCapim.onBeforeCompile = s => {
      s.uniforms.tempo = tempo;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float tempo; attribute vec2 recorte;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = uv * 0.5 + recorte;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          { vec3 base = instanceMatrix[3].xyz; float v = sin(tempo * 1.3 + base.x * 0.35 + base.z * 0.22) + 0.5 * sin(tempo * 2.9 + base.x * 1.1); transformed.x += position.y * position.y * 0.10 * v; transformed.z += position.y * position.y * 0.05 * v; }`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);');   // (a luz bate nele como no chão: os recortes não aparecem)
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    let capim = null;
    function plantar(pai, quantos, sorteia, livre) {
      if (capim) { capim.parent.remove(capim); capim.dispose(); }
      const um = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0), g = juntar([um, um.clone().rotateY(PI / 3), um.clone().rotateY(2 * PI / 3)]), r = dado(1234), m = new T.Matrix4(), q = new T.Quaternion(), recorte = new Float32Array(quantos * 2), cor = new T.Color();
      capim = new T.InstancedMesh(g, matDoCapim, quantos);
      let k = 0;
      for (let volta = 0; k < quantos && volta < quantos * 6; volta++) {
        const [x, z] = sorteia(r), tufo = ruido(x * 0.33 + 40, z * 0.33 + 40) * 0.65 + ruido(x * 1.1, z * 1.1 + 9) * 0.35;
        if (tufo < 0.36 + 0.3 * r() || !livre(x, z)) continue;
        const s = r(), tipo = s < 0.27 ? 0 : s < 0.82 ? 1 : s < 0.92 ? 2 : 3, alto = [0.62, 0.34, 0.62, 0.5][tipo] * (0.65 + 0.7 * r());
        m.compose(V(x, -0.015, z), q.setFromAxisAngle(V(0, 1, 0), r() * 6.28), V(alto * (tipo === 1 ? 1.7 : 1), alto, alto * (tipo === 1 ? 1.7 : 1)));
        capim.setMatrixAt(k, m); recorte.set([[0, 0.5], [0.5, 0.5], [0, 0], [0.5, 0]][tipo], k * 2);
        capim.setColorAt(k, cor.setScalar(0.62 + 0.55 * r())); k++;
      }
      capim.count = k;
      g.setAttribute('recorte', new T.InstancedBufferAttribute(recorte, 2));
      capim.receiveShadow = true; capim.castShadow = false; capim.frustumCulled = false;
      pai.add(capim);
    }

    // ---------- a névoa que passa e a poeira ----------
    const bruma = [], sopro = (() => {
      const c = document.createElement('canvas'), L = c.width = c.height = 256, g = c.getContext('2d'), im = g.createImageData(L, L);
      for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) {
        const u = x / L * 2 - 1, v = y / L * 2 - 1, n = 0.5 * ruido(x / 34, y / 24) + 0.3 * ruido(x / 15 + 50, y / 11) + 0.2 * ruido(x / 7, y / 6 + 80), a = max(0, 1 - hypot(u, v) ** 1.6) * suave((n - 0.22) / 0.55), i = (y * L + x) * 4;
        im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = 255 * a;
      }
      g.putImageData(im, 0, 0); return new T.CanvasTexture(c);
    })();
    function criarBruma(pai) {
      const r = dado(66);
      for (let i = 0; i < 22; i++) {
        const s = new T.Sprite(new T.SpriteMaterial({ map: sopro, color: 0x5f7694, transparent: true, opacity: 0.10 + 0.08 * r(), depthWrite: false, fog: false, rotation: 0 }));
        const l = 9 + 9 * r(); s.scale.set(l, l * 0.19, 1); s.renderOrder = 3;   // (altos o bastante para se desmancharem antes do chão: senão ele os corta numa linha reta)
        Object.assign(s.userData, { x: (r() - 0.5) * 70, z: (r() - 0.5) * 70, y: l * 0.19 * 0.5, v: 0.18 + 0.3 * r(), op: s.material.opacity });
        pai.add(s); bruma.push(s);
      }
    }
    const poeira = (() => {
      const n = 260, p = new Float32Array(n * 3), r = dado(9), g = new T.BufferGeometry();
      for (let i = 0; i < n * 3; i++) p[i] = r();
      g.setAttribute('position', new T.BufferAttribute(p, 3));
      const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { tempo, olho: { value: V() }, frente: { value: V() } },
        vertexShader: `uniform float tempo; uniform vec3 olho, frente; varying float a; void main() { vec3 c = vec3(14.0, 4.0, 14.0), q = position * c + vec3(tempo * 0.21, -tempo * 0.05 + 0.2 * sin(tempo * 0.4 + position.x * 40.0), tempo * 0.08);
          q = mod(q - olho + c * 0.5, c) - c * 0.5 + olho; vec3 d = q - olho; float l = length(d); a = smoothstep(0.90, 0.985, dot(d / l, frente)) * smoothstep(0.5, 1.6, l) * smoothstep(7.0, 3.0, l);
          vec4 v = viewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp(9.0 / -v.z, 1.0, 5.0); }`,
        fragmentShader: 'varying float a; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.93, 0.8) * 0.8, a * smoothstep(0.5, 0.1, d) * 0.5); }' });
      const s = new T.Points(g, m); s.frustumCulled = false; s.renderOrder = 4; return s;
    })();

    // ---------- o campo ----------
    let chaoLivre = () => true;
    function campo(g) {
      J.longe(camera, voador);
      cena.fog = new T.FogExp2(0x000000, 0.0165);
      cena.fog.color.setRGB(0.030, 0.043, 0.064);
      cena.add(ceu);
      const chao = malha(g, new T.CircleGeometry(170, 64), matDoChao, 0, 0, 0, false);
      chao.rotation.x = -PI / 2;
      // a mata em volta: duas fileiras de silhuetas, a de trás mais apagada pela névoa
      for (const [raio, alto, desloca, cor, voltas] of [[74, 15, 0.13, 0x0b0f14, 4], [112, 25, 0.61, 0x141b25, 4]]) {
        const t = textura('mata', { espelha: true, repete: [voltas, 1], nitidez: 4 }), m = new T.MeshBasicMaterial({ map: t, color: cor, alphaTest: 0.28, side: T.BackSide, transparent: false });
        m.alphaToCoverage = true;
        const faixa = malha(g, new T.CylinderGeometry(raio, raio, alto, 72, 1, true), m, 0, alto / 2 - 0.5, campanha ? -22 : 0, false);
        faixa.rotation.y = desloca * 6.28; faixa.receiveShadow = false;
      }
      criarBruma(g);
      g.add(poeira);
      const r = dado(8);
      if (!campanha) {
        const laje = malha(g, uvEmMetros(new T.CylinderGeometry(1.15, 1.28, 0.07, 40), 2.2, 0.2), concreto, 0, 0.0, 0);
        laje.castShadow = false;
        for (let k = 0; k < 8; k++) {           // entre um lado e outro por onde os zumbis vêm, para não taparem nenhum
          const meio = (k + 0.5) * GIRO, em = (raio, ang) => [-sin(ang) * raio, -cos(ang) * raio];
          let [x, z] = em(6.5 + 5.5 * r(), meio + (r() - 0.5) * 0.2);
          lapide(g, x, z, meio + (r() - 0.5) * 0.7, r(), k);
          [x, z] = em(12.5 + 4 * r(), meio + (r() - 0.5) * 0.24); lapide(g, x, z, meio + (r() - 0.5) * 0.9, r(), k + 1);
          for (const longe of [16 + 7 * r(), 27 + 8 * r()]) { [x, z] = em(longe, meio + (r() - 0.5) * 0.26); arvore(g, x, z, r() * 6.28, 0.85 + 0.4 * r(), k + (longe > 25 ? 3 : 0)); }
          for (let i = 0; i < 3; i++) { [x, z] = em(37 + 24 * r(), meio + (r() - 0.5) * 0.8); arvore(g, x, z, r() * 6.28, 0.9 + 0.7 * r(), k + i); }
          [x, z] = em(9 + 14 * r(), meio + (r() - 0.5) * 0.3); const p = malha(g, rochas[k % 3], rocha, x, 0.08, z), t = 0.3 + 0.5 * r(); p.scale.set(t, t * 0.75, t); p.rotation.y = r() * 6;
        }
        plantar(g, 9000, s => { const a = s() * 6.283, d = 1.7 + 34 * s() ** 0.75; return [sin(a) * d, cos(a) * d]; }, () => true);
      }
    }
    // A cerca de uma missão (cada uma tem o seu tamanho) e as árvores de fora dela.
    function cercar(g) {
      const r = dado(8);
      cerca(g);
      const X = campanha.X + 0.6, z1 = campanha.Z1 - 0.6, z2 = campanha.Z2 + 0.6;
      for (let i = 0; i < 46; i++) {          // as árvores de fora da cerca
        const lado = i % 4, f = r(), d = 2.2 + 22 * r() ** 1.4;
        const [x, z] = lado === 0 ? [-X - d, z1 - 6 + f * (z2 - z1 + 12)] : lado === 1 ? [X + d, z1 - 6 + f * (z2 - z1 + 12)] : lado === 2 ? [(f * 2 - 1) * (X + 12), z1 - d] : [(f * 2 - 1) * (X + 12), z2 + d + 2];
        arvore(g, x, z, r() * 6.28, 0.75 + 0.6 * r(), i);
      }
    }
    // Um obstáculo das missões: o mesmo lugar e o mesmo raio que jogo.js usa para barrar o caminho.
    function obstaculo(pai, o, i) {
      if (o.nome === 'pedra') {
        const p = malha(pai, rochas[i % 3], rocha, o.x, o.r * 0.22, o.z);
        p.scale.set(o.r * 1.12, o.r * (0.75 + 0.45 * o.alto), o.r * 1.12); p.rotation.y = o.giro;
      } else if (o.nome === 'árvore') arvore(pai, o.x, o.z, o.giro, 0.85 + 0.35 * o.alto, i);
      else lapide(pai, o.x, o.z, o.giro, o.alto, i);
    }
    function plantarNaMissao(pai) {
      const X = campanha.X, z1 = campanha.Z1, z2 = campanha.Z2, ob = campanha.obstaculos;
      plantar(pai, Math.round(12500 * (2 * X + 18) * (z2 - z1 + 13) / 3174), s => [(s() * 2 - 1) * (X + 9), z1 - 7 + s() * (z2 - z1 + 13)], (x, z) => !(campanha.ocupado(x, z) || (abs(x) < 3.4 && abs(z - 4.1) < 1.9)) && !ob.some(o => hypot(x - o.x, z - o.z) < o.r * (o.predio ? 0.95 : 0.8)));
    }

    // ---------- as construções das missões ----------
    const placa = (texto, l, a, fundo, tinta) => {
      const c = document.createElement('canvas'), g = c.getContext('2d'), r = dado(texto.length * 77); c.width = l; c.height = a;
      g.fillStyle = fundo; g.fillRect(0, 0, l, a); g.fillStyle = tinta; g.font = `bold ${Math.round(a * 0.6)}px "Arial Narrow", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(texto, l / 2, a * 0.54, l - 40);
      g.strokeStyle = tinta; g.lineWidth = 5; g.strokeRect(9, 9, l - 18, a - 18);
      for (let i = 0; i < 260; i++) { g.fillStyle = r() < 0.6 ? `rgba(70,42,24,${0.10 + 0.3 * r()})` : `rgba(20,20,20,${0.1 + 0.25 * r()})`; const t = 1 + 9 * r() * r(); g.fillRect(r() * l, r() * a, t, t * (1 + 4 * r())); }   // (ferrugem e sujeira)
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
    };
    const letreiro = (texto, l, a, fundo, tinta) => { const t = placa(texto, l, a, fundo, tinta); return new T.MeshStandardMaterial({ map: t, color: 0x6f6f6f, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.28, roughness: 0.9 }); };   // (acende um pouco, para dar para ler de longe)
    const brilhoRedondo = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), d = g.createRadialGradient(64, 64, 0, 64, 64, 64); d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(0.18, 'rgba(255,255,255,.55)'); d.addColorStop(0.5, 'rgba(255,255,255,.12)'); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
    const halo = (pai, cor, tam, x, y, z) => { const s = new T.Sprite(new T.SpriteMaterial({ map: brilhoRedondo, color: cor, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, opacity: 0 })); s.scale.setScalar(tam); s.position.set(x, y, z); pai.add(s); return s; };
    const caixa = (pai, l, a, p, mat, x, y, z, metros) => malha(pai, uvEmMetros(new T.BoxGeometry(l, a, p), metros || 2.4, (x + z) * 0.13), mat, x, y, z);
    const foto = (nome, l, a, mat) => new T.Mesh(new T.PlaneGeometry(l, a), Object.assign(solido(nome, Object.assign({ relevo: 1.6 }, mat))));
    // Sacos de areia: cada um meio murcho, empilhados como tijolos.
    const saco = (() => { const g = new T.SphereGeometry(1, 18, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = v => Math.sign(v) * abs(v) ** 0.55; p.setXYZ(i, q(x) * 0.36 * (1 - 0.10 * y * y), q(y) * 0.125 * (1 - 0.5 * abs(x) ** 5), q(z) * 0.19 * (1 - 0.25 * abs(x) ** 6)); } g.computeVertexNormals(); return uvEmMetros(g, 0.8); })();
    function sacos(pai, x, y, z, giro, r) { const s = malha(pai, saco, juta, x, y, z); s.rotation.set((r() - 0.5) * 0.12, giro + (r() - 0.5) * 0.16, (r() - 0.5) * 0.08); s.scale.set(1 + 0.1 * r(), 0.95 + 0.15 * r(), 1); }
    function abrigo(pai, zDoAbrigo) {
      const g = new T.Group(), r = dado(17);
      g.position.set(0, 0, zDoAbrigo);
      caixa(g, 6.4, 2.45, 2.8, concreto, 0, 1.2, 0, 2.6); caixa(g, 6.95, 0.26, 3.35, concreto, 0, 2.55, 0, 2.6);
      for (const x of [-3.05, 3.05]) caixa(g, 0.4, 2.45, 0.42, concreto, x, 1.2, -1.42, 2.6);   // os pilares dos cantos
      const vao = caixa(g, 1.42, 2.15, 0.16, concreto, 0, 1.06, -1.44, 1.7); vao.scale.x = 1;
      const porta = foto('porta-ferro', 1.1, 1.95, { roughness: 0.6, metalness: 0.35 }); porta.position.set(0, 0.98, -1.53); porta.rotation.y = PI; porta.receiveShadow = true; g.add(porta);
      const fresta = new T.MeshStandardMaterial({ color: 0x1a1f25, roughness: 0.35, emissive: 0xffb45e, emissiveIntensity: 0 });
      for (const x of [-2.1, 2.1]) {
        caixa(g, 1.42, 0.14, 0.2, concreto, x, 1.9, -1.46, 1.6); caixa(g, 1.42, 0.14, 0.2, concreto, x, 1.4, -1.46, 1.6);
        malha(g, new T.BoxGeometry(1.15, 0.36, 0.05), fresta, x, 1.65, -1.41); for (let i = -2; i <= 2; i++) malha(g, new T.CylinderGeometry(0.014, 0.014, 0.4, 6), ferro, x + i * 0.22, 1.65, -1.46);   // as grades
      }
      const nome = malha(g, new T.PlaneGeometry(1.7, 0.42), letreiro('ABRIGO', 512, 128, '#3b4238', '#dcd9c6'), 0, 2.32, -1.535, false); nome.rotation.y = PI;
      for (const lado of [-1, 1]) for (let f = 0; f < 4; f++) for (let i = 0; i < 4 - (f > 2 ? 1 : 0); i++) sacos(g, lado * (1.12 + 0.66 * i + (f % 2 ? 0.33 : 0)), 0.12 + 0.205 * f, -1.82 + 0.03 * (r() - 0.5), 0, r);
      for (const lado of [-1, 1]) for (let f = 0; f < 3; f++) for (let i = 0; i < 2; i++) sacos(g, lado * (3.42 + 0.02 * r()), 0.12 + 0.205 * f, -1.45 + 0.66 * i + (f % 2 ? 0.33 : 0), PI / 2, r);
      malha(g, new T.CylinderGeometry(0.016, 0.028, 2.6, 7), ferro, 2.4, 3.9, 0.6); for (let i = 0; i < 4; i++) malha(g, new T.CylinderGeometry(0.008, 0.008, 0.9 - 0.16 * i, 5), ferro, 2.4, 4.3 + 0.24 * i, 0.6).rotation.z = PI / 2;   // a antena
      const barrilha = malha(g, uvEmMetros(new T.CylinderGeometry(0.3, 0.3, 0.9, 20), 1.6), ferro, -2.75, 0.45, -2.35); barrilha.rotation.y = 1;
      const farol = luminoso({ color: 0xff4d3d }); malha(g, new T.SphereGeometry(0.045, 10, 8), farol, 2.4, 5.22, 0.6, false); halo(g, 0xff4030, 0.8, 2.4, 5.22, 0.6).material.opacity = 0.7;
      const bulbo = luminoso({ color: 0x3a3f46 }); malha(g, new T.CylinderGeometry(0.17, 0.1, 0.12, 16, 1, true), Object.assign(ferro.clone(), { side: T.DoubleSide }), 0, 2.62, -1.95).castShadow = false; malha(g, new T.SphereGeometry(0.06, 12, 8), bulbo, 0, 2.56, -1.95, false);
      const braco = malha(g, new T.CylinderGeometry(0.018, 0.018, 0.5, 6), ferro, 0, 2.7, -1.75); braco.rotation.x = PI / 2;
      const luz = new T.PointLight(0xffc684, 0, 15, 1.5), brilho = halo(g, 0xffc070, 1.0, 0, 2.55, -2.0); luz.position.set(0, 2.0, -3.3); g.add(luz);
      pai.add(g);
      return { acender(ligada) { fresta.emissiveIntensity = ligada ? 1.1 : 0; bulbo.color.set(ligada ? 0xffe2b0 : 0x2a2d31); luz.intensity = ligada ? 15 : 0; brilho.material.opacity = ligada ? 0.6 : 0; nome.material.emissiveIntensity = ligada ? 0.3 : 0.22; } };
    }
    function gerador(pai, x, z) {
      const g = new T.Group(), piloto = luminoso({ color: 0xff3b30 }), foco = luminoso({ color: 0x3a3e44 });
      g.position.set(x, 0, z);
      caixa(g, 2.3, 0.2, 1.5, concreto, 0, 0.08, 0, 2); caixa(g, 1.72, 0.1, 0.9, ferro, 0, 0.24, 0, 1.4);
      caixa(g, 1.06, 0.86, 0.86, amarelo, 0.28, 0.72, 0, 1.5); caixa(g, 1.12, 0.05, 0.92, ferro, 0.28, 1.17, 0, 1.4);
      caixa(g, 0.6, 0.62, 0.74, ferro, -0.56, 0.6, 0, 1.1);                                       // o motor
      for (let i = 0; i < 9; i++) malha(g, new T.BoxGeometry(0.62, 0.014, 0.78), borracha, -0.56, 0.36 + 0.055 * i, 0);   // as aletas
      malha(g, uvEmMetros(new T.CylinderGeometry(0.2, 0.2, 0.62, 20).rotateZ(PI / 2), 1.2), amarelo, -0.56, 1.1, 0);     // o tanque
      malha(g, new T.CylinderGeometry(0.05, 0.05, 0.05, 12), ferro, -0.56, 1.32, 0);
      for (let i = 0; i < 7; i++) malha(g, new T.BoxGeometry(0.4, 0.022, 0.02), borracha, 0.5, 0.42 + 0.05 * i, 0.436);   // a grade
      const nome = malha(g, new T.PlaneGeometry(0.72, 0.2), letreiro('GERADOR', 512, 142, '#2b2415', '#ffcf3a'), 0.28, 1.0, 0.437, false);
      malha(g, new T.BoxGeometry(0.3, 0.24, 0.03), ferro, 0.0, 0.7, 0.44); malha(g, new T.SphereGeometry(0.03, 12, 8), piloto, 0.06, 0.75, 0.462, false); const pisca = halo(g, 0xff3b30, 0.42, 0.06, 0.75, 0.49); pisca.material.opacity = 0.9;
      for (const dx of [-0.08, -0.01]) malha(g, new T.CylinderGeometry(0.028, 0.028, 0.02, 14).rotateX(PI / 2), borracha, dx, 0.66, 0.46);
      const escape = malha(g, new T.CylinderGeometry(0.045, 0.045, 0.95, 10), telha, -0.5, 1.5, -0.28); escape.rotation.z = 0.05;
      const cabo = new T.CatmullRomCurve3([V(0.8, 0.5, 0.3), V(1.1, 0.12, 0.5), V(0.7, 0.03, 0.95), V(-0.6, 0.03, 0.9), V(-1.25, 0.05, 0.3), V(-1.3, 0.6, 0.02)]); malha(g, new T.TubeGeometry(cabo, 40, 0.018, 6), borracha);
      malha(g, uvEmMetros(new T.CylinderGeometry(0.05, 0.075, 3.9, 10), 1.6), madeira, -1.3, 1.95, 0); caixa(g, 0.5, 0.28, 0.2, ferro, -1.3, 3.74, 0.12, 1); malha(g, new T.PlaneGeometry(0.42, 0.2), foco, -1.3, 3.74, 0.225, false);
      const luz = new T.PointLight(0xfff0c8, 0, 28, 1.3), brilho = halo(g, 0xfff0d0, 3.2, -1.3, 3.74, 0.3); luz.position.set(-1.3, 3.5, 0.9); g.add(luz);
      for (const [bx, bz, t] of [[1.45, -0.3, 0], [1.5, 0.45, 0.8]]) malha(g, uvEmMetros(new T.CylinderGeometry(0.28, 0.28, 0.86, 20), 1.5, t), t ? amarelo : ferro, bx, 0.43, bz);
      pai.add(g); nome.receiveShadow = false;
      return { ligar(ligado) { piloto.color.set(ligado ? 0x34e36a : 0xff3b30); pisca.material.color.set(ligado ? 0x34e36a : 0xff3b30); foco.color.set(ligado ? 0xfff6dc : 0x3a3e44); luz.intensity = ligado ? 60 : 0; brilho.material.opacity = ligado ? 1 : 0; } };
    }
    function posto(pai, x, z) {
      const g = new T.Group(), sirene = luminoso({ color: 0x4a1210 });
      g.position.set(x, 0, z);
      caixa(g, 3.3, 0.24, 2.3, concreto, 0, 0.08, 0, 2); caixa(g, 3.2, 2.3, 2.2, tabuas, 0, 1.24, 0, 1.75);
      for (const cx of [-1.6, 1.6]) caixa(g, 0.14, 2.3, 0.14, madeira, cx, 1.24, 1.08, 1.2);
      // o telhado de duas águas, de telha enferrujada, e o oitão de tábuas
      for (const l of [-1, 1]) { const t = caixa(g, 3.8, 0.05, 1.5, telha, 0, 2.68, l * 0.62, 1.4); t.rotation.x = l * 0.46; }
      const oitao = new T.Shape(); oitao.moveTo(-1.1, 0); oitao.lineTo(1.1, 0); oitao.lineTo(0, 0.56); oitao.closePath();
      for (const l of [-1, 1]) malha(g, uvEmMetros(new T.ShapeGeometry(oitao), 1.75), Object.assign(tabuas.clone(), { side: T.DoubleSide }), l * 1.585, 2.38, 0).rotation.y = PI / 2;
      const porta = foto('porta-posto', 0.88, 1.86); porta.position.set(-0.8, 1.12, 1.125); porta.receiveShadow = true; g.add(porta);
      const janela = foto('janela', 0.86, 0.86); janela.position.set(0.98, 1.16, 1.122); janela.receiveShadow = true; g.add(janela);
      const cruz = placa('', 256, 256, '#e9e6da', '#b8272b'); { const c = cruz.image.getContext('2d'); c.fillStyle = '#b8272b'; c.fillRect(98, 40, 60, 176); c.fillRect(40, 98, 176, 60); }
      const matDaCruz = new T.MeshStandardMaterial({ map: cruz, emissiveMap: cruz, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.7 }); malha(g, new T.BoxGeometry(0.52, 0.52, 0.03), matDaCruz, 0.12, 1.25, 1.125);
      malha(g, new T.PlaneGeometry(2.2, 0.34), letreiro('POSTO MÉDICO', 700, 108, '#e2ded0', '#8f1f22'), 0, 2.2, 1.13, false);
      for (const cx of [-1.75, 1.0]) caixa(g, 0.1, 2.35, 0.1, madeira, cx - 0.1, 1.2, 1.95, 1.1); const alp = caixa(g, 3.1, 0.04, 1.1, telha, -0.45, 2.52, 1.62, 1.4); alp.rotation.x = 0.16;   // o alpendre
      malha(g, new T.CylinderGeometry(0.1, 0.12, 0.2, 14), sirene, 1.35, 2.86, 0.95, false); const brilho = halo(g, 0xff3020, 2.4, 1.35, 2.9, 1.0);
      const luz = new T.PointLight(0xff3b30, 0, 24, 1.3); luz.position.set(1.35, 2.95, 1.35); g.add(luz);
      pai.add(g);
      let tocando = false; girando.push(() => { if (!tocando) return; const f = 0.35 + 0.65 * max(0, sin(agoraS() * 7)); luz.intensity = 36 * f; brilho.material.opacity = f; });   // (a sirene pisca)
      return { alarmar(liga) { tocando = liga; sirene.color.set(liga ? 0xff4d3d : 0x4a1210); luz.intensity = liga ? 30 : 0; brilho.material.opacity = liga ? 1 : 0; } };
    }
    let girando = [];
    function caixaDeRemedios() {
      const g = new T.Group(), lata = new T.MeshStandardMaterial({ color: 0xd9dbd3, roughness: 0.55, metalness: 0.1, bumpMap: textura('metal'), bumpScale: 0.8, emissive: 0x3c3e3a, emissiveIntensity: 0.5 });
      malha(g, J.caixaSuave(0.56, 0.42, 0.42, 0.035), lata, 0, 0.21, 0); malha(g, new T.BoxGeometry(0.575, 0.012, 0.435), borracha, 0, 0.31, 0);
      for (const x of [-0.17, 0.17]) malha(g, new T.BoxGeometry(0.05, 0.08, 0.02), ferro, x, 0.31, 0.215);
      malha(g, new T.TorusGeometry(0.07, 0.013, 8, 18, PI), ferro, 0, 0.42, 0);
      for (const lado of [-1, 1]) for (const [l, a] of [[0.07, 0.2], [0.2, 0.07]]) malha(g, new T.BoxGeometry(l, a, 0.008), luminoso({ color: 0xc4262b }), 0, 0.17, lado * 0.213, false);
      return g;
    }
    // O sinal do lugar aonde é preciso chegar: um facho verde que se desmancha para cima e um aro no chão.
    function marco(pai, x, z) {
      const g = new T.Group(); g.position.set(x, 0, z);
      const facho = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 17, 32, 1, true).translate(0, 8.5, 0), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, fog: false, uniforms: { tempo },
        vertexShader: 'varying vec3 p; varying vec3 vn; varying vec3 vv; varying float longe; void main() { p = position; vec4 m = modelViewMatrix * vec4(position, 1.0); vn = normalize(normalMatrix * normal); vv = normalize(-m.xyz); longe = length(m.xyz); gl_Position = projectionMatrix * m; }',
        fragmentShader: 'uniform float tempo; varying vec3 p, vn, vv; varying float longe; void main() { float h = p.y / 17.0, b = pow(abs(dot(normalize(vn), normalize(vv))), 3.0); float a = b * smoothstep(1.5, 9.0, longe) * smoothstep(0.12, 0.2, h) * pow(max(1.0 - h, 0.0), 1.3) * (0.85 + 0.15 * sin(p.y * 2.0 - tempo * 2.2)); gl_FragColor = vec4(vec3(0.10, 0.95, 0.42), a * 0.55); }' }));
      const aro = new T.Mesh(new T.RingGeometry(0.98, 1.16, 56), luminoso({ color: 0x2fe07c, transparent: true, opacity: 0.75, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      aro.rotation.x = -PI / 2; aro.position.y = 0.05; aro.renderOrder = 2; facho.renderOrder = 5; g.add(facho, aro); pai.add(g);
      return g;
    }

    // ---------- os zumbis ----------
    // Quatro pessoas, em três tons cada; o esqueleto tem 23 ossos, todos alinhados com o mundo na pose de descanso (assim girar um osso é girar
    // em volta dos eixos do corpo: x abaixa e levanta, y vira, z inclina). A frente é o -z.
    const TIPOS = ['velho', 'operario', 'mulher', 'jovem'].filter(n => MALHAS[n]), TONS = [0xffffff, 0xd2d6cf, 0xe6d3c4], pele = {};
    const olhoAceso = new T.Color(0.95, 0.86, 0.55);
    function materiais(tipo, tom) {
      const chave = tipo + tom;
      if (pele[chave]) return pele[chave];
      const t = textura('z-' + tipo, { solta: true, nitidez: 8 });
      const corpo = new T.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 1.5, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.86, color: TONS[tom], envMapIntensity: 0.7 });
      corpo.shadowSide = T.DoubleSide;
      corpo.onBeforeCompile = s => {            // (o sangue e a pele suada brilham um pouco mais do que o pano)
        s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness; { vec3 c = diffuseColor.rgb; float verm = c.r - max(c.g, c.b); roughnessFactor = mix(roughnessFactor, 0.42, smoothstep(0.012, 0.07, verm) * smoothstep(0.30, 0.04, c.g)); }');
      };
      const olhos = new T.MeshStandardMaterial({ map: t, roughness: 0.18, emissive: olhoAceso, emissiveMap: t, emissiveIntensity: 0.55, envMapIntensity: 1.2 });   // (os olhos devolvem um pouco de luz, como os de um bicho: aparecem de longe, no escuro)
      return pele[chave] = [corpo, olhos];
    }
    const qa = new T.Quaternion(), qb = new T.Quaternion(), qc = new T.Quaternion(), ea = new T.Euler(), va = V(), vb = V(), vc = V(), EIXO_X = V(1, 0, 0);
    let feitos = 0;
    const naFrente = [];                        // (os zumbis de pé, a cada quadro: a lanterna se ajusta ao mais próximo dela)
    function corpo(k, livres) {
      const tipo = TIPOS[(k * 7 + floor(k / 4) * 3 + 1) % TIPOS.length], tom = floor(k * 1.7) % TONS.length, i = livres.findIndex(c => c.tipo === tipo);
      if (i >= 0) { const c = livres.splice(i, 1)[0]; c.renascer(k, tom); return c; }
      const M = MALHAS[tipo], grupo = new T.Group(), ossos = {}, lista = M.ossos.map((nome, n) => {
        const b = new T.Bone(), p = M.pais[n], j = M.juntas[n];
        b.name = nome; ossos[nome] = b;
        if (p) { const pj = M.juntas[M.ossos.indexOf(p)]; b.position.set(j.x - pj.x, j.y - pj.y, j.z - pj.z); ossos[p].add(b); } else { b.position.copy(j); grupo.add(b); }
        return b;
      });
      const esqueleto = new T.Skeleton(lista, M.inversas), esfera = new T.Sphere(V(0, 0.9, 0), 1.7), formas = {};
      for (const nivel of ['alto', 'baixo']) {
        const m = new T.SkinnedMesh(M.geos[nivel], materiais(tipo, tom));
        m.boundingSphere = esfera; m.castShadow = m.receiveShadow = true; m.bind(esqueleto, new T.Matrix4()); grupo.add(m); formas[nivel] = m;
      }
      grupo.rotation.order = 'YXZ';
      J.raizDoCampo().add(grupo);
      const J_ = n => M.juntas[M.ossos.indexOf(n)], dirDe = (a, b) => J_(b).clone().sub(J_(a)).normalize();
      // as medidas de cada perna e de cada braço, na pose de descanso (l = a esquerda dele, que fica em -x)
      const membros = {};
      for (const l of ['l', 'r']) membros[l] = { lado: l === 'l' ? -1 : 1, coxa: dirDe('thigh_' + l, 'calf_' + l), canela: dirDe('calf_' + l, 'foot_' + l), L1: J_('thigh_' + l).distanceTo(J_('calf_' + l)), L2: J_('calf_' + l).distanceTo(J_('foot_' + l)),
        tornozelo: J_('foot_' + l).y, ancaX: J_('thigh_' + l).x, braco: dirDe('upperarm_' + l, 'lowerarm_' + l), ante: dirDe('lowerarm_' + l, 'hand_' + l) };
      const quadril0 = ossos.pelvis.position.clone(), c = { tipo, grupo, ossos, formas };
      Object.assign(c, {
        renascer(k2, tom2) {
          const r = dado(k2 * 7919 + 13);
          Object.assign(c, { k: k2, fase: r() * 6.28, passoDeAntes: null, visto: agoraS(), anda: 1, ritmo: 0, alcance: 0, solo: 0, manco: r() < 0.5 ? 'l' : 'r', quanto: 0.35 + 0.65 * r(), torto: (r() - 0.5) * 0.5, estilo: floor(r() * 3), meuLado: r() < 0.5 ? 'l' : 'r', corcunda: 0.10 + 0.22 * r(), queda: r() < 0.68 ? 1 : -1, giroDaQueda: (r() - 0.5) * 0.7, tique: r() * 100, tamanho: 0.96 + 0.08 * r() });
          grupo.visible = true;
          for (const n of ['alto', 'baixo']) formas[n].material = materiais(tipo, tom2);
        },
        // Põe o corpo na pose. passo: a conta de quanto ele andou (ver jogo.js: 3,3 por metro); v: a velocidade (m/s); d: a que distância está do
        // robô; chao: a altura do piso em que ele está; caindo: null, ou há quantos segundos levou o tiro; caca: ele vem atrás do robô.
        pose({ passo, v, d, caindo, caca, olhos, chao }) {
          const agora = agoraS(), dt = entre(agora - c.visto, 0, 0.1); c.visto = agora;
          if (caindo === null || caindo < 1.1) naFrente.push({ x: grupo.position.x, z: grupo.position.z, d });
          const O = ossos, porte = ZUMBI.porte, andou = c.passoDeAntes === null ? 0 : max(0, passo - c.passoDeAntes) / 3.3; c.passoDeAntes = passo;
          const k = 1 - exp(-dt * 6), corre = suave((v - 1.7) / 3.2), passada = mistura(1.75, 4.1, corre) / porte;   // (a passada, em metros do corpo: quem corre dá passos maiores)
          if (caindo === null) { c.fase += andou / porte / passada * 2 * PI; c.anda += ((andou > 1e-5 ? 1 : 0) - c.anda) * k; }
          const f = c.fase, A = c.anda, tq = agora + c.tique, treme = sin(tq * 7.3) * sin(tq * 1.9) ** 4, balanco = sin(f), alvoDoAlcance = caca ? suave((13 - d) / 8) : 0;
          c.alcance += (alvoDoAlcance - c.alcance) * (dt > 0 ? k * 0.7 : 1);
          const q = caindo === null ? 0 : entre(caindo / 0.95, 0, 1), cai = q * q * (1.6 - 0.6 * q);
          // o quadril: sobe e desce a cada passo, e pende para o lado da perna boa
          const manca = c.manco === 'l' ? -1 : 1, baixa = 0.045 + 0.05 * corre + 0.03 * c.quanto;
          O.pelvis.position.set(quadril0.x + 0.035 * A * balanco - 0.02 * manca * c.quanto, quadril0.y - baixa + A * (0.018 * cos(2 * f) - 0.022 * c.quanto * max(0, sin(f + (manca < 0 ? 0 : PI)))), quadril0.z);
          O.pelvis.rotation.set(-0.05 - 0.12 * corre, 0.10 * A * cos(f), 0.05 * A * balanco + 0.04 * manca * c.quanto);
          // as pernas: o pé no chão anda para trás na mesma medida em que o corpo vai para a frente (não escorrega); depois levanta e vai para a frente
          for (const l of ['l', 'r']) {
            const P = membros[l], manco = l === c.manco, apoio = mistura(manco ? 0.55 : 0.64, 0.36, corre), u = (((f / (2 * PI) + (l === 'l' ? 0 : 0.5)) % 1) + 1) % 1, meia = apoio * passada / 2;
            let z, y = 0, pe = 0;
            if (u < apoio) { const w = u / apoio; z = mistura(-meia, meia, w); pe = w > 0.72 ? -0.75 * (w - 0.72) / 0.28 : w < 0.12 ? 0.22 * (1 - w / 0.12) * (manco ? 0 : 1) : 0; }
            else { const w = (u - apoio) / (1 - apoio), s = suave(w); z = mistura(meia, -meia, s); y = sin(PI * w) * mistura(manco ? 0.045 : 0.12, 0.30, corre); pe = mistura(-0.75, manco ? -0.18 : 0.22, suave(w * 1.25)); }
            z *= A; y *= A; pe *= A;
            const alturaDoPe = P.tornozelo + y + max(0, -sin(pe)) * 0.13;
            // do quadril ao tornozelo, com o joelho para a frente
            va.set(P.ancaX * 0.86 + P.lado * (0.02 + 0.05 * (1 - A)), alturaDoPe, z + (manco ? 0.05 : -0.03) * (1 - A)).sub(vb.copy(O['thigh_' + l].position).applyQuaternion(qa.setFromEuler(O.pelvis.rotation)).add(O.pelvis.position));
            if (q > 0) { va.y = mistura(va.y, -0.80 * (P.L1 + P.L2) + (manco ? 0.16 : 0.0), cai); va.z = mistura(va.z, (manco ? -0.34 : -0.06) * c.queda, cai); va.x += P.lado * 0.12 * cai; }
            va.applyQuaternion(qa.invert());
            const D = entre(va.length(), 0.25, P.L1 + P.L2 - 0.003), dir = va.normalize(), ang = Math.acos(entre((P.L1 * P.L1 + D * D - P.L2 * P.L2) / (2 * P.L1 * D), -1, 1));
            vb.copy(EIXO_X).addScaledVector(dir, -dir.x).normalize();                  // o eixo em que o joelho dobra
            vc.copy(dir).applyAxisAngle(vb, ang);                                       // a coxa
            O['thigh_' + l].quaternion.copy(qb.setFromUnitVectors(P.coxa, vc));
            va.copy(dir).multiplyScalar(D).addScaledVector(vc, -P.L1).normalize();      // a canela
            qc.setFromUnitVectors(P.canela, va);
            O['calf_' + l].quaternion.copy(qb).invert().multiply(qc);
            O['foot_' + l].quaternion.copy(qc).invert().multiply(qa).multiply(qb.setFromEuler(ea.set(pe * (1 - cai) - 0.5 * cai, P.lado * -(manco ? 0.5 : 0.16), 0)));   // (o pé, virado para fora, na horizontal)
            O['ball_' + l].rotation.x = max(0, -pe) * 0.8;
          }
          // o tronco: curvado, balançando contra o quadril; quem corre se joga para a frente
          const curva = c.corcunda + 0.16 * corre + 0.06 * c.alcance, soco = q > 0 ? sin(PI * entre(caindo / 0.34, 0, 1)) : 0;
          O.spine_01.rotation.set(-curva * 0.45 + soco * 0.35, -0.08 * A * cos(f), -0.06 * A * balanco - 0.05 * manca * c.quanto + c.torto * 0.12);
          O.spine_02.rotation.set(-curva * 0.35 + soco * 0.3, -0.07 * A * cos(f), -0.05 * A * balanco + c.torto * 0.1);
          O.spine_03.rotation.set(-curva * 0.35 + 0.02 * sin(tq * 1.6) + soco * 0.3, -0.10 * A * cos(f) + 0.15 * soco * manca, 0.05 * A * sin(f + 0.8));
          // a cabeça: pende para um lado, dá uns trancos, e levanta para olhar o robô
          const cabeca = curva * 0.95 - 0.06;
          O.neck_01.rotation.set(cabeca * 0.5 + soco * 0.5, 0.12 * sin(tq * 0.7), c.torto * 0.55 * (1 - 0.6 * c.alcance) + 0.05 * sin(f + 1));
          O.head.rotation.set(cabeca * 0.5 + 0.07 * sin(tq * 1.1) + 0.12 * treme + soco * 0.6, 0.16 * sin(tq * 0.53) * (1 - c.alcance) + 0.10 * treme, c.torto * 0.6 * (1 - 0.6 * c.alcance) + 0.08 * treme);
          O.jaw.rotation.x = -(0.10 + 0.10 * max(0, sin(tq * 1.7)) + 0.34 * c.alcance * (0.6 + 0.4 * sin(tq * 5.1)) + 0.4 * cai);   // (a boca abre, e abre mais quando ele chega perto)
          // os braços: cada um tem o seu jeito; perto do robô, os dois se estendem para ele
          for (const l of ['l', 'r']) {
            const P = membros[l], s = P.lado, este = l === c.meuLado, solto = sin(f + (l === 'l' ? PI : 0)), quer = max(c.alcance, c.estilo === 0 ? 0.72 : c.estilo === 1 && este ? 0.85 : 0.12, 0.7 * corre);
            const erguido = entre(quer + 0.04 * sin(tq * 1.3 + s) + 0.05 * treme, 0, 1), sobe = mistura(-0.98, este ? -0.10 : -0.30, erguido) - 0.16 * c.alcance, frente = mistura(-0.10 - 0.24 * A * solto * (1 + corre), -0.98, erguido);
            va.set(s * mistura(0.20, 0.16 + 0.05 * sin(tq * 0.9 + s), erguido), sobe, frente).normalize();
            vb.set(s * mistura(0.10, -0.12, erguido), mistura(-0.92, 0.04 + 0.10 * sin(tq * 1.9 + s * 2) + (este ? 0.06 : -0.12) - 0.20 * c.alcance, erguido), mistura(-0.42 - 0.18 * A * solto, -0.95, erguido)).normalize();
            if (q > 0) { va.lerp(vc.set(s * 0.82, -0.30 + 0.5 * soco, -0.32 * c.queda + 0.2), cai).normalize(); vb.lerp(vc.set(s * 0.72, 0.35, -0.25 * c.queda), cai).normalize(); }
            // (as direções são as do mundo dele; o tronco já está curvado, então elas são levadas para dentro do tronco)
            qa.setFromEuler(O.pelvis.rotation).multiply(qb.setFromEuler(O.spine_01.rotation)).multiply(qb.setFromEuler(O.spine_02.rotation)).multiply(qb.setFromEuler(O.spine_03.rotation));
            O['clavicle_' + l].rotation.set(0, s * -0.10 * erguido, s * 0.10 * erguido + 0.04 * solto * A * s); qa.multiply(qb.setFromEuler(O['clavicle_' + l].rotation)).invert();
            va.applyQuaternion(qa); vb.applyQuaternion(qa);
            qb.setFromUnitVectors(P.braco, va); qc.setFromUnitVectors(P.ante, vb);
            O['upperarm_' + l].quaternion.copy(qb); O['lowerarm_' + l].quaternion.copy(qb.invert()).multiply(qc);
            O['hand_' + l].rotation.set(mistura(-0.15, 0.30 + 0.16 * sin(tq * 2.3 + s), erguido), 0, 0.12 * treme);
          }
          // a queda: o tiro joga o peito para trás, os joelhos cedem e ele cai (quase sempre de costas); depois fica no chão e afunda na névoa
          const deita = c.queda * 1.5 * suave(cai), some = caindo === null ? 0 : suave((caindo - FICA + 2.6) / 2.4);
          grupo.rotation.x = deita; grupo.rotation.z = c.giroDaQueda * cai * 0.4;
          grupo.position.y = 0.10 * porte * cai - 0.55 * some - c.solo + (chao || 0);
          grupo.scale.setScalar(porte * c.tamanho);
          const longe = min(...olhos.map(o => hypot(grupo.position.x - o.x, grupo.position.y - o.y, grupo.position.z - o.z)));
          formas.alto.visible = longe < 15; formas.baixo.visible = !formas.alto.visible;
          O.head.getWorldPosition(c.cabeca = c.cabeca || V());
        },
      });
      c.renascer(k, tom); feitos++;
      return c;
    }
    const FICA = 13;                            // quanto tempo quem caiu fica no chão (s)

    // ---------- a pistola ----------
    // De perto, pelos olhos do robô: a mão mecânica, a pistola e a lanterna presa nela. De fora, o braço do robô segura outra igual.
    const aco = new T.MeshStandardMaterial({ color: 0x2b2d31, roughness: 0.36, metalness: 0.85, bumpMap: textura('concreto'), bumpScale: 0.35, envMapIntensity: 2.6 });
    const polimero = new T.MeshStandardMaterial({ color: 0x141517, roughness: 0.74, metalness: 0.1, bumpMap: textura('juta', { repete: [2.4, 2.4] }), bumpScale: 0.8, envMapIntensity: 1.5 }), latao = new T.MeshStandardMaterial({ color: 0xc79a45, roughness: 0.32, metalness: 0.9, envMapIntensity: 2.5 });
    const lataBranca = new T.MeshStandardMaterial({ color: 0xaeb1b2, roughness: 0.48, metalness: 0.3, bumpMap: textura('metal'), bumpScale: 0.8, envMapIntensity: 1.4 }), lente = luminoso({ color: 0xfff6df });
    const laranja = new T.MeshStandardMaterial({ color: 0xc25a1c, roughness: 0.5, metalness: 0.15, envMapIntensity: 1.2 });
    function perfil(pontos, larg, chanfro, furo) {   // uma peça recortada de lado (x = para a frente, y = para cima) e engrossada para os dois lados
      const f = new T.Shape(pontos.map(p => new T.Vector2(p[0], p[1]))); if (furo) f.holes.push(new T.Path(furo.map(p => new T.Vector2(p[0], p[1]))));
      const g = new T.ExtrudeGeometry(f, { depth: larg - 2 * chanfro, bevelEnabled: true, bevelSize: chanfro, bevelThickness: chanfro, bevelSegments: 3, curveSegments: 10 }); g.translate(0, 0, -(larg - 2 * chanfro) / 2);
      return uvEmMetros(g.rotateY(PI / 2), 0.12);   // (a frente vira o -z)
    }
    function pistola() {
      const g = new T.Group(), corre = new T.Group(), pente = new T.Group(); g.add(corre, pente);
      malha(corre, perfil([[-0.072, 0], [-0.075, 0.026], [-0.068, 0.034], [0.112, 0.034], [0.118, 0.028], [0.118, 0]], 0.029, 0.003), aco, 0, 0.012, 0);
      for (let i = 0; i < 7; i++) for (const s of [-1, 1]) malha(corre, new T.BoxGeometry(0.0022, 0.022, 0.0026), polimero, s * 0.0147, 0.029, 0.062 - 0.0058 * i).rotation.x = 0.16;   // o serrilhado
      malha(corre, new T.BoxGeometry(0.0016, 0.013, 0.036), polimero, 0.0142, 0.037, -0.022);     // a janela de ejeção
      malha(corre, new T.BoxGeometry(0.004, 0.0065, 0.008), polimero, 0, 0.049, -0.106); for (const s of [-1, 1]) malha(corre, new T.BoxGeometry(0.0055, 0.0085, 0.009), polimero, s * 0.0062, 0.050, 0.060);   // as miras
      for (const s of [-1, 1]) malha(corre, new T.SphereGeometry(0.0013, 8, 6), luminoso({ color: 0x9dffb0 }), s * 0.0062, 0.0505, 0.0646, false); malha(corre, new T.SphereGeometry(0.0013, 8, 6), luminoso({ color: 0x9dffb0 }), 0, 0.0505, -0.1018, false);
      malha(g, new T.CylinderGeometry(0.0078, 0.0078, 0.03, 18).rotateX(PI / 2), aco, 0, 0.029, -0.112); malha(g, new T.CylinderGeometry(0.0048, 0.0048, 0.0305, 14).rotateX(PI / 2), luminoso({ color: 0x020202 }), 0, 0.029, -0.1125, false);
      malha(g, perfil([[-0.068, 0.012], [-0.074, 0.0], [-0.066, -0.014], [-0.092, -0.108], [-0.046, -0.118], [-0.024, -0.034], [0.030, -0.034], [0.036, -0.012], [0.110, -0.010], [0.110, 0.012]], 0.027, 0.0035), polimero);
      malha(g, perfil([[-0.028, -0.012], [-0.022, -0.043], [0.026, -0.043], [0.036, -0.012]], 0.010, 0.002, [[-0.020, -0.014], [-0.016, -0.037], [0.022, -0.037], [0.029, -0.014]]), polimero); malha(g, perfil([[-0.002, -0.012], [0.004, -0.034], [0.008, -0.034], [0.007, -0.012]], 0.007, 0.0015), aco);
      malha(pente, new T.BoxGeometry(0.021, 0.10, 0.034), aco, 0, -0.062, 0.060).rotation.x = 0.26; malha(pente, new T.BoxGeometry(0.027, 0.010, 0.050), polimero, 0, -0.117, 0.074).rotation.x = 0.26;
      // a lanterna, debaixo do cano
      malha(g, new T.CylinderGeometry(0.0125, 0.0125, 0.055, 18).rotateX(PI / 2), polimero, 0, -0.024, -0.072); malha(g, new T.CylinderGeometry(0.0155, 0.0135, 0.022, 20).rotateX(PI / 2), aco, 0, -0.024, -0.104); malha(g, new T.CircleGeometry(0.0125, 20).rotateY(PI), lente, 0, -0.024, -0.1158, false);
      return { g, corre, pente };
    }
    const DE_PERTO = pistola(), mao = new T.Group();
    {
      const g = DE_PERTO.g, falange = (pai, comp, larg, mat) => { malha(pai, J.caixaSuave(larg, larg, comp, larg * 0.24), mat, 0, 0, -comp / 2); const no = malha(pai, new T.CylinderGeometry(larg * 0.56, larg * 0.56, larg * 1.18, 14), aco, 0, 0, -comp); return no; };
      // cada dedo tem três falanges: ao longo do cabo, pela frente dele e, do lado de cá, fechando de volta
      const dedo = (x, y, z, compridas) => { let onde = mao; [[x, y, z, 0.06], [0, 0, 0, 1.51], [0, 0, 0, 1.45]].forEach(([dx, dy, dz, vira], i) => { const d = new T.Group(); d.position.set(dx, dy, i ? -compridas[i - 1] : dz); d.rotation.y = vira; onde.add(d); if (!i) malha(d, new T.CylinderGeometry(0.0095, 0.0095, 0.021, 14), aco, 0, 0, 0); falange(d, compridas[i], i === 2 ? 0.0155 : 0.0165, i === 2 ? polimero : lataBranca); onde = d; }); };
      // a palma, por trás do cabo, e os dedos fechados em volta dele
      malha(mao, J.caixaSuave(0.034, 0.078, 0.030, 0.008), lataBranca, 0.006, -0.066, 0.100).rotation.x = 0.26; malha(mao, J.caixaSuave(0.037, 0.030, 0.034, 0.006), laranja, 0.008, -0.082, 0.112).rotation.x = 0.26;
      for (let i = 0; i < 3; i++) dedo(0.0245, -0.050 - 0.0205 * i, 0.090 + 0.0055 * i, [0.076 - 0.001 * i, 0.049, 0.030 - 0.002 * i]);
      dedo(0.0225, -0.024, 0.074, [0.082, 0.030, 0.006]);                                          // o do gatilho
      { const p = new T.Group(); p.position.set(-0.021, -0.020, 0.090); p.rotation.set(0.10, -0.06, 0); mao.add(p); malha(p, new T.SphereGeometry(0.0125, 14, 10), aco, 0, 0, 0); falange(p, 0.036, 0.018, lataBranca); const q = new T.Group(); q.position.z = -0.036; q.rotation.y = -0.10; p.add(q); falange(q, 0.030, 0.0165, polimero); malha(mao, J.caixaSuave(0.030, 0.026, 0.030, 0.007), lataBranca, -0.006, -0.026, 0.098); }   // o polegar
      // o pulso e o antebraço, com os pistões e os cabos
      const b = new T.Group(); b.position.set(0.012, -0.088, 0.128); b.rotation.set(0.46, 0.20, 0); mao.add(b);
      malha(b, new T.SphereGeometry(0.026, 20, 14), aco, 0, 0, 0); malha(b, new T.CylinderGeometry(0.021, 0.026, 0.05, 20).rotateX(PI / 2), aco, 0, 0, 0.035);
      malha(b, new T.CylinderGeometry(0.036, 0.031, 0.030, 24).rotateX(PI / 2), laranja, 0, 0, 0.070); malha(b, uvEmMetros(J.caixaSuave(0.074, 0.070, 0.34, 0.016), 0.4), lataBranca, 0, 0, 0.255); malha(b, uvEmMetros(J.caixaSuave(0.050, 0.016, 0.22, 0.005), 0.3), polimero, 0, 0.040, 0.235);
      for (const s of [-1, 1]) { malha(b, new T.CylinderGeometry(0.0065, 0.0065, 0.13, 12).rotateX(PI / 2), latao, s * 0.030, 0.026, 0.055); malha(b, new T.CylinderGeometry(0.010, 0.010, 0.08, 12).rotateX(PI / 2), aco, s * 0.033, 0.029, 0.125); for (const zz of [0.115, 0.38]) malha(b, new T.CylinderGeometry(0.0052, 0.0052, 0.004, 6).rotateZ(PI / 2), aco, s * 0.038, 0.012, zz); }
      malha(b, new T.TubeGeometry(new T.CatmullRomCurve3([V(0.018, 0.02, 0.0), V(0.034, 0.045, 0.04), V(0.030, 0.052, 0.10), V(0.016, 0.046, 0.16)]), 20, 0.0042, 8), borracha); malha(b, new T.TubeGeometry(new T.CatmullRomCurve3([V(-0.016, 0.02, 0.0), V(-0.032, 0.048, 0.05), V(-0.022, 0.055, 0.11), V(-0.012, 0.046, 0.16)]), 20, 0.0036, 8), laranja);
      g.add(mao);
      g.traverse(o => { o.layers.set(CAMADA_DAS_MAOS); o.castShadow = o.receiveShadow = false; });
      camera.add(g);
    }
    // O clarão da boca do cano, a fumaça, a cápsula que pula e o risco da bala.
    const estrela = (() => { const c = document.createElement('canvas'), L = c.width = c.height = 256, g = c.getContext('2d'), r = dado(3); g.translate(L / 2, L / 2); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 26; i++) { const a = r() * 6.28, l = 40 + 86 * r() * r(), d = g.createLinearGradient(0, 0, cos(a) * l, sin(a) * l); d.addColorStop(0, 'rgba(255,225,160,.75)'); d.addColorStop(0.5, 'rgba(255,150,50,.35)'); d.addColorStop(1, 'rgba(255,80,10,0)'); g.fillStyle = d; g.beginPath(); g.moveTo(cos(a + 1.5) * 9, sin(a + 1.5) * 9); g.lineTo(cos(a) * l, sin(a) * l); g.lineTo(cos(a - 1.5) * 9, sin(a - 1.5) * 9); g.fill(); }
      const d = g.createRadialGradient(0, 0, 0, 0, 0, 60); d.addColorStop(0, 'rgba(255,250,230,1)'); d.addColorStop(0.35, 'rgba(255,190,90,.6)'); d.addColorStop(1, 'rgba(255,110,20,0)'); g.fillStyle = d; g.fillRect(-L / 2, -L / 2, L, L); return new T.CanvasTexture(c); })();
    const aditivo = o => new T.SpriteMaterial(Object.assign({ transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending }, o));
    const fogo = new T.Sprite(aditivo({ map: estrela, color: new T.Color(3.2, 2.6, 1.9) })), fumaca = [0, 1, 2].map(() => new T.Sprite(new T.SpriteMaterial({ map: sopro, color: 0x8d8f92, transparent: true, opacity: 0, depthWrite: false, fog: false })));
    const capsula = new T.Mesh(new T.CylinderGeometry(0.0045, 0.0045, 0.019, 10), latao), risco = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 1, 6, 1, true).rotateX(PI / 2), luminoso({ color: new T.Color(2.2, 1.7, 1.0), transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending }));
    cena.add(fogo, ...fumaca, capsula, risco); for (const o of [fogo, ...fumaca, capsula, risco]) { o.visible = false; o.renderOrder = 6; }
    // Os respingos de onde a bala acertou: escuros e poucos.
    const respingos = (() => { const n = 90, p = new Float32Array(n * 3), d = new Float32Array(n * 3), r = dado(21), g = new T.BufferGeometry(); for (let i = 0; i < n; i++) { const a = r() * 6.28, b = r(); d.set([cos(a) * b, 0.2 + r() * 0.9, sin(a) * b], i * 3); p[i * 3] = r(); }
      g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('vai', new T.BufferAttribute(d, 3));
      const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { t: { value: 9 }, de: { value: V() }, rumo: { value: V() } }, vertexShader: 'uniform float t; uniform vec3 de, rumo; attribute vec3 vai; varying float a; void main() { float s = position.x; vec3 q = de + (vai * vec3(1.5, 1.3, 1.5) + rumo * (1.0 + 2.2 * s)) * t * (0.4 + s) + vec3(0.0, -4.4 * t * t, 0.0); a = smoothstep(0.75, 0.25, t); if (q.y < 0.02) q.y = 0.02; vec4 v = viewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp((14.0 + 40.0 * s * s) / -v.z, 1.0, 26.0); }',
        fragmentShader: 'varying float a; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(0.045, 0.006, 0.005, a * smoothstep(0.5, 0.2, d) * 0.9); }' });
      const s = new T.Points(g, m); s.frustumCulled = false; s.visible = false; s.renderOrder = 4; cena.add(s); return s; })();
    const poça = new T.Sprite(new T.SpriteMaterial({ map: sopro, color: 0x2a0806, transparent: true, opacity: 0, depthWrite: false, fog: false })); poça.visible = false; cena.add(poça);
    let abrigado = 0;                           // (0: ao ar livre; 1: dentro de uma construção, em que não entra névoa e a luz do céu é pouca)
    let ultimoTiro = null, bambo = 0, lx = null, lz = null, passeio = 0, foco = 20, passoEm = 0;

    // A cada quadro: tudo o que se mexe sem ser zumbi. `z` é o estado do jogo (zumbi, em jogo.js); `visual`, onde o robô está agora.
    const boca = V(), alvoV = V(), base = V();
    function passo(z, visual, hora) {
      const t = agoraS(), olho = camera.position, a = visual.yaw, fx = -sin(a), fz = -cos(a);
      tempo.value = t % 5000;
      // a lua acompanha o robô, em passos do tamanho de um ponto da sombra (senão as beiradas das sombras tremem)
      const p = 48 / 2048 * 8, cx = Math.round((visual.x + fx * 9) / p) * p, cz = Math.round((visual.z + fz * 9) / p) * p;
      luar.target.position.set(cx, 0, cz); luar.position.set(cx + LUA.x * 62, LUA.y * 62, cz + LUA.z * 62);
      for (const s of bruma) { const u = s.userData, x = ((u.x + t * u.v - visual.x + 35) % 70 + 70) % 70 - 35, zz = ((u.z - visual.z + 35) % 70 + 70) % 70 - 35, d = hypot(x, zz); s.position.set(visual.x + x, u.y, visual.z + zz); s.material.opacity = u.op * suave((d - 3.5) / 6) * suave((35 - d) / 9) * (1 - abrigado); }
      for (const f of girando) f();
      // a pistola: respira, balança com os passos, dá o coice do tiro e abaixa para recarregar
      const andou = lx === null ? 0 : hypot(visual.x - lx, visual.z - lz); lx = visual.x; lz = visual.z;
      if (andou < 1) passeio += andou * 4.2; bambo += ((andou > 0.0005 ? 1 : 0) - bambo) * 0.12;
      const tiro = z.tiro, idade = tiro ? (performance.now() - tiro.visto) / 1000 : 9, k = idade < 1 ? exp(-idade * 11) * (1 - exp(-idade * 140)) * 1.1 : 0;
      const total = J.recarga(), falta = z.pronta !== null && hora < z.pronta ? 1 - (z.pronta - hora) / total : -1, desce = falta < 0 ? 0 : suave(falta / 0.14) * suave((1 - falta) / 0.14);
      const giro = z.giro && hora < z.giro.fim ? sin(PI * entre((hora - z.giro.inicio) / (z.giro.fim - z.giro.inicio), 0, 1)) * Math.sign(z.giro.para - z.giro.de) : 0;
      const G = DE_PERTO.g; G.position.set(0.150 + 0.004 * sin(passeio) * bambo + 0.018 * giro - 0.03 * desce, -0.088 + 0.0016 * sin(t * 1.5) - 0.006 * abs(cos(passeio)) * bambo - 0.055 * desce + 0.012 * k, -0.335 + 0.055 * k + 0.02 * desce);
      G.rotation.set(0.018 + 0.20 * k + 0.0022 * sin(t * 1.5 + 1) + 0.42 * desce, 0.085 + 0.05 * giro, 0.10 * giro - 0.55 * desce);
      DE_PERTO.corre.position.z = z.balas === 0 && falta < 0 ? 0.030 : 0.036 * entre(1 - abs(idade - 0.035) / 0.035, 0, 1);   // (sem balas, o ferrolho fica aberto)
      DE_PERTO.pente.position.y = falta < 0 ? 0 : -0.24 * suave((falta - 0.14) / 0.16) * suave((0.80 - falta) / 0.22); DE_PERTO.pente.visible = !(falta > 0.32 && falta < 0.52);
      // a lanterna sai da mão do robô, para onde ele olha (abaixa com a arma, na recarga)
      const lado = V(cos(a), 0, -sin(a)), piso = visual.chao || 0; boca.set(visual.x, 0.9 + piso, visual.z).addScaledVector(lado, 0.2); boca.x += fx * 0.45; boca.z += fz * 0.45;
      lanterna.position.copy(boca); // (a mira sobe para o peito de quem está perto, e a luz perde força para não estourar: é o que o olho faz quando se acostuma)
      let perto = 20;
      for (const q of naFrente) if ((q.x - visual.x) * fx + (q.z - visual.z) * fz > 0.8 * q.d) perto = min(perto, q.d);
      naFrente.length = 0;
      if (campanha) for (const o of campanha.obstaculos) { const dx = o.x - visual.x, dz = o.z - visual.z, adiante = dx * fx + dz * fz - o.r; if (adiante > -o.r && abs(dx * fz - dz * fx) < o.r + 0.3) perto = min(perto, max(1.2, adiante)); }   // (uma pedra ou uma parede na frente dela também)
      let livre = 20;                           // (até a primeira parede)
      if (campanha) { const d = campanha.adiante(visual.x, visual.z, fx, fz); if (d !== null) { livre = d; perto = min(perto, max(1.2, d)); } }   // (e as paredes, as portas e os móveis das construções)
      foco += (perto - foco) * (1 - exp(-entre(t - passoEm, 0, 1) * 7)); passoEm = t;
      const mira = 0.9 + (mistura(1.72, 1.2, suave((foco - 2) / 12)) - 0.9) * 14 / max(1.4, foco - 0.45);
      lanterna.intensity = (4.0 + 5.0 * suave((foco - 5) / 15)) * entre(foco - 0.45, 1.1, 20) ** 0.9;
      lanterna.target.position.set(visual.x + fx * 14 + lado.x * giro * -0.8, piso + mira + 14 * Math.tan(visual.inclina || 0) - 5.5 * desce + 0.05 * sin(t * 1.5) + 0.7 * k, visual.z + fz * 14);
      lanterna.target.updateMatrixWorld(); poeira.material.uniforms.olho.value.copy(olho); poeira.material.uniforms.frente.value.set(fx, 0, fz);
      if (!J.pelosOlhos()) lanterna.position.addScaledVector(alvoV.set(fx, 0, fz), entre(livre - 0.6, 0, 0.5));   // (para quem olha de fora, a luz sai da ponta da pistola: mais atrás, ela acenderia a própria mão)
      // o tiro
      if (tiro && tiro !== ultimoTiro && idade < 1.5) { ultimoTiro = tiro; capsula.userData.de = null; respingos.userData.liga = tiro.acertou || null; fogo.material.rotation = Math.random() * 6.28; }
      const doRobo = J.pelosOlhos(), aceso = idade < 0.055;
      base.set(0.128, -0.09, -0.47).applyQuaternion(camera.quaternion).add(olho); if (!doRobo) base.copy(boca).add(alvoV.set(fx * 0.25, 0.02, fz * 0.25));
      fogo.visible = aceso; if (aceso) { fogo.position.copy(base); fogo.scale.setScalar((doRobo ? 0.34 : 0.7) * (1 - idade * 6)); }
      clarao.intensity = idade < 0.09 ? 46 * (1 - 0.72 * abrigado) * (1 - idade / 0.09) : 0; clarao.position.copy(boca).setY(1.35 + piso); clarao.position.x += fx * 1.1; clarao.position.z += fz * 1.1;
      risco.visible = idade < 0.07; if (risco.visible) { const l = tiro.lado * GIRO, n = tiro.ate; if (tiro.ax !== undefined) alvoV.set(tiro.ax, (tiro.bateu ? 1.1 : 1.45) + (tiro.achao || 0), tiro.az); else alvoV.set((tiro.ox || 0) - sin(l) * n, 1.45, (tiro.oz || 0) - cos(l) * n); risco.position.copy(base).lerp(alvoV, 0.5); risco.lookAt(alvoV); risco.scale.set(1, 1, base.distanceTo(alvoV)); risco.material.opacity = 0.42 * (1 - idade / 0.07); }
      fumaca.forEach((s, i) => { const i2 = idade - 0.02 * i; s.visible = i2 > 0.02 && i2 < 0.9; if (s.visible) { s.position.copy(base); s.position.x += fx * i2 * (0.5 + 0.3 * i); s.position.z += fz * i2 * (0.5 + 0.3 * i); s.position.y += 0.10 * i2 * (1 + i); s.scale.setScalar(0.06 + 0.42 * sqrt(i2)); s.material.opacity = 0.16 * (1 - i2 / 0.9); } });
      capsula.visible = idade > 0.03 && idade < 0.8 && doRobo; if (capsula.visible) { const c = capsula.userData; if (!c.de) { c.de = V(0.145, -0.085, -0.34).applyQuaternion(camera.quaternion).add(olho); c.lado = lado.clone(); } const i2 = idade - 0.03; capsula.position.copy(c.de).addScaledVector(c.lado, 1.25 * i2); capsula.position.y += 1.5 * i2 - 4.9 * i2 * i2; capsula.rotation.set(i2 * 23, i2 * 9, 1); if (capsula.position.y < 0.01) capsula.visible = false; }
      const ac = respingos.userData.liga; respingos.visible = poça.visible = !!ac && idade < 0.75; if (respingos.visible) { const u = respingos.material.uniforms; u.t.value = idade; const alto = tiro.achao || 0; u.de.value.set(ac.x, 1.72 + alto, ac.z); u.rumo.value.set(fx, 0.1, fz); poça.position.set(ac.x + fx * 0.3 * idade, 1.75 + alto - 0.25 * idade, ac.z + fz * 0.3 * idade); poça.scale.setScalar(0.5 + 1.7 * sqrt(idade)); poça.material.opacity = 0.62 * (1 - idade / 0.75) ** 1.4; }
    }
    // O robô visto de fora: a lataria riscada e suja, e a pistola na mão dele.
    const sujeira = (() => {
      const c = document.createElement('canvas'), L = c.width = c.height = 512, g = c.getContext('2d'), r = dado(55); g.fillStyle = '#e9e7e2'; g.fillRect(0, 0, L, L);
      for (let i = 0; i < 90; i++) { const x = r() * L, y = r() * L, a = 40 + 200 * r(), l = 2 + 9 * r(), d = g.createLinearGradient(0, y, 0, y + a); d.addColorStop(0, `rgba(58,44,32,${0.10 + 0.26 * r()})`); d.addColorStop(1, 'rgba(58,44,32,0)'); g.fillStyle = d; g.fillRect(x, y, l, a); }
      for (let i = 0; i < 160; i++) { g.strokeStyle = r() < 0.5 ? `rgba(40,36,32,${0.2 + 0.4 * r()})` : `rgba(255,255,255,${0.2 + 0.4 * r()})`; g.lineWidth = 0.5 + r(); g.beginPath(); const x = r() * L, y = r() * L; g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 70, y + (r() - 0.5) * 40); g.stroke(); }
      const im = g.getImageData(0, 0, L, L); for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) { const n = 0.78 + 0.32 * (0.6 * ruido(x / 46, y / 46) + 0.4 * ruido(x / 9 + 60, y / 9)), i = (y * L + x) * 4; for (let k = 0; k < 3; k++) im.data[i + k] = min(255, im.data[i + k] * n); } g.putImageData(im, 0, 0);
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
    })();
    lataBranca.map = laranja.map = sujeira;
    // O corpo e as mãos de cinco dedos são os mesmos dos outros desafios (ver roboReal, em casas.js); a direita vai fechada no cabo da pistola.
    function vestirRobo(p) {                    // p: as peças do robô simples (ver montarRobo, em jogo.js)
      const real = window.roboReal.criar(sujeira), { direita, laranja: tinta } = real.robo(p), { casca, aco } = real.metalicos;
      for (const m of [casca, tinta]) Object.assign(m, { roughness: 0.62, clearcoat: 0.12, clearcoatRoughness: 0.5 }); aco.roughness = 0.5;   // (a pintura velha, sem verniz: com ele, o luar estourava no alto da cabeça)
      const P = pistola().g; P.scale.set(0.95, 1.12, 1.12); P.rotation.x = -PI / 2; P.position.set(-0.031, -0.661, -0.067); p.braco.add(P);
      const cabo = { dedos: [[0.10, 0.45, 0.95], [0.12, 1.42, 1.35], [0.12, 1.42, 1.35], [0.14, 1.42, 1.35]], base: [1.22, 1.5], polegar: [0, 0] };   // (o indicador no gatilho)
      real.porMao(direita, cabo, cabo, 0); direita.polegar[1].rotation.x = -1.0;   // (o polegar dobra por cima do cabo, para a frente)
      p.grupo.traverse(o => o.layers.set(1));   // (de perto, pelos olhos dele, quem aparece é a outra mão)
    }

    // ---------- o acabamento da imagem ----------
    // A cena é desenhada com a luz de verdade (sem cortar o que passa do branco) numa imagem à parte; o que brilha muito ganha um halo; depois
    // vêm o contraste, o tom frio das sombras e a beirada mais escura. O que o jogo escreve na imagem (camada 2) vai por cima, sem nada disso.
    const tela = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadro = new T.Mesh(new T.PlaneGeometry(2, 2)), soQuadro = new T.Scene(); soQuadro.add(quadro); quadro.frustumCulled = false;
    const VERT = 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', passe = (frag, u) => new T.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false });
    const desce = passe(`varying vec2 v; uniform sampler2D de; uniform vec2 px; uniform float corte; void main() { vec3 s = vec3(0.0); for (int i = 0; i < 4; i++) { vec3 c = min(texture2D(de, v + px * vec2(i < 2 ? -1.0 : 1.0, (i == 0 || i == 2) ? -1.0 : 1.0)).rgb, vec3(12.0)); if (corte > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(corte, corte * 2.2, l); } s += c; } gl_FragColor = vec4(s * 0.25, 1.0); }`, { de: { value: null }, px: { value: new T.Vector2() }, corte: { value: 0 } });
    const sobe = passe(`varying vec2 v; uniform sampler2D de; uniform vec2 px; void main() { vec3 s = vec3(0.0); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) s += texture2D(de, v + px * vec2(float(x), float(y))).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0); gl_FragColor = vec4(s / 16.0, 1.0); }`, { de: { value: null }, px: { value: new T.Vector2() } });
    sobe.blending = T.AdditiveBlending; sobe.transparent = true;
    const fim = passe(`varying vec2 v; uniform sampler2D de, halo; uniform float formato, exposicao;
      vec3 aces(vec3 x) { return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      void main() {
        vec3 c = texture2D(de, v).rgb + texture2D(halo, v).rgb * 0.34;
        vec2 q = (v - 0.5) * vec2(formato, 1.0); c *= mix(1.0, 0.50, smoothstep(0.32, 1.12, length(q)));
        c = aces(c * exposicao); float l = dot(c, vec3(0.25, 0.65, 0.1));
        c = mix(vec3(l), c, 0.90); c += (1.0 - smoothstep(0.0, 0.35, l)) * vec3(-0.004, 0.001, 0.010);
        c = max(c, 0.0); gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0);
      }`, { de: { value: null }, halo: { value: null }, formato: { value: 1.78 }, exposicao: { value: 1.42 } });
    fim.blending = T.NoBlending;
    const jogos = new Map(), tam = new T.Vector2();
    let fineza = 1, lentos = 0, medidos = 0, antes = 0;                   // (num computador fraco a imagem de quem assiste fica menor, até o desenho caber no tempo)
    function alvos(w, h) {
      const chave = w + 'x' + h; let j = jogos.get(chave);
      if (!j) {
        if (jogos.size > 3) { const [velha, v] = jogos.entries().next().value; jogos.delete(velha); v.cena.dispose(); v.halos.forEach(a => a.dispose()); }
        const o = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
        j = { cena: new T.WebGLRenderTarget(w, h, Object.assign({ samples: 4 }, o)), halos: [] };
        for (let i = 1; i <= 5; i++) j.halos.push(new T.WebGLRenderTarget(max(2, w >> i), max(2, h >> i), Object.assign({ depthBuffer: false }, o)));
        jogos.set(chave, j);
      } else { jogos.delete(chave); jogos.set(chave, j); }   // (a usada por último vai para o fim da fila)
      return j;
    }
    function passar(mat, alvo, limpa) { quadro.material = mat; renderer.setRenderTarget(alvo); if (limpa) renderer.clear(); renderer.render(soQuadro, tela); }
    function desenhar(cam) {
      renderer.getDrawingBufferSize(tam);
      const deQuemAssiste = tam.x !== J.FRAME.l || tam.y !== J.FRAME.a;
      if (deQuemAssiste) {
        const agora = performance.now(), dt = agora - antes; antes = agora;
        if (dt < 200) { medidos++; if (dt > 45) lentos++;   // (o ritmo de descanso da página é de 30 por segundo, 33 ms: isso não é lentidão)
           }
        if (medidos >= 90) { if (lentos > 55 && fineza > 0.5) fineza -= 0.2; medidos = lentos = 0; }
      }
      const f = deQuemAssiste ? fineza : 1, w = max(2, Math.round(tam.x * f)), h = max(2, Math.round(tam.y * f)), A = alvos(w, h), mascara = cam.layers.mask, dosOlhos = cam === camera;
      ceu.position.copy(cam.position);
      if (dosOlhos) { cam.layers.disable(2); cam.layers.enable(CAMADA_DAS_MAOS); }
      renderer.setRenderTarget(A.cena); renderer.clear();
      if (prontos.ok) renderer.render(cena, cam);   // (enquanto as imagens chegam, uma fração de segundo, fica tudo escuro)
      cam.layers.mask = mascara;
      // o halo do que brilha: a imagem vai diminuindo, e volta somando
      let de = A.cena, lw = w, lh = h;
      A.halos.forEach((a, i) => { desce.uniforms.de.value = de.texture; desce.uniforms.px.value.set(0.5 / lw, 0.5 / lh); desce.uniforms.corte.value = i === 0 ? 0.85 : 0; passar(desce, a, true); de = a; lw = a.width; lh = a.height; });
      for (let i = A.halos.length - 1; i > 0; i--) { sobe.uniforms.de.value = A.halos[i].texture; sobe.uniforms.px.value.set(1 / A.halos[i].width, 1 / A.halos[i].height); passar(sobe, A.halos[i - 1], false); }
      fim.uniforms.de.value = A.cena.texture; fim.uniforms.halo.value = A.halos[0].texture; fim.uniforms.formato.value = w / h; passar(fim, null, false);
      if (dosOlhos) { cam.layers.set(2); renderer.clear(false, true, true); renderer.render(cena, cam); cam.layers.mask = mascara; }
    }
    // O reflexo do céu nas coisas molhadas e no metal, tirado do próprio céu quando as fotos acabam de chegar.
    prontos.espera = Promise.all(esperas).then(() => {
      const s = new T.Scene(), g = new T.PMREMGenerator(renderer), chao = new T.Mesh(new T.CircleGeometry(40, 24).rotateX(-PI / 2).translate(0, -1.2, 0), new T.MeshBasicMaterial({ color: 0x0a0c0a }));
      const c2 = new T.Mesh(ceu.geometry, matDoCeu.clone()); c2.material.uniforms = matDoCeu.uniforms; c2.frustumCulled = false; s.add(c2, chao); cena.environment = g.fromScene(s, 0.02, 0.1, 100).texture; g.dispose();
      try { renderer.setRenderTarget(alvos(J.FRAME.l, J.FRAME.a).cena); renderer.compile(cena, camera); } catch (e) { } finally { renderer.setRenderTarget(null); }
      prontos.ok = true; J.acordar();
    });
    // O que cidade-zumbi.js usa para erguer as construções.
    const feitosDoKit = new Map(), kit = {
      material(nome, cor, o) { const chave = nome + cor + JSON.stringify(o || {}); if (!feitosDoKit.has(chave)) feitosDoKit.set(chave, solido(nome, Object.assign({ relevo: 1.8, color: cor }, o))); return feitosDoKit.get(chave); },
      foto: (nome, o) => solido(nome, Object.assign({ relevo: 1.4 }, o)), luminoso, halo,
      letreiro: (texto, l, a) => letreiro(texto, l, a, '#3b4238', '#dcd9c6'),
      dentro(f) { abrigado = f; luzGeral.intensity = mistura(0.62, 0.30, f); },
    };
    return { kit, cercar, campo, corpo, obstaculo, plantarNaMissao, abrigo, gerador, posto, marco, caixaDeRemedios, passo, vestirRobo, desenhar, FICA, limpar() { girando = []; }, get feitos() { return feitos; }, get fineza() { return fineza; }, luzes: { luar, lanterna } };
  }
  window.zumbisReais = { montar };
})();
