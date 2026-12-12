import {
  AUFGABE_STATUS_LABELS,
  AufgabeStatus,
  PRIORITAET_LABELS,
  Prioritaet,
} from "@schichtbuch/shared";
import { Badge } from "@/components/ui/badge";
import type { BadgeProps } from "@/components/ui/badge";

const STATUS_VARIANT: Record<AufgabeStatus, BadgeProps["variant"]> = {
  [AufgabeStatus.GEPLANT]: "default",
  [AufgabeStatus.GESCHOBEN]: "secondary",
  [AufgabeStatus.AN_FOLGESCHICHT]: "secondary",
  [AufgabeStatus.NICHT_ERLEDIGT]: "warning",
  [AufgabeStatus.NICHT_MOEGLICH]: "destructive",
  [AufgabeStatus.ERLEDIGT]: "success",
  [AufgabeStatus.STORNIERT]: "outline",
};

const PRIORITAET_VARIANT: Record<Prioritaet, BadgeProps["variant"]> = {
  [Prioritaet.NIEDRIG]: "secondary",
  [Prioritaet.NORMAL]: "outline",
  [Prioritaet.HOCH]: "warning",
  [Prioritaet.KRITISCH]: "destructive",
};

export function AufgabeStatusBadge({ status }: { status: AufgabeStatus }) {
  return <Badge variant={STATUS_VARIANT[status]}>{AUFGABE_STATUS_LABELS[status]}</Badge>;
}

export function AufgabePrioritaetBadge({ prioritaet }: { prioritaet: Prioritaet }) {
  return <Badge variant={PRIORITAET_VARIANT[prioritaet]}>{PRIORITAET_LABELS[prioritaet]}</Badge>;
}
