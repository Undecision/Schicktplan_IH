import { createBrowserRouter } from "react-router-dom";
import { AppShell } from "@/components/layout/app-shell";
import { DashboardPage } from "@/pages/dashboard-page";
import { SchichtbuchPage } from "@/pages/schichtbuch-page";
import { EintragDetailPage } from "@/features/eintraege/eintrag-detail-page";
import { AnweisungenPage } from "@/features/anweisungen/anweisungen-page";
import { UebergabePage } from "@/pages/uebergabe-page";
import { UebergabeDetailPage } from "@/pages/uebergabe-detail-page";
import { BerichtePage } from "@/pages/berichte-page";
import { BerichtDetailPage } from "@/pages/bericht-detail-page";
import { AdminPage } from "@/pages/admin-page";
import { MeineAufgabenPage } from "@/features/arbeitsplan/meine-aufgaben-page";
import { AufgabeDetailPage } from "@/features/arbeitsplan/aufgabe-detail-page";
import { TagesuebersichtPage } from "@/features/arbeitsplan/tagesuebersicht-page";
import { AuftragsuebersichtPage } from "@/features/arbeitsplan/auftragsuebersicht-page";
import { AuftragDetailPage } from "@/features/arbeitsplan/auftrag-detail-page";
import { RueckmeldungsuebersichtPage } from "@/features/arbeitsplan/rueckmeldungsuebersicht-page";
import { WartungPage } from "@/features/arbeitsplan/wartung-page";
import { WartungDetailPage } from "@/features/arbeitsplan/wartung-detail-page";
import { AnlagenPage } from "@/features/arbeitsplan/anlagen-page";
import { VorlagenPage } from "@/features/arbeitsplan/vorlagen-page";
import { LoginPage } from "@/features/auth/login-page";
import { ProfilePage } from "@/features/auth/profile-page";
import { RequireAuth, RequirePermissionRoute } from "@/features/auth/protected-route";

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  {
    path: "/",
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      {
        index: true,
        element: <DashboardPage />,
        handle: { title: "Dashboard", subtitle: "Überblick über die aktuelle Schicht" },
      },
      {
        path: "schichtbuch",
        element: <SchichtbuchPage />,
        handle: { title: "Schichtbuch", subtitle: "Einträge der Instandhaltung" },
      },
      {
        path: "schichtbuch/:id",
        element: <EintragDetailPage />,
        handle: { title: "Schichtbucheintrag", subtitle: "Detailansicht" },
      },
      {
        path: "profil",
        element: <ProfilePage />,
        handle: { title: "Mein Konto", subtitle: "Eigene Daten und Passwort verwalten" },
      },
      {
        path: "anweisungen",
        element: (
          <RequirePermissionRoute anyOf={["anweisungen:read", "anweisungen:manage"]}>
            <AnweisungenPage />
          </RequirePermissionRoute>
        ),
        handle: { title: "Arbeitsanweisungen", subtitle: "Hinweise der Meister an das Team" },
      },
      {
        path: "uebergabe",
        element: (
          <RequirePermissionRoute permission="uebergaben:manage">
            <UebergabePage />
          </RequirePermissionRoute>
        ),
        handle: { title: "Schichtübergabe", subtitle: "Übergabe an die nächste Schicht" },
      },
      {
        path: "uebergabe/:id",
        element: (
          <RequirePermissionRoute permission="uebergaben:manage">
            <UebergabeDetailPage />
          </RequirePermissionRoute>
        ),
        handle: { title: "Schichtübergabe", subtitle: "Detailansicht mit PDF-Export" },
      },
      {
        path: "berichte",
        element: (
          <RequirePermissionRoute permission="berichte:read">
            <BerichtePage />
          </RequirePermissionRoute>
        ),
        handle: { title: "Berichte", subtitle: "Schicht-, Tages- und Wochenberichte" },
      },
      {
        path: "berichte/:id",
        element: (
          <RequirePermissionRoute permission="berichte:read">
            <BerichtDetailPage />
          </RequirePermissionRoute>
        ),
        handle: { title: "Schichtbericht", subtitle: "Detailansicht" },
      },
      {
        path: "arbeitsplan/meine-aufgaben",
        element: (
          <RequirePermissionRoute permission="arbeitsplan:aufgaben:read:eigene">
            <MeineAufgabenPage />
          </RequirePermissionRoute>
        ),
        handle: { title: "Meine Aufgaben", subtitle: "Zugewiesene Arbeitsplan-Aufgaben" },
      },
      {
        path: "arbeitsplan/aufgaben/:id",
        element: (
          <RequirePermissionRoute permission="arbeitsplan:aufgaben:read:eigene">
            <AufgabeDetailPage />
          </RequirePermissionRoute>
        ),
        handle: { title: "Aufgabe", subtitle: "Detailansicht mit Rückmeldung & Zeitbuchung" },
      },
      {
        path: "arbeitsplan/tagesuebersicht",
        element: (
          <RequirePermissionRoute permission="arbeitsplan:aufgaben:read:eigene">
            <TagesuebersichtPage />
          </RequirePermissionRoute>
        ),
        handle: { title: "Tagesübersicht", subtitle: "Gebuchte Zeiten des Tages" },
      },
      {
        path: "arbeitsplan/planung",
        element: (
          <RequirePermissionRoute permission="arbeitsplan:planung:read">
            <AuftragsuebersichtPage />
          </RequirePermissionRoute>
        ),
        handle: { title: "Planung", subtitle: "IH-Aufträge und Aufgabenplanung" },
      },
      {
        path: "arbeitsplan/planung/:id",
        element: (
          <RequirePermissionRoute permission="arbeitsplan:planung:read">
            <AuftragDetailPage />
          </RequirePermissionRoute>
        ),
        handle: { title: "IH-Auftrag", subtitle: "Aufgaben, Zeiten und Export" },
      },
      {
        path: "arbeitsplan/rueckmeldungen",
        element: (
          <RequirePermissionRoute permission="arbeitsplan:planung:read">
            <RueckmeldungsuebersichtPage />
          </RequirePermissionRoute>
        ),
        handle: { title: "Rückmeldungen", subtitle: "Werksweite Rückmeldungsübersicht" },
      },
      {
        path: "arbeitsplan/wartung",
        element: (
          <RequirePermissionRoute
            anyOf={["arbeitsplan:planung:read", "arbeitsplan:aufgaben:read:eigene"]}
          >
            <WartungPage />
          </RequirePermissionRoute>
        ),
        handle: { title: "Wartung", subtitle: "Wochenplan und anstehende Wartungen" },
      },
      {
        path: "arbeitsplan/wartung/anlagen",
        element: (
          <RequirePermissionRoute permission="arbeitsplan:admin">
            <AnlagenPage />
          </RequirePermissionRoute>
        ),
        handle: { title: "Anlagen", subtitle: "Plätze und Verteiler für die Wartungsübergabe" },
      },
      {
        path: "arbeitsplan/wartung/vorlagen",
        element: (
          <RequirePermissionRoute permission="arbeitsplan:admin">
            <VorlagenPage />
          </RequirePermissionRoute>
        ),
        handle: {
          title: "Übergabe-Vorlagen",
          subtitle: "Versionierte Vorlagen für das Übergabeprotokoll",
        },
      },
      {
        path: "arbeitsplan/wartung/:id",
        element: (
          <RequirePermissionRoute
            anyOf={["arbeitsplan:planung:read", "arbeitsplan:aufgaben:read:eigene"]}
          >
            <WartungDetailPage />
          </RequirePermissionRoute>
        ),
        handle: { title: "Wartungsereignis", subtitle: "Aufgaben, Aufträge und Übergabe" },
      },
      {
        path: "admin",
        element: (
          <RequirePermissionRoute permission="admin:benutzer:manage">
            <AdminPage />
          </RequirePermissionRoute>
        ),
        handle: { title: "Admin", subtitle: "Benutzer- und Stammdatenverwaltung" },
      },
    ],
  },
]);
