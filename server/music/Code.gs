/***** SZZ1 · Muzyka — serwer (Apps Script na PRYWATNYM koncie, nie Randstad) *****
 * Co robi:
 *  - Bot Telegram (odpytywany co minutę wyzwalaczem — bez webhooka): pliki audio wysłane / przesłane botowi
 *    trafiają do biblioteki właściciela na prywatnym Dysku (folder „SZZ1 Muzyka”).
 *  - API dla aplikacji SZZ1 Grafik: biblioteka, ulubione, playlisty, historia, pobieranie audio.
 * Logowanie: aplikacja wysyła token grafiku, serwer sprawdza go w API grafiku (akcja „schedule”) i bierze „me”.
 * Prywatność: każdy widzi tylko swoją bibliotekę (osobny folder i osobny plik danych na osobę).
 *
 * Właściwości skryptu (Ustawienia projektu → Właściwości skryptu):
 *   TG_TOKEN     — token bota od @BotFather (wkleja WŁAŚCICIEL, nigdy nie trafia do kodu ani do GitHuba)
 *   GRAFIK_API   — adres /exec API grafiku (ustawia setup())
 *   APP_URL      — adres aplikacji (ustawia setup())
 * Po wklejeniu kodu: uruchom setup() raz, potem Wdróż → Nowe wdrożenie → Aplikacja internetowa
 * (Wykonaj jako: Ja, Dostęp: Każdy).
 */
var MUSIC_VERSION = '1.3.0';
var MAX_BYTES = 20 * 1024 * 1024;      // limit pobierania plików przez boty Telegrama
var USER_QUOTA_MB = 1500;               // na osobę
var DEFAULTS = {
  GRAFIK_API: 'https://script.google.com/macros/s/AKfycby5Go2z8HoxWbvHCpx4H420EGTkWKjmKkYdn7HkW_Dl5KSw8Jvo6w0SVA-Al-z5klBoCw/exec',
  APP_URL: 'https://szz1-grafik.xyz/#muzyka'
};
var AUDIO_EXT = {'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac',
  'audio/ogg': 'ogg', 'audio/opus': 'opus', 'audio/flac': 'flac', 'audio/x-flac': 'flac', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/webm': 'webm'};

/* ---------- ustawienia ---------- */
function P_() { return PropertiesService.getScriptProperties(); }
function prop_(k) { return P_().getProperty(k) || DEFAULTS[k] || ''; }
function setup() {
  var p = P_();
  Object.keys(DEFAULTS).forEach(function (k) { if (!p.getProperty(k)) p.setProperty(k, DEFAULTS[k]); });
  rootFolder_();
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'pollTelegram') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('pollTelegram').timeBased().everyMinutes(1).create();
  Logger.log('OK. Teraz wklej TG_TOKEN we Właściwościach skryptu i wdroż aplikację internetową.');
}
function rootFolder_() {
  var id = P_().getProperty('ROOT_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var f = DriveApp.createFolder('SZZ1 Muzyka');
  P_().setProperty('ROOT_FOLDER', f.getId());
  return f;
}
function userKey_(name) { return String(name).toLowerCase().replace(/[^a-z0-9ąćęłńóśźżа-яіїєґ._-]+/gi, '_').slice(0, 60); }
function userFolder_(uid) {
  var root = rootFolder_(), it = root.getFoldersByName(uid);
  return it.hasNext() ? it.next() : root.createFolder(uid);
}

/* ---------- dane użytkownika: jeden plik JSON na osobę ---------- */
function emptyDb_() { return {v: 1, tracks: {}, order: [], fav: [], playlists: [], history: [], imports: {}}; }
function loadDb_(uid) {
  var f = userFolder_(uid), it = f.getFilesByName('library.json');
  if (!it.hasNext()) return emptyDb_();
  try { var d = JSON.parse(it.next().getBlob().getDataAsString()); return d && d.tracks ? d : emptyDb_(); } catch (e) { return emptyDb_(); }
}
function saveDb_(uid, db) {
  var f = userFolder_(uid), it = f.getFilesByName('library.json'), s = JSON.stringify(db);
  if (it.hasNext()) it.next().setContent(s); else f.createFile('library.json', s, 'application/json');
}
function withDb_(uid, fn) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { var db = loadDb_(uid), r = fn(db); saveDb_(uid, db); return r; } finally { lock.releaseLock(); }
}
function publicTrack_(t) {
  return {id: t.id, title: t.title, artist: t.artist, album: t.album || '', duration: t.duration || 0, version: t.version || 'original',
    source: t.source, added: t.added, size: t.size || 0, cover: !!t.coverId, mime: t.mime};
}
function usedMb_(db) { return Object.keys(db.tracks).reduce(function (s, k) { return s + (db.tracks[k].size || 0); }, 0) / 1048576; }

/* ---------- wersje utworu (Original / Remix / Slowed / …) ---------- */
function versionOf_(title) {
  var t = String(title || '').toLowerCase();
  var rules = [['nightcore', /nightcore/], ['slowed', /slowed|reverb/], ['sped up', /sped[\s-]?up|speed[\s-]?up/], ['remix', /remix|\bmix\)|\bedit\)/],
    ['live', /\blive\b|na żywo|концерт/], ['acoustic', /acoustic|akustycz|unplugged/], ['extended', /extended/], ['instrumental', /instrumental|karaoke/]];
  for (var i = 0; i < rules.length; i++) if (rules[i][1].test(t)) return rules[i][0];
  return 'original';
}

/* ---------- logowanie przez token grafiku ---------- */
// ADMINS (Script Property): imiona z grafiku oddzielone przecinkiem — administrator ma muzykę bez roli Beta Tester
function norm_(x) { return String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').trim(); }
function isAdmin_(me) { var n = norm_(me); return !!n && prop_('ADMINS').split(',').map(norm_).indexOf(n) >= 0; }
function who_(token) {
  if (!token) throw new Error('AUTH: brak tokenu');
  var c = CacheService.getScriptCache(), key = 'who3:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token));
  var hit = c.get(key), h = null; try { h = hit ? JSON.parse(hit) : null; } catch (e) { h = null; }
  if (h && typeof h === 'object' && 'admin' in h) return h;
  var r = UrlFetchApp.fetch(prop_('GRAFIK_API'), {method: 'post', payload: JSON.stringify({action: 'schedule', token: token, month: '', hash: 'x'}),
    contentType: 'text/plain', muteHttpExceptions: true, followRedirects: true});
  var j = {}; try { j = JSON.parse(r.getContentText()); } catch (e) {}
  if (!j.ok) throw new Error('AUTH: sesja grafiku wygasła');
  h = {me: j.me || '', beta: j.game === true, admin: isAdmin_(j.me)};   // „game: true” = rola Beta Tester w Operation Hub
  c.put(key, JSON.stringify(h), 600);
  return h;
}
function whoIs_(token) {
  var h = who_(token);
  if (!h.beta && !h.admin) throw new Error('BETA: Muzyka jest dostępna tylko dla roli Beta Tester w Operation Hub.');
  if (!h.me) throw new Error('Ustaw w hubie „Ty w grafiku zespołu”, żeby używać muzyki.');
  return h.me;
}
function rate_(uid, n) {
  var c = CacheService.getScriptCache(), k = 'rl:' + uid + ':' + Math.floor(Date.now() / 60000), v = Number(c.get(k) || 0) + 1;
  c.put(k, String(v), 120);
  if (v > (n || 120)) throw new Error('Za dużo zapytań — spróbuj za minutę.');
}

/* ---------- API dla aplikacji ---------- */
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return out_({ok: true, service: 'szz1-muzyka', version: MUSIC_VERSION}); }
function doPost(e) {
  var b = {};
  try { b = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (x) { return out_({ok: false, error: 'Zły format zapytania.'}); }
  try {
    if (b.action === 'me') { var h = who_(b.token); return out_({ok: true, beta: h.beta, admin: h.admin}); }
    var me = whoIs_(b.token), uid = userKey_(me);
    rate_(uid, b.action === 'audio' ? 60 : 200);
    return out_(handle_(b, me, uid));
  } catch (err) {
    var m = String(err && err.message || err);
    if (!/^AUTH:|^BETA:|Za dużo|Ustaw w hubie/.test(m)) console.error('music ' + b.action + ': ' + m);
    return out_({ok: false, error: m});
  }
}
function handle_(b, me, uid) {
  var a = b.action;
  if (a === 'lib') {
    try { pollTelegram(8000); } catch (e) {}   // nowe pliki od bota od razu, bez czekania na wyzwalacz
    var db = loadDb_(uid), links = linkedTg_(uid);
    return {ok: true, me: me, tracks: db.order.map(function (id) { return db.tracks[id]; }).filter(Boolean).map(publicTrack_),
      fav: db.fav, playlists: db.playlists, history: db.history.slice(0, 50), usedMb: Math.round(usedMb_(db)), quotaMb: USER_QUOTA_MB,
      telegram: links, bot: P_().getProperty('BOT_USERNAME') || '', yt: !!P_().getProperty('YT_KEY')};
  }
  if (a === 'audio' || a === 'cover') {
    var t = loadDb_(uid).tracks[b.id];
    if (!t) throw new Error('Nie ma takiego utworu w Twojej bibliotece.');
    var fid = a === 'audio' ? t.fileId : t.coverId; if (!fid) throw new Error('Brak pliku.');
    if (a === 'audio' && b.stream) {   // strumień prosto z Dysku: gra od razu, z przewijaniem (link zna tylko właściciel utworu)
      if (!t.shared) { DriveApp.getFileById(fid).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); withDb_(uid, function (d) { if (d.tracks[t.id]) d.tracks[t.id].shared = true; }); }
      return {ok: true, mime: t.mime, url: 'https://drive.usercontent.google.com/download?id=' + fid + '&export=download&confirm=t'};
    }
    var blob = DriveApp.getFileById(fid).getBlob();
    return {ok: true, mime: a === 'audio' ? (t.mime || blob.getContentType()) : 'image/jpeg', data: Utilities.base64Encode(blob.getBytes())};
  }
  if (a === 'fav') return withDb_(uid, function (db) {
    if (!db.tracks[b.id]) throw new Error('Nie ma takiego utworu.');
    var i = db.fav.indexOf(b.id); if (b.on && i < 0) db.fav.unshift(b.id); if (!b.on && i >= 0) db.fav.splice(i, 1);
    return {ok: true, fav: db.fav};
  });
  if (a === 'del') return withDb_(uid, function (db) {
    var t = db.tracks[b.id]; if (!t) return {ok: true};
    [t.fileId, t.coverId].forEach(function (id) { if (id) try { DriveApp.getFileById(id).setTrashed(true); } catch (x) {} });
    delete db.tracks[b.id]; db.order = db.order.filter(function (x) { return x !== b.id; }); db.fav = db.fav.filter(function (x) { return x !== b.id; });
    db.playlists.forEach(function (p) { p.items = p.items.filter(function (x) { return x !== b.id; }); });
    return {ok: true};
  });
  if (a === 'edit') return withDb_(uid, function (db) {
    var t = db.tracks[b.id]; if (!t) throw new Error('Nie ma takiego utworu.');
    if (b.title) t.title = String(b.title).slice(0, 200); if (b.artist != null) t.artist = String(b.artist).slice(0, 200);
    t.version = versionOf_(t.title); return {ok: true, track: publicTrack_(t)};
  });
  if (a === 'played') return withDb_(uid, function (db) {
    if (!db.tracks[b.id]) return {ok: true};
    db.history = [{id: b.id, at: new Date().toISOString()}].concat(db.history.filter(function (h) { return h.id !== b.id; })).slice(0, 200);
    return {ok: true};
  });
  if (a === 'pl') return withDb_(uid, function (db) {   // playlisty: op = create | rename | delete | add | remove | order
    var p = db.playlists.filter(function (x) { return x.id === b.id; })[0];
    if (b.op === 'create') { p = {id: Utilities.getUuid().slice(0, 8), name: String(b.name || 'Nowa playlista').slice(0, 80), desc: String(b.desc || '').slice(0, 300), items: [], created: new Date().toISOString()};
      if (b.track && db.tracks[b.track]) p.items.push(b.track); db.playlists.push(p); return {ok: true, playlist: p, playlists: db.playlists}; }
    if (!p) throw new Error('Nie ma takiej playlisty.');
    if (b.op === 'rename') { if (b.name) p.name = String(b.name).slice(0, 80); if (b.desc != null) p.desc = String(b.desc).slice(0, 300); }
    else if (b.op === 'delete') db.playlists = db.playlists.filter(function (x) { return x !== p; });
    else if (b.op === 'add') { if (db.tracks[b.track] && p.items.indexOf(b.track) < 0) p.items.push(b.track); }
    else if (b.op === 'remove') p.items = p.items.filter(function (x) { return x !== b.track; });
    else if (b.op === 'order') { var set = {}; p.items.forEach(function (x) { set[x] = 1; }); p.items = (b.items || []).filter(function (x) { return set[x]; }); }
    return {ok: true, playlists: db.playlists};
  });
  if (a === 'link') {   // kod do połączenia z Telegramem (ważny 15 minut)
    var code = String(Math.floor(100000 + Math.random() * 900000));
    CacheService.getScriptCache().put('link:' + code, JSON.stringify({uid: uid, me: me}), 900);
    return {ok: true, code: code, bot: P_().getProperty('BOT_USERNAME') || ''};
  }
  if (a === 'unlink') { unlinkTg_(uid); return {ok: true}; }
  if (a === 'yt') return {ok: true, data: ytFind_(b)};
  if (a === 'search' || a === 'artist' || a === 'album' || a === 'chart' || a === 'radio') return {ok: true, data: deezer_(a, b)};
  throw new Error('Nieznana akcja.');
}

/* ---------- powiązania Telegram ↔ osoba z grafiku ---------- */
function linkedTg_(uid) { var v = P_().getProperty('u2tg:' + uid); return v ? JSON.parse(v) : null; }
function unlinkTg_(uid) { var l = linkedTg_(uid); if (l) P_().deleteProperty('tg2u:' + l.id); P_().deleteProperty('u2tg:' + uid); }
function tgUser_(tgId) { var v = P_().getProperty('tg2u:' + tgId); return v ? JSON.parse(v) : null; }

/* ---------- Telegram: odpytywanie co minutę ---------- */
function tg_(method, payload) {
  var tok = P_().getProperty('TG_TOKEN'); if (!tok) throw new Error('Brak TG_TOKEN we Właściwościach skryptu.');
  var r = UrlFetchApp.fetch('https://api.telegram.org/bot' + tok + '/' + method, {method: 'post', contentType: 'application/json', payload: JSON.stringify(payload || {}), muteHttpExceptions: true});
  var j = JSON.parse(r.getContentText()); if (!j.ok) throw new Error('Telegram ' + method + ': ' + j.description);
  return j.result;
}
function pollTelegram(budgetMs) {
  if (!P_().getProperty('TG_TOKEN')) return;
  var lock = LockService.getScriptLock(); if (!lock.tryLock(typeof budgetMs === 'number' ? 300 : 5000)) return;
  try {
    if (!P_().getProperty('BOT_USERNAME')) { try { P_().setProperty('BOT_USERNAME', tg_('getMe').username); tg_('deleteWebhook', {}); } catch (e) {} }
    var started = Date.now(), offset = Number(P_().getProperty('TG_OFFSET') || 0);
    var limit = typeof budgetMs === 'number' ? budgetMs : 45000;
    while (Date.now() - started < limit) {
      var ups = tg_('getUpdates', {offset: offset, timeout: 0, allowed_updates: ['message', 'callback_query']});
      if (!ups.length) break;
      for (var i = 0; i < ups.length; i++) {
        offset = ups[i].update_id + 1; P_().setProperty('TG_OFFSET', String(offset));   // zapis przed obsługą = brak podwójnej obsługi
        try { onUpdate_(ups[i]); } catch (err) { console.error('tg update ' + ups[i].update_id + ': ' + err); }
      }
    }
  } finally { lock.releaseLock(); }
}
function say_(chat, text, extra) { var p = {chat_id: chat, text: text, parse_mode: 'HTML', disable_web_page_preview: true}; for (var k in extra || {}) p[k] = extra[k]; return tg_('sendMessage', p); }
function h_(s) { return String(s == null ? '' : s).replace(/[&<>]/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c]; }); }

function onUpdate_(u) {
  if (u.callback_query) return onButton_(u.callback_query);
  var m = u.message; if (!m || !m.from || m.chat.type !== 'private') return;
  var who = tgUser_(m.from.id), text = String(m.text || '').trim();
  if (/^\/start\b/.test(text)) {
    var code = text.split(/\s+/)[1];
    if (code) {
      var raw = CacheService.getScriptCache().get('link:' + code);
      if (!raw) return say_(m.chat.id, 'Kod wygasł albo jest błędny. Wygeneruj nowy w aplikacji: <b>Muzyka → Połącz z Telegramem</b>.');
      var l = JSON.parse(raw); CacheService.getScriptCache().remove('link:' + code);
      unlinkTg_(l.uid); var old = tgUser_(m.from.id); if (old) P_().deleteProperty('u2tg:' + old.uid);
      P_().setProperty('tg2u:' + m.from.id, JSON.stringify({uid: l.uid, me: l.me}));
      P_().setProperty('u2tg:' + l.uid, JSON.stringify({id: m.from.id, name: m.from.username || m.from.first_name || ''}));
      return say_(m.chat.id, '✅ Połączono z kontem <b>' + h_(l.me) + '</b> w SZZ1 Grafik.\n\nWysyłaj albo przesyłaj mi pliki muzyczne — trafią do Twojej biblioteki w aplikacji.');
    }
    return say_(m.chat.id, 'Cześć! To bot muzyki SZZ1 Grafik.\n\nŻeby zacząć, otwórz aplikację → <b>Muzyka → Połącz z Telegramem</b>.');
  }
  if (/^\/help\b/.test(text)) return say_(m.chat.id, '🎵 <b>Jak to działa</b>\nWyślij albo prześlij mi plik muzyczny (do 20 MB) — zapiszę go w Twojej bibliotece SZZ1 Grafik.\n\n/library — otwórz bibliotekę\n/playlists — Twoje playlisty\n/status — stan połączenia\n\nZapisuj tylko muzykę, do której masz prawo.');
  if (!who) return say_(m.chat.id, 'Najpierw połącz konto: w aplikacji <b>Muzyka → Połącz z Telegramem</b>.');
  if (/^\/library\b/.test(text)) return say_(m.chat.id, '🎧 Twoja biblioteka: ' + prop_('APP_URL'));
  if (/^\/status\b/.test(text)) { var dbs = loadDb_(who.uid); return say_(m.chat.id, '✅ Połączono z <b>' + h_(who.me) + '</b>\nUtwory: ' + dbs.order.length + '\nMiejsce: ' + Math.round(usedMb_(dbs)) + ' z ' + USER_QUOTA_MB + ' MB'); }
  if (/^\/playlists\b/.test(text)) { var dbp = loadDb_(who.uid); return say_(m.chat.id, dbp.playlists.length ? '📃 ' + dbp.playlists.map(function (p) { return '<b>' + h_(p.name) + '</b> — ' + p.items.length; }).join('\n') : 'Nie masz jeszcze playlist. Utwórz je w aplikacji.'); }
  var a = m.audio || (m.document && /^audio\//.test(m.document.mime_type || '') ? m.document : null);
  if (m.voice) return say_(m.chat.id, 'To wiadomość głosowa — zapisuję tylko pliki muzyczne.');
  if (!a) { if (text) say_(m.chat.id, 'Wyślij mi plik muzyczny albo wpisz /help.'); return; }
  return saveAudio_(m, a, who);
}
function saveAudio_(m, a, who) {
  var mime = a.mime_type || 'audio/mpeg';
  if (!AUDIO_EXT[mime]) return say_(m.chat.id, 'Ten format (' + h_(mime) + ') nie jest obsługiwany. Wyślij MP3, M4A, OGG, FLAC albo WAV.');
  if ((a.file_size || 0) > MAX_BYTES) return say_(m.chat.id, 'Plik ma ' + Math.round(a.file_size / 1048576) + ' MB — boty Telegrama mogą pobrać najwyżej 20 MB.');
  var db = loadDb_(who.uid);
  if (db.imports[a.file_unique_id]) return say_(m.chat.id, 'Ten utwór już jest w Twojej bibliotece. 👍');
  if (usedMb_(db) + (a.file_size || 0) / 1048576 > USER_QUOTA_MB) return say_(m.chat.id, 'Brak miejsca: limit to ' + USER_QUOTA_MB + ' MB. Usuń coś w aplikacji.');
  var tok = P_().getProperty('TG_TOKEN'), f = tg_('getFile', {file_id: a.file_id});
  var blob = UrlFetchApp.fetch('https://api.telegram.org/file/bot' + tok + '/' + f.file_path).getBlob();
  var bytes = blob.getBytes(); if (bytes.length > MAX_BYTES) return say_(m.chat.id, 'Plik jest za duży.');
  var head = bytes.slice(0, 12), sig = String.fromCharCode.apply(null, head.map(function (x) { return x & 255; }));
  if (!/^(ID3|\xFF[\xE0-\xFF]|OggS|fLaC|RIFF|....ftyp|\x1A\x45\xDF\xA3)/.test(sig)) return say_(m.chat.id, 'To nie wygląda na plik audio — nie zapisuję.');
  var name = a.file_name || '', title = a.title || name.replace(/\.[a-z0-9]+$/i, '') || 'Bez tytułu', artist = a.performer || '';
  if (!a.performer && / - /.test(title)) { var parts = title.split(' - '); artist = parts.shift().trim(); title = parts.join(' - ').trim(); }
  var id = Utilities.getUuid().replace(/-/g, '').slice(0, 12), folder = userFolder_(who.uid);
  var file = folder.createFile(blob.setName(id + '.' + AUDIO_EXT[mime]));
  var coverId = '';
  var th = a.thumbnail || a.thumb;
  if (th) { try { var tf = tg_('getFile', {file_id: th.file_id}); coverId = folder.createFile(UrlFetchApp.fetch('https://api.telegram.org/file/bot' + tok + '/' + tf.file_path).getBlob().setName(id + '.jpg')).getId(); } catch (e) {} }
  var t = {id: id, title: title.slice(0, 200), artist: artist.slice(0, 200), album: '', duration: a.duration || 0, version: versionOf_(title),
    source: m.forward_origin || m.forward_from || m.forward_from_chat ? 'telegram-forward' : 'telegram', sourceId: a.file_unique_id,
    fileId: file.getId(), coverId: coverId, mime: mime, size: bytes.length, added: new Date().toISOString()};
  withDb_(who.uid, function (d) { d.tracks[id] = t; d.order.unshift(id); d.imports[a.file_unique_id] = id; });
  return say_(m.chat.id, '🎵 <b>Zapisano!</b>\n\n<b>' + h_(t.title) + '</b>' + (t.artist ? '\n' + h_(t.artist) : '') + (t.version !== 'original' ? '\nWersja: ' + t.version : ''),
    {reply_markup: {inline_keyboard: [[{text: '❤️ Do ulubionych', callback_data: 'fav:' + id}, {text: '↩️ Cofnij', callback_data: 'del:' + id}], [{text: '🎧 Otwórz bibliotekę', url: prop_('APP_URL')}]]}});
}
function onButton_(q) {
  var who = tgUser_(q.from.id), parts = String(q.data || '').split(':'), msg = 'OK';
  if (!who) msg = 'Najpierw połącz konto w aplikacji.';
  else if (parts[0] === 'fav') { handle_({action: 'fav', id: parts[1], on: true}, who.me, who.uid); msg = '❤️ Dodano do ulubionych'; }
  else if (parts[0] === 'del') { handle_({action: 'del', id: parts[1]}, who.me, who.uid); msg = 'Usunięto z biblioteki';
    try { tg_('editMessageText', {chat_id: q.message.chat.id, message_id: q.message.message_id, text: '↩️ Cofnięto — utworu nie ma w bibliotece.'}); } catch (e) {} }
  tg_('answerCallbackQuery', {callback_query_id: q.id, text: msg});
}

/* ---------- katalog: Deezer API (bez klucza; tylko metadane i oficjalne 30-sekundowe fragmenty) ----------
   Adresy fragmentów wygasają — nie zapisujemy ich na stałe, cache najwyżej 20 minut. */
var DZ = 'https://api.deezer.com';
function dzTrack_(t) {
  if (!t || !t.id) return null;
  var al = t.album || {}, ar = t.artist || {};
  return {id: 'dz' + t.id, title: t.title || t.title_short || '', artist: ar.name || '', artistId: ar.id || 0, album: al.title || '', albumId: al.id || 0,
    cover: al.cover_medium || al.cover || '', coverXl: al.cover_xl || al.cover_big || '', duration: t.duration || 0, preview: t.preview || '', link: t.link || '',
    explicit: !!t.explicit_lyrics, version: versionOf_(t.title), rank: t.rank || 0};
}
function dzArtist_(a) { return a && a.id ? {id: a.id, name: a.name, pic: a.picture_medium || '', picXl: a.picture_xl || a.picture_big || '', fans: a.nb_fan || 0, albums: a.nb_album || 0, link: a.link || ''} : null; }
function dzAlbum_(a) { return a && a.id ? {id: a.id, title: a.title, artist: (a.artist || {}).name || '', cover: a.cover_medium || '', coverXl: a.cover_xl || a.cover_big || '', year: String(a.release_date || '').slice(0, 4), type: a.record_type || '', link: a.link || ''} : null; }
function dzGet_(paths) {
  var c = CacheService.getScriptCache(), out = {}, need = [];
  paths.forEach(function (p) { var h = c.get('dz:' + p); if (h) out[p] = JSON.parse(h); else need.push(p); });
  if (need.length) {
    var rs = UrlFetchApp.fetchAll(need.map(function (p) { return {url: DZ + p, muteHttpExceptions: true}; }));
    rs.forEach(function (r, i) {
      var j = {}; try { j = JSON.parse(r.getContentText()); } catch (e) {}
      if (j.error) throw new Error('Katalog muzyki chwilowo nie odpowiada.');
      out[need[i]] = j; var s = JSON.stringify(j); if (s.length < 90000) c.put('dz:' + need[i], s, 1200);
    });
  }
  return out;
}
function list_(j, fn) { return ((j && j.data) || []).map(fn).filter(Boolean); }
function deezer_(a, b) {
  if (a === 'search') {
    var q = String(b.q || '').trim().slice(0, 120); if (!q) return {tracks: [], artists: [], albums: []};
    var e = encodeURIComponent(q), t = b.type || 'all', paths = [];
    if (t === 'all' || t === 'tracks') paths.push('/search?q=' + e + '&limit=' + (t === 'all' ? 25 : 50));
    if (t === 'all' || t === 'artists') paths.push('/search/artist?q=' + e + '&limit=' + (t === 'all' ? 8 : 30));
    if (t === 'all' || t === 'albums') paths.push('/search/album?q=' + e + '&limit=' + (t === 'all' ? 8 : 30));
    var r = dzGet_(paths), o = {tracks: [], artists: [], albums: []};
    paths.forEach(function (p) {
      if (/^\/search\?/.test(p)) o.tracks = list_(r[p], dzTrack_);
      else if (/artist/.test(p)) o.artists = list_(r[p], dzArtist_);
      else o.albums = list_(r[p], dzAlbum_);
    });
    return o;
  }
  if (a === 'chart') { var c = dzGet_(['/chart/0'])['/chart/0'] || {};
    return {tracks: list_(c.tracks, dzTrack_), artists: list_(c.artists, dzArtist_), albums: list_(c.albums, dzAlbum_)}; }
  var id = Number(b.id); if (!id) throw new Error('Brak identyfikatora.');
  if (a === 'artist') {
    var ps = ['/artist/' + id, '/artist/' + id + '/top?limit=10', '/artist/' + id + '/albums?limit=20', '/artist/' + id + '/related?limit=12'], ra = dzGet_(ps);
    return {artist: dzArtist_(ra[ps[0]]), top: list_(ra[ps[1]], dzTrack_), albums: list_(ra[ps[2]], dzAlbum_), related: list_(ra[ps[3]], dzArtist_)};
  }
  if (a === 'album') {
    var al = dzGet_(['/album/' + id])['/album/' + id] || {}, base = dzAlbum_(al);
    return {album: base, tracks: list_(al.tracks, function (t) { t.album = t.album || al; return dzTrack_(t); })};
  }
  if (a === 'radio') return {tracks: list_(dzGet_(['/artist/' + id + '/radio?limit=30'])['/artist/' + id + '/radio?limit=30'], dzTrack_)};
}

/* ---------- całe utwory: dopasowanie utworu z katalogu do wideo YouTube (YouTube Data API v3) ----------
   Odtwarzanie wyłącznie oficjalnym odtwarzaczem YouTube w aplikacji (IFrame Player API).
   Limit Google: ok. 100 wyszukiwań dziennie na projekt — dlatego każde dopasowanie zapamiętujemy na stałe. */
function ytFind_(b) {
  var key = P_().getProperty('YT_KEY'); if (!key) throw new Error('Całe utwory z YouTube nie są jeszcze włączone.');
  var id = String(b.id || '').replace(/[^0-9]/g, ''), memo = id ? P_().getProperty('ytid:' + id) : '';
  if (memo) return {videoId: memo};
  var q = String(b.q || '').slice(0, 150); if (!q) throw new Error('Brak tytułu.');
  var u = 'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&videoCategoryId=10&maxResults=6&q=' + encodeURIComponent(q) + '&key=' + key;
  var r = UrlFetchApp.fetch(u, {muteHttpExceptions: true}), j = JSON.parse(r.getContentText());
  if (j.error) throw new Error(/quota/i.test(j.error.message || '') ? 'Dzienny limit wyszukiwań YouTube wyczerpany — spróbuj jutro.' : 'YouTube: ' + (j.error.message || 'błąd'));
  var items = j.items || []; if (!items.length) throw new Error('Nie znaleziono tego utworu na YouTube.');
  // najpierw oficjalne „Topic” (audio od wytwórni), potem pozostałe
  var pick = items.filter(function (x) { return / - Topic$/.test(x.snippet.channelTitle); })[0] || items[0];
  var vid = pick.id.videoId; if (id) P_().setProperty('ytid:' + id, vid);
  return {videoId: vid};
}
