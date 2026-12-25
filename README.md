# Abo- und Vertragsmanager

Mit dieser lokalen Webapp verwaltest du Abonnements und andere laufende Verträge. Du siehst, wie viel du monatlich und jährlich ausgibst, welche Zahlungen als Nächstes anstehen und bis wann du kündigen kannst.

Du trägst deine Verträge selbst ein. Die App berechnet daraus die Zahlungstermine und erfasst fällige Beträge automatisch. Sie hat keinen Zugriff auf dein Bankkonto und führt weder Zahlungen noch Kündigungen aus.

## Lokale Installation

Du benötigst Git, Node.js 24 mit npm und eine laufende Docker-Engine mit Docker Compose v2. Docker startet PostgreSQL 17 für dich.

### 1. Projekt herunterladen und Abhängigkeiten installieren

```sh
git clone https://github.com/thegreenonion/abomanager.git
cd abomanager
npm ci
```

### 2. Datenbank konfigurieren

Kopiere `.env.example` im Projektordner einmalig nach `.env`. Behalte eine bereits vorhandene `.env` bei.

| System | Befehl |
| --- | --- |
| Windows (PowerShell) | `Copy-Item .env.example .env` |
| macOS / Linux | `cp .env.example .env` |

Öffne die Datei `.env` und ersetze **vor dem ersten Datenbankstart** den Beispielwert für `POSTGRES_PASSWORD` durch ein eigenes Passwort. Falls Port `5432` bereits belegt ist, wähle für `POSTGRES_PORT` einen freien Port.

### 3. Datenbank einrichten und App starten

```sh
npm run db:up
npm run db:setup
npm run dev
```

Öffne anschließend [http://127.0.0.1:5173](http://127.0.0.1:5173) im Browser. Falls Vite einen anderen Port anzeigt, verwende die Adresse aus dem Terminal.

## Erste Schritte

1. Wähle **Registrieren** und erstelle ein Konto mit einem Benutzernamen und einem Passwort mit mindestens acht Zeichen.
2. Klicke auf **Vertrag hinzufügen**. Gib Anbieter, Preis und Zahlungsintervall ein und hinterlege die Laufzeit und Kündigungsfrist.
3. Öffne den gespeicherten Vertrag, um die nächste Zahlung und den spätesten Kündigungstermin zu prüfen.

| Bereich | Was du dort findest |
| --- | --- |
| **Übersicht** | Laufende Verträge, bevorstehende Zahlungen und Erinnerungen an Kündigungsfristen |
| **Insights** | Jahreskosten, Ausgaben nach Kategorie und die teuersten Verträge |
| **Zahlungen** | Kalender mit erfassten und geplanten Zahlungen |
| **Archiv** | Abgelaufene Verträge. Gekündigte Verträge erscheinen hier erst nach Ende der Laufzeit. |

## Beenden und erneut starten

Beende die App im Terminal mit **Strg+C**. Mit `npm run db:down` stoppst du auch die Datenbank. Deine Daten bleiben im Docker-Volume gespeichert.

Starte die App später mit diesen beiden Befehlen im Projektordner.

```sh
npm run db:up
npm run dev
```
