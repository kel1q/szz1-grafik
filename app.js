(function(){
'use strict';
const CFG=window.SZZ1_CONFIG||{};
const DEMO=!CFG.API_URL||/[?&]demo\b/.test(location.search);
const VERSION='2.1.0';
const $=id=>document.getElementById(id);
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={get(k,d){try{const v=localStorage.getItem('szz1.'+k);return v==null?d:JSON.parse(v);}catch(e){return d;}},
 set(k,v){try{localStorage.setItem('szz1.'+k,JSON.stringify(v));return true;}catch(e){return false;}},
 del(k){try{localStorage.removeItem('szz1.'+k);}catch(e){}}};

/* ---------- shift codes (same rules as the hub) ---------- */
const DESC={I:'Dniówka',II:'Nocka',UW:'Urlop wypoczynkowy',UZ:'Urlop na żądanie',L4:'Chorobowe',UO:'Opiekuńczy',SW:'Siła wyższa',KREW:'Dawstwo krwi',UU:'Urlop urodzinowy',MP:'Badania medycyny pracy',W:'Wolne',WYJ:'Wyjazd'};
function code(raw){const s=String(raw||'').trim();if(!s)return null;const u=s.toUpperCase().replace(/\s+/g,' ');
 if(u==='I'||u==='I 100%')return {k:'I',work:1,ot:u!=='I',label:u==='I'?'I':'I+',desc:u==='I'?'Dniówka':'Dniówka · nadgodziny'};
 if(u==='II'||u==='II 100%')return {k:'II',work:1,ot:u!=='II',label:u==='II'?'II':'II+',desc:u==='II'?'Nocka':'Nocka · nadgodziny'};
 if(DESC[u]&&u!=='W')return {k:u,label:u,desc:DESC[u],abs:1};
 if(u==='W'||u==='WOLNE')return {k:'W',label:'W',desc:'Wolne',off:1};
 if(/^WYJAZD/.test(u))return {k:'WYJ',label:'WYJ',desc:'Wyjazd'};
 return {k:'X',label:s.slice(0,5),desc:s};}
const hue=s=>{let h=0;for(const ch of String(s))h=(h*37+ch.charCodeAt(0))%360;return h;};
const ini=n=>String(n||'').split(/[\s._-]+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase()||'?';
const DOW=['Nd','Pn','Wt','Śr','Cz','Pt','So'],DOWL=['niedziela','poniedziałek','wtorek','środa','czwartek','piątek','sobota'];
const MON=['stycznia','lutego','marca','kwietnia','maja','czerwca','lipca','sierpnia','września','października','listopada','grudnia'];
const pad=n=>String(n).padStart(2,'0');
const isoOf=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const dOf=iso=>{const m=String(iso).split('-');return new Date(+m[0],+m[1]-1,+m[2],12);};
const todayIso=()=>isoOf(new Date());
const keyOf=iso=>String(iso).slice(0,7);
const plLong=iso=>{const d=dOf(iso);return DOWL[d.getDay()]+', '+d.getDate()+' '+MON[d.getMonth()];};
const timeOf=t=>{const d=new Date(t);return isNaN(d)?'':pad(d.getHours())+':'+pad(d.getMinutes());};

/* ---------- state ---------- */
const S={token:store.get('token',''),login:store.get('login',''),me:store.get('me',''),avatar:store.get('avatar',''),avatars:store.get('avatars',{}),
 months:store.get('months',{}),key:'',tab:'dzis',busy:false,offline:false,syncedAt:store.get('syncedAt',''),game:store.get('game',false)};
// the person the phone shows first: the hub setting, or a local choice when the hub has none yet
const myName=()=>S.me||store.get('localMe','');

/* ---------- API ---------- */
function api(body){
 if(DEMO)return demoApi(body);
 return fetch(CFG.API_URL,{method:'POST',body:JSON.stringify(body),redirect:'follow',cache:'no-store'})
  .then(r=>{if(!r.ok)throw new Error('Serwer odpowiedział '+r.status+'.');return r.json();})
  .then(j=>{if(!j||!j.ok){const m=(j&&j.error)||'Nieznany błąd.';if(/^AUTH:/.test(m)){logout(true);throw new Error('Sesja wygasła — zaloguj się ponownie.');}throw new Error(m);}return j;});
}
const netErr=e=>/Failed to fetch|NetworkError|Load failed|network/i.test(String(e&&e.message||e));
const ICON={
 dzis:'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M2.5 12h2M19.5 12h2M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
 miesiac:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
 zespol:'<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17.5" cy="9" r="2.6"/><path d="M16.5 14.2c2.6.2 4.5 2.6 4.5 5.8"/>',
 gra:'<rect x="2.5" y="7" width="19" height="11" rx="4"/><path d="M8 10.5v4M6 12.5h4M15.5 11.5h.01M18 13.8h.01"/>',
 konto:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>',
 ref:'<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
 prev:'<path d="M15 5l-7 7 7 7"/>',next:'<path d="M9 5l7 7-7 7"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',
 list:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 12.5l2.7 2.7L16 9.5"/>',
 chart:'<path d="M5 20v-7M12 20V5M19 20v-10"/>',off:'<path d="M3 3l18 18M8.5 15.5a5 5 0 0 1 7 0M5 12a10 10 0 0 1 4-2.4M14.5 9.4A10 10 0 0 1 19 12M12 19h.01"/>'};
const ic=k=>'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">'+ICON[k]+'</svg>';
// krótkie etykiety do wąskich komórek tabeli zespołu
const TINY={KREW:'KR',WYJ:'WY'};
const tiny=c=>TINY[c.k]||(c.k==='X'?c.label.slice(0,2):c.label);
const pill=c=>'<span class="pill k-'+c.k+'">'+esc(c.label)+'</span>';

/* ---------- login ---------- */
function drawLogin(msg){
 setTheme();document.querySelector('.update')?.remove();
 $('app').innerHTML='<div class="login"><div><svg class="login-ico" viewBox="0 0 60 60" aria-hidden="true"><rect x="4" y="10" width="52" height="46" rx="6" fill="#fff"/><path d="M4 16a6 6 0 0 1 6-6h40a6 6 0 0 1 6 6v9H4z" fill="#FFB511"/><rect x="16" y="3" width="6" height="14" rx="3" fill="#fff"/><rect x="38" y="3" width="6" height="14" rx="3" fill="#fff"/><g fill="#C9CDE0"><rect x="12" y="32" width="8" height="7" rx="2"/><rect x="26" y="32" width="8" height="7" rx="2"/><rect x="12" y="43" width="8" height="7" rx="2"/><rect x="26" y="43" width="8" height="7" rx="2"/></g><rect x="40" y="32" width="8" height="7" rx="2" fill="#2175D9"/></svg>'+
  '<h1>Grafik zespołu<span>SZZ1 · Desk Team</span></h1><p>Twoje zmiany i kto jest dziś w biurze.</p></div>'+
  '<form id="lf" autocomplete="on"><label class="fld"><span>Login (taki jak w hubie)</span><input id="lLogin" name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="next" value="'+esc(S.login)+'" required></label>'+
  '<label class="fld"><span>Hasło</span><span class="pw"><input id="lPw" name="password" type="password" autocomplete="current-password" enterkeyhint="go" required><button type="button" id="lEye">pokaż</button></span></label>'+
  '<button class="btn gold" id="lBtn" type="submit">Zaloguj się</button><div class="err" id="lErr" role="alert">'+esc(msg||'')+'</div>'+
  '<div class="login-foot">Hasło ustawiasz w hubie: <b>Moje konto → Hasło do aplikacji na telefon</b>.'+(DEMO?'<br><b>Tryb demo</b> — wpisz cokolwiek.':'')+'</div></form></div>';
 $('lEye').onclick=()=>{const p=$('lPw');p.type=p.type==='password'?'text':'password';$('lEye').textContent=p.type==='password'?'pokaż':'ukryj';};
 $('lf').onsubmit=e=>{e.preventDefault();const login=$('lLogin').value.trim().toLowerCase(),pw=$('lPw').value;if(!login||!pw)return;
  const b=$('lBtn');b.disabled=true;b.innerHTML='<span class="spin"></span>Loguję…';$('lErr').textContent='';
  api({action:'login',login:login,password:pw}).then(r=>{if(r.login!==S.login)store.del('localMe'); // inna osoba na tym telefonie wybiera siebie od nowa
   S.token=r.token;S.login=r.login;S.me=r.grafikName||'';S.game=r.game===true;store.set('token',S.token);store.set('login',S.login);store.set('me',S.me);store.set('game',S.game);
   if(navigator.vibrate)navigator.vibrate(10);start();})
   .catch(err=>{if(!$('lBtn'))return;b.disabled=false;b.textContent='Zaloguj się';$('lErr').textContent=netErr(err)?'Brak internetu albo serwer nie odpowiada.':err.message;});};
}
function logout(expired){closeGame();closeSheet();['token','me','avatar','avatars','months','syncedAt','game'].forEach(store.del);Object.assign(S,{token:'',me:'',avatar:'',avatars:{},months:{},syncedAt:'',game:false});drawLogin(expired?'Sesja wygasła — zaloguj się ponownie.':'');}

/* ---------- data ---------- */
function load(key,quiet){
 const known=S.months[key||S.key||''];
 if(!quiet){S.busy=true;spinRefresh(true);}
 return api({action:'schedule',token:S.token,month:key||'',hash:known&&known.hash||''}).then(r=>{
  const d=r.data||{};let data;
  if(d.same&&S.months[d.key])data=S.months[d.key];else{data=d;S.months[d.key]=data;}
  S.key=data.key;S.me=r.me||S.me;if(typeof r.game==='boolean'&&r.game!==S.game){S.game=r.game;store.set('game',S.game);drawTabs();if(!S.game&&S.tab==='gra')S.tab='dzis';}if(r.avatar!==undefined)S.avatar=r.avatar||'';if(r.avatars)S.avatars=r.avatars;
  S.offline=false;S.syncedAt=new Date().toISOString();
  // keep at most 4 months on the phone
  const ks=Object.keys(S.months).sort();while(ks.length>4){delete S.months[ks.shift()];}
  store.set('months',S.months);store.set('me',S.me);store.set('avatar',S.avatar);store.set('avatars',S.avatars);store.set('syncedAt',S.syncedAt);
  S.busy=false;spinRefresh(false);render();
 }).catch(e=>{S.busy=false;spinRefresh(false);if(!S.token)return;
  if(netErr(e)){S.offline=true;render();if(!quiet)toast('Brak internetu — pokazuję ostatni zapisany grafik.');}
  else{toast(e.message);render();}});
}
const cur=()=>S.months[S.key]||null;
function dayRow(data,iso){return data&&data.days.find(d=>d.date===iso)||null;}
function findDay(iso){const d=S.months[keyOf(iso)];return d?dayRow(d,iso):null;}
function myIdx(data){const n=myName();return data?data.people.findIndex(p=>p.name===n):-1;}
function myCode(iso){const d=S.months[keyOf(iso)];if(!d)return undefined;const i=myIdx(d),r=dayRow(d,iso);if(i<0||!r)return undefined;return code(r.codes[i]);}

/* ---------- powłoka ---------- */
const TABS_ALL=[['dzis','Dziś'],['miesiac','Mój plan'],['zespol','Zespół'],['gra','Gra'],['konto','Konto']];
const tabsNow=()=>TABS_ALL.filter(t=>t[0]!=='gra'||S.game);
function avaHtml(name){const u=S.avatars[name]||(name===myName()&&S.avatar)||'';
 return u?'<span class="ava" style="background-image:url('+u+')"></span>':'<span class="ava" style="background:hsl('+hue(name)+' 42% 38%)">'+esc(ini(name))+'</span>';}
let started=false,lastTab='';
function start(){
 setTheme();lastTab='';
 $('app').innerHTML='<header class="top"><button class="tt" id="tHome"><h2 id="tTitle"></h2><small id="tSub"></small></button>'+
  '<button class="ibtn" id="tRef" aria-label="Odśwież">'+ic('ref')+'</button><button class="me-ava" id="tMe" aria-label="Konto"></button></header>'+
  '<main id="main"></main><nav class="tabs" id="tabsNav" aria-label="Menu"></nav>';
 drawTabs();
 $('tRef').onclick=()=>load(S.key);$('tHome').onclick=home;$('tMe').onclick=()=>go('konto');
 S.tab='dzis';history.replaceState(null,'','#dzis');
 const k=keyOf(todayIso());S.key=S.months[k]?k:(Object.keys(S.months).sort().pop()||'');
 render();load(k);
 if(!started){started=true;let day=todayIso();setInterval(()=>{if(S.token&&day!==todayIso()){day=todayIso();render();}},60000);}
}
function drawTabs(){const n=$('tabsNav');if(!n)return;
 n.innerHTML=tabsNow().map(t=>'<button class="tab" data-tab="'+t[0]+'">'+ic(t[0])+'<span>'+t[1]+'</span></button>').join('');
 n.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{if(navigator.vibrate)navigator.vibrate(5);go(b.dataset.tab);});markTab();}
function markTab(){document.querySelectorAll('.tab').forEach(b=>{const on=b.dataset.tab===S.tab;b.classList.toggle('on',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});}
function home(){const k=keyOf(todayIso());closeSheet();S.tab='dzis';if(S.months[k])S.key=k;history.replaceState(null,'','#dzis');render();window.scrollTo(0,0);}
function go(t){if(t==='dzis'){home();return;}if(S.tab===t){window.scrollTo({top:0,behavior:'smooth'});return;}closeSheet();S.tab=t;history.replaceState(null,'','#'+t);window.scrollTo(0,0);render();}
window.addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(S.token&&tabsNow().some(t=>t[0]===h)&&h!==S.tab){S.tab=h;render();}});
function spinRefresh(on){const b=$('tRef');if(b)b.classList.toggle('spinning',!!on);}
function render(){
 const m=$('main');if(!m)return;
 if(S.tab==='gra'&&!S.game)S.tab='dzis';
 markTab();
 const me=myName(),mb=$('tMe'),u=S.avatar||S.avatars[me];mb.style.backgroundImage=u?'url('+u+')':'';mb.textContent=u?'':ini(me||S.login);
 $('tTitle').textContent={dzis:'SZZ1 · Grafik',miesiac:'Mój plan',zespol:'Grafik zespołu',gra:'Gra',konto:'Konto'}[S.tab];
 $('tSub').textContent=S.offline?'offline · dane z '+timeOf(S.syncedAt):(DEMO?'tryb demo':S.syncedAt?'zaktualizowano '+timeOf(S.syncedAt):'pobieram grafik…');
 // odświeżenie w tle nie może skasować tekstu, który ktoś właśnie wpisuje
 const same=lastTab===S.tab,keep=same?['tkIn','tkTm'].map(id=>[id,$(id)&&$('main').contains($(id))?$(id).value:'']):[],foc=same&&document.activeElement&&$('main').contains(document.activeElement)?document.activeElement.id:'';
 const v=({dzis:vToday,miesiac:vMonth,zespol:vTeam,gra:vGame,konto:vAccount}[S.tab])();
 m.innerHTML=(v.band?'<div class="band">'+v.band+'</div>':'')+'<div class="body'+(same?'':' enter')+'">'+(S.offline?'<div class="offline">'+ic('off')+'<span>Brak internetu. Grafik zapisany o '+esc(timeOf(S.syncedAt))+'.</span></div>':'')+v.body+'</div>';
 keep.forEach(x=>{const e=$(x[0]);if(e&&x[1])e.value=x[1];});
 bind(!same);if(foc&&$(foc))$(foc).focus({preventScroll:true});
 lastTab=S.tab;
}
const skel='<div class="skel big"></div><div class="skel"></div><div class="skel"></div>';
function hello(){const h=new Date().getHours(),me=myName();return (h<5?'Dobry wieczór':h<18?'Dzień dobry':'Dobry wieczór')+(me?', '+me:'');}
/* rysunki na karcie zmiany — płaskie, w kolorach marki */
function illu(c){const k=c?c.k:'X',s=b=>'<svg viewBox="0 0 92 92" aria-hidden="true">'+b+'</svg>';
 if(k==='I')return s('<g stroke="#FFB511" stroke-width="5" stroke-linecap="round">'+Array.from({length:8},(_,i)=>{const a=i*Math.PI/4;return '<path d="M'+(46+Math.cos(a)*31).toFixed(1)+' '+(46+Math.sin(a)*31).toFixed(1)+'L'+(46+Math.cos(a)*41).toFixed(1)+' '+(46+Math.sin(a)*41).toFixed(1)+'"/>';}).join('')+'</g><circle cx="46" cy="46" r="21" fill="#FFB511"/>');
 if(k==='II')return s('<path d="M58 14a34 34 0 1 0 20 46A30 30 0 0 1 58 14z" fill="#FFB511"/><g fill="#fff"><circle cx="72" cy="22" r="3"/><circle cx="82" cy="40" r="2"/><circle cx="16" cy="18" r="2"/></g>');
 if(k==='W')return s('<path d="M18 38h46v18a18 18 0 0 1-18 18H36a18 18 0 0 1-18-18z" fill="#2175D9"/><path d="M64 44h5a9 9 0 0 1 0 18h-6" fill="none" stroke="#2175D9" stroke-width="5"/><path d="M32 16c-5 6 5 9 0 15M47 16c-5 6 5 9 0 15" fill="none" stroke="#6BA5B4" stroke-width="4" stroke-linecap="round"/><path d="M14 81h54" stroke="#FFB511" stroke-width="5" stroke-linecap="round"/>');
 if(k==='L4'||k==='KREW'||k==='MP')return s('<rect x="20" y="20" width="52" height="52" rx="8" fill="#fff"/><path d="M46 32v28M32 46h28" stroke="#E74536" stroke-width="9" stroke-linecap="round"/>');
 if(k==='X')return s('<rect x="18" y="20" width="56" height="54" rx="6" fill="#C9CDE0"/><path d="M18 26a6 6 0 0 1 6-6h44a6 6 0 0 1 6 6v10H18z" fill="#636983"/>');
 return s('<path d="M12 46a34 34 0 0 1 68 0z" fill="#fff"/><path d="M34 46a12 34 0 0 1 24 0z" fill="#0F1941" opacity=".16"/><path d="M46 44v30a7 7 0 0 1-14 0" fill="none" stroke="#0F1941" stroke-width="5" stroke-linecap="round"/>');}
/* Hours: one shift = 10 h, monthly norm 160 h (config.js can change it).
   Counted: every day with a code except W (wolne), UO and unknown text. „I 100%” / „II 100%” = extra hours on top. */
const NORM=()=>Number(CFG.NORM_HOURS)||160;
function monthStats(data,i){const H=data.shiftHours||10,o={shifts:0,ot:0,paid:0,uo:0,off:0,done:0};const t=todayIso();
 data.days.forEach(r=>{const x=code(r.codes[i]);if(!x)return;
  if(x.work){if(x.ot)o.ot++;else{o.shifts++;if(r.date<=t)o.done++;}}
  else if(x.off)o.off++;else if(x.k==='UO')o.uo++;else if(x.k!=='X')o.paid++;});
 o.hours=(o.shifts+o.paid)*H;o.otHours=o.ot*H;o.norm=NORM();return o;}
const word=c=>!c?'brak wpisu':c.work?(c.k==='I'?'dniówka':'nocka'):c.off?'wolne':c.desc.toLowerCase();
const shortD=iso=>{const d=dOf(iso);return DOW[d.getDay()].toLowerCase()+' '+d.getDate()+'.'+pad(d.getMonth()+1);};

/* ---------- v2.0 · MOJE ZADANIA I NOTATKI (jak w PlanerShift) ----------
   Tylko na tym telefonie (localStorage), osobno dla każdego LOGINU — nie dla osoby wybranej w grafiku.
   Zmiana „Ty w grafiku” w hubie zmienia tylko grafik, notatki zostają przy Twoim loginie i nikt inny ich nie zobaczy.
   Nic z tego nie jest wysyłane na serwer. Format: {"2026-12-18": {n: "notatka", t: [{id, x: "tekst", h: "07:30", d: true}]}} */
const nKey=()=>'notes.'+String(S.login||'').toLowerCase();
function notesAll(){return S.login?store.get(nKey(),{}):{};}
function notesDay(iso){const d=notesAll()[iso];return {n:(d&&d.n)||'',t:(d&&Array.isArray(d.t))?d.t:[]};}
function notesSave(iso,d){if(!S.login)return;const all=notesAll();if(!d.n&&!d.t.length)delete all[iso];else all[iso]={n:d.n,t:d.t};
 if(!store.set(nKey(),all))toast('Brak miejsca na telefonie — notatka nie została zapisana.');}
function notesCount(iso){const d=notesAll()[iso];return d?(d.t||[]).filter(x=>!x.d).length+(d.n?1:0):0;}
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function todoHtml(list){return '<ul class="todo">'+list.slice().sort((a,b)=>((a.d?1:0)-(b.d?1:0))||String(a.h||'99').localeCompare(String(b.h||'99'))).map(x=>'<li class="'+(x.d?'done':'')+'"><label><input type="checkbox" data-tk="'+esc(x.id)+'"'+(x.d?' checked':'')+'><span class="tx">'+esc(x.x)+(x.h?'<small>'+esc(x.h)+'</small>':'')+'</span></label><button class="del" data-td="'+esc(x.id)+'" aria-label="Usuń zadanie">'+ic('x')+'</button></li>').join('')+'</ul>';}
const addRow=ph=>'<div class="addrow"><input id="tkIn" placeholder="'+ph+'" aria-label="Nowe zadanie" maxlength="160" enterkeyhint="done" autocomplete="off"><input id="tkTm" type="time" aria-label="Godzina, jeśli chcesz"><button id="tkAdd" type="button">Dodaj</button></div>';
function todoCard(iso){const d=notesDay(iso),left=d.t.filter(x=>!x.d).length;
 return '<div class="card" id="todoCard"><div class="ch">'+ic('list')+'<h3>Zadania</h3><small>'+(left?'do zrobienia: '+left:'')+'</small></div>'+(d.t.length?todoHtml(d.t):'<p class="muted">Nic na ten dzień.</p>')+addRow('Dodaj zadanie')+'</div>';}
function bindTasks(root,iso,after){
 const save=d=>{notesSave(iso,d);after();},q=s=>root.querySelector(s);
 const add=()=>{const i=q('#tkIn'),x=i.value.trim();if(!x){i.focus();return;}const d=notesDay(iso);d.t.push({id:uid(),x:x,h:q('#tkTm').value||''});i.value='';q('#tkTm').value='';save(d);};
 if(q('#tkAdd'))q('#tkAdd').onclick=add;if(q('#tkIn'))q('#tkIn').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();add();}};
 root.querySelectorAll('[data-tk]').forEach(c=>c.onchange=()=>{const d=notesDay(iso),x=d.t.find(y=>y.id===c.dataset.tk);if(x){x.d=c.checked;save(d);}});
 root.querySelectorAll('[data-td]').forEach(c=>c.onclick=()=>{const d=notesDay(iso);d.t=d.t.filter(y=>y.id!==c.dataset.td);save(d);});
}
function bindNote(n,iso){let tm=0;const key=nKey(),put=()=>{clearTimeout(tm);if(nKey()!==key)return;const d=notesDay(iso),v=n.value.trim();if(d.n!==v){d.n=v;notesSave(iso,d);}};
 n.oninput=()=>{clearTimeout(tm);tm=setTimeout(put,400);};n.onblur=put;return put;}

/* ---------- komórka dnia ---------- */
function dayCell(iso,c,o){const d=dOf(iso),dw=d.getDay(),t=todayIso();
 return '<button class="cd k-'+(c?c.k:'X')+(o&&o.tall?' tall':'')+(dw===0||dw===6?' we':'')+(iso===t?' today':'')+'" data-day="'+iso+'" aria-label="'+esc(plLong(iso)+', '+word(c))+'">'+(o&&o.tall?'<small>'+(iso===t?'dziś':DOW[dw])+'</small>':'')+'<span class="n">'+d.getDate()+'</span>'+(c&&c.k!=='W'?'<span class="c">'+esc(c.label)+'</span>':'')+(notesCount(iso)?'<i class="nt"></i>':'')+'</button>';}

/* ---------- Dziś ---------- */
function vToday(){
 const t=todayIso(),data=S.months[keyOf(t)],band='<small>'+esc(plLong(t))+'</small><h1>'+esc(hello())+'</h1>';
 if(!data)return {band,body:(S.busy||!S.syncedAt?skel:'<div class="card empty">Brak grafiku na ten miesiąc.</div>')+todayTodo()};
 const i=myIdx(data);let out='';
 if(i<0){out+='<div class="card"><h3>Kim jesteś w grafiku?</h3><p class="how">Wybierz siebie poniżej albo w hubie: <b>Moje konto → Ty w grafiku zespołu</b>.</p><div class="pick">'+data.people.map(p=>'<button class="pp" data-me="'+esc(p.name)+'">'+avaHtml(p.name)+esc(p.name)+'</button>').join('')+'</div></div>';}
 else{
  const c=myCode(t),k=c?c.k:'X',big=c?(c.work?(c.k==='I'?'Dniówka':'Nocka'):c.desc):'Brak wpisu';
  const at=n=>{const d=new Date();d.setDate(d.getDate()+n);return isoOf(d);};
  let off='',work='';for(let n=1;n<40&&(!off||!work);n++){const iso=at(n),x=myCode(iso);if(x===undefined)break;if(!off&&x&&!x.work)off=n===1?'jutro':shortD(iso);if(!work&&x&&x.work)work=(n===1?'jutro':shortD(iso))+', '+(x.k==='I'?'dniówka':'nocka');}
  const ct=myCode(at(1)),next=['<span>Jutro<b>'+esc(word(ct))+'</b></span>'];
  if(c&&c.work&&off&&off!=='jutro')next.push('<span>Najbliższe wolne<b>'+esc(off)+'</b></span>');
  if(!(c&&c.work)&&work&&!/^jutro/.test(work))next.push('<span>Najbliższa zmiana<b>'+esc(work)+'</b></span>');
  out+='<section class="hero k-'+k+'"><div><div class="lbl">Dziś</div><div class="big'+(big.length>9?' long':'')+'">'+esc(big)+'</div><div class="sub">'+(c&&c.ot?'Nadgodziny (100%)':c&&c.work?'Twoja zmiana, '+(data.shiftHours||10)+' h':c&&c.off?'Odpocznij.':c?'Dzień nieobecności':'W grafiku nic nie ma')+'</div></div><div class="illu">'+illu(c)+'</div><div class="next">'+next.join('')+'</div></section>';
  let w='';for(let n=0;n<14;n++)w+=dayCell(at(n),myCode(at(n)),{tall:1});
  out+='<div class="card"><div class="ch">'+ic('miesiac')+'<h3>Najbliższe 14 dni</h3></div><div class="cal">'+w+'</div></div>';
 }
 out+=todayTodo();
 out+='<h3 class="sec">Dziś w biurze</h3>'+whoHtml(dayRow(data,t),data);
 if(i>=0){const M=monthStats(data,i),C=2*Math.PI*46,pct=Math.min(1,M.hours/M.norm),off=(C*(1-pct)).toFixed(1);
  out+='<div class="card" style="margin-top:12px"><div class="ch">'+ic('chart')+'<h3>'+esc(String(data.label||'').split(' ')[0].replace(/^./,x=>x.toUpperCase()))+' w liczbach</h3><small>norma '+M.norm+' h</small></div><div class="stats"><div class="ring"><svg viewBox="0 0 104 104"><circle class="bgc" cx="52" cy="52" r="46"/><circle class="fg" id="ringFg" cx="52" cy="52" r="46" stroke-dasharray="'+C.toFixed(1)+'" stroke-dashoffset="'+(lastTab==='dzis'?off:C.toFixed(1))+'" data-off="'+off+'"/></svg><div><b>'+M.hours+' h</b>z '+M.norm+' h</div></div>'+
   '<div class="mini"><div>Zmiany<b>'+M.shifts+'</b></div><div>Nadgodziny<b>'+(M.otHours?'+'+M.otHours+' h':'0')+'</b></div><div>Urlop, L4 itd.<b>'+M.paid+'</b></div>'+(M.uo?'<div>UO (bez godzin)<b>'+M.uo+'</b></div>':'')+'</div></div></div>';}
 return {band,body:out};
}
function todayTodo(){const t=todayIso(),d=notesDay(t);let up='';for(let n=1;n<=7;n++){const x=new Date();x.setDate(x.getDate()+n);const iso=isoOf(x),c=notesCount(iso);if(c)up+='<button class="pp txt" data-day="'+iso+'">'+esc(shortD(iso))+' · '+c+'</button>';}
 return '<div class="card"><div class="ch">'+ic('list')+'<h3>Moje zadania na dziś</h3></div>'+(d.t.length?todoHtml(d.t):'<p class="muted">Brak zadań na dziś.</p>')+(d.n?'<div class="saved">'+esc(d.n)+'</div>':'')+addRow('Dodaj zadanie na dziś')+(up?'<p class="note">Zaplanowane w tym tygodniu:</p><div class="absent">'+up+'</div>':'')+'</div>';}
function whoHtml(r,data){
 if(!r)return '<div class="card muted">Brak wiersza dla tego dnia w grafiku.</div>';
 const me=myName(),g={I:[],II:[],abs:[]};
 data.people.forEach((p,i)=>{const c=code(r.codes[i]);if(!c)return;if(c.work)g[c.k].push([p.name,c]);else if(!c.off)g.abs.push([p.name,c]);});
 const tile=(k,name,a)=>'<div class="card who k-'+k+'"><div class="wh">'+name+'<b>'+a.length+'</b></div>'+(a.length?'<ul>'+a.map(x=>'<li class="'+(x[0]===me?'me':'')+'">'+avaHtml(x[0])+'<span>'+esc(x[0])+(x[0]===me?' (Ty)':'')+(x[1].ot?' +':'')+'</span></li>').join('')+'</ul>':'<p class="muted" style="margin-top:10px">nikt</p>')+'</div>';
 return '<div class="duo">'+tile('I','Dniówka',g.I)+tile('II','Nocka',g.II)+'</div>'+
  (g.abs.length?'<div class="absent">'+g.abs.map(x=>'<span class="pp'+(x[0]===me?' me':'')+'">'+avaHtml(x[0])+esc(x[0])+pill(x[1])+'</span>').join('')+'</div>':'');
}

/* ---------- Mój plan ---------- */
function monthBar(){const data=cur(),ms=(data&&data.months)||[],i=ms.findIndex(m=>m.key===S.key);
 return '<div class="bar"><button data-mo="-1"'+(i>0?'':' disabled')+' aria-label="Poprzedni miesiąc">'+ic('prev')+'</button><b>'+esc(data?data.label:'…')+'</b><button data-mo="1"'+(i>=0&&i<ms.length-1?'':' disabled')+' aria-label="Następny miesiąc">'+ic('next')+'</button></div>';}
const ORD=Object.keys(DESC),sorted=u=>Object.values(u).sort((a,b)=>(ORD.indexOf(a.k)+1||99)-(ORD.indexOf(b.k)+1||99));
const codeName=c=>c.k==='I'?'Dniówka':c.k==='II'?'Nocka':c.desc;
function vMonth(){
 const data=cur(),band=monthBar();if(!data)return {band,body:skel};
 const i=myIdx(data);
 if(i<0)return {band,body:'<div class="card how">Wybierz siebie w zakładce <b>Dziś</b> albo w hubie (Moje konto → Ty w grafiku).</div>'};
 const [y,mo]=data.key.split('-').map(Number),first=new Date(y,mo-1,1),days=new Date(y,mo,0).getDate(),lead=(first.getDay()+6)%7;
 let g=['Pn','Wt','Śr','Cz','Pt','So','Nd'].map(d=>'<div class="dn">'+d+'</div>').join('')+'<span></span>'.repeat(lead);
 const used={},M=monthStats(data,i);let ot=0,nt=0;
 for(let d=1;d<=days;d++){const iso=data.key+'-'+pad(d),r=dayRow(data,iso),c=r?code(r.codes[i]):null;if(c){used[c.k]=c;if(c.ot)ot=1;}if(notesCount(iso))nt=1;g+=dayCell(iso,c);}
 return {band:band+'<div class="msum"><div><b>'+M.hours+' h</b><span>z '+M.norm+' h</span></div><div><b>'+M.shifts+'</b><span>zmian</span></div><div><b>'+(M.otHours?'+'+M.otHours+' h':'0')+'</b><span>nadgodziny</span></div></div>',
  body:'<div class="card"><div class="cal">'+g+'</div><div class="legend">'+sorted(used).map(c=>'<span class="k-'+c.k+'"><i></i>'+esc(codeName(c))+'</span>').join('')+(ot?'<span>+ nadgodziny</span>':'')+(nt?'<span><i class="nt"></i>zadania lub notatka</span>':'')+'</div></div>'+
  '<p class="note center">Dotknij dnia, żeby dodać zadanie lub notatkę i zobaczyć, kto wtedy pracuje.</p>'};
}

/* ---------- Zespół: wszyscy i cały miesiąc, bez przewijania w bok (powyżej 16 osób tabela przewija się w poziomie) ---------- */
function vTeam(){
 const data=cur(),band=monthBar();if(!data)return {band,body:skel};
 const me=myName(),t=todayIso(),n=data.people.length,many=n>16,wide=n<=3,used={};
 const head='<div class="tr hd"><div class="th">Dzień</div>'+data.people.map(p=>'<div class="th'+(p.name===me?' me':'')+'">'+avaHtml(p.name)+'<span class="nm">'+esc(p.name)+'</span></div>').join('')+'<div class="th">I/II</div></div>';
 const rows=data.days.map(r=>{const d=dOf(r.date),dw=d.getDay();
  return '<button class="tr'+(dw===0||dw===6?' we':'')+(dw===1?' mon':'')+(r.date===t?' now':'')+'" data-day="'+r.date+'"'+(r.date===t?' id="tgToday"':'')+'><span class="td day">'+d.getDate()+'<small>'+DOW[dw]+'</small></span>'+
   data.people.map((p,i)=>{const c=code(r.codes[i]);if(c)used[c.k]=c;return '<span class="td">'+(c?'<i class="k-'+c.k+'">'+esc(wide?c.label:tiny(c))+'</i>':'')+'</span>';}).join('')+'<span class="td obs">'+esc(r.obsI||'·')+'/'+esc(r.obsII||'·')+'</span></button>';}).join('');
 const tbl='<div class="tg'+(wide?' wide':n>10?' dense':'')+'" style="--n:'+n+';--ow:30px'+(many?';width:'+(68+n*26)+'px':'')+'">'+head+rows+'</div>';
 return {band,body:(many?'<div class="tg-scroll" data-scrollx>'+tbl+'</div>':tbl)+
  '<div class="legend">'+sorted(used).map(c=>'<span class="k-'+c.k+'"><i></i>'+esc((c.k==='X'?'':tiny(c).replace('+','')+' ')+codeName(c).replace(' · nadgodziny',''))+'</span>').join('')+'</div><p class="note">„+” przy zmianie to nadgodziny. I/II to obsada dniówki i nocki. Dotknij dnia, żeby zobaczyć szczegóły.</p>'};
}

/* ---------- GRA — tylko dla roli Beta Tester ----------
   Kodu gry i naklejek NIE MA w tym (publicznym) repozytorium. Serwer oddaje grę dopiero po sprawdzeniu tokenu i roli z huba. */
function vGame(){
 const g=[['Змейка','<path d="M8 28c0-8 12-8 12 0s12 8 12 0V14" fill="none" stroke="#2175D9" stroke-width="7" stroke-linecap="round"/><circle cx="32" cy="11" r="6" fill="#FFB511"/>'],
  ['Лови коллегу','<path d="M5 20h30v15H5z" fill="#C98F52"/><path d="M5 20l5-7h20l5 7z" fill="#A87238"/><circle cx="20" cy="13" r="8" fill="#FFB511"/><path d="M5 20h30v6H5z" fill="#B67D42"/>'],
  ['Прыжки','<path d="M4 36h32" stroke="#6BA5B4" stroke-width="4" stroke-linecap="round"/><path d="M22 20h12v14H22z" fill="#C98F52"/><circle cx="11" cy="13" r="7" fill="#FFB511"/><path d="M7 26l4-3 4 3" fill="none" stroke="#2175D9" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'],
  ['Склад-3','<rect x="4" y="4" width="14" height="14" rx="3" fill="#FFB511"/><rect x="22" y="4" width="14" height="14" rx="3" fill="#2175D9"/><rect x="4" y="22" width="14" height="14" rx="3" fill="#2175D9"/><rect x="22" y="22" width="14" height="14" rx="3" fill="#E74536"/>']];
 return {body:'<div class="card"><div class="gm">'+g.map(x=>'<div><svg viewBox="0 0 40 40" aria-hidden="true">'+x[1]+'</svg>'+x[0]+'</div>').join('')+'</div><button class="btn gold" id="playGame">Zagraj</button></div>'+
  '<p class="note center">Wyniki zapisują się pod Twoim imieniem z grafiku. Zakładkę widzą tylko osoby z rolą Beta Tester.</p>'};}
async function loadGameHtml(){const r=await api({action:'game',token:S.token});if(!r.html)throw new Error('Serwer nie zwrócił gry.');return r.html;}
function openGame(){
 if(!S.game){toast('Gra jest tylko dla roli Beta Tester.');return;}
 closeGame();const ov=document.createElement('div');ov.className='gov';ov.id='gov';ov.innerHTML='<div class="gmsg"><span class="spin" style="display:inline-block"></span><br>Ładuję grę…</div>';document.body.appendChild(ov);
 const leave=()=>{if(history.state&&history.state.game)history.back();else closeGame();};
 window.gameBridge={me:myName()||S.login,close:leave,
  save:o=>api({action:'gameSave',token:S.token,game:o.game,level:o.level,score:o.score}).then(r=>({best:r.best,record:r.record,top:r.top})),
  top:o=>api({action:'gameTop',token:S.token,game:o.game,level:o.level}).then(r=>r.top)};
 loadGameHtml().then(html=>{if(!ov.isConnected)return;const f=document.createElement('iframe');f.title='Gra';f.srcdoc=html;ov.innerHTML='';ov.appendChild(f);f.onload=()=>f.focus();})
  .catch(e=>{if(!ov.isConnected)return;const m=netErr(e)?'Brak internetu — gra potrzebuje połączenia przy starcie.':e.message;
   if(/Beta Tester/.test(m)){S.game=false;store.set('game',false);drawTabs();}
   ov.innerHTML='<div class="gmsg">'+esc(m)+'<button type="button" class="btn gold" id="govX">Zamknij</button></div>';$('govX').onclick=()=>{leave();render();};});
 history.pushState({game:1},'','#gra');}
function closeGame(){const g=$('gov');if(g)g.remove();window.gameBridge=null;}
window.addEventListener('popstate',()=>{if($('gov'))closeGame();});

/* ---------- Konto ---------- */
function vAccount(){
 const me=myName(),standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone,th=store.get('theme','auto'),nd=Object.keys(notesAll()).length;
 const ios=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 return {band:'<div class="prof">'+avaHtml(me||S.login)+'<div><b>'+esc(me||S.login)+'</b><small>login: '+esc(S.login)+(S.me||!me?'':' · wybrane na tym telefonie')+'</small></div></div>',
 body:'<div class="card how">Zdjęcie, imię w grafiku i hasło zmieniasz w hubie: <b>Moje konto</b>. Telefon pobierze zmiany sam.</div>'+
  '<div class="card"><div class="row"><span>Motyw</span><div class="seg">'+[['auto','Auto'],['light','Jasny'],['dark','Ciemny']].map(x=>'<button data-th="'+x[0]+'" class="'+(th===x[0]?'on':'')+'" aria-pressed="'+(th===x[0])+'">'+x[1]+'</button>').join('')+'</div></div>'+
  '<div class="row"><span>Aktualizacja</span><b>'+esc(S.syncedAt?new Date(S.syncedAt).toLocaleString('pl-PL',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'—')+'</b></div>'+
  '<div class="row"><span>Wersja</span><b>'+VERSION+(DEMO?' · demo':'')+'</b></div></div>'+
  (standalone?'':'<div class="card how"><h3>Dodaj do ekranu początkowego</h3>'+(ios?'<ol><li>W Safari dotknij <b>Udostępnij</b> (kwadrat ze strzałką).</li><li>Wybierz <b>Do ekranu początkowego</b>.</li><li>Otwieraj grafik z nowej ikony, jak zwykłą aplikację.</li></ol>':'<ol><li>Otwórz menu przeglądarki (trzy kropki).</li><li>Wybierz <b>Zainstaluj aplikację</b> lub <b>Dodaj do ekranu głównego</b>.</li></ol>')+'</div>')+
  (!S.me&&me?'<div class="card"><button class="btn ghost" id="clrMe">Zmień, kim jestem w grafiku</button></div>':'')+
  '<div class="card"><div class="ch">'+ic('list')+'<h3>Moje zadania i notatki</h3><small>dni: '+nd+'</small></div><p class="muted">Są tylko na tym telefonie, dla loginu <b>'+esc(S.login)+'</b>. Nie trafiają na serwer, a inna osoba zalogowana na tym telefonie ich nie zobaczy.</p>'+(nd?'<button class="btn ghost" id="clrNotes" style="margin-top:12px">Usuń moje notatki z telefonu</button>':'')+'</div>'+
  '<button class="btn danger" id="outBtn">Wyloguj się</button><p class="note center">Po wylogowaniu grafik zniknie z telefonu. Notatki zostaną i wrócą po zalogowaniu tym samym loginem.</p>'};
}

/* ---------- panel dnia ---------- */
let sheetFlush=null;
function openDay(iso){
 const data=S.months[keyOf(iso)],r=data&&dayRow(data,iso);if(!data)return;
 closeSheet();const ov=document.createElement('div');ov.className='ov';ov.id='ov';
 const sh=document.createElement('div');sh.className='sheet';sh.id='sheet';sh.setAttribute('role','dialog');sh.setAttribute('aria-modal','true');sh.setAttribute('aria-label',plLong(iso));
 const i=myIdx(data),c=r&&i>=0?code(r.codes[i]):null;
 sh.innerHTML='<div class="sheet-h k-'+(c?c.k:'X')+'"><div><h4>'+esc(plLong(iso))+'</h4><div class="sub">'+(c?'Ty: '+esc(codeName(c).replace(' · nadgodziny',''))+(c.ot?', nadgodziny':''):'Nie masz wpisu w grafiku')+'</div></div><button id="shX" aria-label="Zamknij">'+ic('x')+'</button></div>'+
  '<div id="shT">'+todoCard(iso)+'</div><div class="card"><h3>Notatka</h3><textarea class="noteta" id="ntIn" placeholder="Notatka na ten dzień" aria-label="Notatka na ten dzień" maxlength="2000">'+esc(notesDay(iso).n)+'</textarea><p class="note">Widzisz to tylko Ty, na tym telefonie.</p></div>'+
  '<h3 class="sec">Kto pracuje</h3>'+whoHtml(r,data)+(r&&(r.obsI||r.obsII)?'<p class="note">Obsada: dniówka '+esc(r.obsI||'–')+', nocka '+esc(r.obsII||'–')+'</p>':'');
 document.body.append(ov,sh);ov.onclick=closeSheet;sh.querySelector('#shX').onclick=closeSheet;
 // zadania są w tle podwójnie (ekran Dziś ma te same pola) — w panelu szukamy zawsze wewnątrz panelu
 const box=sh.querySelector('#shT'),redraw=()=>{box.innerHTML=todoCard(iso);bindTasks(box,iso,redraw);};bindTasks(box,iso,redraw);
 sheetFlush=bindNote(sh.querySelector('#ntIn'),iso);
 let y0=null,dy=0;sh.addEventListener('touchstart',e=>{y0=sh.scrollTop<=0&&!e.target.closest('textarea,input')?e.touches[0].clientY:null;dy=0;},{passive:true});
 sh.addEventListener('touchmove',e=>{if(y0==null)return;dy=Math.max(0,e.touches[0].clientY-y0);if(sh.scrollTop>0)dy=0;sh.style.transform=dy?'translateY('+dy+'px)':'';},{passive:true});
 const end=()=>{if(y0==null)return;if(dy>90)closeSheet();else if(dy){sh.style.transition='transform .2s';sh.style.transform='';setTimeout(()=>sh.style.transition='',220);}y0=null;};
 sh.addEventListener('touchend',end);sh.addEventListener('touchcancel',end);
}
function closeSheet(){const sh=$('sheet');if(!sh)return;if(sheetFlush)sheetFlush();sheetFlush=null;$('ov').remove();sh.remove();if(S.token)render();}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheet();});

/* ---------- zdarzenia ---------- */
function arm(b,txt,fn){const was=b.textContent;b.onclick=()=>{if(b.dataset.arm!=='1'){b.dataset.arm='1';b.textContent=txt;setTimeout(()=>{if(b.isConnected){b.dataset.arm='';b.textContent=was;}},3500);return;}fn();};}
function bind(fresh){
 const m=$('main'),rf=$('ringFg');if(rf&&fresh)requestAnimationFrame(()=>requestAnimationFrame(()=>{rf.style.strokeDashoffset=rf.dataset.off;}));else if(rf)rf.style.strokeDashoffset=rf.dataset.off;
 m.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>openDay(b.dataset.day));
 if(S.tab==='dzis')bindTasks(m,todayIso(),render);
 if($('playGame'))$('playGame').onclick=openGame;
 if($('clrNotes'))arm($('clrNotes'),'Na pewno usunąć? Dotknij jeszcze raz',()=>{store.del(nKey());toast('Notatki usunięte z tego telefonu.');render();});
 if($('outBtn'))arm($('outBtn'),'Na pewno? Dotknij jeszcze raz',()=>logout());
 if($('clrMe'))$('clrMe').onclick=()=>{store.del('localMe');go('dzis');};
 m.querySelectorAll('[data-me]').forEach(b=>b.onclick=()=>{store.set('localMe',b.dataset.me);render();});
 m.querySelectorAll('[data-mo]').forEach(b=>b.onclick=()=>{const d=cur();if(!d)return;const ms=d.months||[],i=ms.findIndex(x=>x.key===S.key),n=ms[i+(+b.dataset.mo)];if(!n)return;
  const have=!!S.months[n.key];if(!have&&S.offline&&!navigator.onLine){toast('Brak internetu — tego miesiąca nie ma na telefonie.');return;}
  if(have){S.key=n.key;render();}load(n.key,have);});
 m.querySelectorAll('[data-th]').forEach(b=>b.onclick=()=>{store.set('theme',b.dataset.th);setTheme();render();});
 const tt=$('tgToday');if(tt&&fresh)requestAnimationFrame(()=>tt.scrollIntoView({block:'start'}));
}
function setTheme(){const t=store.get('theme','auto'),dark=t==='dark'||(t==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);
 document.documentElement.dataset.theme=dark?'dark':'light';$('themeColor').content=dark&&S.token?'#070B22':'#0F1941';}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change',()=>{setTheme();});
let tT=0;function toast(msg){document.querySelector('.toast')?.remove();const t=document.createElement('div');t.className='toast';t.setAttribute('role','status');t.textContent=msg;document.body.appendChild(t);clearTimeout(tT);tT=setTimeout(()=>t.remove(),3200);}
// powrót do aplikacji: po 2 min pobierz grafik, po 5 min wróć na Dziś, zawsze sprawdź nową wersję
let hiddenAt=0,swReg=null;
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){hiddenAt=Date.now();if(sheetFlush)sheetFlush();return;}
 if(swReg)swReg.update().catch(()=>{});
 if(!S.token||$('gov'))return;if(hiddenAt&&Date.now()-hiddenAt>5*60000&&$('main')&&!$('sheet'))home();
 if(!S.syncedAt||Date.now()-Date.parse(S.syncedAt)>120000)load(keyOf(todayIso()),true);});
window.addEventListener('online',()=>{if(S.token)load(S.key,true);});

/* ---------- nowa wersja ----------
   Nowy service worker przejmuje aplikację od razu. Strona się sama nie przeładowuje (ktoś może pisać notatkę) — pokazuje baner. */
if('serviceWorker' in navigator&&location.protocol!=='file:'){
 const had=!!navigator.serviceWorker.controller;let shown=false;
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!had||shown)return;shown=true;
  const b=document.createElement('div');b.className='update';b.setAttribute('role','status');b.innerHTML='<span>Jest nowa wersja</span><button type="button">Odśwież</button>';
  b.querySelector('button').onclick=()=>{if(sheetFlush)sheetFlush();location.reload();};document.body.appendChild(b);});
 navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>{swReg=r;}).catch(()=>{});
}

/* ---------- demo data (only when config.js has no API_URL) ---------- */
function demoApi(b){return new Promise((res,rej)=>setTimeout(()=>{
 if(b.action==='login'){res({ok:true,token:'demo',login:b.login,grafikName:'Jarek'});return;}
 if(b.action==='schedule'){const now=new Date(),ks=[-1,0,1].map(o=>{const d=new Date(now.getFullYear(),now.getMonth()+o,1);return d.getFullYear()+'-'+pad(d.getMonth()+1);});
  const key=ks.includes(b.month)?b.month:ks[1],[y,m]=key.split('-').map(Number),n=new Date(y,m,0).getDate();
  const names=['Jarek','Nadiia','Solomiia','Vadym','Tamara','Kateryna'],ML=['styczeń','luty','marzec','kwiecień','maj','czerwiec','lipiec','sierpień','wrzesień','październik','listopad','grudzień'];
  const days=[];for(let d=1;d<=n;d++){const dt=new Date(y,m-1,d);const codes=names.map((x,i)=>{const s=(d+i*3+m)%9;if(i===2&&d>=10&&d<=14)return 'UW';if(i===4&&d===5)return 'L4';if(i===0&&d===21)return 'UZ';if(s<3)return 'I';if(s<5)return 'II';if(s===5&&i===1)return 'I 100%';return 'W';});
   days.push({date:key+'-'+pad(d),dow:DOW[dt.getDay()],codes:codes,obsI:String(codes.filter(c=>/^I( |$)/.test(c)).length),obsII:String(codes.filter(c=>/^II/.test(c)).length)});}
  res({ok:true,me:'Jarek',avatar:'',avatars:{},data:{key:key,label:ML[m-1]+' '+y,nominal:168,shiftHours:10,hash:'demo'+key,people:names.map(x=>({name:x})),days:days,months:ks.map(k=>{const[a,c]=k.split('-');return {key:k,label:ML[+c-1]+' '+a};}),updatedAt:new Date().toISOString()}});return;}
 rej(new Error('demo'));},350));}

if(S.token)start();else drawLogin();
})();
