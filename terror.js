// O som de terror dos desafios dos zumbis (8 e 9): a música de suspense, o ambiente da noite e as vozes dos mortos.
// Tudo é feito na hora, com osciladores e ruído: não há arquivo de som. É só para quem assiste (a iA não ouve nada).
// Quem chama é o `som` de jogo.js: `efeitos` troca os efeitos comuns pelos daqui, e `passo` é chamado a cada desenho.
(() => {
  'use strict';
  const { PI, sin, cos, exp, max, min, floor, random } = Math, entre = (a, b) => a + (b - a) * random(), um = l => l[floor(random() * l.length)], hz = n => 440 * 2 ** ((n - 69) / 12);

  // ctx: o contexto de áudio; saida: para onde vai a música; efeitos: para onde vão os sons; ruido: um punhado de chiado, em círculo.
  function criar({ ctx, saida, efeitos, ruido }) {
    const sr = ctx.sampleRate, ganho = (v, para) => { const g = ctx.createGain(); g.gain.value = v; if (para) g.connect(para); return g; };
    const filtro = (tipo, f, q, para) => { const x = ctx.createBiquadFilter(); x.type = tipo; x.frequency.value = f; x.Q.value = q; if (para) x.connect(para); return x; };
    // O eco de um lugar grande e vazio: um chiado que morre em 3,5 segundos e vai escurecendo.
    const eco = (() => { const n = floor(sr * 3.5), b = ctx.createBuffer(2, n, sr); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / sr; y += (random() * 2 - 1 - y) * (0.05 + 0.5 * exp(-t * 2.2)); d[i] = y * exp(-t * 1.9) * min(1, t / 0.012); } } return b; })();
    const salao = para => { const c = ctx.createConvolver(); c.buffer = eco; c.connect(para); return c; };
    const freio = ctx.createDynamicsCompressor(); freio.threshold.value = -16; freio.ratio.value = 6; freio.connect(saida);
    const musica = ganho(0, freio), ecoDaMusica = salao(ganho(0.9, musica)), ecoDosSons = salao(ganho(0.8, efeitos));

    // Um som que sai de um lado (-1 a 1), com um tanto de eco. `longe` (0 a 1) abafa os agudos.
    function lugar(pan, molhado, longe) {
      const p = ctx.createStereoPanner ? ctx.createStereoPanner() : ganho(1), f = filtro('lowpass', 9000 * (1 - 0.88 * (longe || 0)), 0.4, p);
      if (p.pan) p.pan.value = max(-1, min(1, pan || 0));
      p.connect(ganho(1 - 0.6 * (longe || 0), efeitos)); p.connect(ganho(molhado, ecoDosSons));
      return f;
    }
    const sobe = (g, t, v, ataque, dura, cai) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + ataque); g.gain.setValueAtTime(v, t + max(ataque, dura - cai)); g.gain.linearRampToValueAtTime(0, t + dura); };
    function onda(tipo, f, t, dura, para, ate) { const o = ctx.createOscillator(); o.type = tipo; o.frequency.setValueAtTime(f, t); if (ate) o.frequency.exponentialRampToValueAtTime(ate, t + dura); o.connect(para); o.start(t); o.stop(t + dura + 0.05); return o; }
    function chiado(t, dura, para) { const f = ctx.createBufferSource(); f.buffer = ruido; f.loop = true; f.connect(para); f.start(t, random() * 1.5); f.stop(t + dura + 0.05); return f; }
    const golpe = (t, v, dura, para) => { const g = ganho(0, para); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dura); g.gain.linearRampToValueAtTime(0, t + dura + 0.02); return g; };

    // ---------- o rangido ----------
    // Madeira ou dobradiça que agarra e solta: uma fila de estalinhos, mais juntos ou mais espaçados (`ritmo`: quantos por
    // segundo, ao longo do som, de 0 a 1), que faz soar a tábua (os `tons`). Espaçados, estala; juntos, geme.
    function rangido(t, v, dura, ritmo, tons, pan, molhado, longe) {
      const n = floor(sr * dura), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0); let i = 0;
      while (i < n) { const u = i / n, f = ritmo(u), a = (0.55 + 0.45 * random()) * min(1, u * 12, (1 - u) * 8), m = floor(sr * 0.0012); for (let k = 0; k < m && i + k < n; k++) d[i + k] += a * (1 - k / m) * (k % 2 ? -0.6 : 1); i += max(8, floor(sr / f * entre(0.9, 1.12))); }
      const s = ctx.createBufferSource(), g = ganho(v, lugar(pan, molhado, longe)); s.buffer = b;
      tons.forEach(([f, q, a]) => { const r = filtro('bandpass', f, q, ganho(a, g)); r.frequency.setValueAtTime(f, t); r.frequency.linearRampToValueAtTime(f * entre(0.88, 1.16), t + dura); s.connect(r); });
      s.start(t); s.stop(t + dura + 0.05);
    }
    const PORTA = [[410, 9, 5], [830, 14, 5], [1370, 18, 4.5], [2350, 16, 3], [3300, 12, 1.6]], TABUA = [[210, 7, 6], [470, 10, 5], [940, 12, 2.6]], GALHO = [[150, 6, 7], [320, 8, 5], [700, 9, 2]];

    // ---------- a voz dos mortos ----------
    // Uma garganta: duas serras quase no mesmo tom, que tremem sem compasso, com o ar por cima, por três ressonâncias que passam
    // de uma vogal a outra. `aspero`: o quanto a voz raspa (de 0 a 1).
    const VOGAIS = { a: [730, 1090, 2440], o: [470, 830, 2300], u: [320, 700, 2200], e: [530, 1700, 2450] };
    function voz(t, v, dura, tons, de, para, aspero, pan, molhado, longe) {
      const fora = ganho(0, lugar(pan, molhado, longe)), m = 40, tremor = new Float32Array(m), raspa = new Float32Array(m); let w = 0;
      sobe(fora, t, v, min(0.35, dura * 0.22), dura, dura * 0.45);
      for (let i = 0; i < m; i++) { const u = i / (m - 1) * (tons.length - 1), k = min(tons.length - 2, floor(u)); w = w * 0.7 + (random() - 0.5) * 0.09; tremor[i] = (tons[k] + (tons[k + 1] - tons[k]) * (u - k)) * (1 + w); raspa[i] = entre(20, 38); }
      const corpo = ganho(1), ronco = ganho(1 - 0.5 * aspero, corpo), am = ctx.createOscillator(), quanto = ganho(0.5 * aspero, ronco.gain);
      am.type = 'square'; am.frequency.setValueCurveAtTime(raspa, t, dura); am.connect(quanto); am.start(t); am.stop(t + dura + 0.05);
      for (const [x, a] of [[1, 0.55], [1.013, 0.45], [0.5, 0.35]]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueCurveAtTime(tremor.map(f => f * x), t, dura); o.connect(ganho(a, ronco)); o.start(t); o.stop(t + dura + 0.05); }
      chiado(t, dura, ganho(0.16 + 0.3 * aspero, corpo));
      VOGAIS[de].forEach((f, i) => { const r = filtro('bandpass', f, [5, 7, 8][i], ganho([2.6, 1.7, 0.7][i], fora)); r.frequency.setValueAtTime(f, t); r.frequency.linearRampToValueAtTime(VOGAIS[para][i], t + dura * 0.7); corpo.connect(r); });
      corpo.connect(filtro('lowpass', 260, 0.7, ganho(0.35, fora)));
    }
    function baque(t, v, de, ate, dura, pan, molhado) { const p = lugar(pan, molhado); onda('sine', de, t, dura, golpe(t, v, dura, p), ate); chiado(t, 0.1, filtro('lowpass', 420, 0.7, golpe(t, v * 0.7, 0.09, p))); }

    // Cada som: (t: a hora; v: a altura, já descontada a distância; pan: de que lado vem).
    const sons = {
      gemido: (t, v, pan) => { const f = entre(78, 118); voz(t, 0.68 * v, entre(1.3, 2.2), [f, f * 1.22, f * 0.8], um(['u', 'o']), um(['a', 'o']), 0.5, pan, 0.5, 0.35 * (1 - v)); },
      rosnado: (t, v, pan) => { const f = entre(62, 84); voz(t, 0.95 * v, entre(1.0, 1.5), [f, f * 1.5, f * 1.1, f * 0.7], 'o', um(['a', 'e']), 0.95, pan, 0.28, 0); },
      pisada: (t, v, pan) => { baque(t, 0.42 * v, 74, 38, 0.15, pan, 0.12); const g = golpe(t + 0.05, 0.2 * v, 0.3, lugar(pan, 0.1)), f = filtro('bandpass', 620, 0.9, g); f.frequency.linearRampToValueAtTime(260, t + 0.35); chiado(t + 0.05, 0.3, f); },   // (o baque, e o pé que se arrasta)
      tombo: (t, v, pan) => { const f = entre(90, 130); voz(t, 0.36 * v, 0.7, [f * 1.3, f, f * 0.5], 'a', 'u', 0.8, pan, 0.3, 0); baque(t + 0.42, 0.6 * v, 92, 36, 0.3, pan, 0.3); baque(t + 0.6, 0.24 * v, 120, 60, 0.14, pan, 0.2); },
      tiro: (t, v) => { chiado(t, 0.5, filtro('lowpass', 5200, 0.6, golpe(t, 0.85 * v, 0.16, lugar(0, 0.5)))); onda('triangle', 170, t, 0.18, golpe(t, 0.6 * v, 0.18, lugar(0, 0.4)), 42); },   // (o tiro, que ecoa no campo vazio)
      // a porta: a maçaneta, a dobradiça que range até o fim, e o ar do outro lado; e a que se fecha, range menos e bate
      abrir: (t, v, pan) => { baque(t, 0.2 * v, 260, 140, 0.05, pan, 0.1); rangido(t + 0.1, 2.6 * v, entre(1.7, 2.2), u => 26 + 210 * sin(PI * min(1, u * 1.15)) ** 2 + 60 * sin(u * 17), PORTA, pan, 0.45); },
      fechar: (t, v, pan) => { rangido(t, 1.8 * v, 0.75, u => 210 - 130 * u + 40 * sin(u * 21), PORTA, pan, 0.4); baque(t + 0.74, 0.95 * v, 118, 44, 0.32, pan, 0.75); baque(t + 0.86, 0.3 * v, 300, 160, 0.06, pan, 0.2); },
      tabua: (t, v, pan) => rangido(t, 0.95 * v, entre(0.3, 0.6), u => 34 + 70 * u, TABUA, pan, 0.25),
      // o fim: o grito de cordas, o zumbi em cima e o fundo do poço
      mordida: (t, v) => {
        for (const n of [81, 82, 86, 87, 92]) { const g = ganho(0, lugar(entre(-0.6, 0.6), 0.6)); sobe(g, t, 0.075 * v, 0.02, 2.4, 1.9); onda('sawtooth', hz(n) * entre(0.99, 1.01), t, 2.4, filtro('bandpass', hz(n) * 1.5, 0.8, g), hz(n - 7)); }
        voz(t + 0.05, 0.85 * v, 1.9, [120, 190, 150, 70], 'a', 'o', 1, 0, 0.45, 0); baque(t, 0.95 * v, 90, 28, 1.6, 0, 0.8); baque(t + 1.5, 0.6 * v, 70, 26, 1.8, 0, 0.8);
      },
      // a missão cumprida: não é festa, é alívio — um acorde que enfim se abre
      vitoria: (t, v) => [[38, 0], [50, 0.1], [57, 0.5], [62, 0.9], [66, 1.4], [69, 1.9], [74, 2.4]].forEach(([n, d]) => { const g = ganho(0, lugar(entre(-0.5, 0.5), 0.7)); sobe(g, t + d, 0.09 * v, 0.9, 5.5 - d, 2.6); for (const x of [0.997, 1.003]) onda('sawtooth', hz(n) * x, t + d, 5.5 - d, filtro('lowpass', 900, 0.5, g)); }),
    };

    // ---------- a noite ----------
    // De tempos em tempos, uma coisa ao longe. Na rua: vento nos galhos, um uivo, um corvo, metal que se arrasta, um grito. Dentro de uma casa: tábuas,
    // unhas na parede, uma goteira, um sussurro, uma porta que range sozinha em algum lugar.
    const NOITE = {
      galho: t => rangido(t, 0.5, entre(0.9, 1.8), u => 18 + 50 * sin(PI * u), GALHO, entre(-0.9, 0.9), 0.8, 0.5),
      uivo: t => { const f = entre(300, 380), g = ganho(0, lugar(entre(-0.9, 0.9), 1.4, 0.75)); sobe(g, t, 0.075, 0.7, 3.4, 1.7); const o = onda('triangle', f * 0.7, t, 3.4, g); o.frequency.linearRampToValueAtTime(f * 1.5, t + 0.9); o.frequency.linearRampToValueAtTime(f * 1.42, t + 2.1); o.frequency.linearRampToValueAtTime(f * 0.85, t + 3.4); },
      corvo: t => { const p = entre(-0.9, 0.9); for (let i = 0; i < 3; i++) voz(t + i * 0.42, 0.13, 0.27, [330, 400, 300], 'e', 'a', 1, p, 0.9, 0.45); },
      metal: t => rangido(t, 0.75, entre(1.2, 2.4), u => 120 + 330 * sin(PI * u) + 60 * sin(u * 30), [[640, 26, 4], [1510, 30, 4], [2730, 34, 3]], entre(-0.9, 0.9), 1, 0.5),
      grito: t => voz(t, 0.13, entre(1.2, 1.8), [420, 720, 640, 330], 'a', 'e', 0.35, entre(-0.9, 0.9), 1.7, 0.8),
      coro: t => { const p = entre(-0.8, 0.8); for (let i = 0; i < 3; i++) { const f = entre(70, 120); voz(t + entre(0, 1.5), 0.09, entre(1.8, 3), [f, f * 1.2, f * 0.8], 'u', 'o', 0.4, p + entre(-0.2, 0.2), 1.3, 0.75); } },
      porta: t => rangido(t, 0.75, entre(1.6, 2.6), u => 22 + 150 * sin(PI * u) ** 2, PORTA, entre(-0.8, 0.8), 1, 0.55),
      tabuas: t => { const p = entre(-0.8, 0.8); for (let i = 0; i < 4; i++) rangido(t + i * entre(0.55, 0.75), 0.6, 0.4, u => 30 + 60 * u, TABUA, p + i * 0.12, 0.6, 0.45); },   // (alguém anda no andar de cima)
      unhas: t => { const p = lugar(entre(-0.9, 0.9), 0.5, 0.2); for (let i = 0; i < 4; i++) { const g = golpe(t + i * 0.23, 0.5, 0.2, p), f = filtro('bandpass', 2600, 3, g); f.frequency.linearRampToValueAtTime(1500, t + i * 0.23 + 0.2); chiado(t + i * 0.23, 0.2, f); } },
      goteira: t => { const p = lugar(entre(-0.8, 0.8), 1.1); for (let i = 0; i < 3; i++) onda('sine', entre(1050, 1250), t + i * 1.1, 0.07, golpe(t + i * 1.1, 0.2, 0.07, p), 1900); },
      sussurro: t => { const p = lugar(um([-0.95, 0.95]), 0.7), g = ganho(1, p); let q = t; for (let i = 0; i < 7; i++) { const d = entre(0.09, 0.24), h = ganho(0, g); sobe(h, q, entre(0.14, 0.26), 0.04, d, 0.05); chiado(q, d, filtro('bandpass', entre(1300, 3800), 3.5, h)); q += d + entre(0.01, 0.09); } },
    };
    const NA_RUA = ['galho', 'galho', 'uivo', 'corvo', 'metal', 'coro', 'coro', 'grito', 'porta'], NA_CASA = ['tabuas', 'tabuas', 'porta', 'unhas', 'goteira', 'sussurro', 'coro', 'metal'];
    let vento = null;
    function ventar() {
      vento = { g: ganho(0, efeitos), sopro: filtro('bandpass', 360, 1.1), assobio: filtro('bandpass', 760, 14), f: ganho(0.35) };
      const s = ctx.createBufferSource(); s.buffer = ruido; s.loop = true; s.playbackRate.value = 0.8; s.connect(vento.sopro); s.connect(vento.assobio); vento.sopro.connect(vento.g); vento.assobio.connect(vento.f); vento.f.connect(vento.g); s.start();
    }

    // ---------- a música ----------
    // Seis camadas, conforme o perigo (de 0 a 1): o chão grave que nunca para, e que desafina; as cordas que incham e somem; uma caixinha de música
    // quebrada, quando está tudo quieto; o coração; as cordas graves em golpes, cada vez mais depressa; e, no fio da navalha, os violinos que gritam.
    const chao = { g: ganho(0, musica), f: filtro('lowpass', 170, 1.2) }; let afiado = null, montada = false;
    function montarChao() {
      montada = true; chao.f.connect(chao.g);
      for (const [tipo, n, x, a] of [['sawtooth', 26, 1, 0.34], ['sawtooth', 26, 1.009, 0.3], ['sine', 38, 1, 0.4], ['triangle', 33, 0.996, 0.2]]) { const o = ctx.createOscillator(); o.type = tipo; o.frequency.value = hz(n) * x; o.connect(ganho(a, chao.f)); o.start(); }
      afiado = ganho(0, chao.f); for (const n of [27, 32]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(n); o.connect(afiado); o.start(); }   // (o meio-tom que briga com o chão, quando o perigo cresce)
      const lento = ctx.createOscillator(); lento.frequency.value = 0.07; lento.connect(ganho(60, chao.f.frequency)); lento.start();
    }
    const NUVENS = [[57, 62, 63], [58, 62, 69], [56, 62, 65], [53, 57, 64], [61, 62, 68], [50, 57, 58, 65]];
    function nuvem(t, forca) {
      const dura = entre(7, 10);
      for (const n of um(NUVENS)) { const g = ganho(0, musica), f = filtro('lowpass', 500, 0.6, g); g.connect(ganho(0.8, ecoDaMusica)); sobe(g, t, 0.075 * forca, dura * 0.45, dura, dura * 0.45); f.frequency.setValueAtTime(420, t); f.frequency.linearRampToValueAtTime(1500, t + dura * 0.5); f.frequency.linearRampToValueAtTime(400, t + dura);
        for (const x of [0.996, 1.004]) { const o = onda('sawtooth', hz(n) * x, t, dura, f), vib = ctx.createOscillator(); vib.frequency.value = entre(4.4, 5.6); vib.connect(ganho(hz(n) * 0.005, o.frequency)); vib.start(t); vib.stop(t + dura); } }
    }
    const CAIXINHA = [[74, 1], [77, 1], [81, 1], [80, 3], [77, 1], [76, 1], [73, 1], [74, 3]], RESPOSTA = [[74, 1], [77, 1], [82, 1], [81, 2], [80, 1], [77, 1.5], [75, 1.5], [74, 4]];
    function caixinha(t) {
      let q = t; const passo = entre(0.5, 0.58), frase = um([CAIXINHA, RESPOSTA]);
      frase.forEach(([n, d], i) => { if (random() > 0.07) for (const [x, a, dura] of [[1, 0.19, 2.2], [2.76, 0.05, 0.9], [5.4, 0.02, 0.35]]) { const g = golpe(q, a, dura, musica); g.connect(ganho(0.9, ecoDaMusica)); onda('sine', hz(n) * x * entre(0.994, 1.006), q, dura, g); } q += d * passo * (1 + 0.05 * i); });   // (a corda acabando: cada nota demora mais, e umas falham)
      return q - t;
    }
    const bumbo = (t, v, de) => { const g = golpe(t, v, 0.26, musica); g.connect(ganho(0.15, ecoDaMusica)); onda('sine', de, t, 0.26, g, 36); };
    function arco(t, n, v) { const g = golpe(t, v, 0.2, musica); g.connect(ganho(0.25, ecoDaMusica)); const f = filtro('lowpass', 900, 1.5, g); f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.18); for (const x of [0.995, 1, 1.006]) onda('sawtooth', hz(n) * x, t, 0.2, f); }
    function trovao(t) {                         // (um vazio que se enche ao contrário, e o golpe no fundo)
      const g = ganho(0, musica); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 2.2); g.gain.linearRampToValueAtTime(0, t + 2.26); const f = filtro('bandpass', 300, 1.2, g); f.frequency.exponentialRampToValueAtTime(1700, t + 2.2); chiado(t, 2.3, f);
      const b = golpe(t + 2.26, 0.75, 2.4, musica); b.connect(ganho(0.7, ecoDaMusica)); onda('sine', 74, t + 2.26, 2.4, b, 27);
    }
    function violinos(t, v) { for (const n of [86, 87, 92, 93]) { const g = ganho(0, musica); g.connect(ganho(0.6, ecoDaMusica)); sobe(g, t, 0.05 * v, 0.03, 0.5, 0.4); onda('sawtooth', hz(n - 1), t, 0.5, filtro('highpass', 900, 0.6, g), hz(n)); } }
    const GOLPES = [38, 38, 39, 38, 41, 38, 39, 44];
    let perigo = 0, antes = null, q = null, noite = 0, k = 0;
    // A cada desenho. `alvo`: o perigo de agora (0 a 1); `volume`: o da música; `sons`: há som ligado?; `dentro`: numa casa?; `fim`: 'perdeu', 'ganhou' ou null; `parado`: a gravação está em pausa.
    function passo({ alvo, volume, ligado, dentro, fim, parado }) {
      const t = ctx.currentTime, dt = antes === null ? 0 : min(0.5, t - antes); antes = t;
      if (!montada) { if (!ligado) return; montarChao(); ventar(); }
      if (!q || t - q.visto > 1.5) { q = { nuvem: t + 1, caixa: t + entre(7, 11), coracao: t, golpe: t, trovao: t + entre(16, 26), grito: t }; noite = t + entre(4, 8); }   // (o começo, ou a volta de uma página escondida)
      q.visto = t;
      const quer = fim || parado ? 0 : max(0, min(1, alvo)); perigo += (quer - perigo) * (1 - exp(-dt / (quer > perigo ? 0.8 : 4)));   // (sobe num susto, desce devagar)
      const vivo = ligado ? 1 : 0;
      musica.gain.setTargetAtTime(vivo * volume * 0.8 * (parado ? 0.35 : fim === 'ganhou' ? 0 : fim ? 0.5 : 1), t, fim ? 1.2 : 0.4);
      chao.g.gain.setTargetAtTime(0.3 + 0.16 * perigo, t, 0.5); afiado.gain.setTargetAtTime(0.3 * perigo, t, 0.8);
      vento.g.gain.setTargetAtTime(vivo * (dentro ? 0.05 : 0.14) * (0.75 + 0.35 * sin(t * 0.31) + 0.2 * sin(t * 0.83 + 1)), t, 0.6); vento.sopro.frequency.setTargetAtTime((dentro ? 210 : 360) * (1 + 0.35 * sin(t * 0.23) + 0.15 * sin(t * 0.71)), t, 0.5); vento.assobio.frequency.setTargetAtTime(720 + 210 * sin(t * 0.37) + 90 * sin(t * 1.1), t, 0.4);
      if (!vivo) { q.visto = -9; return; }
      if (!parado && t > noite) { NOITE[um(dentro ? NA_CASA : NA_RUA)](t + 0.05); noite = t + entre(6, 15); }
      if (volume <= 0.001) return;
      if (t > q.nuvem) { nuvem(t + 0.05, 0.8 + 0.6 * perigo); q.nuvem = t + entre(6, 11) * (1 - 0.35 * perigo); }
      if (fim || parado) { q.caixa = max(q.caixa, t + 4); q.coracao = q.golpe = q.grito = t; return; }
      if (t > q.caixa) { if (perigo < 0.3) q.caixa = t + caixinha(t + 0.05) + entre(9, 18); else q.caixa = t + 3; }
      if (t > q.trovao) { trovao(t + 0.05); q.trovao = t + entre(20, 38); }
      if (perigo < 0.12) q.coracao = max(q.coracao, t); else while (q.coracao < t + 0.3) { const p = max(q.coracao, t), v = 0.3 + 0.5 * perigo; bumbo(p, v, 74); bumbo(p + 0.17, v * 0.7, 62); q.coracao = p + 1.15 - 0.68 * perigo; }
      if (perigo < 0.42) { q.golpe = max(q.golpe, t); k = 0; } else while (q.golpe < t + 0.3) { const p = max(q.golpe, t); arco(p, GOLPES[k % 8] + (floor(k / 32) % 2 ? 1 : 0), (k % 8 === 0 || k % 8 === 4 ? 0.4 : 0.24) * (0.5 + 0.7 * perigo)); k++; q.golpe = p + 0.3 - 0.15 * perigo; }
      if (perigo < 0.78) q.grito = max(q.grito, t); else if (t >= q.grito) { for (let i = 0; i < 3; i++) violinos(t + 0.05 + i * 0.32, perigo); q.grito = t + entre(2.4, 4); }
    }
    return { sons, noite: NOITE, passo, get perigo() { return perigo; } };
  }
  window.terror = { criar };
})();
