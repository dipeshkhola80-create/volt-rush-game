import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCheatCode } from './cheat-codes.js';

test('parseCheatCode handles unlockAll, reset, free drive, and city roam', () => {
  assert.equal(parseCheatCode('unlockall').action, 'unlockAll');
  assert.equal(parseCheatCode('  ALL LEVELS ').action, 'unlockAll');
  assert.equal(parseCheatCode('RESETDEV').action, 'resetProgress');
  assert.equal(parseCheatCode('free').action, 'highwayFree');
  assert.equal(parseCheatCode('stage2').action, 'cityRoam');
  assert.equal(parseCheatCode('city').action, 'cityRoam');
});

test('parseCheatCode parses Highway levels 1..10 and rejects out of range', () => {
  assert.deepEqual(parseCheatCode('lvl 1'), { ok: true, action: 'highwayLevel', index: 0, levelNumber: 1 });
  assert.deepEqual(parseCheatCode('LEVEL 10'), { ok: true, action: 'highwayLevel', index: 9, levelNumber: 10 });
  assert.deepEqual(parseCheatCode('hwy 4'), { ok: true, action: 'highwayLevel', index: 3, levelNumber: 4 });
  assert.equal(parseCheatCode('lvl 0').ok, false);
  assert.equal(parseCheatCode('lvl 11').ok, false);
});

test('parseCheatCode parses City challenges 1..6 and Parking shortcuts 1..3', () => {
  assert.deepEqual(parseCheatCode('city 1'), { ok: true, action: 'cityChallenge', index: 0, challengeNumber: 1 });
  assert.deepEqual(parseCheatCode('stage2 6'), { ok: true, action: 'cityChallenge', index: 5, challengeNumber: 6 });
  assert.deepEqual(parseCheatCode('park 1'), { ok: true, action: 'cityChallenge', index: 0, challengeNumber: 1 });
  assert.deepEqual(parseCheatCode('park 2'), { ok: true, action: 'cityChallenge', index: 2, challengeNumber: 3 });
  assert.deepEqual(parseCheatCode('park 3'), { ok: true, action: 'cityChallenge', index: 4, challengeNumber: 5 });
  assert.equal(parseCheatCode('city 7').ok, false);
});

test('parseCheatCode parses VC credits and time-of-day codes', () => {
  assert.deepEqual(parseCheatCode('cash'), { ok: true, action: 'addCredits', amount: 5000 });
  assert.deepEqual(parseCheatCode('vc 12000'), { ok: true, action: 'addCredits', amount: 12000 });
  assert.deepEqual(parseCheatCode('vc 9999999'), { ok: true, action: 'addCredits', amount: 100000 });
  assert.deepEqual(parseCheatCode('sunset'), { ok: true, action: 'tod', value: 'sunset' });
  assert.deepEqual(parseCheatCode('night'), { ok: true, action: 'tod', value: 'night' });
  assert.equal(parseCheatCode('foobar').ok, false);
});
