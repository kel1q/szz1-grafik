/***** SZZ1 · grafik API — filtr RODO + urodziny (v3.1) *****
 * Dodaj ten plik do projektu z pwa_api.gs jako OSTATNI plik na liście (kolejność ma znaczenie),
 * potem: Wdróż → Zarządzaj wdrożeniami → Edytuj → Nowa wersja (adres /exec się nie zmienia).
 *
 * Co robi, bez zmieniania istniejącego kodu:
 *  1. Odpowiedź „schedule”: każda osoba dostaje pełne kody TYLKO dla siebie (pole „me”).
 *     Inni widzą wyłącznie I albo II. Urlopy, L4, UZ, UO, nadgodziny („100%”) i inne wpisy innych osób są usuwane
 *     zanim cokolwiek wyjdzie z serwera. Gdy serwer nie wie, kim jest dana osoba — ukrywa wszystkim wszystko poza I/II.
 *  2. Usuwa zdjęcia innych osób (avatars) — własne zdjęcie (avatar) zostaje; akcje starej gry są wyłączone. Flaga „game” (rola Beta Tester) zostaje — z niej korzysta Muzyka.
 *  3. Dodaje „birthdays” (dzień i miesiąc) z Właściwości skryptu SZZ1_BIRTHDAYS — dane nie leżą w publicznym kodzie.
 * Jeśli cokolwiek pójdzie nie tak przy filtrowaniu, grafik NIE jest wysyłany (bezpieczniej: brak danych niż wyciek).
 */
var SZZ1_GAME_ACTIONS_ = {game: 1, gameSave: 1, gameTop: 1, room: 1};

function szz1Json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function szz1Work_(v) {
  var u = String(v == null ? '' : v).trim().toUpperCase().replace(/\s+/g, ' ');
  if (/^I( 100%)?$/.test(u)) return 'I';
  if (/^II( 100%)?$/.test(u)) return 'II';
  return '';
}
function szz1Privatize_(data, me) {
  if (!data || !data.people || !data.days) return data;           // „same: true” — brak danych do filtrowania
  var mine = -1;
  if (me) for (var k = 0; k < data.people.length; k++) if (data.people[k] && data.people[k].name === me) { mine = k; break; }
  data.days.forEach(function (r) {
    r.codes = (r.codes || []).map(function (c, j) { return j === mine ? c : szz1Work_(c); });
  });
  return data;
}
function szz1Birthdays_(data) {
  var raw = PropertiesService.getScriptProperties().getProperty('SZZ1_BIRTHDAYS');
  if (!raw) return [];
  var list = JSON.parse(raw), people = (data && data.people) || [];
  // imię w grafiku może być zapisane inaczej (Katia / Kateryna) — dopasowujemy po aliasach
  return list.map(function (b) {
    var al = [b.name].concat(b.aliases || []).map(function (x) { return String(x).toLowerCase(); });
    var hit = people.filter(function (p) {
      var n = String(p.name || '').toLowerCase();
      return al.some(function (a) { return n === a || n.split(/\s+/)[0] === a; });
    })[0];
    return {name: hit ? hit.name : b.name, date: b.date};
  });
}

var szz1OrigDoPost_ = doPost;
doPost = function (e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (x) {}
  if (SZZ1_GAME_ACTIONS_[body.action]) return szz1Json_({ok: false, error: 'Gra została wyłączona.'});
  var out = szz1OrigDoPost_(e);
  if (body.action !== 'schedule' && body.action !== 'login') return out;
  try {
    var j = JSON.parse(out.getContent());
    if (!j || !j.ok) return out;
    delete j.avatars;   // zdjęcia INNYCH osób usuwamy; własne „avatar” i „game” (rola Beta Tester) zostają
    if (body.action === 'schedule') {
      j.data = szz1Privatize_(j.data, j.me || '');
      try { j.birthdays = szz1Birthdays_(j.data); } catch (x) { j.birthdays = []; }
    }
    return szz1Json_(j);
  } catch (err) {
    console.error('SZZ1 RODO filter: ' + err);
    return body.action === 'schedule' ? szz1Json_({ok: false, error: 'Błąd serwera (filtr RODO). Spróbuj za chwilę.'}) : out;
  }
};
