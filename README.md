# Abo — Vertragsmanager

Lokale Einzelbenutzer-App mit React, TypeScript, Tailwind CSS, Express und PostgreSQL. Recharts stellt die Kostenverteilung und die Kostenvorschau dar. Das Dashboard zeigt ausschließlich aktive, bereits begonnene Verträge, Monats- und Jahreskosten, kommende Zahlungen und Kündigungsfristen. Suche und Kategorieauswahl filtern die Übersicht. Neue Verträge und Änderungen werden transaktional gespeichert. Ein Klick auf den Vertragstitel öffnet das vorausgefüllte Bearbeitungsformular.

## Starten

Voraussetzungen: Node.js 22.18+ (native TypeScript-Ausführung) und eine laufende Docker-Engine mit Compose.

### Mit Docker starten

```powershell
npm.cmd install
Copy-Item .env.example .env # Nur beim ersten Einrichten; vorhandene .env behalten
npm.cmd run db:up
npm.cmd run db:setup
npm.cmd run dev
```

Frontend: http://127.0.0.1:5173 · API: http://127.0.0.1:3001

`db:up` startet PostgreSQL 17 im Container `abomanager-db-1` und wartet auf den Healthcheck. Der Datenbankport ist ausschließlich auf `127.0.0.1:5432` veröffentlicht. Der Container startet mit der Docker-Engine automatisch wieder (`unless-stopped`). Der npm-Helfer verwendet die erreichbare native Docker-Engine, alternativ Docker in der WSL-Distribution `Ubuntu-24.04`.

Weitere Befehle:

```powershell
npm.cmd run db:status
npm.cmd run db:logs
npm.cmd run db:down
```

`db:setup` erstellt die Tabellen und legt acht fiktive Verträge an, sofern die Vertragstabelle leer ist. Wiederholte Aufrufe überschreiben keine Daten. Beispieldaten sind keine echten Anbieterpreise. PostgreSQL muss vor `db:setup` erreichbar sein. Zugangsdaten und Verbindungsadresse für die lokale Entwicklung stehen in `.env.example`; `.env` ist aus Git ausgeschlossen. Die Compose-Zugangsdaten gelten nur für die lokale Entwicklung.

Die Daten liegen im persistenten Docker-Volume `abomanager_postgres_data` und bleiben nach Neuladen, Container-Neustarts und `db:down` erhalten. `docker compose down -v` löscht das Volume. Keine lokalen Ersatzdaten bei Datenbankausfällen.

Die neun zuvor lokal gespeicherten Verträge samt Bedingungen wurden in den Container übernommen. Die ursprünglichen Daten unter `data/postgres` und die Sicherung `data/pre-docker-backup.json` bleiben erhalten und sind aus Git ausgeschlossen. Die frühere eingebettete PostgreSQL-Laufzeit wird nicht mehr benötigt.

## Prüfen

```powershell
npm.cmd test
npm.cmd run test:integration # Benötigt die laufende Docker-Datenbank
npm.cmd run build
```

`npm run dev` startet Frontend und API. `npm start` startet nur die API; `dist` enthält den separaten Frontend-Build. Für Deployment Frontend und `/api` über einen Reverse Proxy zusammenführen. Das Grundgerüst hat noch keine Benutzerverwaltung und ist auf Loopback für lokale Nutzung beschränkt.

## Datenmodell und Berechnung

`server/schema.sql` bildet contracts, contract_terms, reminders und payments gemäß Vorlage ab. Ergänzt sind Kategorie, die Einheit der Kündigungsfrist und eine eindeutige Zuordnung der aktuellen Bedingungen zu einem Vertrag. Preise und Zahlbeträge sind nichtnegative Integer-Centbeträge. Datumswerte für Vertragsfristen und Fälligkeiten sind PostgreSQL `date`, Zeitstempel für Versand und Zahlung `timestamptz`.

Abrechnungen: monatlich, vierteljährlich oder jährlich. Der monatliche Vergleichswert ist eine anteilige Hochrechnung; gerundet wird erst nach der Summierung. Er ist kein Nachweis tatsächlicher Zahlungen. Nächste Zahlungen werden aus dem ursprünglichen Vertragsbeginn berechnet. Ein am 31. gestarteter Vertrag wird im Februar auf den letzten verfügbaren Tag gekürzt und im März wieder am 31. fällig. Der 29. Februar bleibt bei jährlicher Abrechnung im nächsten Schaltjahr erhalten.

Kündigungsfristen: Tage, Wochen oder Kalendermonate vor dem Vertragsende. Die Frist gilt bis einschließlich des berechneten Tages (heutiges Datum in Europe/Berlin). Nach Ablauf der Frist wird die vereinbarte monatliche oder jährliche Verlängerung berücksichtigt, bei langen Vorlauffristen gegebenenfalls mehrfach. Verlängerungen werden immer vom ersten Vertragsende aus berechnet, um Datumsdrift zu vermeiden. Ohne Verlängerung verschwinden beendete Verträge aus der aktiven Übersicht. Zukünftige Verträge erscheinen ab Vertragsbeginn. Besondere Anbieterregeln wie „zum Monatsende“ oder ein gesonderter Abbuchungstag sind noch nicht modelliert.

`reminders` speichert In-App-Erinnerungspläne; `payments` ist für die nächsten Ausbaustufen vorbereitet. Automatischer externer Versand, verbuchte Zahlungen und der Kündigungsworkflow sind noch nicht implementiert. Die sichtbaren Fristen sind berechnete Hinweise, keine versendeten Erinnerungen.

## Verifikationsstand

Docker-Umstellung: PostgreSQL 17.11 im Container `abomanager-db-1` ist healthy. Nach Container-Neustart wurden alle vier Tabellen vollständig mit der Sicherung verglichen: 9 Verträge, 9 Vertragsbedingungen, 0 Erinnerungen und 0 Zahlungen, jeweils identisch. Die Express-API liefert HTTP 200 und alle neun Verträge aus dem Container. Produktionsbuild und vier Datumstests bestehen weiterhin.

Am 08.11.2026 erfolgreich geprüft: TypeScript und Produktionsbuild, vier Datumslogik-Tests, API-Abruf über den Vite-Proxy, Ablehnung ungültiger Eingaben, transaktionales Speichern eines zusätzlichen fiktiven GitHub-Pro-Vertrags (400 Cent), erneuter Abruf und Erhalt der acht ursprünglichen Datensätze nach PostgreSQL-Neustart. Die lokale Datenbank enthält dadurch aktuell neun Beispielverträge. Browserprüfung für Desktop und Smartphone war wegen eines nicht verfügbaren Browser-Zugriffshosts nicht möglich; responsive Darstellung und Dialogbedienung sind daher noch visuell zu verifizieren.

Vertragsbearbeitung geprüft: Integrationstest mit isolierter PostgreSQL-Testdatenbank für Erstellen, Bearbeiten aller Felder, erneutes Laden, unveränderte Vertrags-ID, ungültige Preise/Datumswerte und unbekannte IDs. Die Testdatenbank wird anschließend entfernt; vorhandene Verträge bleiben unberührt.

## Dashboard-Auswertungen

- Kosten nach Kategorien: Verteilung der aktiven Verträge auf monatlicher Vergleichsbasis, mit Beträgen und Prozentanteilen.
- Nächste Zahlungen: die nächsten fünf berechneten Fälligkeiten, jeweils mit dem vollen Abrechnungsbetrag.
- Teuerste Verträge: Top 5 nach monatlich umgerechnetem Preis.
- Kostenentwicklung: zwölfmonatige Vorschau ab dem laufenden Monat mit geplanten vollen Beiträgen je Zahlungsmonat. Berücksichtigt Abrechnungsintervalle, ursprüngliche Datumanker, Vertragsbeginn, feste Vertragsenden und automatische Verlängerungen. Aktive Verträge mit zukünftigem Beginn werden in der Vorschau ab ihrem Start berücksichtigt.

Die Vorschau ist keine historische Aufzeichnung: Es existieren noch keine verbuchten Zahlungen oder versionierten Preisänderungen. Die Berechnung nimmt aktuelle Preise und unveränderte automatische Verlängerungen an; der laufende Monat wird vollständig abgebildet. Alle neuen Auswertungen werden nach dem Speichern eines Vertrags erneut berechnet und sind unabhängig von der Suche und dem Kategoriefilter der Vertragstabelle.

Verifikation: sieben Berechnungstests sowie der PostgreSQL-Integrationstest inklusive Vorschau-Endpunkt und Produktionsbuild erfolgreich. Die neuen Ansichten wurden noch nicht visuell im Browser geprüft.

## Korrektur geplanter Verträge und Kostenvergleich

Verträge mit zukünftigem Startdatum bleiben in der Tabelle als Geplant sichtbar und bearbeitbar. Die aktuellen Kennzahlen, Kategorien und teuersten Verträge beziehen sich weiterhin nur auf bereits begonnene Verträge. Nächste Zahlungen und die Vorschau berücksichtigen auch geplante Verträge.

Die Kostenentwicklung zeigt standardmäßig monatliche Vergleichskosten (Jahr / 12, Quartal / 3). Über Fällige Beiträge lassen sich die vollen Zahlungsbeträge anzeigen. Ein jährlicher Beitrag von 10.000 Euro entspricht 833,33 Euro im monatlichen Vergleich und einer vollen Zahlung von 10.000 Euro im Fälligkeitsmonat. Vertragsbeginn/-ende werden im Vergleich monatsweise ohne taggenaue anteilige Kürzung berücksichtigt.

Regressionen geprüft: zukünftiger Jahresvertrag bleibt nach POST und GET sichtbar, Betrag und Datum bleiben erhalten, volle Jahreszahlung wird in zwölf Monaten genau einmal gezählt und monatlicher Vergleich separat berechnet.

## Frontend-Struktur und Navigation

```text
src/
  main.tsx                        # React-Einstieg
  app/App.tsx                     # Layout, Navigation, Daten und Vertragsdialog
  pages/
    DashboardPage.tsx              # Kennzahlen, Verträge, Fristen, Zahlungen, Vorschau
    InsightsPage.tsx               # Kategorien und teuerste Verträge
  components/
    dashboard/                    # CostForecast, UpcomingPayments
    insights/                     # CategoryCosts, ExpensiveContracts
    charts/theme.ts               # Gemeinsame Diagrammfarben und Tooltip-Stil
  types/contracts.ts              # Vertragsdaten und gemeinsame Komponenten-Props
  lib/format.ts                   # Geld-, Datums- und Monatsformatierung
  style.css
shared/calendar.ts                # Kalenderlogik für Frontend und Backend
```

Die Seiten werden bei Bedarf geladen. Die Navigation verwendet `#dashboard` und `#insights`, unterstützt direkte Links, Neuladen und Browser-Zurück/Vorwärts ohne Server-Routing. Verträge und Bearbeitungsdialog werden gemeinsam verwaltet; gespeicherte Änderungen sind in beiden Ansichten verfügbar. Auf Smartphones stehen die Karten untereinander.

## Kündigungserinnerungen

Die bisherige Fristenkarte ist in die Dashboard-Komponente `CancellationReminders` integriert. Sie zeigt alle laufenden/geplanten Verträge nach letztem Kündigungstag sortiert, Vertragsende und Kündigungsfrist getrennt, Erinnerungsdaten und den Verlängerungsmodus. Ein Filter begrenzt die Liste auf Fristen bis 30 Tage; Verträge mit Frist in maximal sieben Tagen werden zusätzlich in der Vertragstabelle hervorgehoben.

Standard: 30, 14 und 7 Kalendertage vor dem letzten Kündigungstag. Im gemeinsamen Vertragsformular sind bis zu zehn individuelle Tagesabstände von 1 bis 365 einstellbar; ein leeres Feld deaktiviert Erinnerungen. Einstellungen liegen in `contracts.reminder_days`, konkrete Termine in der bestehenden Tabelle `reminders` (zusätzlich deadline_date und offset_days). Ein eindeutiger Index verhindert doppelte Termine. Schema-Erweiterungen werden mit `npm run db:setup` angewendet.

Erinnerungen sind In-App-Hinweise, kein E-Mail-/Push-Versand. Termine werden bei Abrufen und Vertragsänderungen abgeglichen; bei geöffneter App werden die Daten alle 60 Sekunden aktualisiert. Sobald ein Erinnerungsdatum erreicht ist, bleibt der Hinweis bis zum letzten Kündigungstag sichtbar. Die Datumsgrenze ist Mitternacht in Europe/Berlin, die Kündigungsfrist gilt einschließlich des berechneten Tages. Gespeicherte Termine werden nicht als versendet markiert.

Tages-, Wochen- und Kalendermonatsfristen sowie monatliche/jährliche Verlängerungen werden aus den ursprünglichen Vertragsbedingungen berechnet. Nach einer verstrichenen Frist wird die nächste kündbare Laufzeit angezeigt; für sieben Tage wird auf die vorherige verstrichene Frist hingewiesen. Ohne automatische Verlängerung bleibt eine bereits verstrichene Frist bis zum Vertragsende sichtbar. Vertragliche Sonderregeln wie Werktage oder Monatsende werden nicht angenommen.

Verifikation: 16 Berechnungstests, Integrationstest für individuelle Abstände, Neuberechnung, Deduplizierung und Deaktivierung sowie Produktionsbuild erfolgreich.
