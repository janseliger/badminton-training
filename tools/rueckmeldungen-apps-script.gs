/**
 * Empfängt Rückmeldungen aus der Trainings-App und schreibt sie in diese Google-Tabelle.
 * Einrichtung: docs/rueckmeldungen.md
 *
 * Blatt „Einheiten“: eine Zeile pro durchgeführter Einheit (Gesamteindruck, Notiz).
 * Blatt „Übungen“:  eine Zeile pro Übung und Einheit (Bewertung, geplante Zeit, vorzeitig beendet nach).
 *                   Gut für Pivot-Tabellen: z. B. Anzahl „zu schwer“ je Übung.
 */
const MAX = 2000;

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const d = JSON.parse(e.postData.contents);
    if (!d || d.v !== 1 || !d.workout || !Array.isArray(d.exercises)) return out('ignoriert');
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const units = sheet(ss, 'Einheiten', ['Empfangen', 'Datum', 'Einheit', 'Gerät', 'Gesamteindruck', 'Notiz', 'Dauer (Min.)', 'Bewertet', 'Vorzeitig beendet', 'ID']);
    const ex = sheet(ss, 'Übungen', ['Datum', 'Einheit', 'Teil', 'Übung', 'Bewertung', 'Geplant (Sek.)', 'Beendet nach (Sek.)', 'Gerät', 'ID']);
    const id = s(d.id, 60);
    if (units.getLastRow() > 1 && units.getRange(2, 10, units.getLastRow() - 1, 1).getValues().some(r => r[0] === id)) return out('schon da');
    const date = new Date(d.date);
    const list = d.exercises.slice(0, 60);
    units.appendRow([new Date(), date, s(d.title), s(d.device, 20), s(d.overall), s(d.note, MAX), Number(d.minutes) || '',
      list.filter(x => x.rating).length, list.filter(x => x.stoppedAt !== '' && x.stoppedAt != null).length, id]);
    const rows = list.map(x => [date, s(d.title), s(x.part), s(x.name), s(x.rating), Number(x.planned) || '', x.stoppedAt === '' ? '' : Number(x.stoppedAt), s(d.device, 20), id]);
    (d.pauses || []).slice(0, 20).forEach(p => rows.push([date, s(d.title), s(p.part), 'Pause zwischen den Übungen', '', Number(p.planned) || '', Number(p.stoppedAt), s(d.device, 20), id]));
    if (rows.length) ex.getRange(ex.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
    return out('ok');
  } catch (err) {
    return out('Fehler');
  } finally {
    lock.releaseLock();
  }
}

function doGet() { return out('Rückmeldungen-Empfang läuft.'); }

function sheet(ss, name, head) {
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(head); sh.setFrozenRows(1); sh.getRange(1, 1, 1, head.length).setFontWeight('bold'); }
  return sh;
}
function s(v, n) { return String(v == null ? '' : v).slice(0, n || 200).replace(/^[=+\-@]/, "'$&"); }
function out(t) { return ContentService.createTextOutput(t); }
