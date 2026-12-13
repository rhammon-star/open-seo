import { LOCATION_OPTIONS } from "@/shared/keyword-locations";
import type { SearchOverview } from "@/types/schemas/searchOverview";

// Google Search Console returns ISO 3166-1 alpha-3 lowercase codes (e.g. "bra").
const ALPHA3_TO_ALPHA2: Record<string, string> = {
  arg: "AR",
  aus: "AU",
  aut: "AT",
  bel: "BE",
  bol: "BO",
  bra: "BR",
  can: "CA",
  che: "CH",
  chl: "CL",
  chn: "CN",
  col: "CO",
  cri: "CR",
  deu: "DE",
  dnk: "DK",
  ecu: "EC",
  esp: "ES",
  fra: "FR",
  gbr: "GB",
  ind: "IN",
  irl: "IE",
  ita: "IT",
  jpn: "JP",
  kor: "KR",
  mex: "MX",
  nld: "NL",
  nor: "NO",
  nzl: "NZ",
  pan: "PA",
  per: "PE",
  pol: "PL",
  prt: "PT",
  pry: "PY",
  rus: "RU",
  swe: "SE",
  ury: "UY",
  usa: "US",
  ven: "VE",
  zaf: "ZA",
};

const LOCATION_BY_CODE = new Map(
  LOCATION_OPTIONS.map((option) => [option.code, option]),
);

const regionNames =
  typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function"
    ? new Intl.DisplayNames(["pt-BR"], { type: "region" })
    : null;

function toFlagEmoji(alpha2: string): string {
  const upper = alpha2.toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return "";
  const base = 0x1f1e6 - 65;
  return String.fromCodePoint(
    upper.charCodeAt(0) + base,
    upper.charCodeAt(1) + base,
  );
}

export function formatRegion(code: string): {
  code: string;
  name: string;
  flag: string;
} {
  const clean = code.trim().toLowerCase();
  const alpha2 =
    clean.length === 2
      ? clean.toUpperCase()
      : (ALPHA3_TO_ALPHA2[clean] ?? null);
  if (!alpha2) {
    return { code: code.toUpperCase(), name: code.toUpperCase(), flag: "" };
  }
  const normalized = alpha2 === "UK" ? "GB" : alpha2;
  let name = normalized;
  try {
    name = regionNames?.of(normalized) ?? normalized;
  } catch {
    name = normalized;
  }
  return { code: alpha2, name, flag: toFlagEmoji(normalized) };
}

export function formatMarketLocation(locationCode: number) {
  const option = LOCATION_BY_CODE.get(locationCode);
  if (!option) {
    return {
      code: String(locationCode),
      name: `Mercado ${locationCode}`,
      flag: "",
    };
  }
  const region = formatRegion(
    option.shortLabel === "UK" ? "GB" : option.shortLabel,
  );
  return { ...region, code: option.shortLabel };
}

export function weightedAveragePosition(countries: SearchOverview["countries"]) {
  let impressions = 0;
  let weighted = 0;
  for (const row of countries) {
    if (row.averagePosition === null || row.impressions <= 0) continue;
    impressions += row.impressions;
    weighted += row.averagePosition * row.impressions;
  }
  if (impressions <= 0) return null;
  return Math.round((weighted / impressions) * 10) / 10;
}
