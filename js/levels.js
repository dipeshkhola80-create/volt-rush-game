export const LEVELS = [
  { name:'First Gear', zone:'OPEN HIGHWAY', goal:'Drive 1.5 km without crashing', type:'distance', distance:1500, crashes:0, traffic:0, weather:'Clear', density:0 },
  { name:'Traffic Test', zone:'CITY RUSH', goal:'Overtake 8 vehicles', type:'overtakes', overtakes:8, crashes:3, weather:'Clear', density:1 },
  { name:'Speed Trial', zone:'SPEED ZONE', goal:'Reach 140 km/h and drive 2 km', type:'speed-distance', speed:140, distance:2000, crashes:2, weather:'Sunset', density:1 },
  { name:'Clean Overtakes', zone:'EXPRESSWAY', goal:'Overtake 15 vehicles without crashing', type:'overtakes', overtakes:15, crashes:0, weather:'Clear', density:1 },
  { name:'Highway Rush', zone:'HEAVY TRAFFIC', goal:'Survive 3 minutes in heavy traffic', type:'survive', time:180, crashes:3, weather:'Sunset', density:2 },
  { name:'Night Drive', zone:'AFTER DARK', goal:'Drive 3 km at night without crashing', type:'distance', distance:3000, crashes:0, weather:'Night', density:1 },
  { name:'Rain Master', zone:'WET ASPHALT', goal:'Reach 120 km/h and overtake 10 vehicles', type:'speed-overtakes', speed:120, overtakes:10, crashes:2, weather:'Rain', density:1 },
  { name:'Truck Challenge', zone:'HEAVY HAUL', goal:'Overtake 12 vehicles and drive 2 km', type:'distance-overtakes', distance:2000, overtakes:12, crashes:2, weather:'Clear', density:2 },
  { name:'Survivor', zone:'FOG RUN', goal:'Survive 4 minutes and reach 160 km/h', type:'survive-speed', time:240, speed:160, crashes:1, weather:'Fog', density:2 },
  { name:'Ultimate Rush', zone:'FINAL TEST', goal:'Drive 5 km, reach 180 km/h and overtake 20 vehicles', type:'final', distance:5000, speed:180, overtakes:20, crashes:2, weather:'Night', density:2 }
];
export function goalProgress(level, stats) {
  const parts = [];
  if (level.distance) parts.push({ label:'DISTANCE', value:Math.min(1, stats.distance / level.distance), current:`${(stats.distance/1000).toFixed(1)} km`, target:`${(level.distance/1000).toFixed(1)} km` });
  if (level.speed) parts.push({ label:'TOP SPEED', value:Math.min(1, stats.maxSpeed * 3.6 / level.speed), current:`${Math.round(stats.maxSpeed*3.6)} km/h`, target:`${level.speed} km/h` });
  if (level.overtakes) parts.push({ label:'OVERTAKES', value:Math.min(1, stats.overtakes / level.overtakes), current:`${stats.overtakes}`, target:`${level.overtakes}` });
  if (level.time) parts.push({ label:'SURVIVAL', value:Math.min(1, stats.time / level.time), current:`${Math.floor(stats.time)}s`, target:`${level.time}s` });
  return parts;
}
export function isLevelComplete(level, stats) {
  return (!level.distance || stats.distance >= level.distance) && (!level.speed || stats.maxSpeed * 3.6 >= level.speed) && (!level.overtakes || stats.overtakes >= level.overtakes) && (!level.time || stats.time >= level.time) && stats.crashes <= level.crashes;
}
