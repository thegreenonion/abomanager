# Abo — Vertragsmanager

Lokale Einzelbenutzer-App mit React, TypeScript, Tailwind CSS, Express und PostgreSQL. Dashboard, Insights und Zahlungsübersicht zeigen Verträge, Kosten, Zahlungstermine und Kündigungsfristen. Vertragstitel öffnen die Detailseite; dort ist das Bearbeiten möglich. Neue Verträge werden manuell angelegt. Änderungen werden transaktional gespeichert.

Der Reiter **Archiv** (`#archive`, API `/api/archive`) zeigt inaktive Verträge sowie ausgelaufene Verträge ohne Verlängerung. Laufende Kündigungen erscheinen erst nach ihrem wirksamen Ende. Suche, Kategorienfilter und Sortierung erschließen die Einträge; Vertragslinks öffnen die Detailseite mit Rückweg zum Archiv. Kennzahlen umfassen Vertragszeitraum, volle Laufzeittage, Summe und Anzahl gespeicherter Zahlungen, durchschnittliche Zahlung sowie erste und letzte Zahlung. Zukünftige Zahlungsdaten zählen nicht zu den bezahlten Beträgen. Fehlende Zahlungshistorien werden gekennzeichnet und nicht anhand aktueller Preise geschätzt. Das Vertragsende ist eine exklusive Grenze.

## Starten

Für den Raspberry Pi neben dem bestehenden Pendelplaner gibt es eine
[Installationsanleitung mit Nginx und systemd](deploy/raspberry-pi/README.md).
Der Abomanager verwendet dort 8081 (Web), 3001 (lokale API) und 55432 (lokaler
PostgreSQL-Zugriff); der Pendelplaner behält 8080 und 3000.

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

### Im lokalen Netzwerk starten

Bei laufender Datenbank startet dieser Befehl Backend und Frontend gemeinsam:

```powershell
npm run dev:lan
```

Auf dem Handy im selben Netzwerk die von Vite angezeigte Network-Adresse öffnen, beispielsweise `http://PC-IP:5173`. Windows muss Node.js den eingehenden Zugriff im privaten Netzwerk erlauben. Der PC und der Startprozess müssen weiterlaufen. Port 5173 muss frei sein; einen bereits laufenden Entwicklungsserver vorher beenden. Unter PowerShell kann alternativ `npm.cmd run dev:lan` verwendet werden.

API-Anfragen laufen über den vorhandenen Vite-Proxy. Backend und PostgreSQL bleiben auf dem PC lokal gebunden. Die App hat keinen Login und sollte nur in einem vertrauenswürdigen lokalen Netzwerk erreichbar sein.

Weitere Befehle:

```powershell
npm.cmd run db:status
npm.cmd run db:logs
npm.cmd run db:down
```

`db:setup` erstellt und aktualisiert die Datenbankstruktur, ohne Beispieldaten anzulegen oder vorhandene Daten zu ersetzen. PostgreSQL muss vorher erreichbar sein. Zugangsdaten stehen in `.env.example`; `.env` ist aus Git ausgeschlossen. Die Compose-Zugangsdaten gelten nur für die lokale Entwicklung.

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

Am 08.11.2026 erfolgreich geprüft: TypeScript und Produktionsbuild, vier Datumslogik-Tests, API-Abruf über den Vite-Proxy, Ablehnung ungültiger Eingaben, transaktionales Speichern eines zusätzlichen fiktiven GitHub-Pro-Vertrags (400 Cent), erneuter Abruf und Erhalt der acht ursprünglichen Datensätze nach PostgreSQL-Neustart. Die damaligen Beispieldaten wurden inzwischen vollständig entfernt. Browserprüfung für Desktop und Smartphone war wegen eines nicht verfügbaren Browser-Zugriffshosts nicht möglich; responsive Darstellung und Dialogbedienung sind daher noch visuell zu verifizieren.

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

Das Diagramm summiert gespeicherte Zahlungen nach `paid_at` in Europe/Berlin für die letzten zwölf Monate. Die Gesamtsumme umfasst alle historischen Buchungen, die Liste zeigt die zehn neuesten. Fällige Beiträge werden automatisch in `payments` gespeichert, einschließlich nachgeholter Termine seit Vertragsbeginn beim ersten Abgleich. Ein Bankabgleich oder manuelles Zahlungsformular ist nicht implementiert.

Integration geprüft: getrennte Verträge, keine Zahlungen, bezahlte/offene/zukünftige Buchungen, Gesamtsumme, Durchschnitt, Jahresanteil, Rang und Diagrammaggregation. Tests nutzen ausschließlich eine isolierte Testdatenbank. Visuelle Browserprüfung steht aus.

## Zahlungsübersicht

Der eigene Reiter `#payments` lädt `src/pages/PaymentsPage.tsx` und verwendet `GET /api/payments/overview`. Die Berechnungen liegen in `server/payment-overview.ts`, die seitenspezifischen responsiven Styles in `src/pages/payments.css`.

Der Kalender umfasst den aktuellen und die folgenden elf Monate, ausschließlich mit Fälligkeiten ab heute. Monatswechsel und Tagesauswahl filtern die Zahlungsliste; Vertragstitel führen zur Detailseite. Monatliche, vierteljährliche und jährliche Termine verwenden den gemeinsamen, am Vertragsbeginn verankerten Algorithmus einschließlich Monatsenden und Schaltjahren. Automatische Verlängerungen werden angenommen, feste Vertragsenden begrenzen die Prognose.

Gespeicherte Zahlungen ersetzen die Prognose für denselben Vertrag und Abrechnungszeitraum (`period_start_date`). Mehrere historische Zahlungen je Zeitraum bleiben als einzelne Buchungen erhalten und werden unverändert summiert. Sobald mindestens eine Buchung vorhanden ist, wird für diesen Zeitraum kein weiterer Beitrag erzeugt. Es erfolgt kein Bankabgleich.

Das Belastungsdiagramm vergleicht volle fällige Beiträge mit rechnerischen Monatskosten (Jahresbetrag/12 bzw. Quartalsbetrag/3). Der aktuelle Monat enthält nur verbleibende Fälligkeiten. Monatskosten verwenden den vollen Vergleichswert für Verträge, die im jeweiligen Monat laufen oder beginnen; sie werden nicht tageweise anteilig berechnet.

Dashboard, Kalender, Tages-/Monatsprognose, nächste fünf Zahlungsereignisse und nächste Zahlung je Vertrag verwenden dieselbe Berechnung in `server/payment-overview.ts` und denselben Datenzugriff in `server/payment-data.ts`. Nächste Zahlungen werden auch außerhalb des Diagrammzeitraums ermittelt. Kündigung oder Archivierung entfernt keine gespeicherten Zahlungen. Gekündigte laufende Verträge werden bis zum gespeicherten Ende weiter berücksichtigt, aber nicht verlängert.

Enddaten sind exklusive Laufzeitgrenzen: ein Monatsvertrag vom 1. Januar bis 1. Februar ohne Verlängerung hat genau eine vorausbezahlte Rate. Die Laufzeitkennzahl zählt vollständig vergangene Tage und stoppt am festen bzw. gekündigten Ende. `contract_terms.end_date` speichert das aktuelle Laufzeitende und wird bei aktiven Verträgen nach Ablauf gemäß `renewal_rule` fortgeschrieben. Der Abgleich erfolgt beim Serverstart, jede Minute, vor API-Anfragen und beim Speichern; nach Auszeiten werden verstrichene Verlängerungen nachgeholt. `initial_end_date` bewahrt den ursprünglichen Kalenderanker für Monatsenden und Schaltjahre. Bei Kündigung wird `end_date` auf das wirksame Kündigungsende gesetzt und danach nicht mehr verlängert. `current_end_date` beschreibt die laufende Periode; `cancellation_end_date` das nächste noch kündbare Ende und `renewal_committed` eine bereits gebundene Verlängerung. Erinnerungen beziehen sich auf dessen Kündigungsfrist.

Im Formular sind ein fester Abbuchungstag (`billing_day`, leer = wie Vertragsbeginn) und ein fester Kündigungstag im letzten Laufzeitmonat (`notice_rule='month_day'`, `notice_day`) einstellbar. Erste Zahlung immer bei Vertragsbeginn, fehlende Monatstage werden gekürzt. Ein fester Kündigungstag liegt spätestens am letzten Tag vor der Laufzeitgrenze. Relative Fristen bleiben verfügbar. Bei Auswahl jährlicher Abrechnung setzt das Formular die Verlängerung automatisch auf jährlich; eine ausdrückliche manuelle Auswahl bleibt möglich.

`npm run db:setup` ergänzt die Spalten und ordnet bestehende Zahlungen einmalig einem Zeitraum zu, ohne historische Beträge, Zahlungsdaten oder Vertragswerte zu ändern. Mehrdeutige Altzuordnungen werden nicht erzwungen. Die Migration ist wiederholbar.

Verifiziert: 37 Berechnungstests, isolierter PostgreSQL-Integrationstest einschließlich gemeinsamer Prognosen, neuer Regeln, offener Verpflichtungen und Datenbankbeschränkungen sowie Produktionsbuild. Die visuelle Browserprüfung wurde von der automatischen Freigabeprüfung wegen weiterer privater Tabs im Browserfenster abgelehnt.

## Automatische Zahlungsbuchungen

Zukünftige Zahlungstermine werden aus den Vertragsbedingungen berechnet. Sobald der Tag in Europe/Berlin erreicht ist, legt der Server die Zahlung mit `paid_at` auf 00:00 Uhr dieses Tages an. Das ist eine automatische Annahme, kein Bankabgleich.

Der Abgleich läuft beim Serverstart, jede Minute und vor API-Anfragen; beim Speichern eines Vertrags wird ebenfalls abgeglichen. Während der Server ausgeschaltet ist, findet keine Verarbeitung statt. Fehlende vergangene Termine werden beim nächsten Start nachgetragen, beim ersten Abgleich seit Vertragsbeginn. Vorhandene Buchungen werden berücksichtigt. Monatliche, vierteljährliche und jährliche Rhythmen, Monatsenden, Schaltjahre, feste Abbuchungstage sowie exklusive Vertragsenden verwenden dieselbe Kalenderlogik wie die Prognose.

`contracts.payments_synced_through` hält bereits verarbeitete Tage fest. Vertragsänderungen erzeugen dadurch keine neuen historischen Raten für schon verarbeitete Tage und ändern gespeicherte Zahlungen nicht. Transaktionssperren, der Verarbeitungsstand und die Prüfung vorhandener Zeitraumbuchungen verhindern doppelte automatische Buchungen bei parallelen Anfragen. Fehler beim Abgleich werden protokolliert; API-Anfragen melden einen Fehler statt unvollständiger Daten. Schema vor dem Start mit `npm run db:setup` aktualisieren.

Gespeicherte Zahlungen werden in Diagrammen, Kalender und Tabellen nach `paid_at` (deutsche Ortszeit) dargestellt. Die Detailtabelle zeigt nur das Zahlungsdatum. Prognosen verwenden die berechneten Zahlungstermine.

Die Zahlungsattribute `due_date`, `booking_kind` und `is_example` sind entfernt. `db:setup` migriert alte Daten transaktional und wiederholbar: vorhandenes `paid_at` bleibt unverändert, fehlendes wird aus dem bisherigen Fälligkeitstag in Europe/Berlin übernommen. Fehlende Zeitraumzuordnungen werden ebenfalls ergänzt. Beträge, IDs und Einzelbuchungen bleiben erhalten; Teilbuchungen werden weder zusammengefasst noch aufgefüllt. `paid_at` und `period_start_date` sind danach Pflichtfelder.

## Datenbankoptimierungen

`payments` besitzt nur noch `id`, `contract_id`, `amount_cents`, `paid_at` und `period_start_date`. Das ungenutzte Feld `external_reference` und sein Index sind entfernt. Die Migration bricht bei befuellten Referenzen ab, statt Informationen zu verwerfen. Alle weiteren gespeicherten Werte bleiben unveraendert.

Datenbankpruefungen entsprechen der Formularvalidierung: positive Vertragspreise bis 100.000.000 Cent, gueltige Textlaengen, hoechstens zehn Erinnerungstage zwischen 1 und 365 ohne NULL-Werte, Kuendigungsfristen von 1 bis 365, Datumsbereich 1900 bis 2200, Ende nach Beginn und erforderlicher fester Kuendigungstag. Ungueltige Altdaten fuehren zum Rollback; sie werden weder geloescht noch automatisch korrigiert. Redundante Positivitaetspruefungen sowie die durch NOT NULL ersetzte Zeitraumpruefung sind entfernt.

`payments_period_idx(contract_id,period_start_date)` und `reminders_schedule_idx(contract_id,deadline_date,offset_days)` decken Vertragszuordnungen ab; die separaten Indizes auf contract_id sind entfernt. `payments_history_idx(contract_id,paid_at DESC,id)` unterstuetzt die Detailabfrage samt Sortierung.

Der Zahlungsabgleich prueft zunaechst ohne Zeilensperren, ob laufende oder nachzuholende Vertraege unverarbeitete Tage haben. Nur betroffene Vertraege und die Buchungen ihrer unverarbeiteten Zeitraeume werden geladen. Bereits verarbeitete Tage werden direkt uebersprungen. Nach der Transaktionssperre wird erneut geprueft, damit parallele Abgleiche keine doppelten Zahlungen erzeugen. Geplante Vertraege werden erst ab Vertragsbeginn verarbeitet.


## Benutzer und Anmeldung

Die Anwendung ist nur angemeldet nutzbar. Die Anmeldekarte bietet Anmeldung und Registrierung. Jeder Account sieht ausschlie�lich eigene Vertr�ge, Zahlungen und Statistiken. Registrierung ben�tigt einen eindeutigen Benutzernamen (1 bis 100 Zeichen) und ein Passwort (8 bis 1024 Zeichen). Danach wird sofort eine Sitzung erstellt und das eigene, zun�chst leere Dashboard ge�ffnet. Passw�rter werden mit scrypt gehasht. Bestehende Accounts bleiben unver�ndert.

Nach dem Update einmal `npm run db:setup` ausf?hren und den Server neu starten. Die Migration erh?lt vorhandene Daten und ordnet alle bisherigen Vertr?ge dem gesperrten Benutzer **bestand** zu. Dieser Account wird erst durch das lokale Setzen eines Passworts nutzbar. Es gibt kein Standardpasswort.

Benutzer lokal anlegen oder Passwort ?ndern: `npm run user:set -- BENUTZERNAME`. Das Passwort (12 bis 1024 Zeichen) wird ?ber die Standardeingabe gelesen, nicht als Kommandozeilenargument. F?r die bisherigen Daten den Benutzernamen `bestand` verwenden. Weitere Benutzernamen erzeugen unabh?ngige, leere Accounts. Eine Passwort?nderung beendet alle Sitzungen dieses Accounts.

PowerShell, ohne Passwort im Befehlsverlauf:

```powershell
$credential = Get-Credential -UserName bestand -Message 'Passwort f?r den Account setzen'
$credential.GetNetworkCredential().Password | npm.cmd run user:set -- bestand
Remove-Variable credential
```

Linux / Raspberry Pi (Bash):

```bash
read -rsp 'Passwort: ' account_password; echo
printf '%s' "$account_password" | npm run user:set -- bestand
unset account_password
```

Passw?rter werden gesalzen mit scrypt gehasht (`users.password_hash`), niemals im Klartext gespeichert. `contracts.user_id` ist ein verpflichtender Fremdschl?ssel auf `users.id`. Die abgeleiteten Daten bleiben ?ber den Vertrag zugeordnet. Sitzungen liegen in PostgreSQL, sind sieben Tage g?ltig und ?berstehen einen Serverneustart. Im Browser liegt nur ein zuf?lliges HttpOnly-/SameSite-Cookie; in der Datenbank wird dessen SHA-256-Hash gespeichert. Abmelden l?scht die Sitzung serverseitig. Die automatische Zahlungsbuchung l?uft weiterhin f?r alle Accounts.

F?r HTTPS `SESSION_COOKIE_SECURE=true` setzen. Im lokalen HTTP-Heimnetz bleibt der Wert `false`. Ein Reverse Proxy muss den urspr?nglichen Host weiterreichen (`proxy_set_header Host $http_host;`), inklusive Port, damit der Schutz gegen fremde Anfrage-Urspr?nge funktioniert. Bestehende Nginx-Konfigurationen mit `$host` entsprechend auf `$http_host` ?ndern, wenn die Anwendung ?ber einen eigenen Port erreichbar ist.
