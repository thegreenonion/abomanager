# Abo — Vertragsmanager

Lokale Einzelbenutzer-App mit React, TypeScript, Tailwind CSS, Express und PostgreSQL. Dashboard, Insights und Zahlungsübersicht zeigen Verträge, Kosten, Zahlungstermine und Kündigungsfristen. Vertragstitel öffnen die Detailseite; dort ist das Bearbeiten möglich. Neue Verträge können manuell oder aus lokal ausgewerteten Text-PDFs angelegt werden. Importierte Angaben werden vor dem Speichern geprüft und korrigiert. Änderungen werden transaktional gespeichert.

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
npm.cmd run test:ui # Automatisierte DOM-/Formulartests, keine visuelle Prüfung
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

## Vertragsdetails

Ein Klick auf Vertragstitel im Dashboard, bei Zahlungen, Erinnerungen oder teuersten Verträgen navigiert zu `#contracts/<uuid>`. `src/pages/ContractDetailPage.tsx` lädt die Daten über `GET /api/contracts/:id`. Direkte Links, Neuladen und Browsernavigation funktionieren wie bei den anderen Seiten. Bearbeiten erfolgt über den separaten Button; nach Speichern werden die Details neu geladen. Gemeinsame abgeleitete Vertragswerte liegen in `server/contract-view.ts`, Detailtypen in `src/types/contract-detail.ts`.

Die Detailseite zeigt Bedingungen, Fristen, berechnete Fälligkeit, Jahres-/Monatsvergleich, Rang und Anteil an den jährlichen Vergleichskosten aller aktuell aktiven Verträge. Geplante oder inaktive Verträge erhalten keinen Anteil am aktiven Bestand. Tatsächlich bezahlte Gesamtkosten, Anzahl und Durchschnitt basieren ausschließlich auf `payments` mit `paid_at <= now()`. Unbezahlte oder zukünftig datierte Buchungen werden nicht als bezahlt gewertet. Fällige offene Buchungen werden separat angezeigt.

Das Diagramm summiert tatsächliche Zahlungen nach Zahlungsmonat in Europe/Berlin für die letzten zwölf Monate. Die bezahlte Gesamtsumme umfasst alle historischen Buchungen, die Liste zeigt die zehn neuesten. Fehlende Buchungen bleiben fehlend; es werden keine vergangenen Zahlungen aus dem Vertragsbeginn oder aktuellen Preisen erfunden. Zahlungsdaten müssen in `payments` erfasst sein; ein Zahlungsimport/-formular ist noch nicht implementiert.

Integration geprüft: getrennte Verträge, keine Zahlungen, bezahlte/offene/zukünftige Buchungen, Gesamtsumme, Durchschnitt, Jahresanteil, Rang und Diagrammaggregation. Tests nutzen ausschließlich eine isolierte Testdatenbank. Visuelle Browserprüfung steht aus.

## Zahlungsübersicht

Der eigene Reiter `#payments` lädt `src/pages/PaymentsPage.tsx` und verwendet `GET /api/payments/overview`. Die Berechnungen liegen in `server/payment-overview.ts`, die seitenspezifischen responsiven Styles in `src/pages/payments.css`.

Der Kalender umfasst den aktuellen und die folgenden elf Monate, ausschließlich mit Fälligkeiten ab heute. Monatswechsel und Tagesauswahl filtern die Zahlungsliste; Vertragstitel führen zur Detailseite. Monatliche, vierteljährliche und jährliche Termine verwenden den gemeinsamen, am Vertragsbeginn verankerten Algorithmus einschließlich Monatsenden und Schaltjahren. Automatische Verlängerungen werden angenommen, feste Vertragsenden begrenzen die Prognose.

Vorhandene Zahlungsbuchungen ersetzen die Prognose für denselben Vertrag und Abrechnungszeitraum (`period_start_date`), auch bei verschobenem Fälligkeitstag. Neue Buchungen müssen einen Zeitraum angeben. `booking_kind='full'` bezeichnet eine vollständige Buchung, `partial` Teilbeträge; bei Teilbeträgen wird nur ein verbleibender Rest prognostiziert. Vollständige Buchungen je Zeitraum und externe Importreferenzen sind durch eindeutige Indizes geschützt. Mehrdeutige Altbuchungen bleiben erhalten und lösen einen sichtbaren Hinweis aus. Offene Buchungen, als bezahlt erfasste Buchungen und Prognosen sind gekennzeichnet; Beispieldaten behalten ihre Kennzeichnung. Nur bereits erreichte Zahlungszeitpunkte gelten als bezahlt. Es erfolgt kein Bankabgleich.

Das Belastungsdiagramm vergleicht volle fällige Beiträge mit rechnerischen Monatskosten (Jahresbetrag/12 bzw. Quartalsbetrag/3). Der aktuelle Monat enthält nur verbleibende Fälligkeiten. Monatskosten verwenden den vollen Vergleichswert für Verträge, die im jeweiligen Monat laufen oder beginnen; sie werden nicht tageweise anteilig berechnet.

Dashboard, Kalender, Tages-/Monatsprognose, nächste fünf Zahlungsereignisse und nächste Zahlung je Vertrag verwenden dieselbe Berechnung in `server/payment-overview.ts` und denselben Datenzugriff in `server/payment-data.ts`. Nächste Zahlungen werden auch außerhalb des Diagrammzeitraums ermittelt. Offene überfällige Buchungen erscheinen separat; Kündigung oder Archivierung entfernt keine erfassten Verpflichtungen. Gekündigte laufende Verträge werden bis zum gespeicherten Ende weiter berücksichtigt, aber nicht verlängert.

Enddaten sind exklusive Laufzeitgrenzen: ein Monatsvertrag vom 1. Januar bis 1. Februar ohne Verlängerung hat genau eine vorausbezahlte Rate. Die Laufzeitkennzahl zählt vollständig vergangene Tage und stoppt am festen bzw. gekündigten Ende. `current_end_date` beschreibt die laufende Periode; `cancellation_end_date` das nächste noch kündbare Ende und `renewal_committed` eine bereits gebundene Verlängerung. Erinnerungen beziehen sich auf dessen Kündigungsfrist.

Im Formular sind ein fester Abbuchungstag (`billing_day`, leer = wie Vertragsbeginn) und ein fester Kündigungstag im letzten Laufzeitmonat (`notice_rule='month_day'`, `notice_day`) einstellbar. Erste Zahlung immer bei Vertragsbeginn, fehlende Monatstage werden gekürzt. Ein fester Kündigungstag liegt spätestens am letzten Tag vor der Laufzeitgrenze. Relative Fristen bleiben verfügbar. Bei Auswahl jährlicher Abrechnung setzt das Formular die Verlängerung automatisch auf jährlich; eine ausdrückliche manuelle Auswahl bleibt möglich.

`npm run db:setup` ergänzt die Spalten und ordnet bestehende Zahlungen einmalig einem Zeitraum zu, ohne historische Beträge, Zahlungsdaten oder Vertragswerte zu ändern. Mehrdeutige Altzuordnungen werden nicht erzwungen. Die Migration ist wiederholbar.

Verifiziert: 37 Berechnungstests, isolierter PostgreSQL-Integrationstest einschließlich gemeinsamer Prognosen, neuer Regeln, offener Verpflichtungen und Datenbankbeschränkungen sowie Produktionsbuild. Die visuelle Browserprüfung wurde von der automatischen Freigabeprüfung wegen weiterer privater Tabs im Browserfenster abgelehnt.

## Lokaler PDF-Import

„PDF importieren“ neben „Vertrag hinzufügen“ öffnet die Dateiauswahl mit Drag-and-drop. Unterstützt werden genau eine Text-PDF pro Import, höchstens 10 MB, 50 Seiten und 30 Sekunden Auswertungszeit. Scans ohne Text, passwortgeschützte und beschädigte Dateien erhalten konkrete Fehlermeldungen. Bei Dokumenten mit textlosen Seiten wird auf die nicht auswertbaren Seiten hingewiesen. OCR und externe KI-Dienste werden nicht verwendet.

Der Ablauf ist Auswählen → Auslesen → Prüfen/Korrigieren → Vertrag speichern. Anbieter, Tarifname, EUR-Beitrag, Abrechnung, Beginn/Ende, Mindestlaufzeit, Kündigungsfrist, feste Monatstage und Verlängerung werden anhand üblicher deutscher und ergänzender englischer Beschriftungen erkannt. Die Erkennung ist regelbasiert und deckt nicht jedes Layout oder jede Klausel ab. Statusmarkierungen unterscheiden erkannte Angaben, Vorschläge, fehlende Werte und mehrere Kandidaten. Fundstellen zeigen Textausschnitte und Seitenzahlen.

Rechnungsdatum und Leistungszeitraum ersetzen keinen Vertragsbeginn. Rechnungsbeträge ohne eindeutige Beitragszuordnung sind höchstens Vorschläge; Netto-, Rabatt- und Einmalbeträge werden nicht blind als wiederkehrende Preise übernommen. Explizite Mindestlaufzeiten und Enddaten haben Vorrang vor dem Zahlungsrhythmus. Ein ausdrücklich inklusive angegebener letzter Vertragstag wird in die exklusive Laufzeitgrenze umgerechnet. Nicht darstellbare Klauseln werden zur manuellen Prüfung markiert. Fehlende Pflichtangaben bleiben leer; insbesondere werden keine angeblich erkannten Kündigungsfristen erfunden. Vor dem Speichern ist die Bestätigung der geprüften Angaben erforderlich.

`POST /api/contract-imports/extract` nimmt `multipart/form-data` mit einer Datei im Feld `document` entgegen und liefert `{document_kind,page_count,draft,fields,warnings,term_months}`. Die Feldmetadaten enthalten Status, Kandidaten und Fundstellen. Fehler enthalten `{error,code}`. Upload- und Analysefehler werden mit 400/408/413/415/422/503 gemeldet. Die Antwort ist nicht cachebar. Die Analyse ist unabhängig von PostgreSQL und führt keinerlei Datenbankoperationen aus. Erst das bestätigte Formular verwendet die bestehende `POST /api/contracts`-Schnittstelle. Der Import erzeugt keine Zahlungsbuchungen und aktualisiert keine vorhandenen Verträge.

Die PDF wird mit Multer ausschließlich im Arbeitsspeicher angenommen und in einem zeitlich begrenzten Node-Worker mit PDF.js ausgelesen. Abbruch beendet den Worker; verspätete Antworten werden im Frontend ignoriert. PDFs werden nicht dauerhaft abgelegt, Dokumentinhalte nicht protokolliert und keine Inhalte an externe Dienste gesendet. Nach Verarbeitung oder Abbruch werden Referenzen auf die temporären Daten freigegeben. Schließen des Formulars verwirft den Entwurf. Es ist keine Datenbankmigration erforderlich.

Aufteilung: `server/imports/` enthält Upload, Worker, Textextraktion und Erkennungsregeln; `shared/contract-input.ts` das gemeinsame Validierungsschema; `shared/contract-import.ts` die Importtypen und Grenzen; `src/components/contracts/` die gemeinsamen Dialoge, Formularlogik und Statusanzeigen. Das Paket `pdfjs-dist` bleibt serverseitig und gelangt nicht in den Frontend-Build. Formularprüfungen laufen mit Vitest und jsdom, ohne Browser oder visuelle Kontrolle. Parser- und API-Tests verwenden ausschließlich synthetisch erzeugte PDFs; der PostgreSQL-Integrationstest prüft, dass erst das bestätigte Speichern genau einen Vertrag und keine Zahlung anlegt.
