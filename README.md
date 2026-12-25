# Abo & Vertragsmanager

Lokale Webapp mit React, TypeScript, TailwindCSS und PostgreSQL. Enthält ein Dashboard, Insights und eine Zahlungsübersicht. Die App stellt Verträge, Kosten, Zahlungstermine und Kündigungsfristen übersichtlich für den Benutzer dar, Verträge müssen manuell angelegt werden.

Der Reiter "Archiv" zeigt alte Verträge, die nicht mehr laufen (gekündigte Verträge erscheinen erst nach auslaufen des Vertrages im Archiv).

Der Abomanager zeigt u.a. folgende Informationen: Vertragszeitraum, Summe und Anzahl gespeicherter Zahlungen, durchschnittliche Zahlung sowie erste und letzte Zahlung, Ranking nach teuersten Verträgen, Kostenaufschlüsselung nach Kategorie

## Starten

Voraussetzungen: Node.js 22.18+ (native TypeScript-AusfÃ¼hrung) und eine laufende PostgreSQL-Datenbank auf Port 5432 (kann in .env festgelegt werden).

### Mit Docker starten

```powershell
npm.cmd install
Copy-Item .env.example .env
npm.cmd run db:up
npm.cmd run db:setup
npm.cmd run dev
```

Frontend: http://127.0.0.1:5173

`db:up` startet PostgreSQL 17 im Container `abomanager-db-1` und wartet auf den Healthcheck. Der Container startet mit der Docker-Engine automatisch wieder (`unless-stopped`).

### Im lokalen Netzwerk starten

Bei laufender Datenbank startet dieser Befehl Backend und Frontend gemeinsam:

```powershell
npm run dev:lan
```

Auf dem Handy im selben Netzwerk die von Vite angezeigte Network-Adresse öffnen, beispielsweise `http://PC-IP:5173`. Windows muss Node.js den eingehenden Zugriff im privaten Netzwerk erlauben. Der PC und der Startprozess müssen weiterlaufen. Unter PowerShell kann alternativ `npm.cmd run dev:lan` verwendet werden.

Weitere Befehle:

`db:setup` erstellt und aktualisiert die Datenbankstruktur, ohne Beispieldaten anzulegen oder vorhandene Daten zu ersetzen. PostgreSQL muss vorher erreichbar sein. Zugangsdaten stehen in `.env.example`.

Die Daten liegen im persistenten Docker-Volume `abomanager_postgres_data` und bleiben nach Neuladen, Container-Neustarts und `db:down` erhalten. `docker compose down -v` löscht das Volume.

## Prüfen

```powershell
npm.cmd test
npm.cmd run test:ui
npm.cmd run build
```

`npm run dev` startet Frontend und API. `npm start` startet nur die API.

## Datenmodell und Berechnung

`server/schema.sql` bildet contracts, contract_terms, reminders und payments gemÃ¤ÃŸ Vorlage ab. ErgÃ¤nzt sind Kategorie, die Einheit der KÃ¼ndigungsfrist und eine eindeutige Zuordnung der aktuellen Bedingungen zu einem Vertrag. Preise und ZahlbetrÃ¤ge sind nichtnegative Integer-CentbetrÃ¤ge. Datumswerte fÃ¼r Vertragsfristen und FÃ¤lligkeiten sind PostgreSQL `date`, Zeitstempel fÃ¼r Versand und Zahlung `timestamptz`.

Abrechnungen: monatlich, vierteljÃ¤hrlich oder jÃ¤hrlich. Der monatliche Vergleichswert ist eine anteilige Hochrechnung; gerundet wird erst nach der Summierung. Er ist kein Nachweis tatsÃ¤chlicher Zahlungen. NÃ¤chste Zahlungen werden aus dem ursprÃ¼nglichen Vertragsbeginn berechnet. Ein am 31. gestarteter Vertrag wird im Februar auf den letzten verfÃ¼gbaren Tag gekÃ¼rzt und im MÃ¤rz wieder am 31. fÃ¤llig. Der 29. Februar bleibt bei jÃ¤hrlicher Abrechnung im nÃ¤chsten Schaltjahr erhalten.

KÃ¼ndigungsfristen: Tage, Wochen oder Kalendermonate vor dem Vertragsende. Die Frist gilt bis einschlieÃŸlich des berechneten Tages (heutiges Datum in Europe/Berlin). Nach Ablauf der Frist wird die vereinbarte monatliche oder jÃ¤hrliche VerlÃ¤ngerung berÃ¼cksichtigt, bei langen Vorlauffristen gegebenenfalls mehrfach. VerlÃ¤ngerungen werden immer vom ersten Vertragsende aus berechnet, um Datumsdrift zu vermeiden. Ohne VerlÃ¤ngerung verschwinden beendete VertrÃ¤ge aus der aktiven Ãœbersicht. ZukÃ¼nftige VertrÃ¤ge erscheinen ab Vertragsbeginn. Besondere Anbieterregeln wie â€žzum Monatsendeâ€œ oder ein gesonderter Abbuchungstag sind noch nicht modelliert.

`reminders` speichert In-App-ErinnerungsplÃ¤ne; `payments` ist fÃ¼r die nÃ¤chsten Ausbaustufen vorbereitet. Automatischer externer Versand, verbuchte Zahlungen und der KÃ¼ndigungsworkflow sind noch nicht implementiert. Die sichtbaren Fristen sind berechnete Hinweise, keine versendeten Erinnerungen.

## Verifikationsstand

Docker-Umstellung: PostgreSQL 17.11 im Container `abomanager-db-1` ist healthy. Nach Container-Neustart wurden alle vier Tabellen vollstÃ¤ndig mit der Sicherung verglichen: 9 VertrÃ¤ge, 9 Vertragsbedingungen, 0 Erinnerungen und 0 Zahlungen, jeweils identisch. Die Express-API liefert HTTP 200 und alle neun VertrÃ¤ge aus dem Container. Produktionsbuild und vier Datumstests bestehen weiterhin.

Am 08.11.2026 erfolgreich geprÃ¼ft: TypeScript und Produktionsbuild, vier Datumslogik-Tests, API-Abruf Ã¼ber den Vite-Proxy, Ablehnung ungÃ¼ltiger Eingaben, transaktionales Speichern eines zusÃ¤tzlichen fiktiven GitHub-Pro-Vertrags (400 Cent), erneuter Abruf und Erhalt der acht ursprÃ¼nglichen DatensÃ¤tze nach PostgreSQL-Neustart. Die damaligen Beispieldaten wurden inzwischen vollstÃ¤ndig entfernt. BrowserprÃ¼fung fÃ¼r Desktop und Smartphone war wegen eines nicht verfÃ¼gbaren Browser-Zugriffshosts nicht mÃ¶glich; responsive Darstellung und Dialogbedienung sind daher noch visuell zu verifizieren.

Vertragsbearbeitung geprÃ¼ft: Integrationstest mit isolierter PostgreSQL-Testdatenbank fÃ¼r Erstellen, Bearbeiten aller Felder, erneutes Laden, unverÃ¤nderte Vertrags-ID, ungÃ¼ltige Preise/Datumswerte und unbekannte IDs. Die Testdatenbank wird anschlieÃŸend entfernt; vorhandene VertrÃ¤ge bleiben unberÃ¼hrt.

## Dashboard-Auswertungen

- Kosten nach Kategorien: Verteilung der aktiven VertrÃ¤ge auf monatlicher Vergleichsbasis, mit BetrÃ¤gen und Prozentanteilen.
- NÃ¤chste Zahlungen: die nÃ¤chsten fÃ¼nf berechneten FÃ¤lligkeiten, jeweils mit dem vollen Abrechnungsbetrag.
- Teuerste VertrÃ¤ge: Top 5 nach monatlich umgerechnetem Preis.
- Kostenentwicklung: zwÃ¶lfmonatige Vorschau ab dem laufenden Monat mit geplanten vollen BeitrÃ¤gen je Zahlungsmonat. BerÃ¼cksichtigt Abrechnungsintervalle, ursprÃ¼ngliche Datumanker, Vertragsbeginn, feste Vertragsenden und automatische VerlÃ¤ngerungen. Aktive VertrÃ¤ge mit zukÃ¼nftigem Beginn werden in der Vorschau ab ihrem Start berÃ¼cksichtigt.

Die Vorschau ist keine historische Aufzeichnung: Es existieren noch keine verbuchten Zahlungen oder versionierten PreisÃ¤nderungen. Die Berechnung nimmt aktuelle Preise und unverÃ¤nderte automatische VerlÃ¤ngerungen an; der laufende Monat wird vollstÃ¤ndig abgebildet. Alle neuen Auswertungen werden nach dem Speichern eines Vertrags erneut berechnet und sind unabhÃ¤ngig von der Suche und dem Kategoriefilter der Vertragstabelle.

Verifikation: sieben Berechnungstests sowie der PostgreSQL-Integrationstest inklusive Vorschau-Endpunkt und Produktionsbuild erfolgreich. Die neuen Ansichten wurden noch nicht visuell im Browser geprÃ¼ft.

## Korrektur geplanter VertrÃ¤ge und Kostenvergleich

VertrÃ¤ge mit zukÃ¼nftigem Startdatum bleiben in der Tabelle als Geplant sichtbar und bearbeitbar. Die aktuellen Kennzahlen, Kategorien und teuersten VertrÃ¤ge beziehen sich weiterhin nur auf bereits begonnene VertrÃ¤ge. NÃ¤chste Zahlungen und die Vorschau berÃ¼cksichtigen auch geplante VertrÃ¤ge.

Die Kostenentwicklung zeigt standardmÃ¤ÃŸig monatliche Vergleichskosten (Jahr / 12, Quartal / 3). Ãœber FÃ¤llige BeitrÃ¤ge lassen sich die vollen ZahlungsbetrÃ¤ge anzeigen. Ein jÃ¤hrlicher Beitrag von 10.000 Euro entspricht 833,33 Euro im monatlichen Vergleich und einer vollen Zahlung von 10.000 Euro im FÃ¤lligkeitsmonat. Vertragsbeginn/-ende werden im Vergleich monatsweise ohne taggenaue anteilige KÃ¼rzung berÃ¼cksichtigt.

Regressionen geprÃ¼ft: zukÃ¼nftiger Jahresvertrag bleibt nach POST und GET sichtbar, Betrag und Datum bleiben erhalten, volle Jahreszahlung wird in zwÃ¶lf Monaten genau einmal gezÃ¤hlt und monatlicher Vergleich separat berechnet.

## Frontend-Struktur und Navigation

```text
src/
  main.tsx                        # React-Einstieg
  app/App.tsx                     # Layout, Navigation, Daten und Vertragsdialog
  pages/
    DashboardPage.tsx              # Kennzahlen, VertrÃ¤ge, Fristen, Zahlungen, Vorschau
    InsightsPage.tsx               # Kategorien und teuerste VertrÃ¤ge
  components/
    dashboard/                    # CostForecast, UpcomingPayments
    insights/                     # CategoryCosts, ExpensiveContracts
    charts/theme.ts               # Gemeinsame Diagrammfarben und Tooltip-Stil
  types/contracts.ts              # Vertragsdaten und gemeinsame Komponenten-Props
  lib/format.ts                   # Geld-, Datums- und Monatsformatierung
  style.css
shared/calendar.ts                # Kalenderlogik fÃ¼r Frontend und Backend
```

Die Seiten werden bei Bedarf geladen. Die Navigation verwendet `#dashboard` und `#insights`, unterstÃ¼tzt direkte Links, Neuladen und Browser-ZurÃ¼ck/VorwÃ¤rts ohne Server-Routing. VertrÃ¤ge und Bearbeitungsdialog werden gemeinsam verwaltet; gespeicherte Ã„nderungen sind in beiden Ansichten verfÃ¼gbar. Auf Smartphones stehen die Karten untereinander.

## KÃ¼ndigungserinnerungen

Die bisherige Fristenkarte ist in die Dashboard-Komponente `CancellationReminders` integriert. Sie zeigt alle laufenden/geplanten VertrÃ¤ge nach letztem KÃ¼ndigungstag sortiert, Vertragsende und KÃ¼ndigungsfrist getrennt, Erinnerungsdaten und den VerlÃ¤ngerungsmodus. Ein Filter begrenzt die Liste auf Fristen bis 30 Tage; VertrÃ¤ge mit Frist in maximal sieben Tagen werden zusÃ¤tzlich in der Vertragstabelle hervorgehoben.

Standard: 30, 14 und 7 Kalendertage vor dem letzten KÃ¼ndigungstag. Im gemeinsamen Vertragsformular sind bis zu zehn individuelle TagesabstÃ¤nde von 1 bis 365 einstellbar; ein leeres Feld deaktiviert Erinnerungen. Einstellungen liegen in `contracts.reminder_days`, konkrete Termine in der bestehenden Tabelle `reminders` (zusÃ¤tzlich deadline_date und offset_days). Ein eindeutiger Index verhindert doppelte Termine. Schema-Erweiterungen werden mit `npm run db:setup` angewendet.

Erinnerungen sind In-App-Hinweise, kein E-Mail-/Push-Versand. Termine werden bei Abrufen und VertragsÃ¤nderungen abgeglichen; bei geÃ¶ffneter App werden die Daten alle 60 Sekunden aktualisiert. Sobald ein Erinnerungsdatum erreicht ist, bleibt der Hinweis bis zum letzten KÃ¼ndigungstag sichtbar. Die Datumsgrenze ist Mitternacht in Europe/Berlin, die KÃ¼ndigungsfrist gilt einschlieÃŸlich des berechneten Tages. Gespeicherte Termine werden nicht als versendet markiert.

Tages-, Wochen- und Kalendermonatsfristen sowie monatliche/jÃ¤hrliche VerlÃ¤ngerungen werden aus den ursprÃ¼nglichen Vertragsbedingungen berechnet. Nach einer verstrichenen Frist wird die nÃ¤chste kÃ¼ndbare Laufzeit angezeigt; fÃ¼r sieben Tage wird auf die vorherige verstrichene Frist hingewiesen. Ohne automatische VerlÃ¤ngerung bleibt eine bereits verstrichene Frist bis zum Vertragsende sichtbar. Vertragliche Sonderregeln wie Werktage oder Monatsende werden nicht angenommen.

Verifikation: 16 Berechnungstests, Integrationstest fÃ¼r individuelle AbstÃ¤nde, Neuberechnung, Deduplizierung und Deaktivierung sowie Produktionsbuild erfolgreich.

## Vertragsdetails

Ein Klick auf Vertragstitel im Dashboard, bei Zahlungen, Erinnerungen oder teuersten VertrÃ¤gen navigiert zu `#contracts/<uuid>`. `src/pages/ContractDetailPage.tsx` lÃ¤dt die Daten Ã¼ber `GET /api/contracts/:id`. Direkte Links, Neuladen und Browsernavigation funktionieren wie bei den anderen Seiten. Bearbeiten erfolgt Ã¼ber den separaten Button; nach Speichern werden die Details neu geladen. Gemeinsame abgeleitete Vertragswerte liegen in `server/contract-view.ts`, Detailtypen in `src/types/contract-detail.ts`.

Die Detailseite zeigt Bedingungen, Fristen, berechnete FÃ¤lligkeit, Jahres-/Monatsvergleich, Rang und Anteil an den jÃ¤hrlichen Vergleichskosten aller aktuell aktiven VertrÃ¤ge. Geplante oder inaktive VertrÃ¤ge erhalten keinen Anteil am aktiven Bestand. TatsÃ¤chlich bezahlte Gesamtkosten, Anzahl und Durchschnitt basieren ausschlieÃŸlich auf `payments` mit `paid_at <= now()`. Unbezahlte oder zukÃ¼nftig datierte Buchungen werden nicht als bezahlt gewertet. FÃ¤llige offene Buchungen werden separat angezeigt.

Das Diagramm summiert gespeicherte Zahlungen nach `paid_at` in Europe/Berlin fÃ¼r die letzten zwÃ¶lf Monate. Die Gesamtsumme umfasst alle historischen Buchungen, die Liste zeigt die zehn neuesten. FÃ¤llige BeitrÃ¤ge werden automatisch in `payments` gespeichert, einschlieÃŸlich nachgeholter Termine seit Vertragsbeginn beim ersten Abgleich. Ein Bankabgleich oder manuelles Zahlungsformular ist nicht implementiert.

Integration geprÃ¼ft: getrennte VertrÃ¤ge, keine Zahlungen, bezahlte/offene/zukÃ¼nftige Buchungen, Gesamtsumme, Durchschnitt, Jahresanteil, Rang und Diagrammaggregation. Tests nutzen ausschlieÃŸlich eine isolierte Testdatenbank. Visuelle BrowserprÃ¼fung steht aus.

## ZahlungsÃ¼bersicht

Der eigene Reiter `#payments` lÃ¤dt `src/pages/PaymentsPage.tsx` und verwendet `GET /api/payments/overview`. Die Berechnungen liegen in `server/payment-overview.ts`, die seitenspezifischen responsiven Styles in `src/pages/payments.css`.

Der Kalender umfasst den aktuellen und die folgenden elf Monate, ausschlieÃŸlich mit FÃ¤lligkeiten ab heute. Monatswechsel und Tagesauswahl filtern die Zahlungsliste; Vertragstitel fÃ¼hren zur Detailseite. Monatliche, vierteljÃ¤hrliche und jÃ¤hrliche Termine verwenden den gemeinsamen, am Vertragsbeginn verankerten Algorithmus einschlieÃŸlich Monatsenden und Schaltjahren. Automatische VerlÃ¤ngerungen werden angenommen, feste Vertragsenden begrenzen die Prognose.

Gespeicherte Zahlungen ersetzen die Prognose fÃ¼r denselben Vertrag und Abrechnungszeitraum (`period_start_date`). Mehrere historische Zahlungen je Zeitraum bleiben als einzelne Buchungen erhalten und werden unverÃ¤ndert summiert. Sobald mindestens eine Buchung vorhanden ist, wird fÃ¼r diesen Zeitraum kein weiterer Beitrag erzeugt. Es erfolgt kein Bankabgleich.

Das Belastungsdiagramm vergleicht volle fÃ¤llige BeitrÃ¤ge mit rechnerischen Monatskosten (Jahresbetrag/12 bzw. Quartalsbetrag/3). Der aktuelle Monat enthÃ¤lt nur verbleibende FÃ¤lligkeiten. Monatskosten verwenden den vollen Vergleichswert fÃ¼r VertrÃ¤ge, die im jeweiligen Monat laufen oder beginnen; sie werden nicht tageweise anteilig berechnet.

Dashboard, Kalender, Tages-/Monatsprognose, nÃ¤chste fÃ¼nf Zahlungsereignisse und nÃ¤chste Zahlung je Vertrag verwenden dieselbe Berechnung in `server/payment-overview.ts` und denselben Datenzugriff in `server/payment-data.ts`. NÃ¤chste Zahlungen werden auch auÃŸerhalb des Diagrammzeitraums ermittelt. KÃ¼ndigung oder Archivierung entfernt keine gespeicherten Zahlungen. GekÃ¼ndigte laufende VertrÃ¤ge werden bis zum gespeicherten Ende weiter berÃ¼cksichtigt, aber nicht verlÃ¤ngert.

Enddaten sind exklusive Laufzeitgrenzen: ein Monatsvertrag vom 1. Januar bis 1. Februar ohne VerlÃ¤ngerung hat genau eine vorausbezahlte Rate. Die Laufzeitkennzahl zÃ¤hlt vollstÃ¤ndig vergangene Tage und stoppt am festen bzw. gekÃ¼ndigten Ende. `contract_terms.end_date` speichert das aktuelle Laufzeitende und wird bei aktiven VertrÃ¤gen nach Ablauf gemÃ¤ÃŸ `renewal_rule` fortgeschrieben. Der Abgleich erfolgt beim Serverstart, jede Minute, vor API-Anfragen und beim Speichern; nach Auszeiten werden verstrichene VerlÃ¤ngerungen nachgeholt. `initial_end_date` bewahrt den ursprÃ¼nglichen Kalenderanker fÃ¼r Monatsenden und Schaltjahre. Bei KÃ¼ndigung wird `end_date` auf das wirksame KÃ¼ndigungsende gesetzt und danach nicht mehr verlÃ¤ngert. `current_end_date` beschreibt die laufende Periode; `cancellation_end_date` das nÃ¤chste noch kÃ¼ndbare Ende und `renewal_committed` eine bereits gebundene VerlÃ¤ngerung. Erinnerungen beziehen sich auf dessen KÃ¼ndigungsfrist.

Im Formular sind ein fester Abbuchungstag (`billing_day`, leer = wie Vertragsbeginn) und ein fester KÃ¼ndigungstag im letzten Laufzeitmonat (`notice_rule='month_day'`, `notice_day`) einstellbar. Erste Zahlung immer bei Vertragsbeginn, fehlende Monatstage werden gekÃ¼rzt. Ein fester KÃ¼ndigungstag liegt spÃ¤testens am letzten Tag vor der Laufzeitgrenze. Relative Fristen bleiben verfÃ¼gbar. Bei Auswahl jÃ¤hrlicher Abrechnung setzt das Formular die VerlÃ¤ngerung automatisch auf jÃ¤hrlich; eine ausdrÃ¼ckliche manuelle Auswahl bleibt mÃ¶glich.

`npm run db:setup` ergÃ¤nzt die Spalten und ordnet bestehende Zahlungen einmalig einem Zeitraum zu, ohne historische BetrÃ¤ge, Zahlungsdaten oder Vertragswerte zu Ã¤ndern. Mehrdeutige Altzuordnungen werden nicht erzwungen. Die Migration ist wiederholbar.

Verifiziert: 37 Berechnungstests, isolierter PostgreSQL-Integrationstest einschlieÃŸlich gemeinsamer Prognosen, neuer Regeln, offener Verpflichtungen und DatenbankbeschrÃ¤nkungen sowie Produktionsbuild. Die visuelle BrowserprÃ¼fung wurde von der automatischen FreigabeprÃ¼fung wegen weiterer privater Tabs im Browserfenster abgelehnt.

## Automatische Zahlungsbuchungen

ZukÃ¼nftige Zahlungstermine werden aus den Vertragsbedingungen berechnet. Sobald der Tag in Europe/Berlin erreicht ist, legt der Server die Zahlung mit `paid_at` auf 00:00 Uhr dieses Tages an. Das ist eine automatische Annahme, kein Bankabgleich.

Der Abgleich lÃ¤uft beim Serverstart, jede Minute und vor API-Anfragen; beim Speichern eines Vertrags wird ebenfalls abgeglichen. WÃ¤hrend der Server ausgeschaltet ist, findet keine Verarbeitung statt. Fehlende vergangene Termine werden beim nÃ¤chsten Start nachgetragen, beim ersten Abgleich seit Vertragsbeginn. Vorhandene Buchungen werden berÃ¼cksichtigt. Monatliche, vierteljÃ¤hrliche und jÃ¤hrliche Rhythmen, Monatsenden, Schaltjahre, feste Abbuchungstage sowie exklusive Vertragsenden verwenden dieselbe Kalenderlogik wie die Prognose.

`contracts.payments_synced_through` hÃ¤lt bereits verarbeitete Tage fest. VertragsÃ¤nderungen erzeugen dadurch keine neuen historischen Raten fÃ¼r schon verarbeitete Tage und Ã¤ndern gespeicherte Zahlungen nicht. Transaktionssperren, der Verarbeitungsstand und die PrÃ¼fung vorhandener Zeitraumbuchungen verhindern doppelte automatische Buchungen bei parallelen Anfragen. Fehler beim Abgleich werden protokolliert; API-Anfragen melden einen Fehler statt unvollstÃ¤ndiger Daten. Schema vor dem Start mit `npm run db:setup` aktualisieren.

Gespeicherte Zahlungen werden in Diagrammen, Kalender und Tabellen nach `paid_at` (deutsche Ortszeit) dargestellt. Die Detailtabelle zeigt nur das Zahlungsdatum. Prognosen verwenden die berechneten Zahlungstermine.

Die Zahlungsattribute `due_date`, `booking_kind` und `is_example` sind entfernt. `db:setup` migriert alte Daten transaktional und wiederholbar: vorhandenes `paid_at` bleibt unverÃ¤ndert, fehlendes wird aus dem bisherigen FÃ¤lligkeitstag in Europe/Berlin Ã¼bernommen. Fehlende Zeitraumzuordnungen werden ebenfalls ergÃ¤nzt. BetrÃ¤ge, IDs und Einzelbuchungen bleiben erhalten; Teilbuchungen werden weder zusammengefasst noch aufgefÃ¼llt. `paid_at` und `period_start_date` sind danach Pflichtfelder.

## Datenbankoptimierungen

`payments` besitzt nur noch `id`, `contract_id`, `amount_cents`, `paid_at` und `period_start_date`. Das ungenutzte Feld `external_reference` und sein Index sind entfernt. Die Migration bricht bei befuellten Referenzen ab, statt Informationen zu verwerfen. Alle weiteren gespeicherten Werte bleiben unveraendert.

Datenbankpruefungen entsprechen der Formularvalidierung: positive Vertragspreise bis 100.000.000 Cent, gueltige Textlaengen, hoechstens zehn Erinnerungstage zwischen 1 und 365 ohne NULL-Werte, Kuendigungsfristen von 1 bis 365, Datumsbereich 1900 bis 2200, Ende nach Beginn und erforderlicher fester Kuendigungstag. Ungueltige Altdaten fuehren zum Rollback; sie werden weder geloescht noch automatisch korrigiert. Redundante Positivitaetspruefungen sowie die durch NOT NULL ersetzte Zeitraumpruefung sind entfernt.

`payments_period_idx(contract_id,period_start_date)` und `reminders_schedule_idx(contract_id,deadline_date,offset_days)` decken Vertragszuordnungen ab; die separaten Indizes auf contract_id sind entfernt. `payments_history_idx(contract_id,paid_at DESC,id)` unterstuetzt die Detailabfrage samt Sortierung.

Der Zahlungsabgleich prueft zunaechst ohne Zeilensperren, ob laufende oder nachzuholende Vertraege unverarbeitete Tage haben. Nur betroffene Vertraege und die Buchungen ihrer unverarbeiteten Zeitraeume werden geladen. Bereits verarbeitete Tage werden direkt uebersprungen. Nach der Transaktionssperre wird erneut geprueft, damit parallele Abgleiche keine doppelten Zahlungen erzeugen. Geplante Vertraege werden erst ab Vertragsbeginn verarbeitet.


## Benutzer und Anmeldung

Die Anwendung ist nur angemeldet nutzbar. Die Anmeldekarte bietet Anmeldung und Registrierung. Jeder Account sieht ausschließlich eigene Verträge, Zahlungen und Statistiken. Registrierung benötigt einen eindeutigen Benutzernamen (1 bis 100 Zeichen) und ein Passwort (8 bis 1024 Zeichen). Danach wird sofort eine Sitzung erstellt und das eigene, zunächst leere Dashboard geöffnet. Passwörter werden mit scrypt gehasht. Bestehende Accounts bleiben unverändert.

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
