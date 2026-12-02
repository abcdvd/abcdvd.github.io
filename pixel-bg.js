// Pixel-art sunset background. Usage: <canvas id="bg" data-theme="vivid|soft"></canvas>
var THEMES = {
  vivid: {
    animate: true,
    sky: ['#241640', '#3a1f5c', '#5c2a73', '#8c3a78', '#c24f72', '#e8705f', '#f7965a', '#ffc070'],
    sea: ['#5a3f86', '#43306f', '#33285c', '#251d47', '#1a1536'],
    star: '#f3e6ff', sunTop: '#fff3c4', sunBot: '#ffad5c',
    cloudLight: '#f6a28a', cloudDark: '#c45f77',
    far: '#7a3f72', farRim: '#b35a78', near: '#3d2252', nearRim: '#8a3f6a',
    bird: '#2a1838', gold: '#ffd27a', orange: '#f7965a', wave: '#7b5aa6'
  },
  soft: {
    animate: false,
    sky: ['#f6f4fa', '#f8f4f7', '#faf3f2', '#fbf2ec', '#fcf0e4'],
    sea: ['#efedf5', '#eeecf4', '#ecebf3', '#ebeaf2'],
    star: null, sunTop: '#fdf0de', sunBot: '#fbe6d2',
    cloudLight: '#fdf7f3', cloudDark: '#f4eaea',
    far: '#f0e9f0', farRim: '#f4e8ec', near: '#ebe5ee', nearRim: '#f1e5ea',
    bird: '#ddd5e0', gold: '#f9efe2', orange: '#f4eae6', wave: '#e8e6f0'
  }
};

(function () {
  var canvas = document.getElementById('bg');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');
  var P = THEMES[canvas.getAttribute('data-theme')] || THEMES.vivid;
  var reduce = !P.animate || window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var W, H, img, buf, horizon, sunX, sunY, sunR, staticScene, frame = 0;

  function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
  var SKY = P.sky.map(hex);
  var SEA = P.sea.map(hex);
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  function rng(seed) {
    return function () {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function put(x, y, c) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    var i = (y * W + x) * 4;
    buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255;
  }

  function dither(pal, t, x, y) {
    var f = t * (pal.length - 1);
    var i = Math.floor(f);
    if (i >= pal.length - 1) return pal[pal.length - 1];
    return (f - i) * 16 > BAYER[(y & 3) * 4 + (x & 3)] ? pal[i + 1] : pal[i];
  }

  function ridge(x, seed, freqs) {
    var v = 0;
    for (var k = 0; k < freqs.length; k++) {
      v += Math.sin(x * freqs[k] + seed * (k + 1) * 1.7) / (k + 1);
    }
    return v;
  }

  function drawStatic() {
    var x, y, r = rng(7);

    // sky with dithered bands
    for (y = 0; y < horizon; y++) {
      for (x = 0; x < W; x++) put(x, y, dither(SKY, y / horizon, x, y));
    }

    // stars in the upper sky
    var star = hex(P.star || '#000000');
    for (var s = 0; P.star && s < W * 0.12; s++) {
      x = Math.floor(r() * W);
      y = Math.floor(r() * horizon * 0.28);
      put(x, y, star);
    }

    // sun (striped retro style)
    var sunTop = hex(P.sunTop), sunBot = hex(P.sunBot);
    for (y = sunY - sunR; y <= sunY + sunR; y++) {
      if (y >= horizon) break;
      var dy = y - sunY;
      if (dy > sunR * 0.2 && (y - sunY) % 4 === 0) continue;
      var half = Math.floor(Math.sqrt(sunR * sunR - dy * dy));
      var c = (dy + sunR) / (2 * sunR) < 0.55 ? sunTop : sunBot;
      for (x = sunX - half; x <= sunX + half; x++) put(x, y, c);
    }

    // clouds
    var cloudLight = hex(P.cloudLight), cloudDark = hex(P.cloudDark);
    for (var k = 0; k < 6; k++) {
      var cw = Math.max(10, Math.floor(W * (0.07 + r() * 0.08)));
      var cx = Math.floor(r() * W);
      var cy = Math.floor(horizon * (0.3 + r() * 0.42));
      // rows from top to bottom: narrow puff, wide body, shaded base
      var rows = [[0.3, 0.35], [0.12, 0.7], [0, 1], [0.08, 0.84]];
      for (var row = 0; row < rows.length; row++) {
        var x0 = cx + Math.floor(cw * rows[row][0]), x1 = x0 + Math.floor(cw * rows[row][1]);
        for (x = x0; x < x1; x++) put(x, cy + row, row === rows.length - 1 ? cloudDark : cloudLight);
      }
    }

    // mountains: far range then near range, lower around the sun
    var far = hex(P.far), farRim = hex(P.farRim);
    var near = hex(P.near), nearRim = hex(P.nearRim);
    function range(col, rim, amp, seed, freqs, open) {
      for (x = 0; x < W; x++) {
        var d = Math.min(1, Math.abs(x - sunX) / (W * open));
        var shape = 0.08 + 0.92 * Math.pow(d, 1.4);
        var h = Math.floor(H * amp * shape * (0.62 + 0.38 * ridge(x / W * 6, seed, freqs)));
        var top = horizon - Math.max(h, 0);
        for (y = top; y < horizon; y++) put(x, y, y === top && x < sunX ? rim : col);
      }
    }
    range(far, farRim, 0.2, 3, [1, 2.3, 5.1], 0.34);
    range(near, nearRim, 0.13, 11, [1.4, 3.1, 7.3], 0.42);

    // birds
    var bird = hex(P.bird);
    [[-2.2, 0.7], [-1.8, 0.64], [1.9, 0.58]].forEach(function (b) {
      var bx = sunX + Math.floor(sunR * b[0]), by = Math.floor(horizon * b[1]);
      put(bx - 1, by - 1, bird); put(bx, by, bird); put(bx + 1, by - 1, bird);
    });

    // sea base
    var depth = H - horizon;
    for (y = horizon; y < H; y++) {
      for (x = 0; x < W; x++) put(x, y, dither(SEA, (y - horizon) / depth, x, y));
    }
    staticScene = new Uint8ClampedArray(buf);
  }

  function drawSea() {
    buf.set(staticScene);
    var r = rng(1000 + frame);
    var depth = H - horizon;
    var gold = hex(P.gold), orange = hex(P.orange), wave = hex(P.wave);
    for (var y = horizon + 1; y < H; y++) {
      var t = (y - horizon) / depth;
      // sun reflection: dashes that narrow toward the viewer
      var half = Math.floor(sunR * (1.1 - 0.5 * t));
      if ((y - horizon) % 2 === 0) {
        var x = sunX - half + Math.floor(r() * 3);
        while (x < sunX + half) {
          var len = 2 + Math.floor(r() * 5);
          if (r() < 0.75 - t * 0.35) {
            var col = Math.abs(x - sunX) < half * 0.5 ? gold : orange;
            for (var i = 0; i < len; i++) put(x + i, y, col);
          }
          x += len + 1 + Math.floor(r() * 3);
        }
      }
      // scattered wave highlights
      if (r() < 0.5) {
        var wx = Math.floor(r() * W), wl = 2 + Math.floor(r() * 4 * (1 + t));
        if (Math.abs(wx - sunX) > half + 2) for (var j = 0; j < wl; j++) put(wx + j, y, wave);
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function setup() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var scale = Math.max(4, Math.round(vw / 240));
    W = Math.ceil(vw / scale);
    H = Math.ceil(vh / scale);
    canvas.width = W;
    canvas.height = H;
    img = ctx.createImageData(W, H);
    buf = img.data;
    horizon = Math.round(H * 0.5);
    sunR = Math.max(6, Math.round(Math.min(W, H) * 0.13));
    sunX = Math.round(W / 2);
    sunY = horizon - Math.round(sunR * 0.35);
    drawStatic();
    drawSea();
  }

  var lastW = 0, lastH = 0, timer;
  function onResize() {
    if (window.innerWidth === lastW && Math.abs(window.innerHeight - lastH) < 80) return;
    lastW = window.innerWidth; lastH = window.innerHeight;
    setup();
  }
  window.addEventListener('resize', function () { clearTimeout(timer); timer = setTimeout(onResize, 150); });
  onResize();

  if (!reduce) {
    setInterval(function () {
      if (document.hidden) return;
      frame = (frame + 1) % 6;
      drawSea();
    }, 500);
  }
})();
