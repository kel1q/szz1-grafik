(function(){
'use strict';
const CFG=window.SZZ1_CONFIG||{};
const DEMO=!CFG.API_URL||/[?&]demo\b/.test(location.search);
const VERSION='2.0.0';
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
const pill=c=>c?'<span class="pill k-'+c.k+'">'+esc(c.label)+'</span>':'<span class="pill none">–</span>';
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

/* ---------- login ---------- */
function drawLogin(msg){
 setTheme();document.querySelector('#themeColor').content='#0F1941';
 $('app').innerHTML='<div class="login"><span class="blob b1"></span><span class="blob b2"></span><span class="blob b3"></span><div class="login-top"><svg class="login-ico" viewBox="0 0 84 84" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2175D9"/><stop offset="1" stop-color="#2175D9"/></linearGradient></defs><rect width="84" height="84" rx="22" fill="url(#lg)"/><rect x="20" y="22" width="44" height="42" rx="8" fill="#fff"/><rect x="20" y="22" width="44" height="13" rx="8" fill="#FFB511"/><rect x="20" y="29" width="44" height="6" fill="#FFB511"/><rect x="29" y="17" width="6" height="12" rx="3" fill="#fff"/><rect x="49" y="17" width="6" height="12" rx="3" fill="#fff"/><g fill="#cdddf0"><circle cx="30" cy="46" r="3"/><circle cx="42" cy="46" r="3"/><circle cx="54" cy="46" r="3" fill="#0077c8"/><circle cx="30" cy="56" r="3"/><circle cx="42" cy="56" r="3"/></g></svg><h1>Grafik zespołu<br><em>SZZ1 · Desk Team</em></h1><p>Twoje zmiany i kto jest dziś w biurze — zawsze pod ręką.</p></div>'+
  '<form class="login-card" id="lf" autocomplete="on"><label class="fld"><span>Login (taki jak w hubie)</span><input id="lLogin" name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="next" value="'+esc(S.login)+'" required></label>'+
  '<label class="fld"><span>Hasło</span><div class="pw-wrap"><input id="lPw" name="password" type="password" autocomplete="current-password" enterkeyhint="go" required><button type="button" class="pw-eye" id="lEye">pokaż</button></div></label>'+
  '<button class="btn gold" id="lBtn" type="submit">Zaloguj się</button><div class="err" id="lErr">'+esc(msg||'')+'</div>'+
  '<div class="login-foot">Hasło ustawiasz w hubie: <b>Moje konto → Hasło do aplikacji na telefon</b>.'+(DEMO?'<br><b>Tryb demo</b> — wpisz cokolwiek.':'')+'</div></form></div>';
 $('lEye').onclick=()=>{const p=$('lPw');p.type=p.type==='password'?'text':'password';$('lEye').textContent=p.type==='password'?'pokaż':'ukryj';};
 $('lf').onsubmit=e=>{e.preventDefault();const login=$('lLogin').value.trim().toLowerCase(),pw=$('lPw').value;if(!login||!pw)return;
  const b=$('lBtn');b.disabled=true;b.innerHTML='<span class="spin"></span>Loguję…';$('lErr').textContent='';
  api({action:'login',login:login,password:pw}).then(r=>{S.token=r.token;S.login=r.login;S.me=r.grafikName||'';S.game=r.game===true;store.set('token',S.token);store.set('login',S.login);store.set('me',S.me);store.set('game',S.game);
   if(navigator.vibrate)navigator.vibrate(10);start();})
   .catch(err=>{b.disabled=false;b.textContent='Zaloguj się';$('lErr').textContent=netErr(err)?'Brak internetu albo serwer nie odpowiada.':err.message;});};
 if(!S.login)setTimeout(()=>$('lLogin')&&$('lLogin').focus(),300);
}
function logout(expired){closeGame();['token','me','avatar','avatars','months','syncedAt','game'].forEach(store.del);Object.assign(S,{token:'',me:'',avatar:'',avatars:{},months:{},syncedAt:'',game:false});drawLogin(expired?'Sesja wygasła — zaloguj się ponownie.':'');}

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

/* ---------- shell ---------- */
const ICON={
 dzis:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
 miesiac:'<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
 zespol:'<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17.5" cy="9" r="2.6"/><path d="M16 14.2c2.9.2 5 2.6 5 5.8"/></svg>',
 konto:'<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/></svg>',
 ref:'<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>',
 gra:'<svg viewBox="0 0 24 24"><rect x="2.5" y="7" width="19" height="11" rx="4"/><path d="M7.5 10.5v4M5.5 12.5h4"/><circle cx="15.5" cy="11.5" r="1"/><circle cx="18" cy="13.8" r="1"/></svg>'};
const TABS_ALL=[['dzis','Dziś'],['miesiac','Mój plan'],['zespol','Zespół'],['gra','Gra'],['konto','Konto']];
const tabsNow=()=>TABS_ALL.filter(t=>t[0]!=='gra'||S.game);
function avaHtml(name,big){const u=S.avatars[name]||(name===myName()&&S.avatar)||'';
 return u?'<span class="ava" style="background-image:url('+u+')"></span>':'<span class="ava" style="background:hsl('+hue(name)+' 50% 45%)">'+esc(ini(name))+'</span>';}
function skyOf(){const h=new Date().getHours();return h>=5&&h<9?'morning':h>=9&&h<17?'day':h>=17&&h<21?'evening':'night';}
function skyHtml(){let st='';for(let i=0;i<18;i++){const x=(i*53)%100,y=(i*37)%70;st+='<span class="st" style="left:'+x+'%;top:calc(var(--safe-t) + '+(y*2.6+10)+'px);animation-delay:-'+(i%5)*.6+'s"></span>';}
 return '<div class="sky" id="sky" data-sky="'+skyOf()+'"><div class="orb"></div><span class="cl c1"></span><span class="cl c2"></span>'+st+'</div>';}
function start(){
 setTheme();
 $('app').innerHTML=skyHtml()+'<header class="top" id="top"><div class="tt"><h2 id="tTitle">Dziś</h2><small id="tSub"></small></div>'+
  '<button class="ibtn" id="tRef" aria-label="Odśwież">'+ICON.ref+'</button><button class="me-ava" id="tMe" aria-label="Konto"></button></header>'+
  '<main id="main"></main><nav class="tabs" role="tablist" id="tabsNav"></nav>';
 drawTabs();
 $('tRef').onclick=()=>load(S.key);$('top').querySelector('.tt').onclick=home;$('tMe').onclick=()=>go('konto');
 S.tab='dzis';history.replaceState(null,'','#dzis');
 const k=keyOf(todayIso());S.key=S.months[k]?k:(Object.keys(S.months).sort().pop()||'');
 render();load(k);
 const onScroll=()=>{const t=$('top');if(t)t.classList.toggle('solid',window.scrollY>60);};window.addEventListener('scroll',onScroll,{passive:true});
 window.addEventListener('resize',moveInd);setInterval(()=>{const sk=$('sky');if(sk)sk.dataset.sky=skyOf();},60000);
}
function drawTabs(){const n=$('tabsNav');if(!n)return;n.innerHTML='<span class="tab-ind" id="tabInd"></span>'+tabsNow().map(t=>'<button class="tab" role="tab" data-tab="'+t[0]+'">'+ICON[t[0]]+'<span>'+t[1]+'</span></button>').join('');
 n.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{if(navigator.vibrate)navigator.vibrate(5);go(b.dataset.tab);});document.querySelectorAll('.tab').forEach(b=>{const on=b.dataset.tab===S.tab;b.classList.toggle('on',on);b.setAttribute('aria-selected',on);});moveInd();}
function moveInd(){const on=document.querySelector('.tab.on'),ind=$('tabInd');if(!on||!ind)return;ind.style.width=on.offsetWidth+'px';ind.style.transform='translateX('+(on.offsetLeft-6)+'px)';}
function home(){const k=keyOf(todayIso());closeSheet();S.tab='dzis';if(S.months[k])S.key=k;history.replaceState(null,'','#dzis');render();window.scrollTo({top:0,behavior:'smooth'});}
function go(t){if(t==='dzis'){home();return;}if(S.tab===t){window.scrollTo({top:0,behavior:'smooth'});return;}S.tab=t;history.replaceState(null,'','#'+t);window.scrollTo(0,0);closeSheet();render();}
window.addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(S.token&&tabsNow().some(t=>t[0]===h)&&h!==S.tab){S.tab=h;render();}});
function spinRefresh(on){const b=$('tRef');if(b)b.classList.toggle('spinning',!!on);}
function render(){
 if(!$('main'))return;
 document.querySelectorAll('.tab').forEach(b=>{const on=b.dataset.tab===S.tab;b.classList.toggle('on',on);b.setAttribute('aria-selected',on);});
 const me=myName(),mb=$('tMe');const u=S.avatar||S.avatars[me];mb.style.backgroundImage=u?'url('+u+')':'';mb.textContent=u?'':ini(me||S.login);
 if(S.tab==='gra'&&!S.game)S.tab='dzis';
 const title={dzis:'Dziś',miesiac:'Mój plan',zespol:'Grafik zespołu',gra:'Gra',konto:'Konto'}[S.tab];moveInd();
 $('tTitle').textContent=title;
 $('tSub').textContent=S.offline?'offline · dane z '+timeOf(S.syncedAt):(DEMO?'tryb demo':S.syncedAt?'zaktualizowano '+timeOf(S.syncedAt):'');
 const m=$('main');m.className='';m.innerHTML='<div class="view">'+(S.tab==='konto'?'':'<div class="head" id="headHome"><small>'+esc(S.tab==='dzis'?plLong(todayIso()):S.tab==='miesiac'?'Twoje zmiany, zadania i notatki':S.tab==='gra'?'Tylko dla roli Beta Tester':'Wszyscy z biura')+'</small><h1>'+esc(S.tab==='dzis'?hello():title)+'</h1></div>')+(S.offline?'<div class="offline">📴 Brak internetu. Pokazuję grafik zapisany o '+esc(timeOf(S.syncedAt))+'.</div>':'')+({dzis:vToday,miesiac:vMonth,zespol:vTeam,gra:vGame,konto:vAccount}[S.tab])()+'</div>';
 bind();
}
const skel='<div class="skel hero-s"></div><div class="skel" style="height:90px"></div><div class="skel"></div>';
function hello(){const h=new Date().getHours(),me=myName();return (h<5?'Dobranoc':h<12?'Dzień dobry':h<18?'Cześć':'Dobry wieczór')+(me?', '+me:'');}
/* illustrations for the shift card */
function illu(c){const k=c?c.k:'X';
 if(k==='I')return '<svg viewBox="0 0 150 150"><g class="rays" stroke="rgba(255,255,255,.55)" stroke-width="6" stroke-linecap="round">'+Array.from({length:12},(_,i)=>{const a=i*30*Math.PI/180;return '<line x1="'+(75+Math.cos(a)*48)+'" y1="'+(75+Math.sin(a)*48)+'" x2="'+(75+Math.cos(a)*64)+'" y2="'+(75+Math.sin(a)*64)+'"/>';}).join('')+'</g><circle cx="75" cy="75" r="36" fill="#ffe08a"/><circle cx="75" cy="75" r="36" fill="url(#sunG)"/><defs><radialGradient id="sunG" cx=".35" cy=".3"><stop offset="0" stop-color="#fff7d1"/><stop offset="1" stop-color="#ffb93b"/></radialGradient></defs></svg>';
 if(k==='II')return '<svg viewBox="0 0 150 150"><g class="bob"><path d="M96 30a46 46 0 1 0 28 72A40 40 0 0 1 96 30z" fill="#fff6d6"/><circle cx="74" cy="78" r="5" fill="rgba(0,0,0,.08)"/><circle cx="88" cy="100" r="3.5" fill="rgba(0,0,0,.07)"/></g><g fill="#fff"><path class="twk" d="M30 36l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/><path class="twk d2" d="M128 24l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><circle class="twk d3" cx="128" cy="118" r="2.5"/><circle class="twk" cx="24" cy="110" r="2"/></g></svg>';
 if(k==='W')return '<svg viewBox="0 0 150 150"><g stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"><path class="steam" d="M62 40c-6 8 6 12 0 20"/><path class="steam d2" d="M80 36c-6 8 6 12 0 20"/></g><path d="M38 66h70v22a30 30 0 0 1-30 30h-10a30 30 0 0 1-30-30z" fill="#fff"/><path d="M108 74h8a12 12 0 0 1 0 24h-10" fill="none" stroke="#fff" stroke-width="7"/><rect x="30" y="118" width="88" height="7" rx="3.5" fill="rgba(255,255,255,.6)"/></svg>';
 if(k==='L4')return '<svg viewBox="0 0 150 150"><g class="bob"><rect x="50" y="34" width="50" height="84" rx="14" fill="#fff"/><rect x="69" y="52" width="12" height="44" rx="4" fill="#f05252"/><rect x="53" y="68" width="44" height="12" rx="4" fill="#f05252"/></g></svg>';
 return '<svg viewBox="0 0 150 150"><g class="bob"><path d="M24 70a51 51 0 0 1 102 0z" fill="#fff"/><path d="M24 70c8-8 17-8 25 0 8-8 17-8 26 0 8-8 17-8 25 0 9-8 17-8 26 0" fill="rgba(0,0,0,.08)"/><rect x="72" y="66" width="6" height="58" rx="3" fill="#fff"/><path d="M78 124a10 10 0 0 1-20 0" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/></g></svg>';}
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
function todoHtml(iso,list){return '<ul class="todo" data-iso="'+iso+'">'+list.slice().sort((a,b)=>(a.d-b.d)||String(a.h||'99').localeCompare(String(b.h||'99'))).map(x=>'<li class="'+(x.d?'done':'')+'"><input type="checkbox" data-tk="'+esc(x.id)+'"'+(x.d?' checked':'')+' aria-label="Zrobione"><span class="tx">'+esc(x.x)+(x.h?'<small>'+esc(x.h)+'</small>':'')+'</span><button class="del" data-td="'+esc(x.id)+'" aria-label="Usuń">×</button></li>').join('')+'</ul>';}
function notesBlock(iso){const d=notesDay(iso);
 return '<div class="card" id="nb"><div class="pl-h"><h3>📝 Moje zadania</h3><small>'+(d.t.filter(x=>!x.d).length||'')+'</small></div>'+(d.t.length?todoHtml(iso,d.t):'<div class="none-line">Nic na ten dzień. Dodaj coś poniżej.</div>')+
  '<div class="addrow"><input id="tkIn" placeholder="Np. oddać dokumenty, zadzwonić…" maxlength="160" enterkeyhint="done"><input id="tkTm" type="time" aria-label="Godzina (opcjonalnie)"><button id="tkAdd" type="button">Dodaj</button></div>'+
  '<textarea class="noteta" id="ntIn" placeholder="Notatka na ten dzień…" maxlength="2000">'+esc(d.n)+'</textarea>'+
  '<div class="priv">🔒 Widoczne tylko na tym telefonie i tylko po zalogowaniu jako <b>'+esc(S.login)+'</b>. Nie trafia do huba ani do innych osób.</div></div>';}
function bindNotes(root,iso,after){
 const save=d=>{notesSave(iso,d);if(after)after();};
 const add=()=>{const i=root.querySelector('#tkIn'),t=root.querySelector('#tkTm'),x=i.value.trim();if(!x)return;const d=notesDay(iso);d.t.push({id:uid(),x:x,h:t.value||''});save(d);};
 const b=root.querySelector('#tkAdd');if(b)b.onclick=add;const i=root.querySelector('#tkIn');if(i)i.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();add();}};
 root.querySelectorAll('[data-tk]').forEach(c=>c.onchange=()=>{const d=notesDay(iso),x=d.t.find(y=>y.id===c.dataset.tk);if(x){x.d=c.checked;save(d);}});
 root.querySelectorAll('[data-td]').forEach(c=>c.onclick=()=>{const d=notesDay(iso);d.t=d.t.filter(y=>y.id!==c.dataset.td);save(d);});
 const n=root.querySelector('#ntIn');if(n){let tm=0;n.oninput=()=>{clearTimeout(tm);tm=setTimeout(()=>{const d=notesDay(iso);d.n=n.value.trim();notesSave(iso,d);},500);};n.onblur=()=>{const d=notesDay(iso);if(d.n!==n.value.trim()){d.n=n.value.trim();notesSave(iso,d);if(after)after();}};}
}

/* ---------- Dziś ---------- */
function vToday(){
 const t=todayIso(),data=S.months[keyOf(t)];
 if(!data)return S.busy||!S.syncedAt?skel:'<div class="card empty">Brak grafiku na ten miesiąc.</div>';
 const i=myIdx(data);let out='';
 if(i<0){out+='<div class="card st1"><h3>👋 Kim jesteś w grafiku?</h3><div class="how">W hubie: <b>Moje konto → Ty w grafiku zespołu</b>. Na razie wybierz siebie tutaj:</div><div class="pick">'+data.people.map(p=>'<button data-me="'+esc(p.name)+'">'+avaHtml(p.name)+esc(p.name)+'</button>').join('')+'</div></div>';}
 else{
  const c=myCode(t),k=c?c.k:'X',big=c?(c.work?(c.k==='I'?'Dniówka':'Nocka'):c.desc):'Brak wpisu';
  const tm=new Date();tm.setDate(tm.getDate()+1);const ct=myCode(isoOf(tm));
  // next day off / next shift
  let nextOff='',nextWork='';for(let n=1;n<40&&(!nextOff||!nextWork);n++){const d=new Date();d.setDate(d.getDate()+n);const iso=isoOf(d),x=myCode(iso);if(x===undefined)break;if(!nextOff&&x&&!x.work)nextOff=n===1?'jutro':shortD(iso);if(!nextWork&&x&&x.work)nextWork=(n===1?'jutro':shortD(iso))+' · '+(x.k==='I'?'dniówka':'nocka');}
  const chips=['<span class="chip">Jutro: <b>'+esc(word(ct))+'</b></span>'];
  if(c&&c.work&&nextOff)chips.push('<span class="chip">Wolne: <b>'+esc(nextOff)+'</b></span>');
  if(c&&!c.work&&nextWork)chips.push('<span class="chip">Praca: <b>'+esc(nextWork)+'</b></span>');
  out+='<div class="hero k-'+k+' st1"><div class="illu">'+illu(c)+'</div><span class="lbl"><i></i>Dziś</span><div class="big">'+esc(big)+'</div><div class="sub">'+(c&&c.ot?'Nadgodziny (100%)':c&&c.work?'Twoja zmiana · '+(data.shiftHours||10)+' h':c&&c.off?'Odpocznij — należy Ci się.':c?'Dzień nieobecności':'W grafiku nic nie ma')+'</div><div class="chips">'+chips.join('')+'</div></div>';
  let w='';for(let n=0;n<14;n++){const d=new Date();d.setDate(d.getDate()+n);const iso=isoOf(d),cc=myCode(iso),cls=cc?(cc.work?' work':cc.abs||cc.k==='WYJ'?' abs':''):'';
   w+='<button class="wd k-'+(cc?cc.k:'X')+cls+(n===0?' is-today':'')+'" data-day="'+iso+'"><small>'+(n===0?'dziś':DOW[d.getDay()])+'</small><b>'+d.getDate()+'</b><em>'+(cc===undefined?'·':cc?esc(cc.k==='W'?'wolne':cc.label):'–')+'</em></button>';}
  out+='<div class="week st2">'+w+'</div>';
  const M=monthStats(data,i),C=2*Math.PI*46,pct=Math.min(1,M.hours/M.norm);
  out+='<div class="card st3"><h3>📊 '+esc(String(data.label||'').split(' ')[0].replace(/^./,x=>x.toUpperCase()))+' w liczbach<small>norma '+M.norm+' h</small></h3><div class="stats"><div class="ring"><svg viewBox="0 0 104 104"><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2175D9"/><stop offset="1" stop-color="#2175D9"/></linearGradient></defs><circle class="bgc" cx="52" cy="52" r="46"/><circle class="fg" id="ringFg" cx="52" cy="52" r="46" stroke-dasharray="'+C.toFixed(1)+'" stroke-dashoffset="'+C.toFixed(1)+'" data-off="'+(C*(1-pct)).toFixed(1)+'"/></svg><div><span><b>'+M.hours+' h</b>z '+M.norm+' h</span></div></div>'+
   '<div class="mini"><div><i>☀️</i>Zmiany<b>'+M.shifts+'</b></div><div><i>⚡</i>Nadgodziny<b>'+(M.otHours?'+'+M.otHours+' h':'0')+'</b></div><div><i>🌴</i>Urlop / L4 itd.<b>'+M.paid+'</b></div>'+(M.uo?'<div><i>👶</i>UO (bez godzin)<b>'+M.uo+'</b></div>':'')+'</div></div>'+
   '</div>';
 }
 out+=todayTodo();
 out+='<div class="sec st4">Dziś w biurze</div><div class="st4">'+whoHtml(dayRow(data,t),data)+'</div>';
 return out;
}
function todayTodo(){const t=todayIso(),d=notesDay(t);let up=[];for(let n=1;n<=7;n++){const x=new Date();x.setDate(x.getDate()+n);const iso=isoOf(x),c=notesCount(iso);if(c)up.push('<button class="pp" data-day="'+iso+'">'+esc(shortD(iso))+' · '+c+'</button>');}
 return '<div class="card st4 today-todo"><div class="pl-h" style="margin-top:0"><h3>📝 Moje zadania na dziś</h3><small>tylko na tym telefonie</small></div>'+(d.t.length?todoHtml(t,d.t):'<div class="none-line">Brak zadań na dziś.</div>')+
  '<div class="addrow"><input id="tkIn" placeholder="Dodaj zadanie na dziś…" maxlength="160" enterkeyhint="done"><input id="tkTm" type="time" aria-label="Godzina"><button id="tkAdd" type="button">Dodaj</button></div>'+(d.n?'<div class="note">🗒 '+esc(d.n)+'</div>':'')+
  (up.length?'<div class="abs-row">'+up.join('')+'</div>':'')+'</div>';}
const SUN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2" fill="#ffc23d" stroke="#f59e0b"/><path stroke="#f59e0b" d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>';
const MOON='<svg viewBox="0 0 24 24"><path d="M15.5 3.5a8.5 8.5 0 1 0 5 13.2A7.5 7.5 0 0 1 15.5 3.5z" fill="#8b8cf7"/></svg>';
function whoHtml(r,data){
 if(!r)return '<div class="card none-line">Brak wiersza dla tego dnia w grafiku.</div>';
 const me=myName(),g={I:[],II:[],abs:[]};
 data.people.forEach((p,i)=>{const c=code(r.codes[i]);if(!c)return;if(c.work)g[c.k].push([p.name,c]);else if(!c.off)g.abs.push([p.name,c]);});
 const tile=(k,ico,name,a)=>'<div class="who-t k-'+k+'"><div class="wh">'+ico+name+'<b>'+a.length+'</b></div>'+(a.length?'<div class="stack">'+a.slice(0,6).map(x=>avaHtml(x[0])).join('')+'</div><div class="names">'+a.map(x=>x[0]===me?'<b>Ty</b>':esc(x[0])+(x[1].ot?'⁺':'')).join(', ')+'</div>':'<div class="none-line" style="margin-top:12px">nikt</div>')+'</div>';
 return '<div class="duo">'+tile('I',SUN,'Dniówka',g.I)+tile('II',MOON,'Nocka',g.II)+'</div>'+
  (g.abs.length?'<div class="abs-row">'+g.abs.map(x=>'<span class="pp'+(x[0]===me?' me':'')+'">'+avaHtml(x[0])+esc(x[0])+' <span class="pill k-'+x[1].k+'" style="height:20px;min-width:0">'+esc(x[1].label)+'</span></span>').join('')+'</div>':'');
}

/* ---------- Mój miesiąc ---------- */
function monthBar(){const data=cur(),ms=(data&&data.months)||[],i=ms.findIndex(m=>m.key===S.key);
 return '<div class="bar"><button data-mo="-1"'+(i>0?'':' disabled')+' aria-label="Poprzedni miesiąc">‹</button><b>'+esc(data?data.label:'…')+'</b><button data-mo="1"'+(i>=0&&i<ms.length-1?'':' disabled')+' aria-label="Następny miesiąc">›</button></div>';}
function vMonth(){
 const data=cur();if(!data)return skel;
 const i=myIdx(data);let out='<div class="st1">'+monthBar()+'</div>';
 if(i<0)return out+'<div class="card how">Wybierz siebie w zakładce <b>Dziś</b> albo w hubie (Moje konto → Ty w grafiku).</div>';
 const [y,mo]=data.key.split('-').map(Number),first=new Date(y,mo-1,1),days=new Date(y,mo,0).getDate(),lead=(first.getDay()+6)%7,t=todayIso();
 let g=['Pn','Wt','Śr','Cz','Pt','So','Nd'].map(d=>'<div class="dn">'+d+'</div>').join('');
 for(let k=0;k<lead;k++)g+='<div class="cd out"></div>';
 const used={};const M=monthStats(data,i);
 for(let d=1;d<=days;d++){const iso=data.key+'-'+pad(d),r=dayRow(data,iso),c=r?code(r.codes[i]):null,dw=new Date(y,mo-1,d).getDay();if(c)used[c.k]=c;
  const cls=c?(c.work?' work':c.off?'':' abs'):'';
  g+='<button class="cd k-'+(c?c.k:'X')+cls+(dw===0||dw===6?' we':'')+(iso===t?' is-today':'')+(iso<t?' past':'')+'" data-day="'+iso+'"><span class="n">'+d+'</span><span class="c">'+(c?esc(c.k==='W'?'':c.label):'')+'</span>'+(c&&c.ot?'<span class="dot"></span>':'')+(notesCount(iso)?'<span class="nt"></span>':'')+'</button>';}
 out+='<div class="msum st2"><div><b>'+M.hours+' h</b><span>z '+M.norm+' h</span></div><div><b>'+M.shifts+'</b><span>zmian</span></div><div><b>'+(M.otHours?'+'+M.otHours+' h':'0')+'</b><span>nadgodziny</span></div></div>';
 out+='<div class="card st3" style="padding:12px"><div class="cal">'+g+'</div><div class="legend">'+Object.values(used).map(c=>'<span class="k-'+c.k+'"><i></i>'+esc(c.k==='I'?'Dniówka':c.k==='II'?'Nocka':c.desc)+'</span>').join('')+'</div></div>';
 out+='<div class="note" style="text-align:center">Dotknij dnia — dodasz zadania i notatkę oraz zobaczysz, kto wtedy pracuje. Żółta kropka = masz coś zaplanowane.</div>';
 return out;
}

/* ---------- Zespół ---------- */
function vTeam(){
 const data=cur();if(!data)return skel;const me=myName(),t=todayIso();
 const head='<tr><th class="dcol">Dzień</th>'+data.people.map(p=>'<th class="'+(p.name===me?'me':'')+'">'+avaHtml(p.name)+esc(p.name)+'</th>').join('')+'<th>I / II</th></tr>';
 const rows=data.days.map(r=>{const d=dOf(r.date),dw=d.getDay();
  return '<tr class="'+(dw===0||dw===6?'we':'')+(r.date===t?' is-today':'')+'" data-day="'+r.date+'" id="'+(r.date===t?'tgToday':'')+'"><td class="dcol">'+d.getDate()+'<small>'+DOW[dw]+'</small></td>'+
   data.people.map((p,i)=>'<td class="'+(p.name===me?'me':'')+'">'+(r.codes[i]?pill(code(r.codes[i])):'')+'</td>').join('')+'<td class="obs">'+esc(r.obsI||'·')+' / '+esc(r.obsII||'·')+'</td></tr>';}).join('');
 return '<div class="st1">'+monthBar()+'</div><div class="grid-wrap st2" id="tgWrap"><table class="tg"><thead>'+head+'</thead><tbody>'+rows+'</tbody></table></div><div class="note" style="text-align:center">Przesuń w bok, aby zobaczyć wszystkich · dotknij dnia, aby zobaczyć szczegóły.</div>';
}


/* ---------- v2.0 · GRA — tylko dla roli Beta Tester ----------
   Kodu gry i naklejek NIE MA w tym (publicznym) repozytorium. Serwer aplikacji oddaje grę
   dopiero po sprawdzeniu tokenu i roli Beta Tester z huba — bez roli gra się nie otworzy. */
function vGame(){
 if(!S.game)return '<div class="card how">Gra jest dostępna tylko dla roli Beta Tester w hubie.</div>';
 return '<div class="card st1"><div class="game-card"><div class="gi">🎮</div><div><b>SZZ1 gra</b><p>Змейка, Лови коллегу и Прыжки — 3 уровня сложности, рекорды команды.</p></div></div><button class="btn gold" id="playGame" style="margin-top:14px">Zagraj</button></div>'+
  '<div class="note" style="text-align:center">Wyniki zapisują się pod Twoim imieniem z grafiku. Tylko osoby z rolą Beta Tester widzą tę zakładkę. Bez tej roli zakładka znika.</div>';}
async function loadGameHtml(){const r=await api({action:'game',token:S.token});if(!r.html)throw new Error('Serwer nie zwrócił gry.');return r.html;}
function openGame(){
 if(!S.game){toast('Gra jest tylko dla roli Beta Tester.');return;}
 closeGame();const ov=document.createElement('div');ov.className='gov';ov.id='gov';ov.innerHTML='<div class="gmsg">Ładuję grę…</div>';document.body.appendChild(ov);
 window.gameBridge={me:myName()||S.login,close:closeGame,
  save:o=>api({action:'gameSave',token:S.token,game:o.game,level:o.level,score:o.score}).then(r=>({best:r.best,record:r.record,top:r.top})),
  top:o=>api({action:'gameTop',token:S.token,game:o.game,level:o.level}).then(r=>r.top)};
 loadGameHtml().then(html=>{if(!$('gov'))return;const f=document.createElement('iframe');f.title='Gra';f.srcdoc=html;ov.innerHTML='';ov.appendChild(f);})
  .catch(e=>{if(!$('gov'))return;const m=netErr(e)?'Brak internetu — gra potrzebuje połączenia przy starcie.':e.message;
   if(/Beta Tester/.test(m)){S.game=false;store.set('game',false);drawTabs();}
   ov.innerHTML='<div class="gmsg">'+esc(m)+'<br><button type="button" id="govX">Zamknij</button></div>';$('govX').onclick=()=>{closeGame();render();};});
 history.pushState({game:1},'','#gra');}
function closeGame(){const g=$('gov');if(g)g.remove();window.gameBridge=null;}
window.addEventListener('popstate',()=>{if($('gov'))closeGame();});

/* ---------- Konto ---------- */
function vAccount(){
 const me=myName(),standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone,th=store.get('theme','auto');
 const ios=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 return '<div class="prof st1">'+avaHtml(me||S.login)+'<div><b>'+esc(me||S.login)+'</b><small>login: '+esc(S.login)+(S.me?'':(me?' · wybrane na tym telefonie':''))+'</small></div></div>'+
  '<div class="card st2" style="margin-top:18px"><div class="how">Zdjęcie, imię w grafiku i hasło zmieniasz w hubie: <b>Moje konto</b>. Telefon pobierze zmiany sam.</div></div>'+
  '<div class="card st3"><div class="row"><span><i>🎨</i>Motyw</span><div class="seg" id="thSeg">'+[['auto','Auto'],['light','Jasny'],['dark','Ciemny']].map(x=>'<button data-th="'+x[0]+'" class="'+(th===x[0]?'on':'')+'">'+x[1]+'</button>').join('')+'</div></div>'+
  '<div class="row"><span><i>🔄</i>Aktualizacja</span><b>'+esc(S.syncedAt?new Date(S.syncedAt).toLocaleString('pl-PL',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'—')+'</b></div>'+
  '<div class="row"><span><i>📱</i>Wersja</span><b>'+VERSION+(DEMO?' · demo':'')+'</b></div></div>'+
  (standalone?'':'<div class="card how"><h3>Dodaj do ekranu początkowego</h3>'+(ios?'<ol><li>W Safari dotknij <b>Udostępnij</b> (kwadrat ze strzałką).</li><li>Wybierz <b>Do ekranu początkowego</b>.</li><li>Otwieraj grafik z nowej ikony — jak zwykłą aplikację.</li></ol>':'<ol><li>Otwórz menu przeglądarki (⋮).</li><li>Wybierz <b>Zainstaluj aplikację</b> lub <b>Dodaj do ekranu głównego</b>.</li></ol>')+'</div>')+
  (S.me?'':(me?'<div class="card"><button class="btn ghost" id="clrMe">Zmień, kim jestem w grafiku</button></div>':''))+
  '<div class="card"><div class="row"><span><i>📝</i>Moje zadania i notatki</span><b>'+Object.keys(notesAll()).length+' dni</b></div><div class="note" style="margin-top:0">Zapisane tylko na tym telefonie, dla loginu <b>'+esc(S.login)+'</b>. Inna osoba zalogowana na tym telefonie ich nie zobaczy; zmiana osoby w grafiku w hubie ich nie przenosi.</div>'+(Object.keys(notesAll()).length?'<button class="btn ghost" id="clrNotes" style="margin-top:10px">Usuń moje notatki z telefonu</button>':'')+'</div>'+
  '<button class="btn danger" id="outBtn">Wyloguj się</button><div class="note" style="text-align:center">Po wylogowaniu grafik zniknie z tego telefonu. Twoje notatki zostaną (zobaczysz je po ponownym zalogowaniu tym samym loginem).</div>';
}

/* ---------- day sheet ---------- */
function openDay(iso){
 const data=S.months[keyOf(iso)],r=data&&dayRow(data,iso);if(!data)return;
 closeSheet();const ov=document.createElement('div');ov.className='ov';ov.id='ov';
 const sh=document.createElement('div');sh.className='sheet';sh.id='sheet';sh.setAttribute('role','dialog');sh.setAttribute('aria-modal','true');
 const i=myIdx(data),c=r&&i>=0?code(r.codes[i]):null;
 sh.innerHTML='<div class="sheet-h k-'+(c?c.k:'X')+'"><div class="grab"></div><h4>'+esc(plLong(iso))+'</h4><div class="sub">'+(c?'Ty: <b>'+esc(c.work?(c.k==='I'?'Dniówka':'Nocka'):c.desc)+'</b>'+(c.ot?' · nadgodziny':''):'Ciebie nie ma w grafiku')+(r&&(r.obsI||r.obsII)?' · obsada I: '+esc(r.obsI||'–')+', II: '+esc(r.obsII||'–'):'')+'</div></div><div id="shNotes">'+notesBlock(iso)+'</div>'+whoHtml(r,data);
 document.body.append(ov,sh);ov.onclick=closeSheet;
 const redraw=()=>{const box=sh.querySelector('#shNotes');if(!box)return;box.innerHTML=notesBlock(iso);bindNotes(box,iso,()=>{redraw();if(S.tab!=='konto')render();});};bindNotes(sh,iso,()=>{redraw();if(S.tab!=='konto')render();});
 // swipe down to close
 let y0=null,dy=0;sh.addEventListener('touchstart',e=>{if(sh.scrollTop<=0)y0=e.touches[0].clientY;},{passive:true});
 sh.addEventListener('touchmove',e=>{if(y0==null)return;dy=Math.max(0,e.touches[0].clientY-y0);sh.style.transform='translateY('+dy+'px)';},{passive:true});
 sh.addEventListener('touchend',()=>{if(y0==null)return;if(dy>90)closeSheet();else{sh.style.transition='transform .2s';sh.style.transform='';setTimeout(()=>sh.style.transition='',220);}y0=null;dy=0;});
}
function closeSheet(){$('ov')?.remove();$('sheet')?.remove();}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheet();});

/* ---------- events ---------- */
function bind(){
 const m=$('main');const hh=$('headHome');if(hh&&S.tab!=='dzis'){hh.style.cursor='pointer';hh.onclick=home;}const rf=$('ringFg');if(rf)requestAnimationFrame(()=>requestAnimationFrame(()=>{rf.style.strokeDashoffset=rf.dataset.off;}));
 m.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>openDay(b.dataset.day));
 if(S.tab==='dzis')bindNotes(m,todayIso(),render);
 const pg=$('playGame');if(pg)pg.onclick=openGame;
 const cn=$('clrNotes');if(cn)cn.onclick=e=>{const b=e.currentTarget;if(b.dataset.arm!=='1'){b.dataset.arm='1';b.textContent='Na pewno usunąć? Dotknij jeszcze raz';return;}store.del(nKey());toast('Notatki usunięte z tego telefonu.');render();};
 m.querySelectorAll('[data-me]').forEach(b=>b.onclick=()=>{store.set('localMe',b.dataset.me);render();});
 m.querySelectorAll('[data-mo]').forEach(b=>b.onclick=()=>{const ms=cur().months||[],i=ms.findIndex(x=>x.key===S.key),n=ms[i+(+b.dataset.mo)];if(!n)return;
  if(S.months[n.key]){S.key=n.key;render();load(n.key,true);}else{S.key=n.key;render();load(n.key);}});
 m.querySelectorAll('[data-th]').forEach(b=>b.onclick=()=>{store.set('theme',b.dataset.th);setTheme();render();});
 $('outBtn')&&($('outBtn').onclick=e=>{const b=e.currentTarget;if(b.dataset.arm!=='1'){b.dataset.arm='1';b.textContent='Na pewno? Dotknij jeszcze raz';setTimeout(()=>{if(b.isConnected){b.dataset.arm='';b.textContent='Wyloguj się';}},3500);return;}logout();});
 $('clrMe')&&($('clrMe').onclick=()=>{store.del('localMe');go('dzis');});
 const tw=$('tgWrap'),tt=$('tgToday');if(tw){tw.scrollLeft=0;if(tt)tw.scrollTop=Math.max(0,tt.offsetTop-80);}
}
function setTheme(){const t=store.get('theme','auto'),dark=t==='dark'||(t==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);
 document.documentElement.dataset.theme=dark?'dark':'light';}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change',()=>{setTheme();});
let tT=0;function toast(msg){document.querySelector('.toast')?.remove();const t=document.createElement('div');t.className='toast';t.textContent=msg;document.body.appendChild(t);clearTimeout(tT);tT=setTimeout(()=>t.remove(),3200);}
// refresh when the app comes back to the screen (> 2 min since last sync)
let hiddenAt=0;
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){hiddenAt=Date.now();return;}
 if(!S.token)return;if(hiddenAt&&Date.now()-hiddenAt>5*60000&&$('main'))home();
 if(!S.syncedAt||Date.now()-Date.parse(S.syncedAt)>120000)load(keyOf(todayIso()),true);});
window.addEventListener('online',()=>{if(S.token)load(S.key,true);});

/* ---------- service worker + update banner ---------- */
if('serviceWorker' in navigator&&location.protocol!=='file:'){
 navigator.serviceWorker.register('sw.js').then(reg=>{
  const ask=w=>{if(!w||!navigator.serviceWorker.controller)return;const b=document.createElement('div');b.className='update';b.innerHTML='✨ Jest nowa wersja aplikacji.<button>Odśwież</button>';
   b.querySelector('button').onclick=()=>w.postMessage('skipWaiting');document.body.appendChild(b);};
  if(reg.waiting)ask(reg.waiting);
  reg.addEventListener('updatefound',()=>{const w=reg.installing;w&&w.addEventListener('statechange',()=>{if(w.state==='installed')ask(w);});});
  let reloaded=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!reloaded){reloaded=true;location.reload();}});
 }).catch(()=>{});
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
