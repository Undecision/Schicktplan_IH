# Pflichtenheft – Modul „Arbeitsplan" (V0.2)

**Projekt:** Erweiterung der Schichtbuch-App · SIG Combibloc GmbH, Werk Wittenberg
**Grundlagen:** Lastenheft „Arbeitsplan" V1.1 (12.12.2026) · Entscheidungs- und Änderungsprotokoll V1.0 (12.12.2026, E1–E24 + D01–D10)
**Dokumentstatus:** Entwurf V0.2 – technisches Umsetzungskonzept zur Abstimmung (löst V0.1 ab)
**Stand:** 12.12.2026

> **Was ist neu gegenüber V0.1?** Dieses Dokument übernimmt alle 34 im Entscheidungsprotokoll V1.0
> bestätigten Festlegungen rückverfolgbar (Spalten „E/D" verweisen auf die Protokoll-IDs). Die früher
> mit ⚠️ offenen Punkte E1–E12 sind jetzt entschieden; neue fachliche Vorgaben (getrennte Termine,
> Mehrfach-Mitarbeiter, Benachrichtigungen, Export, Duplizieren, 5-Min-Rundung, Wartungsereignisse)
> sind eingearbeitet. Noch offene **Umsetzungsvoraussetzungen** sind als **U01–U15** gekennzeichnet –
> das sind keine freigegebenen Spezifikationen, sondern zu klärende betriebliche/technische Details.

> **Freigabestatus:** Die technische Umsetzung ist noch **nicht** freigegeben. Freigabe erfolgt laut
> Protokoll Kap. 10 erst nach Abstimmung dieses überarbeiteten Pflichtenhefts.

---

## 1 Ausgangslage und Grundsatz

### 1.1 Bestehender Technologie-Stack (wird wiederverwendet)

| Schicht | Technologie | Relevanz |
|---|---|---|
| Monorepo | pnpm Workspaces (`apps/api`, `apps/web`, `packages/shared`) | Neue Module/Features |
| Backend | NestJS 11, globaler `JwtAuthGuard` + `PermissionsGuard`, `@RequirePermissions`, `@Audited` | RBAC + Audit automatisch |
| ORM/DB | Prisma 6, PostgreSQL (pgcrypto, pg_trgm), SQL-Migrationen | Neue Tabellen nach Konvention |
| Validierung | class-validator (Backend), react-hook-form + zod (Frontend) | Pflichtfeldprüfung |
| Frontend | React, TanStack Query, shadcn/ui, Tailwind, lucide-react | Bestehende Bausteine |
| Dateien | MinIO/S3 (Metadaten in DB, Binärdaten im Bucket) | Aufgaben-/Rückmeldungsanhänge |
| PDF | playwright-core + Chromium | Wartungsübergabe-PDF, Export-PDF |
| Suche | generierte `tsvector`-Spalten + GIN-Index | Aufgaben-/Auftrags-/Rückmeldungssuche |
| Audit | Append-only `AuditLog` (DB-gesichert gegen UPDATE/DELETE) | Historie (AP-NF-005, E4/E15/E17 …) |
| Excel | exceljs | SAP- und WPL-Import, Excel-Export |
| Integration | `EasyFlowService` (server-seitiger Login, TAG-Abruf) – vorhanden | Langtextübernahme (AP-IH-002) |
| Mail | bestehendes SMTP (`nodemailer`) + ggf. Graph-Integration (U08) | Übergabe-/Rückfrage-/Benachrichtigungs-Mail |

### 1.2 Grundsatz: vier eigenständige Kernobjekte (AP-DM-001…003, Protokoll Kap. 8.1)

```
SAP-IH-Auftrag ──1:n──▶ Aufgabe ──1:n──▶ Rückmeldung
                           │
                           ├──1:n──▶ Zeitbuchung  (Rückmeldungsbezug optional)
                           │
                           └──n:m──▶ Mitarbeiter  (1 Hauptverantwortlicher + Beteiligte, D04)
```

Verbindliche Regeln (geprüft durch AT-31…36 + AT-37…65):

- IDs (UUID) und Aufgabennummern werden bei Import, Verschiebung, Übergabe, Wiedereröffnung oder Korrektur **nie** neu vergeben oder wiederverwendet (E1).
- Keine automatischen Löschkaskaden bei SAP-Import oder SAP-Abschluss (AP-DM-002, E14).
- Aufgabenabschluss ändert **weder** SAP-Status **noch** andere Aufgaben (AT-31).
- Eine Rückmeldung erzeugt **nicht zwingend** eine Zeitbuchung (AT-35).
- Zeitbuchungen und Rückmeldungen bleiben dem **tatsächlich handelnden** Mitarbeiter zugeordnet – auch nach Übergabe (AT-34, D03, D04).
- Auftragssummen werden **nur** aus der **gültigen Version** der Zeitbuchungen gebildet (AT-33, E15).
- **Jede Aufgabe gehört genau einem vorhandenen SAP-IH-Auftrag** – kein Entwurfsmodus ohne Auftrag (D10).

### 1.3 Scope / Nicht-Scope (AP-GR-002, aktualisiert durch Protokoll Kap. 8.2)

**In dieser Ausbaustufe** (inkl. der durch das Protokoll **neu aufgenommenen** Punkte):
dateibasierter SAP-Import (XLSX/CSV, manuell + zeitgesteuert), EasyFlow-Langtextübernahme,
Aufgabenplanung, Rückmeldungen, Zeitbuchungen (5-Min-Rundung), WPL-Import + Versionierung,
Wartungsereignisse + Wartungsübergabe (PDF+Mail+Archiv), Rückmeldungs-/Zeit-/Planungsübersichten,
**In-App-Benachrichtigungen (D01)**, **Excel/PDF-Export (D08)**, **Aufgabe duplizieren (D07)**,
Mehrfach-Mitarbeiter (D04), Aufgabenpriorität (D05).

**Weiterhin Nicht-Scope (aber vorzubereiten, AP-NF-006):** SAP-Rückschreiben, vollständiges
Schichtplanmodul (nur 3 Modi vorbereiten, E24), automatische SAP-/EasyFlow-Synchronisierung,
digitale Unterschriften (E11).

---

## 2 Datenmodell (neue Prisma-Modelle)

Konventionen: `id String @id @default(uuid()) @db.Uuid`, `createdAt`/`updatedAt`, `deletedAt`
(Soft-Delete), `@@map(...)`. Freitextfelder erhalten bei Bedarf eine `tsvector`-Suchspalte per Migration.

### 2.1 SAP-IH-Auftrag (`ih_auftraege`) — E7, E14, D10

| Feld | Typ | Herkunft / Regel |
|---|---|---|
| `id` | uuid | interne unveränderliche ID |
| `sapAuftragsnummer` | String @unique | **Schlüssel für Import-Upsert** (9-stellig) |
| `easyFlowTag` | String? | Meldungsnummer (6-stellig) |
| `kurztext` | String | SAP-Kurztext |
| `langtextLokal` | String? | lokal bearbeitbar, **nie** vom Import überschrieben (AP-IH-002) |
| `langtextQuelle` | enum `EASYFLOW \| SAP_KURZTEXT \| MANUELL` | Erstbefüllung |
| `sapStatus` | String | SAP-Auftragsstatus |
| `sapAbgeschlossen` | Boolean | aus `sapStatus` abgeleitet; steuert Neuanlage-Sperre (E14) |
| `offen` | Boolean | aus `sapStatus` per konfigurierbarem Mapping (AP-AD-002) |
| `kostenGesamt` | Decimal? | importierte Kosten |
| `sapErstellungsdatum` | DateTime? | **gesondert** aus SAP übernommen (E7) |
| `technischerPlatzId` | uuid? | Referenz `TechnischerPlatz`; sonst Roh-Code |
| `technischerPlatzCodeRoh` | String? | Fallback bei fehlendem Stammdatentreffer |
| `fachbereichId` | uuid? | aus Mapping |
| `anlageId` | uuid? | aus Platzzuordnung (E3) |
| `produktionsbereich` | String? | Beschichtung/Druck/Endfertigung/KBW/Sonstige |
| `importProtokollId` | uuid? | letzter berührender Lauf |

Indizes: `sapAuftragsnummer` (unique), `technischerPlatzId`, `fachbereichId`, `anlageId`, `offen`, `sapAbgeschlossen`, `createdAt`. tsvector über `kurztext` (A), `langtextLokal`/`sapAuftragsnummer`/`easyFlowTag` (B).

### 2.2 Aufgabe (`aufgaben`) — E1, E4, D04, D05, D10

| Feld | Typ | Regel (E/D) |
|---|---|---|
| `id` | uuid | **unveränderlich** (E1) |
| `aufgabenNummer` | String @unique | Format **`AP-000001`**, ≥6 Stellen, werksweit fortlaufend, nie wiederverwendet (E1) |
| `ihAuftragId` | uuid | **Pflicht**, `onDelete: Restrict` (D10) |
| `kurztext` | String | Pflicht (E13) |
| `beschreibung` | String | Pflicht (E13) |
| `prioritaet` | enum `NIEDRIG \| NORMAL \| HOCH \| KRITISCH` | bei Erstellung setzbar, änderbar+historisiert (D05) |
| `status` | enum `AufgabeStatus` | s. 2.9 |
| `ursprPlantermin` | DateTime? | **ursprünglicher** Plantermin, fix (E4) |
| `aktPlantermin` | DateTime? | **aktueller** Plantermin (ändert sich bei Verschiebung) (E4) |
| `faelligkeit` | DateTime | **verbindliche** Fälligkeit; **ändert sich NICHT** automatisch bei Verschiebung/Übergabe (E4) |
| `tatsAbschluss` | DateTime? | tatsächlicher Abschluss (E4) |
| `schichtId` | uuid? | `SchichtDefinition` |
| `fachbereichId` | uuid | IH-Fachbereich (steuert MA-Auswahl, AP-AU-002) |
| `erstellerId` | uuid | automatisch (E13) |
| `stornoGrund` | String? | bei STORNIERT |
| `wiedereroeffnetGrund` | String? | bei Wiedereröffnung (E17) |
| `version` | Int @default(1) | optimistisches Locking (Protokoll 8.3) |

Beziehungen: `rueckmeldungen`, `zeitbuchungen`, `mitarbeiter` (Join 2.5), `schichtbuchVerknuepfungen` (2.8), `anhaenge` (2.7).
Indizes: `ihAuftragId`, `status`, `prioritaet`, `aktPlantermin`, `faelligkeit`, `fachbereichId`, tsvector `kurztext`/`beschreibung`.

> **Vier getrennte Zeit-Dimensionen (E4):** `ursprPlantermin`, `aktPlantermin`, `faelligkeit`,
> `tatsAbschluss` werden getrennt geführt. **Überfälligkeit** bleibt eine **berechnete** Kennzeichnung
> (`faelligkeit < jetzt` UND offen) und überschreibt **nie** den letzten Status.

### 2.3 Rückmeldung (`rueckmeldungen`) — AP-DM-003, D02, D03

| Feld | Typ | Regel |
|---|---|---|
| `id` | uuid | unveränderliches Ereignis |
| `aufgabeId` | uuid | Pflicht |
| `text` | String | Rückmeldetext (bei Schieben/Übergeben **Pflicht**, D02/D03) |
| `statusEntscheidung` | enum `AufgabeStatus` | gesetzter Status |
| `autorId` | uuid | automatisch |
| `zieltermin` | DateTime? | bei „geschoben" (Pflicht + Begründung, D02) |
| `zielschichtId` | uuid? | bei „an Folgeschicht" (Pflicht, D03) |
| `zielMitarbeiterId` | uuid? | bei Übergabe (Pflicht, D03) |
| `grund` | String? | bei „nicht möglich" (zwingend) |
| `korrigiertRueckmeldungId` | uuid? | Korrektur = **neue** referenzierte Rückmeldung (nie In-Place) |
| `createdAt` | DateTime | Zeitstempel automatisch |

Indizes: `aufgabeId`, `autorId`, `createdAt`.

### 2.4 Zeitbuchung (`zeitbuchungen`) — E2, E15, D09

| Feld | Typ | Regel |
|---|---|---|
| `id` | uuid | |
| `aufgabeId` | uuid | Pflicht |
| `ausfuehrenderId` | uuid | **tatsächlich** ausführender MA, fix (AT-34) |
| `beginn` | DateTime | Rohwert, **unverändert** gespeichert (D09) |
| `ende` | DateTime | `ende > beginn` (negative Dauer verhindern) |
| `dauerMinutenRoh` | Int | aus beginn/ende berechnet |
| `dauerMinuten5` | Int | **kaufmännisch auf 5 Min gerundet** (D09, Summenbasis) |
| `rueckmeldungId` | uuid? | optionaler Bezug (AP-DM-002) |
| `korrekturVonId` | uuid? | Korrektur = neuer Datensatz; nur gültige Version summiert (E15) |
| `korrekturGrund` | String? | bei Korrektur zwingend + historisiert (E15) |
| `gueltig` | Boolean @default(true) | korrigierte Altversion → `false` |

Regeln: mehrere Intervalle + über Mitternacht erlaubt; Überschneidung desselben MA → **Warnung**,
Speichern ohne Pflichtbegründung möglich (E2); **Rohwerte** für Warnungen/Historie, **gerundete**
(`dauerMinuten5`) für Summen (D09); Tagesanteil bei Mitternachtsüberlauf (AP-MA-009).
Eigene korrigierbar durch MA; fremde nur mit Berechtigung (E15).

> **U15 (offen):** exakte Rundungslogik bei Grenzfällen (genau 2,5 Min), Mitternacht und
> Tagesanteils-Summen ist final abzustimmen. Umgesetzter Vorschlag: Zeitpunkte roh, Dauer je gültiger
> Buchung kaufmännisch auf 5 Min runden, Summen aus gerundeten Werten.

### 2.5 Mitarbeiterzuordnung (`aufgabe_mitarbeiter`) — D04

n:m zwischen Aufgabe und User mit Rolle und Gültigkeit:

| Feld | Typ | Regel |
|---|---|---|
| `aufgabeId` | uuid | |
| `userId` | uuid | |
| `rolle` | enum `HAUPTVERANTWORTLICH \| BETEILIGT` | **genau ein** aktiver HAUPTVERANTWORTLICH je Aufgabe |
| `gueltigVon` | DateTime | |
| `gueltigBis` | DateTime? | null = aktiv |

Die Aufgabe bleibt **ein** Datenobjekt (keine Vervielfältigung). Sie erscheint allen aktiv zugeordneten
MA unter „Meine Aufgaben". Zeitbuchungen/Rückmeldungen bleiben personenbezogen.

> **U13 (offen):** Rechte der Beteiligten (wer darf Status ändern/abschließen/übergeben), Verhalten
> bei Schichtwechsel und Fachbereichsgrenzen – fachlich/technisch abzustimmen.

### 2.6 Anlage, Verteiler, Wartungsereignis — E3, E16, AP-AD-003

**`anlagen`:** `kennung @unique`, `bezeichnung`, `produktionsbereich`, `wplBezeichnung?`,
`empfaengerAn String[]`, `empfaengerCc String[]`, `protokollVorlageId?`, `aktiv`.
n:m zu `TechnischerPlatz` über **`anlage_technische_plaetze`** mit `gueltigVon`/`gueltigBis` –
historische Zuordnungen bleiben; Änderungen ordnen Altwartungen **nicht** neu zu (E3, AT-39).

**`wartungsereignisse`** (E16): `id`, `anlageId`, `typ` (enum `WARTUNG \| REVISION`),
`beginn`/`ende` (Zeitraum), Verknüpfung zu den zusammengefassten `wpl_zellen`. Unmittelbar
aufeinanderfolgende **W-Schichten** derselben Anlage → **ein** Wartungsereignis mit eigener ID
(analog R → Revision), auch über Mitternacht (AT-52). Gemeinsame Aufgabenliste, Historie, Übergabeprotokoll.
„Nächste 10 Wartungen" = die nächsten Wartungsereignisse (AP-WR-003). WPL-Änderung lässt Aufgaben/Protokolle unberührt.

### 2.7 Anhänge (`anhaenge` erweitert) — E19, AP-MA-004

Bestehendes Modell um optionale FKs erweitern: `aufgabeId uuid?`, `rueckmeldungId uuid?` (bestehendes
`eintragId` bleibt). Autor + Zeitstempel vorhanden.
Vorgaben (E19): **50 MB** je Datei (admin-konfigurierbar); erlaubte Typen JPG/JPEG, PNG, HEIC, WEBP,
PDF, DOCX, XLSX, PPTX, TXT (weitere admin-freigebbar); keine feste Anzahlgrenze; optionale
Komprimierung bei **Erhalt des Originals**; Mehrfachaufnahme, Vorschau, Vollbild/Zoom, Download,
Dateiname + Metadaten; **Schadsoftwareprüfung** vorsehen (U: AV-Scanner, s. Risiken).

### 2.8 Verknüpfung Aufgabe ↔ Schichtbucheintrag (AP-MA-007)

Join `aufgabe_schichtbuch` (`aufgabeId`, `schichtbucheintragId`, `createdAt`) – dauerhafte Referenz.
Der aus einer Rückmeldung erzeugte Schichtbucheintrag nutzt das bestehende `Schichtbucheintrag`-Modell (vor Speicherung editierbar).

### 2.9 Status-Enum `AufgabeStatus` (AP-ST-001, E17)

```
GEPLANT            (offen)
GESCHOBEN          (offen)   → neues Datum+Schicht+Begründung Pflicht (D02)
AN_FOLGESCHICHT    (offen)   → Zielschicht/-datum/-MA + Rückmeldetext Pflicht (D03)
NICHT_ERLEDIGT     (offen)   → Bearbeitungsstand dokumentieren
NICHT_MOEGLICH     (offen)   → Begründung zwingend
ERLEDIGT           (geschlossen)
STORNIERT          (geschlossen) → nur berechtigt, Historie bleibt
```

**Wiedereröffnung (E17):** nur Meister/AV, mit Grund + erneuter Termin-/Schicht-/MA-Festlegung;
Nummer/Rückmeldungen/Zeiten/Anhänge bleiben; historisiert; erscheint wieder unter „Meine Aufgaben".
**UEBERFAELLIG** ist kein Status (s. 2.2).

### 2.10 Benachrichtigungen (`benachrichtigungen`) — D01 (neu im Scope)

`id`, `userId` (Empfänger), `typ` (enum, v1: `AUFGABE_ZUGEWIESEN`), `aufgabeId?`, `gelesen Boolean`,
`gelesenAm?`, `erstelltAm`. Bei neuer Zuweisung → In-App-Benachrichtigung; **optional** zusätzlich
E-Mail (Opt-in, U14); Link ist berechtigungsgeschützt (AT-59).

### 2.11 Vorlagen + Übergabe-Archiv — E11, AP-AD-004, AP-WR-005…007

**`vorlagen`:** `name`, `typ` (`WARTUNGSUEBERGABE`), `version Int`, `objectKey`, `istStandard`,
`anlageId?`, `platzhalter Json`. **Versioniert**, nie überschrieben.
**`wartungsuebergaben`:** `wartungsereignisId`, `anlageId`, `vorlageId` (+Version), `pdfObjectKey`,
`signiertesPdfObjectKey?` (gescannter/fotografierter Rückläufer, E11), `status`
(`ENTWURF \| VERSENDET \| ABGESCHLOSSEN`), `uebergabe Json` / `rueckgabe Json`
(je Datum/Uhrzeit/Verantwortliche), `empfaengerSnapshot Json`.

### 2.12 Wochenplan-Versionierung (`wpl_importe`, `wpl_zellen`) — E18

`wpl_importe`: ein Datensatz je Importlauf (= **Version**), `istAktuell Boolean`, `importProtokollId`.
`wpl_zellen`: `wplImportId`, `anlageId`, `datum @db.Date`, `schichtId`, `status` (P/S/W/R), `zelltext?`.
Alle Stände versioniert archiviert; aktuell gültiger Stand markiert; Änderungen nachvollziehbar;
keine automatische Aufgabenverschiebung (AT-45).

### 2.13 Import-Protokoll (`import_protokolle`) — E7, AP-PL-003

`art` (`SAP \| WPL`), `ausloeser` (`MANUELL \| ZEITPLAN`), `benutzerId?`, `dateiname`, `gestartetAm`,
`beendetAm?`, `anzahlNeu`, `anzahlAktualisiert`, `anzahlFehler`, `fehlerDetails Json`,
`ergebnis` (`ERFOLG \| TEILWEISE \| FEHLER`). Letzter erfolgreicher **und** nächster geplanter Import anzeigbar.

### 2.14 Persönliche Einstellungen (`benutzer_einstellungen`) — E5

`userId`, `key`, `wert Json`, unique `(userId, key)`. Speichert Spaltenreihenfolge, Seitenumfang
(20/50/100), Sortierung, bevorzugte Ansicht, Filter – **geräteübergreifend** (serverseitig).
Globaler (`AppEinstellung`) und persönlicher Store bleiben getrennt.

---

## 3 Modul- und API-Konzept

### 3.1 Backend-Module (NestJS)

| Modul | Zuständigkeit | Wichtige Endpunkte (unter `/api`) |
|---|---|---|
| `ih-auftraege` | Übersicht, Detail, Langtext | `GET /ih-auftraege`, `GET /ih-auftraege/:id`, `PATCH /ih-auftraege/:id/langtext` |
| `aufgaben` | CRUD, Zuweisung (D04), Storno, Wiedereröffnung (E17), Duplizieren (D07), Priorität (D05), „Meine Aufgaben" | `GET /aufgaben`, `GET /aufgaben/meine`, `POST/PATCH /aufgaben`, `POST /aufgaben/:id/storno\|wiedereroeffnen\|duplizieren` |
| `rueckmeldungen` | Rückmeldungen + Statuslogik (D02/D03) | `POST /aufgaben/:id/rueckmeldungen`, `GET /rueckmeldungen` |
| `zeitbuchungen` | Buchung + Korrektur (E15) + Tagesübersicht + Summen (D09) | `POST/PATCH /zeitbuchungen`, `GET /zeitbuchungen/tag?datum=` |
| `sap-import` | XLSX/CSV, Upload + Verzeichnis, manuell + Zeitplan (E7) | `POST /sap-import/run`, `POST /sap-import/upload`, `GET /sap-import/protokolle`, `GET /sap-import/naechster` |
| `wochenplan` | Import + Versionierung (E18), Matrix, Wartungsereignisse (E16) | `POST /wochenplan/import`, `GET /wochenplan/matrix?kw=`, `GET /wochenplan/wartungen/naechste`, `GET /wochenplan/versionen` |
| `wartungsuebergabe` | PDF, Mail-Entwurf (E12), Archiv + Rückläufer (E11) | `POST /wartungsuebergaben`, `GET /…/:id/pdf`, `POST /…/:id/mail-entwurf`, `POST /…/:id/signiert` |
| `anlagen` | Anlagen + Verteiler + Platzzuordnung (E3) | `GET/POST/PATCH /anlagen` |
| `vorlagen` | PDF-Vorlagen (Version/Standard) | `GET/POST /vorlagen` |
| `export` | Excel/PDF-Export der 3 Übersichten (D08) | `GET /export/{planung\|rueckmeldungen\|zeitbuchungen}?format=xlsx\|pdf` |
| `benachrichtigungen` | In-App + optional Mail (D01) | `GET /benachrichtigungen`, `POST /benachrichtigungen/:id/gelesen` |
| `arbeitsplan-config` | Import-/EasyFlow-/WPL-/Schicht-Konfig | `AppEinstellung` + `GET/PUT` je Bereich |

Zeitgesteuerter SAP-Import via `@nestjs/schedule` (Cron), Zeitplan administrativ konfigurierbar (E7).
Wiederverwendung: `EasyFlowService`, `PdfModule`, `StorageModule`, `AuditInterceptor`, SMTP.

### 3.2 Frontend-Struktur (React Features)

```
features/arbeitsplan/
  meine-aufgaben/   Liste (gruppiert), Detail, Rückmelde-/Zeitbuchungsdialog, Tagesübersicht, Benachrichtigungs-Glocke
  planung/          IH-Auftragsübersicht, Auftragsdetail + Aufgabenerstellung/Duplizieren, Rückmeldungsübersicht, Export-Buttons
  wartung/          Wochenmatrix, nächste Wartungen (Ereignisse), Wartungsdetail, Übergabe-PDF/Mail/Rückläufer
  admin/            Import-Konfig, Anlagen/Verteiler, Vorlagen, Schichtkonfig, Rollenmatrix
  shared/           Status-/Prioritäts-Badges (Text+Farbe+Symbol), Zeit-/Nummern-Formatierung
```

Persönliche Einstellungen über `benutzer_einstellungen` (E5). Status/Priorität **nie nur** über Farbe (AP-NF-001, E22).

---

## 4 Funktionale Umsetzung je Anforderung

### 4.1 Meine Aufgaben (Kap. 3–4, D01/D04/D05)

| Req | Umsetzung |
|---|---|
| AP-MA-001 | `GET /aufgaben/meine` – offen gruppiert (Überfällig/Heute/Kommend), erledigt in Historie; zeigt auch Aufgaben, bei denen ich **Beteiligter** bin (D04); frühere eigene Bearbeitungen nach Übergabe über meine Zeitbuchungen. |
| AP-MA-002 | Kombinierbare Filter + Priorität (D05); Freitext via tsvector. |
| AP-MA-003 | Aggregierte Detail-Response inkl. Haupt-/Beteiligten (D04), Priorität, allen Rückmeldungen/Zeiten/Anhängen + Verlauf aller Aufgaben zum IH-Auftrag (rollengefiltert). |
| AP-MA-004 | MinIO; Kamera-Direktaufnahme mobil (7.4); Vorschau+Bestätigung; Formate/Größe E19. |
| AP-MA-005 | Statusabhängige Pflichtfelder (Tab. 8 + D02/D03): Erledigt→(Zeit bei Arbeit), Geschoben→Datum+Schicht+**Grund**, Folgeschicht→Zielschicht/-datum/-MA+**Rückmeldetext**, Nicht möglich→Grund. Serverseitige Prüfung. |
| AP-MA-006 | Rückfrage: bearbeitbarer E-Mail-Entwurf an Ersteller, Betreff vorgefüllt, **berechtigungsgeschützter** Aufgabenlink (E12). |
| AP-MA-007 | Editierbarer, vorbefüllter Schichtbucheintrag → dauerhafte Verknüpfung (2.8). |
| AP-MA-008 | Beginn/Ende Pflicht bei Arbeit; Dauer berechnet + 5-Min-Rundung (D09); Mehrfachintervalle + Mitternacht; negative Dauer verhindert; Überschneidung gewarnt (E2). |
| AP-MA-009 | Tagesübersicht (Standard heute); Summen je Auftrag/Aufgabe/Tag aus **gerundeten gültigen** Buchungen; Tagesanteil bei Mitternacht; keine SAP-Buchung. |

### 4.2 Planung (Kap. 5–6, 9, D07/D08)

| Req | Umsetzung |
|---|---|
| AP-PL-001 | Nur berechtigte Rollen; Standard = Fachbereich des Benutzers; erweiterbar. |
| AP-PL-002 | SAP-Import XLSX/CSV (Upload + Verzeichnis, manuell + Zeitplan, E7); Upsert über SAP-Nummer; lokale Daten/Langtexte/Verknüpfungen unangetastet; SAP-Erstellungsdatum gesondert. |
| AP-PL-003 | Protokoll je Lauf (manuell+automatisch); letzter erfolgreicher + nächster geplanter Import sichtbar; Parallelläufe/unvollständige Dateien/Duplikate verhindern (AT-44). |
| AP-PL-004 | Offene Aufträge 7 Tage (neu→alt); „Alle anzeigen"; Seitenumfang 20/50/100 persönlich. |
| AP-PL-005 | Alle Spalten filter-/sortier-/durchsuchbar; Spaltenreihenfolge persönlich; Schnellfilter Produktionsbereich. |
| AP-IH-001 | Aggregiertes Detail inkl. verknüpfter Schichtbucheinträge + Aufgaben (neu→alt). |
| AP-IH-002 | EasyFlow-Langtext einmalig (sonst SAP-Kurztext); Fehler→Hinweis; lokal editierbar + historisiert; Import überschreibt nicht. |
| AP-AU-001 | Neue Aufgabe zu genau einem IH-Auftrag (D10), unveränderliche ID+Nummer, Start GEPLANT; **kein Entwurf** (E13). |
| AP-AU-002 | MA-Auswahl nach Fachbereich; Haupt + Beteiligte (D04); sofort in „Meine Aufgaben"; Benachrichtigung (D01). |
| AP-AU-003 | Berechtigte ändern Felder/Priorität/Fälligkeit (nur Meister/AV, E4) oder stornieren (Grund); alt/neu+Benutzer+Zeit via Audit. |
| D07 Duplizieren | Aufgabe als Vorlage → neue UUID+Nummer, Start GEPLANT, eigene Historie; keine alten Rückmeldungen/Zeiten; IH-Bezug zwingend; Pflichtfelder geprüft (Vorbelegung U14). |
| D08 Export | Planungs-/Rückmeldungs-/Zeitübersicht als XLSX + PDF; nur im Berechtigungsrahmen; personenbez. Zeiten geschützt; Filter/Zeitraum/Erzeugungsdatum im Export. |
| AP-RM-001/002, E21 | Rückmeldungsübersicht Standard 7 Tage; Schnellfilter Heute/Letzter Tag/Letztes Wochenende/Alle/individuell; Plan- vs. Rückmeldedatum getrennt; Mitternacht beachten. |

### 4.3 Wartung / Reparatur (Kap. 7–8, E16/E18/E11/E12)

| Req | Umsetzung |
|---|---|
| AP-WR-001 | WPL-Import (Excel ohne Vorbearbeitung, E8); versioniert (E18); aktualisiert Matrix ohne Aufgaben zu löschen/verschieben; Konflikte sichtbar. |
| AP-WR-002 | Matrix Anlagen×(Datum/Schicht); P grün/S rot/W gelb/R blau + Text/Symbol; Zelltexte vollständig; KW-Navigation. |
| AP-WR-003 | Nächste 10 **Wartungsereignisse** (E16), anklickbar, mit Aufgabenzählern. |
| AP-WR-004 | Wartungsdetail: Anlage+Plätze+WPL-Status; letzte Wartungen; offene IH-Aufträge aller Plätze + Aufgaben im Zeitraum. |
| AP-WR-005 | Übergabe-PDF aus versionierter Vorlage; Aufgaben, Zuständigkeiten, Übergabe/Rückgabe. |
| AP-WR-006/E12 | Bearbeitbarer E-Mail-**Entwurf** mit **automatisch angehängtem PDF** + anlagenspez. An/CC; **kein Autoversand**; mailto genügt nicht → Integration mit IT (U08). |
| AP-WR-007/E11 | PDF drucken→unterschreiben→Scan/Kamera zurückführen (`signiertesPdf`); dauerhaft dem Wartungsereignis zugeordnet; Vorlagenänderung ändert Altprotokolle nicht. |

---

## 5 RBAC-Konzept (AP-AD-001, E6, Protokoll 8.3)

### 5.1 Neue Permissions (`packages/shared/src/permissions.ts`)

```
arbeitsplan:aufgaben:read:eigene      Eigene/beteiligte Aufgaben, Rückmeldung, eigene Zeitbuchung
arbeitsplan:aufgaben:manage           Aufgaben erstellen/zuweisen/fremde bearbeiten/duplizieren
arbeitsplan:aufgaben:wiedereroeffnen  Erledigte Aufgaben wiedereröffnen (E17)
arbeitsplan:aufgaben:faelligkeit      Verbindliche Fälligkeit ändern (E4)
arbeitsplan:storno                    Aufgaben stornieren
arbeitsplan:planung:read              Planung + Rückmeldungsübersicht
arbeitsplan:zeit:korrigieren:fremde   Fremde Zeitbuchungen korrigieren (E15)
arbeitsplan:import:sap                SAP-Import (manuell/Zeitplan)
arbeitsplan:import:wpl                WPL-Import
arbeitsplan:sap-abschluss:ausnahme    Neuanlage trotz SAP-Abschluss (E14)
arbeitsplan:wartungsuebergabe         Wartungsübergabe erzeugen/versenden
arbeitsplan:export                    Übersichten exportieren (D08)
arbeitsplan:admin                     Arbeitsplan-Konfiguration (Anlagen, Vorlagen, Mapping)
```

Durchsetzung serverseitig auch bei Direktlinks, **Exporten** und Objektzugriff (E6/AT-41/AT-47).
Leseberechtigte sehen nur ausdrücklich freigegebene Ansichten.

### 5.2 Rollen (E6)

Bestehend: Administrator, Meister/Schichtleiter, Instandhalter, Leseberechtigte. **Neu: Arbeitsvorbereitung (AV).**
Rollenmatrix (LH Tab. 16) als Startzuweisung; Einzelberechtigungen + Fachbereichszugriff administrativ konfigurierbar.
Admin erhält automatisch alle Permissions.

---

## 6 Schnittstellen

### 6.1 SAP-Datei-Import (E7, U01/U12)
XLSX **und** CSV; Importverzeichnis **und** manueller Upload; Start manuell **und** per Zeitplan (Cron).
Admin-konfigurierbar: Dateiname/-muster, Tabellenblatt, CSV-Trennzeichen+Kodierung, Spaltenmapping,
Status-/Fachbereichs-/Kostenmapping, Zeitplan, Aktivierung. Upsert über SAP-Nummer; neue anlegen,
vorhandene SAP-Felder aktualisieren, fehlende unangetastet; SAP-Erstellungsdatum gesondert.
Parallelläufe/unvollständige Dateien/Duplikate verhindern. **Blocker:** Musterexport + exaktes Mapping (U01), Importpfad/Zeitplan (U12).

### 6.2 EasyFlow (AP-IH-002) — vorhanden, erweitert
`EasyFlowService` liefert Störungstexte; Nutzung auf IH-Auftragslangtext ausgeweitet (einmalig, dann lokal). Zugangsdaten bleiben Env-Secret.

### 6.3 Wochenplan-Excel (E8, U02)
exceljs; bestehende Datei **ohne** manuelle Vorbearbeitung; Struktur + Anlagenmatching konfigurierbar;
Zelltexte vollständig; P/S/W/R. Versioniert (E18). **Blocker:** Original-WPL + Struktur/Matching (U02).

### 6.4 E-Mail mit PDF-Anhang (E12, U08)
Bearbeitbarer Entwurf mit **automatisch angehängtem** PDF → reiner mailto-Link reicht nicht.
Umsetzungsvariante mit IT abzustimmen (U08): z. B. Microsoft Graph „createDraft" mit Attachment,
oder serverseitig erzeugter `.eml`-Download. Kein Autoversand der Übergabe.

---

## 7 Nichtfunktionale Umsetzung

### 7.1 Mobile / Responsive (AP-NF-001, E22)
Aufbauend auf der umgesetzten Handy-Grundoptimierung. Alle Module auf PC, Android-/iOS-Smartphone,
Android-/iPadOS-Tablet; Hoch-/Querformat; Touch; direkte Kameraaufnahme, Vorschau, Upload, PDF-Anzeige.
**Verbindliche Gerätetests** (AT-54/57). Native App nicht zwingend. Status nie nur farblich.

### 7.2 Performance (AP-NF-002, E9) — jetzt mit Zielwerten

**Mengengerüst/Jahr (Protokoll Tab. 4):** 20.000 IH-Aufträge · 50.000 Aufgaben · 100.000 Rückmeldungen ·
100.000 Zeitbuchungen · 200 registrierte / 50 gleichzeitige Benutzer.

**Zielzeiten (Protokoll Tab. 5):** Meine Aufgaben/Detail/Suche/Rückmeldung **≤ 2 s**; Wochenplan **≤ 3 s**;
PDF-Erzeugung **≤ 10 s**; SAP-Import 10.000 Datensätze **≤ 60 s**.

Maßnahmen: serverseitige Pagination/Filter/Sort, Indizes (Kap. 2), tsvector, Import im Batch/Transaktion,
PDF asynchron mit Fortschritt. **U10:** Serverausstattung + Messbedingungen mit IT verbindlich.

### 7.3 Historie / Mehrbenutzer (AP-NF-004/005, E4/E15/E17, 8.3)
Vollständige Historie über `AuditLog` + unveränderliche Rückmeldungen/Zeitbuchungen (Korrektur =
neuer referenzierter Datensatz). Optimistisches Locking (`version`) bei Aufgaben-Updates → 409 bei
Konflikt; Statuswechsel + Zuweisung **atomar** (Transaktion). Import vs. Benutzeränderung kollidieren nicht.

### 7.4 Kamera-Anhang mobil (AP-MA-004, E19)
Nativer Datei-Dialog (Kamera/Galerie/Dateien) + expliziter „Foto aufnehmen"-Pfad (`capture="environment"`);
Vorschau + Bestätigung; Mehrfachaufnahme; bei verweigertem Zugriff verständliche Meldung.

### 7.5 Datenschutz (AP-NF-003, E10, U07)
Personenbezogene Zeiten rollenbeschränkt (auch im Export, D08); **keine** Leistungs-/Verhaltensauswertung
als Grundfunktion; technische Historie bei zulässiger Anonymisierung erhalten. Löschfristen je Objekt +
Betriebsratsabstimmung offen (U07) → DSGVO-Löschkonzept ergänzen.

---

## 8 Abnahme (AP + AT-01…65, E23)

AT-01…36 (Lastenheft) bleiben verbindlich. Das Protokoll ergänzt **AT-37…65**; die Integritätstests
AT-31…36 bleiben automatisierte Integrationstests. Abnahmeprotokoll-Mindestinhalt (E23): Test-ID,
Anforderungs-ID, Beschreibung, Voraussetzungen, Schritte, Soll, Ist, Status, Prüfer, Datum, Bemerkung.

Auszug neuer Tests (vollständig in `docs/abnahme.md` zu führen, U11):

| Test | Bezug | Erwartung |
|---|---|---|
| AT-37 | E1 | Fortlaufende Nummern bleiben bei Verschieben/Wiedereröffnen unverändert |
| AT-40 | E4/D02 | Verschieben mit Grund: neuer Plantermin, **unveränderte Fälligkeit** |
| AT-42–44 | E7/E14 | XLSX+CSV Upload/Verzeichnis, manuell+automatisch; keine Dubletten; Parallellauf abgewiesen |
| AT-48 | E11/E12 | PDF automatisch im Entwurf angehängt, kein Autoversand, Rückläufer archiviert |
| AT-49 | E13/D10 | Fehlende Pflichtfelder oder IH-Auftrag verhindern Speicherung |
| AT-50 | E14 | SAP-Abschluss sperrt Neuanlage; begründete Ausnahme nur berechtigt |
| AT-52 | E16 | 3 aufeinanderfolgende W-Schichten über Mitternacht = ein Ereignis |
| AT-61 | D04 | Ein Hauptverantwortlicher + Beteiligte, eine ID; personenbez. Daten getrennt |
| AT-63 | D07 | Duplikat: neue ID+Nummer, keine alten Rückmeldungen/Zeiten |
| AT-65 | D09 | 5-Min-Rundung inkl. Grenzfälle/Mitternacht/Summen |

---

## 9 Offene Umsetzungsvoraussetzungen (U01–U15, Protokoll Kap. 10)

| U | Offener Punkt | Zuständigkeit | Blocker für |
|---|---|---|---|
| U01 | SAP-Musterexport, Feldmapping, Status/Kosten, Erstellungsdatum | SAP-Team/IT | **SAP-Import** |
| U02 | Original-WPL, Excel-Struktur, Anlagenmatching | Produktion/AV | **WPL-Import** |
| U03 | Schichtzeiten, Schichtdatum, Zeitzone | IH-Leitung | Fälligkeit/WPL/Filter |
| U04 | Wartungsübergabevorlage + Archivformat | Instandhaltung | Übergabe-PDF |
| U05 | Anlagen-/Platz-Zuordnung | AV | Wartung |
| U06 | Anlagenbezogene An-/CC-Verteiler | IH/Produktion | Übergabe-Mail |
| U07 | Aufbewahrung/Löschfristen/BR | Datenschutz/BR | Datenschutz-Abnahme |
| U08 | E-Mail-Integration mit Anhang + Benachrichtigungs-Mail | IT | Übergabe-/Benachr.-Mail |
| U09 | Mitarbeiterstammdaten (DE-Nummer statt Name) bereinigen | IT/Admin | MA-Auswahl (E20) |
| U10 | Serverleistung + Performance-Messbedingungen | IT/Entwickler | Lasttest AT-46 |
| U11 | Vollständiges Testprotokoll AT-01–65 | Entwickler/AG | Abnahme |
| U12 | SAP-Importpfad, Zugriff, Zeitplan, Dateibereitstellung | IT | SAP-Automatik |
| U13 | Mehrfachzuordnung: Rechte Beteiligter, Übergabe/Abschluss, Fachbereichsgrenzen | IH-Leitung/IT | Aufgaben-Rechte (D04) |
| U14 | Duplizieren-Vorbelegung + Anhänge; Prioritätsstandard; E-Mail-Opt-in | IH-Leitung/IT | D07/D01-Feinheiten |
| U15 | Rundungslogik, Grenzfälle, Tagesanteile, Summen | IH-Leitung/IT | Zeit-Summen (D09) |

**Harte Blocker für Baubeginn der Importe:** U01 (SAP-Muster) und U02 (WPL-Muster). Alles Übrige
kann parallel starten; U03/U13/U15 sind vor Abschluss der jeweiligen Phase zu klären.

---

## 10 Lieferplan / Phasen (Protokoll 8.4)

1. **Fundament** — Datenmodell inkl. **getrennter Termine (E4)** und **Mehrfachzuordnung (D04)** +
   Migrationen + RBAC-Permissions + Integritätstests AT-31…36.
2. **Meine Aufgaben** — Liste/Detail/Rückmeldung (D02/D03)/Zeitbuchung (D09)/Tagesübersicht +
   **Benachrichtigung (D01)**; entwickelt mit **gültigen IH-Test­aufträgen (D10)**, kein Entwurfsmodus.
3. **Planung** — SAP-Import-Automatik (nach U01) + Auftragsübersicht/-detail + Aufgabenerstellung/
   -zuweisung + **Duplizieren (D07)** + Rückmeldungsübersicht + **Exporte (D08)**.
4. **Wartung** — WPL-Import + **Versionierung (E18)** + **Wartungsereignisse (E16)** + Wochenmatrix +
   Wartungsdetail + Übergabe-PDF/Mail/Archiv/Rückläufer.
5. **Feinschliff** — persönliche Einstellungen (E5), Mobile-Gerätetests (E22), Performance-Lasttest (E9),
   Schichtplan-Modi vorbereiten (E24), vollständige Abnahme (U11).

---

## 11 Risiken

- **Schnittstellenformate (SAP/WPL, U01/U02)** – harte Blocker, Musterdateien früh beschaffen.
- **Daten-Altlast „Name = DE-Nummer" (E20/U09)** – betrifft MA-Auswahl/-Anzeige; vor Rollout bereinigen.
- **Scope-Zuwachs** durch D01/D07/D08 + Mehrfach-Mitarbeiter – Umfang deutlich größer als V0.1; phasenweise Abnahme zwingend.
- **E-Mail-mit-Anhang (E12/U08)** – nicht mit mailto lösbar; Integrationsweg mit IT klären (Graph vs. .eml).
- **Schadsoftwareprüfung (E19)** – AV-Scan-Komponente (z. B. ClamAV) in Upload-Pfad einplanen.
- **Offene Rechte-Details (U13/U15)** – können Service-Logik spät beeinflussen; früh entscheiden.

---

*V0.2 – Entwurf zur Abstimmung. Nach Prüfung durch den Auftraggeber (Protokoll Kap. 10) wird dieses
Pflichtenheft zur verbindlichen technischen Grundlage; offene Detailfragen (U01–U15) werden vor der
jeweiligen Phase geklärt und das Dokument versioniert fortgeschrieben.*
