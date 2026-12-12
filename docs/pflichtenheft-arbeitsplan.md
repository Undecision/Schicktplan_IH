# Pflichtenheft – Modul „Arbeitsplan"

**Projekt:** Erweiterung der Schichtbuch-App · SIG Combibloc GmbH, Werk Wittenberg
**Grundlage:** Lastenheft „Arbeitsplan" V1.1 (12.12.2026, Entwurf zur Abstimmung)
**Dokumentstatus:** Entwurf v0.1 – technisches Umsetzungskonzept zur Abstimmung
**Stand:** 12.12.2026

> Dieses Pflichtenheft beschreibt **wie** die im Lastenheft geforderten Muss-Anforderungen (AP-Kennungen)
> technisch umgesetzt werden. Es konkretisiert das Datenmodell, die Modul-/API-Struktur, die
> Schnittstellen sowie die in Kapitel 13 des Lastenhefts offenen Punkte mit konkreten
> Entscheidungsvorschlägen. Jede offene Entscheidung ist mit **⚠️ ENTSCHEIDUNG** markiert.

---

## 1 Ausgangslage und Grundsatz

### 1.1 Bestehender Technologie-Stack (wird wiederverwendet)

| Schicht | Technologie | Relevanz für „Arbeitsplan" |
|---|---|---|
| Monorepo | pnpm Workspaces (`apps/api`, `apps/web`, `packages/shared`) | Neue Module/Features reihen sich ein |
| Backend | NestJS 11, globaler `JwtAuthGuard` + `PermissionsGuard`, `@RequirePermissions`, `@Audited` | RBAC + Audit greifen automatisch |
| ORM/DB | Prisma 6, PostgreSQL (pgcrypto, pg_trgm), handgeschriebene SQL-Migrationen | Neue Tabellen nach bestehenden Konventionen |
| Validierung | class-validator DTOs (Backend), react-hook-form + zod (Frontend) | Einheitliche Formvalidierung |
| Frontend | React, TanStack Query, shadcn/ui, Tailwind, lucide-react | Bestehende Bausteine (Combobox, Dialog, Tabelle) |
| Dateien | MinIO/S3 (`Anhang`-Metadaten in DB, Binärdaten im Bucket) | Aufgaben-/Rückmeldungsanhänge |
| PDF | playwright-core + Chromium (`/usr/bin/chromium`) | Wartungsübergabe-PDF |
| Suche | generierte `tsvector`-Spalten + GIN-Index | Aufgaben-/Rückmeldungssuche |
| Audit | Append-only `AuditLog` (DB-seitig gegen UPDATE/DELETE gesichert) | Erfüllt AP-NF-005 / AP-AD |
| Excel | exceljs (bereits für Stammdaten-Import im Einsatz) | SAP- und WPL-Import |
| Integration | `EasyFlowService` (server-seitiger Login, TAG-Abruf) – **bereits vorhanden** | AP-IH-002 Langtextübernahme |

### 1.2 Grundsatz: vier eigenständige Kernobjekte (AP-DM-001 … 003)

Das zentrale Architekturprinzip des Lastenhefts ist die **strikte Trennung** von vier Objekten mit
**unveränderlichen IDs**:

```
SAP-IH-Auftrag ──1:n──▶ Aufgabe ──1:n──▶ Rückmeldung
                           │
                           └──1:n──▶ Zeitbuchung  (Rückmeldungsbezug optional)
```

Verbindliche Konsequenzen (prägen das gesamte Datenmodell, geprüft durch AT-31…36):

- IDs werden bei Import, Verschiebung, Übergabe oder Korrektur **nie** neu vergeben.
- Keine automatischen Löschkaskaden bei SAP-Import oder SAP-Abschluss.
- Aufgabenabschluss ändert **weder** SAP-Status **noch** andere Aufgaben.
- Eine Rückmeldung erzeugt **nicht zwingend** eine Zeitbuchung.
- Zeitbuchungen bleiben dem **tatsächlich ausführenden** Mitarbeiter zugeordnet – auch nach Übergabe.
- Auftragssummen werden **nur** aus Zeitbuchungen gebildet (keine Doppelzählung über Rückmeldungen).

### 1.3 Scope / Nicht-Scope (AP-GR-002)

**In dieser Ausbaustufe:** dateibasierter SAP-Import, EasyFlow-Informationsübernahme, Aufgabenplanung,
Rückmeldungen, Zeitbuchungen, WPL-Import, Wartungsübergabe (PDF+Mail), Auswertungsübersichten.

**Nicht in dieser Ausbaustufe (aber vorzubereiten, AP-NF-006):** SAP-Rückschreiben, vollständiger
Schichtplan, automatische SAP-/EasyFlow-Synchronisierung, Benachrichtigungen, Kennzahlen-Dashboards,
Exporte, digitale Unterschriften.

---

## 2 Datenmodell (neue Prisma-Modelle)

Alle neuen Modelle folgen den bestehenden Konventionen: `id String @id @default(uuid()) @db.Uuid`,
`createdAt`/`updatedAt`, `deletedAt` für Soft-Delete, `@@map(...)` auf snake_case-Tabellen.
Freitextfelder erhalten bei Bedarf eine `tsvector`-Suchspalte per Migration (wie `Schichtbucheintrag`).

### 2.1 SAP-IH-Auftrag (`ih_auftraege`)

Führende Auftragsstammdaten aus SAP; EasyFlow-TAG und lokaler Langtext separat.

| Feld | Typ | Herkunft / Hinweis |
|---|---|---|
| `id` | uuid | interne unveränderliche ID |
| `sapAuftragsnummer` | String @unique | **fachlicher Schlüssel** für Import-Upsert (9-stellig, vgl. bestehende SAP-Regel) |
| `easyFlowTag` | String? | Meldungsnummer (6-stellig) |
| `kurztext` | String | SAP-Kurztext |
| `langtextLokal` | String? | lokal bearbeitbar, **nie** vom Import überschrieben (AP-IH-002) |
| `langtextQuelle` | enum `EASYFLOW \| SAP_KURZTEXT \| MANUELL` | woher der Langtext erstmalig kam |
| `sapStatus` | String | SAP-Auftragsstatus (frei, da SAP-Codes variieren) |
| `offen` | Boolean | aus `sapStatus` per konfigurierbarem Mapping abgeleitet (AP-AD-002) |
| `kostenGesamt` | Decimal? | importierte Kosten |
| `technischerPlatzId` | uuid? @db.Uuid | Referenz auf bestehende `TechnischerPlatz` |
| `technischerPlatzCodeRoh` | String? | Roh-Code aus SAP, falls (noch) kein Stammdaten-Treffer |
| `fachbereichId` | uuid? @db.Uuid | aus Mapping (AP-AD-002) |
| `anlageId` | uuid? @db.Uuid | Zuordnung zur Anlage (über technischen Platz, AP-AD-003) |
| `produktionsbereich` | String? | Beschichtung/Druck/Endfertigung/KBW/Sonstige (Schnellfilter AP-PL-005) |
| `importQuelleId` | uuid? | letzter Importlauf, der den Datensatz berührte |
| `createdAt/updatedAt/deletedAt` | | |

Indizes: `sapAuftragsnummer` (unique), `technischerPlatzId`, `fachbereichId`, `anlageId`, `offen`, `createdAt`.
tsvector über `kurztext` (A), `langtextLokal`/`sapAuftragsnummer`/`easyFlowTag` (B).

### 2.2 Aufgabe (`aufgaben`)

Eigenständiger Arbeitsauftrag zu genau einem IH-Auftrag.

| Feld | Typ | Hinweis |
|---|---|---|
| `id` | uuid | **unveränderlich**, auch bei Verschiebung/Übergabe (AP-DM-001, AT-34) |
| `aufgabenNummer` | String @unique | menschenlesbare laufende Nummer, z. B. `AP-142` (Sequenz) |
| `ihAuftragId` | uuid @db.Uuid | Pflicht, `onDelete: Restrict` (keine Löschkaskade) |
| `kurztext` | String | Aufgabenkurztext (Pflicht) |
| `beschreibung` | String? | Aufgabenbeschreibung (Pflicht lt. AP-AU; s. ⚠️ unten) |
| `status` | enum `AufgabeStatus` | s. 2.7 |
| `plantermin` | DateTime? @db.Date / DateTime | geplantes Bearbeitungsdatum |
| `schichtId` | uuid? @db.Uuid | `SchichtDefinition` |
| `fachbereichId` | uuid @db.Uuid | IH-Fachbereich (steuert Mitarbeiterauswahl AP-AU-002) |
| `mitarbeiterId` | uuid? @db.Uuid | aktuell zugewiesener Mitarbeiter |
| `faelligkeit` | DateTime? | Standard aus Planzeitraum; Regel bei Verschiebung ⚠️ |
| `erstellerId` | uuid @db.Uuid | |
| `stornoGrund` | String? | bei Status STORNIERT (AP-AU-003) |
| `createdAt/updatedAt/deletedAt` | | **kein** Hard-Delete; Storno = Status, nicht Löschung |

Beziehungen: `rueckmeldungen Rueckmeldung[]`, `zeitbuchungen Zeitbuchung[]`,
`schichtbuchVerknuepfungen` (s. 2.9), `anhaenge` (s. 2.8).
Indizes: `ihAuftragId`, `mitarbeiterId`, `status`, `plantermin`, `faelligkeit`, `fachbereichId`, tsvector über `kurztext`/`beschreibung`.

> ⚠️ **ENTSCHEIDUNG E1:** Aufgaben-Nummernschema. Vorschlag: fortlaufend `AP-<n>` werksweit
> (einfach, eindeutig). Alternativ je IH-Auftrag. Lastenheft nutzt im Beispiel `AP-142`.

### 2.3 Rückmeldung (`rueckmeldungen`)

Eigenständiges Ereignis zur Aufgabe – als **einzelne, unveränderliche Ereignisse** gespeichert (AP-DM-003).

| Feld | Typ | Hinweis |
|---|---|---|
| `id` | uuid | |
| `aufgabeId` | uuid @db.Uuid | Pflicht |
| `text` | String | Rückmeldetext |
| `statusEntscheidung` | enum `AufgabeStatus` | der mit der Rückmeldung gesetzte Status |
| `autorId` | uuid @db.Uuid | rückmeldender Mitarbeiter (automatisch) |
| `zieltermin` | DateTime? | bei „geschoben" |
| `zielschichtId` | uuid? @db.Uuid | bei „an Folgeschicht übergeben" |
| `zielMitarbeiterId` | uuid? @db.Uuid | bei Übergabe |
| `grund` | String? | bei „nicht möglich" (zwingend, s. 2.7) |
| `createdAt` | DateTime | Zeitstempel (automatisch) |

Korrekturen: **kein** In-Place-Edit. Eine Korrektur wird als **neue** Rückmeldung mit Referenz
`korrigiertRueckmeldungId uuid?` gespeichert → vollständig nachvollziehbar (AP-DM-003, AP-NF-005).
Indizes: `aufgabeId`, `autorId`, `createdAt`.

### 2.4 Zeitbuchung (`zeitbuchungen`)

Eigenständiger Zeitdatensatz; **nie** automatisch aus Rückmeldung erzeugt.

| Feld | Typ | Hinweis |
|---|---|---|
| `id` | uuid | |
| `aufgabeId` | uuid @db.Uuid | Pflicht |
| `ausfuehrenderId` | uuid @db.Uuid | **tatsächlich ausführender** MA – bleibt fix, auch nach Übergabe (AT-34) |
| `beginn` | DateTime | Pflicht bei ausgeführter Arbeit |
| `ende` | DateTime | Pflicht; `ende > beginn` (negative Dauer verhindern, AP-MA-008) |
| `dauerMinuten` | Int | **abgeleitet** (generated/Service-berechnet) |
| `rueckmeldungId` | uuid? @db.Uuid | optionaler Bezug (AP-DM-002) |
| `korrekturVonId` | uuid? | Zeitkorrektur als neuer Datensatz, Historie bleibt |
| `createdAt/updatedAt` | | |

Regeln (Service-Validierung, AP-MA-008): mehrere Intervalle je Aufgabe erlaubt; über Mitternacht erlaubt;
Überschneidungen **desselben MA** werden gemeldet (nicht hart verhindert ⚠️ E2); Summenbildung je
Auftrag/Aufgabe/Tag ohne Doppelzählung (AT-33); tagesübergreifende Intervalle werden für die
Tagesübersicht dem **tatsächlichen Tagesanteil** zugerechnet (AP-MA-009).
Indizes: `aufgabeId`, `ausfuehrenderId`, `beginn`.

> ⚠️ **ENTSCHEIDUNG E2:** Überschneidende Zeitbuchungen desselben MA → nur **warnen** (Vorschlag)
> oder hart ablehnen? Lastenheft: „Überschneidungen melden" → Warnung + Speichern erlaubt.

### 2.5 Anlage (`anlagen`) und Verteiler (AP-AD-003)

| Feld | Typ |
|---|---|
| `id` | uuid |
| `kennung` | String @unique |
| `bezeichnung` | String |
| `produktionsbereich` | String |
| `wplBezeichnung` | String? (Name in der Excel-Matrix) |
| `empfaengerAn` | String[] (E-Mail) |
| `empfaengerCc` | String[] |
| `protokollVorlageId` | uuid? (s. 2.10) |
| `aktiv` | Boolean |

n:m zu `TechnischerPlatz` über Join-Tabelle `anlage_technische_plaetze` (mehrere Plätze je Anlage,
AP-AD-003). **Historische Zuordnungen erhalten** → Join-Einträge mit `gueltigVon`/`gueltigBis` statt Löschung ⚠️ E3.

### 2.6 Wochenplan (`wpl_importe`, `wpl_zellen`) und Import-Protokoll

**`import_protokolle`** (gemeinsam für SAP- und WPL-Import, AP-PL-003 / AP-WR-001):
`id`, `art` (enum `SAP \| WPL`), `benutzerId`, `dateiname`, `gestartetAm`, `beendetAm`,
`anzahlNeu`, `anzahlAktualisiert`, `anzahlFehler`, `fehlerDetails Json`, `ergebnis` (enum `ERFOLG \| TEILWEISE \| FEHLER`).

**`wpl_zellen`** (Matrix P/S/W/R, AP-WR-002): `anlageId`, `datum @db.Date`, `schichtId`,
`status` (enum `P \| S \| W \| R`), `zelltext String?`, `importProtokollId`. Unique `(anlageId, datum, schichtId)`.
Farben: P grün, S rot, W gelb, R blau – **im Frontend** + zusätzliche Text-/Symbolkennzeichnung (AP-WR-002, AP-NF-001).

### 2.7 Status-Enum `AufgabeStatus` (AP-ST-001)

```
GEPLANT                 (offen)
GESCHOBEN               (offen)   → neues Datum + Schicht
AN_FOLGESCHICHT         (offen)   → Zielschicht/-datum/-MA, Aufgabe übertragen
NICHT_ERLEDIGT          (offen)   → Bearbeitungsstand dokumentieren
NICHT_MOEGLICH          (offen)   → Begründung zwingend
ERLEDIGT                (geschlossen)
STORNIERT               (geschlossen) → nur berechtigt, Historie bleibt
```

**`UEBERFAELLIG` ist KEIN Status**, sondern eine **berechnete Kennzeichnung** (`faelligkeit < jetzt`
UND offen), die den letzten Rückmeldestatus nicht überschreibt (AP-ST-001, AT-07…10).
Mapping der UI-Kategorien (Lastenheft Tab. 6): Überfällig (rot) / Heute (orange) / Kommend (blau) /
Erledigt (grün) – jeweils mit Text/Symbol.

> ⚠️ **ENTSCHEIDUNG E4:** Fälligkeitsregel bei Verschiebung – Fälligkeit mit neuem Plantermin
> **mitziehen** (Vorschlag) oder ausdrücklich beibehalten? Lastenheft lässt beides zu „gemäß abgestimmter Regel".

### 2.8 Anhänge (AP-MA-004)

Wiederverwendung des bestehenden MinIO-Musters. Da Anhänge nun an **Aufgabe** ODER **Rückmeldung**
hängen können, wird das bestehende `Anhang`-Modell um **optionale** Fremdschlüssel erweitert
(`aufgabeId uuid?`, `rueckmeldungId uuid?`) – bestehendes `eintragId` bleibt. Autor + Zeitstempel
sind bereits vorhanden (`hochgeladenVonId`, `createdAt`). Kamera-Direktaufnahme: s. 7.4.

### 2.9 Verknüpfung Aufgabe ↔ Schichtbucheintrag (AP-MA-007)

Join-Modell `aufgabe_schichtbuch` (`aufgabeId`, `schichtbucheintragId`, `createdAt`) – **dauerhafte**
Referenz, keine Kopie. Der aus einer Rückmeldung erzeugte Schichtbucheintrag nutzt das bestehende
`Schichtbucheintrag`-Modell (vor Speicherung editierbar).

### 2.10 Vorlagen (`vorlagen`) (AP-AD-004, AP-WR-005/007)

`id`, `name`, `typ` (enum, v1: `WARTUNGSUEBERGABE`), `version Int`, `objectKey` (MinIO),
`istStandard Boolean`, `anlageId uuid?` (anlagenspezifisch), `platzhalter Json`, `createdAt`.
**Versionierung statt Überschreiben** – alte, bereits erzeugte Protokolle referenzieren ihre
Vorlagenversion und bleiben unverändert (AP-WR-007).

### 2.11 Übergabeprotokoll-Archiv (`wartungsuebergaben`) (AP-WR-005…007)

`id`, `anlageId`, `wartungsdatum @db.Date`, `planzeitraum`, `vorlageId` (inkl. Version),
`pdfObjectKey` (generiertes PDF), `signiertesPdfObjectKey String?` (rückgeführtes, unterschriebenes PDF),
`status` (enum `ENTWURF \| VERSENDET \| ABGESCHLOSSEN`), `empfaengerSnapshot Json`, Zeitstempel.

---

## 3 Modul- und API-Konzept

### 3.1 Backend-Module (NestJS)

Ein übergeordneter Bereich `arbeitsplan/` mit fokussierten Modulen (jedes mit Controller + Service,
`@RequirePermissions`, `@Audited`):

| Modul | Zuständigkeit | Wichtige Endpunkte (unter `/api`) |
|---|---|---|
| `ih-auftraege` | Auftragsübersicht, -detail, Langtext | `GET /ih-auftraege`, `GET /ih-auftraege/:id`, `PATCH /ih-auftraege/:id/langtext` |
| `aufgaben` | Aufgaben-CRUD, Zuweisung, Storno, „Meine Aufgaben" | `GET /aufgaben` (Filter), `GET /aufgaben/meine`, `POST/PATCH /aufgaben`, `POST /aufgaben/:id/storno` |
| `rueckmeldungen` | Rückmeldungen + Statuslogik | `POST /aufgaben/:id/rueckmeldungen`, `GET /rueckmeldungen` (Übersicht/Filter) |
| `zeitbuchungen` | Zeitbuchung + Tagesübersicht + Summen | `POST/PATCH /zeitbuchungen`, `GET /zeitbuchungen/tag?datum=` |
| `sap-import` | Dateibasierter SAP-Import + Protokoll | `POST /sap-import/run`, `GET /sap-import/protokolle` |
| `wochenplan` | WPL-Import, Matrix, nächste Wartungen | `POST /wochenplan/import`, `GET /wochenplan/matrix?kw=`, `GET /wochenplan/wartungen/naechste` |
| `wartungsuebergabe` | PDF-Erzeugung, Mail-Vorbereitung, Archiv | `POST /wartungsuebergaben`, `GET /wartungsuebergaben/:id/pdf`, `POST /wartungsuebergaben/:id/mail` |
| `anlagen` | Anlagen + Verteiler + Platzzuordnung | `GET/POST/PATCH /anlagen` |
| `vorlagen` | PDF-Vorlagen (Upload/Version/Standard) | `GET/POST /vorlagen` |
| `arbeitsplan-config` | Import-/EasyFlow-/WPL-Konfiguration, Schichtkonfig | über bestehendes `AppEinstellung` (Key-Value) |

**Wiederverwendung:** `EasyFlowService` (Langtext), `PdfModule` (PDF), `StorageModule` (MinIO),
`AuditInterceptor` (Historie), `einstellungen` (persönliche + globale Settings).

### 3.2 Frontend-Struktur (React Features)

```
features/arbeitsplan/
  meine-aufgaben/      Liste (gruppiert), Detail, Rückmeldedialog, Zeitbuchungsdialog, Tagesübersicht
  planung/             IH-Auftragsübersicht, Auftragsdetail+Aufgabenerstellung, Rückmeldungsübersicht
  wartung/             Wochenmatrix, nächste Wartungen, Wartungsdetail, Übergabe-PDF/Mail
  admin/               Import-Konfig, Anlagen/Verteiler, Vorlagen, Schichtkonfig, Rollenmatrix
  shared/              Status-Badges (Text+Farbe+Symbol), Aufgaben-/Zeit-Formatierung
```

Navigation: neuer Hauptbereich „Arbeitsplan" in der bestehenden Sidebar (rollenabhängig sichtbar),
mit Unterpunkten „Meine Aufgaben", „Planung", „Wartung/Reparatur". Persönliche Einstellungen
(Seitenumfang, Spaltenreihenfolge, Sortierung) über `AppEinstellung` **pro Benutzer** (AP-AD-005).

> ⚠️ **ENTSCHEIDUNG E5:** Persönliche Einstellungen benötigen einen **benutzerbezogenen** Settings-Store.
> Vorschlag: neues Modell `BenutzerEinstellung` (`userId`, `key`, `wert Json`, unique `(userId,key)`),
> analog zum globalen `AppEinstellung`. (Das heutige `AppEinstellung` ist rein global.)

---

## 4 Funktionale Umsetzung je Anforderung

### 4.1 Meine Aufgaben (Kap. 3–4)

| Req | Umsetzung |
|---|---|
| AP-MA-001 Persönliche Aufgaben | `GET /aufgaben/meine` → offene Aufgaben gruppiert (Überfällig/Heute/Kommend), erledigte in separater Historie inkl. eigener früherer Bearbeitungen nach Übergabe (über Zeitbuchungen mit `ausfuehrenderId = ich`). |
| AP-MA-002 Suche/Filter | Kombinierbare Filter (SAP-Auftrag, TAG, Kurztext, Aufgabe, Datum, Schicht, techn. Platz+Bez., Fälligkeit, Status) serverseitig; Freitext über tsvector. |
| AP-MA-003 Detail | Aggregierte Detail-Response (Aufgabe + IH-Auftrag + Rückmeldungen + Zeitbuchungen + Anhänge + Verlauf aller Aufgaben zum IH-Auftrag, rollengefiltert). |
| AP-MA-004 Anhänge | MinIO-Muster; Kamera-Direktaufnahme mobil (s. 7.4); Vorschau+Bestätigung vor Zuordnung. |
| AP-MA-005 Rückmeldung | `POST .../rueckmeldungen` mit statusabhängigen Pflichtfeldern (Tab. 8): Erledigt→(Zeitbuchung bei Arbeit), Geschoben→Datum+Schicht, Folgeschicht→Zielschicht/-datum/-MA, Nicht möglich→Grund. |
| AP-MA-006 Rückfrage | Erzeugt **bearbeitbare** `mailto:`/Draft-E-Mail an Ersteller mit vorgefülltem Betreff + Aufgabenlink (kein Autoversand). |
| AP-MA-007 Schichtbucheintrag | Button bereitet editierbaren `Schichtbucheintrag` vor (vorbefüllt), nach Speichern dauerhafte Verknüpfung (2.9). |
| AP-MA-008 Zeitbuchung | Beginn/Ende Pflicht bei Arbeit, Dauer berechnet, Mehrfachintervalle + Mitternacht, negative Dauer verhindert, Überschneidung gemeldet. |
| AP-MA-009 Tagesübersicht | `GET /zeitbuchungen/tag` (Standard heute), Summen je Auftrag/Aufgabe/Tag, Tagesanteil bei Mitternachtsüberlauf, **keine** SAP-Buchung. |

### 4.2 Planung (Kap. 5–6, 9)

| Req | Umsetzung |
|---|---|
| AP-PL-001 Zugriff | Nur berechtigte Rollen; Standardansicht = Fachbereich des Benutzers; erweiterbar auf erlaubte/alle Fachbereiche. |
| AP-PL-002 SAP-Import | `POST /sap-import/run` liest Datei aus konfiguriertem Ordner; **Upsert** über `sapAuftragsnummer`; überschreibt **keine** lokalen Aufgaben/Rückmeldungen/Zeiten/Anhänge/Langtexte. |
| AP-PL-003 Protokoll | `import_protokolle`-Datensatz je Lauf; letzter erfolgreicher Import sichtbar; fehlende Datensätze **nicht** automatisch löschen. |
| AP-PL-004 Standardansicht | Offene Aufträge letzte 7 Tage (neu→alt); „Alle anzeigen" hebt Einschränkung auf; Seitenumfang 20/50/100 persönlich gespeichert. |
| AP-PL-005 Tabelle | Alle Spalten filter-/sortier-/durchsuchbar; Spaltenreihenfolge persönlich; Schnellfilter Produktionsbereich (Beschichtung/Druck/Endfertigung/KBW/Sonstige). |
| AP-IH-001 Auftragsdetail | Aggregierte Response inkl. verknüpfter Schichtbucheinträge (rechts, neu→alt) und Aufgaben (unten, neu→alt). |
| AP-IH-002 Langtext | Beim ersten Öffnen EasyFlow-Langtext (falls TAG) via `EasyFlowService`, sonst SAP-Kurztext; Abruffehler → Hinweis; lokaler Langtext editierbar + historisiert; Import überschreibt nicht. |
| AP-AU-001 Neue Aufgabe | Eigenständige Aufgabe zu genau einem IH-Auftrag, unveränderliche ID, Startstatus GEPLANT. |
| AP-AU-002 Zuweisung | Mitarbeiterauswahl nach IH-Fachbereich; sofort in „Meine Aufgaben" des MA sichtbar. |
| AP-AU-003 Änderungen | Berechtigte ändern Beschreibung/Termin/Schicht/Fachbereich/MA/Fälligkeit/Anhänge oder stornieren (mit Grund); alt/neu+Benutzer+Zeit via Audit. |
| AP-RM-001/002 Rückmeldungsübersicht | `GET /rueckmeldungen` Standard 7 Tage; umfangreiche kombinierbare Filter; Plan- vs. Rückmeldedatum getrennt wählbar. |

### 4.3 Wartung / Reparatur (Kap. 7–8)

| Req | Umsetzung |
|---|---|
| AP-WR-001 WPL-Import | `POST /wochenplan/import` (Excel); aktualisiert Matrix ohne Aufgaben zu löschen/verschieben; Konflikte + letzter Import sichtbar. |
| AP-WR-002 Wochenmatrix | Anlagen horizontal, Datum×Schicht vertikal; P/S/W/R mit Farbe+Text; KW-Navigation. |
| AP-WR-003 Nächste Wartungen | Rechte Spalte: nächste 10 Wartungen (Anlage, Datum, Schicht, Anzahl geplant/offen/erledigt), anklickbar. |
| AP-WR-004 Wartungsdetail | Anlage+Plätze+WPL-Status; letzte Wartungen; offene IH-Aufträge aller zugeordneten Plätze + Aufgaben im Zeitraum. |
| AP-WR-005 Übergabe-PDF | `PdfModule` rendert Vorlage (2.10) mit allen Aufgaben, Zuständigkeiten, Übergabe/Rückgabe. |
| AP-WR-006 E-Mail | Bearbeitbare E-Mail mit PDF-Anhang + anlagenspezifischen An/CC; Betreff vorgefüllt; Versand durch Benutzer. |
| AP-WR-007 Archiv | Unterschriebene Protokolle dauerhaft der Wartung zugeordnet (2.11); Vorlagenänderung ändert Altprotokolle nicht. |

---

## 5 RBAC-Konzept (AP-AD-001)

### 5.1 Neue Permissions (Ergänzung in `packages/shared/src/permissions.ts`)

```
arbeitsplan:aufgaben:read:eigene      Eigene Aufgaben sehen/rückmelden/Zeit buchen
arbeitsplan:aufgaben:manage           Aufgaben erstellen, zuweisen, fremde bearbeiten, stornieren
arbeitsplan:planung:read              Planung + Rückmeldungsübersicht
arbeitsplan:import:sap                SAP-Import ausführen
arbeitsplan:import:wpl                WPL-Import ausführen
arbeitsplan:wartungsuebergabe        Wartungsübergabe erzeugen/versenden
arbeitsplan:admin                     Arbeitsplan-Konfiguration (Anlagen, Vorlagen, Mapping)
```

Durchsetzung **serverseitig** auch bei Direktlinks/Datenzugriff (bestehender `PermissionsGuard`),
zusätzlich objektbezogene Prüfung (eigene vs. fremde Aufgabe).

### 5.2 Ausgangs-Rollenmatrix (Lastenheft Tab. 16; K = konfigurierbar)

| Funktion | IH-MA | Meister | AV | Admin |
|---|---|---|---|---|
| Eigene Aufgaben / Rückmeldung / Zeit | Ja | Ja | Ja | K |
| Planung / Rückmeldungsübersicht | Nein | Ja | Ja | K |
| Aufgaben erstellen / fremde bearbeiten | Nein | Ja | Ja | K |
| SAP- und WPL-Import | Nein | K | K | Ja |
| Wartungsübergabe | Nein | Ja | Ja | K |
| Administrative Einstellungen | Nein | Nein | Nein | Ja |

> ⚠️ **ENTSCHEIDUNG E6:** Die Lastenheft-Rollen (IH-MA, Meister, **AV**, Admin) weichen von den
> bestehenden Rollen (Administrator, Meister/Schichtleiter, Instandhalter, Leseberechtigte) ab.
> **Vorschlag:** neue Rolle „Arbeitsvorbereitung (AV)" ergänzen; „Instandhalter" ↔ „IH-MA",
> „Meister/Schichtleiter" ↔ „Meister". Admin behält alle Permissions automatisch.

---

## 6 Schnittstellen

### 6.1 SAP-Datei-Import (AP-PL-002, AP-AD-002)

- **Quelle:** Datei in konfiguriertem Ordner (Pfad im Container/Volume). Format, Dateiname/-muster,
  Feldzuordnung, Status-/Fachbereich-/Kostenmapping über `AppEinstellung` konfigurierbar.
- **Ablauf:** Datei lesen (exceljs/CSV) → je Zeile Upsert über `sapAuftragsnummer` → Mapping
  techn. Platz (Code→Stammdaten, sonst `technischerPlatzCodeRoh`), Fachbereich, Produktionsbereich,
  Kosten, offen-Status → Protokoll schreiben. **Idempotent**, keine Löschung fehlender Zeilen.
- ⚠️ **ENTSCHEIDUNG E7:** Exaktes Dateiformat + Spaltennamen (CSV/XLSX?) und Feldmapping –
  Muster-Exportdatei aus SAP benötigt.

### 6.2 EasyFlow (AP-IH-002) — **bereits vorhanden, wird erweitert**

`EasyFlowService.holeTag()` liefert bereits Störungstexte. Für den Auftragslangtext wird die Nutzung
auf den IH-Auftrag ausgeweitet (Langtext einmalig übernehmen, dann lokal). Zugangsdaten bleiben
ausschließlich Env-Secret (`EASYFLOW_*`).

### 6.3 Wochenplan-Excel (AP-WR-001, AP-AD-002)

- exceljs; Struktur (Anlagenzeilen/Spalten, Schichtzuordnung, Zellcodes P/S/W/R) konfigurierbar.
- Upsert auf `wpl_zellen` über `(anlageId, datum, schichtId)`; Konflikte mit geplanten Aufgaben melden.
- ⚠️ **ENTSCHEIDUNG E8:** Exakte Excel-Struktur (Zeilen/Spalten, wie Anlagen↔`wplBezeichnung`
  gematcht werden, Schichtkennung) – Muster-WPL benötigt.

---

## 7 Nichtfunktionale Umsetzung

### 7.1 Mobile / Responsive (AP-NF-001)
Aufbaut auf der bereits umgesetzten Handy-Grundoptimierung (Drawer-Navigation, responsive Dialoge).
Alle neuen Listen: horizontale Scrollbarkeit + Karten-Fallback auf schmalen Screens zu prüfen;
Touch-Targets; Hoch-/Querformat. Status **nie nur** über Farbe (Text/Symbol ergänzen).

### 7.2 Performance (AP-NF-002)
Serverseitige Pagination/Filter/Sort; Indizes (s. Kap. 2); tsvector für Freitext; Importfortschritt
sichtbar. Konkrete Lastannahmen ⚠️ E9 (Anzahl Aufträge/Aufgaben/Jahr) festzulegen.

### 7.3 Historie / Mehrbenutzer (AP-NF-004/005)
Vollständige Änderungshistorie über bestehenden `AuditLog` (append-only, DB-gesichert) +
unveränderliche Rückmeldungen/Zeitbuchungen. Gegen stille Überschreibungen: **optimistisches Locking**
über `updatedAt`/Versionsfeld bei Aufgaben-Updates (409 bei Konflikt). Import vs. Benutzeränderung
kollidieren nicht (Import rührt lokale Felder nicht an).

### 7.4 Kamera-Anhang mobil (AP-MA-004)
Datei-Input ohne erzwungenes `capture` (native Auswahl Kamera/Galerie/Dateien) – wie bereits für
Störungen umgesetzt. Zusätzlich: expliziter „Foto aufnehmen"-Pfad via `capture="environment"` als
zweiter Button, Vorschau + Bestätigung vor Zuordnung; bei verweigertem Kamerazugriff verständliche Meldung.

### 7.5 Datenschutz (AP-NF-003)
Zugriff auf personenbezogene Zeiten rollenbeschränkt; **keine** Leistungs-/Verhaltensauswertung in der
Grundfunktion. ⚠️ E10: Aufbewahrung/Löschfristen für Zeitbuchungen + ggf. Betriebsratsbeteiligung
(DSGVO-Löschkonzept `docs/dsgvo-loeschkonzept.md` ergänzen).

---

## 8 Abnahme-Mapping (AP, AT-01…36)

Jeder Abnahmetest wird auf eine Umsetzung + Testart (Unit/Integration/E2E/manuell) abgebildet. Die
Integritätstests **AT-31…36** (Objekttrennung) werden als automatisierte Integrationstests gegen die
Service-Schicht umgesetzt (Prisma-Testinstanz):

| Test | Prüft | Testart |
|---|---|---|
| AT-31 | Abschluss Aufgabe A lässt B + SAP-Status unverändert | Integration |
| AT-32 | Mehrere Rückmeldungen je Aufgabe, eigene IDs, keine neue Aufgabe | Integration |
| AT-33 | Zeitsumme nur einmal je Buchung (keine Doppelzählung über Rückmeldungen) | Integration |
| AT-34 | Übergabe: Zeiten bleiben beim bisherigen MA, ID gleich | Integration |
| AT-35 | Rückmeldung ohne Arbeit → keine künstliche Zeitbuchung | Integration |
| AT-36 | SAP-Abschluss/fehlender Importdatensatz → lokale Objekte bleiben, Konflikt sichtbar | Integration |
| AT-25 | Mitternacht-Zeitbuchung | Unit (Dauer/Tagesanteil) |
| AT-24/20 | Kamera Android/iOS, Zeitfilter | manuell (Geräte) |

Vollständige AT-01…30-Tabelle wird im Testprotokoll (`docs/abnahme.md`-Ergänzung) geführt.

---

## 9 Offene Punkte (Lastenheft Kap. 13) — Entscheidungsvorschläge

| # | Thema | Vorschlag | Von wem zu entscheiden |
|---|---|---|---|
| E1 | Aufgaben-Nummernschema | werksweit fortlaufend `AP-<n>` | AV/IT |
| E2 | Zeit-Überschneidung | warnen, Speichern erlauben | IH-Leitung |
| E3 | Historische Anlagen-Platz-Zuordnung | `gueltigVon/bis` statt Löschung | AV |
| E4 | Fälligkeit bei Verschiebung | mit neuem Plantermin mitziehen | IH-Leitung |
| E5 | Persönliche Einstellungen | neues `BenutzerEinstellung`-Modell | IT |
| E6 | Rollen (AV ergänzen) | neue Rolle „Arbeitsvorbereitung" | IT/IH-Leitung |
| E7 | SAP-Dateiformat + Mapping | **Muster-Exportdatei nötig** | SAP-Team/IT |
| E8 | WPL-Excel-Struktur | **Muster-WPL nötig** | Produktion/AV |
| E9 | Lastannahmen/Antwortzeiten | Mengengerüst festlegen | IT |
| E10 | Zeiten: Löschfristen + Betriebsrat | mit DSGVO-Konzept abstimmen | BR/DS |
| E11 | Unterschrift (Übergabe) | v1: Druck→Unterschrift→Scan-Upload (`signiertesPdf`); digital später | IH-Leitung |
| E12 | E-Mail-Integration | v1: bearbeitbarer Draft (mailto/Graph), kein Autoversand | IT |

**Blocker für Baubeginn der Schnittstellen:** E7 (SAP-Muster) und E8 (WPL-Muster). Alles andere kann
parallel starten.

---

## 10 Lieferplan / Phasen

Empfohlene Reihenfolge (jede Phase abnahmefähig, baut auf der vorigen auf):

1. **Fundament** — Datenmodell (IH-Auftrag, Aufgabe, Rückmeldung, Zeitbuchung) + Migrationen + RBAC-Permissions + Integritätstests AT-31…36.
2. **Meine Aufgaben** — Liste/Detail/Rückmeldung/Zeitbuchung/Tagesübersicht (größter Nutzerwert, kein Import nötig; Aufgaben zunächst manuell anlegbar).
3. **Planung** — SAP-Import (nach E7) + Auftragsübersicht/-detail + Aufgabenerstellung/-zuweisung + Rückmeldungsübersicht.
4. **Wartung** — WPL-Import (nach E8) + Wochenmatrix + Wartungsdetail + Übergabe-PDF/Mail/Archiv.
5. **Feinschliff** — persönliche Einstellungen, Mobile-Feinschliff, Performance, vollständige Abnahme.

---

## 11 Risiken

- **Schnittstellenformate (SAP/WPL)** unspezifiziert → Blocker, Musterdateien früh beschaffen.
- **Daten-Altlast „Name = DE-Nummer"** (bekanntes Thema): Mitarbeiterauswahl/-anzeige in Aufgaben
  betroffen → vor Rollout klären (manuell/SSO/Import).
- **Scope-Umfang**: „Arbeitsplan" ist deutlich größer als die bisherigen Einzelfeatures → phasenweise
  Abnahme zwingend.
- **E-Mail-/Unterschriftsprozess** organisatorisch (nicht rein technisch) → früh mit Fachbereich abstimmen.

---

*Dieses Pflichtenheft ist ein Entwurf zur Abstimmung. Nach Klärung der mit ⚠️ markierten Punkte wird es
zur verbindlichen technischen Grundlage und bei Bedarf versioniert fortgeschrieben.*
