(function(){
'use strict';
/* SZZ1 · Grafik v3 — grafik zmian, planer i statystyki.
   Serwer (Apps Script) bez zmian: używamy tylko akcji „login” i „schedule”.
   Zadania i notatki są tylko na telefonie (localStorage), osobno dla każdego loginu. */
const CFG=window.SZZ1_CONFIG||{};
const DEMO=!CFG.API_URL||/[?&]demo\b/.test(location.search);
const VERSION='5.2.0';
const $=id=>document.getElementById(id);
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={get(k,d){try{const v=localStorage.getItem('szz1.'+k);return v==null?d:JSON.parse(v);}catch(e){return d;}},
 set(k,v){try{localStorage.setItem('szz1.'+k,JSON.stringify(v));return true;}catch(e){return false;}},
 del(k){try{localStorage.removeItem('szz1.'+k);}catch(e){}}};
// v3: zdjęcia i gra usunięte — sprzątamy stare dane z telefonu
['avatar','game','beta','admin'].forEach(store.del);
// muzyka usunięta (v5) — sprzątamy jej dane z telefonu
try{Object.keys(localStorage).filter(k=>k.startsWith('szz1m.')).forEach(k=>localStorage.removeItem(k));if(window.caches)caches.delete('szz1-music-v1').catch(()=>{});}catch(e){}
// v3.1 (RODO): stary zapis grafiku miał powody nieobecności i nadgodziny wszystkich osób — kasujemy go raz
if(!store.get('rodo1',false)){store.del('months');store.set('rodo1',true);}
/* RODO: o innych osobach telefon wie tylko, czy mają dniówkę albo nockę.
   Powody nieobecności, urlopy i nadgodziny innych osób są usuwane przed zapisem (a docelowo już na serwerze — plik server/rodo.gs). */
const PRIV=v=>{const u=String(v||'').trim().toUpperCase().replace(/\s+/g,' ');return /^I( 100%)?$/.test(u)?'I':/^II( 100%)?$/.test(u)?'II':'';};
function privatize(data,me){if(!data||!Array.isArray(data.people)||!Array.isArray(data.days))return data;
 const i=me?data.people.findIndex(p=>p.name===me):-1;
 data.days.forEach(r=>{r.codes=(r.codes||[]).map((c,j)=>j===i?c:PRIV(c));});return data;}

/* ---------- kody zmian ---------- */
const DESC={I:'Dniówka',II:'Nocka',UW:'Urlop wypoczynkowy',UZ:'Urlop na żądanie',L4:'Chorobowe',UO:'Opiekuńczy',SW:'Siła wyższa',KREW:'Dawstwo krwi',UU:'Urlop urodzinowy',MP:'Badania medycyny pracy',W:'Wolne',WYJ:'Wyjazd'};
function code(raw){const s=String(raw||'').trim();if(!s)return null;const u=s.toUpperCase().replace(/\s+/g,' ');
 if(u==='I'||u==='I 100%')return {k:'I',work:1,ot:u!=='I',label:u==='I'?'I':'I+',desc:u==='I'?'Dniówka':'Dniówka · nadgodziny'};
 if(u==='II'||u==='II 100%')return {k:'II',work:1,ot:u!=='II',label:u==='II'?'II':'II+',desc:u==='II'?'Nocka':'Nocka · nadgodziny'};
 if(DESC[u]&&u!=='W')return {k:u,label:u,desc:DESC[u],abs:1};
 if(u==='W'||u==='WOLNE')return {k:'W',label:'W',desc:'Wolne',off:1};
 if(/^WYJAZD/.test(u))return {k:'WYJ',label:'WYJ',desc:'Wyjazd'};
 return {k:'X',label:s.slice(0,5),desc:s};}
const codeName=c=>c.k==='I'?'Dniówka':c.k==='II'?'Nocka':c.desc;
const word=c=>!c?'bez zmiany':c.work?(c.k==='I'?'dniówka':'nocka'):c.off?'wolne':c.desc.toLowerCase();
const TINY={KREW:'KR',WYJ:'WY'};
const tiny=c=>TINY[c.k]||(c.k==='X'?c.label.slice(0,2):c.label);
const ORD=Object.keys(DESC),sorted=u=>Object.values(u).sort((a,b)=>(ORD.indexOf(a.k)+1||99)-(ORD.indexOf(b.k)+1||99));

/* ---------- daty ---------- */
const hue=s=>{let h=0;for(const ch of String(s))h=(h*37+ch.charCodeAt(0))%360;return h;};
const ini=n=>String(n||'').split(/[\s._-]+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase()||'?';
const DOW=['Nd','Pn','Wt','Śr','Cz','Pt','So'],DOWL=['niedziela','poniedziałek','wtorek','środa','czwartek','piątek','sobota'];
const MONN=['styczeń','luty','marzec','kwiecień','maj','czerwiec','lipiec','sierpień','wrzesień','październik','listopad','grudzień'];
const MON=['stycznia','lutego','marca','kwietnia','maja','czerwca','lipca','sierpnia','września','października','listopada','grudnia'];
const pad=n=>String(n).padStart(2,'0');
const isoOf=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const dOf=iso=>{const m=String(iso).split('-');return new Date(+m[0],+m[1]-1,+m[2],12);};
const todayIso=()=>isoOf(new Date());
const addDays=(iso,n)=>{const d=dOf(iso);d.setDate(d.getDate()+n);return isoOf(d);};
const keyOf=iso=>String(iso).slice(0,7);
const plLong=iso=>{const d=dOf(iso);return DOWL[d.getDay()]+', '+d.getDate()+' '+MON[d.getMonth()];};
const shortD=iso=>{const d=dOf(iso);return DOW[d.getDay()].toLowerCase()+' '+d.getDate()+'.'+pad(d.getMonth()+1);};
const relD=iso=>{const t=todayIso();return iso===t?'dziś':iso===addDays(t,1)?'jutro':iso===addDays(t,-1)?'wczoraj':shortD(iso);};
const timeOf=t=>{const d=new Date(t);return isNaN(d)?'':pad(d.getHours())+':'+pad(d.getMinutes());};
const mondayOf=iso=>addDays(iso,-((dOf(iso).getDay()+6)%7));
const pl=(n,a,b,c)=>n+' '+(n===1?a:(n%10>=2&&n%10<=4&&(n%100<10||n%100>=20))?b:c);
const cap=s=>String(s).replace(/^./,x=>x.toUpperCase());

/* ---------- stan ---------- */
const S={avatar:store.get('myAvatar',''),avatars:store.get('avatars',{}),token:store.get('token',''),login:store.get('login',''),me:store.get('me',''),
 months:store.get('months',{}),key:'',tab:'dzis',busy:false,offline:false,syncedAt:store.get('syncedAt',''),
 gview:store.get('gview','me'),bdays:store.get('bdays',[]),whoDay:'tod',week:0,pfilter:store.get('pfilter','all'),qaDate:''};
const myName=()=>S.me||store.get('localMe','');

/* ---------- API ---------- */
function api(body){
 if(DEMO)return demoApi(body);
 return fetch(CFG.API_URL,{method:'POST',body:JSON.stringify(body),redirect:'follow',cache:'no-store'})
  .then(r=>{if(!r.ok)throw new Error('Serwer odpowiedział '+r.status+'.');return r.json();})
  .then(j=>{if(!j||!j.ok){const m=(j&&j.error)||'Nieznany błąd.';if(/^AUTH:/.test(m)){logout(true);throw new Error('Sesja wygasła — zaloguj się ponownie.');}throw new Error(m);}return j;});
}
const netErr=e=>/Failed to fetch|NetworkError|Load failed|network/i.test(String(e&&e.message||e));

/* ---------- ikony ---------- */
const ICON={
 home:'<path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9v10.5a1 1 0 0 0 1 1H10v-6h4v6h3.5a1 1 0 0 0 1-1V9"/>',
 plan:'<rect x="4" y="3.5" width="16" height="17" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/>',
 cal:'<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
 chart:'<path d="M4 20h16"/><rect x="5.5" y="11" width="3" height="6" rx="1"/><rect x="10.5" y="6" width="3" height="11" rx="1"/><rect x="15.5" y="13" width="3" height="4" rx="1"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>',
 ref:'<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
 prev:'<path d="M15 5l-7 7 7 7"/>',next:'<path d="M9 5l7 7-7 7"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 star:'<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
 check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
 clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
 arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
 dl:'<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
 users:'<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17.5" cy="9" r="2.6"/><path d="M16.5 14.2c2.6.2 4.5 2.6 4.5 5.8"/>',
 note:'<path d="M5 4h10l4 4v12H5z"/><path d="M14 4v5h5M8 13h8M8 17h5"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M2.5 12h2M19.5 12h2M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
 moon:'<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
 beach:'<path d="M4 20h16"/><path d="M12 20V9"/><path d="M4.5 9a7.5 7.5 0 0 1 15 0z"/>',
 off:'<path d="M3 3l18 18M8.5 15.5a5 5 0 0 1 7 0M5 12a10 10 0 0 1 4-2.4M14.5 9.4A10 10 0 0 1 19 12M12 19h.01"/>',
 move:'<path d="M4 12h12M12 6l6 6-6 6"/><path d="M20 5v14"/>',
 cake:'<path d="M4 20.5h16"/><path d="M5.5 20.5v-7a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v7"/><path d="M5.5 15.5c1.2 1 2.4 1 3.2 0s2-1 2.8 0 2 1 2.8 0 2-1 3.2 0"/><path d="M12 11.5V8"/><path d="M12 3.5c1 1.2 1.3 2.4 0 3.5-1.3-1.1-1-2.3 0-3.5z"/>',
 alert:'<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4M12 17h.01"/>'};
const ic=(k,c)=>'<svg class="ic'+(c?' '+c:'')+'" viewBox="0 0 24 24" aria-hidden="true">'+ICON[k]+'</svg>';
const pill=c=>'<span class="pill k-'+c.k+'">'+esc(c.label)+'</span>';
const photoOf=name=>(S.avatars&&safeImg(S.avatars[name]))||(name&&name===myName()&&S.avatar)||'';
const ava=name=>{const u=photoOf(name);return u?'<span class="ava photo" style="background-image:url(&quot;'+esc(u)+'&quot;)"></span>':'<span class="ava" style="--h:'+hue(name)+'">'+esc(ini(name))+'</span>';};

/* ---------- logowanie ---------- */
const LOGO='<svg class="logo" viewBox="0 0 60 60" aria-hidden="true"><rect x="4" y="10" width="52" height="46" rx="10" fill="#fff"/><path d="M4 20a10 10 0 0 1 10-10h32a10 10 0 0 1 10 10v5H4z" fill="#FFB511"/><rect x="16" y="3" width="6" height="14" rx="3" fill="#fff"/><rect x="38" y="3" width="6" height="14" rx="3" fill="#fff"/><g fill="#C9CDE0"><rect x="12" y="32" width="8" height="7" rx="2"/><rect x="26" y="32" width="8" height="7" rx="2"/><rect x="12" y="43" width="8" height="7" rx="2"/><rect x="26" y="43" width="8" height="7" rx="2"/></g><rect x="40" y="32" width="8" height="7" rx="2" fill="#2175D9"/></svg>';
function drawLogin(msg){
 setTheme(true);document.querySelector('.update')?.remove();
 $('app').innerHTML='<div class="login"><div class="login-in"><div class="login-hd">'+LOGO+'<h1>Grafik zespołu<span>SZZ1 · Desk Team</span></h1><p>Zmiany, planer i kto jest dziś w biurze — w jednym miejscu.</p></div>'+
  '<form id="lf" class="login-card" autocomplete="on"><label class="fld"><span>Login (taki jak w hubie)</span><input id="lLogin" name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="next" value="'+esc(S.login)+'" required></label>'+
  '<label class="fld"><span>Hasło</span><span class="pw"><input id="lPw" name="password" type="password" autocomplete="current-password" enterkeyhint="go" required><button type="button" id="lEye">pokaż</button></span></label>'+
  '<button class="btn gold" id="lBtn" type="submit">Zaloguj się</button><div class="err" id="lErr" role="alert">'+esc(msg||'')+'</div>'+
  '<div class="login-foot">Hasło ustawiasz w hubie: <b>Moje konto → Hasło do aplikacji na telefon</b>.'+(DEMO?'<br><b>Tryb demo</b> — wpisz cokolwiek.':'')+'</div></form></div></div>';
 $('lEye').onclick=()=>{const p=$('lPw');p.type=p.type==='password'?'text':'password';$('lEye').textContent=p.type==='password'?'pokaż':'ukryj';};
 $('lf').onsubmit=e=>{e.preventDefault();const login=$('lLogin').value.trim().toLowerCase(),pw=$('lPw').value;if(!login||!pw)return;
  const b=$('lBtn');b.disabled=true;b.innerHTML='<span class="spin"></span>Loguję…';$('lErr').textContent='';
  api({action:'login',login:login,password:pw}).then(r=>{if(r.login!==S.login)store.del('localMe');
   S.token=r.token;S.login=r.login;S.me=r.grafikName||'';store.set('token',S.token);store.set('login',S.login);store.set('me',S.me);
   buzz(10);start();})
   .catch(err=>{if(!$('lBtn'))return;b.disabled=false;b.textContent='Zaloguj się';$('lErr').textContent=netErr(err)?'Brak internetu albo serwer nie odpowiada.':err.message;});};
}
function logout(expired){closeSheet();['token','me','months','syncedAt','bdays','myAvatar','avatars'].forEach(store.del);Object.assign(S,{avatar:'',avatars:{},token:'',me:'',months:{},syncedAt:'',bdays:[],beta:false});drawLogin(expired?'Sesja wygasła — zaloguj się ponownie.':'');}
// tylko własne zdjęcie z huba; adres musi być https albo data:image (nie wstawiamy nic innego do CSS)
const safeImg=u=>{u=String(u||'');return /^(https:\/\/|data:image\/)[^"'()\s<>]+$/.test(u)?u:'';};
const buzz=n=>{try{if(navigator.vibrate)navigator.vibrate(n);}catch(e){}};

/* ---------- dane ---------- */
function load(key,quiet,bg){
 const known=S.months[key||S.key||''];
 if(!quiet){S.busy=true;spinRefresh(true);}
 return api({action:'schedule',token:S.token,month:key||'',hash:known&&known.hash||''}).then(r=>{
  const d=r.data||{};let data;
  S.me=r.me||S.me;if(r.avatars&&typeof r.avatars==='object'){const o={};Object.keys(r.avatars).forEach(k=>{const u=safeImg(r.avatars[k]);if(u)o[k]=u;});S.avatars=o;store.set('avatars',o);}if(r.avatar!==undefined){const a=safeImg(r.avatar);if(a!==S.avatar){S.avatar=a;store.set('myAvatar',a);}}
  if(d.same&&S.months[d.key])data=S.months[d.key];else{data=privatize(d,S.me);S.months[d.key]=data;}
  if(!bg)S.key=data.key;if(Array.isArray(r.birthdays)){S.bdays=r.birthdays;store.set('bdays',S.bdays);}else if(!bg)loadBdays();
  S.offline=false;S.syncedAt=new Date().toISOString();
  const ks=Object.keys(S.months).sort();while(ks.length>4){delete S.months[ks.shift()];}
  store.set('months',S.months);store.set('me',S.me);store.set('syncedAt',S.syncedAt);
  if(!quiet){S.busy=false;spinRefresh(false);}if(!bg)prefetchNext();render();
 }).catch(e=>{if(!quiet){S.busy=false;spinRefresh(false);}if(!S.token)return;if(bg)return;
  if(netErr(e)){S.offline=true;render();if(!quiet)toast('Brak internetu — pokazuję ostatni zapisany grafik.');}
  else{toast(e.message);render();}});
}
const cur=()=>S.months[S.key]||null;
/* urodziny: osobny mały serwer (dat nie ma w publicznym kodzie); pytamy najwyżej raz na 6 godzin */
let bdAt=0;
function loadBdays(){const url=CFG.BDAY_URL;if(DEMO||!url||!S.token||Date.now()-bdAt<216e5)return;bdAt=Date.now();
 fetch(url,{method:'POST',body:JSON.stringify({token:S.token}),redirect:'follow',cache:'no-store'}).then(r=>r.json()).then(j=>{
  if(!j||!j.ok||!Array.isArray(j.birthdays))return;const n=j.birthdays.filter(x=>x&&x.name&&/^\d\d-\d\d$/.test(x.date)).map(x=>({name:String(x.name),date:x.date}));
  if(JSON.stringify(n)!==JSON.stringify(S.bdays)){S.bdays=n;store.set('bdays',n);render();}}).catch(()=>{bdAt=0;});}
/* sąsiedni miesiąc pobieramy w tle — planer, panel dnia i „Kto pracuje” działają też na przełomie miesięcy */
const pf={};
function monthList(){const k=Object.keys(S.months);for(const x of k){const ms=S.months[x]&&S.months[x].months;if(ms&&ms.length)return ms.map(m=>m.key);}return [];}
function need(key){if(!key||S.months[key]||pf[key]||!S.token)return null;if(!DEMO&&!monthList().includes(key))return null;
 pf[key]=load(key,true,true).finally(()=>{setTimeout(()=>{delete pf[key];},30000);});return pf[key];}
function prefetchNext(){const t=todayIso();need(keyOf(addDays(t,-dOf(t).getDate()+32)));if(dOf(t).getDate()<=7)need(keyOf(addDays(t,-dOf(t).getDate())));}
const dayRow=(data,iso)=>data&&data.days.find(d=>d.date===iso)||null;
function myIdx(data){const n=myName();return data?data.people.findIndex(p=>p.name===n):-1;}
function myCode(iso){const d=S.months[keyOf(iso)];if(!d)return undefined;const i=myIdx(d),r=dayRow(d,iso);if(i<0||!r)return undefined;return code(r.codes[i]);}

/* ---------- zadania i notatki (tylko telefon) ----------
   Format: {"2026-12-18": {n:"notatka", t:[{id, x:"tekst", h:"07:30", d:true, p:1}]}}  p = ważne */
const nKey=()=>'notes.'+String(S.login||'').toLowerCase();
function notesAll(){return S.login?store.get(nKey(),{}):{};}
function notesDay(iso){const d=notesAll()[iso];return {n:(d&&d.n)||'',t:(d&&Array.isArray(d.t))?d.t:[]};}
function notesSave(iso,d){if(!S.login)return;const all=notesAll();if(!d.n&&!d.t.length)delete all[iso];else all[iso]={n:d.n,t:d.t};
 if(!store.set(nKey(),all))toast('Brak miejsca na telefonie — nie zapisano.');}
const openCount=iso=>notesDay(iso).t.filter(x=>!x.d).length;
const hasNotes=iso=>{const d=notesDay(iso);return d.t.length>0||!!d.n;};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function overdue(){const t=todayIso(),all=notesAll(),out=[];Object.keys(all).sort().forEach(iso=>{if(iso>=t)return;(all[iso].t||[]).forEach(x=>{if(!x.d)out.push([iso,x]);});});return out;}
const taskSort=(a,b)=>((a.d?1:0)-(b.d?1:0))||((b.p?1:0)-(a.p?1:0));
function taskLi(iso,x,o){
 return '<li class="tk'+(x.d?' done':'')+(x.p?' imp':'')+'" data-iso="'+iso+'" data-id="'+esc(x.id)+'">'+
  '<button class="tk-chk" data-act="tg" aria-label="'+(x.d?'Oznacz jako niezrobione':'Oznacz jako zrobione')+'">'+ic('check')+'</button>'+
  '<span class="tk-x">'+esc(x.x)+(o&&o.date?'<small>'+ic('cal')+esc(relD(iso))+'</small>':'')+'</span>'+
  (o&&o.move?'<button class="tk-b" data-act="mv" aria-label="Przenieś na dziś">'+ic('move')+'</button>':'')+
  '<button class="tk-b star" data-act="st" aria-label="'+(x.p?'Zwykłe':'Ważne')+'" aria-pressed="'+!!x.p+'">'+ic('star')+'</button>'+
  '<button class="tk-b" data-act="rm" aria-label="Usuń">'+ic('x')+'</button></li>';}
function taskList(iso,list,o){return list.length?'<ul class="todo">'+list.slice().sort(taskSort).map(x=>taskLi(iso,x,o)).join('')+'</ul>':'';}
function composer(id,iso,o){o=o||{};
 return '<form class="add" id="'+id+'" data-iso="'+(iso||'')+'"><span class="add-plus">'+ic('plus')+'</span><input class="add-x" id="'+id+'X" placeholder="'+esc(o.ph||'Dodaj zadanie')+'" aria-label="Nowe zadanie" maxlength="160" enterkeyhint="done" autocomplete="off"><button type="submit" class="add-go" aria-label="Dodaj">'+ic('arrow')+'</button></form>';}
// notatka jak żółta karteczka: dotknij i pisz, zapis sam
function sticky(id,iso,txt){return '<label class="sticky'+(txt?' has':'')+'"><span class="st-h">'+ic('note')+'Notatka</span><textarea class="noteta" id="'+id+'" rows="2" placeholder="Dotknij i napisz — np. kod do szafki, kto zastępuje…" aria-label="Notatka na '+esc(plLong(iso))+'" maxlength="2000">'+esc(txt)+'</textarea></label>';}
/* jedna obsługa zadań dla każdego miejsca (ekran i panel dnia) */
function bindTasks(root,after){
 root.querySelectorAll('.tk [data-act]').forEach(b=>b.onclick=e=>{e.stopPropagation();const li=b.closest('.tk'),iso=li.dataset.iso,id=li.dataset.id,d=notesDay(iso),x=d.t.find(y=>y.id===id);if(!x)return;const a=b.dataset.act;
  if(a==='tg'){x.d=!x.d;if(x.d)buzz(8);notesSave(iso,d);}
  else if(a==='st'){x.p=x.p?0:1;notesSave(iso,d);}
  else if(a==='rm'){d.t=d.t.filter(y=>y!==x);notesSave(iso,d);toast('Usunięto zadanie.',{label:'Cofnij',fn:()=>{const e2=notesDay(iso);e2.t.push(x);notesSave(iso,e2);after();}});}
  else if(a==='mv'){d.t=d.t.filter(y=>y!==x);notesSave(iso,d);const t=notesDay(todayIso());t.t.push(x);notesSave(todayIso(),t);}
  after();});
 root.querySelectorAll('form.add').forEach(f=>{
  f.onsubmit=e=>{e.preventDefault();const i=f.querySelector('.add-x'),x=i.value.trim();if(!x){i.focus();return;}
   const iso=f.dataset.iso||todayIso(),d=notesDay(iso);
   d.t.push({id:uid(),x:x});notesSave(iso,d);buzz(6);i.value='';
   after(true);};});
}
function bindNote(n,iso){let tm=0;const fit=()=>{n.style.height='auto';n.style.height=Math.max(52,n.scrollHeight)+'px';n.closest('.sticky')?.classList.toggle('has',!!n.value.trim());};requestAnimationFrame(fit);const key=nKey(),put=()=>{clearTimeout(tm);if(nKey()!==key)return;const d=notesDay(iso),v=n.value.trim();if(d.n!==v){d.n=v;notesSave(iso,d);}};
 n.oninput=()=>{fit();clearTimeout(tm);tm=setTimeout(put,400);};n.onblur=put;return put;}

/* ---------- powłoka ---------- */
const TABS_ALL=[['dzis','Dziś','home'],['plan','Planer','plan'],['grafik','Grafik','cal'],['liczby','Liczby','chart']];
const tabsNow=()=>TABS_ALL;
const routes=()=>['dzis','plan','grafik','liczby','konto'];
let started=false,lastTab='';
function start(){
 setTheme();lastTab='';
 $('app').innerHTML='<header class="top"><div class="top-in"><span class="top-t" id="tTitle"></span>'+
  '<button class="ibtn" id="tRef" aria-label="Odśwież">'+ic('ref')+'</button><button class="me-btn" id="tMe" aria-label="Konto"></button></div></header>'+
  '<main id="main"></main><nav class="tabs" id="tabsNav" aria-label="Menu"></nav>';
 drawTabs();
 $('tRef').onclick=()=>load(S.key);$('tMe').onclick=()=>go('konto');
 const h=location.hash.slice(1);S.tab=routes().includes(h)?h:'dzis';history.replaceState(null,'','#'+S.tab);
 const k=keyOf(todayIso());S.key=S.months[k]?k:(Object.keys(S.months).sort().pop()||'');
 render();load(k);
 if(!started){started=true;let day=todayIso();setInterval(()=>{if(S.token&&day!==todayIso()){day=todayIso();render();}},60000);}
}
function drawTabs(){const n=$('tabsNav');if(!n)return;const T=tabsNow();n.innerHTML='<div class="tabs-in">'+T.map(t=>'<button class="tab" data-tab="'+t[0]+'">'+ic(t[2])+'<span>'+t[1]+'</span></button>').join('')+'</div>';n.classList.toggle('five',T.length>4);
 n.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{buzz(5);go(b.dataset.tab);});markTab();}
function markTab(){document.querySelectorAll('.tab').forEach(b=>{const on=b.dataset.tab===S.tab;b.classList.toggle('on',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
 const m=$('tMe');if(m)m.classList.toggle('on',S.tab==='konto');}
function home(){const k=keyOf(todayIso());closeSheet(false);S.tab='dzis';if(S.months[k])S.key=k;history.replaceState(null,'','#dzis');render();window.scrollTo(0,0);}
function go(t){if(t==='dzis'&&S.tab!=='dzis'){home();return;}if(S.tab===t){window.scrollTo({top:0,behavior:'smooth'});return;}closeSheet(false);S.tab=t;if(t==='plan'){S.week=0;S.pday=todayIso();}history.replaceState(null,'','#'+t);window.scrollTo(0,0);render();}
window.addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(S.token&&routes().includes(h)&&h!==S.tab){S.tab=h;render();}});
function spinRefresh(on){const b=$('tRef');if(b)b.classList.toggle('spinning',!!on);}
function render(){
 const m=$('main');if(!m)return;
 markTab();
 const me=myName(),mb=$('tMe');mb.textContent=S.avatar?'':ini(me||S.login);mb.style.setProperty('--h',hue(me||S.login));mb.style.backgroundImage=S.avatar?'url("'+S.avatar+'")':'';mb.classList.toggle('photo',!!S.avatar);
 $('tTitle').textContent=({dzis:'Dziś',plan:'Planer',grafik:'Grafik',liczby:'Liczby',konto:'Konto'})[S.tab]||'';
 const rb=$('tRef');rb.classList.toggle('off',!!S.offline);rb.title=S.offline?'Offline · dane z '+timeOf(S.syncedAt):(S.syncedAt?'Zaktualizowano '+timeOf(S.syncedAt):'');
 // odświeżenie w tle nie może skasować tekstu, który ktoś właśnie wpisuje
 const same=lastTab===S.tab,keep={};let foc='';
 if(same){m.querySelectorAll('input[id],textarea[id]').forEach(e=>{if(e.type!=='checkbox'&&e.type!=='date')keep[e.id]=e.value;});if(document.activeElement&&m.contains(document.activeElement))foc=document.activeElement.id;}
 if(!routes().includes(S.tab))S.tab='dzis';if(location.hash.slice(1)!==S.tab)history.replaceState(null,'','#'+S.tab);
 const v=({dzis:vToday,plan:vPlan,grafik:vGrafik,liczby:vStats,konto:vAccount}[S.tab]||vToday)();
 m.innerHTML='<div class="page'+(same?'':' enter')+'">'+(v.head?'<div class="ph">'+v.head+'</div>':'')+(S.offline?'<div class="offline">'+ic('off')+'<span>Brak internetu. Grafik zapisany o '+esc(timeOf(S.syncedAt))+'.</span></div>':'')+v.body+'</div>';
 Object.keys(keep).forEach(id=>{const e=$(id);if(e&&keep[id])e.value=keep[id];});
 bind(!same);if(foc&&$(foc))$(foc).focus({preventScroll:true});
 lastTab=S.tab;
}
const skel='<div class="skel big"></div><div class="skel"></div><div class="skel"></div>';
function hello(){const h=new Date().getHours(),me=myName();return (h<5?'Dobranoc':h<12?'Dzień dobry':h<18?'Cześć':'Dobry wieczór')+(me?', '+me:'');}

/* ---------- ilustracje na karcie dnia ---------- */
function illu(c){const k=c?c.k:'X',s=b=>'<svg viewBox="0 0 96 96" aria-hidden="true">'+b+'</svg>';
 if(k==='I')return s('<circle cx="48" cy="48" r="40" fill="#fff" opacity=".12"/><g stroke="#FFD36B" stroke-width="5" stroke-linecap="round">'+Array.from({length:8},(_,i)=>{const a=i*Math.PI/4;return '<path d="M'+(48+Math.cos(a)*27).toFixed(1)+' '+(48+Math.sin(a)*27).toFixed(1)+'L'+(48+Math.cos(a)*35).toFixed(1)+' '+(48+Math.sin(a)*35).toFixed(1)+'"/>';}).join('')+'</g><circle cx="48" cy="48" r="17" fill="#FFB511"/>');
 if(k==='II')return s('<circle cx="48" cy="48" r="40" fill="#fff" opacity=".08"/><path d="M57 20a28 28 0 1 0 19 38A25 25 0 0 1 57 20z" fill="#FFB511"/><g fill="#fff"><circle cx="72" cy="26" r="2.5"/><circle cx="80" cy="42" r="1.8"/><circle cx="22" cy="24" r="1.8"/><circle cx="28" cy="74" r="1.5"/></g>');
 if(k==='W')return s('<circle cx="48" cy="48" r="40" fill="currentColor" opacity=".07"/><path d="M24 42h40v14a16 16 0 0 1-16 16h-8a16 16 0 0 1-16-16z" fill="#2175D9"/><path d="M64 47h4a8 8 0 0 1 0 16h-5" fill="none" stroke="#2175D9" stroke-width="5"/><path d="M37 22c-4 5 4 8 0 13M50 22c-4 5 4 8 0 13" fill="none" stroke="#6BA5B4" stroke-width="4" stroke-linecap="round"/>');
 if(k==='L4'||k==='KREW'||k==='MP')return s('<circle cx="48" cy="48" r="40" fill="#fff" opacity=".14"/><rect x="28" y="28" width="40" height="40" rx="10" fill="#fff"/><path d="M48 37v22M37 48h22" stroke="#E74536" stroke-width="8" stroke-linecap="round"/>');
 if(k==='X')return s('<circle cx="48" cy="48" r="40" fill="currentColor" opacity=".07"/><rect x="26" y="28" width="44" height="42" rx="8" fill="#C9CDE0"/><path d="M26 36a8 8 0 0 1 8-8h28a8 8 0 0 1 8 8v6H26z" fill="#636983"/>');
 return s('<circle cx="48" cy="48" r="40" fill="#fff" opacity=".14"/><path d="M18 50a30 30 0 0 1 60 0z" fill="#fff"/><path d="M38 50a10 30 0 0 1 20 0z" fill="#0F1941" opacity=".14"/><path d="M48 48v24a6 6 0 0 1-12 0" fill="none" stroke="#0F1941" stroke-width="4.5" stroke-linecap="round"/>');}

/* ---------- liczby miesiąca ---------- */
const NORM=()=>Number(CFG.NORM_HOURS)||160;
function monthStats(data,i){const H=data.shiftHours||10,o={shifts:0,ot:0,paid:0,uo:0,off:0,done:0,I:0,II:0,we:0,abs:{}};const t=todayIso();
 data.days.forEach(r=>{const x=code(r.codes[i]);if(!x)return;const dw=dOf(r.date).getDay();
  if(x.work){o[x.k]++;if(dw===0||dw===6)o.we++;if(x.ot)o.ot++;else{o.shifts++;if(r.date<=t)o.done++;}}
  else if(x.off)o.off++;else{if(x.k==='UO')o.uo++;else if(x.k!=='X')o.paid++;if(x.k!=='X')o.abs[x.k]=(o.abs[x.k]||0)+1;}});
 o.hours=(o.shifts+o.paid)*H;o.otHours=o.ot*H;o.norm=NORM();o.H=H;return o;}

/* ---------- komórka dnia ---------- */
function dayCell(iso,c,o){const d=dOf(iso),dw=d.getDay(),t=todayIso(),n=openCount(iso);
 return '<button class="cd k-'+(c?c.k:'X')+(o&&o.tall?' tall':'')+(dw===0||dw===6?' we':'')+(iso===t?' today':'')+(iso<t?' past':'')+'" data-day="'+iso+'" aria-label="'+esc(plLong(iso)+', '+word(c)+(n?', zadania: '+n:''))+'">'+(o&&o.tall?'<small>'+(iso===t?'dziś':DOW[dw])+'</small>':'')+'<span class="n">'+d.getDate()+'</span>'+(c&&c.k!=='W'?'<span class="c">'+esc(c.label)+'</span>':'')+(hasNotes(iso)?'<i class="dot'+(n?'':' ok')+'"></i>':'')+(bdaysOn(iso).length?'<i class="bdm">'+ic('cake')+'</i>':'')+'</button>';}

/* ---------- Dziś ---------- */
function vToday(){
 const t=todayIso(),data=S.months[keyOf(t)],head='<small>'+esc(cap(plLong(t)))+'</small><h1>'+esc(hello())+'</h1>';
 if(!data)return {head,body:(S.busy||!S.syncedAt?skel:'<div class="card empty">Brak grafiku na ten miesiąc.</div>')+todayTasks()};
 const i=myIdx(data);let out='';
 if(i<0){out+=pickMe(data);}
 else{
  const c=myCode(t),k=c?c.k:'X',big=c?(c.work?(c.k==='I'?'Dniówka':'Nocka'):c.desc):'Brak wpisu';
  let off='',work='';for(let n=1;n<45&&(!off||!work);n++){const iso=addDays(t,n),x=myCode(iso);if(x===undefined)break;if(!off&&x&&!x.work)off=relD(iso);if(!work&&x&&x.work)work=relD(iso)+' · '+(x.k==='I'?'dniówka':'nocka');}
  const ct=myCode(addDays(t,1)),facts=['<div><span>Jutro</span><b>'+esc(cap(word(ct)))+'</b></div>'];
  if(c&&c.work&&off&&off!=='jutro')facts.push('<div><span>Najbliższe wolne</span><b>'+esc(off)+'</b></div>');
  if(c&&c.work){const r=dayRow(data,t),co=data.people.filter((p,j)=>j!==i&&(code(r&&r.codes[j])||{}).k===c.k).map(p=>p.name);facts.unshift('<div><span>Z Tobą na zmianie</span><b>'+(co.length?esc(co.join(', ')):'sam(a)')+'</b></div>');}
  if(!(c&&c.work)&&work&&!/^jutro/.test(work))facts.push('<div><span>Następna zmiana</span><b>'+esc(work)+'</b></div>');
  const sub=c&&c.ot?'Nadgodziny · '+(data.shiftHours||10)+' h':c&&c.work?'Twoja zmiana · '+(data.shiftHours||10)+' h':c&&c.off?'Dzień wolny — odpocznij':c?'Dzień nieobecności':'W grafiku nic nie ma';
  out+='<section class="hero k-'+k+'"><div class="hero-main"><div><span class="hero-lbl">Dziś</span><div class="hero-big'+(big.length>10?' long':'')+'">'+esc(big)+'</div><div class="hero-sub">'+esc(sub)+'</div></div><div class="illu">'+illu(c)+'</div></div><div class="hero-facts">'+facts.join('')+'</div></section>';
  let w='';for(let n=0;n<14;n++){const iso=addDays(t,n);w+=dayCell(iso,myCode(iso),{tall:1});}
  out+='<div class="strip" data-scrollx>'+w+'</div>';
 }
 out+=bdayCard();
 out+=todayTasks();
 const wd=S.whoDay==='tom'?addDays(t,1):t,wdata=S.months[keyOf(wd)];if(!wdata)need(keyOf(wd));
 out+='<div class="sec"><h3>Kto pracuje</h3><div class="seg sm">'+[['tod','Dziś'],['tom','Jutro']].map(x=>'<button data-wd="'+x[0]+'" class="'+((S.whoDay||'tod')===x[0]?'on':'')+'">'+x[1]+'</button>').join('')+'</div></div>'+(wdata?whoHtml(dayRow(wdata,wd),wdata):'<div class="card muted">Grafik na ten dzień jeszcze się nie pobrał.</div>');
 if(i>=0){const M=monthStats(data,i),pct=Math.min(100,Math.round(M.hours/M.norm*100));
  out+='<button class="card month-mini" data-go="liczby"><div class="mm-t"><span>'+esc(cap(String(data.label||'').split(' ')[0]))+' · godziny</span><b>'+M.hours+' <small>/ '+M.norm+' h</small></b></div><div class="bar"><i style="width:'+pct+'%"></i></div><div class="mm-f"><span>'+pl(M.shifts,'zmiana','zmiany','zmian')+'</span>'+(M.otHours?'<span>+'+M.otHours+' h nadgodzin</span>':'')+'<span class="go">Statystyki'+ic('next')+'</span></div></button>';}
 return {head,body:out};
}
function pickMe(data){return '<div class="card"><h3>Kim jesteś w grafiku?</h3><p class="muted" style="margin-top:4px">Wybierz siebie poniżej albo w hubie: <b>Moje konto → Ty w grafiku zespołu</b>.</p><div class="pick">'+data.people.map(p=>'<button class="chip" data-me="'+esc(p.name)+'">'+ava(p.name)+esc(p.name)+'</button>').join('')+'</div></div>';}
function todayTasks(){const t=todayIso(),d=notesDay(t),od=overdue(),left=d.t.filter(x=>!x.d).length,done=d.t.length-left;
 let up=0;for(let n=1;n<=7;n++)up+=openCount(addDays(t,n));
 return '<div class="card"><div class="ch">'+ic('plan')+'<h3>Na dziś</h3><small>'+(d.t.length?done+' z '+d.t.length+' zrobione':'')+'</small></div>'+
  (od.length?'<button class="alert" data-go="plan">'+ic('alert')+'<span><b>Zaległe: '+od.length+'</b> — przenieś je w planerze</span>'+ic('next')+'</button>':'')+
  (d.t.length?taskList(t,d.t):'<p class="muted empty-s">Nic zaplanowanego. Dodaj pierwsze zadanie.</p>')+
  (d.n?'<button class="saved" data-day="'+t+'">'+ic('note')+'<span>'+esc(d.n)+'</span></button>':'')+
  composer('qt',t,{ph:'Co dziś do zrobienia?'})+
  (up?'<button class="link" data-go="plan">W tym tygodniu jeszcze '+pl(up,'zadanie','zadania','zadań')+ic('next')+'</button>':'')+'</div>';}
function whoHtml(r,data){
 if(!r)return '<div class="card muted">Brak wiersza dla tego dnia w grafiku.</div>';
 // RODO: tylko kto ma dniówkę / nockę — bez powodów nieobecności i bez cudzych nadgodzin
 const me=myName(),g={I:[],II:[]};let mine=null;
 data.people.forEach((p,i)=>{const c=code(r.codes[i]);if(p.name===me)mine=c;if(c&&c.work)g[c.k].push([p.name,p.name===me&&c.ot]);});
 const tile=(k,name,icn,a)=>'<div class="who k-'+k+(mine&&mine.k===k?' mine':'')+'"><div class="wh">'+ic(icn)+'<span>'+name+'</span><b>'+a.length+'</b></div>'+(a.length?'<ul>'+a.map(x=>'<li class="'+(x[0]===me?'me':'')+'">'+ava(x[0])+'<span>'+esc(x[0])+(x[0]===me?' · Ty':'')+(x[1]?' <em>+</em>':'')+'</span></li>').join('')+'</ul>':'<p class="muted">nikt</p>')+'</div>';
 const bd=bdaysOn(r.date);
 return '<div class="duo">'+tile('I','Dniówka','sun',g.I)+tile('II','Nocka','moon',g.II)+'</div>'+(bd.length?'<div class="bd-line">'+ic('cake')+'<span>Urodziny: <b>'+esc(bd.join(', '))+'</b></span></div>':'');
}
/* ---------- urodziny (lista przychodzi z serwera po zalogowaniu, nie ma jej w publicznym kodzie) ---------- */
const bdList=()=>Array.isArray(S.bdays)?S.bdays.filter(x=>x&&x.name&&/^\d\d-\d\d$/.test(x.date)):[];
const bdaysOn=iso=>bdList().filter(x=>x.date===String(iso).slice(5)).map(x=>x.name);
function bdNext(){const t=todayIso(),y=+t.slice(0,4);return bdList().map(x=>{let iso=y+'-'+x.date;if(iso<t)iso=(y+1)+'-'+x.date;return {name:x.name,iso:iso,in:Math.round((dOf(iso)-dOf(t))/864e5)};}).sort((a,b)=>a.in-b.in);}
const inDays=n=>n===0?'dziś':n===1?'jutro':'za '+pl(n,'dzień','dni','dni');
function bdayCard(){const nx=bdNext(),today=nx.filter(x=>x.in===0),soon=nx.filter(x=>x.in>0&&x.in<=14);
 if(!today.length&&!soon.length)return '';
 return (today.length?'<div class="bday-hero">'+ic('cake')+'<div><small>Dziś urodziny</small><b>'+esc(today.map(x=>x.name).join(' i '))+'</b><span>Złóż życzenia!</span></div><i class="conf"></i></div>':'')+
  (soon.length?'<div class="card bd-soon"><div class="ch">'+ic('cake')+'<h3>Urodziny wkrótce</h3></div><div class="pick">'+soon.slice(0,4).map(x=>'<span class="chip">'+ava(x.name)+esc(x.name)+'<small>'+esc(dOf(x.iso).getDate()+' '+MON[dOf(x.iso).getMonth()].slice(0,3)+' · '+inDays(x.in))+'</small></span>').join('')+'</div></div>':'');}
function bdayAll(){const nx=bdNext();if(!nx.length)return '';
 return '<div class="card"><div class="ch">'+ic('cake')+'<h3>Urodziny zespołu</h3><small>'+nx.length+' osób</small></div><div class="rows">'+nx.map(x=>{const d=dOf(x.iso);return '<div class="rw'+(x.in===0?' hot':'')+'">'+ava(x.name)+'<span>'+esc(x.name)+'</span><small>'+d.getDate()+' '+MON[d.getMonth()]+'</small><b>'+inDays(x.in)+'</b></div>';}).join('')+'</div></div>';}

/* ---------- Planer ---------- */
function vPlan(){
 const t=todayIso(),base=mondayOf(t),mon=addDays(base,S.week*7),sun=addDays(mon,6);
 if(!S.pday||S.pday<mon||S.pday>sun)S.pday=(t>=mon&&t<=sun)?t:mon;
 need(keyOf(mon));need(keyOf(sun));
 const sel=S.pday,sd=dOf(sel),c=myCode(sel),nd=notesDay(sel),od=overdue();
 const head='<small>'+esc(cap(MONN[sd.getMonth()])+' '+sd.getFullYear())+'</small><div class="ph-row"><h1>Planer</h1>'+(sel!==t?'<div class="nav2"><button data-pt class="txt">Dziś</button></div>':'')+'</div>';
 // tydzień: kolor dnia = Twoja zmiana, pomarańczowa liczba = otwarte zadania; przesuń palcem, żeby zmienić tydzień
 let out='<div class="wk" id="wkStrip"><button class="wk-a" data-wk="-1" aria-label="Poprzedni tydzień">'+ic('prev')+'</button><div class="wk-days">';
 for(let n=0;n<7;n++){const iso=addDays(mon,n),d=dOf(iso),x=myCode(iso),oc=openCount(iso);
  out+='<button class="wd k-'+(x?x.k:'X')+(iso===sel?' sel':'')+(iso===t?' today':'')+(iso<t?' past':'')+(d.getDay()%6===0?' we':'')+'" data-pd="'+iso+'" aria-label="'+esc(plLong(iso)+', '+word(x)+(oc?', zadania: '+oc:''))+'"><small>'+DOW[d.getDay()]+'</small><b>'+d.getDate()+'</b><span class="wd-c">'+(x&&x.k!=='W'?esc(x.label):'')+'</span>'+(oc?'<em>'+oc+'</em>':'')+'</button>';}
 out+='</div><button class="wk-a" data-wk="1" aria-label="Następny tydzień">'+ic('next')+'</button></div>';
 // karta wybranego dnia
 const name=sel===t?'Dziś':sel===addDays(t,1)?'Jutro':sel===addDays(t,-1)?'Wczoraj':cap(DOWL[sd.getDay()]);
 const all=nd.t.length,done=nd.t.filter(x=>x.d).length,k=c?c.k:'X';
 const shift=c?(c.work?(c.k==='I'?'Dniówka':'Nocka')+(c.ot?' + nadgodziny':''):c.off?'Wolne':codeName(c)):'Brak wpisu w grafiku';
 out+='<div class="pday2 k-'+k+'"><div class="pd2-top"><div><small>'+(name===cap(DOWL[sd.getDay()])?'':esc(DOWL[sd.getDay()])+' · ')+sd.getDate()+' '+MON[sd.getMonth()]+'</small><h2>'+esc(name)+'</h2></div><span class="pd2-s">'+ic(c&&c.work?(c.k==='I'?'sun':'moon'):'cal')+esc(shift)+'</span></div>'+
  (all?'<div class="pd2-p"><div class="bar"><i style="width:'+Math.round(done/all*100)+'%"></i></div><span>'+(done===all?'Wszystko zrobione 🎉':done+' z '+all+' zrobione')+'</span></div>':'')+'</div>';
 const bd=bdaysOn(sel);if(bd.length)out+='<div class="bd-line">'+ic('cake')+'<span>Urodziny: <b>'+esc(bd.join(', '))+'</b></span></div>';
 if(sel===t&&od.length)out+='<div class="card od"><div class="ch">'+ic('alert')+'<h3>Zaległe</h3><button class="link sm" id="odAll">Wszystkie na dziś</button></div><ul class="todo">'+od.map(x=>taskLi(x[0],x[1],{date:1,move:1})).join('')+'</ul></div>';
 out+=composer('qp',sel,{ph:sel===t?'Co dziś do zrobienia?':'Dodaj zadanie na '+(name==='Jutro'?'jutro':shortD(sel))});
 out+=all?'<div class="card tasks-card"><ul class="todo">'+nd.t.slice().sort(taskSort).map(x=>taskLi(sel,x)).join('')+'</ul></div>':'<p class="empty-pl">'+ic('check')+'<span>Brak zadań. Wpisz coś wyżej i naciśnij Enter.</span></p>';
 out+=sticky('pNote-'+sel,sel,nd.n);
 out+='<button class="card action" data-day="'+sel+'">'+ic('users')+'<span><b>Kto pracuje tego dnia</b><small>Dniówka i nocka zespołu</small></span>'+ic('next')+'</button>';
 const up=[];for(let n=0;n<14&&up.length<8;n++){const iso=addDays(t,n);if(iso===sel)continue;notesDay(iso).t.filter(x=>!x.d).sort(taskSort).forEach(x=>{if(up.length<8)up.push([iso,x]);});}
 if(up.length)out+='<div class="sec"><h3>Wkrótce</h3></div><div class="card list up">'+up.map(x=>'<button class="row up-r" data-pd="'+x[0]+'"><span class="up-d">'+esc(relD(x[0]))+'</span><span class="up-x">'+(x[1].p?ic('star','st'):'')+esc(x[1].x)+'</span>'+ic('next')+'</button>').join('')+'</div>';
 out+='<p class="note center">Zadania i notatki są tylko na tym telefonie.</p>';
 return {head,body:out};
}

/* ---------- Grafik (mój / zespół) ---------- */
function monthNav(){const data=cur(),ms=(data&&data.months)||[],i=ms.findIndex(m=>m.key===S.key);
 const tk=keyOf(todayIso());return '<div class="ph-row"><h1>'+esc(cap(data?data.label:'…'))+'</h1><div class="nav2">'+(S.key!==tk&&S.months[tk]?'<button class="txt" data-mnow>Dziś</button>':'')+'<button data-mo="-1"'+(i>0?'':' disabled')+' aria-label="Poprzedni miesiąc">'+ic('prev')+'</button><button data-mo="1"'+(i>=0&&i<ms.length-1?'':' disabled')+' aria-label="Następny miesiąc">'+ic('next')+'</button></div></div>';}
function vGrafik(){
 const data=cur(),head='<small>Grafik</small>'+monthNav()+'<div class="seg wide">'+[['me','Mój grafik'],['team','Cały zespół']].map(x=>'<button data-gv="'+x[0]+'" class="'+(S.gview===x[0]?'on':'')+'">'+x[1]+'</button>').join('')+'</div>';
 if(!data)return {head,body:skel};
 return {head,body:S.gview==='team'?teamTable(data):myMonth(data)};
}
function myMonth(data){
 const i=myIdx(data);if(i<0)return pickMe(data);
 const [y,mo]=data.key.split('-').map(Number),first=new Date(y,mo-1,1),days=new Date(y,mo,0).getDate(),lead=(first.getDay()+6)%7;
 let g=['Pn','Wt','Śr','Cz','Pt','So','Nd'].map((d,j)=>'<div class="dn'+(j>4?' we':'')+'">'+d+'</div>').join('')+'<span></span>'.repeat(lead);
 const used={},M=monthStats(data,i);let ot=0,nt=0;
 for(let d=1;d<=days;d++){const iso=data.key+'-'+pad(d),r=dayRow(data,iso),c=r?code(r.codes[i]):null;if(c){used[c.k]=c;if(c.ot)ot=1;}if(hasNotes(iso))nt=1;g+=dayCell(iso,c);}
 return '<div class="kpis"><div><b>'+M.hours+'<small> h</small></b><span>z '+M.norm+' h</span></div><div><b>'+M.I+'</b><span>dniówek</span></div><div><b>'+M.II+'</b><span>nocek</span></div><div><b>'+(M.otHours?'+'+M.otHours:'0')+'<small> h</small></b><span>nadgodziny</span></div></div>'+
  '<div class="card cal-card" id="calSw"><div class="cal">'+g+'</div><div class="legend">'+sorted(used).map(c=>'<span class="k-'+c.k+'"><i></i>'+esc(codeName(c))+'</span>').join('')+(ot?'<span>+ nadgodziny</span>':'')+(nt?'<span><i class="dot-l"></i>zadania / notatka</span>':'')+'</div></div>';
}
function teamTable(data){
 const me=myName(),t=todayIso(),n=data.people.length,many=n>12,used={};
 const order=data.people.map((p,i)=>i);
 const head='<div class="tr hd"><div class="th day"></div>'+order.map(i=>{const p=data.people[i];return '<div class="th'+(p.name===me?' me':'')+'"><span class="nm">'+esc(p.name)+'</span></div>';}).join('')+'<div class="th obs">I/II</div></div>';
 const rows=data.days.map(r=>{const d=dOf(r.date),dw=d.getDay();
  return '<button class="tr'+(dw===0||dw===6?' we':'')+(dw===1?' mon':'')+(r.date===t?' now':'')+(r.date<t?' past':'')+'" data-day="'+r.date+'"'+(r.date===t?' id="tgToday"':'')+'><span class="td day"><b>'+d.getDate()+'</b><small>'+DOW[dw]+'</small></span>'+
   order.map(i=>{const p=data.people[i],c=code(r.codes[i]);if(c)used[c.k]=c;return '<span class="td'+(p.name===me?' me':'')+'">'+(c&&c.k!=='W'?'<i class="k-'+c.k+'">'+esc(tiny(c))+'</i>':c?'<i class="w">·</i>':'')+'</span>';}).join('')+'<span class="td obs">'+esc(r.obsI||'·')+'/'+esc(r.obsII||'·')+'</span></button>';}).join('');
 const tbl='<div class="tg'+(n>8?' dense':'')+'" style="--n:'+n+(many?';min-width:'+(54+n*30+40)+'px':'')+'">'+head+rows+'</div>';
 return '<div class="card tg-card'+(many?' scroll':'')+'"'+(many?' data-scrollx':'')+'>'+tbl+'</div>'+
  bdayAll()+'<div class="legend">'+sorted(used).filter(c=>c.k!=='W').map(c=>'<span class="k-'+c.k+'"><i></i>'+esc((c.k==='X'?'':tiny(c).replace('+','')+' · ')+codeName(c).replace(' · nadgodziny',''))+'</span>').join('')+'</div><p class="note">U innych osób widzisz tylko dniówkę i nockę. Powody nieobecności, urlopy i nadgodziny są prywatne (RODO), więc pokazujemy je wyłącznie ich właścicielowi. I/II to obsada dniówki i nocki.</p>';
}

/* ---------- Statystyki ---------- */
function vStats(){
 const data=cur(),head='<small>Statystyki</small>'+monthNav();
 if(!data)return {head,body:skel};
 const i=myIdx(data);if(i<0)return {head,body:pickMe(data)};
 const M=monthStats(data,i),C=2*Math.PI*52,pct=Math.min(1,M.hours/M.norm),off=(C*(1-pct)).toFixed(1),diff=M.hours-M.norm;
 let out='<div class="card ringcard"><div class="ring"><svg viewBox="0 0 120 120"><circle class="bgc" cx="60" cy="60" r="52"/><circle class="fg" id="ringFg" cx="60" cy="60" r="52" stroke-dasharray="'+C.toFixed(1)+'" stroke-dashoffset="'+C.toFixed(1)+'" data-off="'+off+'"/></svg><div><b>'+M.hours+'</b><span>z '+M.norm+' h</span></div></div>'+
  '<div class="rc-t"><h3>Godziny w miesiącu</h3><p>'+(diff>=0?'Norma osiągnięta'+(diff?', +'+diff+' h ponad':''):'Do normy brakuje <b>'+(-diff)+' h</b>')+'</p><p class="muted">Przepracowane do dziś: '+M.done*M.H+' h · zmiana = '+M.H+' h'+(M.otHours?'<br>Nadgodziny: <b>+'+M.otHours+' h</b>':'')+'</p></div></div>';
 const tiles=[['sun','Dniówki',M.I,'k-I'],['moon','Nocki',M.II,'k-II'],['cal','Zmiany w weekend',M.we,''],['beach','Wolne dni',M.off,'']];
 out+='<div class="tiles">'+tiles.map(x=>'<div class="tile '+x[3]+'">'+ic(x[0])+'<b>'+x[2]+'</b><span>'+x[1]+'</span></div>').join('')+'</div>';
 const ab=Object.keys(M.abs);
 if(ab.length)out+='<div class="card"><div class="ch">'+ic('beach')+'<h3>Nieobecności</h3></div><div class="rows">'+sorted(Object.fromEntries(ab.map(k=>[k,{k:k}]))).map(x=>'<div class="rw"><span class="pill k-'+x.k+'">'+esc(x.k)+'</span><span>'+esc(DESC[x.k]||x.k)+'</span><b>'+pl(M.abs[x.k],'dzień','dni','dni')+'</b></div>').join('')+'</div></div>';
 // wolne weekendy
 const fw=freeWeekends();
 out+='<div class="card"><div class="ch">'+ic('beach')+'<h3>Najbliższe wolne weekendy</h3></div>'+(fw.length?'<div class="pick">'+fw.map(s=>'<button class="chip" data-day="'+s+'">'+esc(dOf(s).getDate()+'–'+dOf(addDays(s,1)).getDate()+' '+MON[dOf(addDays(s,1)).getMonth()])+'</button>').join('')+'</div>':'<p class="muted">W pobranym grafiku nie ma całego wolnego weekendu.</p>')+'</div>';
 // z kim najczęściej
 const co=coWork(data,i);
 if(co.length){const mx=co[0][1];out+='<div class="card"><div class="ch">'+ic('users')+'<h3>Najczęściej na zmianie z…</h3><small>wspólne zmiany</small></div><div class="bars">'+co.slice(0,6).map(x=>'<div class="br">'+ava(x[0])+'<span class="br-n">'+esc(x[0])+'</span><span class="br-b"><i style="width:'+Math.max(6,x[1]/mx*100)+'%"></i></span><b>'+x[1]+'</b></div>').join('')+'</div></div>';}
 return {head,body:out};
}
function freeWeekends(){const out=[];let s=todayIso();s=addDays(s,(6-dOf(s).getDay()+7)%7);
 for(let n=0;n<10&&out.length<4;n++,s=addDays(s,7)){const a=myCode(s),b=myCode(addDays(s,1));if(a===undefined||b===undefined)break;if(!(a&&a.work)&&!(b&&b.work))out.push(s);}return out;}
function coWork(data,i){const m={};data.days.forEach(r=>{const c=code(r.codes[i]);if(!c||!c.work)return;data.people.forEach((p,j)=>{if(j===i)return;const x=code(r.codes[j]);if(x&&x.work&&x.k===c.k)m[p.name]=(m[p.name]||0)+1;});});
 return Object.entries(m).sort((a,b)=>b[1]-a[1]);}

/* ---------- Konto ---------- */
function vAccount(){
 const me=myName(),standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone,th=store.get('theme','auto'),nd=Object.keys(notesAll()).length;
 const ios=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 return {head:'<div class="prof"><span class="ava xl'+(S.avatar?' photo':'')+'" style="--h:'+hue(me||S.login)+(S.avatar?';background-image:url(&quot;'+esc(S.avatar)+'&quot;)':'')+'">'+(S.avatar?'':esc(ini(me||S.login)))+'</span><div><h1>'+esc(me||S.login)+'</h1><small>login: '+esc(S.login)+(S.me||!me?'':' · wybrane na tym telefonie')+'</small></div></div>',
 body:'<div class="card list">'+
  '<div class="row"><span>Motyw</span><div class="seg sm">'+[['auto','Auto'],['light','Jasny'],['dark','Ciemny']].map(x=>'<button data-th="'+x[0]+'" class="'+(th===x[0]?'on':'')+'" aria-pressed="'+(th===x[0])+'">'+x[1]+'</button>').join('')+'</div></div>'+
  '<div class="row"><span>Ostatnia aktualizacja</span><b>'+esc(S.syncedAt?new Date(S.syncedAt).toLocaleString('pl-PL',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'—')+'</b></div>'+
  '<div class="row"><span>Wersja</span><b>'+VERSION+(DEMO?' · demo':'')+'</b></div>'+
  (!S.me&&me?'<button class="row btnrow" id="clrMe"><span>Zmień, kim jestem w grafiku</span>'+ic('next')+'</button>':'')+'</div>'+
  '<p class="note pad">Imię w grafiku i hasło zmieniasz w hubie: <b>Moje konto</b>. Telefon pobierze zmiany sam.</p>'+
  (standalone?'':'<div class="card"><div class="ch">'+ic('dl')+'<h3>Zainstaluj na telefonie</h3></div><ol class="steps">'+(ios?'<li>W Safari dotknij <b>Udostępnij</b> (kwadrat ze strzałką).</li><li>Wybierz <b>Do ekranu początkowego</b>.</li><li>Otwieraj grafik z nowej ikony.</li>':'<li>Otwórz menu przeglądarki (trzy kropki).</li><li>Wybierz <b>Zainstaluj aplikację</b>.</li>')+'</ol></div>')+
  '<div class="card"><div class="ch">'+ic('plan')+'<h3>Zadania i notatki</h3><small>dni: '+nd+'</small></div><p class="muted">Są tylko na tym telefonie, dla loginu <b>'+esc(S.login)+'</b>. Nie trafiają na serwer.</p>'+(nd?'<button class="btn ghost" id="clrNotes" style="margin-top:12px">Usuń moje zadania i notatki</button>':'')+'</div>'+
  '<button class="btn danger" id="outBtn">Wyloguj się</button><p class="note center">Po wylogowaniu grafik zniknie z telefonu. Zadania zostaną i wrócą po zalogowaniu tym samym loginem.</p>'};
}

/* ---------- panel dnia ---------- */
let sheetFlush=null;
function openDay(iso){
 const data=S.months[keyOf(iso)],r=data&&dayRow(data,iso);
 if(!data){const w=need(keyOf(iso));if(w)w.then(()=>{const sh=$('sheet');if(sh&&sh.dataset.iso===iso&&S.months[keyOf(iso)]){sheetFlush&&sheetFlush();openDay(iso);}});}
 closeSheet(false);const ov=document.createElement('div');ov.className='ov';ov.id='ov';
 const sh=document.createElement('div');sh.className='sheet';sh.id='sheet';sh.setAttribute('role','dialog');sh.setAttribute('aria-modal','true');sh.setAttribute('aria-label',plLong(iso));sh.dataset.iso=iso;
 const i=data?myIdx(data):-1,c=r&&i>=0?code(r.codes[i]):null;
 const draw=()=>{const nd=notesDay(iso);return '<div class="grab"></div><div class="sheet-h"><div><small>'+esc(relD(iso)===shortD(iso)?DOWL[dOf(iso).getDay()]:cap(relD(iso))+' · '+DOWL[dOf(iso).getDay()])+'</small><h4>'+dOf(iso).getDate()+' '+MON[dOf(iso).getMonth()]+'</h4></div>'+(c?'<span class="pd-s k-'+c.k+'">'+esc(codeName(c).replace(' · nadgodziny',''))+(c.ot?' +':'')+'</span>':'')+'<button class="ibtn" id="shX" aria-label="Zamknij">'+ic('x')+'</button></div>'+
  '<div class="card"><div class="ch">'+ic('plan')+'<h3>Zadania</h3></div><div id="shT">'+(nd.t.length?taskList(iso,nd.t):'<p class="muted empty-s">Brak zadań na ten dzień.</p>')+'</div>'+composer('qs',iso)+'</div>'+
  sticky('ntIn',iso,nd.n)+
  (data?'<div class="sec"><h3>Kto pracuje</h3></div>'+whoHtml(r,data)+(r&&(r.obsI||r.obsII)?'<p class="note">Obsada: dniówka '+esc(r.obsI||'–')+', nocka '+esc(r.obsII||'–')+'</p>':''):'<div class="sec"><h3>Kto pracuje</h3></div><div class="card muted">'+(pf[keyOf(iso)]?'Pobieram grafik na '+esc(MONN[dOf(iso).getMonth()])+'…':'Grafiku na '+esc(MONN[dOf(iso).getMonth()])+' jeszcze nie ma w arkuszu.')+'</div>');};
 sh.innerHTML=draw();
 document.body.append(ov,sh);document.body.classList.add('locked');
 const wire=()=>{ov.onclick=()=>closeSheet();sh.querySelector('#shX').onclick=()=>closeSheet();
  const redraw=focus=>{const box=sh.querySelector('#shT'),nd=notesDay(iso);box.innerHTML=nd.t.length?taskList(iso,nd.t):'<p class="muted empty-s">Brak zadań na ten dzień.</p>';bindTasks(box,redraw);if(focus)sh.querySelector('#qsX').focus();};
  bindTasks(sh,redraw);sheetFlush=bindNote(sh.querySelector('#ntIn'),iso);};
 wire();
 requestAnimationFrame(()=>{ov.classList.add('in');sh.classList.add('in');});
 let y0=null,dy=0;sh.addEventListener('touchstart',e=>{y0=sh.scrollTop<=0&&!e.target.closest('textarea,input')?e.touches[0].clientY:null;dy=0;},{passive:true});
 sh.addEventListener('touchmove',e=>{if(y0==null)return;dy=Math.max(0,e.touches[0].clientY-y0);if(sh.scrollTop>0)dy=0;sh.style.transform=dy?'translateY('+dy+'px)':'';},{passive:true});
 const end=()=>{if(y0==null)return;if(dy>90)closeSheet();else if(dy){sh.style.transform='';}y0=null;};
 sh.addEventListener('touchend',end);sh.addEventListener('touchcancel',end);
}
function closeSheet(redraw){const sh=$('sheet');if(!sh)return;if(sheetFlush)sheetFlush();sheetFlush=null;const ov=$('ov');sh.id='';ov.id='';document.body.classList.remove('locked');
 sh.classList.remove('in');ov.classList.remove('in');sh.style.transform='';setTimeout(()=>{sh.remove();ov.remove();},260);if(S.token&&redraw!==false)render();}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheet();});

/* ---------- zdarzenia ---------- */
function arm(b,txt,fn){const was=b.textContent;b.onclick=()=>{if(b.dataset.arm!=='1'){b.dataset.arm='1';b.textContent=txt;setTimeout(()=>{if(b.isConnected){b.dataset.arm='';b.textContent=was;}},3500);return;}fn();};}
function bind(fresh){
 const m=$('main'),rf=$('ringFg');if(rf)requestAnimationFrame(()=>requestAnimationFrame(()=>{rf.style.strokeDashoffset=rf.dataset.off;}));
 m.querySelectorAll('[data-day]').forEach(b=>b.onclick=e=>{if(e.target.closest('.tk'))return;openDay(b.dataset.day);});
 m.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
 bindTasks(m,()=>render());
 if($('odAll'))$('odAll').onclick=()=>{const t=todayIso(),td=notesDay(t);overdue().forEach(x=>{const d=notesDay(x[0]);d.t=d.t.filter(y=>y.id!==x[1].id);notesSave(x[0],d);td.t.push(x[1]);});notesSave(t,td);toast('Przeniesiono na dziś.');render();};
 if($('clrNotes'))arm($('clrNotes'),'Na pewno usunąć? Dotknij jeszcze raz',()=>{store.del(nKey());toast('Usunięto z tego telefonu.');render();});
 if($('outBtn'))arm($('outBtn'),'Na pewno? Dotknij jeszcze raz',()=>logout());
 if($('clrMe'))$('clrMe').onclick=()=>{store.del('localMe');go('dzis');};
 m.querySelectorAll('[data-me]').forEach(b=>b.onclick=()=>{store.set('localMe',b.dataset.me);render();});
 m.querySelectorAll('[data-wk]').forEach(b=>b.onclick=()=>{const v=+b.dataset.wk;S.week+=v;if(S.pday)S.pday=addDays(S.pday,7*v);render();});
 m.querySelectorAll('[data-pd]').forEach(b=>b.onclick=()=>{S.pday=b.dataset.pd;S.week=Math.round((dOf(mondayOf(S.pday))-dOf(mondayOf(todayIso())))/6048e5);buzz(4);render();if(S.tab==='plan')window.scrollTo({top:0,behavior:'smooth'});});
 m.querySelectorAll('[data-pt]').forEach(b=>b.onclick=()=>{S.week=0;S.pday=todayIso();render();});
 if($('pNote-'+S.pday))bindNote($('pNote-'+S.pday),S.pday);
 const ws=$('wkStrip');if(ws){let x0=null;ws.addEventListener('touchstart',e=>{x0=e.touches[0].clientX;},{passive:true});ws.addEventListener('touchend',e=>{if(x0==null)return;const dx=e.changedTouches[0].clientX-x0;x0=null;if(Math.abs(dx)>50){S.week+=dx<0?1:-1;S.pday=addDays(S.pday,dx<0?7:-7);render();}});}
 m.querySelectorAll('[data-wd]').forEach(b=>b.onclick=()=>{S.whoDay=b.dataset.wd;render();});
 m.querySelectorAll('[data-pf]').forEach(b=>b.onclick=()=>{S.pfilter=b.dataset.pf;store.set('pfilter',S.pfilter);render();});
 m.querySelectorAll('[data-gv]').forEach(b=>b.onclick=()=>{S.gview=b.dataset.gv;store.set('gview',S.gview);lastTab='';render();});
 m.querySelectorAll('[data-mo]').forEach(b=>b.onclick=()=>{const d=cur();if(!d)return;const ms=d.months||[],i=ms.findIndex(x=>x.key===S.key),n=ms[i+(+b.dataset.mo)];if(!n)return;
  const have=!!S.months[n.key];if(!have&&S.offline&&!navigator.onLine){toast('Brak internetu — tego miesiąca nie ma na telefonie.');return;}
  if(have){S.key=n.key;render();}load(n.key,have);});
 m.querySelectorAll('[data-mnow]').forEach(b=>b.onclick=()=>{S.key=keyOf(todayIso());lastTab='';render();});
 const cs=$('calSw');if(cs){let x0=null,y0=0;cs.addEventListener('touchstart',e=>{x0=e.touches[0].clientX;y0=e.touches[0].clientY;},{passive:true});
  cs.addEventListener('touchend',e=>{if(x0==null)return;const dx=e.changedTouches[0].clientX-x0,dy=e.changedTouches[0].clientY-y0;x0=null;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5){const b=m.querySelector('[data-mo="'+(dx<0?1:-1)+'"]');if(b&&!b.disabled){buzz(4);b.click();}}});}
 m.querySelectorAll('[data-th]').forEach(b=>b.onclick=()=>{store.set('theme',b.dataset.th);setTheme();render();});
 const tt=$('tgToday');if(tt&&fresh)requestAnimationFrame(()=>{const y=tt.getBoundingClientRect().top+scrollY-140;window.scrollTo(0,Math.max(0,y));});
 const st=m.querySelector('.strip .today');if(st&&fresh)st.parentNode.scrollLeft=0;
}
function setTheme(login){const t=store.get('theme','auto'),dark=t==='dark'||(t==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);
 document.documentElement.dataset.theme=dark?'dark':'light';$('themeColor').content=login?'#0A0F2C':dark?'#000000':'#F2F2F7';}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change',()=>setTheme(!S.token));
// duży tytuł znika pod paskiem przy przewijaniu — jak w aplikacjach iOS
window.addEventListener('scroll',()=>{document.body.classList.toggle('scrolled',window.scrollY>36);},{passive:true});
let tT=0;function toast(msg,act){document.querySelector('.toast')?.remove();const t=document.createElement('div');t.className='toast';t.setAttribute('role','status');t.innerHTML='<span>'+esc(msg)+'</span>'+(act?'<button type="button">'+esc(act.label)+'</button>':'');
 if(act)t.querySelector('button').onclick=()=>{t.remove();act.fn();};document.body.appendChild(t);clearTimeout(tT);tT=setTimeout(()=>t.remove(),act?5000:3200);}
let hiddenAt=0,swReg=null;
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){hiddenAt=Date.now();if(sheetFlush)sheetFlush();return;}
 if(swReg)swReg.update().catch(()=>{});
 if(!S.token)return;if(hiddenAt&&Date.now()-hiddenAt>5*60000&&$('main')&&!$('sheet'))home();
 if(!S.syncedAt||Date.now()-Date.parse(S.syncedAt)>120000)load(keyOf(todayIso()),true);});
window.addEventListener('online',()=>{if(S.token)load(S.key,true);});

/* ---------- nowa wersja: baner zamiast samoczynnego przeładowania ---------- */
if('serviceWorker' in navigator&&location.protocol!=='file:'){
 const had=!!navigator.serviceWorker.controller;let shown=false;
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!had||shown)return;shown=true;
  const b=document.createElement('div');b.className='update';b.setAttribute('role','status');b.innerHTML='<span>Jest nowa wersja</span><button type="button">Odśwież</button>';
  b.querySelector('button').onclick=()=>{if(sheetFlush)sheetFlush();location.reload();};document.body.appendChild(b);});
 navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>{swReg=r;}).catch(()=>{});
}

/* ---------- dane demo (gdy config.js nie ma API_URL albo adres ma ?demo) ---------- */
function demoApi(b){return new Promise((res,rej)=>setTimeout(()=>{
 if(b.action==='login'){res({ok:true,token:'demo',login:b.login,grafikName:'Jarek'});return;}
 if(b.action==='schedule'){const now=new Date(),ks=[-1,0,1].map(o=>{const d=new Date(now.getFullYear(),now.getMonth()+o,1);return d.getFullYear()+'-'+pad(d.getMonth()+1);});
  const key=ks.includes(b.month)?b.month:ks[1],[y,m]=key.split('-').map(Number),n=new Date(y,m,0).getDate();
  const names=['Jarek','Nadiia','Solomiia','Vadym','Tamara','Kateryna'],ML=['styczeń','luty','marzec','kwiecień','maj','czerwiec','lipiec','sierpień','wrzesień','październik','listopad','grudzień'];
  const days=[];for(let d=1;d<=n;d++){const dt=new Date(y,m-1,d);const codes=names.map((x,i)=>{const s=(d+i*3+m)%9;if(i===2&&d>=10&&d<=14)return 'UW';if(i===4&&d===5)return 'L4';if(i===0&&d===21)return 'UZ';if(s<3)return 'I';if(s<5)return 'II';if(s===5&&i===1)return 'I 100%';return 'W';});
   days.push({date:key+'-'+pad(d),dow:DOW[dt.getDay()],codes:codes,obsI:String(codes.filter(c=>/^I( |$)/.test(c)).length),obsII:String(codes.filter(c=>/^II/.test(c)).length)});}
  const bd=[['Vadym',0],['Kateryna',9],['Tamara',40],['Nadiia',120],['Solomiia',200],['Jarek',300]].map(x=>{const d=new Date();d.setDate(d.getDate()+x[1]);return {name:x[0],date:pad(d.getMonth()+1)+'-'+pad(d.getDate())};});
  res({ok:true,me:'Jarek',birthdays:bd,data:{key:key,label:ML[m-1]+' '+y,nominal:168,shiftHours:10,hash:'demo'+key,people:names.map(x=>({name:x})),days:days,months:ks.map(k=>{const[a,c]=k.split('-');return {key:k,label:ML[+c-1]+' '+a};}),updatedAt:new Date().toISOString()}});return;}
 rej(new Error('demo'));},350));}

if(S.token)start();else drawLogin();
})();
