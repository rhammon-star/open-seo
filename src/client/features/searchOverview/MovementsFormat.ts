import { z } from "zod";
import { buildCsv, type CsvValue } from "@/client/lib/csv";
import { parseDbTimestamp } from "@/client/lib/db-timestamp";
import { LOCATIONS } from "@/client/features/keywords/locations";
import { formatLocationLabel } from "@/shared/keyword-locations";
import type { RankingMovementKind } from "@/server/features/rankingDigest/services/rankingMovementsModel";
import type { RankTrackingConfig } from "@/types/schemas/rank-tracking";
import type {
  MovementUrlGroupView,
  MovementsDevice,
  MovementsPeriod,
  MovementsTab,
  RankingSubscriptionView,
} from "./MovementsModel";

export interface MovementsLinkTarget {
  scrollToSection: boolean;
  openPreferences: boolean;
  period?: MovementsPeriod;
  device?: MovementsDevice;
  tab?: MovementsTab;
  configId?: string;
  search?: string;
}

export interface SubscriptionStatusSummary {
  tone: "active" | "inactive" | "unverified";
  label: string;
  detail: string;
}

const WEEKDAY_SHORT: Record<number, string> = {
  1: "seg.",
  2: "ter.",
  3: "qua.",
  4: "qui.",
  5: "sex.",
  6: "sáb.",
  7: "dom.",
};

const MOVEMENT_KIND_LABEL: Record<RankingMovementKind, string> = {
  improved: "Subiu",
  declined: "Caiu",
  entered: "Entrou no alcance",
  left: "Saiu do alcance",
  urlChanged: "Troca de URL",
  unchanged: "Sem alteração",
  firstObservation: "Primeira observação",
};

const PERIOD_ALIASES: Record<string, MovementsPeriod> = {
  daily: "daily",
  diario: "daily",
  weekly: "weekly",
  semanal: "weekly",
};

const DEVICE_ALIASES: Record<string, MovementsDevice> = {
  desktop: "desktop",
  mobile: "mobile",
  celular: "mobile",
};

const TAB_ALIASES: Record<string, MovementsTab> = {
  improved: "improved",
  subiram: "improved",
  declined: "declined",
  cairam: "declined",
  entered: "entered",
  entraram: "entered",
  left: "left",
  sairam: "left",
  urlchanged: "urlChanged",
  trocas: "urlChanged",
};

const configIdParamSchema = z.string().trim().min(1).max(100);
const searchParamSchema = z.string().trim().min(1).max(200);

export function formatSignedDelta(delta: number | null): string {
  if (delta === null) return "—";
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return `−${Math.abs(delta)}`;
  return "0";
}

export function formatPosition(position: number | null): string {
  return position === null ? "Fora do alcance" : `${position}º`;
}

export function formatRunDate(timestamp: string): string {
  const date = parseDbTimestamp(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp;
  return date.toLocaleDateString("pt-BR");
}

export function formatRunDateTime(timestamp: string): string {
  const date = parseDbTimestamp(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp;
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatConfigMarketLabel(
  config: Pick<
    RankTrackingConfig,
    "domain" | "locationName" | "locationCode" | "languageCode"
  >,
  includeDomain: boolean,
): string {
  const market = config.locationName
    ? formatLocationLabel(config.locationName, 2)
    : (LOCATIONS[config.locationCode] ?? `Mercado ${config.locationCode}`);
  const marketWithLang = `${market} (${config.languageCode.toUpperCase()})`;
  return includeDomain
    ? `${marketWithLang} · ${config.domain}`
    : marketWithLang;
}

export function describeSubscriptionStatus(
  subscription: RankingSubscriptionView,
): SubscriptionStatusSummary {
  const { emailVerified, preferences } = subscription;
  if (!emailVerified && !preferences.enabled) {
    return {
      tone: "unverified",
      label: "E-mail não verificado",
      detail: "Verifique o e-mail da conta para ativar o resumo.",
    };
  }
  if (!preferences.enabled) {
    return {
      tone: "inactive",
      label: "Alertas desativados",
      detail: "Ative para receber mudanças por e-mail.",
    };
  }
  const hour = `${String(preferences.sendHour).padStart(2, "0")}:00`;
  const schedule =
    preferences.frequency === "daily"
      ? `Diário às ${hour}`
      : `Semanal (${WEEKDAY_SHORT[preferences.weeklyDay] ?? "seg."} às ${hour})`;
  const threshold =
    preferences.minPositionChange === 1
      ? "≥ 1 posição"
      : `≥ ${preferences.minPositionChange} posições`;
  return {
    tone: "active",
    label: `Alertas ativos · ${schedule}`,
    detail: `${threshold} · ${preferences.timezone}`,
  };
}

export function parseMovementsLink(
  hash: string,
  search: string,
): MovementsLinkTarget | null {
  const cleanHash = hash.replace(/^#/, "");
  const [hashAnchorRaw, hashQueryRaw = ""] = cleanHash.split("?");
  const hashAnchor = (hashAnchorRaw ?? "").toLowerCase();
  const searchParams = new URLSearchParams(search);
  const hashParams = new URLSearchParams(hashQueryRaw);

  const isMovementsAnchor =
    hashAnchor === "movimentos" || hashAnchor === "movimentos-preferencias";
  const isMovementsSearch =
    searchParams.get("secao")?.toLowerCase() === "movimentos";

  if (!isMovementsAnchor && !isMovementsSearch) return null;

  const getParam = (...keys: string[]) => {
    for (const key of keys) {
      const value = hashParams.get(key) ?? searchParams.get(key);
      if (value !== null) return value;
    }
    return undefined;
  };

  const periodRaw = getParam("periodo", "period")?.toLowerCase();
  const deviceRaw = getParam("dispositivo", "device")?.toLowerCase();
  const tabRaw = getParam("aba", "tab")?.toLowerCase();
  const configIdParsed = configIdParamSchema.safeParse(
    getParam("configId", "mercado"),
  );
  const searchParsed = searchParamSchema.safeParse(
    getParam("busca", "keyword"),
  );
  const prefsFlag = getParam("preferencias", "preferences")?.toLowerCase();

  return {
    scrollToSection: true,
    openPreferences:
      hashAnchor === "movimentos-preferencias" ||
      prefsFlag === "1" ||
      prefsFlag === "true",
    period: periodRaw ? PERIOD_ALIASES[periodRaw] : undefined,
    device: deviceRaw ? DEVICE_ALIASES[deviceRaw] : undefined,
    tab: tabRaw ? TAB_ALIASES[tabRaw] : undefined,
    configId: configIdParsed.success ? configIdParsed.data : undefined,
    search: searchParsed.success ? searchParsed.data : undefined,
  };
}

function transitionCsvLabel(entered: boolean, left: boolean): string {
  if (entered) return "Entrou";
  if (left) return "Saiu";
  return "";
}

export function buildMovementsCsv(
  groups: MovementUrlGroupView[],
  context: {
    period: MovementsPeriod;
    device: MovementsDevice;
    marketLabel: string;
    previousRunAt: string;
    currentRunAt: string;
  },
): string {
  const headers = [
    "URL",
    "URL anterior",
    "Consulta",
    "Movimento",
    "Posição anterior",
    "Posição atual",
    "Saldo",
    "Transição Top 3",
    "Transição Top 10",
    "Período",
    "Dispositivo",
    "Mercado",
    "Coleta anterior",
    "Coleta atual",
    "Origem",
  ];

  const periodLabel = context.period === "daily" ? "Diário" : "Semanal";
  const deviceLabel = context.device === "desktop" ? "Desktop" : "Celular";
  const previousDate = formatRunDate(context.previousRunAt);
  const currentDate = formatRunDate(context.currentRunAt);

  const rows: CsvValue[][] = [];
  for (const group of groups) {
    for (const movement of group.movements) {
      rows.push([
        group.url ?? "(sem URL)",
        movement.kind === "urlChanged" ? (movement.previousUrl ?? "") : "",
        movement.keyword,
        MOVEMENT_KIND_LABEL[movement.kind],
        movement.previousPosition ?? "Fora do alcance",
        movement.currentPosition ?? "Fora do alcance",
        movement.delta ?? "",
        transitionCsvLabel(
          movement.transitions.enteredTop3,
          movement.transitions.leftTop3,
        ),
        transitionCsvLabel(
          movement.transitions.enteredTop10,
          movement.transitions.leftTop10,
        ),
        periodLabel,
        deviceLabel,
        context.marketLabel,
        previousDate,
        currentDate,
        "Posição monitorada (Rank tracking)",
      ]);
    }
  }

  return buildCsv(headers, rows);
}
