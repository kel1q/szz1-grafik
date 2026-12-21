/* SZZ1 · Grafik — moduł Muzyka (v1).
   Biblioteka z serwera „SZZ1 Muzyka” (Apps Script na prywatnym koncie), odtwarzacz HTML5 Audio + Media Session.
   Pliki audio po pierwszym pobraniu leżą w Cache Storage telefonu (działają offline i z przewijaniem).
   Aplikacja (app.js) daje dostęp przez window.SZZ1, ten plik wystawia window.SZZ1M. */
(function(){
'use strict';
const H=()=>window.SZZ1;
const CFG=()=>window.SZZ1_CONFIG||{};
const DEMO=()=>H().demo;
const $=id=>document.getElementById(id);
const store={get(k,d){try{const v=localStorage.getItem('szz1m.'+k);return v==null?d:JSON.parse(v);}catch(e){return d;}},set(k,v){try{localStorage.setItem('szz1m.'+k,JSON.stringify(v));}catch(e){}}};
const fmt=s=>{s=Math.max(0,Math.round(s||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
const VER={original:'Original',remix:'Remix',slowed:'Slowed','sped up':'Sped Up',nightcore:'Nightcore',live:'Live',acoustic:'Acoustic',extended:'Extended',instrumental:'Instrumental'};
const hue=s=>{let h=0;for(const ch of String(s))h=(h*37+ch.charCodeAt(0))%360;return h;};

/* ---------- stan ---------- */
const M={lib:null,loading:false,err:'',view:store.get('view','all'),pl:'',q:'',ver:'',sort:store.get('sort','added'),link:null,edit:false};
const P={ids:[],i:-1,shuffle:store.get('shuffle',false),repeat:store.get('repeat','off'),order:[],playing:false,loadingId:''};
const audio=new Audio();audio.preload='auto';
const urls={},covers={};
const tr=id=>M.lib&&M.lib.tracks.find(t=>t.id===id);
const isFav=id=>!!(M.lib&&M.lib.fav.includes(id));

/* ---------- API ---------- */
function api(body){
 if(DEMO())return demo(body);
 const url=CFG().MUSIC_API_URL;if(!url)return Promise.reject(new Error('Muzyka nie jest jeszcze skonfigurowana (brak MUSIC_API_URL).'));
 return fetch(url,{method:'POST',body:JSON.stringify(Object.assign({token:H().token()},body)),redirect:'follow',cache:'no-store'})
  .then(r=>{if(!r.ok)throw new Error('Serwer muzyki odpowiedział '+r.status+'.');return r.json();})
  .then(j=>{if(!j||!j.ok)throw new Error((j&&j.error||'Błąd serwera muzyki.').replace(/^AUTH:\s*/,''));return j;});}
function load(quiet){
 if(M.loading)return;M.loading=true;if(!quiet)M.err='';
 return api({action:'lib'}).then(r=>{if(r.telegram)M.link=null;M.lib=r;M.err='';store.set('lib',{tracks:r.tracks,fav:r.fav,playlists:r.playlists,history:r.history,bot:r.bot,telegram:r.telegram,usedMb:r.usedMb,quotaMb:r.quotaMb});})
  .catch(e=>{M.err=e.message;if(!M.lib){const c=store.get('lib',null);if(c)M.lib=c;}})
  .finally(()=>{M.loading=false;H().rerender('muzyka');});}

/* ---------- pliki: Cache Storage ---------- */
const CN='szz1-music-v1';
const b64=(d,mime)=>{const bin=atob(d),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return new Blob([u],{type:mime});};
async function fileUrl(kind,id){
 const key=kind+':'+id,map=kind==='audio'?urls:covers;if(map[id])return map[id];
 const req=new Request('/__music/'+kind+'/'+id);
 try{const c=await caches.open(CN),hit=await c.match(req);if(hit){map[id]=URL.createObjectURL(await hit.blob());return map[id];}}catch(e){}
 const r=await api({action:kind,id:id}),blob=r.blob||b64(r.data,r.mime);
 try{const c=await caches.open(CN);await c.put(req,new Response(blob,{headers:{'Content-Type':blob.type}}));}catch(e){}
 map[id]=URL.createObjectURL(blob);return map[id];}
let coverQ=[],coverBusy=0;
function wantCover(id){if(covers[id]||coverQ.includes(id))return;coverQ.push(id);pump();}
function pump(){while(coverBusy<3&&coverQ.length){const id=coverQ.shift();coverBusy++;fileUrl('cover',id).then(u=>{document.querySelectorAll('[data-cv="'+id+'"]').forEach(e=>{e.style.backgroundImage='url('+u+')';e.classList.add('has');});}).catch(()=>{}).finally(()=>{coverBusy--;pump();});}}
function art(t,cls){const st='--h:'+hue(t.artist||t.title);const u=covers[t.id];if(!u&&t.cover)wantCover(t.id);
 return '<span class="m-art '+(cls||'')+(u?' has':'')+'" data-cv="'+t.id+'" style="'+st+(u?';background-image:url('+u+')':'')+'"><b>'+H().esc((t.title||'?')[0].toUpperCase())+'</b></span>';}

/* ---------- odtwarzacz ---------- */
function setQueue(ids,start){P.ids=ids.slice();P.order=P.ids.map((_,i)=>i);if(P.shuffle)shuffleOrder(start);P.i=P.shuffle?0:start;save();playCur();}
function shuffleOrder(first){const o=P.ids.map((_,i)=>i).filter(i=>i!==first);for(let i=o.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[o[i],o[j]]=[o[j],o[i]];}P.order=[first].concat(o);}
const curId=()=>P.ids[P.order[P.i]];
let playedTm=0;
async function playCur(){
 const id=curId(),t=tr(id);if(!t){mini();return;}
 P.loadingId=id;mini();full();
 try{const u=await fileUrl('audio',id);if(curId()!==id)return;audio.src=u;await audio.play();}
 catch(e){if(curId()===id){H().toast(/NotAllowed/.test(e.name)?'Dotknij ▶, żeby zagrać.':'Nie udało się zagrać: '+(e.message||e));}}
 finally{if(P.loadingId===id)P.loadingId='';mini();full();media(t);}
 clearTimeout(playedTm);playedTm=setTimeout(()=>{if(curId()===id&&!audio.paused){api({action:'played',id:id}).catch(()=>{});}},30000);}
function toggle(){if(!curId())return;if(audio.paused){if(!audio.src)playCur();else audio.play().catch(()=>{});}else audio.pause();}
function next(auto){if(!P.ids.length)return;if(auto&&P.repeat==='one'){audio.currentTime=0;audio.play();return;}
 if(P.i<P.ids.length-1)P.i++;else if(P.repeat==='all'||!auto)P.i=0;else{audio.pause();return;}save();playCur();}
function prev(){if(audio.currentTime>3){audio.currentTime=0;return;}if(P.i>0)P.i--;else P.i=P.ids.length-1;save();playCur();}
function save(){store.set('q',{ids:P.ids,order:P.order,i:P.i,t:audio.currentTime||0});}
audio.addEventListener('ended',()=>next(true));
audio.addEventListener('play',()=>{P.playing=true;mini();full();});
audio.addEventListener('pause',()=>{P.playing=false;mini();full();save();});
audio.addEventListener('timeupdate',()=>{progress();if(Math.floor(audio.currentTime)%5===0)save();});
audio.addEventListener('error',()=>{if(audio.src)H().toast('Błąd odtwarzania tego pliku.');});
function media(t){if(!('mediaSession' in navigator)||!t)return;try{
 navigator.mediaSession.metadata=new MediaMetadata({title:t.title,artist:t.artist||'',album:t.album||'SZZ1 Muzyka',artwork:covers[t.id]?[{src:covers[t.id],sizes:'512x512',type:'image/jpeg'}]:[{src:'icons/icon-512.png',sizes:'512x512',type:'image/png'}]});
 navigator.mediaSession.setActionHandler('play',toggle);navigator.mediaSession.setActionHandler('pause',toggle);
 navigator.mediaSession.setActionHandler('previoustrack',prev);navigator.mediaSession.setActionHandler('nexttrack',()=>next(false));
 navigator.mediaSession.setActionHandler('seekto',d=>{audio.currentTime=d.seekTime;});}catch(e){}}
function restore(){const q=store.get('q',null);if(!q||!q.ids||!q.ids.length||!M.lib)return;P.ids=q.ids.filter(tr);if(!P.ids.length)return;P.order=(q.order||[]).filter(i=>i<P.ids.length);if(P.order.length!==P.ids.length)P.order=P.ids.map((_,i)=>i);P.i=Math.min(q.i||0,P.ids.length-1);
 fileUrl('audio',curId()).then(u=>{if(!audio.src){audio.src=u;audio.currentTime=q.t||0;media(tr(curId()));}}).catch(()=>{});mini();}

/* ---------- mini i pełny odtwarzacz (poza #main, więc grają przy każdej zakładce) ---------- */
const ICO={play:'<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',pause:'<rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/>',
 next:'<path d="M6 5.5v13l9-6.5z" fill="currentColor" stroke="none"/><rect x="16" y="5.5" width="2.5" height="13" rx="1" fill="currentColor" stroke="none"/>',prev:'<path d="M18 5.5v13l-9-6.5z" fill="currentColor" stroke="none"/><rect x="5.5" y="5.5" width="2.5" height="13" rx="1" fill="currentColor" stroke="none"/>',
 heart:'<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>',shuffle:'<path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3"/>',
 repeat:'<path d="M4 11V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3"/>',down:'<path d="M6 9l6 6 6-6"/>',list:'<path d="M4 6h16M4 12h16M4 18h10"/>',
 more:'<circle cx="5.5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="18.5" cy="12" r="1.6" fill="currentColor"/>',up:'<path d="M6 15l6-6 6 6"/>',
 tg:'<path d="M21 4 3 11l6 2.2L17 7l-6 7.2.2 5.3 3-3.6 4 3z"/>',search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',plus:'<path d="M12 5v14M5 12h14"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',trash:'<path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/>',music:'<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'};
const ic=(k,c)=>'<svg class="ic'+(c?' '+c:'')+'" viewBox="0 0 24 24" aria-hidden="true">'+ICO[k]+'</svg>';
function mini(){
 let el=$('mini');const t=tr(curId());
 if(!t||!H().token()){if(el)el.remove();document.body.classList.remove('has-mini');return;}
 if(!el){el=document.createElement('div');el.id='mini';el.className='mini';document.body.appendChild(el);document.body.classList.add('has-mini');}
 el.innerHTML='<div class="mini-p"><i id="miniBar"></i></div><button class="mini-open" id="miniOpen" aria-label="Otwórz odtwarzacz">'+art(t,'sm')+'<span class="mini-t"><b>'+H().esc(t.title)+'</b><small>'+H().esc(t.artist||'—')+'</small></span></button>'+
  '<button class="mini-b'+(isFav(t.id)?' on':'')+'" id="miniFav" aria-label="Ulubione">'+ic('heart')+'</button><button class="mini-b big" id="miniPlay" aria-label="'+(P.playing?'Pauza':'Graj')+'">'+(P.loadingId===t.id?'<span class="spin"></span>':ic(P.playing?'pause':'play'))+'</button><button class="mini-b" id="miniNext" aria-label="Następny">'+ic('next')+'</button>';
 $('miniOpen').onclick=openFull;$('miniPlay').onclick=toggle;$('miniNext').onclick=()=>next(false);$('miniFav').onclick=()=>fav(t.id);
 progress();}
function progress(){const d=audio.duration||(tr(curId())||{}).duration||0,p=d?audio.currentTime/d*100:0;const b=$('miniBar');if(b)b.style.width=p+'%';
 const s=$('fpSeek');if(s&&!s.dataset.drag){s.max=Math.round(d)||1;s.value=Math.round(audio.currentTime);s.style.setProperty('--p',p+'%');}
 const a=$('fpCur');if(a)a.textContent=fmt(audio.currentTime);const z=$('fpDur');if(z)z.textContent=fmt(d);}
function openFull(){if($('fp'))return;const el=document.createElement('div');el.id='fp';el.className='fp';document.body.appendChild(el);document.body.classList.add('locked');full();requestAnimationFrame(()=>el.classList.add('in'));
 history.pushState({fp:1},'');}
function closeFull(back){const el=$('fp');if(!el)return;el.classList.remove('in');document.body.classList.remove('locked');setTimeout(()=>el.remove(),300);if(back!==false&&history.state&&history.state.fp)history.back();}
window.addEventListener('popstate',()=>{if($('fp'))closeFull(false);});
function full(){
 const el=$('fp');if(!el)return;const t=tr(curId());if(!t){closeFull();return;}
 const up=P.order.slice(P.i+1,P.i+30).map(k=>tr(P.ids[k])).filter(Boolean);
 el.innerHTML='<div class="fp-bg" style="--h:'+hue(t.artist||t.title)+(covers[t.id]?';background-image:url('+covers[t.id]+')':'')+'"></div><div class="fp-in">'+
  '<div class="fp-top"><button class="mini-b" id="fpX" aria-label="Zamknij">'+ic('down')+'</button><span>Teraz gra</span><button class="mini-b" id="fpQ" aria-label="Kolejka">'+ic('list')+'</button></div>'+
  '<div class="fp-art">'+art(t,'xl')+'</div>'+
  '<div class="fp-meta"><div><h2>'+H().esc(t.title)+'</h2><p>'+H().esc(t.artist||'Nieznany wykonawca')+(t.version&&t.version!=='original'?' · '+VER[t.version]:'')+'</p></div><button class="mini-b'+(isFav(t.id)?' on':'')+'" id="fpFav" aria-label="Ulubione">'+ic('heart')+'</button></div>'+
  '<input type="range" class="fp-seek" id="fpSeek" min="0" max="1" step="1" value="0" aria-label="Przewijanie"><div class="fp-time"><span id="fpCur">0:00</span><span id="fpDur">'+fmt(t.duration)+'</span></div>'+
  '<div class="fp-ctl"><button class="mini-b'+(P.shuffle?' on':'')+'" id="fpSh" aria-label="Losowo">'+ic('shuffle')+'</button><button class="mini-b mid" id="fpPrev" aria-label="Poprzedni">'+ic('prev')+'</button>'+
  '<button class="fp-play" id="fpPlay" aria-label="'+(P.playing?'Pauza':'Graj')+'">'+(P.loadingId===t.id?'<span class="spin"></span>':ic(P.playing?'pause':'play'))+'</button>'+
  '<button class="mini-b mid" id="fpNext" aria-label="Następny">'+ic('next')+'</button><button class="mini-b rep-'+P.repeat+(P.repeat!=='off'?' on':'')+'" id="fpRep" aria-label="Powtarzanie: '+P.repeat+'">'+ic('repeat')+(P.repeat==='one'?'<i>1</i>':'')+'</button></div>'+
  '<div class="fp-act"><button class="chip" id="fpAdd">'+ic('plus')+'Do playlisty</button></div>'+
  '<div class="fp-q" id="fpQueue"><h3>Następne w kolejce</h3>'+(up.length?up.map(x=>'<button class="m-row sm" data-qi="'+x.id+'">'+art(x,'sm')+'<span class="m-t"><b>'+H().esc(x.title)+'</b><small>'+H().esc(x.artist||'')+'</small></span></button>').join(''):'<p class="muted">Kolejka pusta.</p>')+'</div></div>';
 $('fpX').onclick=()=>closeFull();$('fpPlay').onclick=toggle;$('fpNext').onclick=()=>next(false);$('fpPrev').onclick=prev;$('fpFav').onclick=()=>fav(t.id);
 $('fpQ').onclick=()=>$('fpQueue').scrollIntoView({behavior:'smooth'});$('fpAdd').onclick=()=>pickPlaylist(t.id);
 $('fpSh').onclick=()=>{P.shuffle=!P.shuffle;store.set('shuffle',P.shuffle);const cur=P.order[P.i];if(P.shuffle){shuffleOrder(cur);P.i=0;}else{P.order=P.ids.map((_,i)=>i);P.i=cur;}save();full();};
 $('fpRep').onclick=()=>{P.repeat={off:'all',all:'one',one:'off'}[P.repeat];store.set('repeat',P.repeat);full();};
 const s=$('fpSeek');s.oninput=()=>{s.dataset.drag='1';s.style.setProperty('--p',(s.value/s.max*100)+'%');$('fpCur').textContent=fmt(s.value);};s.onchange=()=>{audio.currentTime=+s.value;delete s.dataset.drag;};
 el.querySelectorAll('[data-qi]').forEach(b=>b.onclick=()=>{const k=P.ids.indexOf(b.dataset.qi),pos=P.order.indexOf(k);if(pos>=0){P.i=pos;save();playCur();}});
 progress();}

/* ---------- akcje ---------- */
function fav(id){if(!M.lib)return;const on=!isFav(id);if(on)M.lib.fav.unshift(id);else M.lib.fav=M.lib.fav.filter(x=>x!==id);H().buzz(6);mini();full();H().rerender('muzyka');
 api({action:'fav',id:id,on:on}).then(r=>{M.lib.fav=r.fav;}).catch(e=>H().toast(e.message));}
function del(id){const t=tr(id);if(!t)return;M.lib.tracks=M.lib.tracks.filter(x=>x.id!==id);M.lib.fav=M.lib.fav.filter(x=>x!==id);M.lib.playlists.forEach(p=>p.items=p.items.filter(x=>x!==id));H().rerender('muzyka');
 api({action:'del',id:id}).then(()=>{H().toast('Usunięto „'+t.title+'”.');caches.open(CN).then(c=>{c.delete('/__music/audio/'+id);c.delete('/__music/cover/'+id);}).catch(()=>{});}).catch(e=>{H().toast(e.message);load(true);});}
function plOp(body,msg){return api(Object.assign({action:'pl'},body)).then(r=>{M.lib.playlists=r.playlists;if(msg)H().toast(msg);H().rerender('muzyka');return r;}).catch(e=>H().toast(e.message));}
function sheet(html,onBind){const o=document.createElement('div');o.className='ov in';const s=document.createElement('div');s.className='sheet in m-sheet';s.innerHTML='<div class="grab"></div>'+html;document.body.append(o,s);
 const close=()=>{s.remove();o.remove();};o.onclick=close;onBind(s,close);return close;}
function pickPlaylist(id){if(!M.lib)return;const t=tr(id);
 sheet('<div class="sheet-h"><div><small>Dodaj do playlisty</small><h4>'+H().esc(t?t.title:'')+'</h4></div></div><div class="card list">'+M.lib.playlists.map(p=>'<button class="row btnrow" data-p="'+p.id+'"><span>'+H().esc(p.name)+'</span><b>'+(p.items.includes(id)?'✓':p.items.length)+'</b></button>').join('')+
  '<button class="row btnrow" data-new>'+'<span>+ Nowa playlista</span></button></div>',(s,close)=>{
  s.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{close();const p=M.lib.playlists.find(x=>x.id===b.dataset.p);if(p&&p.items.includes(id)){H().toast('Już jest w „'+p.name+'”.');return;}plOp({op:'add',id:b.dataset.p,track:id},'Dodano do „'+(p?p.name:'')+'”.');});
  s.querySelector('[data-new]').onclick=()=>{close();newPlaylist(id);};});}
function newPlaylist(track,p){
 sheet('<div class="sheet-h"><div><small>'+(p?'Edytuj playlistę':'Nowa playlista')+'</small><h4>'+(p?H().esc(p.name):'Nazwij ją')+'</h4></div></div><form class="card" id="plF"><label class="fld2"><span>Nazwa</span><input id="plN" maxlength="80" required value="'+H().esc(p?p.name:'')+'" placeholder="Np. Na nockę"></label><label class="fld2"><span>Opis (opcjonalnie)</span><input id="plD" maxlength="300" value="'+H().esc(p?p.desc:'')+'"></label><button class="btn" type="submit">'+(p?'Zapisz':'Utwórz')+'</button></form>',(s,close)=>{
  const f=s.querySelector('#plF');setTimeout(()=>s.querySelector('#plN').focus(),50);
  f.onsubmit=e=>{e.preventDefault();const n=s.querySelector('#plN').value.trim(),d=s.querySelector('#plD').value.trim();if(!n)return;close();
   if(p)plOp({op:'rename',id:p.id,name:n,desc:d},'Zapisano.');else plOp({op:'create',name:n,desc:d,track:track||''},'Utworzono „'+n+'”.').then(r=>{if(r&&r.playlist&&!track){M.view='pl';M.pl=r.playlist.id;H().rerender('muzyka');}});};});}
function trackMenu(id){const t=tr(id);if(!t)return;
 sheet('<div class="sheet-h">'+art(t,'sm')+'<div><small>'+H().esc(t.artist||'—')+'</small><h4>'+H().esc(t.title)+'</h4></div></div><div class="card list">'+
  '<button class="row btnrow" data-a="next"><span>Zagraj jako następny</span></button><button class="row btnrow" data-a="queue"><span>Dodaj do kolejki</span></button>'+
  '<button class="row btnrow" data-a="pl"><span>Dodaj do playlisty</span></button><button class="row btnrow" data-a="fav"><span>'+(isFav(id)?'Usuń z ulubionych':'Dodaj do ulubionych')+'</span></button>'+
  (M.view==='pl'&&M.pl?'<button class="row btnrow" data-a="plrm"><span>Usuń z tej playlisty</span></button>':'')+
  '<button class="row btnrow danger-t" data-a="del"><span>Usuń z biblioteki</span></button></div><p class="note">'+(t.source==='telegram-forward'?'Przesłane z Telegrama':'Z Telegrama')+' · '+(t.size?Math.round(t.size/104857.6)/10+' MB · ':'')+'dodano '+new Date(t.added).toLocaleDateString('pl-PL')+'</p>',(s,close)=>{
  s.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{const a=b.dataset.a;close();
   if(a==='next'||a==='queue'){if(!curId()){setQueue([id],0);return;}const k=P.ids.push(id)-1;if(a==='next')P.order.splice(P.i+1,0,k);else P.order.push(k);save();full();H().toast(a==='next'?'Zagra jako następny.':'Dodano do kolejki.');}
   else if(a==='pl')pickPlaylist(id);else if(a==='fav')fav(id);else if(a==='plrm')plOp({op:'remove',id:M.pl,track:id});
   else if(a==='del'){if(confirmDel(t))del(id);}});});}
function confirmDel(t){return window.confirm?window.confirm('Usunąć „'+t.title+'” z biblioteki? Plik zniknie z Dysku.'):true;}
function connect(){M.link={busy:1};H().rerender('muzyka');
 api({action:'link'}).then(r=>{M.link={code:r.code,bot:r.bot||CFG().MUSIC_BOT||''};}).catch(e=>{M.link=null;H().toast(e.message);}).finally(()=>H().rerender('muzyka'));}

/* ---------- widok zakładki ---------- */
function listFor(){const L=M.lib;let ids;
 if(M.view==='fav')ids=L.fav.slice();else if(M.view==='recent')ids=L.history.map(h=>h.id);else if(M.view==='pl'){const p=L.playlists.find(x=>x.id===M.pl);ids=p?p.items.slice():[];}
 else ids=L.tracks.map(t=>t.id);
 let list=ids.map(tr).filter(Boolean);const q=M.q.trim().toLowerCase();
 if(q)list=list.filter(t=>(t.title+' '+t.artist+' '+t.album).toLowerCase().includes(q));if(M.ver)list=list.filter(t=>(t.version||'original')===M.ver);
 if(M.view==='all'){if(M.sort==='title')list.sort((a,b)=>a.title.localeCompare(b.title,'pl'));else if(M.sort==='artist')list.sort((a,b)=>(a.artist||'~').localeCompare(b.artist||'~','pl')||a.title.localeCompare(b.title,'pl'));}
 return list;}
function row(t,i,ctx){const on=curId()===t.id;
 return '<div class="m-row'+(on?' on':'')+'" data-play="'+i+'">'+art(t,'sm')+'<span class="m-t"><b>'+(on&&P.playing?'<i class="eq"><i></i><i></i><i></i></i>':'')+H().esc(t.title)+'</b><small>'+H().esc(t.artist||'—')+(t.version&&t.version!=='original'?' · <em>'+VER[t.version]+'</em>':'')+'</small></span>'+
  (ctx==='edit'?'<button class="mini-b" data-mv="-1" data-id="'+t.id+'" aria-label="W górę">'+ic('up')+'</button><button class="mini-b" data-mv="1" data-id="'+t.id+'" aria-label="W dół">'+ic('down')+'</button>':
  '<span class="m-d">'+fmt(t.duration)+'</span><button class="mini-b'+(isFav(t.id)?' on':'')+'" data-fav="'+t.id+'" aria-label="Ulubione">'+ic('heart')+'</button><button class="mini-b" data-more="'+t.id+'" aria-label="Więcej">'+ic('more')+'</button>')+'</div>';}
function view(){
 const E=H().esc;
 if(!M.lib&&!M.err&&!M.loading)load();
 const head='<small>Muzyka</small><div class="ph-row"><h1>'+(M.view==='pl'&&M.lib?E((M.lib.playlists.find(p=>p.id===M.pl)||{}).name||'Playlista'):'Twoja muzyka')+'</h1>'+(M.view==='pl'?'<div class="nav2"><button data-mv-back class="txt">Wróć</button></div>':'')+'</div>';
 if(!M.lib)return {head,body:M.err?'<div class="card empty">'+E(M.err)+'<button class="btn ghost" data-reload style="margin-top:14px">Spróbuj ponownie</button></div>':'<div class="skel big"></div><div class="skel"></div><div class="skel"></div>'};
 const L=M.lib;let out='';
 if(M.err)out+='<div class="offline">'+E(M.err)+'</div>';
 if(!L.telegram)out+='<div class="m-tg">'+ic('tg')+'<div><b>Połącz z Telegramem</b><span>Wysyłaj albo przesyłaj botowi pliki muzyczne — pojawią się tutaj.</span>'+
  (M.link&&M.link.code?'<div class="m-code"><code>/start '+E(M.link.code)+'</code>'+(M.link.bot?'<a class="btn gold" href="https://t.me/'+encodeURIComponent(M.link.bot)+'?start='+encodeURIComponent(M.link.code)+'" target="_blank" rel="noopener">Otwórz bota</a>':'')+'<small>Kod działa 15 minut. Po połączeniu odśwież tę zakładkę.</small></div>':'<button class="btn gold" data-connect>'+(M.link&&M.link.busy?'<span class="spin"></span>':'')+'Połącz</button>')+'</div></div>';
 if(M.view!=='pl'){
  out+='<div class="m-tabs">'+[['all','Wszystko',L.tracks.length],['fav','Ulubione',L.fav.length],['recent','Ostatnio',L.history.length],['lists','Playlisty',L.playlists.length]].map(x=>'<button data-mview="'+x[0]+'" class="'+(M.view===x[0]?'on':'')+'">'+x[1]+'<small>'+x[2]+'</small></button>').join('')+'</div>';}
 if(M.view==='lists'){
  out+='<div class="m-grid"><button class="m-pl new" data-newpl><span class="m-pl-art">'+ic('plus')+'</span><b>Nowa playlista</b></button>'+L.playlists.map(p=>{const first=p.items.map(tr).filter(Boolean).slice(0,4);
   return '<button class="m-pl" data-openpl="'+p.id+'"><span class="m-pl-art n'+first.length+'">'+(first.length?first.map(t=>art(t,'q')).join(''):ic('music'))+'</span><b>'+E(p.name)+'</b><small>'+p.items.length+' utw.</small></button>';}).join('')+'</div>';
  return {head,body:out};}
 const list=listFor();
 if(M.view==='pl'){const p=L.playlists.find(x=>x.id===M.pl);if(!p){M.view='lists';return view();}
  out+=(p.desc?'<p class="m-desc">'+E(p.desc)+'</p>':'')+'<div class="m-acts"><button class="btn" data-playall'+(list.length?'':' disabled')+'>'+ic('play')+'Odtwórz</button><button class="btn ghost" data-shuffle'+(list.length?'':' disabled')+'>'+ic('shuffle')+'Losowo</button>'+
   '<button class="mini-b" data-editpl aria-label="Edytuj">'+ic('more')+'</button></div>'+(M.edit?'<div class="m-edit"><button class="chip" data-renpl>Zmień nazwę i opis</button><button class="chip" data-delpl>'+ic('trash')+'Usuń playlistę</button><button class="chip" data-done>Gotowe</button></div>':'');}
 else{
  out+='<div class="m-search">'+ic('search')+'<input id="mQ" placeholder="Szukaj w swojej muzyce" value="'+E(M.q)+'" autocomplete="off" enterkeyhint="search">'+(M.q?'<button data-clearq aria-label="Wyczyść">'+ic('x')+'</button>':'')+'</div>';
  const vers=[...new Set(L.tracks.map(t=>t.version||'original'))];
  if(vers.length>1||M.view==='all')out+='<div class="m-chips">'+(M.view==='all'?'<select id="mSort" aria-label="Sortowanie"><option value="added"'+(M.sort==='added'?' selected':'')+'>Ostatnio dodane</option><option value="title"'+(M.sort==='title'?' selected':'')+'>Tytuł A–Z</option><option value="artist"'+(M.sort==='artist'?' selected':'')+'>Wykonawca</option></select>':'')+(vers.length>1?['',...vers].map(v=>'<button data-ver="'+v+'" class="'+(M.ver===v?'on':'')+'">'+(v?VER[v]||v:'Wszystkie wersje')+'</button>').join(''):'')+'</div>';
  if(list.length)out+='<div class="m-acts"><button class="btn" data-playall>'+ic('play')+'Odtwórz</button><button class="btn ghost" data-shuffle>'+ic('shuffle')+'Losowo</button></div>';}
 out+=list.length?'<div class="card m-list">'+list.map((t,i)=>row(t,i,M.view==='pl'&&M.edit?'edit':'')).join('')+'</div>':
  '<div class="card empty m-empty">'+ic('music')+'<b>'+(M.q||M.ver?'Nic nie pasuje':M.view==='fav'?'Brak ulubionych':M.view==='recent'?'Jeszcze nic nie grało':M.view==='pl'?'Pusta playlista':'Twoja biblioteka jest pusta')+'</b><span>'+(M.q||M.ver?'Zmień wyszukiwanie.':M.view==='all'?(L.telegram?'Wyślij botowi plik muzyczny w Telegramie.':'Połącz Telegram powyżej i wyślij botowi pierwszy utwór.'):M.view==='fav'?'Dotknij serca przy utworze.':M.view==='pl'?'Dodaj utwory z menu „…” przy piosence.':'')+'</span></div>';
 if(M.view==='all'&&L.quotaMb)out+='<p class="note center">Miejsce: '+(L.usedMb||0)+' z '+L.quotaMb+' MB · pliki tylko na Twoim prywatnym Dysku'+(L.telegram?' · Telegram: '+E(L.telegram.name||'połączony')+' <button class="link sm inl" data-unlink>odłącz</button>':'')+'</p>';
 return {head,body:out};}
let qTm=0;
function bind(m){
 const L=M.lib,q=s=>m.querySelector(s);
 m.querySelectorAll('[data-play]').forEach(r=>r.onclick=e=>{if(e.target.closest('button'))return;const list=listFor();setQueue(list.map(t=>t.id),+r.dataset.play);});
 m.querySelectorAll('[data-fav]').forEach(b=>b.onclick=()=>fav(b.dataset.fav));
 m.querySelectorAll('[data-more]').forEach(b=>b.onclick=()=>trackMenu(b.dataset.more));
 m.querySelectorAll('[data-mview]').forEach(b=>b.onclick=()=>{M.view=b.dataset.mview;M.ver='';store.set('view',M.view);H().rerender('muzyka',true);});
 m.querySelectorAll('[data-openpl]').forEach(b=>b.onclick=()=>{M.view='pl';M.pl=b.dataset.openpl;M.edit=false;H().rerender('muzyka',true);});
 m.querySelectorAll('[data-ver]').forEach(b=>b.onclick=()=>{M.ver=b.dataset.ver;H().rerender('muzyka');});
 if(q('[data-mv-back]'))q('[data-mv-back]').onclick=()=>{M.view='lists';H().rerender('muzyka',true);};
 if(q('[data-newpl]'))q('[data-newpl]').onclick=()=>newPlaylist();
 if(q('[data-connect]'))q('[data-connect]').onclick=connect;
 if(q('[data-reload]'))q('[data-reload]').onclick=()=>load();
 if(q('[data-unlink]'))q('[data-unlink]').onclick=()=>api({action:'unlink'}).then(()=>{L.telegram=null;M.link=null;H().rerender('muzyka');});
 if(q('[data-playall]'))q('[data-playall]').onclick=()=>{const l=listFor();if(P.shuffle){P.shuffle=false;store.set('shuffle',false);}setQueue(l.map(t=>t.id),0);};
 if(q('[data-shuffle]'))q('[data-shuffle]').onclick=()=>{const l=listFor();P.shuffle=true;store.set('shuffle',true);setQueue(l.map(t=>t.id),Math.floor(Math.random()*l.length));};
 if(q('[data-editpl]'))q('[data-editpl]').onclick=()=>{M.edit=!M.edit;H().rerender('muzyka');};
 if(q('[data-done]'))q('[data-done]').onclick=()=>{M.edit=false;H().rerender('muzyka');};
 if(q('[data-renpl]'))q('[data-renpl]').onclick=()=>newPlaylist('',L.playlists.find(p=>p.id===M.pl));
 if(q('[data-delpl]'))q('[data-delpl]').onclick=()=>{const p=L.playlists.find(x=>x.id===M.pl);if(p&&window.confirm('Usunąć playlistę „'+p.name+'”? Utwory zostaną w bibliotece.')){plOp({op:'delete',id:p.id},'Usunięto playlistę.');M.view='lists';}};
 m.querySelectorAll('[data-mv]').forEach(b=>b.onclick=()=>{const p=L.playlists.find(x=>x.id===M.pl);if(!p)return;const i=p.items.indexOf(b.dataset.id),j=i+(+b.dataset.mv);if(i<0||j<0||j>=p.items.length)return;
  [p.items[i],p.items[j]]=[p.items[j],p.items[i]];H().rerender('muzyka');clearTimeout(qTm);qTm=setTimeout(()=>plOp({op:'order',id:p.id,items:p.items}),700);});
 const qi=q('#mQ');if(qi)qi.oninput=()=>{M.q=qi.value;clearTimeout(qTm);qTm=setTimeout(()=>H().rerender('muzyka'),180);};
 if(q('[data-clearq]'))q('[data-clearq]').onclick=()=>{M.q='';H().rerender('muzyka');};
 const so=q('#mSort');if(so)so.onchange=()=>{M.sort=so.value;store.set('sort',M.sort);H().rerender('muzyka');};
}
function enter(){if(!M.loading)load(true);}
function refresh(){if(M.loading)return;const b=document.getElementById('tRef');if(b)b.classList.add('spinning');Promise.resolve(load(true)).finally(()=>{if(b)b.classList.remove('spinning');});}
// nowe utwory z bota pojawiają się same: odświeżanie co 20 s, gdy zakładka Muzyka jest otwarta, i po powrocie do aplikacji
setInterval(()=>{if(document.visibilityState==='visible'&&H()&&H().token()&&H().tab()==='muzyka'&&!document.getElementById('fp'))load(true);},20000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&H()&&H().token()&&H().tab()==='muzyka')load(true);});
function reset(){audio.pause();audio.removeAttribute('src');P.ids=[];P.i=-1;M.lib=null;M.link=null;Object.keys(urls).forEach(k=>{URL.revokeObjectURL(urls[k]);delete urls[k];});mini();closeFull(false);
 try{localStorage.removeItem('szz1m.lib');localStorage.removeItem('szz1m.q');}catch(e){}caches.delete(CN).catch(()=>{});}
function boot(){const c=store.get('lib',null);if(c&&!M.lib){M.lib=c;restore();}}

/* ---------- demo: przykładowa biblioteka i dźwięk generowany w przeglądarce ---------- */
const DEMO_T=[['Nocna zmiana','Desk Team','original',214],['Kawa o 6:00','Lo-Fi SZZ1','original',188],['Poniedziałek (Slowed + Reverb)','Desk Team','slowed',241],['Bez nadgodzin (Remix)','DJ Grafik','remix',176],['Wolny weekend','Lo-Fi SZZ1','original',203],['Dniówka (Live)','Desk Team','live',259],['Ostatni tydzień (Sped Up)','DJ Grafik','sped up',142]];
let demoDb=null;
function demo(b){return new Promise((res,rej)=>setTimeout(()=>{
 if(!demoDb)demoDb={tracks:DEMO_T.map((x,i)=>({id:'d'+i,title:x[0],artist:x[1],album:'',version:x[2],duration:x[3],source:'telegram',cover:false,size:3e6+i*4e5,added:new Date(Date.now()-i*864e5).toISOString()})),fav:['d1','d4'],playlists:[{id:'p1',name:'Na nockę',desc:'Spokojnie, żeby nie zasnąć',items:['d0','d2','d4'],created:''}],history:[{id:'d1'},{id:'d0'}],telegram:null,bot:'szz1_muzyka_bot',usedMb:24,quotaMb:1500};
 const d=demoDb;
 if(b.action==='lib')res(Object.assign({ok:true},JSON.parse(JSON.stringify(d))));
 else if(b.action==='audio'){const t=d.tracks.find(x=>x.id===b.id);res({ok:true,blob:tone(t?parseInt(t.id.slice(1)):0)});}
 else if(b.action==='cover')rej(new Error('brak'));
 else if(b.action==='fav'){d.fav=b.on?[b.id].concat(d.fav.filter(x=>x!==b.id)):d.fav.filter(x=>x!==b.id);res({ok:true,fav:d.fav});}
 else if(b.action==='link')res({ok:true,code:'482913',bot:'szz1_muzyka_bot'});
 else if(b.action==='pl'){let p=d.playlists.find(x=>x.id===b.id);if(b.op==='create'){p={id:'p'+Date.now(),name:b.name,desc:b.desc||'',items:b.track?[b.track]:[]};d.playlists.push(p);res({ok:true,playlist:p,playlists:d.playlists});return;}
  if(b.op==='add'&&p&&!p.items.includes(b.track))p.items.push(b.track);if(b.op==='remove'&&p)p.items=p.items.filter(x=>x!==b.track);if(b.op==='rename'&&p){p.name=b.name;p.desc=b.desc;}if(b.op==='delete')d.playlists=d.playlists.filter(x=>x!==p);if(b.op==='order'&&p)p.items=b.items;res({ok:true,playlists:d.playlists});}
 else if(b.action==='del'){d.tracks=d.tracks.filter(x=>x.id!==b.id);res({ok:true});}
 else res({ok:true});},250));}
function tone(n){const sr=22050,sec=12,len=sr*sec,buf=new ArrayBuffer(44+len*2),v=new DataView(buf),w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i));};
 w(0,'RIFF');v.setUint32(4,36+len*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,len*2,true);
 const base=[220,247,262,294,330,349,392][n%7],ch=[1,1.25,1.5];
 for(let i=0;i<len;i++){const t=i/sr,beat=(t*2)%1,env=Math.exp(-beat*3)*.5+.15,fade=Math.min(1,t*2,(sec-t)*2);let s=0;ch.forEach((r,k)=>{s+=Math.sin(2*Math.PI*base*r*(1+((Math.floor(t/1.5)%4)===2?.125:0))*t)*(k?0.18:0.3);});v.setInt16(44+i*2,Math.max(-1,Math.min(1,s*env*fade))*30000,true);}
 return new Blob([buf],{type:'audio/wav'});}

window.SZZ1M={view,bind,enter,reset,boot,mini,refresh};
// app.js startuje przed tym plikiem — dociągamy stan, jeśli ktoś jest już zalogowany
if(window.SZZ1&&window.SZZ1.token()){boot();window.SZZ1.rerender('muzyka',true);}
})();
