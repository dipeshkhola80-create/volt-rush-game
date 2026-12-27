// Pure headlight state calculation shared by Vehicle and Environment so
// time-of-day updates never clobber Low Beam, High Beam, or Hazard states.
export function computeHeadlightOutput({
  baseHead = 1.4,
  baseSpot = 0,
  lowBeam = false,
  highBeam = false,
  hornFlash = 0,
  hazardPulse = 0,
} = {}) {
  const f = Math.max(0, Number(hornFlash) || 0);
  const hz = Math.max(0, Number(hazardPulse) || 0);
  const hi = Boolean(highBeam);
  const lo = Boolean(lowBeam || hi);

  const beamHead = hi ? 4.6 : lo ? 2.4 : 0;
  const beamDrl = hi ? 3.2 : lo ? 1.6 : 0;
  const beamSpot = hi ? 560 : lo ? 260 : 0;
  const beamMode = hi ? 'high' : lo ? 'low' : f > 0.08 ? 'flash' : 'off';

  return {
    beamMode,
    headEmissive: baseHead + beamHead + hz * 1.4 + f * 4.8,
    drlEmissive: 2.0 + beamDrl + f * 3.8,
    spotIntensity: baseSpot + beamSpot + f * 220,
    spotDistance: hi ? 210 : lo ? 120 : 90,
    spotAngle: hi ? 0.7 : lo ? 0.56 : 0.5,
    spotColor: hi ? 0xf2f8ff : 0xfff4dd,
    coneVisible: beamMode !== 'off',
    coneOpacity: hi ? 0.52 : lo ? 0.34 : Math.min(0.55, f * 0.45),
    coneLength: hi ? 52 : lo ? 26 : 36,
    coneSpread: hi ? 1.55 : lo ? 1.18 : 1.32,
  };
}
