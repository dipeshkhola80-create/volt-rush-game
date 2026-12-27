import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LANES, LX, SAME_LANES, ONCOMING_LANES, outerLane } from './lanes.js';
import {
  HORN_CONFIG,
  getVehicleReactionProfile,
  rankHornCandidates,
  computeReactionDelay,
  chooseSafeYieldLane,
} from './horn-logic.js';
// Pooled AI traffic in both directions: dir +1 = same way as the player, dir -1 = oncoming (own lane pair). Positions are relative to the player (player = z 0, ahead = -z).
const R = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const COUNTS = [8, 14, 22], NAMES = ['LOW', 'MEDIUM', 'HIGH'], ONCOMING_SHARE = 0.45;
const COLORS = [
  0xd71920, // bright red
  0xf2f2ee, // pearl white
  0x1261a0, // metallic blue
  0x858b91, // silver
  0x17191d, // gloss black
  0xe2bd32, // yellow
  0xeeeeec, // arctic white
  0x174b36, // deep green
  0x9b2636, // wine red
  0x3e4857, // graphite blue
  0xc66b27, // copper orange
  0xaaa69d  // champagne silver
];
const HEAVY = new Set(['truck', 'semi', 'boxtruck', 'bus']);
const T = (len, wid, a, b) => ({ len, wid, spd: [a, b] });
const TYPES = { sedan: T(4.85, 1.9, 22, 32), hatch: T(4.02, 1.82, 22, 31), suv: T(5.05, 2.08, 20, 30), crossover: T(4.62, 1.98, 21, 30), coupe: T(4.55, 1.94, 26, 36), wagon: T(5.05, 1.94, 22, 30),
  van: T(5.8, 2.04, 19, 26), pickup: T(5.65, 2.08, 20, 29), truck: T(8.4, 2.42, 16, 22), bus: T(10.2, 2.42, 17, 22), semi: T(12.8, 2.48, 16, 22), boxtruck: T(8.9, 2.42, 16, 23),
  minivan: T(5.0, 2.02, 20, 28), muscle: T(4.9, 2.0, 28, 38), sports: T(4.35, 1.94, 30, 40) };
// 22 pooled cars covering all 15 types; the first 8 (LOW density) are already a mixed set.
const ORDER = ['sedan', 'semi', 'suv', 'hatch', 'pickup', 'coupe', 'bus', 'minivan', 'sedan', 'truck', 'crossover', 'wagon', 'sports', 'van', 'boxtruck', 'hatch', 'muscle', 'semi', 'sedan', 'suv', 'boxtruck', 'truck'];
// Collapse a car's ~100 small meshes into one mesh per material (22 cars would otherwise cost 1500+ draw calls).
function bake(g, paint, env) {
  g.updateMatrixWorld(true);
  const by = new Map(), lamps = { '-1': [], '1': [] }; let amber = null;
  g.traverse(o => { if (!o.isMesh) return; const geo = o.geometry.clone(); geo.deleteAttribute('uv'); geo.applyMatrix4(o.matrixWorld);
    if (o.userData.side) { lamps[o.userData.side].push(geo); amber = o.material; } else { if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(geo); } });
  g.clear();
  for (const [m, list] of by) { if (env && m.isMeshStandardMaterial) { m.envMap = env; m.envMapIntensity = 0.7; } g.add(new THREE.Mesh(mergeGeometries(list), m)); }
  g.userData.indicators = [];
  for (const s of [-1, 1]) { const m = amber.clone(); m.depthWrite = false; const l = new THREE.Mesh(mergeGeometries(lamps[s]), m); l.userData.side = s; g.add(l); g.userData.indicators.push(l); }
  g.userData.paint = paint; return g;
}
function taperedCabin(width,height,length,frontShift,rearShift){
 const hw=width/2,hl=length/2,topW=hw*.82,topFront=-hl+frontShift,topRear=hl-rearShift;
 const v=[-hw,0,-hl, hw,0,-hl, hw,0,hl, -hw,0,hl,
          -topW,height,topFront, topW,height,topFront, topW,height,topRear, -topW,height,topRear];
 const idx=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
function windowPanel(points,material,parent){const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));geo.setIndex([0,1,2,0,2,3]);geo.computeVertexNormals();const m=new THREE.Mesh(geo,material);parent.add(m);return m;}
function makeTrafficCar(type,color,env){
 const g=new THREE.Group();
 const specs={
  sedan:{L:4.85,W:1.9,H:1.48,cab:.43,front:.31,rear:.34,hood:.31,trunk:.25,wheel:.30},
  hatch:{L:4.02,W:1.82,H:1.55,cab:.53,front:.24,rear:.13,hood:.24,trunk:.14,wheel:.29},
  suv:{L:5.05,W:2.08,H:1.94,cab:.48,front:.23,rear:.20,hood:.25,trunk:.18,wheel:.30},
  crossover:{L:4.62,W:1.98,H:1.78,cab:.49,front:.22,rear:.17,hood:.27,trunk:.17,wheel:.30},
  coupe:{L:4.55,W:1.94,H:1.34,cab:.39,front:.42,rear:.38,hood:.35,trunk:.27,wheel:.31},
  wagon:{L:5.05,W:1.94,H:1.58,cab:.59,front:.24,rear:.12,hood:.29,trunk:.13,wheel:.29},
  van:{L:5.8,W:2.04,H:2.35,cab:.72,front:.17,rear:.12,hood:.12,trunk:.10,wheel:.29},
  pickup:{L:5.65,W:2.08,H:1.88,cab:.38,front:.29,rear:.30,hood:.28,trunk:.24,wheel:.31},
  truck:{L:8.4,W:2.42,H:2.8,cab:.34,front:.10,rear:.10,hood:.10,trunk:.10,wheel:.49},
  bus:{L:10.2,W:2.42,H:3.05,cab:.78,front:.10,rear:.08,hood:.08,trunk:.08,wheel:.48},
  semi:{L:12.8,W:2.48,H:3.25,cab:.32,front:.08,rear:.08,hood:.08,trunk:.08,wheel:.5},
  boxtruck:{L:8.9,W:2.42,H:3.15,cab:.34,front:.10,rear:.10,hood:.10,trunk:.10,wheel:.48},
  minivan:{L:5.0,W:2.02,H:1.92,cab:.69,front:.20,rear:.12,hood:.18,trunk:.12,wheel:.30},
  muscle:{L:4.9,W:2.0,H:1.42,cab:.38,front:.34,rear:.30,hood:.36,trunk:.27,wheel:.33},
  sports:{L:4.35,W:1.94,H:1.25,cab:.37,front:.40,rear:.34,hood:.36,trunk:.25,wheel:.31}
 };
 const d=specs[type]||specs.sedan,{L,W,H}=d,truck=['truck','semi','boxtruck'].includes(type),bus=type==='bus',pickup=type==='pickup',suv=(type==='suv'||type==='crossover'||type==='minivan'),hatch=type==='hatch';
 const paint=new THREE.MeshPhysicalMaterial({color,metalness:.52,roughness:.27,clearcoat:1,clearcoatRoughness:.16});
 const glass=new THREE.MeshPhysicalMaterial({color:0x132936,metalness:.28,roughness:.14,transparent:true,opacity:.97,clearcoat:1,side:THREE.DoubleSide});
 const black=new THREE.MeshStandardMaterial({color:0x090c10,roughness:.7});
 const chrome=new THREE.MeshStandardMaterial({color:0xaeb9c0,metalness:.92,roughness:.2});
 const head=new THREE.MeshStandardMaterial({color:0xe8f8ff,emissive:0xa6dfff,emissiveIntensity:1.25});
 const tail=new THREE.MeshStandardMaterial({color:0xff1832,emissive:0xd9001b,emissiveIntensity:1.1});
 const amber=new THREE.MeshBasicMaterial({color:0xffa51b,transparent:true,opacity:.1});
 const add=(geo,mat,x,y,z)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);g.add(m);return m;};
 // Main body uses separate hood, cabin and rear deck so each class has its own silhouette.
 add(new THREE.BoxGeometry(W*.94,.42,L*.88),paint,0,truck?1.0:.57,0);
 add(new THREE.BoxGeometry(W*.94,.18,L*d.hood),paint,0,.78,-L*.34);
 add(new THREE.BoxGeometry(W*.91,.19,L*d.trunk),paint,0,.77,L*.37);
 if(type==='truck'||type==='boxtruck'||type==='semi'){
  const cabLen=type==='semi'?2.5:2.75;
  add(new THREE.BoxGeometry(W*.88,1.75,cabLen),glass,0,2.0,-L*.31);
  if(type==='semi') {
   const trailerMat=new THREE.MeshStandardMaterial({color:0xd9dfe3,roughness:.62,metalness:.18});
   add(new THREE.BoxGeometry(W*.94,2.55,7.25),trailerMat,0,2.05,1.0);
   add(new THREE.BoxGeometry(W*.95,.12,7.28),chrome,0,.78,1.0);
   for(const side of [-1,1]) for(let k=0;k<5;k++) add(new THREE.BoxGeometry(.035,.04,.92),black,side*W*.476,1.02, k*1.28-1.55);
  } else {
   add(new THREE.BoxGeometry(W*.92,1.9,3.95),new THREE.MeshStandardMaterial({color:type==='boxtruck'?0xe2e5e7:0xb9c1c8,roughness:.68}),0,1.95,2.0);
  }
 }else if(type==='bus'){
  add(new THREE.BoxGeometry(W*.88,2.05,L*.78),paint,0,1.72,.15);
  const busGlass=new THREE.MeshPhysicalMaterial({color:0x102d3b,metalness:.25,roughness:.16,transparent:true,opacity:.94,side:THREE.DoubleSide});
  for(const side of [-1,1]) for(let k=0;k<7;k++){
   const win=add(new THREE.BoxGeometry(.035, .82, .92),busGlass,side*W*.447,2.03,-3.55+k*1.08);
   win.position.z=Math.min(4.15,win.position.z);
  }
  add(new THREE.BoxGeometry(W*.82,.12,.12),chrome,0,.72,-L*.46);
  windowPanel([[-W*.39,.98,-L*.48],[W*.39,.98,-L*.48],[W*.34,2.83,-L*.35],[-W*.34,2.83,-L*.35]],busGlass,g);
  windowPanel([[-W*.34,2.83,L*.45],[W*.34,2.83,L*.45],[W*.39,.98,L*.48],[-W*.39,.98,L*.48]],busGlass,g);
 }else if(type==='van'||type==='minivan'){  
  add(new THREE.BoxGeometry(W*.82,1.15,L*.69),paint,0,1.05,.06);
  add(taperedCabin(W*.81,.94,L*.68,.12,.04),glass,0,1.15,.04);
 }else{
  const cabW=W*(['coupe','sports','muscle'].includes(type)?.73:.78),cabH=H*.42,cabL=L*d.cab;
  const cabin=add(taperedCabin(cabW,cabH,cabL,L*d.front*.18,L*d.rear*.18),paint,0,.82,-.01);
  // Side glass is split into front and rear panes with visible pillars; no generic solid glass box.
  for(const side of [-1,1]){
   const x=side*(cabW*.405+.006),z0=-cabL*.5+L*d.front*.18,z1=cabL*.5-L*d.rear*.18;
   const y0=.91,y1=.91+cabH*.91,zt0=z0+L*d.front*.15,zt1=z1-L*d.rear*.15;
   windowPanel([[x,y0,z0],[x,y0,z1],[side*cabW*.34,y1,zt1],[side*cabW*.34,y1,zt0]],glass,g);
   if(type!=='coupe'){
    const pillar=add(new THREE.BoxGeometry(.055,cabH*.92,.075),black,side*cabW*.39,.82+cabH*.47,.02);
   }
  }
  // Front and rear windscreens are sloped trapezoids.
  windowPanel([[-cabW*.40,.94,-cabL*.49],[cabW*.40,.94,-cabL*.49],[cabW*.34,.82+cabH,-cabL*.29],[-cabW*.34,.82+cabH,-cabL*.29]],glass,g);
  windowPanel([[-cabW*.34,.82+cabH,cabL*.29],[cabW*.34,.82+cabH,cabL*.29],[cabW*.40,.94,cabL*.49],[-cabW*.40,.94,cabL*.49]],glass,g);
  add(new THREE.BoxGeometry(W*.82,.07,L*.035),paint,0,.82+cabH,.0);
 }
 // Distinct utility silhouettes: open pickup bed, SUV roof rails and performance aero.
 if(pickup){
  add(new THREE.BoxGeometry(W*.78,.08,L*.35),black,0,.84,L*.31);
  for(const side of [-1,1]) add(new THREE.BoxGeometry(.08,.48,L*.36),paint,side*W*.42,1.03,L*.31);
  add(new THREE.BoxGeometry(W*.78,.08,.10),paint,0,1.03,L*.49);
  add(new THREE.BoxGeometry(W*.72,.08,.10),black,0,.90,L*.13);
 }
 if(suv){
  for(const side of [-1,1]){const rail=add(new THREE.BoxGeometry(.055,.07,L*.48),chrome,side*W*.34,H*.72,.02);rail.rotation.z=side*.025;}
 }
 if(type==='muscle'||type==='sports'){
  add(new THREE.BoxGeometry(W*.66,.11,.42),black,0,.82,-L*.34);
  add(new THREE.BoxGeometry(W*.84,.09,.28),black,0,.48,L*.47);
 }
 // Front/rear bumpers, grille, chrome surround, plates, headlights and tail lamps.
 add(new THREE.BoxGeometry(W*.98,.19,.22),black,0,.36,-L*.49);
 add(new THREE.BoxGeometry(W*.98,.19,.22),black,0,.36,L*.49);
 add(new THREE.BoxGeometry(W*.43,.17,.035),black,0,.58,-L*.505);
 add(new THREE.BoxGeometry(W*.25,.045,.045),chrome,0,.59,-L*.53);
 for(const x of [-W*.35,W*.35]){
  add(new THREE.BoxGeometry(W*.22,.115,.055),head,x,.68,-L*.505);
  add(new THREE.BoxGeometry(W*.19,.13,.055),tail,x,.67,L*.505);
  add(new THREE.BoxGeometry(.12,.09,.055),amber,x*1.04,.68,-L*.51);
  add(new THREE.BoxGeometry(.12,.09,.055),amber,x*1.04,.68,L*.51);
  // Mirrors are mounted on the front doors, not floating beside the car.
  add(new THREE.BoxGeometry(.18,.11,.27),paint,x*1.1,1.08,-L*.19);
  add(new THREE.BoxGeometry(.16,.075,.24),black,x*1.1,1.10,-L*.19);
 }
 // Wheel arches, tyres, alloy faces and hub details.
 const radius=(truck||bus)?.49:d.wheel;
 const wheelZ=type==='semi'?[-5.15,-4.15,1.25,2.55,3.85]:type==='bus'?[-3.65,3.55]:truck?[-3,-.7,2.8]:[-L*.31,L*.31];
 for(const x of [-W*.52,W*.52])for(const z of wheelZ){
  add(new THREE.BoxGeometry(.16,.78,.92),black,x,.43,z);
  const wheel=add(new THREE.CylinderGeometry(radius,radius,.25,28),black,x,.4,z);wheel.rotation.z=Math.PI/2;
  const rim=new THREE.Mesh(new THREE.CylinderGeometry(radius*.63,radius*.63,.265,20),chrome);rim.rotation.z=Math.PI/2;wheel.add(rim);
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,.28,16),black);hub.rotation.z=Math.PI/2;wheel.add(hub);
  for(let k=0;k<8;k++){const a=k*Math.PI/4,spoke=new THREE.Mesh(new THREE.BoxGeometry(.035,radius*.78,.035),chrome);spoke.position.set(0,Math.sin(a)*radius*.31,Math.cos(a)*radius*.31);spoke.rotation.x=a;wheel.add(spoke);}
 }
 g.userData.length=L;g.userData.width=W;g.userData.indicators=[];g.userData.wheels=[];
 g.traverse(o=>{if(o.isMesh&&o.geometry?.type==='CylinderGeometry'&&o.parent===g)g.userData.wheels.push(o);});
 for(const x of [-1,1])for(const z of [-L*.51,L*.51]){const lamp=add(new THREE.BoxGeometry(.15,.12,.06),amber.clone(),x*W*.46,.72,z);lamp.userData.side=Math.sign(x);g.userData.indicators.push(lamp);}
 return bake(g,paint,env);
}


export class Traffic {
  constructor(scene, env) {
    this.group = new THREE.Group(); scene.add(this.group); this.cars = []; this.density = 1; this.overtakes = 0; this.clock = 0; this.remotePlayers = []; this.onOvertake = null; this._ovSeq = 0; this.P = { x: 0, z: 0, len: 4.4, wid: 1.9, speed: 0, dir: 1 };
    for (const type of ORDER) {
      const g = makeTrafficCar(type, COLORS[0], env); g.visible = false; this.group.add(g);
      this.cars.push({ type, len: TYPES[type].len, wid: TYPES[type].wid, mesh: g, paint: g.userData.paint, active: false, dir: 1, lane: 0, tgt: 0, home: 0, x: 0, z: 0, pz: 0, speed: 0, desired: 0, cool: 0, passed: false, spawnId: 0,
        hornCool: 0, hornDelay: -1, hornSignalTimer: 0, hornSignalDir: 0, hornPendingLane: -1, hornYieldSlow: 0, hornLatSpeed: 0, hornOrigin: null });
    }
  }
  cycle() { this.setDensity((this.density + 1) % 3); return NAMES[this.density]; }
  setDensity(i) { this.density = i; this.cars.forEach((c, k) => { if (k >= COUNTS[i]) { c.active = false; c.mesh.visible = false; } }); }
  pickDir(c) {                             // keep roughly ONCOMING_SHARE of the active cars oncoming, with some randomness
    let on = 0, all = 0; for (const o of this.cars) if (o.active && o !== c) { all++; if (o.dir < 0) on++; }
    return Math.random() < (on < all * ONCOMING_SHARE ? 0.85 : 0.15) ? -1 : 1;
  }
  spawn(c, ps, initial) {
    for (let tr = 0; tr < 8; tr++) {
      const T = TYPES[c.type], dir = this.pickDir(c), set = dir > 0 ? SAME_LANES : ONCOMING_LANES, outer = outerLane(set);
      const lane = HEAVY.has(c.type) ? outer : set[Math.random() * 2 | 0];      // heavy vehicles keep to the outer lane
      const desired = R(T.spd[0], T.spd[1]) * (lane === outer ? 0.92 : 1.03), ahead = initial || dir < 0 || desired <= ps + 2;
      const z = initial ? -R(dir < 0 ? 120 : 60, 400) : ahead ? -R(380, 470) : R(110, 200);
      if (this.cars.some(o => o.active && o !== c && Math.abs(o.x - LX(lane)) < 3 && Math.abs(o.z - z) < (dir < 0 ? 90 : 45) + (o.len + c.len) / 2)) continue;
      Object.assign(c, { active: true, dir, lane, tgt: lane, home: lane, x: LX(lane), z, pz: z, speed: desired, desired, cool: R(0, 4), passed: dir < 0 || z > 0, spawnId: ++this._ovSeq,
        hornCool: 0, hornDelay: -1, hornSignalTimer: 0, hornSignalDir: 0, hornPendingLane: -1, hornYieldSlow: 0, hornLatSpeed: 0, hornOrigin: null });
      c.paint.color.setHex(COLORS[Math.random() * COLORS.length | 0]);
      c.mesh.visible = true; return;
    }
  }
  setRemotePlayers(list) {
    this.remotePlayers = Array.isArray(list) ? list : [];
  }
  // Triggers staggered smart horn reactions for qualifying same-direction AI vehicles ahead of origin.
  onHorn(origin) {
    if (!origin) return 0;
    const ranked = rankHornCandidates(origin, this.cars, HORN_CONFIG);
    ranked.forEach(({ car, info }, idx) => {
      car.hornDelay = computeReactionDelay(car.type, info.distAhead, idx);
      car.hornCool = HORN_CONFIG.carCooldownSec;
      car.hornOrigin = { x: origin.x, z: origin.z || 0, speed: origin.speed || 0, len: 4.4, wid: 1.9, dir: 1 };
    });
    return ranked.length;
  }
  blocked(c, nl, o, extraGap = 0) {           // would moving c into lane nl collide with o (now or soon)? same-direction cars only
    const lx = LX(nl), lim = (c.wid + o.wid) / 2 + 0.6, ot = o.tgt === undefined ? o.x : LX(o.tgt);
    if (Math.abs(o.x - lx) > lim && Math.abs(ot - lx) > lim) return false;
    const hl = (c.len + o.len) / 2, dz = (o.z - c.z) * c.dir;            // dz < 0: o is ahead of c in c's own direction of travel
    return dz < hl + 10 + extraGap + Math.max(0, o.speed - c.speed) * 1.5 && dz > -(hl + 12 + extraGap + Math.max(0, c.speed - o.speed) * 1.5);
  }
  update(dt, p) {
    this.clock += dt; const P = this.P; P.x = p.x; P.speed = p.speed; const ps = p.speed; let hit = null;
    this.cars.forEach((c, k) => { if (!c.active && k < COUNTS[this.density]) this.spawn(c, ps, false); });
    for (const c of this.cars) {
      if (!c.active) continue;
      const d = c.dir; let gap = 1e9, lead = null;
      const look = o => { if (o === c || o.dir !== d || (c.z - o.z) * d <= 0 || Math.abs(o.x - c.x) > (o.wid + c.wid) / 2 + 0.5) return; const g = (c.z - o.z) * d - (o.len + c.len) / 2; if (g < gap) { gap = g; lead = o; } };
      for (const o of this.cars) if (o.active) look(o); look(P);           // the player only counts as a leader for same-direction cars
      const safe = 6 + c.speed * 0.8; let target = c.desired;
      if (c.hornYieldSlow > 0) {
        c.hornYieldSlow = Math.max(0, c.hornYieldSlow - dt);
        target *= getVehicleReactionProfile(c.type).yieldFactor;
      }
      if (lead && gap < safe * 1.6) target = Math.min(target, lead.speed + (gap - safe * 0.6) * 0.4);
      if (lead && gap < safe * 0.5) target = Math.min(target, lead.speed * 0.8);
      c.speed = Math.max(0, c.speed + clamp(target - c.speed, -9 * dt, 3 * dt));
      if (c.hornCool > 0) c.hornCool = Math.max(0, c.hornCool - dt);
      // Smart horn reaction state machine: delay -> safe-lane check -> pre-turn indicator -> safety re-check -> smooth yield
      if (c.hornDelay >= 0) {
        c.hornDelay -= dt;
        if (c.hornDelay < 0) {
          c.hornDelay = -1;
          if (c.dir === 1 && c.lane === c.tgt) {
            const origin = c.hornOrigin || P;
            const safeLane = chooseSafeYieldLane(
              c,
              origin,
              this.cars,
              SAME_LANES,
              (car, nl, other, extra) => this.blocked(car, nl, other, extra),
              this.remotePlayers
            );
            if (safeLane !== null) {
              c.hornPendingLane = safeLane;
              c.hornSignalDir = Math.sign(safeLane - c.lane);
              c.hornSignalTimer = HORN_CONFIG.indicatorLeadSec;
              c.cool = Math.max(c.cool, HORN_CONFIG.carCooldownSec);
            } else {
              // No safe adjacent lane: stay in lane and ease speed slightly (no forced merges or hard braking)
              c.hornYieldSlow = HORN_CONFIG.yieldSlowDurationSec;
              c.hornSignalDir = 0;
              c.hornPendingLane = -1;
            }
          }
          c.hornOrigin = null;
        }
      }
      if (c.hornSignalTimer > 0) {
        c.hornSignalTimer = Math.max(0, c.hornSignalTimer - dt);
        if (c.hornSignalTimer <= 0 && c.hornPendingLane >= 0) {
          const nl = c.hornPendingLane;
          const profile = getVehicleReactionProfile(c.type);
          const stillClear = c.lane === c.tgt && SAME_LANES.includes(nl)
            && !this.cars.some(o => o.active && o !== c && o.dir === c.dir && this.blocked(c, nl, o, profile.extraGap))
            && !this.blocked(c, nl, P, profile.extraGap)
            && !this.remotePlayers.some(obs => this.blocked(c, nl, obs, profile.extraGap));
          if (stillClear) {
            c.tgt = nl;
            c.hornLatSpeed = profile.latSpeed;
            c.cool = Math.max(c.cool, HORN_CONFIG.carCooldownSec);
          } else {
            c.hornYieldSlow = HORN_CONFIG.yieldSlowDurationSec;
          }
          c.hornPendingLane = -1;
          c.hornSignalDir = 0;
        }
      }
      c.cool -= dt;
      if (c.cool <= 0 && c.lane === c.tgt && c.hornSignalTimer <= 0 && !HEAVY.has(c.type)) {
        const set = d > 0 ? SAME_LANES : ONCOMING_LANES, stuck = lead && gap < safe * 1.3 && lead.speed < c.desired - 2;
        const opts = stuck ? [-1, 1] : (c.lane !== c.home ? [Math.sign(c.home - c.lane)] : []);   // overtake when stuck; drift back to home lane when clear
        for (const dl of opts) { const nl = c.lane + dl; if (nl !== set[0] && nl !== set[1]) continue;
          if (!this.cars.some(o => o.active && o !== c && o.dir === d && this.blocked(c, nl, o)) && (d < 0 || !this.blocked(c, nl, P))) { c.tgt = nl; c.cool = 5; break; } }
      }
      const latMax = c.lane !== c.tgt && c.hornLatSpeed > 0 ? c.hornLatSpeed : 2.4;
      const dx = LX(c.tgt) - c.x; c.x += clamp(dx, -latMax * dt, latMax * dt);
      if (Math.abs(LX(c.tgt) - c.x) < 0.05) { c.lane = c.tgt; c.hornLatSpeed = 0; }
      c.pz = c.z; c.z += (ps - d * c.speed) * dt;                                // oncoming cars close at (player speed + their speed)
      if (d > 0 && !c.passed && c.z > 0 && c.pz <= 0) {
        c.passed = true;
        if (ps > c.speed) {
          this.overtakes++;
          const latGap = Math.abs(c.x - p.x);
          if (this.onOvertake && latGap < 6.0) this.onOvertake(c.spawnId, latGap);
        }
      }
      if (c.z > 210 || c.z < -520) { c.active = false; c.mesh.visible = false; this.spawn(c, ps, false); continue; }
      c.mesh.position.set(c.x, 0, c.z); c.mesh.rotation.y = (d < 0 ? Math.PI : 0) + clamp(-dx * 0.1, -0.12, 0.12) * d;
      const dir = c.hornSignalTimer > 0 && c.hornSignalDir !== 0 ? c.hornSignalDir : Math.sign(c.tgt - c.lane);
      const blink = dir !== 0 && Math.sin(this.clock * 11) > 0;     // turn indicators match pre-turn yield and lane-change direction
      for (const l of c.mesh.userData.indicators) l.material.opacity = blink && l.userData.side * d === dir ? 0.98 : 0.08;
      // collision with the player (AABB), resolved so cars never overlap
      const penX = (P.wid + c.wid) / 2 - Math.abs(c.x - p.x), penZ = (P.len + c.len) / 2 - Math.abs(c.z);
      if (penX > 0 && penZ > 0) {
        const side = Math.sign(p.x - c.x) || 1, hl = (P.len + c.len) / 2;
        if (d < 0) {                                                               // oncoming car
          const rel = ps + c.speed;
          if (penZ < penX) { hit = { rear: false, head: true, cSpeed: c.speed, side, pushX: side * penX * 0.5, sev: rel }; c.active = false; c.mesh.visible = false; this.spawn(c, ps, false); continue; }   // head-on: wreck removed, big hit for the player
          c.x -= side * penX * 0.4; hit = { rear: false, cSpeed: c.speed, side, pushX: side * penX * 0.6, sev: Math.abs(p.latV || 0) + rel * 0.3 };   // side-swipe
        } else {
          const rel = ps - c.speed;
          if (penZ < penX) { const ahead = c.z < 0; c.z = ahead ? -hl - 0.02 : hl + 0.02; if (ahead) c.speed += Math.min(Math.max(rel, 0), 12) * 0.25; else c.speed = Math.min(c.speed, ps) * 0.8; hit = { rear: ahead, cSpeed: c.speed, side, pushX: 0, sev: Math.abs(rel) }; }
          else { c.x -= side * penX * 0.4; hit = { rear: false, cSpeed: c.speed, side, pushX: side * penX * 0.6, sev: Math.abs(p.latV || 0) + Math.abs(rel) * 0.3 }; }
        }
      }
    }
    // Safety pass: two same-direction AI cars may never stay overlapped (e.g. after one is shoved by a player collision); the trailing one is moved back and slowed.
    const A = this.cars;
    for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
      const a = A[i], b = A[j]; if (!a.active || !b.active || a.dir !== b.dir) continue;
      if (Math.abs(a.x - b.x) < (a.wid + b.wid) / 2 - 0.05 && Math.abs(a.z - b.z) < (a.len + b.len) / 2 - 0.05) {
        const lead = (a.z - b.z) * a.dir < 0 ? a : b, trail = lead === a ? b : a;
        trail.z = lead.z + lead.dir * ((lead.len + trail.len) / 2 + 0.1); trail.speed = Math.min(trail.speed, lead.speed); trail.mesh.position.z = trail.z;
      }
    }
    return hit;
  }
}
