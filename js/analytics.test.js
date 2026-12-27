import test from 'node:test';
import assert from 'node:assert/strict';
import {
  trackRaceStart,
  trackCrash,
  trackRestart,
  getTrackedEvents,
  clearTrackedEvents,
} from './analytics.js';

test('analytics emits race_start, crash with rounded distance, and restart to bridge.analytics.send', () => {
  clearTrackedEvents();
  const gtagCalls = [];
  const dataLayer = [];
  const dispatched = [];
  const bridgeCalls = [];
  const fakeWin = {
    bridge: {
      analytics: {
        send: (name, data) => bridgeCalls.push({ name, data }),
      },
    },
    gtag: (cmd, name, params) => gtagCalls.push({ cmd, name, params }),
    dataLayer,
    dispatchEvent: evt => dispatched.push(evt),
  };

  const s = trackRaceStart({ mode: 'highway', levelIndex: null, carId: 'volt-pulse-s', transmission: 'auto' }, fakeWin);
  assert.equal(s.event, 'race_start');
  assert.equal(s.transmission, 'auto');

  const c = trackCrash({ distance: 412.7, mode: 'highway', levelIndex: 0, cause: 'traffic' }, fakeWin);
  assert.equal(c.event, 'crash');
  assert.equal(c.distance, 413);
  assert.equal(c.cause, 'traffic');

  const r = trackRestart({ mode: 'highway', levelIndex: 0, from: 'result' }, fakeWin);
  assert.equal(r.event, 'restart');
  assert.equal(r.from, 'result');

  assert.equal(getTrackedEvents().length, 3);
  assert.deepEqual(getTrackedEvents().map(e => e.event), ['race_start', 'crash', 'restart']);
  assert.deepEqual(bridgeCalls.map(b => b.name), ['race_start', 'crash', 'restart']);
  assert.equal(bridgeCalls[0].data.carId, 'volt-pulse-s');
  assert.equal('levelIndex' in bridgeCalls[0].data, false);
  assert.equal(bridgeCalls[1].data.distance, 413);
  assert.equal(bridgeCalls[1].data.levelIndex, 0);
  assert.equal(gtagCalls.length, 3);
  assert.equal(dataLayer.length, 3);
});

test('trackCrash clamps negative or non-finite distance to 0', () => {
  clearTrackedEvents();
  assert.equal(trackCrash({ distance: -25 }).distance, 0);
  assert.equal(trackCrash({ distance: Number.NaN }).distance, 0);
});
