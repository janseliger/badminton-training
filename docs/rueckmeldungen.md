# Rückmeldungen auswerten

Am Ende jeder Einheit gibt es eine kurze Rückmeldung: Gesamteindruck (zu leicht / genau richtig / zu schwer),
optional eine Bewertung je Übung und eine Notiz. Dazu merkt sich die App, bei welchen Übungen oder Pausen
vorzeitig auf „Weiter“ gedrückt wurde.

- **Auf dem Gerät:** immer gespeichert (letzte 30 Durchläufe).
- **Auf dem Server:** mit „Fertig & absenden“ geht die Rückmeldung anonym in eine Google-Tabelle.
  Ohne Internet wartet sie auf dem Gerät und wird beim nächsten Öffnen mit Internet gesendet.
  Gesendet werden keine Namen, nur eine zufällige Gerätekennung.

## Einrichten (einmalig, ca. 5 Minuten)

1. Neue Google-Tabelle anlegen, z. B. „Training Rückmeldungen“.
2. In der Tabelle: **Erweiterungen → Apps Script**. Den Inhalt von `tools/rueckmeldungen-apps-script.gs`
   hineinkopieren und speichern.
3. **Bereitstellen → Neue Bereitstellung → Typ: Web-App**.
   - Ausführen als: **Ich**
   - Zugriff: **Jeder**
   Dann „Bereitstellen“ und den Zugriff mit dem eigenen Google-Konto erlauben.
4. Die angezeigte Web-App-URL (endet auf `/exec`) in `assets/config.js` bei `feedbackUrl` eintragen.

Danach entstehen in der Tabelle zwei Blätter:

- **Einheiten:** eine Zeile pro Durchlauf mit Datum, Gesamteindruck, Notiz.
- **Übungen:** eine Zeile pro Übung und Durchlauf mit Bewertung, geplanter Zeit und „beendet nach … Sek.“.
  Mit einer Pivot-Tabelle (Zeilen: Übung, Spalten: Bewertung, Werte: Anzahl) sieht man schnell,
  welche Übungen oft zu schwer sind oder vorzeitig beendet werden.

Wird das Script später geändert: **Bereitstellen → Bereitstellungen verwalten → Bearbeiten → Neue Version**,
dann bleibt die URL gleich.
