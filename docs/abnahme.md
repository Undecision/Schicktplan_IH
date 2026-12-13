# Abnahme-Checkliste (Kap. 21 Lastenheft)

Ausfüllbare Checkliste für die Gesamt-Abnahme (P11.4). Spalte „Status" beim
Abnahmetermin ausfüllen (✅/❌/Anmerkung).

| #   | Kriterium                                       | Abgedeckt in     | Prüfschritt                                                                                                                | Status |
| --- | ----------------------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1   | 3 Gewerke gleichzeitig nutzbar                  | P1.1, P2.1, P3.x | Je Gewerk (Elektrotechnik/Mechanik/Versorgung) Nutzer anlegen, parallel Einträge erfassen; Gewerk-Sichtbarkeit greift      |        |
| 2   | Automatischer Bericht je Schicht                | P7.1             | Berichte → Schichtbericht generieren (Tag/Schicht); Kennzahlen + Freigabe durch Meister                                    |        |
| 3   | Digitale Schichtübergabe                        | P8.1             | Übergabe → erstellen; offene Störungen/laufende Arbeiten automatisch übernommen; speichern & wieder aufrufen               |        |
| 4   | Unterschriftsfähiges PDF                        | P8.2             | Übergabe-Detail → „PDF"; Layout mit Unterschriftsfeldern, Erzeugung < 10 s                                                 |        |
| 5   | SAP-IH-Auftrag + EasyFlow-TAG je Eintrag        | P3.1             | Eintrag mit SAP (6–12 Ziffern) und TAG (z. B. PW4-M-1023) anlegen                                                          |        |
| 6   | Fachbereich + Technischer Platz je Eintrag      | P3.1             | Pflichtfelder im Eintragsformular                                                                                          |        |
| 7   | Dateianhänge (Bilder/Dokumente)                 | P4.x             | Bild + PDF an Eintrag hochladen, Vorschau, Download, Löschen                                                               |        |
| 8   | Vollständig durchsuchbar/filterbar              | P5.x             | Volltextsuche (Beschreibung/SAP/TAG **und** Techn. Platz/Gewerk/Fachbereich/Ersteller); kombinierbare, URL-teilbare Filter |        |
| 9   | Revisionssichere Protokollierung                | P1.6, P6.1       | Eintrag ändern → Änderungsverlauf zeigt Wer/Wann/Was; Audit-Log DB-seitig unveränderlich                                   |        |
| 10  | Benutzerrechte verwaltbar                       | P1.x             | Admin: Benutzer anlegen/bearbeiten/deaktivieren, Rollen & Gewerke zuweisen                                                 |        |
| 11  | Performant über aktuelle Browser; DSGVO-konform | P9, P10, P11     | Dashboard/Suche < Zielzeiten (siehe unten); Edge/Chrome/Firefox; DSGVO-Auskunft/Anonymisierung; verschlüsselte Backups     |        |

## Zusätzliche Prüfungen

- **Reporting/Export (P10)**: Berichte → „Auswertungen & Export" – Tages-/Wochen-/
  Monatsbericht sowie nach Fachbereich/Technischem Platz/SAP-Auftrag; Export als
  PDF und Excel.
- **Benachrichtigungen (P8.5)**: Bei aktivem SMTP/Teams kritischen Eintrag
  anlegen → Benachrichtigung wird versendet.

## Nicht-funktionale Ziele (P11.1)

- Seitenaufbau < 3 s, Suche < 2 s, PDF < 10 s (bei 10–40 gleichzeitigen Nutzern).
- Globales Rate-Limit aktiv; Security-Header (Helmet) gesetzt; Eingaben
  validiert/whitelisted.

## Modul „Arbeitsplan" – Phase 1 (Fundament)

Datenmodell der vier getrennten Kernobjekte (IH-Auftrag, Aufgabe, Rückmeldung,
Zeitbuchung), RBAC-Berechtigungen und die verbindlichen Integritätstests.

- **Integritätstests AT-31–36** (Objekttrennung, Pflichtenheft Kap. 8) sind als
  automatisierte Integrationstests gegen eine echte DB umgesetzt:
  `apps/api/test/arbeitsplan-integritaet.e2e-spec.ts`. Ausführen mit gesetzter
  `DATABASE_URL` und angewendeten Migrationen:
  `pnpm --filter @schichtbuch/api exec jest --config ./test/jest-e2e.json arbeitsplan`.
- **Zeitlogik (D09)**: 5-Minuten-Rundung + Überschneidungsprüfung – Unit-Tests
  `apps/api/src/arbeitsplan/zeit.util.spec.ts`.
- **RBAC (E6)**: neue Rolle „Arbeitsvorbereitung" + `arbeitsplan:*`-Berechtigungen;
  Administrator erhält automatisch alle (Seed/`syncBerechtigungen`).

## Modul „Arbeitsplan" – Phase 2 (Meine Aufgaben)

Aufgabenliste/-detail, Rückmeldung (D02/D03), Zeitbuchung (D09),
Tagesübersicht und In-App-Benachrichtigungen (D01).

- **Benachrichtigungen (D01)** + **Tagesübersicht**: automatisierte
  Integrationstests gegen eine echte DB:
  `apps/api/test/arbeitsplan-phase2.e2e-spec.ts` (Zuweisung benachrichtigt die
  zugeordneten Mitarbeiter, nicht den Ersteller; Übergabe benachrichtigt den
  neuen Hauptverantwortlichen; Gelesen-Markierung; Tagessumme). Ausführen wie
  die Integritätstests (`… jest --config ./test/jest-e2e.json arbeitsplan`).
- **Statuslogik (D02/D03)** – Pflichtfelder je Statusentscheidung
  (GESCHOBEN: Plantermin+Schicht; AN_FOLGESCHICHT: Schicht+Mitarbeiter +
  Übergabe der Hauptverantwortung; NICHT_MOEGLICH: Begründung). Eine Rückmeldung
  erzeugt nie automatisch eine Zeitbuchung (AT-35).
- **Frontend** – „Meine Aufgaben" (gruppiert Überfällig/Heute/Kommend/Erledigt),
  Aufgabendetail mit Rückmelde- und Zeitbuchungsdialog, Tagesübersicht und
  Benachrichtigungs-Glocke im Kopfbereich.

## Modul „Arbeitsplan" – Phase 3 (Planung, ohne SAP-Import-Connector)

Auftragsübersicht/-detail, Aufgabenerstellung/-zuweisung, Duplizieren (D07),
Rückmeldungsübersicht (E21) und Exporte (D08). Der dateibasierte SAP-Import
(E7, U01) ist bewusst noch nicht enthalten (folgt nach Mustern U01); IH-Aufträge
werden in dieser Phase manuell angelegt.

- **Integrationstests** `apps/api/test/arbeitsplan-phase3.e2e-spec.ts`:
  Auftragsübersicht mit Aufgabenzahlen und Suche, Konflikt-Filter (E14),
  Duplizieren (D07: neue Nummer, GEPLANT, ohne Rückmeldungen/Zeiten, SAP-Bezug
  vererbt), Rückmeldungsübersicht mit Statusfilter (E21).
- **Duplizieren (D07)** erzeugt eine neue ID + Aufgabennummer, Status GEPLANT,
  ohne Alt-Rückmeldungen/-Zeiten; der SAP-Auftrag (Pflicht-Bezug) wird vererbt.
- **Exporte (D08)**: XLSX (ExcelJS) und PDF (Chromium) für Planung,
  Rückmeldungen und Zeitbuchungen über `GET /arbeitsplan/export?typ=…&format=…`
  (Berechtigung `arbeitsplan:export`).
- **Frontend** – Auftragsübersicht (Filter/Pagination/Konfliktanzeige),
  Auftragsdetail mit Aufgabenerstellung, Duplizieren und Export, werksweite
  Rückmeldungsübersicht.

## Modul „Arbeitsplan" – Anhänge (U14) + Phase-4-Fundament

- **Anhänge an Aufgaben/Rückmeldungen (U14):** eigene Tabelle `arbeitsplan_anhaenge`
  mit DB-CHECK (genau ein Ziel – Aufgabe ODER Rückmeldung), MinIO-Speicher +
  Virenscan-Hook wiederverwendet. Tests `apps/api/test/arbeitsplan-anhaenge.e2e-spec.ts`:
  Upload/Liste, 404 bei unbekanntem Ziel, CHECK-Constraint, Löschrecht
  (Hochladender oder Planung). Frontend: Upload/Vorschau/Download je Aufgabe und
  je Rückmeldung.
- **Phase-4-Fundament (Wartung):** Datenmodell + Migration
  `arbeitsplan_wartung_fundament` für Anlagen (E3), Wartungsereignisse (E16),
  Wochenplan-Versionierung (E18), Vorlagen/Übergaben (E11), Import-Protokolle (E7)
  und persönliche Einstellungen (E5). Noch ohne Services/Import – das eigentliche
  WPL-Einlesen und die Übergabe-Erstellung folgen mit den Mustern U02/U04.

## Modul „Arbeitsplan" – SAP-Import (E7, U01)

Einlesen der SAP-„Dynamischen Listenausgabe" (pipe-/strichgetrenntes Textformat).

- **Parser** `apps/api/src/arbeitsplan/sap-import.parser.ts` (+ Unit-Tests
  `…parser.spec.ts`): verwertet nur echte Auftragszeilen (9-stellige Nummer),
  überspringt Kopf-/Trenn-/Summenzeilen, parst deutsche Datums-/Zahlenformate,
  extrahiert die 6-stellige EasyFlow-TAG aus dem Kurztext und erkennt den
  SAP-Abschluss über „TABG" (technisch abgeschlossen).
- **Import** `sap-import.service.ts`: Upsert über die SAP-Auftragsnummer;
  der lokale Langtext (langtextLokal/-quelle) wird NIE überschrieben (AP-IH-002);
  „TABG" setzt `sapAbgeschlossen` (E14-Sperre); jeder Lauf wird als
  Import-Protokoll festgehalten. Integrationstest `test/sap-import.e2e-spec.ts`
  (Neuanlage, TAG, Platz-Matching, Update ohne Langtext-Überschreibung, Protokoll).
- **Endpunkte**: `POST /arbeitsplan/import/sap` (Datei-Upload, Berechtigung
  `arbeitsplan:import:sap`), `GET /arbeitsplan/import/protokolle`.
- **Frontend**: „SAP-Import" in der Planung (Datei-Upload, Ergebnisanzeige
  neu/aktualisiert/Fehler/übersprungen, letzte Läufe).

- **Priorität & Zuordnung**: Die SAP-Priorität (P-Spalte: 1→Kritisch, 2→Hoch,
  3→Normal) wird am IH-Auftrag gespeichert (`sapPrioritaet`) und dient als
  Vorbelegung bei der Aufgabenanlage (dort weiterhin anpassbar). Der rohe
  verantwortliche Arbeitsplatz (VerArbPl) wird gespeichert und im Auftragsdetail
  angezeigt. Über die Tabelle **Arbeitsplatz-Zuordnung** (`sap_arbeitsplatz_zuordnungen`,
  E20/U09) werden Fachbereich und Gewerk automatisch zugeordnet (längstes
  passendes Präfix, z. B. deckt „TS-EL" alle „TS-EL-…" ab); die Tabelle füllt
  sich beim Import automatisch mit den vorkommenden Arbeitsplätzen und ist in der
  Planung pflegbar (inkl. manuellem Ergänzen von Codes). Als Startwerte sind die
  Disziplinen vorgeseedet: TS-EL→E-Technik, TS-ME→Mechanik, TS-FM→Infrastruktur,
  TS-AV→Arbeitsvorbereitung (als Gewerke; manuelle Änderungen bleiben erhalten).

Offen: WPL-Import (U02), zeitgesteuerter Import-Pfad (U12).

## Modul „Arbeitsplan" – Folge-Anpassungen (Nutzer-Feedback)

- **Aufgabendetail**: SAP-Kopftext (Langtext/Kurztext des IH-Auftrags) und
  EasyFlow-TAG werden angezeigt.
- **Korrekturen nach Abschluss**: Zeitbuchungen sind über „Korrigieren" (E15,
  neue Version, Altwert bleibt) änderbar; Rückmeldungstext/-begründung über eine
  Korrektur (`PATCH /arbeitsplan/rueckmeldungen/:id`, Autor oder Planung; Status
  bleibt). Test in `arbeitsplan-phase3.e2e`.
- **Rückmeldungen**: Status farblich als Badge hervorgehoben.
- **Duplizieren (D07)**: eigener Dialog – Zuständigkeit (Hauptverantwortlicher)
  und Umsetzungszeitpunkt (Plan-/Fälligkeitstermin) vor dem Kopieren wählbar.
- **Planungsübersicht**: Spalte „Techn. Platz" ergänzt (zusätzlich zum Kurztext).
- **Tagesübersicht**: zeigt die SAP-Auftragsnummer des zugehörigen IH-Auftrags
  mit Kopier-Button.
- **Schichtbucheintrag aus Rückmeldung**: Dialog erzeugt eine Störung,
  vorbelegt aus Aufgabe/IH-Auftrag/Rückmeldung (SAP-Nr./TAG/Beschreibung), vor
  dem Speichern editierbar (AP-MA-007; die Join-Historisierung folgt).
- **Meine Aufgaben**: Fälligkeits-Filter „Heute / Morgen / Nächste Woche / Alle".

Die vollständige Tabelle AT-37–65 (Entscheidungsprotokoll) wird mit den jeweiligen
Phasen ergänzt (U11).

## Durchgängiger Abnahme-Durchlauf

„3 Gewerke parallel → Einträge (mit SAP/TAG, Anhängen) → Suche/Filter →
Schichtbericht → Übergabe → unterschriftsfähiges PDF → revisionssichere
Historie prüfen → Rechteverwaltung prüfen." Ergebnis dokumentieren.
