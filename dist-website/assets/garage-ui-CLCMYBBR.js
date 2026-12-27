import{C as e,F as t,I as n,L as r,S as i,at as a,b as o,ct as s,dt as c,ft as l,it as u,lt as d,ot as f,st as p,ut as m}from"./index-Bm8VAl6y.js";var h=(e,t,n=``)=>{let r=document.createElement(e);return t&&(r.className=t),n&&(r.innerHTML=n),r},g=e=>`${Math.max(0,Math.floor(e)).toLocaleString()} VC`,_=e=>`#`+(e>>>0).toString(16).padStart(6,`0`),v=class{constructor(e,t,n){this.game=e,this.store=t,this.mainMenu=n,this.tab=`garage`,this.category=`all`,this.visualSlot=`paintId`,this.previewCarId=t.getProfile().selectedCarId,this.notice=``,this.noticeOk=!0,this.noticeTimer=null,this.root=h(`section`,`vr-garage hidden`),this.root.setAttribute(`role`,`dialog`),this.root.setAttribute(`aria-label`,`3D Garage Showroom`),this.root.innerHTML=`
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
    `,document.body.appendChild(this.root),this.dragSurface=this.root.querySelector(`.gar-drag-surface`),this.heroInfo=this.root.querySelector(`#gar-hero-info`),this.dock=this.root.querySelector(`#gar-dock`),this.vcEl=this.root.querySelector(`#gar-vc`),this.toastEl=this.root.querySelector(`#gar-toast`),this._opening=!1,this._bindEvents(),this.store.subscribe(()=>{this.isOpen()&&this._render()})}isOpen(){return!this.root.classList.contains(`hidden`)}async open(e=`garage`){if(this._opening)return;this.tab=e,this.previewCarId=this.store.getProfile().selectedCarId;let t=()=>{this.mainMenu.root.classList.add(`hidden`),this.root.classList.remove(`hidden`),this.game.enterGarage(this.previewCarId,this.store.getCarCustomization(this.previewCarId)),this.game.garage.setPreset(`hero`),this._render()};if(this.game.garage)t();else{this._opening=!0;try{await o(`LOADING GARAGE...`,()=>{this.game.ensureGarage(),t()})}finally{this._opening=!1}}}closeToMenu(){this.root.classList.add(`hidden`),this.game.exitGarage(),this.mainMenu.show()}driveSelected(){let e=this.store.getProfile();e.ownedCars.includes(this.previewCarId)&&e.selectedCarId!==this.previewCarId&&this.store.chooseCar(this.previewCarId),this.root.classList.add(`hidden`),this.game.exitGarage(),this.mainMenu.launch(null)}_flash(e,t=!0){this.notice=e,this.noticeOk=t,this.toastEl.textContent=e,this.toastEl.className=`gar-toast show `+(t?`ok`:`err`),clearTimeout(this.noticeTimer),this.noticeTimer=setTimeout(()=>{this.toastEl.classList.remove(`show`)},2600)}_bindEvents(){this.root.querySelector(`#gar-back`).onclick=()=>this.closeToMenu(),this.root.querySelector(`#gar-drive`).onclick=()=>this.driveSelected(),this.root.querySelectorAll(`.gar-tab`).forEach(e=>{e.onclick=()=>{if(this.tab=e.dataset.tab,this.tab===`upgrades`||this.tab===`customize`){let e=this.store.getProfile();e.ownedCars.includes(this.previewCarId)||(this.previewCarId=e.selectedCarId,this._syncPreviewCar())}this._render()}}),this.root.querySelectorAll(`.gar-cam`).forEach(e=>{e.onclick=()=>{this.game.garage.setPreset(e.dataset.cam),this.game.render(),this.root.querySelectorAll(`.gar-cam`).forEach(t=>t.classList.toggle(`active`,t===e))}});let e=new Map,t=()=>{let t=[...e.values()];return t.length<2?0:Math.hypot(t[0].x-t[1].x,t[0].y-t[1].y)},n=0;this.dragSurface.addEventListener(`pointerdown`,r=>{this.dragSurface.setPointerCapture(r.pointerId),e.set(r.pointerId,{x:r.clientX,y:r.clientY}),this.game.garage.dragging=!0,n=t()}),this.dragSurface.addEventListener(`pointermove`,r=>{if(!e.has(r.pointerId))return;let i=e.get(r.pointerId),a=r.clientX-i.x,o=r.clientY-i.y;if(e.set(r.pointerId,{x:r.clientX,y:r.clientY}),e.size>=2){let e=t();n>0&&this.game.garage.zoomBy((n-e)*3.5),n=e}else this.game.garage.rotateBy(a,o)});let r=t=>{e.delete(t.pointerId),e.size<2&&(n=0),e.size===0&&(this.game.garage.dragging=!1)};this.dragSurface.addEventListener(`pointerup`,r),this.dragSurface.addEventListener(`pointercancel`,r),this.dragSurface.addEventListener(`wheel`,e=>{e.preventDefault(),this.game.garage.zoomBy(e.deltaY)},{passive:!1})}_syncPreviewCar(){let e=this.store.getProfile(),t=d(this.previewCarId),n=e.ownedCars.includes(t.id)?this.store.getCarCustomization(t.id):null;this.game.garage.setCar(t,n)}_renderHeroInfo(){let e=this.store.getProfile(),t=d(this.previewCarId),n=e.ownedCars.includes(t.id),r=e.selectedCarId===t.id,i=n?this.store.getCarUpgrades(t.id):{},o=p(t,i),c=s(o),l=a.find(e=>e.id===t.category),u=``;if(r)u=`<span class="gar-badge selected">ACTIVE CAR</span>`;else if(n)u=`<button type="button" class="gar-action-btn" id="gar-select-car">SELECT CAR</button>`;else{let n=e.credits>=t.price;u=`<button type="button" class="gar-action-btn buy${n?``:` locked`}" id="gar-buy-car" ${n?``:`disabled`}>BUY · ${g(t.price)}</button>`}let f=(e,t)=>`<div class="gar-stat"><span>${e}</span><div class="gar-bar"><i style="width:${t}%"></i></div><b>${t}</b></div>`,m=n?Math.round(this.store.getCarDamage?.(t.id)||0):0,h=m>0?Math.max(50,Math.round(m*4)):0,_=n&&m>0?`<button type="button" class="gar-repair-btn" id="gar-repair-car">REPAIR (${m}%) · ${g(h)}</button>`:``;this.heroInfo.innerHTML=`
      <div class="gar-car-meta">
        <div class="gar-cat">${l?l.short:`CAR`} · ${t.drivetrain} · ${t.engineType}</div>
        <h2>${t.name}</h2>
        <p>${t.tagline}</p>
        <div class="gar-specs-line">${o.hp} HP · ${Math.round(o.vmax*3.6)} KM/H · ${t.weightKg} KG${n?` · DMG ${m}%`:``}</div>
      </div>
      <div class="gar-stats-box">
        ${f(`SPEED`,c.speed)}
        ${f(`ACCEL`,c.accel)}
        ${f(`HANDLING`,c.handling)}
        ${f(`BRAKING`,c.braking)}
        ${f(`GRIP`,c.grip)}
      </div>
      <div class="gar-hero-action">${u}${_}</div>
    `;let v=this.heroInfo.querySelector(`#gar-repair-car`);v&&(v.onclick=()=>{let e=this.store.repairCar?.(t.id,h);e?.ok?(this.game.vehicle?.setDamage?.(0),this._flash(`${t.name} repaired to 100%!`,!0)):this._flash(e?.reason||`Not enough VC to repair.`,!1)});let y=this.heroInfo.querySelector(`#gar-select-car`);y&&(y.onclick=()=>{this.store.chooseCar(t.id).ok&&(this.game.applySelectedCar(),this._flash(`${t.name} selected for racing!`))});let b=this.heroInfo.querySelector(`#gar-buy-car`);b&&(b.onclick=()=>{let e=this.store.buyCar(t.id);e.ok?(this.game.applySelectedCar(),this._syncPreviewCar(),this._flash(`Purchased ${t.name}!`,!0)):this._flash(e.reason,!1)})}_renderGarageOrShop(e){let t=this.store.getProfile(),n=e?m(this.category):u.filter(e=>t.ownedCars.includes(e.id)),r=e?`<div class="gar-filters">
          <button type="button" class="gar-pill${this.category===`all`?` active`:``}" data-cat="all">ALL (10)</button>
          ${a.map(e=>`<button type="button" class="gar-pill${this.category===e.id?` active`:``}" data-cat="${e.id}">${e.short}</button>`).join(``)}
        </div>`:`<div class="gar-filters"><span class="gar-note">OWNED GARAGE: ${n.length} / ${u.length} VEHICLES</span></div>`,i=n.map(e=>{let n=t.ownedCars.includes(e.id),r=t.selectedCarId===e.id,i=this.previewCarId===e.id,o=!n&&t.credits>=e.price,s=r?`ACTIVE`:n?`OWNED`:o?g(e.price):`🔒 ${g(e.price)}`,c=a.find(t=>t.id===e.category);return`<button type="button" class="gar-car-card${i?` active`:``}${n?` owned`:` locked`}" data-car="${e.id}">
        <span class="gar-card-cat">${c?c.short:``}</span>
        <b>${e.name}</b>
        <small>${e.hp} HP · ${e.drivetrain}</small>
        <em class="${r?`sel`:n?`own`:o?`buy`:`lock`}">${s}</em>
      </button>`}).join(``);this.dock.innerHTML=`${r}<div class="gar-strip">${i}</div>`,this.dock.querySelectorAll(`.gar-pill`).forEach(e=>{e.onclick=()=>{this.category=e.dataset.cat,this._renderGarageOrShop(!0)}}),this.dock.querySelectorAll(`.gar-car-card`).forEach(e=>{e.onclick=()=>{this.previewCarId=e.dataset.car,this._syncPreviewCar(),this._render()}})}_renderUpgrades(){let e=this.store.getProfile(),t=d(e.ownedCars.includes(this.previewCarId)?this.previewCarId:e.selectedCarId),n=this.store.getCarUpgrades(t.id),r=f.map(r=>{let i=n[r.id]||0,a=c(r.id,i),o=l(r.id,t,n),s=a!==null&&e.credits>=a,u=Array.from({length:r.maxLevel},(e,t)=>`<i class="${t<i?`on`:``}"></i>`).join(``);return`<div class="gar-upg-card">
        <div class="gar-upg-head"><b>${r.label}</b><span>LV ${i}/${r.maxLevel}</span></div>
        <div class="gar-pips">${u}</div>
        <small>${o}</small>
        <button type="button" class="gar-upg-btn${a===null?` max`:s?``:` locked`}" data-upg="${r.id}" ${a===null||!s?`disabled`:``}>
          ${a===null?`MAXED`:g(a)}
        </button>
      </div>`}).join(``);this.dock.innerHTML=`
      <div class="gar-filters"><span class="gar-note">UPGRADING: ${t.name.toUpperCase()} — ALL UPGRADES AFFECT REAL DRIVING PHYSICS</span></div>
      <div class="gar-upg-grid">${r}</div>
    `,this.dock.querySelectorAll(`.gar-upg-btn`).forEach(e=>{e.onclick=()=>{let n=this.store.buyUpgrade(t.id,e.dataset.upg);n.ok?(this.game.applySelectedCar(),this._flash(`${e.dataset.upg.toUpperCase()} upgraded to LV ${n.newLevel}!`,!0)):this._flash(n.reason,!1)}})}_renderCustomize(){let e=this.store.getProfile(),n=d(e.ownedCars.includes(this.previewCarId)?this.previewCarId:e.selectedCarId),i=this.store.getCarCustomization(n.id),a=t[this.visualSlot],o=Object.entries(t).map(([e,t])=>`<button type="button" class="gar-pill${e===this.visualSlot?` active`:``}" data-slot="${e}">${t.label.toUpperCase()}</button>`).join(``),s=a.list.map(t=>{let n=i[this.visualSlot]===t.id,a=r(e,this.visualSlot,t.id),o=a||e.credits>=t.price,s=this.visualSlot===`paintId`||this.visualSlot===`underglowId`?`<span class="gar-swatch" style="background:${_(t.hex)}"></span>`:this.visualSlot===`interiorId`?`<span class="gar-swatch" style="background:linear-gradient(135deg,${_(t.seat)},${_(t.accent)})"></span>`:``;return`<button type="button" class="gar-vis-card${n?` active`:``}${o?``:` locked`}" data-item="${t.id}" ${!a&&!o?`disabled`:``}>
        ${s}
        <b>${t.label}</b>
        <em>${n?`EQUIPPED`:a?`OWNED`:g(t.price)}</em>
      </button>`}).join(``),c=`<div class="gar-plate-bar">
      <label for="gar-plate-in">PLATE</label>
      <input id="gar-plate-in" type="text" maxlength="8" value="${(i.plateText||`VOLT 01`).replace(/"/g,`&quot;`)}" placeholder="VOLT 01" />
      <button type="button" id="gar-plate-save">APPLY</button>
    </div>`;this.dock.innerHTML=`<div class="gar-filters">${o}${c}</div><div class="gar-strip">${s}</div>`;let l=this.dock.querySelector(`#gar-plate-save`),u=this.dock.querySelector(`#gar-plate-in`);l&&u&&(l.onclick=()=>{let e=this.store.setPlateText?.(n.id,u.value);e?.ok&&(this.game.applySelectedCar(),this.game.garage.setPreset(`rear`),this._flash(`Number plate set to ${e.plateText}!`,!0))}),this.dock.querySelectorAll(`.gar-pill`).forEach(e=>{e.onclick=()=>{this.visualSlot=e.dataset.slot,this.visualSlot===`interiorId`?this.game.garage.setPreset(`interior`):this.game.garage.inInterior&&this.game.garage.setPreset(`hero`),this._renderCustomize()}}),this.dock.querySelectorAll(`.gar-vis-card`).forEach(e=>{e.onclick=()=>{let t=this.store.setVisual(n.id,this.visualSlot,e.dataset.item);t.ok?(this.game.garage.applyCustomization(this.store.getCarCustomization(n.id)),this.game.applySelectedCar(),t.unlocked&&this._flash(`Unlocked & equipped!`,!0)):this._flash(t.reason,!1)}})}_renderSettings(){let t=this.store.getProfile(),r=n(),a=this.game.audio,o=()=>a.platformMuted?`MUTED (SDK)`:a.muted?`OFF`:`ON`,s=this.game.graphicsQuality||`medium`,c=this.game.weatherMode||`clear`,l=Object.values(i).map(e=>`<button type="button" class="gar-pill${e.id===s?` active`:``}" data-gfx="${e.id}">${e.label.toUpperCase()}</button>`).join(``),d=e.map(e=>`<button type="button" class="gar-pill${e.id===c?` active`:``}" data-weather="${e.id}">${e.label.toUpperCase()}</button>`).join(``);this.dock.innerHTML=`
      <div class="gar-settings-grid">
        <div class="gar-set-box">
          <h3>GRAPHICS &amp; WEATHER</h3>
          <div class="gar-set-pills">${l}</div>
          <div class="gar-set-pills">${d}</div>
        </div>
        <div class="gar-set-box">
          <h3>AUDIO &amp; HORN</h3>
          <label class="gar-set-row"><span>Master Audio</span><button type="button" class="mp-mini" id="gar-mute"${a.platformMuted?` disabled`:``}>${o()}</button></label>
          <label class="gar-set-row"><span>Horn Volume</span><input id="gar-hvol" type="range" min="0" max="100" value="${Math.round(a.getHornVolume()*100)}" /></label>
        </div>
        <div class="gar-set-box">
          <h3>RECORDS &amp; DAILY</h3>
          <p class="gar-set-p">${r.label} · <b>${t.daily.claimed?`✓ DONE`:g(r.reward)}</b></p>
          <p class="gar-set-p">Cars: <b>${t.ownedCars.length}/${u.length}</b> · Drift: <b>${Math.round(t.stats.bestDriftScore||0).toLocaleString()}</b> · Badges: <b>${(t.achievements||[]).length}/8</b></p>
        </div>
      </div>
      <div class="gar-disclaimer">Keys: <b>Shift</b> Nitro · <b>Space</b> Drift/E-Brake · <b>O</b> Photo Mode · <b>C</b> Camera · <b>P/Esc</b> Pause. Progress saves automatically.</div>
    `,this.dock.querySelectorAll(`[data-gfx]`).forEach(e=>{e.onclick=()=>{this.game.applyGraphicsQuality?.(e.dataset.gfx,!0),this._renderSettings()}}),this.dock.querySelectorAll(`[data-weather]`).forEach(e=>{e.onclick=()=>{this.game.setWeather?.(e.dataset.weather,!0),this._renderSettings()}});let f=this.dock.querySelector(`#gar-mute`),p=()=>{f.isConnected&&(f.disabled=a.platformMuted,f.textContent=o())};this._unsubAudioMute&&this._unsubAudioMute(),this._unsubAudioMute=a.onMuteChange(p),f.onclick=()=>{a.platformMuted||(a.setMuted(!a.muted),p())};let m=this.dock.querySelector(`#gar-hvol`);m.oninput=()=>a.setHornVolume(Number(m.value)/100)}_render(){let e=this.store.getProfile();this.vcEl.textContent=g(e.credits),this.root.querySelectorAll(`.gar-tab`).forEach(e=>e.classList.toggle(`active`,e.dataset.tab===this.tab)),this.root.querySelectorAll(`.gar-cam`).forEach(e=>e.classList.toggle(`active`,e.dataset.cam===this.game.garage.preset)),this._renderHeroInfo(),this.tab===`garage`?this._renderGarageOrShop(!1):this.tab===`shop`?this._renderGarageOrShop(!0):this.tab===`upgrades`?this._renderUpgrades():this.tab===`customize`?this._renderCustomize():this._renderSettings()}};export{v as GarageUI};