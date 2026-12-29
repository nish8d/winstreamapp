// The relay's behaviour as a small state machine: no DOM, no real time.
// The rules and log lines mirror the real relay. Times are in simulated seconds.
(function (root) {
  const CAMERAS = [
    { id: 'gate', name: 'Gate' },
    { id: 'lobby', name: 'Lobby' },
    { id: 'bay', name: 'Loading Bay' },
    { id: 'park', name: 'Car Park' },
    { id: 'house', name: 'Warehouse' },
  ];
  const FAST_STEPS = [5, 10, 20, 30];
  const STABLE_UPTIME = 60;  // this much uptime resets the backoff
  const HEARTBEAT = 60;
  const DETECT = 0.7;        // feed cut -> ffmpeg exits   (from the recorded run)
  const FAIL = 1;            // retry without a feed -> 404 (from the recorded run)
  const CONNECT = 2.4;       // retry with a feed -> first picture (from the recorded run)
  const OUTAGE = 25;         // an unplugged camera is plugged back in after this
  const RECORDED_DELAYS = [4, 11, 21];
  const LOG_MAX = 60;

  const backoff = (failures) => (failures >= 10 ? 60 : FAST_STEPS[Math.min(failures, 3)]);

  function createSim({ random = Math.random } = {}) {
    const sim = { t: 0, cams: [], log: [] };
    let nextHeartbeat = 5;

    function log(level, text) {
      const s = 10 * 3600 + Math.floor(sim.t);
      const clock = [s / 3600, (s / 60) % 60, s % 60].map((n) => String(Math.floor(n) % 60).padStart(2, '0')).join(':');
      sim.log.push({ clock, level, text });
      if (sim.log.length > LOG_MAX) sim.log.shift();
    }

    sim.cams = CAMERAS.map((c) => ({
      ...c,
      plugged: true,
      state: 'live',      // live | waiting | connecting
      startedAt: 0,       // when its current ffmpeg started
      restarts: 0,        // what the relay counts for its backoff
      attempts: 0,        // retries made in this outage
      retryAt: 0, retryDelay: 0,
      cutAt: 0, plugAt: 0, recoveredAt: -Infinity,
      script: null,
    }));
    const get = (id) => sim.cams.find((c) => c.id === id);

    function died(cam, exitCode) {
      const uptime = sim.t - cam.startedAt;
      log('WARNING', `Process died: ${cam.name} (exit code: ${exitCode}, uptime: ${uptime.toFixed(0)}s)`);
      if (uptime >= STABLE_UPTIME) cam.restarts = 0;
      const jittered = backoff(cam.restarts) * (0.8 + 0.4 * random());
      cam.retryDelay = (cam.script && cam.script.shift()) || jittered;
      cam.restarts += 1;
      cam.retryAt = sim.t + cam.retryDelay;
      cam.state = 'waiting';
      log('INFO', `Restarting ${cam.name} in ${cam.retryDelay.toFixed(0)} seconds... (attempt ${cam.restarts})`);
    }

    function stepCam(cam) {
      if (!cam.plugged && sim.t >= cam.plugAt) cam.plugged = true;
      if (cam.state === 'live') {
        if (!cam.plugged && sim.t - cam.cutAt >= DETECT) {
          cam.attempts = 0;
          died(cam, 0);
        }
      } else if (cam.state === 'waiting') {
        if (sim.t >= cam.retryAt) {
          cam.state = 'connecting';
          cam.startedAt = sim.t;
          cam.attempts += 1;
          log('INFO', `Starting relay: ${cam.name}`);
        }
      } else if (!cam.plugged && sim.t - cam.startedAt >= FAIL) {
        log('ERROR', `[${cam.name}] FFmpeg error: Server returned 404 Not Found`);
        died(cam, 8);
      } else if (cam.plugged && sim.t - cam.startedAt >= CONNECT) {
        cam.state = 'live';
        cam.recoveredAt = sim.t;
        cam.script = null;
      }
    }

    function heartbeat() {
      const waiting = sim.cams.filter((c) => c.state === 'waiting');
      log('INFO', `Heartbeat: ${sim.cams.length - waiting.length}/${sim.cams.length} cameras relaying`);
      waiting.forEach((c) => log('WARNING',
        `[${c.name}] status=reconnecting, retry in ${Math.max(0, c.retryAt - sim.t).toFixed(0)}s (attempt ${c.restarts + 1})`));
    }

    sim.unplug = (id, delays) => {
      const cam = get(id);
      if (!cam.plugged) return;
      cam.plugged = false;
      cam.cutAt = sim.t;
      cam.plugAt = sim.t + OUTAGE;
      cam.script = delays ? delays.slice() : null;
    };
    sim.plug = (id) => { get(id).plugged = true; };
    sim.step = (dt) => {
      while (dt > 1e-9) {
        const d = Math.min(dt, 0.1);
        dt -= d;
        sim.t += d;
        sim.cams.forEach(stepCam);
        if (sim.t >= nextHeartbeat) { nextHeartbeat += HEARTBEAT; heartbeat(); }
      }
    };

    log('INFO', 'Starting relays for 5 cameras...');
    log('INFO', 'Mode: stream copy');
    log('INFO', '5 of 5 relays started!');
    return sim;
  }

  // The outage from the recorded run, on a loop, until a visitor takes over.
  function createStory(sim) {
    const bay = sim.cams.find((c) => c.id === 'bay');
    let nextCut = 40;
    let armed = true;
    return {
      step() {
        if (!armed && bay.state === 'live' && bay.plugged) {
          armed = true;
          nextCut = Math.max(nextCut, sim.t + STABLE_UPTIME + 2);
        }
        if (armed && sim.t >= nextCut && sim.cams.every((c) => c.state === 'live' && c.plugged)) {
          sim.unplug('bay', RECORDED_DELAYS);
          armed = false;
        }
      },
      takeOver() {
        armed = false;
        nextCut = sim.t + 160;
      },
    };
  }

  function caption(sim) {
    const down = sim.cams.filter((c) => c.state !== 'live');
    if (down.length > 1) return `${down.length} cameras are down. Each one retries on its own timer.`;
    if (down.length === 1) {
      const c = down[0];
      if (c.state === 'connecting') return `${c.name}: trying again (retry ${c.attempts})...`;
      if (c.plugged) return `${c.name}'s feed is back. The next retry will pick it up.`;
      if (c.attempts === 0) return `${c.name} lost its feed. The others keep streaming.`;
      return `Retry ${c.attempts} failed, so Winstream waits longer: ${c.retryDelay.toFixed(0)} s this time.`;
    }
    const cut = sim.cams.find((c) => !c.plugged);
    if (cut) return `${cut.name} was just unplugged.`;
    const back = sim.cams.filter((c) => sim.t - c.recoveredAt < 20).sort((a, b) => b.recoveredAt - a.recoveredAt)[0];
    if (back) return `${back.name} is back on retry ${back.attempts}. Winstream did it by itself.`;
    return 'All five cameras are live. Click one to unplug it.';
  }

  const api = { CAMERAS, createSim, createStory, backoff, caption };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Winstream = api;
})(this);
