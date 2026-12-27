import test from 'node:test';
import assert from 'node:assert/strict';
import { HornController, HORN_CONFIG } from './horn-logic.js';

test('horn blows continuously for as long as held and stops immediately on release', () => {
  const hc = new HornController();
  let starts = 0;
  let stops = 0;
  let pulses = 0;
  hc.onStart = () => { starts++; };
  hc.onStop = () => { stops++; };
  hc.onPulse = () => { pulses++; };

  assert.equal(hc.press(), true);
  assert.equal(starts, 1);
  assert.equal(stops, 0);

  // Simulate holding H for 6 full seconds (well beyond the old 1.6s cutoff)
  for (let i = 0; i < 60; i++) {
    const state = hc.update(0.1);
    assert.equal(state.active, true, `horn must remain active at t=${((i + 1) * 0.1).toFixed(1)}s`);
  }
  assert.equal(stops, 0);
  assert.ok(pulses >= 3, 'sustained hold should periodically re-notify traffic ahead');

  // Releasing stops horn immediately
  assert.equal(hc.release(), true);
  assert.equal(stops, 1);
  assert.equal(hc.update(0.05).active, false);

  // Immediate repeat press works with no annoying cooldown lock
  assert.equal(HORN_CONFIG.cooldownSec, 0);
  assert.equal(hc.press(), true);
  assert.equal(starts, 2);
});

test('horn reset stops an active held horn immediately', () => {
  const hc = new HornController();
  let stops = 0;
  hc.onStop = () => { stops++; };
  hc.press();
  hc.update(2.5);
  assert.equal(hc.active, true);
  hc.reset();
  assert.equal(hc.active, false);
  assert.equal(stops, 1);
});

test('horn controller still respects explicit finite maxDurationSec override', () => {
  const hc = new HornController({ ...HORN_CONFIG, maxDurationSec: 0.5, cooldownSec: 0.3 });
  let stops = 0;
  hc.onStop = () => { stops++; };
  hc.press();
  assert.equal(hc.update(0.4).active, true);
  assert.equal(hc.update(0.2).active, false);
  assert.equal(stops, 1);
  assert.equal(hc.press(), false);
  hc.update(0.35);
  assert.equal(hc.press(), true);
});
