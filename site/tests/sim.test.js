const test = require('node:test');
const assert = require('node:assert');
const { createSim, createStory, backoff, caption } = require('../js/sim.js');

const mid = () => 0.5; // no jitter
const make = () => createSim({ random: mid });
const run = (sim, s, story) => { for (let i = 0; i < s * 10; i++) { if (story) story.step(); sim.step(0.1); } };
const cam = (sim, id) => sim.cams.find((c) => c.id === id);
const text = (sim) => sim.log.map((l) => l.text).join('\n');

test('backoff follows the relay: 5, 10, 20, 30, then 60 after ten failures', () => {
  assert.deepStrictEqual([0, 1, 2, 3, 9, 10, 50].map(backoff), [5, 10, 20, 30, 30, 60, 60]);
});

test('unplugging one camera leaves the others live', () => {
  const sim = make();
  sim.unplug('gate');
  run(sim, 3);
  assert.strictEqual(cam(sim, 'gate').state, 'waiting');
  assert.strictEqual(sim.cams.filter((c) => c.state === 'live').length, 4);
  assert.match(text(sim), /Process died: Gate \(exit code: 0, uptime: \d+s\)/);
  assert.match(text(sim), /Restarting Gate in 5 seconds\.\.\. \(attempt 1\)/);
});

test('an unplugged camera is plugged back in after 25 s and recovers by itself', () => {
  const sim = make();
  sim.unplug('gate');
  run(sim, 24);
  assert.strictEqual(cam(sim, 'gate').plugged, false);
  run(sim, 2);
  assert.strictEqual(cam(sim, 'gate').plugged, true);
  assert.notStrictEqual(cam(sim, 'gate').state, 'live');
  run(sim, 30);
  assert.strictEqual(cam(sim, 'gate').state, 'live');
  assert.match(text(sim), /in 10 seconds\.\.\. \(attempt 2\)[\s\S]*in 20 seconds\.\.\. \(attempt 3\)/);
});

test('plugging back early lets the next retry succeed', () => {
  const sim = make();
  sim.unplug('lobby');
  run(sim, 2);
  sim.plug('lobby');
  run(sim, 8);
  assert.strictEqual(cam(sim, 'lobby').state, 'live');
  assert.strictEqual(cam(sim, 'lobby').attempts, 1);
});

test('every camera can be down at once and all recover', () => {
  const sim = make();
  sim.cams.forEach((c) => sim.unplug(c.id));
  run(sim, 3);
  assert.ok(sim.cams.every((c) => c.state === 'waiting'));
  run(sim, 60);
  assert.ok(sim.cams.every((c) => c.state === 'live'));
});

test('backoff keeps growing after a short recovery, resets after 60 s of uptime', () => {
  const short = make();
  short.unplug('gate'); run(short, 2); short.plug('gate'); run(short, 20);
  short.unplug('gate'); run(short, 2);
  assert.match(short.log.at(-1).text, /in 10 seconds\.\.\. \(attempt 2\)/);
  const long = make();
  long.unplug('gate'); run(long, 2); long.plug('gate'); run(long, 90);
  long.unplug('gate'); run(long, 2);
  assert.match(long.log.at(-1).text, /in 5 seconds\.\.\. \(attempt 1\)/);
});

test('the story replays the recorded delays and loops', () => {
  const sim = make();
  const story = createStory(sim);
  run(sim, 30, story);
  assert.doesNotMatch(text(sim), /Process died/); // time to look around first
  run(sim, 65, story);
  const delays = [...text(sim).matchAll(/Restarting Loading Bay in (\d+)/g)].map((m) => +m[1]);
  assert.deepStrictEqual(delays, [4, 11, 21]);
  assert.strictEqual(cam(sim, 'bay').state, 'live');
  run(sim, 80, story);
  assert.strictEqual(sim.log.filter((l) => /Loading Bay in 4 seconds/.test(l.text)).length, 2);
});

test('the story stays out of the way after a visitor clicks', () => {
  const sim = make();
  const story = createStory(sim);
  story.takeOver();
  run(sim, 100, story);
  assert.doesNotMatch(text(sim), /Process died/);
});

test('log stays short however long the page is open', () => {
  const sim = make();
  run(sim, 3600, createStory(sim));
  assert.ok(sim.log.length <= 60);
});

test('a big time jump does not break the state', () => {
  const sim = make();
  sim.unplug('gate');
  sim.step(300);
  assert.ok(sim.cams.every((c) => c.state === 'live'));
});

test('captions tell the story', () => {
  const sim = make();
  assert.match(caption(sim), /All five cameras are live/);
  sim.unplug('gate');
  run(sim, 2);
  assert.match(caption(sim), /Gate lost its feed\. The others keep streaming/);
  sim.unplug('lobby');
  run(sim, 2);
  assert.match(caption(sim), /2 cameras are down/);
  run(sim, 58);
  assert.doesNotMatch(caption(sim), /down|lost/);
});
