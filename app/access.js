/* PrecificaCMV — trava de acesso por código rotativo mensal.
   Funciona no navegador (window.PrecificaAccess) e no Node (module.exports).

   Como funciona:
   - Este arquivo guarda SOMENTE o hash SHA-256 de cada código, nunca o código.
   - Um código mensal desbloqueia um aparelho novo se for o do mês atual ou o
     do mês anterior (carência), pela data do próprio aparelho.
   - A entrada do dono não tem mês: vale sempre.
   - A lista em texto puro fica fora do app, em arquivo privado separado.
*/
(function (global) {
  'use strict';

  var VIGENCIAS = [
    { mes: '2026-12', hash: '8cc4c3478d6dab256e590511b5454686c6153ea8204cd785584b0bee9f4fb4c6' },
    { mes: '2027-01', hash: '890610f287e35ecf497a9665d8e425883b2ff98fe1759b768a3f5f7b66cb9c25' },
    { mes: '2027-02', hash: 'da02a0a5f67d228fdc734f68f0746563d0b740dcb8c2dc160bd026660b14f7ee' },
    { mes: '2027-03', hash: '12bf718456bb82096c093440da05a4f5d14792f701a75cfc814898bc560ee53c' },
    { mes: '2027-04', hash: 'f971dde7e46883083e92338b30ece47c845d78dce91a7dabc712af1851f4f348' },
    { mes: '2027-05', hash: '20545c03389b01de055fd3bc036b2514ff7cbd5a8b85202e1f1136f9b784ab4f' },
    { mes: '2027-06', hash: '6bf5207d3bb18be316db487d50dc0bf8639db1f3a7d1f32aaccda9df5149bb9f' },
    { mes: '2027-07', hash: '1adefa51c0d097328d2b0b92143fc19f7dd131ef416abe64cd6aef2e91ecbc76' },
    { mes: '2027-08', hash: '9dbc12211cce917092694dccd477fa26540460e475b40a55b4feea319808fb7a' },
    { mes: '2027-09', hash: 'b78f7fa4ecae492c86bb61de3df6c08515644c588075d49779a51aac532d0b09' },
    { mes: '2027-10', hash: '431852be17c801446996cdf5ea71abe24882dc45d2312a590e7d82f1df54a169' },
    { mes: '2027-11', hash: '0c26e84869e611c818fee3f1df7f88e4e8ce0e11557da2d158d24c255914bf41' },
    { dono: true, hash: 'd1e1c2ae12ab915041c6cd880e3a63aad9a04744e9e711e1fa519b49fa773749' }
  ];

  /* Normalização: maiúsculas, sem espaços e sem hífens.
     Assim o código funciona digitado com ou sem o hífen do formato de exibição. */
  function normalizarCodigo(valor) {
    return String(valor == null ? '' : valor).toUpperCase().replace(/[\s-]+/g, '');
  }

  function chaveMes(data) {
    var m = data.getMonth() + 1;
    return data.getFullYear() + '-' + (m < 10 ? '0' : '') + m;
  }

  function chaveMesAnterior(data) {
    var d = new Date(data.getFullYear(), data.getMonth() - 1, 1);
    return chaveMes(d);
  }

  /* ---------- SHA-256 ---------- */
  function sha256hex(texto) {
    if (global.crypto && global.crypto.subtle && global.crypto.subtle.digest) {
      var bytes = new TextEncoder().encode(texto);
      return global.crypto.subtle.digest('SHA-256', bytes).then(function (buf) {
        var arr = new Uint8Array(buf);
        var hex = '';
        for (var i = 0; i < arr.length; i++) hex += ('0' + arr[i].toString(16)).slice(-2);
        return hex;
      });
    }
    return Promise.resolve(sha256Puro(texto));
  }

  /* Implementação pura, usada só quando o navegador não oferece crypto.subtle
     (contexto sem HTTPS). Produz o mesmo resultado. */
  function sha256Puro(ascii) {
    var K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    function rr(x, n) { return (x >>> n) | (x << (32 - n)); }
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];

    var bytes = [];
    var utf8 = unescape(encodeURIComponent(ascii));
    for (var i = 0; i < utf8.length; i++) bytes.push(utf8.charCodeAt(i) & 0xff);
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (var j = 7; j >= 0; j--) bytes.push(Math.floor(bitLen / Math.pow(2, j * 8)) % 256);

    var w = new Array(64);
    for (var bloco = 0; bloco < bytes.length; bloco += 64) {
      for (var t = 0; t < 16; t++) {
        w[t] = (bytes[bloco + t * 4] << 24) | (bytes[bloco + t * 4 + 1] << 16) |
               (bytes[bloco + t * 4 + 2] << 8) | bytes[bloco + t * 4 + 3];
      }
      for (t = 16; t < 64; t++) {
        var s0 = rr(w[t - 15], 7) ^ rr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        var s1 = rr(w[t - 2], 17) ^ rr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (t = 0; t < 64; t++) {
        var S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var temp1 = (h + S1 + ch + K[t] + w[t]) | 0;
        var S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(function (x) { return ('0000000' + (x >>> 0).toString(16)).slice(-8); }).join('');
  }

  /* Confere o código digitado contra os hashes.
     `agora` é a data do aparelho (nos testes, uma data simulada).
     Retorna uma Promise com { ok: true, tipo: 'dono' } ou
     { ok: true, tipo: 'mensal', mes: 'AAAA-MM' } ou { ok: false }.
     Um código mensal fora da janela (mês atual e anterior) retorna ok:false,
     sem distinguir "não existe" de "expirou". */
  function conferirCodigo(digitado, agora) {
    var alvo = normalizarCodigo(digitado);
    if (!alvo) return Promise.resolve({ ok: false });
    agora = agora || new Date();
    return sha256hex(alvo).then(function (hash) {
      var atual = chaveMes(agora);
      var anterior = chaveMesAnterior(agora);
      for (var i = 0; i < VIGENCIAS.length; i++) {
        var entrada = VIGENCIAS[i];
        if (entrada.hash !== hash) continue;
        if (entrada.dono) return { ok: true, tipo: 'dono' };
        if (entrada.mes === atual || entrada.mes === anterior) {
          return { ok: true, tipo: 'mensal', mes: entrada.mes };
        }
        return { ok: false };
      }
      return { ok: false };
    });
  }

  var api = {
    conferirCodigo: conferirCodigo,
    normalizarCodigo: normalizarCodigo,
    chaveMes: chaveMes,
    chaveMesAnterior: chaveMesAnterior,
    sha256hex: sha256hex
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PrecificaAccess = api;
})(typeof window !== 'undefined' ? window : globalThis);
