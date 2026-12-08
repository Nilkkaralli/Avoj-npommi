'use strict';
(() => {
 const conf=window.VG_CONFIG||{}, base=String(conf.url||'').replace(/\/$/, '');
 let token='', member=null, revision=null, baseline='', busy=false, refreshToken='',expiresAt=0,refreshing=null;
 const sessionKey='vg84-session-v3';
 function setSession(a, persist=true){token=a.access_token;refreshToken=a.refresh_token;expiresAt=Date.now()+1000*(a.expires_in||3600);if(persist)localStorage.setItem(sessionKey,JSON.stringify({refresh_token:refreshToken}));}
 async function refreshSession(){if(refreshing)return refreshing;refreshing=(async()=>{const r=await fetch(base+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:conf.key,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:refreshToken})});const a=await r.json();if(!r.ok)throw Error('Istunto vanhentui. Ota yhteyttä liigatoimistoon.');setSession(a);})().finally(()=>refreshing=null);return refreshing;}

 const inviteToken=()=>{const t=new URLSearchParams(location.search).get('invite');return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t||'')?t:null;};
 const status=t=>$('cloudStatus').textContent=t;
 const gate=t=>$('cloudGateStatus').textContent=t;
 const state=()=>({...s,sourceRosters});
 const signature=()=>JSON.stringify({...state(),active:null});
 const dirty=()=>!!member?.commissioner && signature()!==baseline;
 async function api(path,method='GET',body){
  if(token&&refreshToken&&expiresAt<Date.now()+60000&&!path.startsWith('/auth/'))await refreshSession();
  const res=await fetch(base+path,{method,headers:{apikey:conf.key,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const txt=await res.text();let data;try{data=JSON.parse(txt)}catch{data=txt}
  if(!res.ok)throw Error(data?.msg||data?.message||data?.error_description||('HTTP '+res.status));return data;
 }
 const rpc=(name,args)=>api('/rest/v1/rpc/'+name,'POST',args);
 function guardRender(){
  if(!member)return;
  if(!member.commissioner){
   s.active=member.player_id;$('activePlayer').value=s.active;$('activePlayer').disabled=true;
   for(const id of ['lockBets','finalize','nextRound'])$(id).disabled=true;
   document.querySelectorAll('[data-transfer],[data-vg-player]').forEach(x=>x.disabled=true);
  }
 }
 const originalRender=render;
 render=function(){if(member&&!member.commissioner)s.active=member.player_id;originalRender();guardRender();if(dirty())status('Tallentamattomia komissaarin muutoksia. Paina TALLENNA VERKKOON.');};
 const originalGo=go;
 go=function(id){if(id==='admin'&&!member?.commissioner)return;originalGo(id);};
 function installState(row){revision=row.revision;s=row.payload;sourceRosters=s.sourceRosters||[];if(!member.commissioner)s.active=member.player_id;else if(!findP(s.active))s.active=s.players[0]?.id||'';baseline=signature();render();}
 async function pull(){const rows=await api('/rest/v1/vg_state?id=eq.1&select=revision,payload');if(!rows.length)throw Error('Liigatietokantaa ei ole alustettu.');installState(rows[0]);await queue();status('Verkosta päivitetty '+new Date().toLocaleTimeString('fi-FI'));}
 async function queue(){const rows=await api('/rest/v1/vg_requests?select=id,player_id,round_date,kind,payload,status,created_at&order=created_at.desc&limit=100');const el=$('cloudQueue');el.hidden=false;el.replaceChildren();let h=document.createElement('h3');h.textContent=member.commissioner?'Saapuneet kirjaukset':'Omat kirjaukset';el.append(h);
  for(const q of rows){let line=document.createElement('div');let p=findP(q.player_id);line.textContent=`${p?.name||q.player_id} | ${q.round_date} | ${q.kind==='stats'?'M/S/J: '+q.payload.g+'/'+q.payload.a+'/'+q.payload.pim:'Veto '+q.payload.type+' '+(findP(q.payload.target)?.name||q.payload.target)+' '+q.payload.stake+' VG$'} | ${ {pending:'ODOTTAA',accepted:'HYVÄKSYTTY',rejected:'HYLÄTTY'}[q.status]}`;
   if(member.commissioner&&q.status==='pending'){for(const yes of [true,false]){let b=document.createElement('button');b.textContent=yes?'HYVÄKSY':'HYLKÄÄ';b.onclick=()=>run(()=>decide(q,yes));line.append(b)}}el.append(line);
  }
  if(!rows.length)el.append('Ei kirjauksia.');
 }
 async function run(fn){if(busy)return;busy=true;try{await fn()}catch(e){status('Virhe: '+e.message);notice('Verkkotoiminto epäonnistui. Katso verkkopalkki.')}finally{busy=false}}
 async function commit(candidate,request=null,decision=null){const rev=await rpc('vg_commit',{p_revision:revision,p_state:candidate,p_request:request,p_decision:decision});await pull();status('Tallennettu yhteiseen tietokantaan. Versio '+revision);}
 async function decide(q,yes){if(dirty())throw Error('Tallenna ensin omat muutokset tai päivitä verkosta.');const c=JSON.parse(JSON.stringify(state())), r=c.round,p=c.players.find(x=>x.id===q.player_id), d=q.payload;
  if(yes){if(!p||r.date!==q.round_date||r.phase==='final')throw Error('Kierros ei ole enää avoin.');
   if(q.kind==='stats'){if(p.role!=='MV'&&d.saves)throw Error('Pelipaikka muuttunut.');r.entries[p.id]={present:d.present,g:d.g,a:d.a,pim:d.pim,saves:d.saves};r.phase='locked';}
   else{if(r.phase!=='open'||p.balance<d.stake)throw Error('Vedot suljettu tai saldo ei riitä.');let target=c.players.find(x=>x.id===d.target);if(d.type!=='winner'&&(!target||target.role==='MV'))throw Error('Virheellinen kohde.');let odds=d.type==='winner'?(d.target==='T'?4:2.1):3;p.balance-=d.stake;r.bets.push({player:p.id,type:d.type,target:d.target,stake:d.stake,odds,label:d.type==='winner'?'Voittaja: '+winnerName(d.target):'Maali: '+target.name,status:'open',payout:0});}
  }
  await commit(c,q.id,yes?'accepted':'rejected');
 }
 async function enterGame(){const rows=await api('/rest/v1/vg_members?select=player_id,commissioner,role');if(rows.length!==1)throw Error('Tunnusta ei ole aktivoitu.');member=rows[0];await pull();$('cloudGate').hidden=true;$('cloudBar').hidden=false;$('cloudIdentity').textContent=member.commissioner?'LIIGAKOMISSAARI':member.role==='manager'?'MANAGERI / PELAAJA':member.role==='agent'?'AGENTTI':findP(member.player_id)?.name||'Pelaaja';$('cloudPublish').hidden=!member.commissioner;$('nav').querySelector('[data-go="admin"]').hidden=!member.commissioner;document.querySelector('main').prepend($('cloudBar'));guardRender();}
 $('cloudLogin').onsubmit=e=>e.preventDefault();
 const oldStat=$('statForm').onsubmit,oldBet=$('betForm').onsubmit;
 $('statForm').onsubmit=e=>{if(member?.commissioner)return oldStat(e);e.preventDefault();if(!member)return;const d={present:$('present').checked,g:Number($('goals').value),a:Number($('assists').value),pim:Number($('penalties').value),saves:Number($('saves').value)};if(active()?.role!=='MV')d.saves=0;run(async()=>{await rpc('vg_submit',{p_kind:'stats',p_date:s.round.date,p_payload:d});await queue();status('Kirjaus lähetetty komissaarille.');notice('Kirjaus odottaa hyväksyntää.');})};
 $('betForm').onsubmit=e=>{if(member?.commissioner)return oldBet(e);e.preventDefault();if(!member)return;const d={type:$('betType').value,target:$('betTarget').value,stake:Number($('stake').value)};run(async()=>{await rpc('vg_submit',{p_kind:'bet',p_date:s.round.date,p_payload:d});await queue();status('Veto odottaa hyväksyntää. Panosta ei ole vielä veloitettu.');notice('Veto lähetetty.');})};
 $('cloudRefresh').onclick=()=>run(async()=>{if(dirty()&&!confirm('Hylätäänkö tallentamattomat paikalliset muutokset?'))return;await pull()});
 $('cloudPublish').onclick=()=>run(async()=>{if(!member?.commissioner)return;await commit(state())});
 $('cloudLogout').textContent='SULJE PELI';$('cloudLogout').onclick=()=>{if(dirty()&&!confirm('Tallentamattomat muutokset katoavat. Jatketaanko?'))return;location.reload()};
 $('clearDemo').hidden=true;
 document.addEventListener('click',e=>{if(!member)return;if(!member.commissioner&&e.target.closest('[data-transfer],[data-vg-player],[data-go="admin"],#lockBets,#finalize,#nextRound,#export,#import')){e.preventDefault();e.stopImmediatePropagation()}},true);
 window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue=''}});
 gate(base&&conf.key?'Kirjaudu omalla tunnuksellasi.':'Palvelua ei ole vielä yhdistetty. Liigatoimisto täydentää config.js-tiedoston.');

(function marketFeatures(){
let marketDraft=null,marketRev=null,marketRequests=[],marketLoading=false;
const isManager=()=>['manager','admin'].includes(member?.role),isAgent=()=>member?.role==='agent';
const chosen=p=>!Array.isArray(s.round.lineup)||s.round.lineup.includes(p.id);
const marketSection=$('market');
marketSection.innerHTML='<div class="panel"><h2 id="marketTitle">PELAAJAMARKKINAT</h2><p id="marketInfo"></p><div id="marketDesk"></div><p id="marketNote" role="status"></p><div id="marketInbox"></div></div>';
for(const id of ['marketBudgets','marketTable','transferLog']){let e=document.createElement('div');e.id=id;e.hidden=true;e.inert=true;marketSection.append(e)}
const el=(tag,txt)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;return e};
const mb=(txt,fn)=>{const b=el('button',txt);b.type='button';b.onclick=fn;return b};
function draft(){if(!marketDraft){marketDraft=Object.fromEntries(s.players.map(p=>[p.id,{team:p.team,selected:chosen(p)}]));marketRev=revision;}return marketDraft}
function draftChanged(){return marketDraft&&s.players.some(p=>marketDraft[p.id]&&(marketDraft[p.id].team!==p.team||marketDraft[p.id].selected!==chosen(p)))}
function marketMessage(t){$('marketNote').textContent=t}
async function marketRun(fn){if(marketLoading)return;marketLoading=true;try{await fn()}catch(e){marketMessage('Virhe: '+e.message);notice('Siirtotoiminto epäonnistui: '+e.message)}finally{marketLoading=false}}
async function marketLoad(){marketRequests=await api('/rest/v1/vg_market_requests?select=id,player_id,target_team,kind,status,created_at&order=created_at.desc&limit=100');drawInbox()}
function drawInbox(){let box=$('marketInbox');box.replaceChildren(el('h3',isManager()?'YKSITYISET SIIRTOPYYNNÖT':'OMAT PYYNNÖT'));for(const q of marketRequests){let line=el('div',`${findP(q.player_id)?.name||q.player_id} → ${teamName(q.target_team)} • ${q.kind==='wish'?'Siirtotoive':'Agentin suositus'} • ${{pending:'ODOTTAA',accepted:'HYVÄKSYTTY',rejected:'HYLÄTTY'}[q.status]}`);line.className='log';if(isManager()&&q.status==='pending'){line.append(mb('LISÄÄ LUONNOKSEEN',()=>{let d=draft();if(d[q.player_id]){d[q.player_id].team=q.target_team;drawDesk();marketMessage('Luonnos, ei vielä julkaistu.')}}),mb('HYLKÄÄ',()=>marketRun(async()=>{await rpc('vg_market_reject',{p_request:q.id});await marketLoad()})))}box.append(line)}if(!marketRequests.length)box.append(el('p','Ei pyyntöjä.'))}
function wish(p,kind){let target=p.team==='K'?'M':'K';if(!confirm(`${kind==='wish'?'Lähetä siirtotoive':'Suosittele siirtoa'}: ${p.name} → ${teamName(target)}?`))return;marketRun(async()=>{await rpc('vg_market_request',{p_player:p.id,p_team:target,p_kind:kind});await marketLoad();marketMessage('Pyyntö lähetetty yksityisesti managerille.');notice('Pyyntö lähetetty managerille.')})}
function drawDesk(){const box=$('marketDesk');box.replaceChildren();if(!member)return;$('marketTitle').textContent=isManager()?'KONKARIT GM OFFICE':isAgent()?'PELAAJA-AGENTTI':'OMAT SIIRTOTOIVEET';$('marketInfo').textContent=isManager()?'Valitse torstain kokoonpano ja joukkueet. Muutokset julkaistaan yhdellä tallennuksella.':isAgent()?'Suosittele pelaajan siirtoa. Vain manageri voi hyväksyä.':'Voit pyytää siirtoa omasta pelaajakortistasi.';
if(isManager()){let d=draft();box.append(el('p',`Keltaiset ${money(s.budgets.K)} • Mustat ${money(s.budgets.M)}`));for(const p of s.players){let x=d[p.id];if(!x)continue;let row=el('div');row.className='bar log';let title=el('b',p.name),select=el('select');for(const team of ['K','M']){let opt=el('option',teamName(team));opt.value=team;select.append(opt)}select.value=x.team;select.onchange=()=>{x.team=select.value};let chk=el('input');chk.type='checkbox';chk.checked=x.selected;chk.onchange=()=>{x.selected=chk.checked};let label=el('label','Kokoonpanossa ');label.append(chk);row.append(title,select,label,el('small',money(p.value)));box.append(row)}box.append(mb('TALLENNA JA JULKAISE KOKOONPANO',()=>marketRun(async()=>{if(dirty())throw Error('Tallenna ensin muut ottelumuutokset.');if(!confirm('Julkaise kokoonpano kaikille pelaajille?'))return;await rpc('vg_market_publish',{p_revision:marketRev,p_teams:Object.fromEntries(Object.entries(d).map(([id,x])=>[id,x.team])),p_lineup:Object.keys(d).filter(id=>d[id].selected)});marketDraft=null;marketRev=null;await pull();await marketLoad();marketMessage('Kokoonpano julkaistu.');notice('Uusi kokoonpano julkaistu!')})),mb('HYLKÄÄ LUONNOS JA PÄIVITÄ',()=>marketRun(async()=>{marketDraft=null;marketRev=null;await pull();await marketLoad();drawDesk()})));
}else if(isAgent()){for(const p of s.players)box.append(mb(`${p.name} → ${teamName(p.team==='K'?'M':'K')}`,()=>wish(p,'recommendation')))}else{let p=findP(member.player_id);if(p)box.append(mb('HALUAN SIIRRON',()=>wish(p,'wish')))}
drawInbox();
}
function drawCards(){if(!member)return;document.querySelectorAll('#cards [data-vg-player]').forEach(b=>{let p=findP(b.dataset.vgPlayer);if(!p)return;let card=b.closest('article');if(!card)return;let n=Number(p.handbags)||0;let bag=el('div');bag.className='log';bag.setAttribute('aria-label',`${n} käsilaukkua`);bag.textContent=n?('👜'.repeat(Math.min(n,8))+(n>8?' × '+n:'')+' • '+n+' käsilaukkua'):'👜 0 käsilaukkua';card.append(bag,el('small',Array.isArray(s.round.lineup)?chosen(p)?'TORSTAI: KOKOONPANOSSA':'TORSTAI: EI KOKOONPANOSSA':'TORSTAIN KOKOONPANOA EI VIELÄ JULKAISTU'));if(p.id===member.player_id)card.append(mb('HALUAN SIIRRON',()=>wish(p,'wish')));if(isAgent())card.append(mb('SUOSITTELE SIIRTOA',()=>wish(p,'recommendation')));if(isManager())card.append(mb('AVAA KONKARIT GM OFFICE',()=>{go('market');setTimeout(()=>$('marketDesk').scrollIntoView(),0)}))});}
const renderMarketBase=render;render=function(){renderMarketBase();drawCards();if(member&&screen==='market')drawDesk()};
const goMarketBase=go;go=function(id){goMarketBase(id);if(member&&id==='market'){drawDesk();marketRun(marketLoad)}};
const marketLogin=$('cloudLogin').onsubmit;$('cloudLogin').onsubmit=async e=>{await marketLogin(e);if(member){if(new URLSearchParams(location.search).get('desk')==='manager'&&!isManager()){notice('Manageripöytä on vain managerille.')}else if(new URLSearchParams(location.search).has('desk'))go('market');render();marketRun(marketLoad)}};
setInterval(async()=>{if(!member||busy||marketLoading||dirty()||draftChanged()||['results','bets','admin'].includes(screen))return;try{let rows=await api('/rest/v1/vg_state?id=eq.1&select=revision');if(rows[0]&&String(rows[0].revision)!==String(revision)){marketDraft=null;marketRev=null;await run(pull);if(screen==='market')await marketRun(marketLoad)}}catch(e){status('Automaattipäivitys ei onnistunut. Kirjaudu tarvittaessa uudelleen.')}},10000);
})();


(function registration(){
const form=$('cloudLogin'),gateBox=$('cloudGate').querySelector('.panel');form.hidden=true;
const mk=(tag,text)=>{const x=document.createElement(tag);if(text)x.textContent=text;return x};
gateBox.querySelectorAll('p').forEach(p=>{if(p.id!=='cloudGateStatus')p.remove()});
gateBox.append(mk('p','Osallistuminen on täysin vapaaehtoista. Voit sulkea sivun ilmoittautumatta.'));
const reg=mk('form');reg.hidden=true;gateBox.append(reg);
const field=(label,type,attrs={})=>{const l=mk('label',label),i=mk('input');i.type=type;i.required=true;Object.assign(i,attrs);l.append(i);reg.append(l);return i};
const name=field('Etunimi','text',{maxLength:60,autocomplete:'given-name'}),jersey=field('Pelinumero','number',{min:0,max:99,inputMode:'numeric'}),pin=field('Henkilökohtainen PIN','password',{inputMode:'numeric',autocomplete:'off',maxLength:12});pin.parentElement.hidden=true;pin.required=false;
const positionLabel=mk('label','Pelipaikka');const position=mk('select');position.required=true;for(const [v,t] of [['','Valitse pelipaikka'],['KP','🏒 Kenttäpelaaja'],['MV','🥅 Maalivahti']]){const o=mk('option',t);o.value=v;position.append(o)}positionLabel.append(position);reg.insertBefore(positionLabel,pin.parentElement);
const submit=mk('button','AKTIVOI JA PELAA');reg.append(submit);
for(const id of ['newRole','editRole']){const select=$(id);if(select&&!Array.from(select.options).some(o=>o.value==='KP')){const o=mk('option','Kenttäpelaaja');o.value='KP';select.prepend(o);}}

const resume=mk('button','JATKA PELIIN');resume.type='button';resume.hidden=true;gateBox.append(resume);
const ask=mk('button','PYYDÄ UUSI LINKKI');ask.type='button';ask.onclick=()=>window.open('https://wa.me/?text='+encodeURIComponent('Hei! Pyytäisin uuden VG Konkarit -pelin kutsulinkin.'),'_blank','noopener');gateBox.append(ask);
let kind='expired',pendingAuth=null;
async function shareInvite(){const t=await rpc('vg_create_invite',{});const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('invite',t);const link=mk('input');link.value=u.href;link.readOnly=true;const share=mk('a','AVAA WHATSAPP JA JAA KUTSU');share.href='https://wa.me/?text='+encodeURIComponent('VG Konkarit – vapaaehtoinen peli! Kutsu voimassa 4 tuntia. '+u.href);share.target='_blank';share.rel='noopener';$('cloudBar').append(link,share);link.select();status('Uusi kutsu voimassa 4 tuntia.')}
async function afterLogin(){await enterGame();if(member.commissioner)await adminPanel();if(['manager','admin'].includes(member.role)){const b=mk('button','JAA 4 H KUTSU WHATSAPPISSA');b.type='button';b.onclick=()=>run(shareInvite);$('cloudBar').append(b);}if(member.role==='manager')go('market');else render();}
async function adminPanel(){let box=$('vgRegistrationAdmin');if(!box){box=mk('div');box.id='vgRegistrationAdmin';box.className='panel';$('admin').prepend(box)}box.replaceChildren(mk('h2','PELAAJIEN REKISTERÖINTI'),mk('p','Uudet pelaajat saavat automaattisesti pelaajatunnuksen ja 100 VG$ pelirahaa. Hallintaoikeudet eivät kuulu tavallisiin kutsuihin.'));const b=mk('button','LUO PELAAJAKUTSU');b.type='button';b.onclick=()=>run(shareInvite);box.append(b);}
reg.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;try{const current=await rpc('vg_activation_kind',{p_token:inviteToken()});if(current==='expired')throw Error('Kutsu vanhentunut. Pyydä uusi.');if(current!==kind)throw Error('Päivitä sivu ja avaa kutsu uudelleen.');if(!pendingAuth){token='';pendingAuth=await api('/auth/v1/signup','POST',{});if(!pendingAuth.access_token)throw Error('Anonyymi kirjautuminen ei ole käytössä. Ota yhteys liigatoimistoon.');}setSession(pendingAuth,false);const out=await rpc('vg_join_position',{p_token:inviteToken(),p_name:name.value.trim(),p_jersey:Number(jersey.value),p_position:position.value,p_pin:pin.value||null});if(out.error)throw Error(out.error);setSession(pendingAuth);pin.value='';const u=new URL(location.href);u.searchParams.delete('invite');history.replaceState(null,'',u.href);await afterLogin();}catch(e){gate('Aktivointi: '+e.message)}finally{busy=false}};
resume.onclick=async()=>{if(busy)return;busy=true;try{const saved=JSON.parse(localStorage.getItem(sessionKey)||'null');if(!saved?.refresh_token)throw Error('Tunnusta ei löydy tältä selaimelta.');refreshToken=saved.refresh_token;await refreshSession();await afterLogin();}catch(e){gate(e.message)}finally{busy=false}};
(async()=>{try{const saved=JSON.parse(localStorage.getItem(sessionKey)||'null');resume.hidden=!saved?.refresh_token;if(inviteToken())kind=await rpc('vg_activation_kind',{p_token:inviteToken()});if(kind!=='expired'){reg.hidden=false;pin.parentElement.hidden=kind==='player';pin.required=kind!=='player';gate(kind==='player'?'Täytä etunimi ja pelinumero sekä valitse pelipaikka.':'Henkilökohtainen '+(kind==='admin'?'pääkäyttäjän':'managerin')+' aktivointi.');}else if(saved?.refresh_token){gate('Oma pelitunnuksesi on tallennettu tähän selaimeen.');}else{gate('Kutsu puuttuu tai on vanhentunut. Pyydä uusi 4 tunnin pelaajakutsu.');}}catch(e){gate(e.message)}})();
})();

(function rinkEffects(){
 const key='vg84-rink-effects';
 let enabled=true,last=-Infinity;
 try{enabled=localStorage.getItem(key)!=='off'}catch{}
 const toggle=document.createElement('button');toggle.type='button';toggle.className='secondary';toggle.id='vgRinkEffects';
 function label(){toggle.textContent='♪ HALLIN ÄÄNET: '+(enabled?'ON':'OFF');toggle.setAttribute('aria-pressed',String(enabled))}
 label();$('audio').insertAdjacentElement('afterend',toggle);
 async function effect(kind,force=false){
  if(!enabled||!audioAllowed()||!$('cloudGate')?.hidden)return;
  try{
   const c=await unlockAudio();if(!enabled||!audioAllowed())return;if(!force&&c.currentTime-last<.12)return;last=c.currentTime;
   const now=c.currentTime+.015,duration=kind==='ice'?.25:kind==='door'?.42:.18;
   const master=c.createGain();master.gain.value=.32;master.connect(c.destination);
   const count=Math.ceil(c.sampleRate*duration),buffer=c.createBuffer(1,count,c.sampleRate),data=buffer.getChannelData(0);
   let smooth=0;for(let i=0;i<count;i++){const t=i/count;const white=Math.random()*2-1;smooth=.7*smooth+.3*white;data[i]=(kind==='ice'?white*.55+smooth*.45:smooth)*Math.sin(Math.PI*t)*(.7+.3*Math.sin(t*46));}
   const src=c.createBufferSource(),filter=c.createBiquadFilter(),ng=c.createGain();src.buffer=buffer;filter.type='bandpass';filter.frequency.setValueAtTime(kind==='ice'?2500:kind==='door'?900:1300,now);filter.frequency.exponentialRampToValueAtTime(kind==='ice'?900:kind==='door'?430:600,now+duration);filter.Q.value=kind==='ice'?.9:2;ng.gain.value=kind==='ice'?.8:.35;src.connect(filter);filter.connect(ng);ng.connect(master);src.start(now);src.stop(now+duration);
   if(kind!=='ice'){const o=c.createOscillator(),g=c.createGain();o.type='triangle';o.frequency.setValueAtTime(kind==='door'?380:950,now);o.frequency.exponentialRampToValueAtTime(kind==='door'?125:310,now+duration);g.gain.setValueAtTime(.001,now);g.gain.exponentialRampToValueAtTime(.23,now+.025);g.gain.exponentialRampToValueAtTime(.001,now+duration);o.connect(g);g.connect(master);o.start(now);o.stop(now+duration+.01)}
   src.onended=()=>{try{src.disconnect();filter.disconnect();ng.disconnect();master.disconnect()}catch{}};
  }catch(e){if(force){soundError(e)}}
 }
 toggle.onclick=()=>{enabled=!enabled;try{localStorage.setItem(key,enabled?'on':'off')}catch{}label();if(enabled)effect('ice',true)};
 document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled||['vgRinkEffects','audio','horn','vgSound','vgMasterMute','vgMasterMuteIntro','cloudLogout'].includes(b.id))return;const t=b.textContent.trim();if(b.dataset.go==='market'||/GM OFFICE|SIIRTO|KOKOONPANO/.test(t))effect('door');else if(b.dataset.go)effect('ice');else effect('click')},true);
})();

})();
