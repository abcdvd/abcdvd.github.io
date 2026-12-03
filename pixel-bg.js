// Pixel-art sunset background. Usage: <canvas id="bg" data-theme="vivid|forest|night"></canvas>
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
  forest: {
    scene: 'forest',
    animate: false,
    sky: ['#f6f3ea', '#f6f3ea'],
    cloud: '#fffefb', cloudShade: '#ebe7dc',
    farHill: '#e6ecdc', nearHill: '#d9e4ce', hillRim: '#eef2e6',
    farTree: '#cad8c0', treeLight: '#adc5a3', treeDark: '#98b391', trunk: '#c8b59c',
    flowers: ['#f1cfd4', '#f4e2a9', '#ffffff'], bird: '#cbc5b6'
  },
  night: {
    scene: 'night',
    animate: true,
    sky: ['#090d1b', '#0c1123', '#10152b', '#141a33'],
    milky: ['#141a33', '#1b2041', '#25284e', '#322f5b', '#433a69', '#574a78'],
    stars: ['#ffffff', '#d6e4ff', '#ffeccc', '#e8dcff']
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
  var SEA = (P.sea || []).map(hex);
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


  // Calm scene for text pages: hills, pines and clouds on both sides, centre left empty.
  function drawForest(vw, scale) {
    var x, y, r = rng(21);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) put(x, y, dither(SKY, y / H, x, y));

    var sideW = Math.max(Math.round((vw - 820) / 2 / scale), Math.round(W * 0.14));
    function edge(x, k) {
      var d = Math.min(x, W - 1 - x), span = sideW * k;
      var t = d >= span ? 0 : 1 - d / span;
      return t * t * (3 - 2 * t);
    }
    function inSide(x) { return x < sideW || x >= W - sideW; }

    // hills along the bottom, tallest at the edges and fading out toward the centre
    var farTop = [], nearTop = [];
    for (x = 0; x < W; x++) {
      farTop[x] = H - Math.round(H * (0.34 * edge(x, 1.4) + 0.03 * edge(x, 1.4) * ridge(x / W * 9, 2, [1, 2.7])));
      nearTop[x] = H - Math.round(H * (0.2 * edge(x, 1.25) + 0.02 * edge(x, 1.25) * ridge(x / W * 13, 5, [1, 3.3])));
    }
    var farC = hex(P.farHill), nearC = hex(P.nearHill), rim = hex(P.hillRim);
    for (x = 0; x < W; x++) {
      for (y = farTop[x]; y < H; y++) put(x, y, farC);
      for (y = nearTop[x]; y < H; y++) put(x, y, y === nearTop[x] ? rim : nearC);
    }

    // pine trees
    var trees = [];
    function plant(count, onTop, minH, maxH, far) {
      for (var i = 0; i < count; i++) {
        var left = i % 2 === 0;
        var tx = Math.floor(r() * sideW * 0.92);
        if (!left) tx = W - 1 - tx;
        if (edge(tx, 1) < 0.15) continue;
        var th = Math.round(H * (minH + r() * (maxH - minH)) * (0.6 + 0.4 * edge(tx, 1)));
        trees.push({ x: tx, base: onTop[tx] + 1 + Math.floor(r() * 3), h: Math.max(5, th), far: far });
      }
    }
    plant(Math.round(sideW / 3), farTop, 0.05, 0.09, true);
    plant(Math.round(sideW / 4.5), nearTop, 0.08, 0.16, false);
    trees.sort(function (a, b) { return a.base - b.base; });
    var farT = hex(P.farTree), lightT = hex(P.treeLight), darkT = hex(P.treeDark), trunk = hex(P.trunk);
    trees.forEach(function (t) {
      var trunkH = Math.max(1, Math.round(t.h * 0.15));
      for (y = t.base - trunkH; y <= t.base; y++) put(t.x, y, t.far ? farT : trunk);
      var ch = t.h - trunkH, wMax = Math.max(2, Math.round(t.h * 0.28)), tier = Math.max(3, Math.round(ch / 3));
      for (var j = 0; j < ch; j++) {
        var k = 1 - j / ch;
        var hw = Math.round(wMax * k * (0.7 + 0.3 * ((j % tier) === 0 ? 0 : 1 - (j % tier) / tier)) + (j % tier === 0 && j > 0 ? 1 : 0));
        hw = Math.max(0, Math.min(hw, Math.round(wMax * k) + 1));
        var yy = t.base - trunkH - j;
        for (x = t.x - hw; x <= t.x + hw; x++) put(x, yy, t.far ? farT : (x <= t.x ? lightT : darkT));
      }
    });

    // small flowers on the near hills
    var fl = P.flowers.map(hex);
    for (var f = 0; f < sideW * 1.2; f++) {
      x = Math.floor(r() * W);
      if (!inSide(x) || H - nearTop[x] < 4) continue;
      put(x, nearTop[x] + 2 + Math.floor(r() * Math.min(10, H - nearTop[x] - 2)), fl[Math.floor(r() * fl.length)]);
    }

    // clouds in the upper corners
    var cl = hex(P.cloud), cs = hex(P.cloudShade);
    for (var c = 0; c < 4; c++) {
      var cw = Math.max(10, Math.min(28, Math.round(sideW * (0.55 + r() * 0.3))));
      var cx = Math.floor(r() * Math.max(1, sideW - cw));
      if (c % 2) cx = W - cw - cx;
      var cy = Math.floor(H * (0.05 + (c < 2 ? 0 : 0.2) + r() * 0.07));
      // two puffs on top of a flat base, with a shaded bottom edge
      var rows = [[0.42, 0.16], [0.36, 0.28], [0.22, 0.44], [0.16, 0.6], [0.1, 0.76],
                  [0.04, 0.9], [0, 1], [0, 1], [0.03, 0.94], [0.08, 0.84]];
      for (var row = 0; row < rows.length; row++) {
        var x0 = cx + Math.floor(cw * rows[row][0]), x1 = x0 + Math.floor(cw * rows[row][1]);
        for (x = x0; x < x1; x++) put(x, cy + row, row >= rows.length - 2 ? cs : cl);
      }
      var px = cx + Math.floor(cw * 0.62), pw = Math.floor(cw * 0.22);
      for (var pr = 0; pr < 3; pr++) {
        for (x = px - pr * 2; x < px + pw + pr * 2; x++) put(x, cy + 3 + pr, cl);
      }
    }

    // a few birds
    var bird = hex(P.bird);
    for (var bI = 0; bI < 4; bI++) {
      var bx = Math.floor(sideW * (0.3 + r() * 0.5)), by = Math.floor(H * (0.12 + r() * 0.25));
      if (bI % 2) bx = W - 1 - bx;
      put(bx - 1, by - 1, bird); put(bx, by, bird); put(bx + 1, by - 1, bird);
    }
    ctx.putImageData(img, 0, 0);
  }


  // Night sky: a diagonal milky way (dimmed behind the text column) and twinkling stars.
  var nightStars = [], nightShoot = null;
  function drawNightStatic(vw, scale) {
    var x, y, r = rng(42);
    var MW = P.milky.map(hex);
    var colHalf = Math.min(W * 0.5, 440 / scale), cx = W / 2;
    // band from bottom-left to top-right
    var x0 = 0, y0 = H * 0.95, x1 = W, y1 = H * 0.05;
    var lx = x1 - x0, ly = y1 - y0, len = Math.sqrt(lx * lx + ly * ly);
    var bw = Math.max(H, W * 0.5) * 0.16;
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        var d = ((x - x0) * ly - (y - y0) * lx) / len;
        var along = ((x - x0) * lx + (y - y0) * ly) / len;
        var n = 0.6 + 0.25 * Math.sin(along * 0.11 + d * 0.07) + 0.15 * Math.sin(along * 0.29 - d * 0.21 + 1.3);
        var core = Math.exp(-(d / bw) * (d / bw));
        var dust = Math.exp(-((d - bw * 0.15) / (bw * 0.18)) * ((d - bw * 0.15) / (bw * 0.18))) * (0.5 + 0.5 * Math.sin(along * 0.05));
        var side = Math.min(1, Math.abs(x - cx) / colHalf);
        var dim = 0.35 + 0.65 * side * side;
        var t = Math.max(0, Math.min(1, (core * n - dust * 0.35) * dim));
        var skyC = dither(SKY, y / H, x, y);
        MW[0] = skyC; // milky way fades into the local sky colour
        put(x, y, t > 0.02 ? dither(MW, t, x, y) : skyC);
      }
    }
    staticScene = new Uint8ClampedArray(buf);

    // stars, denser inside the milky way
    var SC = P.stars.map(hex);
    nightStars = [];
    var target = Math.round(W * H * 0.014);
    for (var tries = 0; nightStars.length < target && tries < target * 6; tries++) {
      x = Math.floor(r() * W); y = Math.floor(r() * H);
      var dd = ((x - x0) * ly - (y - y0) * lx) / len;
      var inBand = Math.exp(-(dd / bw) * (dd / bw));
      if (r() > 0.35 + 0.65 * inBand) continue;
      var big = r() < 0.06;
      nightStars.push({
        x: x, y: y, c: SC[Math.floor(r() * SC.length)],
        base: big ? 0.9 + r() * 0.1 : 0.35 + r() * 0.55,
        big: big,
        speed: 0.6 + r() * 1.8,
        phase: r() * Math.PI * 2,
        depth: r() < 0.5 ? 0.25 : 0.5 + r() * 0.45
      });
    }
  }

  function blend(x, y, c, a) {
    if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
    var i = (y * W + x) * 4;
    buf[i] += (c[0] - buf[i]) * a; buf[i + 1] += (c[1] - buf[i + 1]) * a; buf[i + 2] += (c[2] - buf[i + 2]) * a;
  }

  function drawNightFrame(t) {
    buf.set(staticScene);
    for (var k = 0; k < nightStars.length; k++) {
      var s = nightStars[k];
      var tw = reduce ? 1 : 0.5 + 0.5 * Math.sin(t * s.speed + s.phase);
      var a = s.base * (1 - s.depth * (1 - tw));
      blend(s.x, s.y, s.c, a);
      if (s.big) {
        var arm = a * 0.45;
        blend(s.x - 1, s.y, s.c, arm); blend(s.x + 1, s.y, s.c, arm);
        blend(s.x, s.y - 1, s.c, arm); blend(s.x, s.y + 1, s.c, arm);
      }
    }
    // an occasional shooting star
    if (nightShoot) {
      var p = (t - nightShoot.t0) / nightShoot.dur;
      if (p >= 1) nightShoot = null;
      else {
        var hx = nightShoot.x + nightShoot.dx * p, hy = nightShoot.y + nightShoot.dy * p;
        for (var j = 0; j < 10; j++) {
          blend(Math.round(hx - nightShoot.dx * 0.03 * j), Math.round(hy - nightShoot.dy * 0.03 * j), [255, 255, 255], (1 - j / 10) * Math.sin(p * Math.PI));
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function startNight() {
    var last = 0;
    function loop(ms) {
      requestAnimationFrame(loop);
      if (document.hidden || ms - last < 90) return;
      last = ms;
      var t = ms / 1000;
      if (!nightShoot && Math.random() < 0.006) {
        var fromLeft = Math.random() < 0.5;
        nightShoot = {
          t0: t, dur: 0.9,
          x: fromLeft ? W * (0.05 + Math.random() * 0.15) : W * (0.8 + Math.random() * 0.15),
          y: H * (0.05 + Math.random() * 0.25),
          dx: (fromLeft ? 1 : -1) * W * 0.12, dy: H * 0.12
        };
      }
      drawNightFrame(t);
    }
    requestAnimationFrame(loop);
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
    if (P.scene === 'forest') { drawForest(vw, scale); return; }
    if (P.scene === 'night') { drawNightStatic(vw, scale); drawNightFrame(performance.now() / 1000); return; }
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

  if (!reduce && P.scene === 'night') startNight();
  if (!reduce && !P.scene) {
    setInterval(function () {
      if (document.hidden) return;
      frame = (frame + 1) % 6;
      drawSea();
    }, 500);
  }
})();
