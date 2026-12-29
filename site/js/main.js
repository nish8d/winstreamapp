// Draws the scene and connects it to the simulation and the buttons.
(function () {
  const { createSim, createStory, caption } = window.Winstream;
  const art = window.WinstreamArt;
  const { VIEW_W, VIEW_H, COLORS } = art;
  const $ = (id) => document.getElementById(id);
  const scene = $('scene'), canvas = $('canvas'), ctx = canvas.getContext('2d');

  const SPEED = 4;        // simulated seconds per real second
  const TRAVEL = 3.2;     // real seconds a packet takes from camera to server
  const SPACING = 0.42;   // real seconds between packets
  const LOG_LINES = 5;

  const css = getComputedStyle(document.documentElement);
  const theme = {};
  for (const name of ['bg', 'fg', 'accent', 'dim', 'err', 'panel']) theme[name] = css.getPropertyValue('--' + name).trim();

  const sim = createSim();
  const story = createStory(sim);
  let clock = 20;         // real seconds of animation; starts mid-scene so nothing is empty
  let playing = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let packets = [];
  const nextPacket = {}, lastArrival = {};

  // ---- layout: art pixels, recomputed on resize ----
  let L;
  function layout() {
    const dpr = window.devicePixelRatio || 1;
    const cssW = scene.clientWidth;
    const compact = cssW < 680;
    // Whole-number scale keeps every art pixel the same size.
    const scale = Math.max(1, Math.floor((cssW * dpr) / (compact ? 196 : 330)));
    const W = Math.floor((cssW * dpr) / scale);
    const pitch = compact ? 40 : 33, top = 4;
    const H = top + pitch * 5;
    const pcW = compact ? 38 : 62, pcH = 36;
    const rackX = W - 58;
    const cable = compact ? 52 : 70;
    const pcX = Math.round((cable + rackX - pcW) / 2);
    const mid = (i) => top + pitch * i + VIEW_H / 2;
    const pcY = mid(2) - 18;
    const gap = pcX - cable;
    const turns = [5, compact ? 10 : 12, compact ? 10 : 12, compact ? 10 : 12, 5].map((d) => Math.min(d, gap - 6));
    const rows = sim.cams.map((cam, i) => {
      const y = mid(i), port = pcY + 8 + i * 5, d = turns[i], right = pcX + pcW;
      const points = [[cable, y], [pcX - d, y], [pcX - d, port], [right + d, port], [right + d, y], [rackX, y]];
      let length = 0;
      const legs = points.slice(1).map((b, k) => {
        const a = points[k], len = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
        const leg = { a, b, start: length, len };
        length += len;
        return leg;
      });
      return { cam, y: top + pitch * i, mid: y, port, points, legs, length };
    });
    const cloud = { x: Math.round((pcX + pcW + 15 + rackX) / 2), y: mid(2) };
    L = { W, H, cloud, pitch, compact, pcX, pcY, pcW, pcH, rackX, cable, rows, px: scale / dpr };
    canvas.width = W * scale;
    canvas.height = H * scale;
    canvas.style.width = W * L.px + 'px';
    canvas.style.height = H * L.px + 'px';
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    scene.style.height = H * L.px + 'px';
    scene.classList.toggle('compact', compact);

    rows.forEach((row) => {
      const b = buttons[row.cam.id];
      Object.assign(b.style, {
        left: 0, top: (row.y - 2) * L.px + 'px',
        width: (compact ? VIEW_W + 4 : Math.min(cable + 40, pcX - 14)) * L.px + 'px',
        height: (pitch - 1) * L.px + 'px',
      });
      b.style.setProperty('--text-x', (compact ? 3 : cable + 2) * L.px + 'px');
    });
    Object.assign($('pc-label').style, {
      left: (pcX + pcW / 2) * L.px + 'px', top: (pcY + pcH + 10) * L.px + 'px',
    });
    Object.assign($('net-label').style, { left: cloud.x * L.px + 'px', top: (cloud.y + 3) * L.px + 'px' });
    draw();
  }

  // ---- drawing ----
  const rect = (c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };

  function drawCamera(row) {
    const { cam, y } = row;
    rect(cam.plugged ? theme.dim : theme.err, 1, y - 1, VIEW_W + 2, VIEW_H + 2);
    if (cam.plugged) art.drawScene(ctx, cam.id, 2, y, clock);
    else art.drawUnplugged(ctx, 2, y, theme);
    if (cam.plugged && clock % 1.4 < 0.9) rect('#ff3b3b', 46, y + 2, 2, 2);
    if (!L.compact) { // the camera itself, watching the view
      const m = row.mid;
      rect(theme.fg, 57, m - 4, 10, 6);
      rect(theme.dim, 55, m - 3, 2, 4);
      rect(theme.bg, 55, m - 2, 1, 2);
      rect(theme.dim, 61, m + 2, 2, 4);
      rect(theme.dim, 58, m + 6, 8, 1);
      rect(cam.plugged ? COLORS[cam.id] : theme.err, 64, m - 3, 2, 1);
    }
  }

  // The internet: circles rasterised to pixels, flat at the bottom, with an outline.
  const PUFFS = [[-17, 5, 8], [-8, -3, 11], [5, -7, 13], [17, 3, 9]];
  function drawCloud() {
    if (L.compact) return;
    const { x: cx, y: cy } = L.cloud, base = 14;
    const inside = (x, y, grow) => y <= base + grow &&
      (PUFFS.some(([px, py, r]) => (x - px) ** 2 + (y - py) ** 2 <= (r + grow) ** 2) ||
        (y >= 2 && Math.abs(x) <= 21 + grow));
    for (const grow of [1, 0]) {
      for (let y = -26; y <= base + grow; y++) {
        for (let x = -37; x <= 37; x++) if (inside(x, y, grow)) rect(grow ? theme.dim : theme.panel, cx + x, cy + y, 1, 1);
      }
    }
  }

  function drawLanes(row) {
    const { cam } = row;
    const up = cam.state === 'live';
    row.legs.forEach(({ a, b }) => {
      rect(up ? art.shade(COLORS[cam.id], 0.36) : '#363636',
        Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]) + 1, Math.abs(b[1] - a[1]) + 1);
    });
    if (!cam.plugged) { // pulled plug
      const x = L.cable + 2, y = row.mid;
      rect(theme.bg, x, y - 1, 8, 3);
      rect(theme.err, x - 2, y - 2, 3, 5); rect(theme.err, x + 1, y - 1, 2, 1); rect(theme.err, x + 1, y + 1, 2, 1);
      rect(theme.err, x + 7, y - 2, 3, 5);
    }
  }

  function drawPacket(p) {
    const row = L.rows[p.row];
    const s = p.at * row.length;
    const leg = row.legs.find((l) => s <= l.start + l.len) || row.legs[row.legs.length - 1];
    const k = leg.len ? Math.min(1, (s - leg.start) / leg.len) : 0;
    const x = Math.round(leg.a[0] + (leg.b[0] - leg.a[0]) * k), y = Math.round(leg.a[1] + (leg.b[1] - leg.a[1]) * k);
    const color = COLORS[row.cam.id];
    if (x < L.pcX + L.pcW / 2) rect(color, x - 2, y - 1, 4, 3); // RTSP
    else { rect(theme.accent, x - 3, y - 2, 7, 5); rect(theme.bg, x - 2, y - 1, 5, 3); rect(color, x - 1, y - 1, 3, 3); } // RTMP
  }

  function drawPC() {
    const { pcX: x, pcY: y, pcW: w, pcH: h } = L;
    rect(theme.accent, x, y, w, h);
    rect(theme.bg, x + 2, y + 2, w - 4, h - 4);
    rect(theme.accent, x + w / 2 - 4, y + h, 8, 4);
    rect(theme.accent, x + w / 2 - 12, y + h + 4, 24, 2);
    const barW = w - 15;
    L.rows.forEach(({ cam, port }) => {
      const color = COLORS[cam.id], by = port - 1;
      if (cam.state === 'live') {
        rect(color, x + 5, by, 3, 3);
        rect(art.shade(color, 0.36), x + 10, by, barW, 3);
        const head = Math.floor((clock * 14 + port * 3) % barW);
        for (let i = 0; i < 8; i++) rect(color, x + 10 + ((head + i) % barW), by, 1, 3);
      } else {
        rect(clock % 0.6 < 0.35 ? theme.err : theme.bg, x + 5, by, 3, 3);
        rect('#2a1212', x + 10, by, barW, 3);
        const done = cam.state === 'connecting' ? 1 : 1 - (cam.retryAt - sim.t) / cam.retryDelay;
        rect(theme.err, x + 10, by, Math.round(barW * Math.max(0, Math.min(1, done))), 3);
      }
    });
    art.drawCat(ctx, x + w - 20, y - 12, clock, theme.accent);
  }

  const receiving = (id) => clock - (lastArrival[id] ?? -Infinity) < SPACING * 1.6;

  function drawServer() {
    const x = L.rackX;
    rect(theme.accent, x, 0, 58, L.H);
    rect(theme.bg, x + 1, 1, 56, L.H - 2);
    L.rows.forEach(({ cam, y }) => {
      const ok = receiving(cam.id);
      rect(ok ? theme.dim : theme.err, x + 2, y - 1, VIEW_W + 2, VIEW_H + 2);
      // The same picture as on site, TRAVEL seconds later.
      if (ok) art.drawScene(ctx, cam.id, x + 3, y, clock - TRAVEL);
      else art.drawStatic(ctx, x + 3, y, clock);
      rect(ok && clock % 0.5 < 0.3 ? theme.accent : theme.dim, x + 54, y + 2, 2, 2);
      rect(ok ? COLORS[cam.id] : theme.err, x + 54, y + 6, 2, 2);
      if (L.compact) for (let i = 0; i < 9; i++) rect(theme.dim, x + 5 + i * 5, y + 31, 3, 1);
    });
  }

  function draw() {
    if (!L) return;
    ctx.clearRect(0, 0, L.W, L.H);
    drawCloud();
    L.rows.forEach(drawLanes);
    packets.forEach(drawPacket);
    L.rows.forEach(drawCamera);
    drawPC();
    drawServer();
  }

  // ---- words around the picture ----
  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  let shownLog = '';
  function updateText() {
    setText($('caption'), caption(sim));
    const live = sim.cams.filter((c) => c.state === 'live').length;
    setText($('live-count'), `${live}/5 live`);
    $('live-count').classList.toggle('err', live < 5);
    sim.cams.forEach((cam) => {
      const b = buttons[cam.id];
      const status = cam.state === 'waiting' ? `retry in ${Math.max(0, Math.ceil(cam.retryAt - sim.t))} s`
        : cam.state === 'connecting' ? 'connecting' : cam.plugged ? '' : 'unplugged';
      setText(b.querySelector('.cam-status'), status);
      b.setAttribute('aria-label', cam.plugged ? `Unplug the ${cam.name} camera` : `Plug the ${cam.name} camera back in`);
      b.classList.toggle('down', cam.state !== 'live' || !cam.plugged);
    });
    const lines = sim.log.slice(-LOG_LINES);
    const key = lines.map((l) => l.clock + l.text).join();
    if (key !== shownLog) {
      shownLog = key;
      $('log').replaceChildren(...lines.map((l) => {
        const div = document.createElement('div');
        div.className = l.level.toLowerCase();
        div.textContent = `${l.clock} - ${l.level} - ${l.text}`;
        return div;
      }));
    }
  }

  // ---- buttons ----
  const buttons = {};
  sim.cams.forEach((cam) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cam';
    const name = document.createElement('span');
    name.className = 'cam-name';
    name.textContent = cam.name;
    const status = document.createElement('span');
    status.className = 'cam-status';
    b.append(name, status);
    b.addEventListener('click', () => {
      story.takeOver();
      if (cam.plugged) sim.unplug(cam.id); else sim.plug(cam.id);
      setPlaying(true);
      updateText();
    });
    scene.append(b);
    buttons[cam.id] = b;
  });

  function setPlaying(on) {
    playing = on;
    $('play').textContent = on ? 'pause' : 'play';
  }
  $('play').addEventListener('click', () => setPlaying(!playing));

  // ---- the loop ----
  function advance(dt) {
    clock += dt;
    story.step();
    sim.step(dt * SPEED);
    packets.forEach((p) => {
      p.at += dt / TRAVEL;
      if (p.at >= 1) lastArrival[L.rows[p.row].cam.id] = clock;
    });
    packets = packets.filter((p) => p.at < 1);
    sim.cams.forEach((cam, i) => {
      if (cam.state === 'live' && cam.plugged && clock >= (nextPacket[cam.id] || 0)) {
        packets.push({ row: i, at: 0 });
        nextPacket[cam.id] = clock + SPACING;
      }
    });
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); // a hidden tab must not jump ahead
    last = now;
    if (playing && dt > 0) { advance(dt); draw(); updateText(); }
    requestAnimationFrame(frame);
  }

  setPlaying(playing);
  layout();
  // Open with the streams already flowing.
  for (let i = 0; i < 45; i++) advance(0.08);
  draw();
  updateText();
  new ResizeObserver(layout).observe(scene.parentElement);
  requestAnimationFrame(frame);
})();
