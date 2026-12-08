'use strict';
(() => {
 const conf=window.VG_CONFIG||{}, base=String(conf.url||'').replace(/\/$/, '');
 let token='', member=null, revision=null, baseline='', busy=false;
 const status=t=>$('cloudStatus').textContent=t;
 const gate=t=>$('cloudGateStatus').textContent=t;
 const state=()=>({...s,sourceRosters});
 const signature=()=>JSON.stringify({...state(),active:null});
 const dirty=()=>!!member?.commissioner && signature()!==baseline;
 async function api(path,method='GET',body){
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
 $('cloudLogin').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;try{if(!base.startsWith('https://')||!conf.key)throw Error('Palvelun URL ja julkinen avain puuttuvat config.js-tiedostosta.');let auth=await api('/auth/v1/token?grant_type=password','POST',{email:$('cloudEmail').value,password:$('cloudPass').value});token=auth.access_token;$('cloudPass').value='';let rows=await api('/rest/v1/vg_members?select=player_id,commissioner,role');if(rows.length!==1)throw Error('Tunnusta ei ole liitetty liigaan.');member=rows[0];await pull();$('cloudGate').hidden=true;$('cloudBar').hidden=false;$('cloudIdentity').textContent=member.commissioner?'LIIGAKOMISSAARI':findP(member.player_id)?.name||'Pelaaja';$('cloudPublish').hidden=!member.commissioner;$('nav').querySelector('[data-go="admin"]').hidden=!member.commissioner;document.querySelector('main').prepend($('cloudBar'));guardRender();}catch(e){token='';member=null;gate('Kirjautuminen epäonnistui: '+e.message)}finally{busy=false}};
 const oldStat=$('statForm').onsubmit,oldBet=$('betForm').onsubmit;
 $('statForm').onsubmit=e=>{if(member?.commissioner)return oldStat(e);e.preventDefault();if(!member)return;const d={present:$('present').checked,g:Number($('goals').value),a:Number($('assists').value),pim:Number($('penalties').value),saves:Number($('saves').value)};if(active()?.role!=='MV')d.saves=0;run(async()=>{await rpc('vg_submit',{p_kind:'stats',p_date:s.round.date,p_payload:d});await queue();status('Kirjaus lähetetty komissaarille.');notice('Kirjaus odottaa hyväksyntää.');})};
 $('betForm').onsubmit=e=>{if(member?.commissioner)return oldBet(e);e.preventDefault();if(!member)return;const d={type:$('betType').value,target:$('betTarget').value,stake:Number($('stake').value)};run(async()=>{await rpc('vg_submit',{p_kind:'bet',p_date:s.round.date,p_payload:d});await queue();status('Veto odottaa hyväksyntää. Panosta ei ole vielä veloitettu.');notice('Veto lähetetty.');})};
 $('cloudRefresh').onclick=()=>run(async()=>{if(dirty()&&!confirm('Hylätäänkö tallentamattomat paikalliset muutokset?'))return;await pull()});
 $('cloudPublish').onclick=()=>run(async()=>{if(!member?.commissioner)return;await commit(state())});
 $('cloudLogout').onclick=()=>{if(dirty()&&!confirm('Tallentamattomat muutokset katoavat. Jatketaanko?'))return;token='';member=null;location.reload()};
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
function drawDesk(){const box=$('marketDesk');box.replaceChildren();if(!member)return;$('marketTitle').textContent=isManager()?'MANAGERI • YKSITYINEN TYÖPÖYTÄ':isAgent()?'PELAAJA-AGENTTI':'OMAT SIIRTOTOIVEET';$('marketInfo').textContent=isManager()?'Valitse torstain kokoonpano ja joukkueet. Muutokset julkaistaan yhdellä tallennuksella.':isAgent()?'Suosittele pelaajan siirtoa. Vain manageri voi hyväksyä.':'Voit pyytää siirtoa omasta pelaajakortistasi.';
if(isManager()){let d=draft();box.append(el('p',`Keltaiset ${money(s.budgets.K)} • Mustat ${money(s.budgets.M)}`));for(const p of s.players){let x=d[p.id];if(!x)continue;let row=el('div');row.className='bar log';let title=el('b',p.name),select=el('select');for(const team of ['K','M']){let opt=el('option',teamName(team));opt.value=team;select.append(opt)}select.value=x.team;select.onchange=()=>{x.team=select.value};let chk=el('input');chk.type='checkbox';chk.checked=x.selected;chk.onchange=()=>{x.selected=chk.checked};let label=el('label','Kokoonpanossa ');label.append(chk);row.append(title,select,label,el('small',money(p.value)));box.append(row)}box.append(mb('TALLENNA JA JULKAISE KOKOONPANO',()=>marketRun(async()=>{if(dirty())throw Error('Tallenna ensin muut ottelumuutokset.');if(!confirm('Julkaise kokoonpano kaikille pelaajille?'))return;await rpc('vg_market_publish',{p_revision:marketRev,p_teams:Object.fromEntries(Object.entries(d).map(([id,x])=>[id,x.team])),p_lineup:Object.keys(d).filter(id=>d[id].selected)});marketDraft=null;marketRev=null;await pull();await marketLoad();marketMessage('Kokoonpano julkaistu.');notice('Uusi kokoonpano julkaistu!')})),mb('HYLKÄÄ LUONNOS JA PÄIVITÄ',()=>marketRun(async()=>{marketDraft=null;marketRev=null;await pull();await marketLoad();drawDesk()})));
}else if(isAgent()){for(const p of s.players)box.append(mb(`${p.name} → ${teamName(p.team==='K'?'M':'K')}`,()=>wish(p,'recommendation')))}else{let p=findP(member.player_id);if(p)box.append(mb('HALUAN SIIRRON',()=>wish(p,'wish')))}
drawInbox();
}
function drawCards(){if(!member)return;document.querySelectorAll('#cards [data-vg-player]').forEach(b=>{let p=findP(b.dataset.vgPlayer);if(!p)return;let card=b.closest('article');if(!card)return;let n=Number(p.handbags)||0;let bag=el('div');bag.className='log';bag.setAttribute('aria-label',`${n} käsilaukkua`);bag.textContent=n?('👜'.repeat(Math.min(n,8))+(n>8?' × '+n:'')+' • '+n+' käsilaukkua'):'👜 0 käsilaukkua';card.append(bag,el('small',Array.isArray(s.round.lineup)?chosen(p)?'TORSTAI: KOKOONPANOSSA':'TORSTAI: EI KOKOONPANOSSA':'TORSTAIN KOKOONPANOA EI VIELÄ JULKAISTU'));if(p.id===member.player_id)card.append(mb('HALUAN SIIRRON',()=>wish(p,'wish')));if(isAgent())card.append(mb('SUOSITTELE SIIRTOA',()=>wish(p,'recommendation')));if(isManager())card.append(mb('AVAA MANAGERIPÖYTÄ',()=>{go('market');setTimeout(()=>$('marketDesk').scrollIntoView(),0)}))});}
const renderMarketBase=render;render=function(){renderMarketBase();drawCards();if(member&&screen==='market')drawDesk()};
const goMarketBase=go;go=function(id){goMarketBase(id);if(member&&id==='market'){drawDesk();marketRun(marketLoad)}};
const marketLogin=$('cloudLogin').onsubmit;$('cloudLogin').onsubmit=async e=>{await marketLogin(e);if(member){if(new URLSearchParams(location.search).get('desk')==='manager'&&!isManager()){notice('Manageripöytä on vain managerille.')}else if(new URLSearchParams(location.search).has('desk'))vgEnter('market');render();marketRun(marketLoad)}};
setInterval(async()=>{if(!member||busy||marketLoading||dirty()||draftChanged()||['results','bets','admin'].includes(screen))return;try{let rows=await api('/rest/v1/vg_state?id=eq.1&select=revision');if(rows[0]&&String(rows[0].revision)!==String(revision)){marketDraft=null;marketRev=null;await run(pull);if(screen==='market')await marketRun(marketLoad)}}catch(e){status('Automaattipäivitys ei onnistunut. Kirjaudu tarvittaessa uudelleen.')}},10000);
})();

(function registration(){
const form=$('cloudLogin'), gateBox=$('cloudGate').querySelector('.panel');
const mk=(tag,text)=>{const x=document.createElement(tag);if(text)x.textContent=text;return x};
const reg=mk('form');reg.hidden=true;
const switcher=mk('button','UUSI PELAAJA? REKISTERÖIDY');switcher.type='button';gateBox.append(switcher,reg);
switcher.onclick=()=>{reg.hidden=!reg.hidden;form.hidden=!reg.hidden;switcher.textContent=reg.hidden?'UUSI PELAAJA? REKISTERÖIDY':'PALAA KIRJAUTUMISEEN'};
const field=(label,type,attrs={})=>{const l=mk('label',label),i=mk('input');i.type=type;i.required=true;Object.assign(i,attrs);l.append(i);reg.append(l);return i};
const name=field('Etunimi','text',{maxLength:60}), jersey=field('Pelinumero','number',{min:0,max:99}), year=field('Syntymävuosi','number',{min:1900,max:2008}), email=field('Sähköposti (vain kirjautumiseen)','email',{autocomplete:'email'}), pass=field('Valitse salasana','password',{minLength:8,autocomplete:'new-password'});
reg.append(mk('p','Pelaajatiedot näkyvät hyväksytyille liigan jäsenille. Sähköposti ei näy pelaajakortissa. Liigatoimisto hyväksyy rekisteröinnin.'));
const submit=mk('button','LIITY PELAAJAKSI');reg.append(submit);
async function register(){await rpc('vg_register',{p_name:name.value.trim(),p_jersey:Number(jersey.value),p_birth_year:Number(year.value)});}
reg.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;try{const metadata={vg_name:name.value.trim(),vg_jersey:Number(jersey.value),vg_birth_year:Number(year.value)};const out=await api('/auth/v1/signup','POST',{email:email.value.trim(),password:pass.value,data:metadata});pass.value='';if(out.access_token){token=out.access_token;await register();token='';gate('Rekisteröinti vastaanotettu. Odota hyväksyntää.');}else{gate('Vahvista sähköpostiosoitteesi saamastasi viestistä ja kirjaudu sen jälkeen sisään.');}reg.hidden=true;form.hidden=false;switcher.textContent='UUSI PELAAJA? REKISTERÖIDY';}catch(e){gate('Rekisteröinti epäonnistui: '+e.message)}finally{busy=false}};
const original=form.onsubmit;
form.onsubmit=async e=>{await original(e);if(member){if(member.commissioner)await adminPanel();return;}if(!$('cloudGateStatus').textContent.includes('Tunnusta ei ole liitetty'))return;try{const out=await api('/auth/v1/token?grant_type=password','POST',{email:$('cloudEmail').value,password:pendingPassword});token=out.access_token;const d=out.user?.user_metadata||{};if(d.vg_name&&Number.isInteger(d.vg_jersey)&&Number.isInteger(d.vg_birth_year)){await rpc('vg_register',{p_name:d.vg_name,p_jersey:d.vg_jersey,p_birth_year:d.vg_birth_year});gate('Rekisteröinti odottaa liigatoimiston hyväksyntää.');}}catch(e){gate('Rekisteröinnin tarkistus: '+e.message)}finally{token='';pendingPassword=''}};
let pendingPassword='';form.addEventListener('submit',()=>{pendingPassword=$('cloudPass').value;setTimeout(()=>{pendingPassword=''},30000)},true);
async function adminPanel(){let box=$('vgRegistrationAdmin');if(!box){box=mk('div');box.id='vgRegistrationAdmin';box.className='panel';$('admin').prepend(box)}box.replaceChildren(mk('h2','PELAAJIEN REKISTERÖINTI'));const refresh=mk('button','PÄIVITÄ HAKEMUKSET');refresh.type='button';refresh.onclick=()=>run(adminPanel);box.append(refresh);const rows=await api('/rest/v1/vg_registrations?select=user_id,name,jersey,birth_year,status&status=eq.pending&order=created_at');for(const r of rows){const line=mk('div');line.className='log';line.append(mk('b',r.name+' #'+r.jersey+' / '+r.birth_year));const role=mk('select');for(const [v,t] of [['player','Pelaaja'],['manager','Manageri (Elli)'],['agent','Agentti (Aki)'],['admin','Pääkäyttäjä']]){const o=mk('option',t);o.value=v;role.append(o)}const existing=mk('select');const newOpt=mk('option','Luo uusi pelaajakortti');newOpt.value='';existing.append(newOpt);for(const p of s.players){const o=mk('option',p.name);o.value=p.id;existing.append(o)}const team=mk('select');for(const [v,t] of [['K','Keltainen'],['M','Musta']]){const o=mk('option',t);o.value=v;team.append(o)}const approve=mk('button','HYVÄKSY');approve.type='button';approve.onclick=()=>run(async()=>{if(dirty())throw Error('Tallenna ensin omat muutokset.');await rpc('vg_approve_registration',{p_user:r.user_id,p_role:role.value,p_player:existing.value||null,p_team:team.value});await pull();await adminPanel()});line.append(role,existing,team,approve);box.append(line)}if(!rows.length)box.append(mk('p','Ei odottavia rekisteröintejä.'))}
})();

})();
