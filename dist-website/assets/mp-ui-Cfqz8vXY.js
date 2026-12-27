import{$ as e,H as t,J as n,L as r,Q as i,U as a,V as o,Y as s,tt as c}from"./index-BfsUb68J.js";var l=(e,t,n=``)=>{let r=document.createElement(e);return t&&(r.className=t),n&&(r.innerHTML=n),r},u=e=>`#`+(e>>>0).toString(16).padStart(6,`0`);async function d(e){if(!e)return!1;try{if(navigator.clipboard?.writeText)return await navigator.clipboard.writeText(e),!0}catch{}try{let t=document.createElement(`textarea`);t.value=e,t.setAttribute(`readonly`,``),t.style.position=`fixed`,t.style.opacity=`0`,document.body.appendChild(t),t.select();let n=document.execCommand(`copy`);return t.remove(),n}catch{return!1}}var f=class{constructor(t,n,r){this.game=t,this.client=n,this.mainMenu=r,this.selectedColor=o[0],this.selectedMode=`race`,this.selectedWeather=`Sunset`,this.selectedDistance=2e3,this.selectedDensity=1,this.selectedMaxPlayers=6,this.errorMsg=``,this.statusNote=``,this.inviteLinkRoomId=``,this.inviteLinkUrl=``,this.inviteFeedback=``,this.inviteFeedbackOk=!0,this.busy=!1,this.startedRoomId=null,this.launchInitialized=!1,this.unsubJoinRoom=null,this.root=l(`section`,`vr-mp hidden`),this.root.innerHTML=`<div class="vr-mp-card"></div>`,document.body.appendChild(this.root),this.card=this.root.querySelector(`.vr-mp-card`);let i=new URLSearchParams(location.search);this.prefillCode=e(i.get(`roomId`)||i.get(`room`)||``),this.client.subscribe((e,t)=>this.onEvent(e,t))}async initLaunchFlow(){if(this.launchInitialized)return!1;this.launchInitialized=!0,await r.init(),this.unsubJoinRoom?.(),this.unsubJoinRoom=r.addJoinRoomListener((e,t)=>{!e&&t?.invalidCode?(this.errorMsg=`Invalid room code in invite link.`,this.statusNote=``,this._clearOverlaysForLobby(),this.render()):this.joinFromInvite(e)});let e=r.getInviteRoomCode();return e?(await this.joinFromInvite(e),!0):r.isInstantMultiplayer()?(await this.createInstantLobby(),!0):!1}_clearOverlaysForLobby(){document.querySelectorAll(`.vr-result`).forEach(e=>e.remove()),this.game.mpRoomId?this.game.endMultiplayerToLobby():typeof this.game.enterMenu==`function`?this.game.enterMenu():this.game.inGarage&&(this.game.inGarage=!1),this.mainMenu.root.classList.add(`hidden`),this.root.classList.remove(`hidden`)}destroy(){this.unsubJoinRoom?.(),this.unsubJoinRoom=null}async joinFromInvite(t){let n=e(t);if(!i(n))this.statusNote=``,this.errorMsg=`Invalid or missing 6-character room code in invite link.`,this._clearOverlaysForLobby(),this.render();else if(!this.busy){this.busy=!0,this.errorMsg=``,this.prefillCode=n,this.statusNote=`Joining room ${n}...`,this._clearOverlaysForLobby(),this.render();try{this.client.roomId&&this.client.roomId!==n&&await this.client.leaveRoom(),this.startedRoomId=null,this.game.syncAppearanceToMultiplayer?.(),await this.client.joinRoom(n,{name:this.client.myName,color:this.selectedColor}),this.statusNote=``,this.render()}catch(e){this.statusNote=``,this.errorMsg=e?.message||`Could not join room ${n}.`,this.render()}finally{this.busy=!1}}}async createInstantLobby(){if(!this.busy){this.busy=!0,this.errorMsg=``,this.statusNote=`Creating instant private lobby...`,this._clearOverlaysForLobby(),this.render();try{this.client.roomId&&await this.client.leaveRoom(),this.startedRoomId=null,this.game.syncAppearanceToMultiplayer?.(),await this.client.createRoom({mode:this.selectedMode,weather:this.selectedWeather,density:this.selectedDensity,targetDistance:this.selectedDistance,maxPlayers:this.selectedMaxPlayers,name:this.client.myName,color:this.selectedColor}),this.statusNote=``,this.render()}catch(e){this.statusNote=``,this.errorMsg=e?.message||`Could not create instant lobby.`,this.render()}finally{this.busy=!1}}}open(){this.errorMsg=``,this.statusNote=``,this.mainMenu.root.classList.add(`hidden`),this.root.classList.remove(`hidden`),this.render(),this.client.ensureSession().catch(()=>{this.render()})}async closeToMenu(){if(this.client.roomId)try{await this.client.leaveRoom()}catch{r.leftRoom()}else r.leftRoom();this.statusNote=``,this.inviteFeedback=``,this.root.classList.add(`hidden`),this.mainMenu.show()}onEvent(e,t){e===`room-status`&&t.room?.status===`racing`&&this.startedRoomId!==t.roomId?(this.startedRoomId=t.roomId,this.statusNote=``,this.inviteFeedback=``,this.root.classList.add(`hidden`),this.game.beginMultiplayer(t.roomId,t.room)):e===`room-closed`?(this.errorMsg=`The host closed the room.`,this.statusNote=``,this.startedRoomId=null,this.inviteLinkRoomId=``,this.inviteLinkUrl=``,this.inviteFeedback=``,this.game.endMultiplayerToLobby(),this.root.classList.remove(`hidden`),this.render()):(e===`left`&&(this.startedRoomId=null,this.inviteLinkRoomId=``,this.inviteLinkUrl=``,this.inviteFeedback=``),this.root.classList.contains(`hidden`)||this.render())}showResult(e,t,r,i,a=null){let o=e.find(e=>e.uid===t),c=o?o.rank:e.length||1,u=e.map(e=>`<div class="mp-res-row${e.uid===t?` me`:``}">
          <b>${n(e.rank)}</b>
          ${this.avatarHtml(e.avatarUrl,e.color)}
          <span class="mp-res-name">${this.escape(e.name)}${e.uid===t?` (YOU)`:``}</span>
          <span class="mp-res-meta">${e.finished?s(e.finishTimeMs):`${(Math.max(0,e.distance)/1e3).toFixed(2)} km`}</span>
        </div>`).join(``),d=a?.items?.length?`<div class="vr-rewards">${a.items.map(e=>`<div class="vr-rew-row"><span>${this.escape(e.label)}${e.count>1?` ×${e.count}`:``}</span><b>+${e.amount.toLocaleString()} VC</b></div>`).join(``)}<div class="vr-rew-total"><span>TOTAL EARNED</span><b>+${a.total.toLocaleString()} VC</b></div></div>`:``,f=l(`div`,`vr-result`);f.innerHTML=`<div class="vr-result-card">
      <div class="vr-kicker">MULTIPLAYER RACE · ${(i/1e3).toFixed(1)} KM</div>
      <h2>${c===1?`YOU WON!`:`${n(c)} PLACE`}</h2>
      <div class="mp-res-list">${u}</div>
      <div class="vr-stats">${Math.round(r.maxSpeed*3.6)} <small>KM/H TOP SPEED</small><br>${r.overtakes} <small>OVERTAKES</small></div>
      ${d}
      <button type="button" class="vr-next">BACK TO MENU</button>
    </div>`,document.body.appendChild(f),f.querySelector(`.vr-next`).onclick=async()=>{f.remove(),await this.client.leaveRoom(),this.closeToMenu()}}escape(e){let t=document.createElement(`div`);return t.textContent=String(e||``),t.innerHTML}avatarHtml(e,t){let n=c(e);return n?`<img class="mp-avatar" src="${this.escape(n)}" alt="" referrerpolicy="no-referrer" />`:`<span class="mp-swatch" style="background:${u(t)}"></span>`}_ensureInviteLink(e){e&&this.inviteLinkRoomId!==e&&(this.inviteLinkRoomId=e,this.inviteLinkUrl=``,this.inviteFeedback=``,this.client.getInviteLinkInfo(e).then(t=>{if(this.inviteLinkRoomId!==e||!t?.url)return;this.inviteLinkUrl=t.url;let n=this.card.querySelector(`#mp-invite-url`);n&&(n.value=t.url)}).catch(()=>{}))}render(){let n=this.client.getSnapshot(),r=this.errorMsg||n.authError,i=r?`<div class="mp-err">${this.escape(r)}</div>`:``,s=this.statusNote?`<p class="mp-wait">${this.escape(this.statusNote)}</p>`:``,c=()=>{this.card.querySelectorAll(`.mp-avatar`).forEach(e=>{e.onerror=()=>{e.style.display=`none`}})},l=n.identitySource===`crazygames-verified`?`<span class="mp-id-badge verified">CRAZYGAMES VERIFIED</span>`:n.identitySource===`crazygames-display`?`<span class="mp-id-badge cg">CRAZYGAMES PLAYER</span>`:`<span class="mp-id-badge guest">GUEST MODE · NO LOGIN REQUIRED</span>`;if(n.roomId&&n.room){this._ensureInviteLink(n.roomId);let e=n.maxPlayers||6,t=n.minPlayers||2,r=n.players.length>=e,a=n.players.map(e=>`<div class="mp-player-row">
            ${this.avatarHtml(e.avatarUrl,e.color)}
            <span class="mp-player-name">${this.escape(e.name)}${n.user&&e.uid===n.user.uid?` (YOU)`:``}</span>
            ${e.uid===n.room.hostUid?`<span class="mp-host-tag">HOST</span>`:``}
          </div>`).join(``),o=n.room.mode===`free`?`Free Drive Together`:`${(n.room.targetDistance/1e3).toFixed(1)} km Race`,l=[`Low`,`Medium`,`High`][n.room.density]||`Medium`,u=n.players.length<t?`<p class="mp-wait">Min ${t} players recommended · share the invite link to bring friends in!</p>`:``;this.card.innerHTML=`
        <div class="vr-kicker">PRIVATE ROOM CODE · ${r?`FULL`:`OPEN`}</div>
        <div class="mp-code">${this.escape(n.roomId)}</div>
        <div class="mp-copy-row">
          <button type="button" class="mp-mini" id="mp-copy-code">COPY CODE</button>
          <button type="button" class="mp-mini mp-invite-cta" id="mp-copy-link">INVITE FRIENDS</button>
        </div>
        <div class="mp-invite-box">
          <input id="mp-invite-url" type="text" readonly value="${this.escape(this.inviteLinkUrl)}" placeholder="Click INVITE FRIENDS to generate link" aria-label="Invite link" />
        </div>
        <p class="${this.inviteFeedbackOk?`mp-wait`:`mp-err`}" id="mp-invite-feedback" ${this.inviteFeedback?``:`hidden`}>${this.escape(this.inviteFeedback)}</p>
        <p class="mp-meta">${o} · ${this.escape(n.room.weather)} · ${l} Traffic · Lobby ${n.players.length}/${e} (Min ${t})</p>
        ${i}
        ${s}
        <div class="mp-player-list">${a||`<div class="mp-empty">Waiting for racers...</div>`}</div>
        ${u}
        ${n.isHost?`<button type="button" class="mp-primary" id="mp-start">${n.room.mode===`free`?`START FREE DRIVE`:`START RACE`}</button>`:`<p class="mp-wait">Waiting for host to start...</p>`}
        <button type="button" class="mp-ghost" id="mp-leave">LEAVE ROOM</button>
      `,c();let f=this.card.querySelector(`#mp-invite-url`),p=this.card.querySelector(`#mp-invite-feedback`),m=(e,t=!0)=>{this.inviteFeedback=e,this.inviteFeedbackOk=t,p&&(p.textContent=e,p.className=t?`mp-wait`:`mp-err`,p.hidden=!e)};f&&(f.onclick=()=>f.select());let h=this.card.querySelector(`#mp-copy-code`);h.onclick=async()=>{let e=await d(n.roomId);h.textContent=e?`CODE COPIED!`:n.roomId,m(e?`Room code ${n.roomId} copied.`:`Copy failed — share code ${n.roomId} manually.`,e)};let g=this.card.querySelector(`#mp-copy-link`);g.onclick=async()=>{g.disabled=!0;try{let e=await this.client.getInviteLinkInfo(n.roomId),t=e?.url||``;if(!t){g.textContent=`INVITE FAILED`,m(`Could not generate invite link. Share room code ${n.roomId} manually.`,!1);return}this.inviteLinkUrl=t,f&&(f.value=t,f.select()),await d(t)?(g.textContent=`LINK COPIED!`,m(e.source===`crazygames`?`CrazyGames invite link copied! Share it with friends.`:`Direct invite link copied! Share it with friends.`,!0)):(g.textContent=`SELECT & COPY`,m(`Could not copy automatically — select the link above and copy it.`,!1))}catch{g.textContent=`INVITE FAILED`,m(`Could not generate invite link. Share room code ${n.roomId} manually.`,!1)}finally{g.disabled=!1}};let _=this.card.querySelector(`#mp-start`);_&&(_.onclick=async()=>{this.errorMsg=``;try{await this.client.startRace()}catch(e){this.errorMsg=e?.message||`Could not start session.`,this.render()}}),this.card.querySelector(`#mp-leave`).onclick=async()=>{await this.client.leaveRoom(),this.render()};return}let f=o.map(e=>`<button type="button" class="mp-color${e===this.selectedColor?` active`:``}" data-color="${e}" style="background:${u(e)}" aria-label="Car color ${u(e)}"></button>`).join(``),p=t.map(e=>`<option value="${e}"${e===this.selectedDistance?` selected`:``}>${(e/1e3).toFixed(0)} km</option>`).join(``),m=a.map(e=>`<option value="${e}"${e===this.selectedWeather?` selected`:``}>${e}</option>`).join(``),h=Array.from({length:5},(e,t)=>{let n=2+t;return`<option value="${n}"${n===this.selectedMaxPlayers?` selected`:``}>${n} Racers</option>`}).join(``);this.card.innerHTML=`
      <div class="vr-kicker">INSTANT MULTIPLAYER · 2–6 PLAYERS</div>
      <h2>PLAY TOGETHER</h2>
      <div class="mp-id-row">${this.avatarHtml(n.myAvatar,this.selectedColor)}${l}</div>
      ${i}
      ${s}
      <div class="mp-profile-row">
        <label for="mp-name">Racer Name</label>
        <input id="mp-name" type="text" maxlength="20" value="${this.escape(n.myName)}" placeholder="Guest" />
      </div>
      <div class="mp-colors">${f}</div>
      <div class="mp-split">
        <div class="mp-box">
          <h3>CREATE PRIVATE ROOM</h3>
          <div class="mp-field">
            <label for="mp-mode">Mode</label>
            <select id="mp-mode">
              <option value="race"${this.selectedMode===`race`?` selected`:``}>Highway Race</option>
              <option value="free"${this.selectedMode===`free`?` selected`:``}>Free Drive Together</option>
            </select>
          </div>
          <div class="mp-field" id="mp-dist-row" style="${this.selectedMode===`free`?`display:none`:``}">
            <label for="mp-dist">Distance</label>
            <select id="mp-dist">${p}</select>
          </div>
          <div class="mp-field">
            <label for="mp-max-players">Max Size</label>
            <select id="mp-max-players">${h}</select>
          </div>
          <div class="mp-field">
            <label for="mp-weather">Weather</label>
            <select id="mp-weather">${m}</select>
          </div>
          <div class="mp-field">
            <label for="mp-density">Traffic</label>
            <select id="mp-density">
              <option value="0"${this.selectedDensity===0?` selected`:``}>Low</option>
              <option value="1"${this.selectedDensity===1?` selected`:``}>Medium</option>
              <option value="2"${this.selectedDensity===2?` selected`:``}>High</option>
            </select>
          </div>
          <button type="button" class="mp-primary" id="mp-create">CREATE PRIVATE ROOM</button>
        </div>
        <div class="mp-box">
          <h3>JOIN ROOM</h3>
          <div class="mp-field">
            <label for="mp-code-input">6-Char Code</label>
            <input id="mp-code-input" type="text" maxlength="6" value="${this.escape(this.prefillCode)}" placeholder="e.g. A7K9P2" />
          </div>
          <p class="mp-meta">Lobby size: Min 2 · Max 6. Join by code or friend invite link.</p>
          <button type="button" class="mp-primary" id="mp-join">JOIN ROOM</button>
        </div>
      </div>
      <div class="mp-foot-actions">
        <button type="button" class="mp-ghost" id="mp-back">BACK TO MENU</button>
      </div>
    `,c(),this.card.querySelector(`#mp-mode`).onchange=e=>{this.selectedMode=e.target.value===`free`?`free`:`race`,this.card.querySelector(`#mp-dist-row`).style.display=this.selectedMode===`free`?`none`:`flex`},this.card.querySelectorAll(`.mp-color`).forEach(e=>{e.onclick=()=>{this.selectedColor=Number(e.dataset.color),this.card.querySelectorAll(`.mp-color`).forEach(e=>e.classList.remove(`active`)),e.classList.add(`active`)}});let g=()=>this.card.querySelector(`#mp-name`).value;this.card.querySelector(`#mp-create`).onclick=async()=>{if(!this.busy){this.busy=!0,this.errorMsg=``,this.statusNote=``,this.selectedMode=this.card.querySelector(`#mp-mode`).value===`free`?`free`:`race`,this.selectedDistance=Number(this.card.querySelector(`#mp-dist`).value),this.selectedMaxPlayers=Number(this.card.querySelector(`#mp-max-players`).value),this.selectedWeather=this.card.querySelector(`#mp-weather`).value,this.selectedDensity=Number(this.card.querySelector(`#mp-density`).value);try{this.game.syncAppearanceToMultiplayer?.(),await this.client.createRoom({mode:this.selectedMode,weather:this.selectedWeather,density:this.selectedDensity,targetDistance:this.selectedDistance,maxPlayers:this.selectedMaxPlayers,name:g(),color:this.selectedColor})}catch(e){this.errorMsg=e?.message||`Could not create room.`,this.render()}finally{this.busy=!1}}},this.card.querySelector(`#mp-join`).onclick=async()=>{if(this.busy)return;this.busy=!0,this.errorMsg=``,this.statusNote=``;let t=this.card.querySelector(`#mp-code-input`).value;this.prefillCode=e(t);try{this.game.syncAppearanceToMultiplayer?.(),await this.client.joinRoom(t,{name:g(),color:this.selectedColor})}catch(e){this.errorMsg=e?.message||`Could not join room.`,this.render()}finally{this.busy=!1}},this.card.querySelector(`#mp-back`).onclick=()=>this.closeToMenu()}};export{f as MultiplayerUI};