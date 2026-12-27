// Pure parser & help catalog for developer cheat codes.
// Zero DOM / Three.js imports so it runs directly under node:test.

export const CHEAT_CODE_HELP = [
  { code: 'UNLOCKALL', desc: 'Unlock Stage 1 (all 10 levels) & Stage 2 Open City' },
  { code: 'LVL 1..10', desc: 'Jump directly to any Highway level (e.g. LVL 7)' },
  { code: 'FREE', desc: 'Launch Highway Free Drive' },
  { code: 'CITY', desc: 'Unlock & enter Stage 2 Open City Free Roam' },
  { code: 'CITY 1..6', desc: 'Jump to any City parking / checkpoint challenge' },
  { code: 'CASH / VC 5000', desc: 'Add test VC credits (default +5,000, max 100,000)' },
  { code: 'DAY / SUNSET / NIGHT', desc: 'Switch time of day immediately' },
  { code: 'RESETDEV', desc: 'Lock Stage 2 & reset career progress back to Level 1' },
];

export function parseCheatCode(raw) {
  const cleaned = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return { ok: false, error: 'Enter a cheat code (try HELP or UNLOCKALL).' };
  const up = cleaned.toUpperCase();

  if (up === 'HELP' || up === '?') {
    return { ok: true, action: 'help' };
  }
  if (up === 'UNLOCKALL' || up === 'UNLOCK ALL' || up === 'ALLLEVELS' || up === 'ALL LEVELS' || up === 'OPENALL') {
    return { ok: true, action: 'unlockAll' };
  }
  if (up === 'RESETDEV' || up === 'RESETALL' || up === 'LOCKALL') {
    return { ok: true, action: 'resetProgress' };
  }
  if (up === 'FREE' || up === 'FREEDRIVE' || up === 'FREE DRIVE' || up === 'HIGHWAY') {
    return { ok: true, action: 'highwayFree' };
  }
  if (up === 'CITY' || up === 'STAGE2' || up === 'STAGE 2' || up === 'OPENCITY' || up === 'CITY ROAM') {
    return { ok: true, action: 'cityRoam' };
  }
  if (up === 'DAY' || up === 'MORNING') {
    return { ok: true, action: 'tod', value: 'morning' };
  }
  if (up === 'SUNSET') {
    return { ok: true, action: 'tod', value: 'sunset' };
  }
  if (up === 'NIGHT') {
    return { ok: true, action: 'tod', value: 'night' };
  }

  // Highway level jump: LVL 1..10, LEVEL 1..10, HWY 1..10, STAGE1 1..10
  const lvlMatch = up.match(/^(?:LVL|LEVEL|HWY|HIGHWAY|STAGE ?1)\s*(\d+)$/);
  if (lvlMatch) {
    const num = Number(lvlMatch[1]);
    if (num >= 1 && num <= 10) {
      return { ok: true, action: 'highwayLevel', index: num - 1, levelNumber: num };
    }
    return { ok: false, error: 'Highway levels are 1 to 10 (e.g. LVL 5).' };
  }

  // City challenge jump: CITY 1..6, STAGE2 1..6, CH 1..6
  const cityMatch = up.match(/^(?:CITY|STAGE ?2|CHALLENGE|CH)\s*(\d+)$/);
  if (cityMatch) {
    const num = Number(cityMatch[1]);
    if (num >= 1 && num <= 6) {
      return { ok: true, action: 'cityChallenge', index: num - 1, challengeNumber: num };
    }
    return { ok: false, error: 'City challenges are 1 to 6 (e.g. CITY 3).' };
  }

  // Direct parking shortcut: PARK 1..3 -> parking challenge indices 0, 2, 4
  const parkMatch = up.match(/^PARK(?:ING)?\s*(\d*)$/);
  if (parkMatch) {
    const n = parkMatch[1] ? Number(parkMatch[1]) : 1;
    const map = [0, 2, 4];
    if (n >= 1 && n <= 3) {
      return { ok: true, action: 'cityChallenge', index: map[n - 1], challengeNumber: map[n - 1] + 1 };
    }
    return { ok: false, error: 'Parking challenges are PARK 1, PARK 2, or PARK 3.' };
  }

  // Test credits: CASH, MONEY, RICH, VC 10000
  const vcMatch = up.match(/^(?:CASH|MONEY|RICH|VC|CREDITS)(?:\s+(\d+))?$/);
  if (vcMatch) {
    const amt = vcMatch[1] ? Math.min(100000, Math.max(100, Number(vcMatch[1]))) : 5000;
    return { ok: true, action: 'addCredits', amount: amt };
  }

  return { ok: false, error: `Unknown code "${cleaned}". Type HELP for available codes.` };
}
