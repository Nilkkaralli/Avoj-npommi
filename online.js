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
  for(const q of rows){let line=document.createElement('div');let p=findP(q.player_id);line.textContent=`${p?.name||q.player_id} | ${q.round_date} | ${q.kind==='stats'?'M/S/J: '+q.payload.g+'/'+q.payload.a+'/'+q.payload.pim:'Veto '+q.payload.type+' '+(findP(q.payload.target)?.name||q.payload.target)+' '+q.payload.stake+' VG;
   if(member.commissioner&&q.status==='pending'){for(const yes of [true,false]){let b=document.createElement('button');b.textContent=yes?'HYVÄKSY':'HYLKÄÄ';b.onclick=()=>run(()=>decide(q,yes));line.append(b)}}el.append(line);
  }
  if(!rows.length)el.append('Ei kirjauksia.');
 }
 async function run(fn){if(busy)return;busy=true;try{await fn()}catch(e){status('Virhe: '+e.message);notice('Verkkotoiminto epäonnistui. Katso verkkopalkki.')}finally{busy=false}}
 async function commit(candidate,request=null,decision=null){const rev=await rpc('vg_commit',{p_revision:revision,p_state:candidate,p_request:request,p_decision:decision});installState({revision:rev,payload:candidate});await queue();status('Tallennettu yhteiseen tietokantaan. Versio '+revision);}
 async function decide(q,yes){if(dirty())throw Error('Tallenna ensin omat muutokset tai päivitä verkosta.');const c=JSON.parse(JSON.stringify(state())), r=c.round,p=c.players.find(x=>x.id===q.player_id), d=q.payload;
  if(yes){if(!p||r.date!==q.round_date||r.phase==='final')throw Error('Kierros ei ole enää avoin.');
   if(q.kind==='stats'){if(p.role!=='MV'&&d.saves)throw Error('Pelipaikka muuttunut.');r.entries[p.id]={present:d.present,g:d.g,a:d.a,pim:d.pim,saves:d.saves};r.phase='locked';}
   else{if(r.phase!=='open'||p.balance<d.stake)throw Error('Vedot suljettu tai saldo ei riitä.');let target=c.players.find(x=>x.id===d.target);if(d.type!=='winner'&&(!target||target.role==='MV'))throw Error('Virheellinen kohde.');let odds=d.type==='winner'?(d.target==='T'?4:2.1):3;p.balance-=d.stake;r.bets.push({player:p.id,type:d.type,target:d.target,stake:d.stake,odds,label:d.type==='winner'?'Voittaja: '+winnerName(d.target):'Maali: '+target.name,status:'open',payout:0});}
  }
  await commit(c,q.id,yes?'accepted':'rejected');
 }
 $('cloudLogin').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;try{if(!base.startsWith('https://')||!conf.key)throw Error('Palvelun URL ja julkinen avain puuttuvat config.js-tiedostosta.');let auth=await api('/auth/v1/token?grant_type=password','POST',{email:$('cloudEmail').value,password:$('cloudPass').value});token=auth.access_token;$('cloudPass').value='';let rows=await api('/rest/v1/vg_members?select=player_id,commissioner');if(rows.length!==1)throw Error('Tunnusta ei ole liitetty liigaan.');member=rows[0];await pull();$('cloudGate').hidden=true;$('cloudBar').hidden=false;$('cloudIdentity').textContent=member.commissioner?'LIIGAKOMISSAARI':findP(member.player_id)?.name||'Pelaaja';$('cloudPublish').hidden=!member.commissioner;$('nav').querySelector('[data-go="admin"]').hidden=!member.commissioner;document.querySelector('main').prepend($('cloudBar'));guardRender();}catch(e){token='';member=null;gate('Kirjautuminen epäonnistui: '+e.message)}finally{busy=false}};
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
})();
} | ${ {pending:'ODOTTAA',accepted:'HYVÄKSYTTY',rejected:'HYLÄTTY'}[q.status]}`;
   if(member.commissioner&&q.status==='pending'){for(const yes of [true,false]){let b=document.createElement('button');b.textContent=yes?'HYVÄKSY':'HYLKÄÄ';b.onclick=()=>run(()=>decide(q,yes));line.append(b)}}el.append(line);
  }
  if(!rows.length)el.append('Ei kirjauksia.');
 }
 async function run(fn){if(busy)return;busy=true;try{await fn()}catch(e){status('Virhe: '+e.message);notice('Verkkotoiminto epäonnistui. Katso verkkopalkki.')}finally{busy=false}}
 async function commit(candidate,request=null,decision=null){const rev=await rpc('vg_commit',{p_revision:revision,p_state:candidate,p_request:request,p_decision:decision});installState({revision:rev,payload:candidate});await queue();status('Tallennettu yhteiseen tietokantaan. Versio '+revision);}
 async function decide(q,yes){if(dirty())throw Error('Tallenna ensin omat muutokset tai päivitä verkosta.');const c=JSON.parse(JSON.stringify(state())), r=c.round,p=c.players.find(x=>x.id===q.player_id), d=q.payload;
  if(yes){if(!p||r.date!==q.round_date||r.phase==='final')throw Error('Kierros ei ole enää avoin.');
   if(q.kind==='stats'){if(p.role!=='MV'&&d.saves)throw Error('Pelipaikka muuttunut.');r.entries[p.id]={present:d.present,g:d.g,a:d.a,pim:d.pim,saves:d.saves};r.phase='locked';}
   else{if(r.phase!=='open'||p.balance<d.stake)throw Error('Vedot suljettu tai saldo ei riitä.');let target=c.players.find(x=>x.id===d.target);if(d.type!=='winner'&&(!target||target.role==='MV'))throw Error('Virheellinen kohde.');let odds=d.type==='winner'?(d.target==='T'?4:2.1):3;p.balance-=d.stake;r.bets.push({player:p.id,type:d.type,target:d.target,stake:d.stake,odds,label:d.type==='winner'?'Voittaja: '+winnerName(d.target):'Maali: '+target.name,status:'open',payout:0});}
  }
  await commit(c,q.id,yes?'accepted':'rejected');
 }
 $('cloudLogin').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;try{if(!base.startsWith('https://')||!conf.key)throw Error('Palvelun URL ja julkinen avain puuttuvat config.js-tiedostosta.');let auth=await api('/auth/v1/token?grant_type=password','POST',{email:$('cloudEmail').value,password:$('cloudPass').value});token=auth.access_token;$('cloudPass').value='';let rows=await api('/rest/v1/vg_members?select=player_id,commissioner');if(rows.length!==1)throw Error('Tunnusta ei ole liitetty liigaan.');member=rows[0];await pull();$('cloudGate').hidden=true;$('cloudBar').hidden=false;$('cloudIdentity').textContent=member.commissioner?'LIIGAKOMISSAARI':findP(member.player_id)?.name||'Pelaaja';$('cloudPublish').hidden=!member.commissioner;$('nav').querySelector('[data-go="admin"]').hidden=!member.commissioner;document.querySelector('main').prepend($('cloudBar'));guardRender();}catch(e){token='';member=null;gate('Kirjautuminen epäonnistui: '+e.message)}finally{busy=false}};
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
})();
