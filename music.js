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
const M={mode:store.get('mode','lib'),sq:'',stype:'all',sres:null,sbusy:false,serr:'',chart:null,page:null,pages:[],lib:null,loading:false,err:'',view:store.get('view','all'),pl:'',q:'',ver:'',sort:store.get('sort','added'),link:null,edit:false};
const P={engine:'audio',ids:[],i:-1,shuffle:store.get('shuffle',false),repeat:store.get('repeat','off'),order:[],playing:false,loadingId:''};
const audio=new Audio();audio.preload='auto';
const urls={},covers={};
const EXT={};// utwory z katalogu: tylko w pamięci, adresy wygasają
const isExt=id=>String(id).startsWith('dz');
const tr=id=>isExt(id)?EXT[id]:(M.lib&&M.lib.tracks.find(t=>t.id===id));
const keep=list=>{(list||[]).forEach(t=>{if(t&&t.id)EXT[t.id]=t;});return list||[];};
const isFav=id=>!!(M.lib&&M.lib.fav.includes(id));

/* ---------- API ---------- */
function api(body){
 if(DEMO())return demo(body);
 if(!H().beta())return Promise.reject(new Error('Muzyka jest dostępna tylko dla roli Beta Tester.'));
 const url=CFG().MUSIC_API_URL;if(!url)return Promise.reject(new Error('Muzyka nie jest jeszcze skonfigurowana (brak MUSIC_API_URL).'));
 return fetch(url,{method:'POST',body:JSON.stringify(Object.assign({token:H().token()},body)),redirect:'follow',cache:'no-store'})
  .then(r=>{if(!r.ok)throw new Error('Serwer muzyki odpowiedział '+r.status+'.');return r.json();})
  .then(j=>{if(!j||!j.ok)throw new Error((j&&j.error||'Błąd serwera muzyki.').replace(/^(AUTH|BETA):\s*/,''));return j;});}
function load(quiet){
 if(M.loading)return;M.loading=true;if(!quiet)M.err='';
 return api({action:'lib'}).then(r=>{if(r.telegram)M.link=null;M.lib=r;M.err='';store.set('lib',{tracks:r.tracks,fav:r.fav,playlists:r.playlists,history:r.history,bot:r.bot,telegram:r.telegram,usedMb:r.usedMb,quotaMb:r.quotaMb});})
  .catch(e=>{M.err=e.message;if(!M.lib){const c=store.get('lib',null);if(c)M.lib=c;}})
  .finally(()=>{M.loading=false;H().rerender('muzyka');});}

/* ---------- pliki: Cache Storage ---------- */
const CN='szz1-music-v1';
const b64=(d,mime)=>{const bin=atob(d),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return new Blob([u],{type:mime});};
async function fileUrl(kind,id){
 if(isExt(id)){const t=EXT[id];if(kind==='audio'){if(!t||!t.preview)throw new Error('Ten utwór nie ma fragmentu do odsłuchu.');return t.preview;}return t&&t.cover;}
 const key=kind+':'+id,map=kind==='audio'?urls:covers;if(map[id])return map[id];
 const req=new Request('/__music/'+kind+'/'+id);
 try{const c=await caches.open(CN),hit=await c.match(req);if(hit){map[id]=URL.createObjectURL(await hit.blob());return map[id];}}catch(e){}
 const r=await api({action:kind,id:id}),blob=r.blob||b64(r.data,r.mime);
 try{const c=await caches.open(CN);await c.put(req,new Response(blob,{headers:{'Content-Type':blob.type}}));}catch(e){}
 map[id]=URL.createObjectURL(blob);return map[id];}
/* strumień: najpierw kopia z telefonu, potem link z Dysku (gra od razu, bez czekania na cały plik); kopię offline robimy w tle */
const surl={};
async function streamUrl(id){
 if(urls[id])return urls[id];
 try{const c=await caches.open(CN),hit=await c.match(new Request('/__music/audio/'+id));if(hit){urls[id]=URL.createObjectURL(await hit.blob());return urls[id];}}catch(e){}
 if(DEMO()||isExt(id))return fileUrl('audio',id);
 if(!surl[id]){const r=await api({action:'audio',id:id,stream:1});surl[id]=r.url;}
 if(navigator.onLine!==false)setTimeout(()=>keepOffline(id),4000);
 return surl[id];}
let offBusy=0;const offQ=[];
function keepOffline(id){if(urls[id]||offQ.includes(id))return;offQ.push(id);pumpOff();}
function pumpOff(){if(offBusy||!offQ.length)return;const id=offQ.shift();offBusy=1;
 caches.open(CN).then(c=>c.match(new Request('/__music/audio/'+id)).then(h=>h?null:fileUrl('audio',id))).catch(()=>{}).finally(()=>{offBusy=0;setTimeout(pumpOff,800);});}
function prefetchNext(){const nx=P.ids[P.order[P.i+1]];if(nx&&!isExt(nx))keepOffline(nx);}
let coverQ=[],coverBusy=0;
function wantCover(id){if(covers[id]||coverQ.includes(id))return;coverQ.push(id);pump();}
function pump(){while(coverBusy<3&&coverQ.length){const id=coverQ.shift();coverBusy++;fileUrl('cover',id).then(u=>{document.querySelectorAll('[data-cv="'+id+'"]').forEach(e=>{e.style.backgroundImage='url('+u+')';e.classList.add('has');});}).catch(()=>{}).finally(()=>{coverBusy--;pump();});}}
function art(t,cls){const st='--h:'+hue(t.artist||t.title||t.name);const ext=isExt(t.id)||t.pic!==undefined||t.coverXl!==undefined;const u=ext?((/xl|hero/.test(cls||'')?t.coverXl||t.picXl:0)||t.cover||t.pic):covers[t.id];if(!ext&&!u&&t.cover)wantCover(t.id);
 return '<span class="m-art '+(cls||'')+(u?' has':'')+'" data-cv="'+t.id+'" style="'+st+(u?';background-image:url('+u+')':'')+'"><b>'+H().esc((t.title||t.name||'?')[0].toUpperCase())+'</b></span>';}

/* ---------- odtwarzacz ---------- */
function setQueue(ids,start){P.ids=ids.slice();P.order=P.ids.map((_,i)=>i);if(P.shuffle)shuffleOrder(start);P.i=P.shuffle?0:start;save();playCur();}
function shuffleOrder(first){const o=P.ids.map((_,i)=>i).filter(i=>i!==first);for(let i=o.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[o[i],o[j]]=[o[j],o[i]];}P.order=[first].concat(o);}
const curId=()=>P.ids[P.order[P.i]];
let playedTm=0;
async function playCur(){
 const id=curId(),t=tr(id);if(!t){mini();return;}
 P.loadingId=id;mini();full();
 if(useYT(t)){try{await playYT(t);}catch(e){P.loadingId='';t.pv=1;H().toast((e.message||'YouTube niedostępny')+' — gram fragment 30 s.');if(curId()===id)playCur();return;}media(t);return;}
 if(P.engine==='yt'&&yt){try{yt.pauseVideo();}catch(e){}}P.engine='audio';placeYT();
 try{const u=await streamUrl(id);if(curId()!==id)return;audio.src=u;try{await audio.play();}catch(e){if(/NotAllowed/.test(e.name))throw e;const b=await fileUrl('audio',id);if(curId()!==id)return;audio.src=b;await audio.play();}prefetchNext();}
 catch(e){if(curId()===id){H().toast(/NotAllowed/.test(e.name)?'Dotknij ▶, żeby zagrać.':'Nie udało się zagrać: '+(e.message||e));}}
 finally{if(P.loadingId===id)P.loadingId='';mini();full();media(t);}
 clearTimeout(playedTm);playedTm=setTimeout(()=>{if(!isExt(id)&&curId()===id&&!audio.paused){api({action:'played',id:id}).catch(()=>{});}},30000);}
function toggle(){if(!curId())return;if(P.engine==='yt'){if(eng.paused())eng.play();else eng.pause();return;}if(audio.paused){if(!audio.src)playCur();else audio.play().catch(()=>{});}else audio.pause();}
function next(auto){if(!P.ids.length)return;if(auto&&P.repeat==='one'){eng.seek(0);eng.play();return;}
 if(P.i<P.ids.length-1)P.i++;else if(P.repeat==='all'||!auto)P.i=0;else{audio.pause();return;}save();playCur();}
function prev(){if(eng.t()>3){eng.seek(0);return;}if(P.i>0)P.i--;else P.i=P.ids.length-1;save();playCur();}
function save(){store.set('q',{ids:P.ids,order:P.order,i:P.i,t:audio.currentTime||0});}
audio.addEventListener('ended',()=>next(true));
audio.addEventListener('play',()=>{P.playing=true;mini();full();});
audio.addEventListener('pause',()=>{P.playing=false;mini();full();save();});
audio.addEventListener('timeupdate',()=>{progress();if(Math.floor(audio.currentTime)%5===0)save();});
audio.addEventListener('error',()=>{if(audio.src)H().toast('Błąd odtwarzania tego pliku.');});
function media(t){if(!('mediaSession' in navigator)||!t)return;try{
 navigator.mediaSession.metadata=new MediaMetadata({title:t.title,artist:t.artist||'',album:t.album||'SZZ1 Muzyka',artwork:(covers[t.id]||t.coverXl)?[{src:covers[t.id]||t.coverXl,sizes:'512x512',type:'image/jpeg'}]:[{src:'icons/icon-512.png',sizes:'512x512',type:'image/png'}]});
 navigator.mediaSession.setActionHandler('play',toggle);navigator.mediaSession.setActionHandler('pause',toggle);
 navigator.mediaSession.setActionHandler('previoustrack',prev);navigator.mediaSession.setActionHandler('nexttrack',()=>next(false));
 navigator.mediaSession.setActionHandler('seekto',d=>{audio.currentTime=d.seekTime;});}catch(e){}}
function restore(){const q=store.get('q',null);if(!q||!q.ids||!q.ids.length||!M.lib)return;P.ids=q.ids.filter(id=>!isExt(id)&&tr(id));if(!P.ids.length)return;P.order=(q.order||[]).filter(i=>i<P.ids.length);if(P.order.length!==P.ids.length)P.order=P.ids.map((_,i)=>i);P.i=Math.min(q.i||0,P.ids.length-1);
 fileUrl('audio',curId()).then(u=>{if(!audio.src){audio.src=u;audio.currentTime=q.t||0;media(tr(curId()));}}).catch(()=>{});mini();}

/* ---------- mini i pełny odtwarzacz (poza #main, więc grają przy każdej zakładce) ---------- */
const ICO={play:'<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',pause:'<rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/>',
 next:'<path d="M6 5.5v13l9-6.5z" fill="currentColor" stroke="none"/><rect x="16" y="5.5" width="2.5" height="13" rx="1" fill="currentColor" stroke="none"/>',prev:'<path d="M18 5.5v13l-9-6.5z" fill="currentColor" stroke="none"/><rect x="5.5" y="5.5" width="2.5" height="13" rx="1" fill="currentColor" stroke="none"/>',
 heart:'<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>',shuffle:'<path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3"/>',
 repeat:'<path d="M4 11V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3"/>',down:'<path d="M6 9l6 6 6-6"/>',list:'<path d="M4 6h16M4 12h16M4 18h10"/>',
 more:'<circle cx="5.5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="18.5" cy="12" r="1.6" fill="currentColor"/>',up:'<path d="M6 15l6-6 6 6"/>',
 tg:'<path d="M21 4 3 11l6 2.2L17 7l-6 7.2.2 5.3 3-3.6 4 3z"/>',search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',plus:'<path d="M12 5v14M5 12h14"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',trash:'<path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/>',prevA:'<path d="M19 12H5M11 6l-6 6 6 6"/>',music:'<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'};
const ic=(k,c)=>'<svg class="ic'+(c?' '+c:'')+'" viewBox="0 0 24 24" aria-hidden="true">'+ICO[k]+'</svg>';
function mini(){
 let el=$('mini');const t=tr(curId());
 if(!t||!H().token()){if(el)el.remove();document.body.classList.remove('has-mini');return;}
 if(!el){el=document.createElement('div');el.id='mini';el.className='mini';document.body.appendChild(el);document.body.classList.add('has-mini');}
 el.innerHTML='<div class="mini-p"><i id="miniBar"></i></div><button class="mini-open" id="miniOpen" aria-label="Otwórz odtwarzacz">'+art(t,'sm')+'<span class="mini-t"><b>'+H().esc(t.title)+'</b><small>'+(isExt(t.id)?'<i class="pv">30 s</i>':'')+H().esc(t.artist||'—')+'</small></span></button>'+
  (isExt(t.id)?'':'<button class="mini-b'+(isFav(t.id)?' on':'')+'" id="miniFav" aria-label="Ulubione">'+ic('heart')+'</button>')+'<button class="mini-b big" id="miniPlay" aria-label="'+(P.playing?'Pauza':'Graj')+'">'+(P.loadingId===t.id?'<span class="spin"></span>':ic(P.playing?'pause':'play'))+'</button><button class="mini-b" id="miniNext" aria-label="Następny">'+ic('next')+'</button>';
 $('miniOpen').onclick=openFull;$('miniPlay').onclick=()=>{if(P.engine==='yt'&&eng.paused()){openFull();eng.play();}else toggle();};$('miniNext').onclick=()=>next(false);if($('miniFav'))$('miniFav').onclick=()=>fav(t.id);
 swipeMini(el);progress();}
// mini odtwarzacz: w dół = zatrzymaj i schowaj, w górę = pełny ekran
function swipeMini(el){if(el.dataset.sw)return;el.dataset.sw=1;let y0=null,x0=0,dy=0;
 el.addEventListener('touchstart',e=>{y0=e.touches[0].clientY;x0=e.touches[0].clientX;dy=0;},{passive:true});
 el.addEventListener('touchmove',e=>{if(y0==null)return;dy=e.touches[0].clientY-y0;if(Math.abs(dy)>8&&Math.abs(dy)>Math.abs(e.touches[0].clientX-x0)){el.classList.add('drag');el.style.transform='translateY('+(dy>0?dy:dy/3)+'px)';el.style.opacity=dy>0?Math.max(.2,1-dy/140):1;}},{passive:true});
 const end=()=>{if(y0==null)return;y0=null;el.classList.remove('drag');
  if(dy>60){el.style.transition='transform .25s ease,opacity .25s';el.style.transform='translateY(120%)';el.style.opacity=0;setTimeout(stopAll,230);H().buzz(8);}
  else{el.style.transform='';el.style.opacity='';if(dy<-40)openFull();}};
 el.addEventListener('touchend',end);el.addEventListener('touchcancel',end);}
function stopAll(){try{eng.pause();}catch(e){}audio.pause();audio.removeAttribute('src');const b=$('ytBox');if(b)b.style.display='none';P.playing=false;P.ids=[];P.order=[];P.i=-1;try{localStorage.removeItem('szz1m.q');}catch(e){}closeFull(false);mini();H().rerender('muzyka');}
function progress(){const d=eng.d()||(tr(curId())||{}).duration||0,p=d?eng.t()/d*100:0;const b=$('miniBar');if(b)b.style.width=p+'%';
 const s=$('fpSeek');if(s&&!s.dataset.drag){s.max=Math.round(d)||1;s.value=Math.round(eng.t());s.style.setProperty('--p',p+'%');}
 const a=$('fpCur');if(a)a.textContent=fmt(eng.t());const z=$('fpDur');if(z)z.textContent=fmt(d);}
function openFull(){if($('fp'))return;const el=document.createElement('div');el.id='fp';el.className='fp';document.body.appendChild(el);document.body.classList.add('locked');full();requestAnimationFrame(()=>el.classList.add('in'));
 // zamykanie gestem w dół (jak w Apple Music)
 let y0=null,dy=0;
 el.addEventListener('touchstart',e=>{y0=el.scrollTop<=0&&!e.target.closest('input,.fp-q')?e.touches[0].clientY:null;dy=0;},{passive:true});
 el.addEventListener('touchmove',e=>{if(y0==null)return;dy=Math.max(0,e.touches[0].clientY-y0);if(dy>6){el.classList.add('drag');el.style.transform='translateY('+dy+'px)';const b=$('ytBox');if(b)b.style.display='none';}},{passive:true});
 const end=()=>{if(y0==null)return;y0=null;el.classList.remove('drag');
  if(dy>110){el.style.transition='transform .35s cubic-bezier(.32,.72,0,1)';el.style.transform='translateY(100%)';closeFull();}
  else{el.style.transform='';placeYT();}};
 el.addEventListener('touchend',end);el.addEventListener('touchcancel',end);
 history.pushState({fp:1},'');}
function closeFull(back){const el=$('fp');if(!el)return;if(P.engine==='yt'){eng.pause();const b=$('ytBox');if(b)b.style.display='none';H().toast('Utwory z YouTube grają przy otwartym odtwarzaczu — wstrzymano.');}el.classList.remove('in');document.body.classList.remove('locked');setTimeout(()=>el.remove(),300);if(back!==false&&history.state&&history.state.fp)history.back();}
window.addEventListener('popstate',()=>{if($('fp'))closeFull(false);});
function full(){
 const el=$('fp');if(!el)return;const t=tr(curId());if(!t){closeFull();return;}el.classList.toggle('playing',!!P.playing);
 const up=P.order.slice(P.i+1,P.i+30).map(k=>tr(P.ids[k])).filter(Boolean);
 el.innerHTML='<div class="fp-bg" style="--h:'+hue(t.artist||t.title)+((covers[t.id]||t.coverXl)?';background-image:url('+(covers[t.id]||t.coverXl)+')':'')+'"></div><div class="fp-in">'+
  '<div class="fp-top"><button class="mini-b" id="fpX" aria-label="Zamknij">'+ic('down')+'</button><span>Teraz gra</span><button class="mini-b" id="fpQ" aria-label="Kolejka">'+ic('list')+'</button></div>'+
  (useYT(t)&&P.engine==='yt'?'<div class="fp-vid" id="fpVid"></div>':'<div class="fp-art">'+art(t,'xl')+'</div>')+
  '<div class="fp-meta"><div><h2>'+H().esc(t.title)+'</h2><p>'+H().esc(t.artist||'Nieznany wykonawca')+(t.version&&t.version!=='original'?' · '+VER[t.version]:'')+'</p>'+(isExt(t.id)?'<span class="fp-pv">'+(useYT(t)?'Cały utwór · odtwarzacz YouTube':'Fragment 30 s z katalogu')+'</span>':'')+'</div>'+(isExt(t.id)?'':'<button class="mini-b'+(isFav(t.id)?' on':'')+'" id="fpFav" aria-label="Ulubione">'+ic('heart')+'</button>')+'</div>'+
  '<input type="range" class="fp-seek" id="fpSeek" min="0" max="1" step="1" value="0" aria-label="Przewijanie"><div class="fp-time"><span id="fpCur">0:00</span><span id="fpDur">'+fmt(t.duration)+'</span></div>'+
  '<div class="fp-ctl"><button class="mini-b'+(P.shuffle?' on':'')+'" id="fpSh" aria-label="Losowo">'+ic('shuffle')+'</button><button class="mini-b mid" id="fpPrev" aria-label="Poprzedni">'+ic('prev')+'</button>'+
  '<button class="fp-play" id="fpPlay" aria-label="'+(P.playing?'Pauza':'Graj')+'">'+(P.loadingId===t.id?'<span class="spin"></span>':ic(P.playing?'pause':'play'))+'</button>'+
  '<button class="mini-b mid" id="fpNext" aria-label="Następny">'+ic('next')+'</button><button class="mini-b rep-'+P.repeat+(P.repeat!=='off'?' on':'')+'" id="fpRep" aria-label="Powtarzanie: '+P.repeat+'">'+ic('repeat')+(P.repeat==='one'?'<i>1</i>':'')+'</button></div>'+
  '<div class="fp-act">'+(isExt(t.id)?(t.artistId?'<button class="chip" id="fpArt">'+ic('music')+'Wykonawca</button><button class="chip" id="fpRadio">'+ic('shuffle')+'Radio</button>':''):'<button class="chip" id="fpAdd">'+ic('plus')+'Do playlisty</button>')+'</div>'+
  '<div class="fp-q" id="fpQueue"><h3>Następne w kolejce</h3>'+(up.length?up.map(x=>'<button class="m-row sm" data-qi="'+x.id+'">'+art(x,'sm')+'<span class="m-t"><b>'+H().esc(x.title)+'</b><small>'+H().esc(x.artist||'')+'</small></span></button>').join(''):'<p class="muted">Kolejka pusta.</p>')+'</div></div>';
 $('fpX').onclick=()=>closeFull();$('fpPlay').onclick=toggle;$('fpNext').onclick=()=>next(false);$('fpPrev').onclick=prev;if($('fpFav'))$('fpFav').onclick=()=>fav(t.id);
 if($('fpArt'))$('fpArt').onclick=()=>{closeFull();openPage('artist',t.artistId);};if($('fpRadio'))$('fpRadio').onclick=()=>radio(t.artistId);
 $('fpQ').onclick=()=>$('fpQueue').scrollIntoView({behavior:'smooth'});if($('fpAdd'))$('fpAdd').onclick=()=>pickPlaylist(t.id);
 $('fpSh').onclick=()=>{P.shuffle=!P.shuffle;store.set('shuffle',P.shuffle);const cur=P.order[P.i];if(P.shuffle){shuffleOrder(cur);P.i=0;}else{P.order=P.ids.map((_,i)=>i);P.i=cur;}save();full();};
 $('fpRep').onclick=()=>{P.repeat={off:'all',all:'one',one:'off'}[P.repeat];store.set('repeat',P.repeat);full();};
 const s=$('fpSeek');s.oninput=()=>{s.dataset.drag='1';s.style.setProperty('--p',(s.value/s.max*100)+'%');$('fpCur').textContent=fmt(s.value);};s.onchange=()=>{eng.seek(+s.value);delete s.dataset.drag;};
 requestAnimationFrame(placeYT);el.onscroll=placeYT;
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

/* ---------- katalog: wyszukiwanie, wykonawcy, albumy (Deezer przez serwer) ---------- */
let sTm=0,sSeq=0;
function search(now){clearTimeout(sTm);const q=M.sq.trim();if(!q){M.sres=null;M.sbusy=false;H().rerender('muzyka');return;}
 const go=()=>{const seq=++sSeq;M.sbusy=true;M.serr='';H().rerender('muzyka');
  api({action:'search',q:q,type:M.stype}).then(r=>{if(seq!==sSeq)return;const d=r.data;keep(d.tracks);M.sres=d;}).catch(e=>{if(seq===sSeq)M.serr=e.message;}).finally(()=>{if(seq===sSeq){M.sbusy=false;H().rerender('muzyka');}});};
 if(now)go();else sTm=setTimeout(go,450);}
function chart(){if(M.chart||M.cbusy)return;M.cbusy=true;api({action:'chart'}).then(r=>{keep(r.data.tracks);M.chart=r.data;}).catch(e=>{M.serr=e.message;}).finally(()=>{M.cbusy=false;H().rerender('muzyka');});}
function openPage(kind,id){M.mode='find';store.set('mode','find');if(M.page)M.pages.push(M.page);M.page={kind:kind,id:id,data:null};H().rerender('muzyka',true);window.scrollTo(0,0);
 const pg=M.page;api({action:kind,id:id}).then(r=>{keep(r.data.top);keep(r.data.tracks);pg.data=r.data;}).catch(e=>{pg.err=e.message;}).finally(()=>H().rerender('muzyka'));
 if(H().tab()!=='muzyka')location.hash='muzyka';}
function radio(id){H().toast('Ładuję radio…');api({action:'radio',id:id}).then(r=>{const l=keep(r.data.tracks);if(!l.length){H().toast('Brak utworów do radia.');return;}P.shuffle=false;setQueue(l.map(t=>t.id),0);}).catch(e=>H().toast(e.message));}
function extMenu(id){const t=EXT[id];if(!t)return;const yt='https://www.youtube.com/results?search_query='+encodeURIComponent((t.artist+' '+t.title).trim());
 sheet('<div class="sheet-h">'+art(t,'sm')+'<div><small>'+H().esc(t.artist)+'</small><h4>'+H().esc(t.title)+'</h4></div></div><div class="card list">'+
  '<button class="row btnrow" data-a="next"><span>Zagraj jako następny</span></button>'+(t.preview?'<button class="row btnrow" data-a="pv"><span>Posłuchaj tylko fragmentu 30 s</span></button>':'')+
  (t.artistId?'<button class="row btnrow" data-a="artist"><span>Przejdź do wykonawcy</span></button><button class="row btnrow" data-a="radio"><span>Radio: '+H().esc(t.artist)+'</span></button>':'')+
  (t.albumId?'<button class="row btnrow" data-a="album"><span>Album: '+H().esc(t.album)+'</span></button>':'')+
  (t.link?'<a class="row btnrow" href="'+H().esc(t.link)+'" target="_blank" rel="noopener"><span>Otwórz w Deezer</span></a>':'')+'<a class="row btnrow" href="'+H().esc(yt)+'" target="_blank" rel="noopener"><span>Otwórz na YouTube</span></a></div>'+
  '<p class="note">'+(M.lib&&M.lib.yt?'Całe utwory z katalogu grają przez oficjalny odtwarzacz YouTube (z wideo na ekranie). ':'')+'Własne pliki wysyłasz botowi @'+H().esc(CFG().MUSIC_BOT||'')+' — grają też w tle i offline.</p>',(s,close)=>{
  s.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{const a=b.dataset.a;close();
   if(a==='next'){if(!curId()){setQueue([id],0);return;}const k=P.ids.push(id)-1;P.order.splice(P.i+1,0,k);save();full();H().toast('Zagra jako następny.');}
   else if(a==='pv'){t.pv=1;setQueue([id],0);}
   else if(a==='artist')openPage('artist',t.artistId);else if(a==='album')openPage('album',t.albumId);else if(a==='radio')radio(t.artistId);});});}
function xrow(t,i,grp){const on=curId()===t.id;
 return '<div class="m-row'+(on?' on':'')+'" data-xplay="'+i+'" data-grp="'+grp+'">'+art(t,'sm')+'<span class="m-t"><b>'+(on&&P.playing?'<i class="eq"><i></i><i></i><i></i></i>':'')+H().esc(t.title)+(t.explicit?' <i class="ex">E</i>':'')+'</b><small>'+H().esc(t.artist)+(t.album?' · '+H().esc(t.album):'')+(t.version&&t.version!=='original'?' · <em>'+VER[t.version]+'</em>':'')+'</small></span>'+
  '<span class="m-d">'+fmt(t.duration)+'</span><button class="mini-b" data-xmore="'+t.id+'" aria-label="Więcej">'+ic('more')+'</button></div>';}
const fans=n=>(n>=1e6?(Math.round(n/1e5)/10+' mln'):n>=1e3?Math.round(n/1e3)+' tys.':n)+' fanów';
const artistCard=a=>'<button class="m-ac" data-artist="'+a.id+'">'+art(a,'round')+'<b>'+H().esc(a.name)+'</b>'+(a.fans?'<small>'+fans(a.fans)+'</small>':'')+'</button>';
const albumCard=a=>'<button class="m-alb" data-album="'+a.id+'">'+art(a,'sq')+'<b>'+H().esc(a.title)+'</b><small>'+H().esc([a.artist,a.year].filter(Boolean).join(' · '))+'</small></button>';
let XG={};// grupy list do odtwarzania z wyników
function trackBlock(list,grp,title){XG[grp]=list.map(t=>t.id);if(!list.length)return '';
 const vers=[...new Set(list.map(t=>t.version||'original'))];
 return (title?'<div class="sec"><h3>'+title+'</h3><button class="link sm" data-xall="'+grp+'">Odtwórz wszystkie</button></div>':'')+
  (grp==='s'&&vers.length>1?'<div class="m-chips">'+['',...vers].map(v=>'<button data-sver="'+v+'" class="'+((M.sver||'')===v?'on':'')+'">'+(v?VER[v]||v:'Wszystkie wersje')+'</button>').join('')+'</div>':'')+
  '<div class="card m-list">'+list.filter(t=>grp!=='s'||!M.sver||(t.version||'original')===M.sver).map(t=>xrow(t,list.indexOf(t),grp)).join('')+'</div>';}
function findView(){
 const E=H().esc;let out='';
 if(M.page){const p=M.page,d=p.data;
  out+='<button class="link back" data-back>'+ic('prevA')+'Wróć</button>';
  if(p.err)return out+'<div class="card empty">'+E(p.err)+'</div>';
  if(!d)return out+'<div class="skel big"></div><div class="skel"></div>';
  if(p.kind==='artist'&&d.artist){const a=d.artist;
   out+='<div class="m-hero">'+art(a,'hero round')+'<div><small>Wykonawca</small><h2>'+E(a.name)+'</h2><span>'+fans(a.fans)+(a.albums?' · '+a.albums+' albumów':'')+'</span></div></div>'+
    '<div class="m-acts"><button class="btn" data-xall="top">'+ic('play')+'Odtwórz</button><button class="btn ghost" data-radio="'+a.id+'">'+ic('shuffle')+'Radio</button></div>'+
    trackBlock(d.top,'top','Najpopularniejsze')+
    (d.albums.length?'<div class="sec"><h3>Albumy i single</h3></div><div class="m-hs">'+d.albums.map(albumCard).join('')+'</div>':'')+
    (d.related.length?'<div class="sec"><h3>Podobni wykonawcy</h3></div><div class="m-hs">'+d.related.map(artistCard).join('')+'</div>':'');}
  else if(p.kind==='album'&&d.album){const a=d.album;
   out+='<div class="m-hero">'+art(a,'hero sq')+'<div><small>'+E(a.type==='single'?'Singiel':'Album')+(a.year?' · '+a.year:'')+'</small><h2>'+E(a.title)+'</h2><span>'+E(a.artist)+'</span></div></div>'+
    '<div class="m-acts"><button class="btn" data-xall="alb">'+ic('play')+'Odtwórz</button></div>'+trackBlock(d.tracks,'alb','');}
  return out;}
 out+='<div class="m-search big">'+ic('search')+'<input id="mS" placeholder="Utwór, wykonawca, album…" value="'+E(M.sq)+'" autocomplete="off" enterkeyhint="search" type="search">'+(M.sq?'<button data-clears aria-label="Wyczyść">'+ic('x')+'</button>':'')+'</div>';
 out+='<div class="m-chips">'+[['all','Wszystko'],['tracks','Utwory'],['artists','Wykonawcy'],['albums','Albumy']].map(x=>'<button data-stype="'+x[0]+'" class="'+(M.stype===x[0]?'on':'')+'">'+x[1]+'</button>').join('')+'</div>';
 if(M.serr)out+='<div class="offline">'+E(M.serr)+'</div>';
 if(M.lib&&!M.lib.yt)out+='<p class="note pad">Z katalogu słuchasz fragmentów 30 s. Całe utwory: pliki wysłane botowi albo — po włączeniu — oficjalny odtwarzacz YouTube.</p>';
 if(!M.sq.trim()){
  if(!M.chart){chart();return out+'<div class="skel big"></div><div class="skel"></div>';}
  const c=M.chart;out+=trackBlock(c.tracks.slice(0,10),'ch','Na czasie')+
   (c.artists.length?'<div class="sec"><h3>Popularni wykonawcy</h3></div><div class="m-hs">'+c.artists.map(artistCard).join('')+'</div>':'')+
   (c.albums.length?'<div class="sec"><h3>Nowe albumy</h3></div><div class="m-hs">'+c.albums.map(albumCard).join('')+'</div>':'');
  return out;}
 if(M.sbusy&&!M.sres)return out+'<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
 const r=M.sres;if(!r)return out;
 const ql=M.sq.trim().toLowerCase(),mine=M.lib?M.lib.tracks.filter(t=>(t.title+' '+t.artist).toLowerCase().includes(ql)).slice(0,3):[];
 if(mine.length)out+='<div class="sec"><h3>W Twojej bibliotece</h3></div><div class="card m-list">'+mine.map((t,i)=>row(t,i,'mine')).join('')+'</div>';
 if(r.artists.length&&M.stype!=='tracks')out+=(M.stype==='artists'?'<div class="m-grid3">'+r.artists.map(artistCard).join('')+'</div>':'<div class="sec"><h3>Wykonawcy</h3></div><div class="m-hs">'+r.artists.map(artistCard).join('')+'</div>');
 if(r.tracks.length)out+=trackBlock(r.tracks,'s',M.stype==='all'?'Utwory':'');
 if(r.albums.length&&M.stype!=='tracks')out+=(M.stype==='albums'?'<div class="m-grid">'+r.albums.map(albumCard).join('')+'</div>':'<div class="sec"><h3>Albumy</h3></div><div class="m-hs">'+r.albums.map(albumCard).join('')+'</div>');
 if(!r.tracks.length&&!r.artists.length&&!r.albums.length&&!mine.length)out+='<div class="card empty m-empty">'+ic('search')+'<b>Nic nie znaleziono</b><span>Spróbuj innej pisowni albo samego wykonawcy.</span></div>';
 out+='<p class="note center">Katalog: Deezer'+(M.lib&&M.lib.yt?' · całe utwory: odtwarzacz YouTube':'')+'.</p>';
 return out;}
function bindFind(m){const q=s=>m.querySelector(s);
 const si=q('#mS');if(si){si.oninput=()=>{M.sq=si.value;search(false);};si.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();si.blur();search(true);}};}
 if(q('[data-clears]'))q('[data-clears]').onclick=()=>{M.sq='';M.sres=null;H().rerender('muzyka');};
 m.querySelectorAll('[data-stype]').forEach(b=>b.onclick=()=>{M.stype=b.dataset.stype;if(M.sq.trim())search(true);else H().rerender('muzyka');});
 m.querySelectorAll('[data-sver]').forEach(b=>b.onclick=()=>{M.sver=b.dataset.sver;H().rerender('muzyka');});
 m.querySelectorAll('[data-pid]').forEach(r=>r.onclick=e=>{if(e.target.closest('button'))return;setQueue([r.dataset.pid],0);});
 m.querySelectorAll('[data-fav]').forEach(b=>b.onclick=()=>fav(b.dataset.fav));m.querySelectorAll('[data-more]').forEach(b=>b.onclick=()=>trackMenu(b.dataset.more));
 m.querySelectorAll('[data-xplay]').forEach(r=>r.onclick=e=>{if(e.target.closest('button'))return;const g=XG[r.dataset.grp]||[];const id=g[+r.dataset.xplay];if(EXT[id])EXT[id].pv=0;setQueue(g,g.indexOf(id));});
 m.querySelectorAll('[data-xmore]').forEach(b=>b.onclick=()=>extMenu(b.dataset.xmore));
 m.querySelectorAll('[data-xall]').forEach(b=>b.onclick=()=>{const ids=XG[b.dataset.xall]||[];if(ids.length){P.shuffle=false;setQueue(ids,0);}});
 m.querySelectorAll('[data-artist]').forEach(b=>b.onclick=()=>openPage('artist',b.dataset.artist));
 m.querySelectorAll('[data-album]').forEach(b=>b.onclick=()=>openPage('album',b.dataset.album));
 m.querySelectorAll('[data-radio]').forEach(b=>b.onclick=()=>radio(b.dataset.radio));
 if(q('[data-back]'))q('[data-back]').onclick=()=>{M.page=M.pages.pop()||null;H().rerender('muzyka',true);};}

/* ---------- całe utwory: oficjalny odtwarzacz YouTube (IFrame Player API) ----------
   Zasady YouTube: odtwarzacz musi być widoczny (min. 200×200), bez wycinania samego dźwięku.
   Dlatego wideo gra w pełnym odtwarzaczu; po jego zamknięciu odtwarzanie YouTube się zatrzymuje. */
let yt=null,ytReady=null,ytVid='',ytTick=0;
const useYT=t=>t&&isExt(t.id)&&!t.pv&&M.lib&&M.lib.yt;
function loadYT(){if(ytReady)return ytReady;ytReady=new Promise((res,rej)=>{const prev=window.onYouTubeIframeAPIReady;window.onYouTubeIframeAPIReady=()=>{if(prev)prev();res();};
 const s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';s.onerror=()=>{ytReady=null;rej(new Error('Nie udało się wczytać odtwarzacza YouTube.'));};document.head.appendChild(s);});return ytReady;}
function ytBox(){let b=$('ytBox');if(!b){b=document.createElement('div');b.id='ytBox';b.className='yt-box';b.innerHTML='<div id="ytPlayer"></div>';document.body.appendChild(b);}return b;}
function placeYT(){const b=$('ytBox');if(!b)return;const v=$('fpVid');if(!v||P.engine!=='yt'){b.style.display='none';return;}const r=v.getBoundingClientRect();
 Object.assign(b.style,{display:'block',top:r.top+'px',left:r.left+'px',width:r.width+'px',height:r.height+'px'});}
window.addEventListener('resize',placeYT);
async function ytResolve(t){if(t.yt)return t.yt;const r=await api({action:'yt',id:String(t.id).slice(2),q:(t.artist+' '+t.title).trim(),dur:t.duration});t.yt=r.data.videoId;return t.yt;}
async function playYT(t){
 audio.pause();P.engine='yt';openFull();
 const vid=await ytResolve(t);if(curId()!==t.id)return;
 await loadYT();ytBox();placeYT();
 if(!yt){await new Promise(res=>{yt=new YT.Player('ytPlayer',{width:'100%',height:'100%',videoId:vid,playerVars:{playsinline:1,rel:0,autoplay:1,modestbranding:1},
   events:{onReady:()=>{res();try{yt.playVideo();}catch(e){}},onStateChange:e=>{if(e.data===1){P.playing=true;P.loadingId='';}else if(e.data===2||e.data===0)P.playing=false;if(e.data===0)next(true);mini();full();},
    onError:()=>{H().toast('Tego utworu nie da się odtworzyć na YouTube — gram fragment.');t.pv=1;if(curId()===t.id)playCur();}}});});}
 else{yt.loadVideoById(vid);}
 ytVid=vid;clearInterval(ytTick);ytTick=setInterval(()=>{if(P.engine==='yt')progress();},500);}
const eng={
 t:()=>P.engine==='yt'&&yt&&yt.getCurrentTime?yt.getCurrentTime()||0:audio.currentTime||0,
 d:()=>P.engine==='yt'&&yt&&yt.getDuration?yt.getDuration()||0:audio.duration||0,
 seek:s=>{if(P.engine==='yt'&&yt)yt.seekTo(s,true);else audio.currentTime=s;},
 paused:()=>P.engine==='yt'?!P.playing:audio.paused,
 play:()=>{if(P.engine==='yt'&&yt){if(!$('fp'))openFull();yt.playVideo();}else audio.play().catch(()=>{});},
 pause:()=>{if(P.engine==='yt'&&yt)yt.pauseVideo();else audio.pause();}};

/* ---------- widok zakładki ---------- */
function listFor(){const L=M.lib;let ids;
 if(M.view==='fav')ids=L.fav.slice();else if(M.view==='recent')ids=L.history.map(h=>h.id);else if(M.view==='pl'){const p=L.playlists.find(x=>x.id===M.pl);ids=p?p.items.slice():[];}
 else ids=L.tracks.map(t=>t.id);
 let list=ids.map(tr).filter(Boolean);const q=M.q.trim().toLowerCase();
 if(q)list=list.filter(t=>(t.title+' '+t.artist+' '+t.album).toLowerCase().includes(q));if(M.ver)list=list.filter(t=>(t.version||'original')===M.ver);
 if(M.view==='all'){if(M.sort==='title')list.sort((a,b)=>a.title.localeCompare(b.title,'pl'));else if(M.sort==='artist')list.sort((a,b)=>(a.artist||'~').localeCompare(b.artist||'~','pl')||a.title.localeCompare(b.title,'pl'));}
 return list;}
function row(t,i,ctx){const on=curId()===t.id;
 return '<div class="m-row'+(on?' on':'')+'" '+(ctx==='mine'?'data-pid="'+t.id+'"':'data-play="'+i+'"')+'>'+art(t,'sm')+'<span class="m-t"><b>'+(on&&P.playing?'<i class="eq"><i></i><i></i><i></i></i>':'')+H().esc(t.title)+'</b><small>'+H().esc(t.artist||'—')+(t.version&&t.version!=='original'?' · <em>'+VER[t.version]+'</em>':'')+'</small></span>'+
  (ctx==='edit'?'<button class="mini-b" data-mv="-1" data-id="'+t.id+'" aria-label="W górę">'+ic('up')+'</button><button class="mini-b" data-mv="1" data-id="'+t.id+'" aria-label="W dół">'+ic('down')+'</button>':
  '<span class="m-d">'+fmt(t.duration)+'</span><button class="mini-b'+(isFav(t.id)?' on':'')+'" data-fav="'+t.id+'" aria-label="Ulubione">'+ic('heart')+'</button><button class="mini-b" data-more="'+t.id+'" aria-label="Więcej">'+ic('more')+'</button>')+'</div>';}
function view(){
 const E=H().esc;
 if(!M.lib&&!M.err&&!M.loading)load();
 const sw='<div class="seg wide m-mode">'+[['lib','Moja muzyka'],['find','Szukaj']].map(x=>'<button data-mode="'+x[0]+'" class="'+(M.mode===x[0]?'on':'')+'">'+x[1]+'</button>').join('')+'</div>';
 if(M.mode==='find')return {head:'<small>Muzyka</small><div class="ph-row"><h1>'+(M.page?(M.page.kind==='artist'?'Wykonawca':'Album'):'Szukaj muzyki')+'</h1></div>'+sw,body:findView()};
 const head='<small>Muzyka</small><div class="ph-row"><h1>'+(M.view==='pl'&&M.lib?E((M.lib.playlists.find(p=>p.id===M.pl)||{}).name||'Playlista'):'Twoja muzyka')+'</h1>'+(M.view==='pl'?'<div class="nav2"><button data-mv-back class="txt">Wróć</button></div>':'')+'</div>'+(M.view==='pl'?'':sw);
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
 m.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{M.mode=b.dataset.mode;store.set('mode',M.mode);H().rerender('muzyka',true);if(M.mode==='find'){const i=document.getElementById('mS');if(i&&!M.sq)setTimeout(()=>i.focus(),50);}});
 if(M.mode==='find'){bindFind(m);return;}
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
setInterval(()=>{if(document.visibilityState==='visible'&&H()&&H().token()&&H().tab()==='muzyka'&&M.mode==='lib'&&!document.getElementById('fp'))load(true);},20000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&H()&&H().token()&&H().tab()==='muzyka')load(true);});
function reset(){Object.keys(surl).forEach(k=>delete surl[k]);audio.pause();audio.removeAttribute('src');P.ids=[];P.i=-1;M.lib=null;M.link=null;Object.keys(urls).forEach(k=>{URL.revokeObjectURL(urls[k]);delete urls[k];});mini();closeFull(false);
 try{localStorage.removeItem('szz1m.lib');localStorage.removeItem('szz1m.q');}catch(e){}caches.delete(CN).catch(()=>{});}
function boot(){if(!H().beta())return;const c=store.get('lib',null);if(c&&!M.lib){M.lib=c;restore();}}

/* ---------- demo: przykładowa biblioteka i dźwięk generowany w przeglądarce ---------- */
const DEMO_T=[['Nocna zmiana','Desk Team','original',214],['Kawa o 6:00','Lo-Fi SZZ1','original',188],['Poniedziałek (Slowed + Reverb)','Desk Team','slowed',241],['Bez nadgodzin (Remix)','DJ Grafik','remix',176],['Wolny weekend','Lo-Fi SZZ1','original',203],['Dniówka (Live)','Desk Team','live',259],['Ostatni tydzień (Sped Up)','DJ Grafik','sped up',142]];
let demoDb=null;
function demo(b){return new Promise((res,rej)=>setTimeout(()=>{
 if(!demoDb)demoDb={tracks:DEMO_T.map((x,i)=>({id:'d'+i,title:x[0],artist:x[1],album:'',version:x[2],duration:x[3],source:'telegram',cover:false,size:3e6+i*4e5,added:new Date(Date.now()-i*864e5).toISOString()})),fav:['d1','d4'],playlists:[{id:'p1',name:'Na nockę',desc:'Spokojnie, żeby nie zasnąć',items:['d0','d2','d4'],created:''}],history:[{id:'d1'},{id:'d0'}],telegram:null,bot:'szz1_muzyka_bot',usedMb:24,quotaMb:1500,yt:false};
 const d=demoDb;
 if(b.action==='lib')res(Object.assign({ok:true},JSON.parse(JSON.stringify(d))));
 else if(b.action==='audio'){const t=d.tracks.find(x=>x.id===b.id);res({ok:true,blob:tone(t?parseInt(t.id.slice(1)):0)});}
 else if(b.action==='cover')rej(new Error('brak'));
 else if(b.action==='fav'){d.fav=b.on?[b.id].concat(d.fav.filter(x=>x!==b.id)):d.fav.filter(x=>x!==b.id);res({ok:true,fav:d.fav});}
 else if(['search','chart','artist','album','radio'].includes(b.action))res({ok:true,data:demoCat(b)});
 else if(b.action==='link')res({ok:true,code:'482913',bot:'szz1_muzyka_bot'});
 else if(b.action==='pl'){let p=d.playlists.find(x=>x.id===b.id);if(b.op==='create'){p={id:'p'+Date.now(),name:b.name,desc:b.desc||'',items:b.track?[b.track]:[]};d.playlists.push(p);res({ok:true,playlist:p,playlists:d.playlists});return;}
  if(b.op==='add'&&p&&!p.items.includes(b.track))p.items.push(b.track);if(b.op==='remove'&&p)p.items=p.items.filter(x=>x!==b.track);if(b.op==='rename'&&p){p.name=b.name;p.desc=b.desc;}if(b.op==='delete')d.playlists=d.playlists.filter(x=>x!==p);if(b.op==='order'&&p)p.items=b.items;res({ok:true,playlists:d.playlists});}
 else if(b.action==='del'){d.tracks=d.tracks.filter(x=>x.id!==b.id);res({ok:true});}
 else res({ok:true});},250));}
function demoCat(b){const A=[{id:1,name:'Lo-Fi SZZ1',pic:'',fans:12000,albums:3},{id:2,name:'DJ Grafik',pic:'',fans:340000,albums:7},{id:3,name:'Desk Team',pic:'',fans:2100000,albums:12}];
 const mk=(i,t,a,v)=>({id:'dz'+(900+i),title:t,artist:A[a].name,artistId:A[a].id,album:'Nocne biuro',albumId:7,cover:'',coverXl:'',duration:30,preview:URL.createObjectURL(tone(i)),link:'',version:v,explicit:i%5===0});
 const T=[mk(1,'Kod do szafki',0,'original'),mk(2,'Kod do szafki (Slowed)',0,'slowed'),mk(3,'Kod do szafki (Remix)',1,'remix'),mk(4,'Grafik na grudzień',2,'original'),mk(5,'Przerwa o 3:00 (Live)',2,'live'),mk(6,'Ostatnia nocka (Sped Up)',1,'sped up')];
 const AL=[{id:7,title:'Nocne biuro',artist:'Desk Team',cover:'',coverXl:'',year:'2026',type:'album'},{id:8,title:'Dniówka EP',artist:'DJ Grafik',cover:'',coverXl:'',year:'2025',type:'ep'}];
 if(b.action==='artist')return {artist:A.find(a=>a.id==b.id)||A[0],top:T.slice(0,5),albums:AL,related:A};
 if(b.action==='album')return {album:AL[0],tracks:T};if(b.action==='radio')return {tracks:T};
 return {tracks:T,artists:A,albums:AL};}

function tone(n){const sr=22050,sec=12,len=sr*sec,buf=new ArrayBuffer(44+len*2),v=new DataView(buf),w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i));};
 w(0,'RIFF');v.setUint32(4,36+len*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,len*2,true);
 const base=[220,247,262,294,330,349,392][n%7],ch=[1,1.25,1.5];
 for(let i=0;i<len;i++){const t=i/sr,beat=(t*2)%1,env=Math.exp(-beat*3)*.5+.15,fade=Math.min(1,t*2,(sec-t)*2);let s=0;ch.forEach((r,k)=>{s+=Math.sin(2*Math.PI*base*r*(1+((Math.floor(t/1.5)%4)===2?.125:0))*t)*(k?0.18:0.3);});v.setInt16(44+i*2,Math.max(-1,Math.min(1,s*env*fade))*30000,true);}
 return new Blob([buf],{type:'audio/wav'});}

window.SZZ1M={view,bind,enter,reset,boot,mini,refresh};
// app.js startuje przed tym plikiem — dociągamy stan, jeśli ktoś jest już zalogowany
if(window.SZZ1&&window.SZZ1.token()&&window.SZZ1.beta()){boot();window.SZZ1.rerender('muzyka',true);}
})();
