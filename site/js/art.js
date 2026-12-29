// Pixel art. Everything is filled rectangles on a small canvas that CSS scales up.
(function (root) {
  const VIEW_W = 48, VIEW_H = 26;
  const COLORS = { gate: '#5ec8ff', lobby: '#ffd166', bay: '#ff9f5e', park: '#c79bff', house: '#6ff0b0' };

  // Darken a #rrggbb colour: k = 1 keeps it, 0 is black.
  const shade = (hex, k) => '#' + [1, 3, 5].map((i) =>
    Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
  const PALETTE = {};
  for (const id in COLORS) {
    const c = COLORS[id];
    PALETTE[id] = { hi: c, mid: shade(c, 0.62), low: shade(c, 0.36), dark: shade(c, 0.2), bg: shade(c, 0.11) };
  }

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  // 0 -> 1 while t goes from a to b, then stays.
  const ramp = (t, a, b) => clamp((t - a) / (b - a), 0, 1);

  function sideCar(p, c, x, y) {
    p(c.hi, x, y + 3, 14, 4);
    p(c.hi, x + 3, y, 7, 3);
    p(c.dark, x + 4, y + 1, 2, 2);
    p(c.dark, x + 7, y + 1, 2, 2);
    p('#ffffff', x + 13, y + 4, 1, 1);
    p(c.dark, x + 2, y + 6, 3, 2);
    p(c.dark, x + 9, y + 6, 3, 2);
  }

  function person(p, color, x, y, step) {
    p(color, x + 1, y, 2, 2);
    p(color, x, y + 3, 4, 4);
    if (step) { p(color, x, y + 7, 1, 3); p(color, x + 3, y + 7, 1, 3); } else p(color, x + 1, y + 7, 2, 3);
  }

  // What each camera films: (p, colours, seconds). p fills a rect inside the 48x26 view.
  const SCENES = {
    gate(p, c, time) {
      const t = time % 9;
      p(c.dark, 0, 0, 48, 17);
      p(c.low, 0, 15, 48, 2);
      p(c.low, 3, 7, 1, 8); p(c.mid, 2, 5, 3, 3);
      p(c.bg, 0, 17, 48, 9);
      for (let x = 0; x < 48; x += 8) p(c.low, x, 24, 4, 1);
      p(c.mid, 36, 5, 9, 12); p(c.hi, 38, 8, 5, 4); p(c.low, 35, 4, 11, 1);
      const x = t < 5 ? -15 + 25 * ramp(t, 0.5, 2.5) : 10 + 42 * ramp(t, 5, 7.6);
      sideCar(p, c, Math.round(x), 14);
      const up = ramp(t, 3.2, 4.4) - ramp(t, 7.6, 8.6);
      p('#ffffff', 31, 12, 2, 10);
      for (let i = 0; i < 7; i++) {
        const a = up * Math.PI / 2;
        p(i % 2 ? '#ff5f5f' : '#ffffff', Math.round(29 - i * 3 * Math.cos(a)), Math.round(13 - i * 2 * Math.sin(a)), 3, 1);
      }
    },
    lobby(p, c, time) {
      const t = time % 8;
      p(c.dark, 0, 0, 48, 21);
      p(c.low, 0, 21, 48, 5); p(c.mid, 0, 21, 48, 1);
      p(c.mid, 17, 4, 16, 17); p(c.bg, 19, 6, 12, 15);
      const open = Math.round(5 * (ramp(t, 0.6, 1.4) - ramp(t, 3, 3.8)));
      if (open > 0) p(c.hi, 25 - open, 6, open * 2, 15);
      p(c.low, 19, 6, 6 - open, 15); p(c.low, 25 + open, 6, 6 - open, 15);
      p(open ? '#ffffff' : c.hi, 24, 1, 2, 2);
      p(c.mid, 41, 17, 5, 4); p(c.hi, 42, 11, 3, 6); p(c.hi, 40, 12, 2, 2); p(c.hi, 45, 13, 2, 2);
      p(c.mid, 1, 15, 10, 7); p(c.hi, 1, 14, 11, 1);
      if (t > 1.6 && t < 7.4) {
        const x = 23 - 30 * ramp(t, 2.2, 7.2);
        person(p, '#ffffff', Math.round(x), 14, t > 2.2 && Math.floor(t * 5) % 2);
      }
    },
    bay(p, c, time) {
      const t = time % 9;
      p(c.dark, 0, 0, 48, 20);
      p(c.low, 0, 20, 48, 6);
      for (let x = 0; x < 48; x += 6) p(c.hi, x, 21, 3, 1);
      p(c.mid, 3, 2, 22, 18); p(c.bg, 5, 4, 18, 16);
      const shut = Math.round(16 * (1 - ramp(t, 0.3, 1.5) + ramp(t, 7.4, 8.6)));
      for (let y = 0; y < shut; y++) p(y % 3 ? c.low : c.mid, 5, 4 + y, 18, 1);
      p(c.mid, 38, 12, 8, 8); p(c.hi, 38, 15, 8, 1); p(c.mid, 39, 5, 6, 7); p(c.hi, 39, 8, 6, 1);
      const into = ramp(t, 1.6, 3.8) - ramp(t, 4.6, 7);
      const x = Math.round(36 - 24 * into);
      if (t > 1.2 && t < 7.4) {
        p(c.hi, x, 14, 9, 6); p(c.hi, x + 2, 9, 1, 5); p(c.hi, x + 7, 9, 1, 5); p(c.hi, x + 2, 8, 6, 1);
        p('#ffffff', x + 4, 10, 2, 4);
        p('#ffffff', x - 1, 9, 1, 12); p('#ffffff', x - 6, 20, 6, 1);
        p(c.bg, x + 1, 20, 2, 2); p(c.bg, x + 6, 20, 2, 2);
        if (t < 4.2) { p(c.mid, x - 6, 14, 5, 6); p('#ffffff', x - 4, 14, 1, 6); }
      }
      if (t >= 4.2 && t < 8.4) { p(c.mid, 6, 14, 5, 6); p('#ffffff', 8, 14, 1, 6); }
    },
    park(p, c, time) {
      const t = time % 10;
      p(c.bg, 0, 0, 48, 26);
      for (let x = 3; x < 48; x += 10) p(c.mid, x, 0, 1, 12);
      const top = (x, y, col) => { p(col, x, y, 6, 10); p(c.bg, x + 1, y + 2, 4, 2); p(c.bg, x + 1, y + 7, 4, 1); };
      top(5, 1, c.low); top(35, 1, c.mid); top(15, 1, c.low);
      for (let x = 1; x < 48; x += 8) p(c.low, x, 24, 4, 1);
      const inn = ramp(t, 3, 4.4) - ramp(t, 7, 8.2);
      if (inn > 0) top(25, Math.round(14 - 13 * inn), c.hi);
      else {
        const x = Math.round(t < 5 ? -11 + 35 * ramp(t, 0.4, 3) : 24 + 28 * ramp(t, 8.2, 9.8));
        p(c.hi, x, 15, 10, 6); p(c.bg, x + 2, 16, 1, 4); p(c.bg, x + 6, 16, 2, 4);
        p('#ffffff', x + 9, 15, 1, 1); p('#ffffff', x + 9, 20, 1, 1);
      }
    },
    house(p, c, time) {
      const t = time % 8;
      p(c.dark, 0, 0, 48, 21); p(c.low, 0, 21, 48, 5);
      for (const sx of [2, 18, 34]) {
        p(c.mid, sx, 2, 1, 19); p(c.mid, sx + 12, 2, 1, 19);
        for (const [sy, seed] of [[8, 1], [15, 2]]) {
          p(c.mid, sx, sy, 13, 1);
          p(c.hi, sx + 2, sy - 4, 4, 4);
          if ((sx + seed) % 4 !== 0) p(c.low, sx + 7, sy - 5, 4, 5);
        }
      }
      const there = t < 4;
      const x = Math.round(there ? -10 + 32 * ramp(t, 0, 3.4) : 22 + 30 * ramp(t, 4.4, 8));
      p('#ffffff', x, 20, 9, 3); p(c.bg, x + 1, 23, 2, 1); p(c.bg, x + 6, 23, 2, 1);
      p(c.hi, x + 2, 15, 5, 5); p(c.dark, x + 4, 15, 1, 5);
      if (Math.floor(time * 3) % 2) p('#ff5f5f', x + 8, 19, 1, 1);
    },
  };

  function clipped(ctx, x, y, draw) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, VIEW_W, VIEW_H);
    ctx.clip();
    draw((color, px, py, w, h) => { ctx.fillStyle = color; ctx.fillRect(x + px, y + py, w, h); });
    ctx.restore();
  }

  const drawScene = (ctx, id, x, y, time) =>
    clipped(ctx, x, y, (p) => SCENES[id](p, PALETTE[id], time));

  // Lens blocked: used on the site side when the camera is unplugged.
  function drawUnplugged(ctx, x, y, t) {
    clipped(ctx, x, y, (p) => {
      p('#160808', 0, 0, VIEW_W, VIEW_H);
      const c = t.err;
      p(c, 9, 12, 8, 2); p(c, 17, 9, 5, 8); p(c, 22, 10, 3, 1); p(c, 22, 15, 3, 1);
      p(c, 28, 9, 4, 8); p(c, 32, 12, 8, 2);
    });
  }

  // Server side: nothing arriving, so static.
  function drawStatic(ctx, x, y, time) {
    clipped(ctx, x, y, (p) => {
      p('#0c0c0c', 0, 0, VIEW_W, VIEW_H);
      let seed = Math.floor(time * 10) * 7919 + x * 31 + y;
      for (let i = 0; i < 90; i++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        const px = (seed >> 8) % VIEW_W, py = (seed >> 16) % VIEW_H;
        p(i % 3 ? '#2c2c2c' : '#565656', px, py, 2, 1);
      }
    });
  }

  // Meowch, from the portfolio, facing right.
  const CAT = ['...........#...#', '...........##.##', '...........#####', '...........#o#o#', '...........#####',
    '.........######.', '........#######.', '........#######.', '.#......#######.', '.#......#######.',
    '..#.....#######.', '...######.#.#...'];
  function drawCat(ctx, x, y, time, color) {
    const blink = time % 4 > 3.8;
    ctx.fillStyle = color;
    CAT.forEach((row, j) => [...row].forEach((ch, i) => {
      if (ch === '#' || (ch === 'o' && blink)) {
        // The tail tip flicks now and then.
        const flick = i < 2 && j < 10 && time % 5 > 4.4 ? 1 : 0;
        ctx.fillRect(x + i - flick, y + j, 1, 1);
      }
    }));
  }

  root.WinstreamArt = { VIEW_W, VIEW_H, COLORS, shade, drawScene, drawUnplugged, drawStatic, drawCat };
})(window);
