import type { PermissionKey } from "./permissions";

/**
 * Systemrollen (Startwerte, siehe Seed). Meister und Schichtleiter sind bewusst
 * getrennt: Meister erstellen Arbeitsanweisungen, Schichtleiter lesen/quittieren
 * sie (wie die Instandhalter, je nach Gewerk). Zusätzliche Rollen können über die
 * Rollenverwaltung angelegt werden – Rollen sind daher generell frei (String),
 * dieses Enum bildet nur die vordefinierten Systemrollen ab.
 */
export enum Rolle {
  ADMINISTRATOR = "Administrator",
  MEISTER = "Meister",
  SCHICHTLEITER = "Schichtleiter",
  INSTANDHALTER = "Instandhalter",
  /** Arbeitsvorbereitung (Modul „Arbeitsplan", Entscheidung E6). */
  ARBEITSVORBEREITUNG = "Arbeitsvorbereitung",
  LESEBERECHTIGTE = "Leseberechtigte",
}

export const ROLLEN = [
  Rolle.ADMINISTRATOR,
  Rolle.MEISTER,
  Rolle.SCHICHTLEITER,
  Rolle.INSTANDHALTER,
  Rolle.ARBEITSVORBEREITUNG,
  Rolle.LESEBERECHTIGTE,
] as const;

export interface AuthenticatedUser {
  id: string;
  /** Anmeldename (eindeutig). */
  username: string;
  email: string;
  name: string;
  /** Rollennamen (Systemrollen oder frei angelegte Rollen). */
  rollen: string[];
  permissions: PermissionKey[];
  gewerkeSichtbarkeit: string[];
}

export interface LoginRequest {
  /** Anmeldung per Benutzername (nicht E-Mail). */
  username: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  user: AuthenticatedUser;
}

/** Selbstverwaltung: eigene Stammdaten ändern (eingeloggter Nutzer). */
export interface UpdateProfileRequest {
  username: string;
  name: string;
  email: string;
}

/** Selbstverwaltung: eigenes Passwort ändern (aktuelles Passwort erforderlich). */
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}
