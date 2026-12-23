/* As construções do desafio 9 em que se entra: o abrigo dos sobreviventes e, na missão 4, a cidade com os três sobrados.
 *
 * Tudo sai de uma planta só. `planta` diz onde estão as paredes, as portas, as escadas, os móveis e as tarefas; dela saem as
 * duas coisas que têm de combinar: o que barra o caminho, o tiro e a vista (`mundo`: as contas, sem desenho nenhum) e o que se vê
 * (`erguer`: as malhas, com os materiais do visual realista ou do simples). As regras da missão continuam em jogo.js.
 *
 * Um sobrado tem dois pisos: 0, o térreo, e 1, o andar de cima. A escada é uma rampa: na metade de baixo dela se está no piso
 * 0, e na de cima, no 1. Um bloco sem `piso` vale para os dois. A frente de cada construção, na planta dela, é o +z.
 */
(() => {
  'use strict';
  const T = window.THREE, { abs, min, max, hypot, floor, sqrt, PI, sin, cos } = Math;
  const ALTO = 3.0, VAO = 1.4, RAIO_DO_ZUMBI = 0.34;   // de um piso ao outro; a largura das portas e passagens (m); e o espaço que um zumbi ocupa

  // ---------- as contas ----------
  // blocos: { nome, x1, x2, z1, z2 } ou { nome, cx, cz, r }, com `piso` (0, 1 ou nada: os dois), `parede` (tapa a vista) e `solto` (uma porta aberta: não barra nada).
  function mundo({ X, z1, z2, blocos, escadas, semVao }) {
    const naEscada = (x, z) => escadas.find(e => x > e.x1 && x < e.x2 && z > e.z1 && z < e.z2) || null;
    const fracao = (e, x, z) => { const f = e.eixo === 'x' ? (x - e.x1) / (e.x2 - e.x1) : (z - e.z1) / (e.z2 - e.z1); return max(0, min(1, e.sobe > 0 ? f : 1 - f)); };
    const pisoDe = (x, z, piso) => { const e = naEscada(x, z); return e ? (fracao(e, x, z) > 0.5 ? 1 : 0) : piso; };
    const altura = (x, z, piso) => { const e = naEscada(x, z); return ALTO * (e ? fracao(e, x, z) : piso); };
    const vale = (b, piso) => !b.solto && (b.piso === undefined || b.piso === piso);
    const longeDe = (b, x, z) => b.r ? hypot(x - b.cx, z - b.cz) - b.r : hypot(max(b.x1 - x, 0, x - b.x2), max(b.z1 - z, 0, z - b.z2));
    const barra = (x, z, raio, piso) => blocos.find(b => vale(b, piso) && longeDe(b, x, z) < raio - 1e-9);
    // Dá para passar daqui para lá, num passo? (Só se entra na escada pelas duas pontas dela.)
    const muda = (x, z, piso, nx, nz) => { const p = pisoDe(nx, nz, piso); return p !== piso && !(naEscada(x, z) && naEscada(nx, nz)) ? null : p; };
    // A primeira coisa que uma linha reta de (ax, az) a (bx, bz) encontra: { d, bloco }, ou null. `folga` engorda as coisas; `aceita` escolhe quais contam.
    function raio(ax, az, bx, bz, piso, aceita, folga) {
      const dx = bx - ax, dz = bz - az, f = folga || 0; let perto = 1, quem = null;
      for (const b of blocos) {
        if (!vale(b, piso) || (aceita && !aceita(b))) continue;
        let t;
        if (b.r) {
          const ox = ax - b.cx, oz = az - b.cz, r = b.r + f, A = dx * dx + dz * dz, B = ox * dx + oz * dz, C = ox * ox + oz * oz - r * r, D = B * B - A * C;
          if (C <= 0) t = 0; else { if (D < 0 || A < 1e-12) continue; t = (-B - sqrt(D)) / A; if (t < 0) continue; }
        } else {
          let t0 = 0, t1 = 1, fora = false;
          for (const [o, d, a1, a2] of [[ax, dx, b.x1 - f, b.x2 + f], [az, dz, b.z1 - f, b.z2 + f]]) {
            if (abs(d) < 1e-12) { if (o < a1 || o > a2) { fora = true; break; } continue; }
            const u = (a1 - o) / d, v = (a2 - o) / d; t0 = max(t0, min(u, v)); t1 = min(t1, max(u, v));
            if (t0 > t1) { fora = true; break; }
          }
          if (fora) continue;
          t = t0;
        }
        if (t < perto) { perto = t; quem = b; }
      }
      return quem && { d: perto * hypot(dx, dz), bloco: quem };
    }
    const parede = b => b.parede === true;
    // Quem está em `a` vê quem está em `b`? (São { x, z, piso }; de um piso para o outro, só na escada.)
    const alturas = (a, b) => abs(altura(a.x, a.z, a.piso) - altura(b.x, b.z, b.piso));
    // Pelo vão da escada: a linha entre os dois segue os degraus, de um andar para o outro, sem nada no meio. (semVao: nas gravações de antes da versão 22 isso não valia.)
    function pelaEscada(a, b) {
      if (semVao) return false;
      const junto = (e, p) => hypot(max(e.x1 - p.x, 0, p.x - e.x2), max(e.z1 - p.z, 0, p.z - e.z2)) < 3.2;
      if (!escadas.some(e => junto(e, a) && junto(e, b))) return false;
      const n = Math.ceil(hypot(b.x - a.x, b.z - a.z) / 0.05); let x = a.x, z = a.z, piso = a.piso;
      for (let i = 1; i <= n; i++) {
        const u = a.x + (b.x - a.x) * i / n, v = a.z + (b.z - a.z) * i / n, p = muda(x, z, piso, u, v);
        if (p === null || blocos.some(q => vale(q, p) && q.nome !== 'o corrimão da escada' && longeDe(q, u, v) <= 0)) return false;
        x = u; z = v; piso = p;
      }
      return piso === b.piso;
    }
    // Para onde se olha na escada: quanto o chão sobe (ou desce) até uns 2 m adiante, em radianos.
    function ladeira(x, z, piso, fx, fz) {
      const longe = 2.2, bate = raio(x, z, x + fx * longe, z + fz * longe, piso, b => !b.movel), d = bate && bate.d < 0.6 ? 0 : longe;
      let px = x, pz = z, p = piso, h = altura(x, z, piso);
      const h0 = h;
      for (let i = 1; i <= 22 && d; i++) { const u = x + fx * d * i / 22, v = z + fz * d * i / 22, q = muda(px, pz, p, u, v); if (q === null || blocos.some(b => vale(b, q) && !b.movel && longeDe(b, u, v) <= 0)) break; px = u; pz = v; p = q; h = altura(u, v, q); }
      return Math.atan2(h - h0, longe);
    }
    const veem = (a, b) => pelaEscada(a, b) || alturas(a, b) < 1.6 && !raio(a.x, a.z, b.x, b.z, a.piso, parede) && (a.piso === b.piso || !raio(a.x, a.z, b.x, b.z, b.piso, parede));
    // Um corpo redondo que entrou numa coisa sai pelo lado mais perto. (`gira`: em volta do que é redondo, escorrega para um lado, sempre o mesmo.)
    function empurrar(p, raioDele, piso, gira) {
      for (let volta = 0; volta < 2; volta++) for (const b of blocos) {
        if (!vale(b, piso)) continue;
        if (b.r) {
          const ox = p.x - b.cx, oz = p.z - b.cz, d = hypot(ox, oz) || 1e-6, perto = b.r + raioDele;
          if (d < perto) { p.x = b.cx + ox / d * perto - oz / d * gira; p.z = b.cz + oz / d * perto + ox / d * gira; }
          continue;
        }
        if (p.x < b.x1 - raioDele || p.x > b.x2 + raioDele || p.z < b.z1 - raioDele || p.z > b.z2 + raioDele) continue;
        const cx = max(b.x1, min(b.x2, p.x)), cz = max(b.z1, min(b.z2, p.z)), ox = p.x - cx, oz = p.z - cz, d = hypot(ox, oz);
        if (d >= raioDele) continue;
        if (d > 1e-6) { p.x = cx + ox / d * raioDele; p.z = cz + oz / d * raioDele; continue; }
        const lados = [[p.x - b.x1, -1, 0], [b.x2 - p.x, 1, 0], [p.z - b.z1, 0, -1], [b.z2 - p.z, 0, 1]].sort((a, c) => a[0] - c[0])[0];
        p.x += lados[1] * (lados[0] + raioDele); p.z += lados[2] * (lados[0] + raioDele);
      }
      return p;
    }
    // O caminho dos zumbis: o chão em quadrados de meio metro, um andar em cima do outro, e quanto falta de cada quadrado até o destino.
    const Q = 0.5, nx = Math.round(2 * X / Q) + 1, nz = Math.round((z2 - z1) / Q) + 1, N = nx * nz, livre = new Uint8Array(2 * N), escadaEm = new Int8Array(N).fill(-1), campos = new Map();
    const xDe = i => -X + (i % nx) * Q, zDe = i => z1 + floor(i / nx) * Q;
    for (let i = 0; i < N; i++) { const e = naEscada(xDe(i), zDe(i)); if (e) escadaEm[i] = fracao(e, xDe(i), zDe(i)) > 0.5 ? 1 : 0; }
    function marcarLivres() {
      livre.fill(1); campos.clear();
      for (const b of blocos) {
        if (b.solto) continue;
        const m = RAIO_DO_ZUMBI + 0.01, a = b.r ? [b.cx - b.r, b.cx + b.r, b.cz - b.r, b.cz + b.r] : [b.x1, b.x2, b.z1, b.z2];
        for (let j = max(0, floor((a[2] - m - z1) / Q)); j <= min(nz - 1, Math.ceil((a[3] + m - z1) / Q)); j++) for (let i = max(0, floor((a[0] - m + X) / Q)); i <= min(nx - 1, Math.ceil((a[1] + m + X) / Q)); i++)
          if (longeDe(b, -X + i * Q, z1 + j * Q) < m) for (const p of [0, 1]) if (b.piso === undefined || b.piso === p) livre[p * N + j * nx + i] = 0;
      }
    }
    marcarLivres();
    const VIZINHOS = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]];
    // De um quadrado (n: o andar vezes N, mais o lugar) para o vizinho: o número dele, ou -1 se não dá para passar.
    function vizinho(n, di, dj) {
      const p = n >= N ? 1 : 0, c = n - p * N, i = c % nx + di, j = floor(c / nx) + dj;
      if (i < 0 || j < 0 || i >= nx || j >= nz) return -1;
      const v = j * nx + i, e = escadaEm[v], q = e < 0 ? p : e;
      if (q !== p && escadaEm[c] < 0) return -1;
      if (!livre[q * N + v]) return -1;
      if (di && dj && !(livre[p * N + c + di] && livre[p * N + c + dj * nx])) return -1;
      return q * N + v;
    }
    // O quadrado livre mais perto de um lugar.
    function quadrado(x, z, piso) {
      const i0 = Math.round((x + X) / Q), j0 = Math.round((z - z1) / Q); let melhor = -1, menor = Infinity;
      for (let r = 0; r <= 3 && melhor < 0; r++) for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) {
        if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
        const v = j * nx + i, p = escadaEm[v] < 0 ? piso : escadaEm[v], d = hypot(-X + i * Q - x, z1 + j * Q - z);
        if (p === piso && livre[p * N + v] && d < menor && !raio(x, z, -X + i * Q, z1 + j * Q, piso, parede)) { melhor = p * N + v; menor = d; }
      }
      return melhor;
    }
    function campoAte(x, z, piso) {
      const fim = quadrado(x, z, piso);
      if (fim < 0) return null;
      let c = campos.get(fim);
      if (c) return c;
      c = new Int32Array(2 * N).fill(-1);
      const baldes = [[fim]]; c[fim] = 0;
      for (let d = 0; d < baldes.length; d++) for (const n of baldes[d] || []) {
        if (c[n] !== d) continue;
        for (const [di, dj, custo] of VIZINHOS) { const v = vizinho(n, di, dj), e = d + custo; if (v >= 0 && (c[v] < 0 || c[v] > e)) { c[v] = e; (baldes[e] || (baldes[e] = [])).push(v); } }
      }
      if (campos.size > 7) campos.delete(campos.keys().next().value);
      campos.set(fim, c);
      return c;
    }
    // Para onde um zumbi vai agora, para chegar a `ate`: direto, se nada barra; senão, até o ponto mais adiante do caminho que ele alcança em linha reta. (null: não há caminho.)
    function rumoAte(de, ate) {
      const reto = de.piso === ate.piso && !naEscada(de.x, de.z) && !naEscada(ate.x, ate.z);
      if (reto && !raio(de.x, de.z, ate.x, ate.z, de.piso, b => !b.r, RAIO_DO_ZUMBI - 0.04)) return { x: ate.x, z: ate.z };
      const c = campoAte(ate.x, ate.z, ate.piso); let n = quadrado(de.x, de.z, de.piso);
      if (!c || n < 0 || c[n] < 0) return null;
      let vai = null;
      for (let k = 0; k < 7; k++) {
        let v = -1; for (const [di, dj] of VIZINHOS) { const w = vizinho(n, di, dj); if (w >= 0 && c[w] >= 0 && c[w] < c[n] && (v < 0 || c[w] < c[v])) v = w; }
        const p = v < 0 ? { x: ate.x, z: ate.z } : { x: xDe(v % N), z: zDe(v % N) };
        if (vai && raio(de.x, de.z, p.x, p.z, de.piso, null, RAIO_DO_ZUMBI - 0.06)) break;
        vai = p;
        if (v < 0) break;
        if (v >= N !== de.piso > 0) break;       // (até a metade da escada; dali em diante, com as paredes do outro andar)
        n = v;
      }
      return vai;
    }
    return { barra, muda, raio, veem, pelaEscada, ladeira, alturas, empurrar, pisoDe, altura, naEscada, rumoAte, campoAte, quadrado, marcarLivres, get blocos() { return blocos; } };
  }

  // ---------- as plantas ----------
  // Os móveis: quanto ocupam no chão (m) e como se chamam quando barram o caminho.
  const MOVEIS = {
    cama: [1.0, 2.0, 'uma cama'], beliche: [0.95, 2.0, 'um beliche'], maca: [0.8, 1.9, 'uma maca'], armario: [1.2, 0.5, 'um armário'], mesa: [1.3, 0.75, 'uma mesa'], sofa: [1.8, 0.8, 'um sofá'], estante: [1.4, 0.4, 'uma estante'],
    bancada: [2.0, 0.65, 'uma bancada'], geladeira: [0.7, 0.7, 'uma geladeira'], pneus: [0.8, 0.8, 'uma pilha de pneus'], caixote: [0.7, 0.7, 'um caixote'], fogao: [0.7, 0.65, 'um fogão'], motor: [0.9, 0.7, 'um motor velho'], comando: [1.5, 0.7, 'a mesa do rádio'],
    radio: [1.2, 0.6, 'a mesa do rádio'], quadro: [0.9, 0.45, 'o quadro de luz'], sirene: [0.7, 0.7, 'a sirene'], antena: [0.9, 0.5, 'o painel da antena'], carro: [1.9, 4.2, 'um carro queimado'], furgao: [2.0, 4.8, 'um furgão queimado'], barreira: [2.2, 0.55, 'uma barreira'], ruina: [8, 7, 'uma casa em ruínas'], poste: [0.24, 0.24, 'um poste'], fonte: [2.6, 2.6, 'a fonte da praça'], banco: [1.7, 0.5, 'um banco'],
    ambulancia: [2.0, 4.8, 'uma ambulância'], conserto: [1.9, 4.2, 'um carro no conserto'], cadeira: [0.7, 0.9, 'uma cadeira de rodas'], caixas: [0.9, 0.6, 'umas caixas de remédio'], tambores: [1.2, 0.7, 'uns tambores'], parabolica: [1.5, 1.3, 'uma antena parabólica'], mantimentos: [1.3, 0.7, 'uns caixotes de mantimentos'],
  };
  // Uma construção no mundo: do desenho dela (x, z) para o campo, virada de `giro` quartos de volta.
  function lugar(cx, cz, giro) {
    const g = ((giro % 4) + 4) % 4, c = [1, 0, -1, 0][g], s = [0, 1, 0, -1][g];
    const ponto = (x, z) => ({ x: cx + x * c + z * s, z: cz - x * s + z * c });
    const area = (x1, x2, a1, a2) => { const p = ponto(x1, a1), q = ponto(x2, a2); return { x1: min(p.x, q.x), x2: max(p.x, q.x), z1: min(p.z, q.z), z2: max(p.z, q.z) }; };
    return { cx, cz, giro: g, ponto, area };
  }
  // Uma parede reta, com vãos: os pedaços cheios e as vergas de cima dos vãos. (eixo 'x': corre ao longo de x, em z = fixo.)
  function parede(p, o) {
    const { eixo, fixo, de, ate, esp = 0.2, piso, y = 0, alto = ALTO - 0.2, vaos = [], cor = 'dentro', nome = 'uma parede' } = o;
    const peca = (a, b, y1, y2) => p.paredes.push({ x: eixo === 'x' ? (a + b) / 2 : fixo, z: eixo === 'x' ? fixo : (a + b) / 2, l: eixo === 'x' ? b - a : esp, p: eixo === 'x' ? esp : b - a, y1, y2, cor, eixo });
    let onde = de;
    const cheio = (a, b) => { if (b - a < 0.02) return; peca(a, b, y, y + alto); p.blocos.push(Object.assign({ nome, parede: true, piso }, p.em.area(...(eixo === 'x' ? [a, b, fixo - esp / 2, fixo + esp / 2] : [fixo - esp / 2, fixo + esp / 2, a, b])))); };
    for (const v of [...vaos].sort((a, b) => a.c - b.c)) { cheio(onde, v.c - v.l / 2); if (y + alto > y + v.a) peca(v.c - v.l / 2, v.c + v.l / 2, y + v.a, y + alto); onde = v.c + v.l / 2; }
    cheio(onde, ate);
  }
  const mobiliar = (p, piso, lista) => { for (const [tipo, x, z, giro = 0] of lista) { const [l, f, nome] = MOVEIS[tipo], a = giro % 2 ? [f, l] : [l, f]; p.moveis.push({ tipo, x, z, giro, piso }); p.blocos.push(Object.assign({ nome, piso, movel: true }, p.em.area(x - a[0] / 2, x + a[0] / 2, z - a[1] / 2, z + a[1] / 2))); } };
  function porta(p, id, nome, x, z, eixo) {
    const o = { id, nome, eixo: p.em.giro % 2 ? (eixo === 'x' ? 'z' : 'x') : eixo, local: { x, z, eixo }, piso: 0, aberta: false, ...p.em.ponto(x, z) };
    o.bloco = Object.assign({ nome: nome + ', fechada,', parede: true, porta: true, solto: false, piso: 0 }, p.em.area(...(eixo === 'x' ? [x - VAO / 2, x + VAO / 2, z - 0.08, z + 0.08] : [x - 0.08, x + 0.08, z - VAO / 2, z + VAO / 2])));
    p.blocos.push(o.bloco); p.portas.push(o); return o;
  }
  const nova = (tipo, nome, em) => ({ tipo, nome, em, blocos: [], paredes: [], portas: [], moveis: [], escada: null });
  // O abrigo: 7,2 m por 5,8 m, com a sala, a enfermaria, à direita de quem entra, e a porta de ferro. A frente dele (a planta é virada) olha para o campo.
  function abrigo(cz) {
    const p = nova('abrigo', 'o abrigo', lugar(0, cz, 2)), X = 3.45, Z = 2.75, P = { esp: 0.3, alto: 2.6, piso: 0, cor: 'casamata' };
    parede(p, { ...P, eixo: 'x', fixo: Z, de: -3.6, ate: 3.6, vaos: [{ c: 0, l: VAO, a: 2.2 }] }); parede(p, { ...P, eixo: 'x', fixo: -Z, de: -3.6, ate: 3.6 });
    for (const s of [-1, 1]) parede(p, { ...P, eixo: 'z', fixo: s * X, de: -2.6, ate: 2.6 });
    parede(p, { eixo: 'z', fixo: -1.35, de: -2.6, ate: 1.0, esp: 0.12, alto: 2.6, piso: 0 });
    porta(p, 'abrigo', 'a porta do abrigo', 0, Z, 'x');
    mobiliar(p, 0, [['beliche', 2.75, -1.5], ['beliche', 2.75, 0.75], ['comando', 0.4, -2.2], ['maca', -2.8, -1.5], ['armario', -3.0, 0.7, 1], ['caixote', 2.85, 2.2]]);
    return p;
  }
  // Um sobrado: 10 m de frente por 9 m de fundo, dois pisos iguais. No meio, o corredor com a escada; de cada lado, um cômodo na frente e um atrás.
  function sobrado(tipo, nome, daPorta, cx, cz, giro, moveis) {
    const p = nova(tipo, nome, lugar(cx, cz, giro)), alto = ALTO - 0.2, fora = { cor: 'fora', esp: 0.2 };
    for (const piso of [0, 1]) {
      const y = piso * ALTO, B = { piso, y, alto };
      parede(p, { ...B, ...fora, eixo: 'x', fixo: 4.4, de: -5, ate: 5, vaos: piso ? [] : [{ c: 0, l: VAO, a: 2.45 }] });
      parede(p, { ...B, ...fora, eixo: 'x', fixo: -4.4, de: -5, ate: 5 });
      for (const s of [-1, 1]) parede(p, { ...B, ...fora, eixo: 'z', fixo: s * 4.9, de: -4.3, ate: 4.3 });
      parede(p, { ...B, eixo: 'z', fixo: -1.5, de: -4.3, ate: 4.3, esp: 0.16, vaos: [{ c: -2.5, l: VAO, a: 2.45 }, { c: 2.5, l: VAO, a: 2.45 }] });
      parede(p, { ...B, eixo: 'z', fixo: 1.5, de: -4.3, ate: 4.3, esp: 0.16, vaos: [{ c: -3.5, l: VAO, a: 2.45 }, { c: 2.5, l: VAO, a: 2.45 }] });
      parede(p, { ...B, eixo: 'x', fixo: 0, de: -4.8, ate: -1.58, esp: 0.16 });
      parede(p, { ...B, eixo: 'x', fixo: 0, de: 1.58, ate: 4.8, esp: 0.16, vaos: [{ c: 3.2, l: VAO, a: 2.45 }] });
    }
    // a escada: sobe da frente para o fundo, na metade direita do corredor. Entra-se nela só pelas pontas: dos lados há parede, e em cima, corrimão.
    p.escada = { x1: 0.05, x2: 1.42, z1: -2.6, z2: 1.4 };
    const a = p.em.area(0.05, 1.42, -2.6, 1.4), pe = p.em.ponto(0.7, 1.4), alta = p.em.ponto(0.7, -2.6), eixo = abs(pe.x - alta.x) > 0.1 ? 'x' : 'z';
    p.rampa = { ...a, eixo, sobe: alta[eixo] > pe[eixo] ? 1 : -1 };
    p.blocos.push({ nome: 'a parede da escada', piso: 0, parede: true, ...p.em.area(-0.05, 0.05, -2.6, 1.4) }, { nome: 'a parede da escada', piso: 0, parede: true, ...p.em.area(-0.05, 1.42, -2.65, -2.55) },
      { nome: 'o corrimão da escada', piso: 1, ...p.em.area(-0.05, 0.05, -2.6, 1.4) }, { nome: 'o corrimão da escada', piso: 1, ...p.em.area(-0.05, 1.42, 1.35, 1.45) });
    porta(p, tipo, daPorta, 0, 4.4, 'x');
    mobiliar(p, 0, moveis[0]); mobiliar(p, 1, moveis[1]);
    return p;
  }
  // As tarefas da missão 4, na ordem em que entram: o nível 1 tem as duas primeiras; cada nível traz mais uma. Depois delas, é voltar ao abrigo e fechar a porta.
  // (jeito 'pega': basta chegar; 'usa': é preciso parar de frente e apertar ESPACO. Os lugares são da planta da casa.)
  const TAREFAS = [
    { id: 'remedios', jeito: 'pega', nome: 'pegar os remédios', curto: 'REMÉDIOS', casa: 'medico', piso: 0, x: -3.1, z: -2.0, feito: 'O robô pegou os remédios.' },
    { id: 'bateria', jeito: 'pega', nome: 'pegar a bateria', curto: 'BATERIA', casa: 'mecanico', piso: 0, x: 3.1, z: 2.2, feito: 'O robô pegou a bateria.' },
    { id: 'radio', jeito: 'usa', nome: 'ligar o rádio', curto: 'LIGAR O RÁDIO', casa: 'radialista', piso: 1, x: -4.4, z: 2.5, giro: 1, movel: 'radio', feito: 'O rádio está ligado: o abrigo voltou a falar com o mundo.' },
    { id: 'mapa', jeito: 'pega', nome: 'pegar o mapa da cidade', curto: 'MAPA', casa: 'medico', piso: 1, x: 3.2, z: -2.4, feito: 'O robô pegou o mapa da cidade.' },
    { id: 'gasolina', jeito: 'pega', nome: 'pegar a gasolina', curto: 'GASOLINA', casa: 'mecanico', piso: 0, x: -3.2, z: -2.2, feito: 'O robô pegou o galão de gasolina.' },
    { id: 'luz', jeito: 'usa', nome: 'ligar a luz da rua', curto: 'LUZ DA RUA', casa: null, piso: 0, x: 5.6, z: -12, giro: 3, movel: 'quadro', feito: 'A luz da rua voltou.' },
    { id: 'comida', jeito: 'pega', nome: 'pegar a comida', curto: 'COMIDA', casa: 'radialista', piso: 0, x: 3.0, z: -2.2, feito: 'O robô pegou a comida.' },
    { id: 'ferramentas', jeito: 'pega', nome: 'pegar as ferramentas', curto: 'FERRAMENTAS', casa: 'mecanico', piso: 1, x: -3.1, z: 2.4, feito: 'O robô pegou a caixa de ferramentas.' },
    { id: 'sirene', jeito: 'usa', nome: 'tocar a sirene', curto: 'SIRENE', casa: null, piso: 0, x: 9.5, z: -48, giro: 3, movel: 'sirene', feito: 'A sirene está tocando: os sobreviventes da cidade já sabem do abrigo, mas todos os zumbis ouviram e estão indo para a praça. Saia daí.' },
    { id: 'vacina', jeito: 'pega', nome: 'pegar a vacina', curto: 'VACINA', casa: 'medico', piso: 1, x: -3.0, z: 2.6, feito: 'O robô pegou a vacina.' },
    { id: 'antena', jeito: 'usa', nome: 'ligar a antena', curto: 'ANTENA', casa: 'radialista', piso: 1, x: 4.45, z: -2.2, giro: 3, movel: 'antena', feito: 'A antena está ligada: o rádio agora alcança longe.' },
  ];
  const DA_CASA = { medico: 'casa do médico', mecanico: 'casa do mecânico', radialista: 'casa do radialista' };
  const Z_DO_ABRIGO = 5.6;                       // o meio do abrigo; a frente dele fica em z = 2,7, onde era a do antigo
  // A planta da missão: { X, z1, z2, casas, tarefas, rua, blocos, escadas, portas }.
  // (antes: a planta das gravações de antes da versão 22, sem as coisas do lado de fora das casas.)
  function planta(m, nivel, antes) {
    const casas = [abrigo(Z_DO_ABRIGO)], P = { semVao: !!antes, X: 14, z1: -50, z2: 13.5, casas, tarefas: [], rua: null };
    if (m === 4) {
      Object.assign(P, { X: 22, z1: -62 });
      casas.push(
        sobrado('medico', 'a casa do médico', 'a porta da casa', -11.5, -15, 1, [
          [['sofa', -4.3, 3.0, 1], ['caixote', -2.1, 0.55], ['mesa', 3.6, 0.7], ['estante', 4.5, 3.3, 1], ['maca', -4.3, -1.3], ['armario', -3.6, -3.95], ['fogao', 4.4, -1.0], ['bancada', 3.7, -3.95], ['geladeira', 4.4, -2.0]],
          [['estante', -4.55, 1.2, 1], ['mesa', -4.0, 3.8], ['cama', -4.2, -3.2], ['armario', -2.3, -0.45], ['cama', 4.2, 1.3], ['armario', 4.5, 3.3, 1], ['cama', 4.2, -3.2], ['caixote', 1.98, -0.55]]]),
        sobrado('mecanico', 'a casa do mecânico', 'a porta da casa', 11.5, -28, 3, [
          [['sofa', -4.3, 2.8, 1], ['mesa', -3.6, 0.6], ['bancada', 4.4, 1.5, 1], ['pneus', 4.3, 3.8], ['motor', 2.2, 3.85], ['pneus', -4.3, -3.8], ['pneus', -3.4, -3.85], ['caixote', -4.35, -0.6], ['bancada', 3.6, -3.9], ['geladeira', 4.4, -0.9]],
          [['estante', -4.55, 3.2, 1], ['caixote', -4.35, 0.7], ['cama', -4.2, -3.2], ['armario', -2.4, -0.45], ['sofa', 4.3, 3.0, 1], ['mesa', 3.9, 0.6], ['cama', 4.2, -3.2], ['caixote', 1.98, -0.55]]]),
        sobrado('radialista', 'a casa do radialista', 'a porta da casa', -11.5, -44, 1, [
          [['sofa', -4.3, 2.6, 1], ['estante', -3.2, 4.05], ['mesa', 3.7, 1.0], ['armario', 4.5, 3.2, 1], ['cama', -4.2, -3.2], ['armario', -2.4, -0.45], ['bancada', 3.4, -3.95], ['fogao', 4.4, -0.6], ['geladeira', 4.4, -1.5]],
          [['estante', -3.2, 4.05], ['caixote', -4.4, 0.6], ['cama', -4.2, -3.2], ['armario', -2.4, -0.45], ['sofa', 4.3, 2.8, 1], ['estante', 3.2, 0.35], ['mesa', 3.4, -3.85], ['caixote', 4.4, -0.55]]]));
      // O que está do lado de fora, na calçada e em cima da porta, é o que sobrou do que ali funcionava: a clínica, a oficina, a rádio. É a pista do que há dentro.
      const deFora = {
        medico: [['ambulancia', 4.4, 6.0, 1], ['maca', -2.7, 5.15, 1], ['cadeira', -4.4, 5.2, 0], ['caixas', -5.6, 5.1, 0]],
        mecanico: [['conserto', 4.2, 6.0, 1], ['pneus', -2.1, 5.1], ['pneus', -3.0, 5.15], ['motor', -4.1, 5.15], ['tambores', -5.4, 5.1]],
        radialista: [['parabolica', 3.2, 5.4], ['mantimentos', -2.5, 5.1], ['mantimentos', -4.1, 5.15]],
      };
      if (!antes) for (const c of casas) if (deFora[c.tipo]) mobiliar(c, 0, deFora[c.tipo]);
      // a rua: a avenida, do abrigo ao fim da cidade, com carros queimados, barreiras e postes; a praça da sirene; e as casas em ruínas, em que não se entra
      const rua = P.rua = nova('rua', 'a rua', lugar(0, 0, 0));
      mobiliar(rua, 0, [['carro', -2.3, -7.5], ['furgao', 2.4, -20], ['carro', -2.2, -30.5], ['carro', 2.3, -38.5], ['furgao', -2.0, -53], ['barreira', 1.6, -13.2], ['barreira', -1.7, -24], ['barreira', 1.4, -46.5], ['barreira', 2.6, -57],
        ['ruina', 14.5, -10], ['ruina', -13.5, -29.5, 1], ['ruina', 14.5, -57], ['ruina', -14, -57], ['fonte', 13.2, -45], ['banco', 11.2, -41.5], ['banco', 16.2, -48.6, 1],
        ['poste', -4.9, -4], ['poste', 4.9, -17], ['poste', -4.9, -24.5], ['poste', 4.9, -37.5], ['poste', -4.9, -51]]);
      P.tarefas = TAREFAS.slice(0, min(TAREFAS.length, nivel + 1)).map((t, i) => {
        const casa = t.casa ? casas.find(c => c.tipo === t.casa) : rua, onde = casa.em.ponto(t.x, t.z);
        const o = { ...t, n: i + 1, feita: false, ...onde, local: { x: t.x, z: t.z }, onde: t.casa ? `${DA_CASA[t.casa]}, ${t.piso ? 'andar de cima' : 'térreo'}` : t.id === 'sirene' ? 'praça' : 'avenida' };
        if (t.movel) { const f = [[0, 1], [1, 0], [0, -1], [-1, 0]][t.giro], q = casa.em.ponto(t.x + f[0] * 1.05, t.z + f[1] * 1.05); o.frente = q; }
        return o;
      });
      // o que se usa está sempre lá, seja a tarefa daquele nível ou não
      for (const t of TAREFAS) if (t.movel) { const casa = t.casa ? casas.find(c => c.tipo === t.casa) : rua; mobiliar(casa, t.piso, [[t.movel, t.x, t.z, t.giro]]); }
    }
    const todas = P.rua ? [...casas, P.rua] : casas;
    P.blocos = todas.flatMap(c => c.blocos);
    P.portas = todas.flatMap(c => c.portas);
    P.escadas = casas.filter(c => c.rampa).map(c => c.rampa);
    // Em que construção, e em que parte dela, fica um lugar.
    P.dentro = (x, z) => casas.find(c => { const l = c.tipo === 'abrigo' ? [3.5, 2.8] : [4.95, 4.45], a = c.em.area(-l[0], l[0], -l[1], l[1]); return x > a.x1 && x < a.x2 && z > a.z1 && z < a.z2; }) || null;
    P.ocupado = (x, z, folga) => casas.some(c => { const l = c.tipo === 'abrigo' ? [3.7, 3.0] : [5.1, 4.6], a = c.em.area(-l[0], l[0], -l[1], l[1]); return x > a.x1 - folga && x < a.x2 + folga && z > a.z1 - folga && z < a.z2 + folga; });
    return P;
  }

  // ---------- o que se vê ----------
  // Peças retas e redondas, somadas por material: cada construção vira poucos desenhos. O uv vai em metros: a textura tem o mesmo tamanho em toda parte.
  function pilha() {
    const montes = new Map(), base = new T.Matrix4(), m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), um = new T.Vector3(1, 1, 1);
    function poe(mat, geo, x, y, z, ry, rx, rz, metros) {
      const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal;
      if (metros) {
        const u = new Float32Array(p.count * 2), d = (x * 3.1 + z * 1.7 + y) * 0.13;
        for (let i = 0; i < p.count; i++) { const ax = abs(n.getX(i)), ay = abs(n.getY(i)), az = abs(n.getZ(i)), [a, b] = ay > ax && ay > az ? [p.getX(i), p.getZ(i)] : ax > az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)]; u[2 * i] = a / metros + d; u[2 * i + 1] = b / metros + d * 1.7; }
        g.setAttribute('uv', new T.BufferAttribute(u, 2));
      }
      m.compose(new T.Vector3(x, y, z), q.setFromEuler(e.set(rx || 0, ry || 0, rz || 0, 'YXZ')), um).premultiply(base);
      g.applyMatrix4(m);
      if (!montes.has(mat)) montes.set(mat, []);
      montes.get(mat).push(g);
    }
    const P = {
      caixa: (mat, l, a, p, x, y, z, ry, rx, rz, metros) => poe(mat, new T.BoxGeometry(l, a, p), x, y, z, ry, rx, rz, metros || 2.2),
      tubo: (mat, r1, r2, h, x, y, z, ry, rx, rz, lados) => poe(mat, new T.CylinderGeometry(r1, r2, h, lados || 12), x, y, z, ry, rx, rz, 1.2),
      bola: (mat, r, x, y, z) => poe(mat, new T.SphereGeometry(r, 12, 8), x, y, z, 0, 0, 0, 1),
      plano: (mat, l, a, x, y, z, ry, rx, rz) => poe(mat, new T.PlaneGeometry(l, a), x, y, z, ry, rx, rz, 0),
      poe,
      // tudo o que for posto daqui em diante sai deste ponto, virado de ry
      em(x, y, z, ry) { base.compose(new T.Vector3(x || 0, y || 0, z || 0), q.setFromEuler(e.set(0, ry || 0, 0)), um); return P; },
      fechar(grupo) {
        for (const [mat, lista] of montes) {
          let n = 0; for (const g of lista) n += g.attributes.position.count;
          const s = new T.BufferGeometry();
          for (const [nome, t] of [['position', 3], ['normal', 3], ['uv', 2]]) { const a = new Float32Array(n * t); let i = 0; for (const g of lista) { a.set(g.attributes[nome].array, i); i += g.attributes[nome].array.length; } s.setAttribute(nome, new T.BufferAttribute(a, t)); }
          const malha = new T.Mesh(s, mat); malha.castShadow = !mat.transparent && !mat.isMeshBasicMaterial; malha.receiveShadow = true; grupo.add(malha);
        }
        montes.clear();
      },
    };
    return P;
  }
  function dado(semente) { let a = semente >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // Os materiais, uma vez por visual (`kit`: o do realista vem de zumbis.js; o do simples, de jogo.js).
  function materiais(kit) {
    if (kit.prontos) return kit.prontos;
    const m = (nome, cor, o) => kit.material(nome, cor, o), metal = { roughness: 0.5, metalness: 0.6 }, brilho = cor => kit.simples ? {} : { emissive: cor };   // (brilho: um pouco de luz própria, para a pintura clara não sumir na noite do realista)
    return kit.prontos = {
      casamata: m('concreto', 0xa9aeb4), chapa: m('concreto', 0x7d8286), teto: m('concreto', 0x8e8b84), tabuas: m('tabuas', 0x9a8d7c), tabuasVelhas: m('tabuas', 0x6d6156), madeira: m('madeira', 0x9d9082), escura: m('madeira', 0x54473c),
      telha: m('telha', 0x7d6d64, { roughness: 0.8, metalness: 0.2 }), ferro: m('metal', 0x43464b, metal), lata: m('metal', 0x8d9296, { roughness: 0.55, metalness: 0.35 }), queimado: m('metal', 0x4a3529, { roughness: 0.85, metalness: 0.3 }), vermelho: m('metal', 0xa8352b, { roughness: 0.6, metalness: 0.25 }), azul: m('metal', 0x35638f, { roughness: 0.6, metalness: 0.2 }),
      pano: m('juta', 0x8b8f86), cobertor: m('juta', 0x5c6b52), sofa: m('juta', 0x6e4a3c), branco: m('metal', 0xc9ccc6, { roughness: 0.6, metalness: 0.05 }), papelao: m('madeira', 0xb09468), borracha: m('metal', 0x17181a, { roughness: 0.9 }), asfalto: m('concreto', 0x33363a), calcada: m('concreto', 0x6d7276), pedra: m('pedra', 0x8a8f94),
      janela: kit.simples ? kit.material('janela', 0x1c2630, { roughness: 0.3 }) : kit.foto('janela', { roughness: 0.4, metalness: 0.1 }), vidro: m('metal', 0x0b1016, { roughness: 0.15, metalness: 0.2 }),
      sangue: new T.MeshStandardMaterial({ color: 0x2c0705, roughness: 1, envMapIntensity: 0, transparent: true, opacity: 0.86, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), papel: new T.MeshStandardMaterial({ color: 0xa8a290, roughness: 1, side: T.DoubleSide }), faixa: new T.MeshStandardMaterial({ color: 0x8f8a72, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
      cruz: kit.luminoso({ color: 0xb02a2a }), brasa: kit.luminoso({ color: 0xffb765 }),
      tinta: m('concreto', 0xd9d8ca, { roughness: 0.7, ...brilho(0x14171a) }), tintaVermelha: m('concreto', 0x9c2f24, { roughness: 0.7, ...brilho(0x160504) }), tintaAzul: m('concreto', 0x46647f, { roughness: 0.6, ...brilho(0x060b11) }),   // (pintura sem ferrugem: o que está do lado de fora das casas tem de se reconhecer de longe)
      medico: { fora: m('concreto', 0xb3ae9e), dentro: m('concreto', 0x93a598) }, mecanico: { fora: m('concreto', 0x94806a), dentro: m('concreto', 0xa0927c) }, radialista: { fora: m('concreto', 0x7d8a94), dentro: m('concreto', 0x9c8e96) }, abrigo: { fora: null, dentro: m('concreto', 0x8f948c) },
    };
  }

  // Uma mancha no chão: um borrão de beirada torta, com uns pingos em volta.
  let quantas = 0;
  function mancha(raio) {
    const r = dado(++quantas * 97), f = r() * 6, formas = [];
    const borrao = (x, y, R) => { const s = new T.Shape(); for (let i = 0; i <= 22; i++) { const a = i / 22 * 2 * PI, d = R * (0.72 + 0.2 * sin(3 * a + f) + 0.14 * sin(5 * a + 2 * f) + 0.1 * sin(9 * a + f)), u = x + cos(a) * d, v = y + sin(a) * d * 0.8; if (i) s.lineTo(u, v); else s.moveTo(u, v); } formas.push(s); };
    borrao(0, 0, raio); for (let i = 0; i < 5; i++) { const a = r() * 6.28, d = raio * (1 + 0.5 * r()); borrao(cos(a) * d, sin(a) * d, raio * (0.06 + 0.1 * r())); }
    return new T.ShapeGeometry(formas, 1);
  }

  // Cada móvel, no ponto dele: a frente é o +z. (As medidas são as de MOVEIS: o que se vê é o que barra.)
  const DESENHOS = {
    cama(p, M, r) { p.caixa(M.escura, 1.0, 0.3, 2.0, 0, 0.22, 0); p.caixa(M.pano, 0.94, 0.18, 1.9, 0, 0.45, 0); p.caixa(M.cobertor, 0.98, 0.05, 1.2, 0, 0.55, 0.32, 0.04 * r()); p.caixa(M.branco, 0.6, 0.12, 0.34, 0, 0.58, -0.72, 0.2 * (r() - 0.5)); p.caixa(M.escura, 1.0, 0.95, 0.07, 0, 0.47, -0.97); },
    beliche(p, M, r) { for (const x of [-0.44, 0.44]) for (const z of [-0.96, 0.96]) p.caixa(M.ferro, 0.05, 1.75, 0.05, x, 0.87, z); for (const y of [0.38, 1.2]) { p.caixa(M.ferro, 0.9, 0.05, 1.95, 0, y, 0); p.caixa(M.pano, 0.86, 0.13, 1.9, 0, y + 0.09, 0); p.caixa(M.cobertor, 0.89, 0.05, 1.15, 0, y + 0.17, 0.33, 0.05 * (r() - 0.5)); p.caixa(M.branco, 0.52, 0.1, 0.3, 0, y + 0.2, -0.75); } for (let i = 0; i < 4; i++) p.caixa(M.ferro, 0.03, 0.03, 0.42, -0.46, 0.35 + 0.28 * i, 0.72); },
    maca(p, M) { for (const x of [-0.34, 0.34]) for (const z of [-0.8, 0.8]) p.tubo(M.lata, 0.018, 0.018, 0.6, x, 0.3, z); p.caixa(M.lata, 0.76, 0.05, 1.86, 0, 0.6, 0); p.caixa(M.branco, 0.7, 0.1, 1.8, 0, 0.68, 0); p.caixa(M.branco, 0.5, 0.1, 0.32, 0, 0.78, -0.7); p.poe(M.sangue, mancha(0.24), 0.05, 0.735, 0.2, 0, -PI / 2); p.tubo(M.lata, 0.012, 0.012, 1.7, -0.44, 0.85, -0.8); p.caixa(M.branco, 0.12, 0.2, 0.04, -0.44, 1.6, -0.8); },
    armario(p, M) { p.caixa(M.escura, 1.2, 1.9, 0.48, 0, 0.95, 0); for (const x of [-0.29, 0.29]) { p.caixa(M.madeira, 0.55, 1.76, 0.03, x, 0.95, 0.245); p.bola(M.ferro, 0.022, x - Math.sign(x) * 0.22, 0.95, 0.27); } },
    mesa(p, M, r) { p.caixa(M.madeira, 1.3, 0.05, 0.75, 0, 0.74, 0); for (const x of [-0.58, 0.58]) for (const z of [-0.31, 0.31]) p.caixa(M.escura, 0.06, 0.72, 0.06, x, 0.36, z); p.tubo(M.branco, 0.05, 0.04, 0.1, 0.2 + 0.2 * r(), 0.815, 0.1); p.tubo(M.branco, 0.11, 0.07, 0.03, -0.3, 0.78, 0.05 * r()); p.caixa(M.papel, 0.21, 0.003, 0.3, 0.02, 0.768, -0.1, r()); },
    sofa(p, M, r) { p.caixa(M.sofa, 1.8, 0.4, 0.78, 0, 0.22, 0, 0, 0, 0, 1.2); p.caixa(M.sofa, 1.8, 0.5, 0.22, 0, 0.62, -0.29, 0, -0.12, 0, 1.2); for (const x of [-0.8, 0.8]) p.caixa(M.sofa, 0.2, 0.62, 0.78, x, 0.31, 0, 0, 0, 0, 1.2); for (const x of [-0.35, 0.35]) p.caixa(M.pano, 0.66, 0.13, 0.55, x, 0.47, 0.06, 0.1 * (r() - 0.5), 0, 0.06 * (r() - 0.5)); },
    estante(p, M, r) { for (const x of [-0.68, 0.68]) p.caixa(M.escura, 0.04, 1.85, 0.38, x, 0.925, 0); p.caixa(M.escura, 1.36, 1.85, 0.02, 0, 0.925, -0.18); for (let i = 0; i < 5; i++) { const y = 0.06 + 0.44 * i; p.caixa(M.escura, 1.34, 0.03, 0.37, 0, y, 0); if (i < 4) for (let x = -0.6; x < 0.55; x += 0.06 + 0.1 * r()) if (r() < 0.62) { const a = 0.2 + 0.14 * r(); p.caixa([M.papelao, M.sofa, M.cobertor, M.azul, M.pano][floor(r() * 5)], 0.045, a, 0.2, x, y + 0.02 + a / 2, 0.02, 0, 0, r() < 0.15 ? 0.3 : 0); } } },
    bancada(p, M, r) { p.caixa(M.lata, 2.0, 0.05, 0.65, 0, 0.9, 0); p.caixa(M.escura, 1.94, 0.86, 0.58, 0, 0.44, -0.02); for (let i = 0; i < 4; i++) p.caixa(M.madeira, 0.45, 0.72, 0.02, -0.72 + 0.48 * i, 0.44, 0.28); for (let i = 0; i < 5; i++) { const x = -0.85 + 1.7 * r(); if (r() < 0.5) p.tubo(M.lata, 0.045, 0.045, 0.12, x, 0.985, (r() - 0.5) * 0.4); else p.caixa(M.ferro, 0.22, 0.03, 0.05, x, 0.94, (r() - 0.5) * 0.4, r() * 3); } },
    geladeira(p, M) { p.caixa(M.branco, 0.68, 1.75, 0.64, 0, 0.88, 0); p.caixa(M.branco, 0.66, 0.5, 0.04, 0, 1.47, 0.335); p.caixa(M.branco, 0.66, 1.14, 0.04, 0.05, 0.62, 0.36, 0.14); for (const y of [1.36, 0.95]) p.caixa(M.ferro, 0.03, 0.22, 0.03, -0.26, y, 0.38); p.poe(M.sangue, mancha(0.13), 0.1, 0.9, 0.387, 0.14); },
    fogao(p, M) { p.caixa(M.branco, 0.68, 0.86, 0.6, 0, 0.43, 0); p.caixa(M.vidro, 0.5, 0.36, 0.02, 0, 0.42, 0.31); for (const x of [-0.17, 0.17]) for (const z of [-0.14, 0.14]) p.tubo(M.ferro, 0.09, 0.09, 0.02, x, 0.87, z); p.tubo(M.lata, 0.12, 0.11, 0.16, 0.17, 0.96, -0.14); },
    pneus(p, M, r) { for (let i = 0; i < 4; i++) p.poe(M.borracha, new T.TorusGeometry(0.28, 0.11, 9, 20), 0.05 * (r() - 0.5), 0.11 + 0.2 * i, 0.05 * (r() - 0.5), 0, PI / 2, 0, 1); },
    caixote(p, M, r) { p.caixa(M.papelao, 0.66, 0.6, 0.66, 0, 0.3, 0, 0.05 * (r() - 0.5)); for (const x of [-0.3, 0.3]) for (const z of [-0.34, 0.34]) p.caixa(M.escura, 0.07, 0.62, 0.02, x, 0.31, z); if (r() < 0.6) p.caixa(M.papelao, 0.4, 0.3, 0.42, 0.04, 0.75, 0, r()); },
    motor(p, M) { p.caixa(M.queimado, 0.6, 0.42, 0.5, 0, 0.42, 0); p.caixa(M.ferro, 0.8, 0.1, 0.62, 0, 0.1, 0); for (let i = 0; i < 4; i++) p.tubo(M.ferro, 0.05, 0.05, 0.18, -0.2 + 0.13 * i, 0.7, 0.05); p.tubo(M.ferro, 0.14, 0.14, 0.08, 0.33, 0.44, 0, 0, 0, PI / 2); p.poe(M.sangue, mancha(0.4), 0.1, 0.03, 0.2, 0, -PI / 2); },
    comando(p, M) { p.caixa(M.madeira, 1.5, 0.05, 0.7, 0, 0.74, 0); for (const x of [-0.7, 0.7]) p.caixa(M.escura, 0.05, 0.72, 0.62, x, 0.36, 0); p.caixa(M.ferro, 0.62, 0.3, 0.32, -0.3, 0.92, -0.12); p.caixa(M.lata, 0.56, 0.22, 0.01, -0.3, 0.92, 0.045); for (let i = 0; i < 3; i++) p.tubo(M.borracha, 0.028, 0.028, 0.03, -0.46 + 0.14 * i, 0.87, 0.06, 0, PI / 2); p.tubo(M.ferro, 0.008, 0.008, 0.9, -0.55, 1.5, -0.2); p.caixa(M.papel, 0.5, 0.003, 0.36, 0.35, 0.768, 0.05, 0.2); p.tubo(M.lata, 0.045, 0.04, 0.1, 0.62, 0.815, -0.1); },
    radio(p, M) { p.caixa(M.escura, 1.2, 0.05, 0.6, 0, 0.72, 0); for (const x of [-0.55, 0.55]) p.caixa(M.escura, 0.05, 0.7, 0.54, x, 0.35, 0); p.caixa(M.ferro, 0.95, 0.44, 0.36, 0, 0.97, -0.06); p.caixa(M.lata, 0.9, 0.38, 0.01, 0, 0.97, 0.125); for (let i = 0; i < 4; i++) p.tubo(M.borracha, 0.035, 0.035, 0.04, -0.33 + 0.22 * i, 0.86, 0.14, 0, PI / 2); p.tubo(M.borracha, 0.02, 0.03, 0.2, 0.52, 0.85, 0.16); p.bola(M.ferro, 0.04, 0.52, 0.97, 0.16); },
    antena(p, M) { p.caixa(M.ferro, 0.9, 1.4, 0.44, 0, 0.7, 0); p.caixa(M.lata, 0.8, 0.6, 0.02, 0, 0.98, 0.225); for (let i = 0; i < 6; i++) p.tubo(M.borracha, 0.02, 0.02, 0.05, -0.3 + 0.12 * i, 0.8, 0.24, 0, PI / 2); p.tubo(M.ferro, 0.03, 0.03, 1.45, 0.3, 2.1, -0.1); p.tubo(M.ferro, 0.03, 0.03, 1.0, -0.2, 1.85, -0.1, 0, 0, 0.4); },
    quadro(p, M) { p.caixa(M.calcada, 0.9, 0.14, 0.45, 0, 0.07, 0); p.caixa(M.lata, 0.84, 1.45, 0.38, 0, 0.86, 0); p.caixa(M.ferro, 0.66, 1.1, 0.02, 0, 0.95, 0.2); for (let i = 0; i < 4; i++) p.caixa(M.borracha, 0.08, 0.14, 0.05, -0.22 + 0.15 * i, 1.15, 0.22); p.caixa(M.vermelho, 0.06, 0.3, 0.06, 0.1, 0.72, 0.24, 0, 0.5); },
    sirene(p, M) { p.caixa(M.calcada, 0.7, 0.3, 0.7, 0, 0.15, 0); p.tubo(M.ferro, 0.07, 0.09, 3.4, 0, 1.9, 0); p.caixa(M.vermelho, 0.34, 0.46, 0.14, 0, 1.15, 0.12); p.tubo(M.branco, 0.06, 0.06, 0.05, 0, 1.15, 0.21, 0, PI / 2); for (const s of [0, 1, 2, 3]) p.tubo(M.lata, 0.26, 0.07, 0.42, 0.3 * sin(s * PI / 2), 3.5, 0.3 * cos(s * PI / 2), s * PI / 2, PI / 2); },
    banco(p, M) { for (const x of [-0.7, 0.7]) p.caixa(M.calcada, 0.12, 0.42, 0.44, x, 0.21, 0); for (const z of [-0.15, 0, 0.15]) p.caixa(M.madeira, 1.7, 0.05, 0.12, 0, 0.45, z); p.caixa(M.madeira, 1.7, 0.3, 0.05, 0, 0.75, -0.22, 0, -0.15); },
    fonte(p, M) { p.tubo(M.calcada, 1.3, 1.36, 0.5, 0, 0.25, 0, 0, 0, 0, 12); p.tubo(M.vidro, 1.12, 1.12, 0.02, 0, 0.5, 0, 0, 0, 0, 24); p.tubo(M.casamata, 0.16, 0.24, 1.5, 0, 0.9, 0); p.tubo(M.casamata, 0.55, 0.2, 0.16, 0, 1.55, 0, 0, 0, 0, 20); },
    barreira(p, M, r) { for (const x of [-0.85, 0.85]) { p.caixa(M.madeira, 0.09, 1.1, 0.09, x, 0.52, -0.12, 0, 0.24); p.caixa(M.madeira, 0.09, 1.1, 0.09, x, 0.52, 0.12, 0, -0.24); } for (const y of [0.5, 0.86]) p.caixa(M.tabuas, 2.2, 0.2, 0.05, 0, y, 0.09 - y * 0.05, 0, 0, 0.04 * (r() - 0.5)); for (let i = 0; i < 9; i++) p.poe(M.ferro, new T.TorusGeometry(0.13, 0.006, 4, 12), -1 + 0.25 * i, 1.08, 0, 0.9, 0.4, 0, 1); },
    poste(p, M) { p.tubo(M.ferro, 0.05, 0.1, 5.0, 0, 2.5, 0); p.tubo(M.ferro, 0.14, 0.16, 0.5, 0, 0.25, 0); },
    // Um carro queimado, sem vidros, com as rodas no chão. O furgão é o mesmo, mais alto e fechado atrás.
    carro(p, M, r, furgao) {
      const L = furgao ? 1.96 : 1.84, C = furgao ? 4.7 : 4.1, corpo = new T.Shape(), a = furgao ? 1.02 : 0.86;
      [[-C / 2, 0.3], [-C / 2 + 0.04, 0.72], [-C / 2 + 0.9, a], [C / 2 - 0.1, a], [C / 2, 0.5], [C / 2, 0.3]].forEach(([x, y], i) => i ? corpo.lineTo(x, y) : corpo.moveTo(x, y));
      const g = new T.ExtrudeGeometry(corpo, { depth: L - 0.1, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }); g.translate(0, 0, -(L - 0.1) / 2); g.rotateY(-PI / 2);
      p.poe(M.queimado, g, 0, 0, 0, 0, 0, 0, 1.8);
      const topo = furgao ? 2.05 : 1.42, z1 = -C / 2 + (furgao ? 0.8 : 1.25), z2 = C / 2 - (furgao ? 0.08 : 0.7);
      p.caixa(M.queimado, L - 0.3, 0.06, z2 - z1 - (furgao ? 0.4 : 0.9), 0, topo, (z1 + z2) / 2 + (furgao ? 0.2 : 0.15));
      for (const s of [-1, 1]) { for (const [z, i] of [[z1 + 0.2, 0.5], [z2 - 0.12, furgao ? 0 : -0.5]]) p.caixa(M.queimado, 0.07, (topo - a) * (i ? 1.18 : 1.02), 0.08, s * (L / 2 - 0.13), (topo + a) / 2, z, 0, i); if (!furgao) p.caixa(M.queimado, 0.07, topo - a, 0.09, s * (L / 2 - 0.13), (topo + a) / 2, 0.35); else p.caixa(M.queimado, 0.06, topo - a, z2 - z1 - 1.5, s * (L / 2 - 0.12), (topo + a) / 2, z2 - (z2 - z1 - 1.5) / 2); }
      if (furgao) p.caixa(M.queimado, L - 0.24, topo - a, 0.06, 0, (topo + a) / 2, z2);
      p.caixa(M.borracha, L - 0.2, 0.3, 1.7, 0, a - 0.02, 0.1);                                      // (o buraco escuro de dentro)
      for (const x of [-0.45, 0.45]) p.caixa(M.ferro, 0.42, 0.55, 0.12, x, a + 0.3, 0.1, 0, 0.2);    // os encostos, só na armação
      for (const s of [-1, 1]) for (const z of [-C * 0.31, C * 0.31]) { p.tubo(M.borracha, 0.3, 0.3, 0.2, s * (L / 2 - 0.08), 0.28, z, 0, 0, PI / 2, 18); p.tubo(M.queimado, 0.18, 0.18, 0.22, s * (L / 2 - 0.07), 0.28, z, 0, 0, PI / 2, 12); }
      p.poe(M.sangue, mancha(1.5), 0.2, 0.012, 0.3, 0, -PI / 2);
    },
    furgao(p, M, r) { DESENHOS.carro(p, M, r, true); },
    // As coisas do lado de fora das casas: dizem o que há dentro.
    ambulancia(p, M) {
      const B = M.tinta; p.caixa(B, 1.9, 1.75, 3.3, 0, 1.32, 0.7); p.caixa(B, 1.84, 0.72, 1.35, 0, 0.8, -1.65); p.caixa(B, 1.8, 0.75, 0.5, 0, 1.45, -1.0, 0, 0.45); p.caixa(M.vidro, 1.6, 0.6, 0.04, 0, 1.47, -1.3, 0, 0.5);
      for (const s of [-1, 1]) { p.caixa(M.tintaVermelha, 0.02, 0.16, 4.6, s * 0.955, 0.85, 0.02); p.caixa(M.tintaVermelha, 0.02, 0.7, 0.22, s * 0.96, 1.6, 0.8); p.caixa(M.tintaVermelha, 0.02, 0.22, 0.7, s * 0.96, 1.6, 0.8); p.caixa(M.vidro, 0.03, 0.42, 0.6, s * 0.94, 1.55, -0.85); for (const z of [-1.5, 1.5]) p.tubo(M.borracha, 0.36, 0.36, 0.22, s * 0.86, 0.36, z, 0, 0, PI / 2, 18); p.caixa(M.tintaVermelha, 0.45, 0.14, 0.22, s * 0.4, 2.27, -0.6); p.caixa(M.lata, 0.3, 0.16, 0.03, s * 0.6, 0.75, -2.335); }
      p.caixa(M.ferro, 1.2, 0.06, 0.26, 0, 2.2, -0.6);
    },
    conserto(p, M) {
      const A = M.tintaAzul, topo = 1.55; for (const s of [-1, 1]) for (const z of [-1.25, 1.25]) p.tubo(M.ferro, 0.05, 0.16, 0.42, s * 0.7, 0.21, z, 0, 0, 0, 4);   // em cima de cavaletes, sem as rodas da frente
      p.caixa(A, 1.8, 0.5, 4.1, 0, 0.68, 0); p.caixa(A, 1.6, 0.06, 1.5, 0, topo, 0.45); for (const s of [-1, 1]) { for (const [z, i] of [[-0.42, 0.5], [1.28, -0.4]]) p.caixa(A, 0.07, 0.7, 0.08, s * 0.76, 1.25, z, 0, i); p.tubo(M.borracha, 0.31, 0.31, 0.2, s * 0.84, 0.5, 1.25, 0, 0, PI / 2, 18); p.tubo(M.queimado, 0.13, 0.13, 0.22, s * 0.84, 0.55, -1.25, 0, 0, PI / 2, 12); }
      p.caixa(M.borracha, 1.5, 0.04, 1.1, 0, 0.945, -1.35); p.caixa(M.ferro, 0.8, 0.22, 0.6, 0, 1.0, -1.35); for (let i = 0; i < 4; i++) p.tubo(M.lata, 0.05, 0.05, 0.1, -0.24 + 0.16 * i, 1.15, -1.35);
      p.caixa(A, 1.6, 0.05, 1.2, 0, 1.42, -1.05, 0, -0.95); p.tubo(M.ferro, 0.012, 0.012, 0.75, 0.6, 1.25, -1.45, 0, 0.3); p.caixa(M.vermelho, 0.6, 0.3, 0.3, 0.5, 0.16, -1.9);   // o capô aberto e a caixa de ferramentas
    },
    cadeira(p, M) { p.caixa(M.borracha, 0.46, 0.05, 0.46, 0, 0.5, 0); p.caixa(M.borracha, 0.46, 0.5, 0.05, 0, 0.77, -0.24, 0, -0.12); for (const s of [-1, 1]) { p.poe(M.borracha, new T.TorusGeometry(0.29, 0.022, 6, 24), s * 0.29, 0.31, -0.08, PI / 2); for (let i = 0; i < 4; i++) p.tubo(M.lata, 0.006, 0.006, 0.56, s * 0.29, 0.31, -0.08, 0, i * PI / 4, 0, 4); p.poe(M.borracha, new T.TorusGeometry(0.08, 0.02, 6, 14), s * 0.22, 0.1, 0.36, PI / 2); p.caixa(M.lata, 0.04, 0.03, 0.44, s * 0.25, 0.72, 0); p.tubo(M.lata, 0.012, 0.012, 0.3, s * 0.24, 1.05, -0.34, 0, PI / 2); } },
    caixas(p, M, r) { for (const [x, y, l] of [[-0.22, 0.17, 0.42], [0.24, 0.17, 0.42], [0, 0.5, 0.4]]) { p.caixa(M.tinta, l, 0.33, 0.4, x, y, 0, 0.1 * (r() - 0.5)); p.caixa(M.tintaVermelha, 0.06, 0.2, 0.01, x, y, 0.225); p.caixa(M.tintaVermelha, 0.2, 0.06, 0.01, x, y, 0.225); } },
    tambores(p, M) { for (const [x, m] of [[-0.3, M.vermelho], [0.3, M.azul]]) { p.tubo(m, 0.28, 0.28, 0.88, x, 0.44, 0, 0, 0, 0, 20); for (const y of [0.3, 0.6]) p.poe(m, new T.TorusGeometry(0.285, 0.015, 6, 22), x, y, 0, 0, PI / 2); } p.poe(M.sangue, mancha(0.6), 0.1, 0.03, 0.2, 0, -PI / 2); },
    parabolica(p, M) { p.tubo(M.ferro, 0.06, 0.09, 1.0, 0, 0.5, -0.2); p.poe(M.tinta, new T.SphereGeometry(1.0, 24, 10, 0, 2 * PI, 0, 0.8).scale(1, -1, 1).translate(0, 1.0, 0), 0, 1.35, 0.0, 0, 0.85, 0, 1); p.poe(M.tinta, new T.SphereGeometry(1.01, 24, 10, 0, 2 * PI, 0, 0.8).translate(0, -1, 0).rotateX(PI), 0, 1.35, 0.0, 0, 0.85, 0, 1); p.tubo(M.ferro, 0.015, 0.015, 0.75, 0, 1.6, 0.3, 0, 0.85); p.bola(M.tintaVermelha, 0.05, 0, 1.85, 0.58); p.tubo(M.borracha, 0.012, 0.012, 1.1, 0.1, 0.03, -0.3, 0, PI / 2); },
    mantimentos(p, M, r) { for (const x of [-0.32, 0.32]) { p.caixa(M.papelao, 0.6, 0.34, 0.6, x, 0.17, 0); for (let i = 0; i < 8; i++) { const a = -0.2 + 0.13 * (i % 4), b = i < 4 ? -0.13 : 0.13; if (x < 0) p.tubo([M.lata, M.vermelho, M.azul][i % 3], 0.058, 0.058, 0.15, x + a, 0.41, b); else if (i % 2) p.bola([M.vermelho, M.cobertor][i >> 2], 0.085, x + a, 0.4, b); } } p.caixa(M.pano, 0.42, 0.24, 0.3, 0.1, 0.12, 0.42, 0.2); },
    // O que sobrou de uma casa: as paredes quebradas, com os vãos das janelas, as vigas caídas e o entulho.
    ruina(p, M, r) {
      const parede = (x, z, comp, giro) => { let d = -comp / 2; while (d < comp / 2 - 0.05) { const l = min(0.55 + 0.6 * r(), comp / 2 - d), borda = 1 - abs(d + l / 2) / (comp / 2), a = 1.3 + 2.0 * r() * (1.1 - borda * 0.6); const c = giro ? [x, z + d + l / 2] : [x + d + l / 2, z]; p.caixa(M.pedra, giro ? 0.28 : l, a, giro ? l : 0.28, c[0], a / 2, c[1]); d += l; } };
      parede(0, 3.35, 8, 0); parede(0, -3.35, 8, 0); parede(3.85, 0, 6.6, 1); parede(-3.85, 0, 6.6, 1);
      for (let i = 0; i < 7; i++) p.caixa(M.escura, 0.16, 0.2, 3.5 + 3 * r(), (r() - 0.5) * 5, 0.8 + 0.9 * r(), (r() - 0.5) * 3, r() * 6, 0.3 + 0.4 * r());
      for (let i = 0; i < 46; i++) { const t = 0.15 + 0.5 * r() * r(); p.caixa(r() < 0.7 ? M.pedra : M.telha, t * 1.4, t, t, (r() - 0.5) * 7.4, t / 2 + 0.25 * r(), (r() - 0.5) * 6.4, r() * 6, r() * 0.6, r() * 0.6); }
    },
  };
  // As coisas das tarefas que se pegam: no chão, uns 40 cm.
  const COISAS = {
    remedios(p, M) { p.caixa(M.branco, 0.52, 0.36, 0.38, 0, 0.18, 0); for (const z of [-0.196, 0.196]) for (const [l, a] of [[0.07, 0.22], [0.22, 0.07]]) p.caixa(M.cruz, l, a, 0.01, 0, 0.18, z); },
    vacina(p, M) { p.caixa(M.azul, 0.46, 0.32, 0.34, 0, 0.16, 0); p.caixa(M.branco, 0.5, 0.08, 0.38, 0, 0.36, 0); for (const [l, a] of [[0.05, 0.16], [0.16, 0.05]]) p.caixa(M.branco, l, a, 0.01, 0, 0.17, 0.176); p.tubo(M.ferro, 0.012, 0.012, 0.36, 0, 0.44, 0, 0, 0, PI / 2); },
    bateria(p, M) { p.caixa(M.borracha, 0.44, 0.3, 0.28, 0, 0.15, 0); p.caixa(M.vermelho, 0.46, 0.05, 0.3, 0, 0.31, 0); p.tubo(M.lata, 0.025, 0.025, 0.06, -0.14, 0.36, 0.05); p.tubo(M.vermelho, 0.03, 0.03, 0.06, 0.14, 0.36, 0.05); },
    mapa(p, M) { p.caixa(M.papelao, 0.55, 0.42, 0.45, 0, 0.21, 0); p.caixa(M.papel, 0.62, 0.006, 0.42, 0, 0.426, 0, 0.12); for (const [x, z, l, f] of [[0, 0, 0.5, 0.012], [0.05, 0.08, 0.4, 0.012], [-0.1, -0.02, 0.012, 0.36], [0.14, 0, 0.012, 0.34]]) p.caixa(M.vermelho, l, 0.002, f, x, 0.431, z, 0.12); },
    gasolina(p, M) { p.caixa(M.vermelho, 0.38, 0.46, 0.2, 0, 0.23, 0); p.tubo(M.vermelho, 0.03, 0.035, 0.12, 0.13, 0.51, 0, 0, 0, -0.5); p.caixa(M.ferro, 0.18, 0.03, 0.04, -0.05, 0.52, 0); for (const x of [-0.12, 0]) p.caixa(M.ferro, 0.03, 0.06, 0.04, x, 0.49, 0); },
    comida(p, M) { p.caixa(M.papelao, 0.56, 0.3, 0.42, 0, 0.15, 0); for (let i = 0; i < 5; i++) p.tubo(i % 2 ? M.lata : M.vermelho, 0.055, 0.055, 0.14, -0.2 + 0.1 * i, 0.36, i % 2 ? 0.08 : -0.07); p.caixa(M.cobertor, 0.14, 0.2, 0.08, 0.17, 0.4, 0.1, 0.4); },
    ferramentas(p, M) { p.caixa(M.vermelho, 0.56, 0.24, 0.28, 0, 0.12, 0); p.caixa(M.vermelho, 0.54, 0.09, 0.22, 0, 0.28, 0); p.tubo(M.ferro, 0.014, 0.014, 0.34, 0, 0.4, 0, 0, 0, PI / 2); for (const x of [-0.16, 0.16]) p.caixa(M.ferro, 0.02, 0.09, 0.02, x, 0.36, 0); },
  };

  function erguer(P, grupo, kit) {
    const M = materiais(kit), portas = [], focos = [], itens = new Map(), feitos = {}, raiz = new T.Group();
    grupo.add(raiz);
    const novo = (pai, mat, geo, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = true; m.castShadow = !mat.isMeshBasicMaterial; pai.add(m); return m; };
    const placa = (pai, texto, l, a, x, y, z, ry) => { const m = novo(pai, kit.letreiro(texto, floor(a * 300 * l / a), floor(a * 300)), new T.PlaneGeometry(l, a), x, y, z); m.rotation.y = ry || 0; m.castShadow = false; return m; };
    // Uma luz: um bulbo, o brilho em volta dele e um lugar em que uma das três luzes de verdade pode ficar (só as mais perto do robô acendem: ver passo).
    function lampadaEm(pai, casa, piso, x, y, z, o) {
      const cor = o.cor || 0xffc684, mat = kit.luminoso({ color: cor }), bulbo = novo(pai, mat, new T.SphereGeometry(o.raio || 0.06, 12, 8), x, y, z), halo = kit.halo(pai, cor, o.halo || 1.1, x, y, z), f = { casa, piso, bulbo, cor, forca: o.forca, alcance: o.alcance || 9, liga(sim) { f.ligada = sim; mat.color.set(sim ? cor : 0x2a2d31); if (halo) halo.material.opacity = sim ? o.brilho || 0.6 : 0; } };
      f.liga(o.ligada !== false);
      focos.push(f);
      return f;
    }
    for (const c of P.casas.concat(P.rua || [])) {
      const g = new T.Group(), p = pilha(), r = dado(c.tipo.length * 131 + 7), cores = M[c.tipo] || M.abrigo, casa = c.tipo === 'rua' ? null : c;
      g.position.set(c.em.cx, 0, c.em.cz); g.rotation.y = c.em.giro * PI / 2; raiz.add(g);
      for (const w of c.paredes) {
        const mat = w.cor === 'casamata' ? M.casamata : cores.dentro;
        if (w.cor !== 'fora') { p.caixa(mat, w.l, w.y2 - w.y1, w.p, w.x, (w.y1 + w.y2) / 2, w.z); continue; }
        // (a parede de fora tem duas cores: a de dentro da casa e a da fachada)
        const s = w.eixo === 'x' ? Math.sign(w.z) : Math.sign(w.x), dx = w.eixo === 'x' ? 0 : s * w.l / 4, dz = w.eixo === 'x' ? s * w.p / 4 : 0, l = w.eixo === 'x' ? w.l : w.l / 2, f = w.eixo === 'x' ? w.p / 2 : w.p;
        p.caixa(cores.dentro, l, w.y2 - w.y1, f, w.x - dx, (w.y1 + w.y2) / 2, w.z - dz); p.caixa(cores.fora, l, w.y2 - w.y1, f, w.x + dx, (w.y1 + w.y2) / 2, w.z + dz);
      }
      for (const m of c.moveis) { p.em(m.x, m.piso * ALTO + (c.tipo === 'rua' ? 0 : 0.02), m.z, m.giro * PI / 2); DESENHOS[m.tipo](p, M, r); }
      p.em();
      if (c.tipo === 'abrigo') enfeitarAbrigo(g, p, c, r); else if (c.tipo === 'rua') enfeitarRua(g, p, c, r); else enfeitarCasa(g, p, c, r, cores);
      // as portas: uma folha de cada, que gira na dobradiça, para dentro
      for (const o of c.portas) {
        const abre = new T.Group(), alta = c.tipo === 'abrigo' ? 2.16 : 2.4, q = pilha(), ferro = c.tipo === 'abrigo';
        abre.position.set(o.local.x - VAO / 2, 0.02, o.local.z);
        q.caixa(ferro ? M.ferro : M.escura, VAO - 0.03, alta, 0.07, VAO / 2, alta / 2, 0);
        if (ferro) { for (const z of [-0.05, 0.05]) { for (const y of [0.3, 1.1, 1.9]) q.caixa(M.ferro, VAO - 0.12, 0.1, 0.03, VAO / 2, y, z); q.tubo(M.lata, 0.12, 0.12, 0.03, VAO - 0.26, 1.08, z * 1.5, 0, PI / 2, 0, 20); q.caixa(M.lata, 0.26, 0.035, 0.03, VAO - 0.26, 1.08, z * 1.9, 0, 0, 0.6); } }
        else for (const z of [-0.04, 0.04]) { for (const [y, a] of [[0.55, 0.75], [1.65, 1.1]]) for (const x of [0.38, 1.0]) q.caixa(M.madeira, 0.5, a, 0.02, x, y, z); q.bola(M.lata, 0.035, VAO - 0.12, 1.05, z * 1.9); }
        q.fechar(abre); g.add(abre);
        portas.push({ o, abre, f: 0 });
      }
      p.fechar(g);
    }

    function enfeitarAbrigo(g, p, c, r) {
      const Z = 2.75;
      p.caixa(M.casamata, 7.6, 0.28, 6.2, 0, 2.74, 0); p.caixa(M.chapa, 7.1, 0.06, 5.7, 0, -0.01, 0); p.caixa(M.teto, 6.8, 0.03, 5.3, 0, 2.59, 0);
      for (const x of [-3.5, 3.5]) p.caixa(M.casamata, 0.45, 2.6, 0.45, x, 1.3, Z + 0.05);
      for (const s of [-1, 1]) p.caixa(M.casamata, 0.2, 2.3, 0.42, s * (VAO / 2 + 0.1), 1.15, Z + 0.02); p.caixa(M.casamata, VAO + 0.4, 0.26, 0.44, 0, 2.32, Z + 0.02);
      const fresta = kit.material('metal', 0x1a1f25, { roughness: 0.35, emissive: new T.Color(0xffb45e), emissiveIntensity: 0 }).clone(); fresta.map = null;
      for (const x of [-2.2, 2.2]) for (const z of [Z + 0.17, Z - 0.17]) { novo(g, fresta, new T.BoxGeometry(1.15, 0.34, 0.03), x, 1.7, z); for (const y of [1.48, 1.92]) p.caixa(M.casamata, 1.4, 0.1, 0.1, x, y, z); for (let i = -2; i <= 2; i++) p.tubo(M.ferro, 0.014, 0.014, 0.4, x + i * 0.22, 1.7, z + Math.sign(z - Z) * 0.03, 0, 0, 0, 6); }
      placa(g, 'ABRIGO', 1.7, 0.42, 0, 2.72, Z + 0.37);
      const saco = (() => { const s = new T.SphereGeometry(1, 14, 10), q = s.attributes.position; for (let i = 0; i < q.count; i++) { const f = v => Math.sign(v) * abs(v) ** 0.55; q.setXYZ(i, f(q.getX(i)) * 0.36, f(q.getY(i)) * 0.125, f(q.getZ(i)) * 0.19); } s.computeVertexNormals(); return s; })();
      for (const lado of [-1, 1]) for (let f = 0; f < 3; f++) for (let i = 0; i < 3 - (f > 1 ? 1 : 0); i++) p.poe(M.pano, saco.clone(), lado * (1.45 + 0.68 * i + (f % 2 ? 0.33 : 0)), 0.12 + 0.205 * f, Z + 0.42, (r() - 0.5) * 0.16, (r() - 0.5) * 0.1, (r() - 0.5) * 0.08, 0.8);
      p.tubo(M.ferro, 0.016, 0.03, 2.8, -2.6, 4.2, -1.2, 0, 0, 0, 7); for (let i = 0; i < 4; i++) p.tubo(M.ferro, 0.008, 0.008, 0.9 - 0.16 * i, -2.6, 4.7 + 0.24 * i, -1.2, 0, 0, PI / 2, 5);
      const farol = lampadaEm(g, 'enfeite', 0, -2.6, 5.62, -1.2, { cor: 0xff4d3d, raio: 0.045, halo: 0.8, forca: 0 }); farol.semLuz = true;
      // dentro: o mapa na parede, as prateleiras com mantimentos, a cama do ferido, a mesa do rádio, um fogareiro, roupa no varal e desenhos de criança
      const parede = -Z + 0.17;
      p.caixa(M.papelao, 1.5, 0.9, 0.03, 0.4, 1.75, parede); p.caixa(M.papel, 1.36, 0.78, 0.005, 0.4, 1.75, parede + 0.02); for (let i = 0; i < 6; i++) p.caixa(M.vermelho, 0.012 + 0.5 * (i % 2), 0.012 + 0.4 * ((i + 1) % 2), 0.004, 0.4 + (r() - 0.5) * 0.7, 1.75 + (r() - 0.5) * 0.35, parede + 0.025); for (let i = 0; i < 5; i++) p.bola(M.cruz, 0.016, -0.1 + r(), 1.5 + 0.5 * r(), parede + 0.03);
      for (const y of [1.25, 1.7]) { p.caixa(M.madeira, 1.5, 0.04, 0.24, -2.45, y, parede + 0.1); for (let i = 0; i < 9; i++) { const x = -3.1 + 0.155 * i; if (r() < 0.55) p.tubo([M.lata, M.vermelho, M.branco][i % 3], 0.05, 0.05, 0.13, x, y + 0.085, parede + 0.1); else p.caixa([M.papelao, M.branco, M.azul][i % 3], 0.1, 0.17, 0.12, x, y + 0.105, parede + 0.1); } }
      for (let i = 0; i < 4; i++) { p.caixa(M.papel, 0.2, 0.27, 0.003, 3.27, 1.45 + 0.1 * r(), 1.95 + 0.28 * i - 0.3, PI / 2, 0, 0.14 * (r() - 0.5)); }
      p.tubo(M.papelao, 0.006, 0.006, 3.4, 1.0, 2.25, 0.1, 0, 0, PI / 2, 5); for (const [x, m] of [[0.1, M.cobertor], [0.75, M.pano], [1.5, M.sofa]]) p.caixa(m, 0.42, 0.55, 0.015, x, 1.96, 0.1, 0, 0.05);
      p.caixa(M.cobertor, 0.62, 0.16, 1.15, -2.8, 0.83, -1.2); p.bola(M.pano, 0.13, -2.8, 0.88, -2.05);             // o ferido, coberto, de cabeça enfaixada
      p.caixa(M.branco, 0.5, 0.36, 0.03, -3.27, 1.7, -0.4, PI / 2); for (const [l, a] of [[0.07, 0.24], [0.24, 0.07]]) p.caixa(M.cruz, l, a, 0.01, -3.25, 1.7, -0.4, PI / 2);
      p.caixa(M.escura, 0.4, 0.04, 0.4, 0.45, 0.46, -1.3); for (const x of [-0.16, 0.16]) for (const z of [-0.16, 0.16]) p.caixa(M.escura, 0.04, 0.45, 0.04, 0.45 + x, 0.23, -1.3 + z);
      p.tubo(M.ferro, 0.16, 0.18, 0.2, 1.7, 0.12, -2.25); p.tubo(M.lata, 0.12, 0.12, 0.14, 1.7, 0.3, -2.25); for (let i = 0; i < 3; i++) p.tubo(M.azul, 0.16, 0.16, 0.42, -0.95, 0.23, -2.25 + 0.36 * i + 0.02);
      p.caixa(M.papel, 0.21, 0.004, 0.3, 0.6, 0.03, 0.8, 0.6); p.poe(M.sangue, mancha(0.3), -2.1, 0.024, -0.6, 0, -PI / 2);
      for (const [x, z] of [[1.0, 0.2], [-2.4, -0.6]]) p.tubo(M.borracha, 0.006, 0.006, 0.3, x, 2.45, z, 0, 0, 0, 5);
      const luzes = [lampadaEm(g, c, 0, 1.0, 2.28, 0.2, { forca: 9, alcance: 9, halo: 1.0 }), lampadaEm(g, c, 0, -2.4, 2.28, -0.6, { forca: 5, alcance: 6, halo: 0.8 }), lampadaEm(g, null, 0, 0, 2.5, Z + 0.62, { forca: 13, alcance: 14, halo: 1.0 })];
      const vela = lampadaEm(g, c, 0, 0.95, 0.86, -2.1, { cor: 0xff9a45, forca: 2.6, alcance: 5, halo: 0.5, raio: 0.02 }); vela.treme = true; p.tubo(M.branco, 0.03, 0.03, 0.09, 0.95, 0.81, -2.1);
      feitos.abrigo = ligada => { fresta.emissiveIntensity = ligada ? 1.1 : 0; for (const l of luzes) l.liga(ligada); };
    }

    function enfeitarCasa(g, p, c, r, cores) {
      const E = [0.05, 1.42, -2.6, 1.4], Y = ALTO, laje = (mat, y1, y2, l, f) => { const X = l / 2, Z = f / 2, cx = (a, b, z1, z2) => p.caixa(mat, b - a, y2 - y1, z2 - z1, (a + b) / 2, (y1 + y2) / 2, (z1 + z2) / 2); cx(-X, E[0], -Z, Z); cx(E[1], X, -Z, Z); cx(E[0], E[1], -Z, E[2]); cx(E[0], E[1], E[3], Z); };
      p.caixa(M.tabuas, 9.9, 0.1, 8.9, 0, -0.03, 0); laje(M.teto, Y - 0.2, Y - 0.03, 10, 9); laje(M.tabuas, Y - 0.03, Y + 0.02, 9.8, 8.8); p.caixa(M.teto, 10, 0.18, 9, 0, 2 * Y - 0.11, 0);
      p.caixa(M.calcada, 10.3, 0.3, 9.3, 0, -0.14, 0); p.caixa(M.calcada, 2.2, 0.06, 1.1, 0, 0.0, 5.05);
      // o telhado, de duas águas, e as duas empenas
      const sobe = 1.9, meio = 5.1, comp = hypot(meio, sobe), incl = Math.atan2(sobe, meio), y0 = 2 * Y - 0.05;
      for (const s of [-1, 1]) p.caixa(M.telha, 10.9, 0.1, comp + 0.1, 0, y0 + sobe / 2, s * meio / 2, 0, s * incl, 0, 1.6);
      for (const x of [-4.98, 4.78]) { const t = new T.Shape(); t.moveTo(-4.5, 0); t.lineTo(4.5, 0); t.lineTo(0, sobe * 4.5 / meio); p.poe(cores.fora, new T.ExtrudeGeometry(t, { depth: 0.2, bevelEnabled: false }), x, y0, 0, PI / 2, 0, 0, 2.2); }
      p.caixa(M.pedra, 0.6, 1.9, 0.6, 3, y0 + 1.7, -1.6);
      // a escada, com as paredes dela embaixo e o corrimão em cima
      const N = 14; for (let i = 0; i < N; i++) { const z = 1.4 - 4 / N * (i + 0.5), y = Y / N * (i + 1); p.caixa(M.madeira, 1.36, 0.05, 4 / N + 0.03, 0.735, y - 0.025, z); p.caixa(M.escura, 1.36, Y / N, 0.03, 0.735, y - Y / N / 2, z + 2 / N); }
      p.caixa(cores.dentro, 0.1, Y - 0.2, 4.0, 0, (Y - 0.2) / 2, -0.6); p.caixa(cores.dentro, 1.47, Y - 0.2, 0.1, 0.685, (Y - 0.2) / 2, -2.6);
      p.caixa(M.escura, 0.07, 0.06, 4.0, 0, Y + 0.97, -0.6); p.caixa(M.escura, 1.45, 0.06, 0.07, 0.7, Y + 0.97, 1.4); for (let i = 0; i <= 16; i++) p.caixa(M.escura, 0.035, 0.95, 0.035, 0, Y + 0.48, 1.4 - 0.25 * i); for (let i = 1; i < 6; i++) p.caixa(M.escura, 0.035, 0.95, 0.035, 0.26 * i, Y + 0.48, 1.4);
      // as janelas: por fora e por dentro, algumas pregadas com tábuas
      for (const piso of [0, 1]) for (const [x, z, ry] of [[-3.2, 4.5, 0], [3.2, 4.5, 0], ...(piso ? [[0, 4.5, 0]] : []), [-3.2, -4.5, PI], [3.2, -4.5, PI], [5, 2.2, PI / 2], [5, -2.2, PI / 2], [-5, 2.2, -PI / 2], [-5, -2.2, -PI / 2]]) {
        const y = piso * Y + 1.55, n = [sin(ry), cos(ry)], pregada = r() < 0.62, tortas = [r(), r(), r()];
        for (const s of [1, -1]) {
          const d = s > 0 ? 0.02 : -0.225, a = ry + (s > 0 ? 0 : PI), em = (dl, e) => [x + n[0] * (d + s * e) + cos(ry) * dl, z + n[1] * (d + s * e) - sin(ry) * dl];
          let q = em(0, 0); p.plano(M.janela, 1.2, 1.2, q[0], y, q[1], a);
          for (const v of [-0.65, 0.65]) { p.caixa(M.escura, 1.42, 0.1, 0.07, q[0], y + v, q[1], a); const w = em(v, 0); p.caixa(M.escura, 0.1, 1.3, 0.07, w[0], y, w[1], a); }
          if (pregada) tortas.forEach((t, i) => { const w = em(0, 0.05 + 0.02 * i); p.caixa(M.tabuasVelhas, 1.62, 0.2, 0.03, w[0], y - 0.4 + 0.4 * i, w[1], a, 0, (t - 0.5) * 0.4 * s); });
        }
      }
      // a fachada: o batente, o letreiro do que ali funcionava e uma luz fraca em cima da porta
      for (const s of [-1, 1]) p.caixa(M.escura, 0.12, 2.5, 0.3, s * (VAO / 2 + 0.06), 1.25, 4.42); p.caixa(M.escura, VAO + 0.34, 0.14, 0.32, 0, 2.52, 4.42);
      letreiroVelho(p, c.tipo);
      const varanda = lampadaEm(g, null, 0, 0, 2.62, 4.75, { cor: 0xffa04a, forca: 2.4, alcance: 7, halo: 0.6, raio: 0.04, brilho: 0.4 }); varanda.treme = true;
      // dentro: papéis e cacos no chão, manchas, quadros tortos e, em alguns cômodos, um lampião que alguém deixou
      for (const piso of [0, 1]) {
        const y = piso * Y + 0.022;
        for (let i = 0; i < 26; i++) { const x = (r() - 0.5) * 9, z = (r() - 0.5) * 8; if (x > -0.2 && x < 1.6 && z > -2.8 && z < 1.6) continue; if (r() < 0.6) p.caixa(M.papel, 0.15 + 0.1 * r(), 0.003, 0.2 + 0.1 * r(), x, y + 0.004 + 0.002 * r(), z, r() * 6); else p.caixa(M.teto, 0.1 + 0.14 * r(), 0.05, 0.08 + 0.1 * r(), x, y + 0.02, z, r() * 6, 0.2); }
        for (const [x, z] of [[-0.7, 3.2 - 5 * r()], [-3 - r(), 1.5 + 2 * r()], [3 + r(), -1.5 - r()]]) for (let i = 0; i < 5; i++) p.poe(M.sangue, mancha(i ? 0.05 + 0.1 * r() : 0.28 + 0.25 * r()), x + (i ? (r() - 0.5) * 1.1 : 0), y + 0.003 + 0.001 * i, z + (i ? (r() - 0.5) * 1.1 : 0), 0, -PI / 2);
        for (const [x, z, ry] of [[-1.6, 0.9, -PI / 2], [1.6, 0.9, PI / 2], [-1.4, -0.6, PI / 2]]) { const n = [sin(ry), cos(ry)]; p.caixa(M.escura, 0.62, 0.46, 0.04, x + n[0] * 0.02, piso * Y + 1.7, z + n[1] * 0.02, ry, 0, (r() - 0.5) * 0.4); }
        for (const [x, z] of piso ? [[-0.75, -3.6], [-2.2, 1.2], [2.3, 1.1]] : [[-1.15, 1.6], [-2.2, -1.2], [2.3, 1.2]]) { p.tubo(M.ferro, 0.07, 0.08, 0.05, x, y + 0.03, z); p.tubo(M.ferro, 0.06, 0.06, 0.03, x, y + 0.24, z); for (const s of [0, 1, 2]) p.tubo(M.ferro, 0.005, 0.005, 0.2, x + 0.055 * sin(s * 2.1), y + 0.14, z + 0.055 * cos(s * 2.1), 0, 0, 0, 5); const l = lampadaEm(g, c, piso, x, y + 0.13, z, { cor: 0xff9a45, forca: 3.4, alcance: 6.5, halo: 0.7, raio: 0.03, brilho: 0.45 }); l.treme = true; }
      }
      if (c.tipo === 'radialista') { p.tubo(M.ferro, 0.03, 0.05, 5.5, -3.6, y0 + 3.2, 0, 0, 0, 0, 8); for (let i = 0; i < 6; i++) p.tubo(M.ferro, 0.012, 0.012, 1.7 - 0.2 * i, -3.6, y0 + 3.6 + 0.4 * i, 0, 0, 0, PI / 2, 5); const f = lampadaEm(g, 'enfeite', 0, -3.6, y0 + 6.0, 0, { cor: 0xff4d3d, raio: 0.06, halo: 1.6, forca: 0, ligada: false }); f.semLuz = true; feitos.antena = () => f.liga(true); }
    }

    // O letreiro do que a casa era, quando a cidade funcionava: uma chapa pintada à mão, numa moldura de madeira, com a tinta descascada e a
    // ferrugem por baixo. Não tem luz própria: quem a clareia é a lâmpada da porta e a lanterna. (As duas luminárias dela já não acendem.)
    function letreiroVelho(p, tipo) {
      const y = 3.2, z = 4.58, torto = { mecanico: -0.022, radialista: 0.04 }[tipo] || 0;
      p.caixa(M.ferro, 3.5, 0.78, 0.05, 0, y, z, 0, 0, torto);
      p.plano(pintura(tipo), 3.4, 0.7, 0, y, z + 0.03, 0, 0, torto);
      for (const s of [-1, 1]) {
        p.caixa(M.tabuasVelhas, 3.62, 0.07, 0.1, -s * 0.39 * sin(torto), y + s * 0.39, z + 0.01, 0, 0, torto); p.caixa(M.tabuasVelhas, 0.07, 0.78, 0.1, s * 1.77, y + s * 1.77 * sin(torto), z + 0.01, 0, 0, torto);
        p.tubo(M.ferro, 0.016, 0.016, 0.5, s * 1.05, y + 0.52, z + 0.2, 0, PI / 2 - 0.25); p.tubo(M.ferro, 0.035, 0.12, 0.13, s * 1.05, y + 0.53, z + 0.46, 0, -0.35, 0, 14);
      }
      if (tipo === 'radialista') for (const x of [-2.6, 2.6]) { p.tubo(M.lata, 0.24, 0.05, 0.42, x, 3.15, 4.83, 0, PI / 2, 0, 18); p.caixa(M.ferro, 0.07, 0.07, 0.26, x, 3.15, 4.6); }   // as cornetas de som
    }
    function pintura(tipo) {
      const feitas = M.letreiros || (M.letreiros = {});
      if (feitas[tipo]) return feitas[tipo];
      const [nome, sob, fundo, tinta, letra, faixa] = {
        medico: ['CLÍNICA MÉDICA', 'consultas  ·  curativos  ·  atendimento dia e noite', '#b9b9a6', '#17392e', '700 104px Georgia, "Times New Roman", serif', '#8a3228'],
        mecanico: ['OFICINA MECÂNICA', 'motor  ·  freios  ·  pneus  ·  bateria', '#a98a3c', '#22262b', '400 112px Impact, "Arial Narrow", sans-serif', '#7c2f22'],
        radialista: ['RÁDIO DA CIDADE', 'estúdio  ·  notícias e música  ·  no ar desde 1968', '#2c4350', '#c3b994', 'italic 700 96px "Trebuchet MS", Arial, sans-serif', '#93402c'],
      }[tipo];
      const L = 1360, A = 280, r = dado(nome.length * 911 + 3), tela = () => { const c = document.createElement('canvas'); c.width = L; c.height = A; return c; }, base = tela(), cor = tela(), g = base.getContext('2d'), t = cor.getContext('2d');
      const borrao = (q, x, y, m) => { q.beginPath(); for (let i = 0; i <= 9; i++) { const a = i / 9 * 2 * PI, d = m * (0.55 + 0.6 * r()); q.lineTo(x + d * cos(a) * 1.3, y + d * sin(a)); } q.fill(); };
      g.fillStyle = '#4b2f20'; g.fillRect(0, 0, L, A); for (let i = 0; i < 420; i++) { g.fillStyle = ['rgba(122,66,34,.35)', 'rgba(38,24,18,.4)', 'rgba(88,58,42,.4)'][i % 3]; borrao(g, r() * L, r() * A, 4 + 26 * r()); }   // a chapa enferrujada
      t.fillStyle = fundo; t.fillRect(0, 0, L, A); t.strokeStyle = faixa; t.lineWidth = 7; t.strokeRect(20, 20, L - 40, A - 40);
      t.fillStyle = tinta; t.textAlign = 'center'; t.textBaseline = 'middle'; t.font = letra; t.fillText(nome, L / 2 + (tipo === 'medico' ? 60 : 0), 118, L - 250);
      t.font = '600 37px "Trebuchet MS", Arial, sans-serif'; t.fillStyle = tipo === 'radialista' ? tinta : faixa; t.fillText(sob, L / 2, 218, L - 120);
      if (tipo === 'medico') { t.fillStyle = faixa; t.fillRect(118, 74, 28, 88); t.fillRect(88, 104, 88, 28); }                      // (uma cruz pequena, pintada ao lado do nome)
      t.globalCompositeOperation = 'destination-out';                                                                                // a tinta que caiu: mais nas beiradas
      for (let i = 0; i < 230; i++) { const beira = r() < 0.72, x = r() * L, y = beira ? (r() < 0.5 ? r() * r() * 60 : A - r() * r() * 60) : r() * A; t.fillStyle = `rgba(0,0,0,${0.5 + 0.5 * r()})`; borrao(t, x, y, beira ? 3 + 17 * r() : 1.5 + 6 * r()); }
      t.globalCompositeOperation = 'source-atop';                                                                                    // o desbotado e a sujeira que escorreu
      for (let i = 0; i < 90; i++) { const x = r() * L, y = r() * A * 0.6, h = 30 + 170 * r(), d = t.createLinearGradient(0, y, 0, y + h); d.addColorStop(0, `rgba(58,36,22,${0.12 + 0.3 * r()})`); d.addColorStop(1, 'rgba(58,36,22,0)'); t.fillStyle = d; t.fillRect(x, y, 2 + 9 * r(), h); }
      for (let i = 0; i < 60; i++) { t.fillStyle = `rgba(${r() < 0.5 ? '205,200,180' : '30,28,24'},${0.04 + 0.07 * r()})`; borrao(t, r() * L, r() * A, 30 + 70 * r()); }
      g.drawImage(cor, 0, 0);
      const mapa = new T.CanvasTexture(base); mapa.colorSpace = T.SRGBColorSpace; mapa.anisotropy = 8;
      return feitas[tipo] = new T.MeshStandardMaterial({ map: mapa, roughness: 0.85 });
    }
    function enfeitarRua(g, p, c, r) {
      const z1 = P.z1 + 0.2, z2 = 0.8, L = z2 - z1, m = (z1 + z2) / 2;
      p.caixa(M.asfalto, 8.6, 0.06, L, 0, -0.012, m, 0, 0, 0, 3); for (const s of [-1, 1]) { p.caixa(M.calcada, 1.5, 0.1, L, s * 5.1, 0.0, m, 0, 0, 0, 1.6); }
      for (let z = z2 - 2; z > z1 + 1; z -= 3) p.caixa(M.faixa, 0.13, 0.004, 1.5, 0, 0.021, z);
      p.caixa(M.calcada, 11, 0.07, 11.5, 13.4, -0.005, -45, 0, 0, 0, 1.8);                            // a praça
      for (const q of P.casas) if (q.tipo !== 'abrigo') { const s = Math.sign(q.em.cx); p.caixa(M.calcada, 1.6, 0.06, 1.7, s * 6.4, 0.0, q.em.cz); }   // o caminho da calçada até cada porta
      for (let i = 0; i < 150; i++) { const x = (r() - 0.5) * 11, z = z1 + r() * L, t = 0.05 + 0.2 * r() * r(); p.caixa(r() < 0.5 ? M.pedra : M.papel, t, r() < 0.5 ? t : 0.004, t * 1.3, x, 0.03 + t * 0.2, z, r() * 6, r() * 0.5); }
      for (let i = 0; i < 16; i++) p.poe(M.sangue, mancha(0.3 + 0.9 * r()), (r() - 0.5) * 7, 0.022, z1 + r() * L, 0, -PI / 2);
      for (let i = 0; i < 9; i++) { const x = (i % 2 ? -1 : 1) * (6.6 + 0.3 * r()), z = z1 + 4 + i * 6.4 + 2 * r(); if (!P.blocos.some(b => !b.r && x > b.x1 - 0.6 && x < b.x2 + 0.6 && z > b.z1 - 0.6 && z < b.z2 + 0.6)) p.tubo(M.queimado, 0.28, 0.28, 0.85, x, 0.42, z, 0, i % 3 ? 0 : PI / 2); }
      const postes = [];
      for (const q of c.moveis) if (q.tipo === 'poste') { const s = -Math.sign(q.x); p.tubo(M.ferro, 0.03, 0.03, 1.3, q.x + s * 0.6, 4.95, q.z, 0, 0, PI / 2, 6); p.caixa(M.ferro, 0.5, 0.12, 0.24, q.x + s * 1.2, 4.93, q.z); const f = lampadaEm(g, null, 0, q.x + s * 1.2, 4.84, q.z, { cor: 0xffd49a, forca: 44, alcance: 20, halo: 2.4, raio: 0.09, ligada: false }); postes.push(f); }
      feitos.luz = () => postes.forEach(f => f.liga(true));
    }

    // As coisas das tarefas: cada uma com um aro verde no chão e um brilho em cima, que somem quando a tarefa é feita.
    const verde = kit.luminoso({ color: 0x2fe07c, transparent: true, opacity: 0.8, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    for (const t of P.tarefas) {
      const g = new T.Group(), y = t.piso * ALTO + (t.casa ? 0.02 : 0.05), sinal = new T.Group(), onde = t.frente || t, aro = new T.Mesh(new T.RingGeometry(0.42, 0.52, 40), verde);
      g.position.set(t.x, y, t.z);
      if (COISAS[t.id]) { const p = pilha(); COISAS[t.id](p, M); p.fechar(g); }
      raiz.add(g);
      aro.rotation.x = -PI / 2; aro.position.set(onde.x, y + 0.03, onde.z); aro.renderOrder = 2; sinal.add(aro);
      const luz = kit.halo(sinal, 0x3dff8c, 1.0, t.x, y + (COISAS[t.id] ? 0.55 : 1.15), t.z); if (luz) luz.material.opacity = 0.5;
      raiz.add(sinal);
      itens.set(t.id, { g, sinal, luz, t });
      if (t.movel) { const f = t.frente, d = hypot(f.x - t.x, f.z - t.z), n = [(f.x - t.x) / d, (f.z - t.z) / d], h = { radio: [0.97, 0.15], quadro: [1.42, 0.24], sirene: [1.32, 0.24], antena: [1.2, 0.26] }[t.movel], piloto = new T.Mesh(new T.SphereGeometry(0.03, 10, 8), kit.luminoso({ color: 0xff3b30 })); piloto.position.set(t.x + n[0] * h[1], y + h[0], t.z + n[1] * h[1]); raiz.add(piloto); itens.get(t.id).piloto = piloto; }
    }

    // As três luzes de verdade, que vão para onde faz diferença: as lâmpadas acesas mais perto do robô, no andar e na casa em que ele está.
    const luzes = [0, 1, 2].map(() => { const l = new T.PointLight(0xffffff, 0, 10, 1.5); raiz.add(l); return l; }), v = new T.Vector3();
    let escuro = 0;
    raiz.updateMatrixWorld(true);
    for (const f of focos) { f.onde = f.bulbo.getWorldPosition(new T.Vector3()); }
    return {
      acender: ligada => { if (feitos.abrigo) feitos.abrigo(ligada); },
      feita(t) { const i = itens.get(t.id); if (!i) return; i.sinal.visible = false; if (COISAS[t.id]) i.g.visible = false; if (i.piloto) i.piloto.material.color.set(0x34e36a); if (feitos[t.id]) feitos[t.id](); },
      fim() { },
      passo(k, visual, piso, t) {
        for (const p of portas) { p.f += ((p.o.aberta ? 1 : 0) - p.f) * k; p.abre.rotation.y = 1.68 * p.f; }
        const casa = P.dentro(visual.x, visual.z);
        escuro += ((casa ? 1 : 0) - escuro) * min(1, k);
        if (kit.dentro) kit.dentro(escuro);
        const acesas = focos.filter(f => f.ligada && !f.semLuz && f.casa === casa && (!casa || f.piso === piso)).map(f => ({ f, d: v.copy(f.onde).distanceTo(visual.v || (visual.v = new T.Vector3()).set(visual.x, 1 + piso * ALTO, visual.z)) }));
        delete visual.v;
        acesas.sort((a, b) => a.d - b.d);
        luzes.forEach((l, i) => { const f = acesas[i] && acesas[i].d < 26 ? acesas[i].f : null; if (!f) { l.intensity = 0; return; } l.position.copy(f.onde); l.position.y -= f.alcance > 12 ? 0.3 : 0.05; l.color.set(f.cor); l.distance = f.alcance; l.intensity = f.forca * (f.treme ? 0.86 + 0.1 * sin(t * 9 + i * 2) + 0.06 * sin(t * 23 + i) : 1); });
        for (const i of itens.values()) if (i.luz && i.sinal.visible) i.luz.material.opacity = 0.4 + 0.18 * sin(t * 3);
      },
    };
  }

  window.cidadeZumbi = { ALTO, VAO, RAIO_DO_ZUMBI, MOVEIS, mundo, planta, erguer };
})();
