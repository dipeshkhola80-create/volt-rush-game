import test from 'node:test';
import assert from 'node:assert/strict';
import { computeHeadlightOutput } from './headlight-logic.js';

test('headlights stay off without low/high beam or horn flash', () => {
  const out = computeHeadlightOutput({ baseHead: 0.35, baseSpot: 0 });
  assert.equal(out.beamMode, 'off');
  assert.equal(out.coneVisible, false);
  assert.equal(out.spotIntensity, 0);
  assert.equal(out.headEmissive, 0.35);
});

test('low beam enables warm spot, brighter lamps, and road cone even in daytime', () => {
  const out = computeHeadlightOutput({ baseHead: 0.35, baseSpot: 0, lowBeam: true });
  assert.equal(out.beamMode, 'low');
  assert.equal(out.coneVisible, true);
  assert.ok(out.spotIntensity >= 250);
  assert.ok(out.headEmissive > 2.5);
  assert.ok(out.coneLength >= 20 && out.coneLength < 40);
});

test('high beam is noticeably stronger, longer, and cooler than low beam', () => {
  const lo = computeHeadlightOutput({ baseHead: 1.0, baseSpot: 12, lowBeam: true });
  const hi = computeHeadlightOutput({ baseHead: 1.0, baseSpot: 12, lowBeam: true, highBeam: true });
  assert.equal(hi.beamMode, 'high');
  assert.equal(hi.coneVisible, true);
  assert.ok(hi.spotIntensity > lo.spotIntensity);
  assert.ok(hi.spotDistance > lo.spotDistance);
  assert.ok(hi.headEmissive > lo.headEmissive);
  assert.ok(hi.coneLength > lo.coneLength);
  assert.ok(hi.coneOpacity > lo.coneOpacity);
});

test('high beam implies low beam lighting even if lowBeam flag is false', () => {
  const out = computeHeadlightOutput({ baseHead: 0.5, baseSpot: 0, lowBeam: false, highBeam: true });
  assert.equal(out.beamMode, 'high');
  assert.equal(out.coneVisible, true);
  assert.ok(out.spotIntensity >= 500);
});

test('horn flash briefly activates visible beam without keeping headlights locked on', () => {
  const flash = computeHeadlightOutput({ baseHead: 0.35, baseSpot: 0, hornFlash: 1 });
  assert.equal(flash.beamMode, 'flash');
  assert.equal(flash.coneVisible, true);
  assert.ok(flash.spotIntensity > 150);

  const after = computeHeadlightOutput({ baseHead: 0.35, baseSpot: 0, hornFlash: 0 });
  assert.equal(after.beamMode, 'off');
  assert.equal(after.coneVisible, false);
});
