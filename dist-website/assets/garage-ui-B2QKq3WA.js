import{B as e,G as t,H as n,K as r,U as i,V as a,W as o,_ as s,g as c,i as l,q as u,r as d,t as f,v as p,z as m}from"./index-BvGHH2AA.js";var h=(e,t,n=``)=>{let r=document.createElement(e);return t&&(r.className=t),n&&(r.innerHTML=n),r},g=e=>`${Math.max(0,Math.floor(e)).toLocaleString()} VC`,_=e=>`#`+(e>>>0).toString(16).padStart(6,`0`),v=class{constructor(e,t,n){this.game=e,this.store=t,this.mainMenu=n,this.tab=`garage`,this.category=`all`,this.visualSlot=`paintId`,this.previewCarId=t.getProfile().selectedCarId,this.notice=``,this.noticeOk=!0,this.noticeTimer=null,this.root=h(`section`,`vr-garage hidden`),this.root.setAttribute(`role`,`dialog`),this.root.setAttribute(`aria-label`,`3D Garage Showroom`),this.root.innerHTML=`
      <div class="gar-drag-surface" data-testid="garage-canvas-area"></div>
      <div class="gar-top">
        <div class="gar-top-left">
          <button type="button" class="gar-back" id="gar-back">← MENU</button>
          <div class="gar-tabs" role="tablist">
            <button type="button" class="gar-tab" data-tab="garage" role="tab">GARAGE</button>
            <button type="button" class="gar-tab" data-tab="shop" role="tab">SHOP</button>
            <button type="button" class="gar-tab" data-tab="upgrades" role="tab">UPGRADES</button>
            <button type="button" class="gar-tab" data-tab="customize" role="tab">CUSTOMIZE</button>
            <button type="button" class="gar-tab" data-tab="settings" role="tab">SETTINGS</button>
          </div>
        </div>
        <div class="gar-top-right">
          <div class="gar-vc" id="gar-vc">0 VC</div>
          <button type="button" class="gar-drive-btn" id="gar-drive">DRIVE NOW</button>
        </div>
      </div>
      <div class="gar-hero-info" id="gar-hero-info"></div>
      <div class="gar-cam-bar" role="group" aria-label="Showroom Camera Angles">
        <button type="button" class="gar-cam" data-cam="hero">3/4</button>
        <button type="button" class="gar-cam" data-cam="front">FRONT</button>
        <button type="button" class="gar-cam" data-cam="side">SIDE</button>
        <button type="button" class="gar-cam" data-cam="rear">REAR</button>
        <button type="button" class="gar-cam" data-cam="interior">INTERIOR</button>
      </div>
      <div class="gar-toast" id="gar-toast"></div>
      <div class="gar-dock" id="gar-dock"></div>
    `,document.body.appendChild(this.root),this.dragSurface=this.root.querySelector(`.gar-drag-surface`),this.heroInfo=this.root.querySelector(`#gar-hero-info`),this.dock=this.root.querySelector(`#gar-dock`),this.vcEl=this.root.querySelector(`#gar-vc`),this.toastEl=this.root.querySelector(`#gar-toast`),this._opening=!1,this._bindEvents(),this.store.subscribe(()=>{this.isOpen()&&this._render()})}isOpen(){return!this.root.classList.contains(`hidden`)}async open(e=`garage`){if(this._opening)return;this.tab=e,this.previewCarId=this.store.getProfile().selectedCarId;let t=()=>{this.mainMenu.root.classList.add(`hidden`),this.root.classList.remove(`hidden`),this.game.enterGarage(this.previewCarId,this.store.getCarCustomization(this.previewCarId)),this.game.garage.setPreset(`hero`),this._render()};if(this.game.garage)t();else{this._opening=!0;try{await f(`LOADING GARAGE...`,()=>{this.game.ensureGarage(),t()})}finally{this._opening=!1}}}closeToMenu(){this.root.classList.add(`hidden`),this.game.exitGarage(),this.mainMenu.show()}driveSelected(){let e=this.store.getProfile();e.ownedCars.includes(this.previewCarId)&&e.selectedCarId!==this.previewCarId&&this.store.chooseCar(this.previewCarId),this.root.classList.add(`hidden`),this.game.exitGarage(),this.mainMenu.launch(null)}_flash(e,t=!0){this.notice=e,this.noticeOk=t,this.toastEl.textContent=e,this.toastEl.className=`gar-toast show `+(t?`ok`:`err`),clearTimeout(this.noticeTimer),this.noticeTimer=setTimeout(()=>{this.toastEl.classList.remove(`show`)},2600)}_bindEvents(){this.root.querySelector(`#gar-back`).onclick=()=>this.closeToMenu(),this.root.querySelector(`#gar-drive`).onclick=()=>this.driveSelected(),this.root.querySelectorAll(`.gar-tab`).forEach(e=>{e.onclick=()=>{if(this.tab=e.dataset.tab,this.tab===`upgrades`||this.tab===`customize`){let e=this.store.getProfile();e.ownedCars.includes(this.previewCarId)||(this.previewCarId=e.selectedCarId,this._syncPreviewCar())}this._render()}}),this.root.querySelectorAll(`.gar-cam`).forEach(e=>{e.onclick=()=>{this.game.garage.setPreset(e.dataset.cam),this.game.render(),this.root.querySelectorAll(`.gar-cam`).forEach(t=>t.classList.toggle(`active`,t===e))}});let e=new Map,t=()=>{let t=[...e.values()];return t.length<2?0:Math.hypot(t[0].x-t[1].x,t[0].y-t[1].y)},n=0;this.dragSurface.addEventListener(`pointerdown`,r=>{this.dragSurface.setPointerCapture(r.pointerId),e.set(r.pointerId,{x:r.clientX,y:r.clientY}),this.game.garage.dragging=!0,n=t()}),this.dragSurface.addEventListener(`pointermove`,r=>{if(!e.has(r.pointerId))return;let i=e.get(r.pointerId),a=r.clientX-i.x,o=r.clientY-i.y;if(e.set(r.pointerId,{x:r.clientX,y:r.clientY}),e.size>=2){let e=t();n>0&&this.game.garage.zoomBy((n-e)*3.5),n=e}else this.game.garage.rotateBy(a,o)});let r=t=>{e.delete(t.pointerId),e.size<2&&(n=0),e.size===0&&(this.game.garage.dragging=!1)};this.dragSurface.addEventListener(`pointerup`,r),this.dragSurface.addEventListener(`pointercancel`,r),this.dragSurface.addEventListener(`wheel`,e=>{e.preventDefault(),this.game.garage.zoomBy(e.deltaY)},{passive:!1})}_syncPreviewCar(){let e=this.store.getProfile(),t=o(this.previewCarId),n=e.ownedCars.includes(t.id)?this.store.getCarCustomization(t.id):null;this.game.garage.setCar(t,n)}_renderHeroInfo(){let t=this.store.getProfile(),r=o(this.previewCarId),a=t.ownedCars.includes(r.id),s=t.selectedCarId===r.id,c=a?this.store.getCarUpgrades(r.id):{},l=n(r,c),u=i(l),d=e.find(e=>e.id===r.category),f=``;if(s)f=`<span class="gar-badge selected">ACTIVE CAR</span>`;else if(a)f=`<button type="button" class="gar-action-btn" id="gar-select-car">SELECT CAR</button>`;else{let e=t.credits>=r.price;f=`<button type="button" class="gar-action-btn buy${e?``:` locked`}" id="gar-buy-car" ${e?``:`disabled`}>BUY · ${g(r.price)}</button>`}let p=(e,t)=>`<div class="gar-stat"><span>${e}</span><div class="gar-bar"><i style="width:${t}%"></i></div><b>${t}</b></div>`,m=a?Math.round(this.store.getCarDamage?.(r.id)||0):0,h=m>0?Math.max(50,Math.round(m*4)):0,_=a&&m>0?`<button type="button" class="gar-repair-btn" id="gar-repair-car">REPAIR (${m}%) · ${g(h)}</button>`:``;this.heroInfo.innerHTML=`
      <div class="gar-car-meta">
        <div class="gar-cat">${d?d.short:`CAR`} · ${r.drivetrain} · ${r.engineType}</div>
        <h2>${r.name}</h2>
        <p>${r.tagline}</p>
        <div class="gar-specs-line">${l.hp} HP · ${Math.round(l.vmax*3.6)} KM/H · ${r.weightKg} KG${a?` · DMG ${m}%`:``}</div>
      </div>
      <div class="gar-stats-box">
        ${p(`SPEED`,u.speed)}
        ${p(`ACCEL`,u.accel)}
        ${p(`HANDLING`,u.handling)}
        ${p(`BRAKING`,u.braking)}
        ${p(`GRIP`,u.grip)}
      </div>
      <div class="gar-hero-action">${f}${_}</div>
    `;let v=this.heroInfo.querySelector(`#gar-repair-car`);v&&(v.onclick=()=>{let e=this.store.repairCar?.(r.id,h);e?.ok?(this.game.vehicle?.setDamage?.(0),this._flash(`${r.name} repaired to 100%!`,!0)):this._flash(e?.reason||`Not enough VC to repair.`,!1)});let y=this.heroInfo.querySelector(`#gar-select-car`);y&&(y.onclick=()=>{this.store.chooseCar(r.id).ok&&(this.game.applySelectedCar(),this._flash(`${r.name} selected for racing!`))});let b=this.heroInfo.querySelector(`#gar-buy-car`);b&&(b.onclick=()=>{let e=this.store.buyCar(r.id);e.ok?(this.game.applySelectedCar(),this._syncPreviewCar(),this._flash(`Purchased ${r.name}!`,!0)):this._flash(e.reason,!1)})}_renderGarageOrShop(n){let r=this.store.getProfile(),i=n?t(this.category):m.filter(e=>r.ownedCars.includes(e.id)),a=n?`<div class="gar-filters">
          <button type="button" class="gar-pill${this.category===`all`?` active`:``}" data-cat="all">ALL (10)</button>
          ${e.map(e=>`<button type="button" class="gar-pill${this.category===e.id?` active`:``}" data-cat="${e.id}">${e.short}</button>`).join(``)}
        </div>`:`<div class="gar-filters"><span class="gar-note">OWNED GARAGE: ${i.length} / ${m.length} VEHICLES</span></div>`,o=i.map(t=>{let n=r.ownedCars.includes(t.id),i=r.selectedCarId===t.id,a=this.previewCarId===t.id,o=!n&&r.credits>=t.price,s=i?`ACTIVE`:n?`OWNED`:o?g(t.price):`🔒 ${g(t.price)}`,c=e.find(e=>e.id===t.category);return`<button type="button" class="gar-car-card${a?` active`:``}${n?` owned`:` locked`}" data-car="${t.id}">
        <span class="gar-card-cat">${c?c.short:``}</span>
        <b>${t.name}</b>
        <small>${t.hp} HP · ${t.drivetrain}</small>
        <em class="${i?`sel`:n?`own`:o?`buy`:`lock`}">${s}</em>
      </button>`}).join(``);this.dock.innerHTML=`${a}<div class="gar-strip">${o}</div>`,this.dock.querySelectorAll(`.gar-pill`).forEach(e=>{e.onclick=()=>{this.category=e.dataset.cat,this._renderGarageOrShop(!0)}}),this.dock.querySelectorAll(`.gar-car-card`).forEach(e=>{e.onclick=()=>{this.previewCarId=e.dataset.car,this._syncPreviewCar(),this._render()}})}_renderUpgrades(){let e=this.store.getProfile(),t=o(e.ownedCars.includes(this.previewCarId)?this.previewCarId:e.selectedCarId),n=this.store.getCarUpgrades(t.id),i=a.map(i=>{let a=n[i.id]||0,o=r(i.id,a),s=u(i.id,t,n),c=o!==null&&e.credits>=o,l=Array.from({length:i.maxLevel},(e,t)=>`<i class="${t<a?`on`:``}"></i>`).join(``);return`<div class="gar-upg-card">
        <div class="gar-upg-head"><b>${i.label}</b><span>LV ${a}/${i.maxLevel}</span></div>
        <div class="gar-pips">${l}</div>
        <small>${s}</small>
        <button type="button" class="gar-upg-btn${o===null?` max`:c?``:` locked`}" data-upg="${i.id}" ${o===null||!c?`disabled`:``}>
          ${o===null?`MAXED`:g(o)}
        </button>
      </div>`}).join(``);this.dock.innerHTML=`
      <div class="gar-filters"><span class="gar-note">UPGRADING: ${t.name.toUpperCase()} — ALL UPGRADES AFFECT REAL DRIVING PHYSICS</span></div>
      <div class="gar-upg-grid">${i}</div>
    `,this.dock.querySelectorAll(`.gar-upg-btn`).forEach(e=>{e.onclick=()=>{let n=this.store.buyUpgrade(t.id,e.dataset.upg);n.ok?(this.game.applySelectedCar(),this._flash(`${e.dataset.upg.toUpperCase()} upgraded to LV ${n.newLevel}!`,!0)):this._flash(n.reason,!1)}})}_renderCustomize(){let e=this.store.getProfile(),t=o(e.ownedCars.includes(this.previewCarId)?this.previewCarId:e.selectedCarId),n=this.store.getCarCustomization(t.id),r=c[this.visualSlot],i=Object.entries(c).map(([e,t])=>`<button type="button" class="gar-pill${e===this.visualSlot?` active`:``}" data-slot="${e}">${t.label.toUpperCase()}</button>`).join(``),a=r.list.map(t=>{let r=n[this.visualSlot]===t.id,i=p(e,this.visualSlot,t.id),a=i||e.credits>=t.price,o=this.visualSlot===`paintId`||this.visualSlot===`underglowId`?`<span class="gar-swatch" style="background:${_(t.hex)}"></span>`:this.visualSlot===`interiorId`?`<span class="gar-swatch" style="background:linear-gradient(135deg,${_(t.seat)},${_(t.accent)})"></span>`:``;return`<button type="button" class="gar-vis-card${r?` active`:``}${a?``:` locked`}" data-item="${t.id}" ${!i&&!a?`disabled`:``}>
        ${o}
        <b>${t.label}</b>
        <em>${r?`EQUIPPED`:i?`OWNED`:g(t.price)}</em>
      </button>`}).join(``),s=`<div class="gar-plate-bar">
      <label for="gar-plate-in">PLATE</label>
      <input id="gar-plate-in" type="text" maxlength="8" value="${(n.plateText||`VOLT 01`).replace(/"/g,`&quot;`)}" placeholder="VOLT 01" />
      <button type="button" id="gar-plate-save">APPLY</button>
    </div>`;this.dock.innerHTML=`<div class="gar-filters">${i}${s}</div><div class="gar-strip">${a}</div>`;let l=this.dock.querySelector(`#gar-plate-save`),u=this.dock.querySelector(`#gar-plate-in`);l&&u&&(l.onclick=()=>{let e=this.store.setPlateText?.(t.id,u.value);e?.ok&&(this.game.applySelectedCar(),this.game.garage.setPreset(`rear`),this._flash(`Number plate set to ${e.plateText}!`,!0))}),this.dock.querySelectorAll(`.gar-pill`).forEach(e=>{e.onclick=()=>{this.visualSlot=e.dataset.slot,this.visualSlot===`interiorId`?this.game.garage.setPreset(`interior`):this.game.garage.inInterior&&this.game.garage.setPreset(`hero`),this._renderCustomize()}}),this.dock.querySelectorAll(`.gar-vis-card`).forEach(e=>{e.onclick=()=>{let n=this.store.setVisual(t.id,this.visualSlot,e.dataset.item);n.ok?(this.game.garage.applyCustomization(this.store.getCarCustomization(t.id)),this.game.applySelectedCar(),n.unlocked&&this._flash(`Unlocked & equipped!`,!0)):this._flash(n.reason,!1)}})}_renderSettings(){let e=this.store.getProfile(),t=s(),n=this.game.audio,r=()=>n.platformMuted?`MUTED (SDK)`:n.muted?`OFF`:`ON`,i=this.game.graphicsQuality||`medium`,a=this.game.weatherMode||`clear`,o=Object.values(d).map(e=>`<button type="button" class="gar-pill${e.id===i?` active`:``}" data-gfx="${e.id}">${e.label.toUpperCase()}</button>`).join(``),c=l.map(e=>`<button type="button" class="gar-pill${e.id===a?` active`:``}" data-weather="${e.id}">${e.label.toUpperCase()}</button>`).join(``);this.dock.innerHTML=`
      <div class="gar-settings-grid">
        <div class="gar-set-box">
          <h3>GRAPHICS &amp; WEATHER</h3>
          <div class="gar-set-pills">${o}</div>
          <div class="gar-set-pills">${c}</div>
        </div>
        <div class="gar-set-box">
          <h3>AUDIO &amp; HORN</h3>
          <label class="gar-set-row"><span>Master Audio</span><button type="button" class="mp-mini" id="gar-mute"${n.platformMuted?` disabled`:``}>${r()}</button></label>
          <label class="gar-set-row"><span>Horn Volume</span><input id="gar-hvol" type="range" min="0" max="100" value="${Math.round(n.getHornVolume()*100)}" /></label>
        </div>
        <div class="gar-set-box">
          <h3>RECORDS &amp; DAILY</h3>
          <p class="gar-set-p">${t.label} · <b>${e.daily.claimed?`✓ DONE`:g(t.reward)}</b></p>
          <p class="gar-set-p">Cars: <b>${e.ownedCars.length}/${m.length}</b> · Drift: <b>${Math.round(e.stats.bestDriftScore||0).toLocaleString()}</b> · Badges: <b>${(e.achievements||[]).length}/8</b></p>
        </div>
      </div>
      <div class="gar-disclaimer">Keys: <b>Shift</b> Nitro · <b>Space</b> Drift/E-Brake · <b>O</b> Photo Mode · <b>C</b> Camera · <b>P/Esc</b> Pause. Progress saves automatically.</div>
    `,this.dock.querySelectorAll(`[data-gfx]`).forEach(e=>{e.onclick=()=>{this.game.applyGraphicsQuality?.(e.dataset.gfx,!0),this._renderSettings()}}),this.dock.querySelectorAll(`[data-weather]`).forEach(e=>{e.onclick=()=>{this.game.setWeather?.(e.dataset.weather,!0),this._renderSettings()}});let u=this.dock.querySelector(`#gar-mute`),f=()=>{u.isConnected&&(u.disabled=n.platformMuted,u.textContent=r())};this._unsubAudioMute&&this._unsubAudioMute(),this._unsubAudioMute=n.onMuteChange(f),u.onclick=()=>{n.platformMuted||(n.setMuted(!n.muted),f())};let p=this.dock.querySelector(`#gar-hvol`);p.oninput=()=>n.setHornVolume(Number(p.value)/100)}_render(){let e=this.store.getProfile();this.vcEl.textContent=g(e.credits),this.root.querySelectorAll(`.gar-tab`).forEach(e=>e.classList.toggle(`active`,e.dataset.tab===this.tab)),this.root.querySelectorAll(`.gar-cam`).forEach(e=>e.classList.toggle(`active`,e.dataset.cam===this.game.garage.preset)),this._renderHeroInfo(),this.tab===`garage`?this._renderGarageOrShop(!1):this.tab===`shop`?this._renderGarageOrShop(!0):this.tab===`upgrades`?this._renderUpgrades():this.tab===`customize`?this._renderCustomize():this._renderSettings()}};export{v as GarageUI};