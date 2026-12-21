/***** SZZ1 · Urodziny — mały serwer (Apps Script na prywatnym koncie) *****
 * Oddaje listę urodzin zespołu (imię + dzień i miesiąc, bez roku) tylko osobie zalogowanej w grafiku.
 * Token sprawdzamy w API grafiku (akcja „schedule”). Samych dat NIE ma w tym kodzie ani w GitHubie:
 * leżą we Właściwościach skryptu pod kluczem SZZ1_BIRTHDAYS (JSON: [{name, aliases, date:"MM-DD"}]).
 * Publikacja: Wdróż → Aplikacja internetowa, wykonuj jako: Ja, dostęp: Każdy.
 */
var GRAFIK_API = 'https://script.google.com/macros/s/AKfycby5Go2z8HoxWbvHCpx4H420EGTkWKjmKkYdn7HkW_Dl5KSw8Jvo6w0SVA-Al-z5klBoCw/exec';
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return out_({ok: true, service: 'szz1-urodziny'}); }
function doPost(e) {
  var b = {};
  try { b = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (x) { return out_({ok: false, error: 'Zły format.'}); }
  try {
    var people = people_(String(b.token || ''));
    return out_({ok: true, birthdays: list_(people)});
  } catch (err) { return out_({ok: false, error: String(err && err.message || err)}); }
}
// osoby z grafiku dla ważnego tokenu (pamięć 6 h, klucz = skrót tokenu, nie sam token)
function people_(token) {
  if (!token) throw new Error('AUTH');
  var c = CacheService.getScriptCache(), key = 'p:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token));
  var hit = c.get(key); if (hit) { try { return JSON.parse(hit); } catch (x) {} }
  var r = UrlFetchApp.fetch(GRAFIK_API, {method: 'post', contentType: 'text/plain', muteHttpExceptions: true, followRedirects: true,
    payload: JSON.stringify({action: 'schedule', token: token, month: '', hash: 'x'})});
  var j = {}; try { j = JSON.parse(r.getContentText()); } catch (x) {}
  if (!j.ok) throw new Error('AUTH');
  var names = ((j.data && j.data.people) || []).map(function (p) { return String(p.name || ''); });
  c.put(key, JSON.stringify(names), 21600);
  return names;
}
// imię w grafiku może być zapisane inaczej (Katia / Kateryna) — dopasowujemy po aliasach
function list_(people) {
  var raw = PropertiesService.getScriptProperties().getProperty('SZZ1_BIRTHDAYS');
  if (!raw) return [];
  return JSON.parse(raw).map(function (b) {
    var al = [b.name].concat(b.aliases || []).map(function (x) { return String(x).toLowerCase(); });
    var hit = people.filter(function (n) { n = n.toLowerCase(); return al.some(function (a) { return n === a || n.split(/\s+/)[0] === a; }); })[0];
    return {name: hit || b.name, date: b.date};
  }).filter(function (x) { return /^\d\d-\d\d$/.test(x.date); });
}
