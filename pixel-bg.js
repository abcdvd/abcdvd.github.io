// Pixel-art sunset background. Usage: <canvas id="bg" data-theme="vivid|forest|night"; night follows <html data-mode="dark|light">></canvas>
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


  // Night sky, drawn at full screen resolution: a soft milky way and twinkling stars,
  // both fading out behind the centre column where the text is.
  var night = null, nightShoot = null;
  var COLUMN_HALF = 380; // css px from the centre that stays clear for the text

  function scrollTop() { return window.pageYOffset || document.documentElement.scrollTop || 0; }

  function smooth(a, b, x) {
    var t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  function setupNight() {
    var light = document.documentElement.getAttribute('data-mode') === 'light';
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var vw = window.innerWidth, vh = window.innerHeight;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    // the scene covers the whole page so it scrolls with the content
    var dh = Math.max(document.documentElement.scrollHeight, vh);
    var ls = Math.min(dpr, 8000 / dh); // keep the pre-rendered layer within canvas size limits
    var r = rng(42), cx = vw / 2;
    // how visible things are at a given x: low over the text column, full at the sides
    var narrow = vw < 2 * COLUMN_HALF + 160;
    function vis(x) {
      if (narrow) return 0.35;
      return 0.06 + 0.94 * smooth(COLUMN_HALF - 40, COLUMN_HALF + 140, Math.abs(x - cx));
    }

    // static layer: sky gradient + milky way
    var layer = document.createElement('canvas');
    layer.width = Math.round(vw * ls); layer.height = Math.round(dh * ls);
    var g = layer.getContext('2d');
    g.scale(ls, ls);
    var sky = g.createLinearGradient(0, 0, 0, dh);
    if (light) {
      sky.addColorStop(0, '#c4d8f0'); sky.addColorStop(0.55, '#e3eaf4'); sky.addColorStop(1, '#f6f1e9');
    } else {
      sky.addColorStop(0, '#080c1a'); sky.addColorStop(1, '#121833');
    }
    g.fillStyle = sky; g.fillRect(0, 0, vw, dh);

    var mw = document.createElement('canvas');
    mw.width = layer.width; mw.height = layer.height;
    var m = mw.getContext('2d');
    m.scale(ls, ls);
    m.globalCompositeOperation = light ? 'source-over' : 'lighter';
    var x0 = -vw * 0.05, y0 = dh, x1 = vw * 1.05, y1 = 0;
    // keep the haze density per screen the same however long the page is
    var pages = Math.sqrt((x1 - x0) * (x1 - x0) + dh * dh) / Math.sqrt((x1 - x0) * (x1 - x0) + vh * vh);
    var band = Math.max(vw, vh) * 0.11;
    // light mode: a pastel haze along the same diagonal instead of the milky way
    var tints = light ? ['255,255,255', '255,222,200', '222,214,250', '255,240,225']
                      : ['120,100,200', '90,110,210', '170,120,200', '110,130,220'];
    for (var i = 0; i < 260 * pages; i++) {
      var t = r(), off = (r() + r() + r() - 1.5) * band;
      var bx = x0 + (x1 - x0) * t - off * 0.5, by = y0 + (y1 - y0) * t - off * 0.85;
      var rad = band * (0.35 + r() * 0.9);
      var gr = m.createRadialGradient(bx, by, 0, bx, by, rad);
      gr.addColorStop(0, 'rgba(' + tints[i % tints.length] + ',' + (light ? 0.07 + r() * 0.07 : 0.05 + r() * 0.05) + ')');
      gr.addColorStop(1, 'rgba(' + tints[i % tints.length] + ',0)'); // fade in the same colour, not toward black
      m.fillStyle = gr; m.fillRect(bx - rad, by - rad, rad * 2, rad * 2);
    }
    // darker dust lane slightly off the band's centre
    m.globalCompositeOperation = 'source-over';
    for (var j = 0; !light && j < 90 * pages; j++) {
      var tt = r(), o2 = (r() - 0.5) * band * 0.5 + band * 0.12;
      var dx = x0 + (x1 - x0) * tt - o2 * 0.5, dy = y0 + (y1 - y0) * tt - o2 * 0.85;
      var dr = band * (0.15 + r() * 0.3);
      var dg = m.createRadialGradient(dx, dy, 0, dx, dy, dr);
      dg.addColorStop(0, 'rgba(8,12,26,' + (0.18 + r() * 0.12) + ')');
      dg.addColorStop(1, 'rgba(8,12,26,0)');
      m.fillStyle = dg; m.fillRect(dx - dr, dy - dr, dr * 2, dr * 2);
    }
    // erase the milky way behind the text column
    if (!narrow) {
      m.globalCompositeOperation = 'destination-out';
      var hole = m.createLinearGradient(0, 0, vw, 0);
      var a0 = (cx - COLUMN_HALF - 140) / vw, a1 = (cx - COLUMN_HALF + 40) / vw;
      hole.addColorStop(0, 'rgba(0,0,0,0)');
      hole.addColorStop(Math.max(0, a0), 'rgba(0,0,0,0)');
      hole.addColorStop(Math.max(0, a1), 'rgba(0,0,0,0.92)');
      hole.addColorStop(Math.min(1, 1 - a1), 'rgba(0,0,0,0.92)');
      hole.addColorStop(Math.min(1, 1 - a0), 'rgba(0,0,0,0)');
      hole.addColorStop(1, 'rgba(0,0,0,0)');
      m.fillStyle = hole; m.fillRect(0, 0, vw, dh);
    } else {
      m.globalCompositeOperation = 'destination-out';
      m.fillStyle = 'rgba(0,0,0,0.55)'; m.fillRect(0, 0, vw, dh);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(mw, 0, 0);

    // stars, denser along the milky way, sparse behind the text
    // dark: stars / light: soft sparkles
    var colors = light ? ['226,170,92', '150,138,222', '255,255,255', '118,166,228']
                       : ['255,255,255', '214,228,255', '255,236,204', '232,220,255'];
    var stars = [], count = Math.round(vw * dh / (light ? 3200 : 1100));
    var lx = x1 - x0, ly = y1 - y0, len = Math.sqrt(lx * lx + ly * ly);
    for (var tries = 0; stars.length < count && tries < count * 8; tries++) {
      var sx = r() * vw, sy = r() * dh;
      var d = ((sx - x0) * ly - (sy - y0) * lx) / len;
      var inBand = Math.exp(-(d / band) * (d / band));
      var v = vis(sx);
      if (r() > (0.3 + 0.7 * inBand) * (0.15 + 0.85 * v)) continue;
      var big = r() < 0.05;
      stars.push({
        x: sx, y: sy, v: v,
        size: light ? (big ? 2.2 + r() * 1.2 : 0.7 + r() * 0.8) : (big ? 1.3 + r() * 0.6 : 0.45 + r() * 0.75),
        c: colors[Math.floor(r() * colors.length)],
        base: big ? 0.95 : 0.35 + r() * 0.6,
        big: light ? r() < 0.25 : big, speed: 0.6 + r() * 1.8, phase: r() * Math.PI * 2,
        depth: r() < 0.5 ? 0.3 : 0.55 + r() * 0.4
      });
    }
    night = { layer: layer, stars: stars, light: light, dpr: dpr, ls: ls, vw: vw, vh: vh, dh: dh, vis: vis,
              flocks: [], plane: null, nextFlock: 0, nextPlane: 0, started: false };
  }

  function sparkle(x, y, size, color, a) {
    ctx.fillStyle = 'rgba(' + color + ',' + a + ')';
    ctx.beginPath();
    ctx.moveTo(x, y - size * 2.2);
    ctx.quadraticCurveTo(x, y, x + size * 2.2, y);
    ctx.quadraticCurveTo(x, y, x, y + size * 2.2);
    ctx.quadraticCurveTo(x, y, x - size * 2.2, y);
    ctx.quadraticCurveTo(x, y, x, y - size * 2.2);
    ctx.fill();
  }

  // ---- light mode: birds and the odd aeroplane crossing the sky ----
  function spawnFlock(n, t, initial) {
    var fromLeft = Math.random() < 0.5, dir = fromLeft ? 1 : -1;
    var count = 2 + Math.floor(Math.random() * 3), birds = [];
    for (var i = 0; i < count; i++) {
      var row = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
      birds.push({
        bx: -dir * row * (34 + Math.random() * 22),            // V formation behind the leader
        by: side * row * (20 + Math.random() * 14) + (Math.random() - 0.5) * 12,
        size: 6 + Math.random() * 3,
        flap: 4.5 + Math.random() * 2, ph: Math.random() * 6.3
      });
    }
    var startX = initial ? (fromLeft ? n.vw * 0.12 : n.vw * 0.88) : (fromLeft ? -80 : n.vw + 80);
    n.flocks.push({ x0: startX, y: scrollTop() + n.vh * (0.12 + Math.random() * 0.6), dir: dir,
                    speed: 18 + Math.random() * 14, t0: t, birds: birds, bob: Math.random() * 6.3 });
  }

  function spawnPlane(n, t) {
    var fromLeft = Math.random() < 0.5;
    n.plane = { x0: fromLeft ? -40 : n.vw + 40, y0: scrollTop() + n.vh * (0.05 + Math.random() * 0.12),
                dir: fromLeft ? 1 : -1, speed: 34 + Math.random() * 10, climb: -0.02 - Math.random() * 0.03, t0: t };
  }

  function drawBird(x, y, s, flap, a) {
    var w = Math.sin(flap);             // -1..1 wing beat
    var tipY = y - s * (0.15 + 0.55 * w);
    ctx.strokeStyle = 'rgba(62,72,98,' + a + ')';
    ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x - s, tipY);
    ctx.quadraticCurveTo(x - s * 0.45, y - s * 0.35 * (1 - w), x, y);
    ctx.quadraticCurveTo(x + s * 0.45, y - s * 0.35 * (1 - w), x + s, tipY);
    ctx.stroke();
  }

  function drawFliers(n, t) {
    if (!n.started) {
      n.started = true;
      spawnFlock(n, t, true);
      n.nextFlock = t + 40 + Math.random() * 30;
      n.nextPlane = t + 6 + Math.random() * 8;
    }
    if (!reduce) {
      if (t > n.nextFlock && n.flocks.length < 1) { spawnFlock(n, t, false); n.nextFlock = t + 45 + Math.random() * 35; }
      if (t > n.nextPlane && !n.plane) { spawnPlane(n, t); n.nextPlane = t + 45 + Math.random() * 35; }
    }
    var el = reduce ? 0 : 1;

    // aeroplane with a fading contrail
    if (n.plane) {
      var p = n.plane, d = (t - p.t0) * p.speed * el;
      var px = p.x0 + p.dir * d, py = p.y0 + p.climb * d;
      if ((p.dir > 0 && px > n.vw + 60) || (p.dir < 0 && px < -60)) n.plane = null;
      else {
        var va = 0.3 + 0.7 * n.vis(px);
        var len = Math.min(d, 460);
        var tx = px - p.dir * len, ty = py - p.climb * len;
        for (var off = -1.6; off <= 1.6; off += 3.2) {
          var cg = ctx.createLinearGradient(tx, ty, px, py);
          cg.addColorStop(0, 'rgba(255,255,255,0)');
          cg.addColorStop(1, 'rgba(255,255,255,' + 0.85 * va + ')');
          ctx.strokeStyle = cg; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(tx, ty + off); ctx.lineTo(px - p.dir * 8, py + off); ctx.stroke();
        }
        ctx.save();
        ctx.translate(px, py); ctx.scale(p.dir * 1.35, 1.35); ctx.rotate(Math.atan(p.climb));
        ctx.fillStyle = 'rgba(70,82,112,' + 0.75 * va + ')';
        ctx.beginPath();                        // fuselage
        ctx.ellipse(0, 0, 8, 1.4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath();                        // wings
        ctx.moveTo(1.5, 0); ctx.lineTo(-3, -6); ctx.lineTo(-4.5, -6); ctx.lineTo(-2, 0);
        ctx.lineTo(-4.5, 6); ctx.lineTo(-3, 6); ctx.closePath(); ctx.fill();
        ctx.beginPath();                        // tail
        ctx.moveTo(-6, 0); ctx.lineTo(-8.5, -3.5); ctx.lineTo(-9, -3.5); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }

    // bird flocks
    for (var f = n.flocks.length - 1; f >= 0; f--) {
      var fl = n.flocks[f], dist = (t - fl.t0) * fl.speed * el;
      var lx = fl.x0 + fl.dir * dist, ly = fl.y + Math.sin(t * 0.5 + fl.bob) * 6 * el;
      if ((fl.dir > 0 && lx > n.vw + 200) || (fl.dir < 0 && lx < -200)) { n.flocks.splice(f, 1); continue; }
      for (var b = 0; b < fl.birds.length; b++) {
        var bd = fl.birds[b], x = lx + bd.bx, y = ly + bd.by + Math.sin(t * 0.9 + bd.ph) * 2 * el;
        drawBird(x, y, bd.size, t * bd.flap * el + bd.ph, 0.7 * (0.12 + 0.88 * n.vis(x)));
      }
    }
  }

  function drawNight(t) {
    if (!night) return;
    var n = night;
    var sy = Math.max(0, Math.min(scrollTop(), n.dh - n.vh));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(n.layer, 0, sy * n.ls, n.layer.width, n.vh * n.ls, 0, 0, canvas.width, canvas.height);
    ctx.setTransform(n.dpr, 0, 0, n.dpr, 0, -sy * n.dpr); // draw in page coordinates
    if (n.light) drawFliers(n, t);
    for (var k = 0; k < n.stars.length; k++) {
      var s = n.stars[k];
      if (s.y < sy - 20 || s.y > sy + n.vh + 20) continue;
      var tw = reduce ? 1 : 0.5 + 0.5 * Math.sin(t * s.speed + s.phase);
      var a = s.base * (1 - s.depth * (1 - tw)) * s.v;
      if (a < 0.02) continue;
      if (n.light) {
        if (s.big) sparkle(s.x, s.y, s.size, s.c, a * 0.8);
        else { ctx.fillStyle = 'rgba(' + s.c + ',' + a * 0.7 + ')'; ctx.beginPath(); ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2); ctx.fill(); }
        continue;
      }
      if (s.big) {
        var glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.size * 5);
        glow.addColorStop(0, 'rgba(' + s.c + ',' + (a * 0.35) + ')');
        glow.addColorStop(1, 'rgba(' + s.c + ',0)');
        ctx.fillStyle = glow;
        ctx.fillRect(s.x - s.size * 5, s.y - s.size * 5, s.size * 10, s.size * 10);
      }
      ctx.fillStyle = 'rgba(' + s.c + ',' + a + ')';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2); ctx.fill();
    }
    if (nightShoot) {
      var p = (t - nightShoot.t0) / nightShoot.dur;
      if (p >= 1) nightShoot = null;
      else {
        var hx = nightShoot.x + nightShoot.dx * p, hy = nightShoot.y + nightShoot.dy * p;
        var tx = hx - nightShoot.dx * 0.35, ty = hy - nightShoot.dy * 0.35;
        var lg = ctx.createLinearGradient(tx, ty, hx, hy);
        var fade = Math.sin(p * Math.PI);
        lg.addColorStop(0, 'rgba(255,255,255,0)');
        lg.addColorStop(1, 'rgba(255,255,255,' + (0.85 * fade) + ')');
        ctx.strokeStyle = lg; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
      }
    }
  }

  function startNight() {
    var last = 0;
    function loop(ms) {
      requestAnimationFrame(loop);
      if (document.hidden || ms - last < 66) return;
      last = ms;
      var t = ms / 1000;
      if (!nightShoot && night && !night.light && Math.random() < 0.004) {
        var fromLeft = Math.random() < 0.5, vw = night.vw, vh = night.vh;
        var side = Math.max(60, vw / 2 - COLUMN_HALF - 40);
        nightShoot = {
          t0: t, dur: 0.9,
          x: fromLeft ? side * (0.1 + Math.random() * 0.4) : vw - side * (0.1 + Math.random() * 0.4),
          y: scrollTop() + vh * (0.05 + Math.random() * 0.25),
          dx: (fromLeft ? 1 : -1) * side * 0.6, dy: vh * 0.15
        };
      }
      drawNight(t);
    }
    requestAnimationFrame(loop);
  }

  function setup() {
    if (P.scene === 'night') { setupNight(); drawNight(performance.now() / 1000); return; }
    var vw = window.innerWidth, vh = window.innerHeight;
    var scale = Math.max(4, Math.round(vw / 240));
    W = Math.ceil(vw / scale);
    H = Math.ceil(vh / scale);
    canvas.width = W;
    canvas.height = H;
    img = ctx.createImageData(W, H);
    buf = img.data;
    if (P.scene === 'forest') { drawForest(vw, scale); return; }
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

  if (P.scene === 'night') {
    window.setSkyMode = function (mode) {
      document.documentElement.setAttribute('data-mode', mode);
      try { localStorage.setItem('mode', mode); } catch (e) {}
      nightShoot = null;
      setup();
    };
  }
  if (P.scene === 'night') {
    var pending = false;
    window.addEventListener('scroll', function () {
      if (pending) return;
      pending = true;
      requestAnimationFrame(function () { pending = false; drawNight(performance.now() / 1000); });
    }, { passive: true });
    // rebuild when the page height changes (fonts/images loading)
    if (window.ResizeObserver) {
      new ResizeObserver(function () {
        if (night && Math.abs(Math.max(document.documentElement.scrollHeight, window.innerHeight) - night.dh) > 40) setup();
      }).observe(document.body);
    }
  }
  if (!reduce && P.scene === 'night') startNight();
  if (!reduce && !P.scene) {
    setInterval(function () {
      if (document.hidden) return;
      frame = (frame + 1) % 6;
      drawSea();
    }, 500);
  }
})();
