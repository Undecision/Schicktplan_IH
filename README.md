# Schichtbuch – Cloudbasiertes Instandhaltungsschichtbuch

Monorepo für das Instandhaltungsschichtbuch (SIG Combibloc GmbH, Werk Wittenberg).

## Struktur

```
apps/api        NestJS-Backend (REST + OpenAPI/Swagger, Prisma/PostgreSQL, MinIO)
apps/web        React + TypeScript + Vite Frontend (Tailwind, shadcn/ui)
packages/shared Gemeinsame TypeScript-Typen/DTOs
infra           Docker-Compose, Caddy-Reverse-Proxy, Backup-Skripte
docs            Fachliche/technische Dokumentation (DSGVO, Abnahme, …)
```

## Tech-Stack

- Frontend: React + TypeScript (Vite), Tailwind + shadcn/ui
- Backend: NestJS (TypeScript), REST + OpenAPI/Swagger
- Datenbank: PostgreSQL 16 (Prisma ORM)
- Dateispeicher: MinIO (S3-kompatibel)
- Auth: lokal (Argon2) + OIDC-ready (Entra ID per Config)
- Deployment: Docker-Compose (Proxmox-LXC), Reverse Proxy Caddy (HTTPS)

## Setup (lokale Entwicklung)

Voraussetzungen: Node.js ≥ 20, pnpm ≥ 10, Docker (für Postgres/MinIO).

```bash
# 1. Abhängigkeiten installieren
pnpm install

# 2. Umgebungsvariablen konfigurieren
cp .env.example .env
# .env bei Bedarf anpassen

# 3. Infrastruktur starten (Postgres, MinIO, Caddy, ...)
docker compose --env-file .env -f infra/docker-compose.yml up -d postgres minio

# 4. Datenbank-Schema anwenden
pnpm --filter @schichtbuch/api prisma:migrate

# 5. Stammdaten + ersten Administrator anlegen
#    (BOOTSTRAP_ADMIN_EMAIL/-PASSWORD aus .env, siehe .env.example)
pnpm --filter @schichtbuch/api prisma:seed

# 6. Backend & Frontend im Dev-Modus starten (zwei Terminals)
pnpm dev:api
pnpm dev:web
```

Backend läuft dann unter `http://localhost:3000/api`, Swagger-Doku unter
`http://localhost:3000/api/docs`. Frontend läuft unter `http://localhost:5173`
(mit Dev-Proxy `/api` → Backend, siehe `apps/web/vite.config.ts`) – Login mit
den `BOOTSTRAP_ADMIN_*`-Zugangsdaten aus `.env`.

## Produktions-Deployment

Siehe [`DEPLOY.md`](./DEPLOY.md).

## Skripte (Root)

```bash
pnpm lint        # ESLint über alle Packages
pnpm typecheck   # TypeScript-Typprüfung über alle Packages
pnpm test        # Tests über alle Packages
pnpm build       # Produktions-Build über alle Packages
```

## Konventionen

- Konfiguration ausschließlich über Env-Variablen (siehe `.env.example`) –
  keine hartkodierten Pfade/Ports/Secrets.
- UUID-Primärschlüssel, `createdAt`/`updatedAt`, append-only Audit-Log für
  alle schreibenden Operationen (ab Phase 1).
- RBAC-Guard auf jedem Endpunkt; Gewerk-Sichtbarkeit als zusätzliche
  Datenfilter-Dimension (ab Phase 1).
- Alle geteilten Typen in `/packages/shared`.
- Zu jedem Arbeitspaket: Unit-/Integrationstests + kurze Doku-Ergänzung.
- DSGVO ab Testsystem aktiv (echte Daten): Verschlüsselung at-rest,
  verschlüsselte Backups, Zugriffskontrolle, Löschkonzept – siehe
  `docs/dsgvo-loeschkonzept.md`.

## Rollen (RBAC)

Administrator · Meister/Schichtleiter · Instandhalter · Leseberechtigte.

## Bauabfolge

Dieses Repository wird entlang der Phasen 0–11 des Lastenhefts aufgebaut
(Fundament → Auth/RBAC → Stammdaten → Schichtbucheinträge → … → Härtung/DSGVO).
Aktueller Stand:

- **Phase 0 (Fundament)** – Monorepo, Docker-Infra, Backend/Frontend-Skeleton
- **Phase 1 (Auth & RBAC)** – lokale Anmeldung, RBAC-Guards, Audit-Log,
  Benutzerverwaltung
- **Phase 2 (Stammdaten)** – Gewerke, Fachbereiche, Technische Plätze,
  Schlagwörter, Schicht-Definitionen inkl. CRUD-API und Admin-Verwaltung
  (Anlegen/Bearbeiten/Deaktivieren, Duplikatprüfung)
- **Phase 3 (Schichtbucheinträge)** – Datenmodell, CRUD-API mit Pflichtfeld-/
  SAP-/TAG-Validierung, Kommentare, Gewerk-Sichtbarkeitsfilter und
  Bearbeitungsregel (Ersteller/Meister); UI mit farbcodierter Liste, Filter,
  Detailansicht und Erfassungs-/Bearbeitungsformular

### Modul „Arbeitsplan" (Erweiterung)

Grundlage: `docs/pflichtenheft-arbeitsplan.md` (V0.2).

- **Phase 1 (Fundament)** – Datenmodell der vier getrennten Kernobjekte
  (IH-Auftrag, Aufgabe, Rückmeldung, Zeitbuchung) mit unveränderlichen IDs,
  Aufgabennummer `AP-000001`, getrennten Terminfeldern, Mehrfachzuordnung
  (ein Hauptverantwortlicher + Beteiligte), 5-Minuten-Zeitrundung; neue
  RBAC-Berechtigungen und Rolle „Arbeitsvorbereitung"; automatisierte
  Integritätstests AT-31–36
- **Phase 2 (Meine Aufgaben)** – Aufgabenliste/-detail, Rückmeldung mit
  Statuslogik (D02/D03), Zeitbuchung mit 5-Minuten-Rundung und Tagesübersicht,
  In-App-Benachrichtigungen bei Zuweisung und Übergabe (D01); Frontend
  „Meine Aufgaben" inkl. Benachrichtigungs-Glocke
- **Phase 3 (Planung)** – IH-Auftragsübersicht (Filter/Pagination/Konflikt)
  und -detail, Aufgabenerstellung/-zuweisung, Duplizieren (D07),
  Rückmeldungsübersicht (E21) und Exporte als XLSX/PDF (D08); ohne den
  dateibasierten SAP-Import (folgt mit Mustern U01)
- **Anhänge (U14)** – Datei-Uploads an Aufgaben und Rückmeldungen (Bilder/PDF/
  Office/TXT/Video, Vorschau, Download), MinIO-Speicher + Virenscan-Hook
  wiederverwendet; eigene Tabelle mit Ziel-CHECK (Aufgabe ODER Rückmeldung)
- **SAP-Import (E7, U01)** – Einlesen der SAP-„Dynamischen Listenausgabe"
  (Textformat): Upsert über die SAP-Auftragsnummer, automatische TAG-Extraktion
  aus dem Kurztext, TABG ⇒ „SAP abgeschlossen" (E14), Schutz des lokalen
  Langtexts, Import-Protokoll je Lauf; Frontend-Upload in der Planung.
  SAP-Priorität als Vorbelegung neuer Aufgaben, verantwortlicher Arbeitsplatz
  (VerArbPl) am Auftrag; automatische Fachbereich-/Gewerk-Zuordnung über eine
  pflegbare Arbeitsplatz-Zuordnungstabelle (E20/U09)
- **Phase 4 (Wartung) – Fundament vorbereitet:** Datenmodell + Migration für
  Anlagen (E3), Wartungsereignisse (E16), Wochenplan-Versionierung (E18:
  `wpl_importe`/`wpl_zellen`), Vorlagen + Wartungsübergaben (E11), Import-
  Protokolle (E7) und persönliche Einstellungen (E5). Import-/Übergabe-Logik
  und WPL-Einlesen folgen (WPL-Muster U02)
