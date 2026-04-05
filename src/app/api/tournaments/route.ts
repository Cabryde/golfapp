import { NextRequest, NextResponse } from "next/server";
import type {
  TournamentApiResponse,
  TournamentCompetitor,
  TournamentEvent,
  TournamentStatus,
  TournamentVenueAddress,
} from "@/types/tournaments";
import { GOLF_TOURS, type GolfTourId } from "@/types/tournaments";

type EspnScoreboardResponse = {
  events?: EspnEvent[];
};

type EspnCompetitor = {
  athlete?: { displayName?: string };
  score?: string | { displayValue?: string; value?: number | string };
  status?: {
    thru?: number;
    position?: { id?: string | number; displayName?: string };
  };
  linescores?: Array<{ displayValue?: string; value?: string | number }>;
};

type EspnEvent = {
  id?: string;
  name?: string;
  shortName?: string;
  date?: string;
  endDate?: string;
  status?: {
    type?: {
      state?: string;
      name?: string;
      description?: string;
      detail?: string;
    };
  };
  competitions?: Array<{
    venue?: {
      fullName?: string;
      address?: TournamentVenueAddress;
    };
    competitors?: EspnCompetitor[];
    prizes?: Array<{ value?: string }>;
  }>;
  links?: Array<{
    rel?: string[];
    href?: string;
  }>;
};

type NominatimResult = {
  lat: string;
  lon: string;
};

type CoreEventResponse = {
  displayPurse?: string;
  purse?: string;
  venues?: Array<{ $ref?: string }>;
};

type CoreVenueResponse = {
  fullName?: string;
  address?: TournamentVenueAddress;
};

const ESPN_SITE_BASE = "https://site.api.espn.com/apis/site/v2/sports/golf";
const ESPN_CORE_BASE = "https://sports.core.api.espn.com/v2/sports/golf/leagues";
const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const NOMINATIM_REQUEST_GAP_MS = 1100;

function tournamentsLog(message: string, data?: Record<string, unknown>) {
  if (data !== undefined) {
    console.log("[tournaments]", message, data);
  } else {
    console.log("[tournaments]", message);
  }
}

const geocodeCache = new Map<string, { lat: number; lng: number }>();
let geocodeQueue: Promise<void> = Promise.resolve();
let lastGeocodeAt = 0;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const VALID_TOUR_IDS = new Set<string>(GOLF_TOURS.map((t) => t.id));

function normalizeWeekToMondayUTC(week: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(week);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (Number.isNaN(dt.getTime())) return null;
  const day = dt.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diff);
  dt.setUTCHours(0, 0, 0, 0);
  return dt;
}

function getSundayEndUTC(monday: Date): Date {
  const end = new Date(monday);
  end.setUTCDate(end.getUTCDate() + 6);
  end.setUTCHours(23, 59, 59, 999);
  return end;
}

function espnDateYYYYMMDD(d: Date): string {
  const y = d.getUTCFullYear();
  const m = `${d.getUTCMonth() + 1}`.padStart(2, "0");
  const day = `${d.getUTCDate()}`.padStart(2, "0");
  return `${y}${m}${day}`;
}

function midWeekDateFromMonday(monday: Date): string {
  const mid = new Date(monday);
  mid.setUTCDate(mid.getUTCDate() + 3);
  return espnDateYYYYMMDD(mid);
}

function inRequestedWeek(
  eventDate: string | undefined,
  weekStart: Date,
  weekEnd: Date,
): boolean {
  if (!eventDate) return true;
  const date = new Date(eventDate);
  if (Number.isNaN(date.getTime())) return true;
  return date >= weekStart && date <= weekEnd;
}

function formatDateRangeLabel(startIso?: string, endIso?: string | null): string {
  if (!startIso) return "Date TBD";
  const startDate = new Date(startIso);
  if (Number.isNaN(startDate.getTime())) return "Date TBD";
  const opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
  if (!endIso) {
    return startDate.toLocaleDateString("en-US", opts);
  }
  const endDate = new Date(endIso);
  if (Number.isNaN(endDate.getTime())) {
    return startDate.toLocaleDateString("en-US", opts);
  }
  if (startDate.getTime() === endDate.getTime()) {
    return startDate.toLocaleDateString("en-US", opts);
  }
  const sameMonth =
    startDate.getMonth() === endDate.getMonth() &&
    startDate.getFullYear() === endDate.getFullYear();
  if (sameMonth) {
    return `${startDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${endDate.getDate()}`;
  }
  return `${startDate.toLocaleDateString("en-US", opts)} – ${endDate.toLocaleDateString("en-US", opts)}`;
}

function getStatusFromEspn(statusType?: {
  state?: string;
  name?: string;
  description?: string;
  detail?: string;
}): { status: TournamentStatus; label: string; statusTypeName?: string } {
  const name = statusType?.name ?? "";
  if (name === "STATUS_IN_PROGRESS") {
    return { status: "in_progress", label: "● LIVE", statusTypeName: name };
  }
  if (name === "STATUS_FINAL") {
    return { status: "completed", label: "✓ Final", statusTypeName: name };
  }
  if (name === "STATUS_SCHEDULED") {
    return { status: "upcoming", label: statusType?.detail ?? "Upcoming", statusTypeName: name };
  }

  const state = statusType?.state?.toLowerCase();
  const label = statusType?.description ?? statusType?.detail ?? "Unknown";
  if (state === "pre") {
    return { status: "upcoming", label, statusTypeName: name || undefined };
  }
  if (state === "in") {
    return { status: "in_progress", label, statusTypeName: name || undefined };
  }
  if (state === "post") {
    return { status: "completed", label, statusTypeName: name || undefined };
  }
  return { status: "unknown", label, statusTypeName: name || undefined };
}

function parseScoreValue(raw: EspnCompetitor["score"]): number | null {
  if (raw == null) return null;
  if (typeof raw === "string") {
    const n = parseFloat(raw);
    return Number.isNaN(n) ? null : n;
  }
  if (typeof raw.value === "number") return raw.value;
  if (typeof raw.value === "string") {
    const n = parseFloat(raw.value);
    return Number.isNaN(n) ? null : n;
  }
  return null;
}

function scoreDisplayFromRaw(raw: EspnCompetitor["score"]): string | null {
  if (raw == null) return null;
  if (typeof raw === "string") {
    const n = parseFloat(raw);
    if (Number.isNaN(n)) return raw;
    if (n === 0) return "E";
    return n < 0 ? String(n) : `+${n}`;
  }
  const dv = raw.displayValue;
  if (dv != null && dv !== "") return dv;
  const v = raw.value;
  if (v === undefined || v === null) return null;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  if (Number.isNaN(n)) return String(v);
  if (n === 0) return "E";
  return n < 0 ? String(n) : `+${n}`;
}

function mapCompetitors(raw: EspnCompetitor[] | undefined): TournamentCompetitor[] {
  if (!raw?.length) return [];
  return raw.map((c) => {
    const displayName = c.athlete?.displayName?.trim() || "Player";
    const linescores = (c.linescores ?? []).map((ls) => ({
      displayValue: String(ls.displayValue ?? ls.value ?? "—"),
    }));
    return {
      displayName,
      scoreValue: parseScoreValue(c.score),
      scoreDisplay: scoreDisplayFromRaw(c.score),
      positionDisplay: c.status?.position?.displayName ?? null,
      positionId: c.status?.position?.id ?? null,
      thru: c.status?.thru ?? null,
      linescores,
    };
  });
}

async function geocodeQuery(query: string): Promise<{ lat: number; lng: number } | null> {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return null;

  const cached = geocodeCache.get(normalized);
  if (cached) return cached;

  let result: { lat: number; lng: number } | null = null;

  geocodeQueue = geocodeQueue.then(async () => {
    const now = Date.now();
    const elapsed = now - lastGeocodeAt;
    if (elapsed < NOMINATIM_REQUEST_GAP_MS) {
      await sleep(NOMINATIM_REQUEST_GAP_MS - elapsed);
    }

    const params = new URLSearchParams({
      q: query,
      format: "jsonv2",
      limit: "1",
    });

    const nominatimUrl = `${NOMINATIM_URL}?${params.toString()}`;
    tournamentsLog("fetch geocode", { query, url: nominatimUrl });

    const response = await fetch(nominatimUrl, {
      headers: {
        "User-Agent": "golf-dashboard-app/1.0 (contact: local-dev)",
        Accept: "application/json",
      },
      cache: "no-store",
    });
    lastGeocodeAt = Date.now();

    if (!response.ok) {
      tournamentsLog("geocode response error", { query, status: response.status });
      return;
    }

    const payload = (await response.json()) as NominatimResult[];
    const firstHit = payload[0];
    if (!firstHit) {
      tournamentsLog("geocode no results", { query, resultCount: payload.length });
      return;
    }

    const lat = Number(firstHit.lat);
    const lng = Number(firstHit.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return;
    }

    result = { lat, lng };
    geocodeCache.set(normalized, result);
    tournamentsLog("geocode ok", { query, lat, lng });
  });

  await geocodeQueue;
  return result;
}

async function fetchScoreboardEvents(tourId: string, datesParam: string): Promise<EspnEvent[]> {
  const scoreboardUrl = `${ESPN_SITE_BASE}/${encodeURIComponent(tourId)}/scoreboard?dates=${datesParam}`;
  tournamentsLog("fetch ESPN scoreboard", { tourId, scoreboardUrl });
  const res = await fetch(scoreboardUrl, { cache: "no-store" });
  if (!res.ok) {
    tournamentsLog("ESPN response error", { tourId, status: res.status });
    return [];
  }
  const data = (await res.json()) as EspnScoreboardResponse;
  return data.events ?? [];
}

async function fetchCoreVenueAndPurse(
  tourId: string,
  eventId: string,
): Promise<{ venue: CoreVenueResponse | null; purse: string | null }> {
  try {
    const url = `${ESPN_CORE_BASE}/${encodeURIComponent(tourId)}/events/${encodeURIComponent(eventId)}?lang=en`;
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) return { venue: null, purse: null };
    const d = (await r.json()) as CoreEventResponse;
    const purse = d.displayPurse ?? d.purse ?? null;
    const venueRef = d.venues?.[0]?.["$ref"];
    if (!venueRef) return { venue: null, purse };
    const vr = await fetch(venueRef.replace(/^http:\/\//, "https://"), { cache: "no-store" });
    if (!vr.ok) return { venue: null, purse };
    const venue = (await vr.json()) as CoreVenueResponse;
    return { venue, purse };
  } catch {
    return { venue: null, purse: null };
  }
}

function getVenueFromScoreboard(event: EspnEvent): {
  fullName: string;
  address: TournamentVenueAddress | null;
} {
  const venue = event.competitions?.[0]?.venue;
  const fullName = venue?.fullName?.trim() || "";
  const addr = venue?.address;
  if (fullName) {
    return {
      fullName,
      address: addr?.city || addr?.state || addr?.country ? (addr as TournamentVenueAddress) : null,
    };
  }
  const city = addr?.city?.trim();
  const state = addr?.state?.trim();
  const country = addr?.country?.trim();
  const fallback = [city, state, country].filter(Boolean).join(", ");
  return { fullName: fallback || "Venue TBD", address: addr ?? null };
}

function buildGeocodeQuery(
  coreVenue: CoreVenueResponse | null,
  scoreboardVenue: { fullName: string; address: TournamentVenueAddress | null },
  tournamentName: string,
): string | null {
  const addr = coreVenue?.address ?? scoreboardVenue.address;
  if (addr?.city) {
    const q = [addr.city, addr.state || addr.country].filter(Boolean).join(", ");
    if (q.trim()) return q.trim();
  }
  if (scoreboardVenue.fullName && scoreboardVenue.fullName !== "Venue TBD") {
    return scoreboardVenue.fullName.trim();
  }
  if (tournamentName.trim() && tournamentName !== "Unnamed Tournament") {
    return `${tournamentName.trim()} golf`;
  }
  return null;
}

function mergeVenueDisplay(
  core: CoreVenueResponse | null,
  scoreboard: { fullName: string; address: TournamentVenueAddress | null },
): { venueName: string; venueFullName: string; venueAddress: TournamentVenueAddress | null } {
  const full = core?.fullName?.trim() || scoreboard.fullName;
  const addr = core?.address ?? scoreboard.address;
  return {
    venueName: full,
    venueFullName: full,
    venueAddress: addr?.city || addr?.state || addr?.country ? addr : null,
  };
}

function getDetailUrl(event: EspnEvent) {
  return event.links?.find((link) => link.rel?.includes("details"))?.href;
}

function getTournamentName(event: EspnEvent) {
  return event.shortName?.trim() || event.name?.trim() || "Unnamed Tournament";
}

function getShortName(event: EspnEvent) {
  return event.shortName?.trim() || event.name?.trim() || "Event";
}

export async function GET(request: NextRequest) {
  const tourParam = request.nextUrl.searchParams.get("tourId") ?? "all";
  const week = request.nextUrl.searchParams.get("week");
  if (!week) {
    return NextResponse.json({ error: "Missing 'week' query parameter." }, { status: 400 });
  }

  const monday = normalizeWeekToMondayUTC(week);
  if (!monday) {
    return NextResponse.json({ error: "Invalid 'week'. Expected YYYY-MM-DD." }, { status: 400 });
  }

  const weekEnd = getSundayEndUTC(monday);
  const datesParam = midWeekDateFromMonday(monday);

  const toursToFetch: GolfTourId[] =
    tourParam === "all"
      ? [...GOLF_TOURS.map((t) => t.id)]
      : VALID_TOUR_IDS.has(tourParam)
        ? [tourParam as GolfTourId]
        : [];

  if (toursToFetch.length === 0) {
    return NextResponse.json(
      { error: `Invalid tourId. Use all or one of: ${[...VALID_TOUR_IDS].join(", ")}` },
      { status: 400 },
    );
  }

  const rawByTour = await Promise.all(
    toursToFetch.map(async (tid) => {
      const events = await fetchScoreboardEvents(tid, datesParam);
      return events.map((e) => ({ event: e, tourId: tid }));
    }),
  );

  const flat = rawByTour.flat();
  const seen = new Set<string>();
  const merged: Array<{ event: EspnEvent; tourId: string }> = [];
  for (const row of flat) {
    const eid = row.event.id ?? "";
    const key = `${row.tourId}:${eid}`;
    if (eid && seen.has(key)) continue;
    if (eid) seen.add(key);
    if (!inRequestedWeek(row.event.date, monday, weekEnd)) continue;
    merged.push(row);
  }

  tournamentsLog("merged events", { count: merged.length, datesParam });

  const events: TournamentEvent[] = [];

  for (const { event, tourId } of merged) {
    const eventId = event.id;
    if (!eventId) continue;

    const name = getTournamentName(event);
    const shortName = getShortName(event);
    const scoreboardVenue = getVenueFromScoreboard(event);
    const { venue: coreVenue, purse: corePurse } = await fetchCoreVenueAndPurse(tourId, eventId);
    const { venueName, venueFullName, venueAddress } = mergeVenueDisplay(coreVenue, scoreboardVenue);

    const prizeFallback = event.competitions?.[0]?.prizes?.[0]?.value;
    const purse = corePurse ?? prizeFallback ?? null;

    const geoQ = buildGeocodeQuery(coreVenue, scoreboardVenue, name);
    const geocode = geoQ ? await geocodeQuery(geoQ) : null;

    const st = getStatusFromEspn(event.status?.type);
    const competitors = mapCompetitors(event.competitions?.[0]?.competitors);
    const endDate = event.endDate ?? null;

    events.push({
      id: `${tourId}:${eventId}`,
      tourId,
      name,
      shortName,
      venueName,
      venueFullName,
      venueAddress,
      date: event.date ?? null,
      endDate,
      dateLabel: formatDateRangeLabel(event.date, endDate),
      status: st.status,
      statusLabel: st.label,
      statusTypeName: st.statusTypeName,
      detailUrl: getDetailUrl(event),
      lat: geocode?.lat ?? null,
      lng: geocode?.lng ?? null,
      purse,
      competitors,
    });
  }

  const body: TournamentApiResponse = {
    tourId: tourParam,
    week,
    events,
  };

  tournamentsLog("response", {
    tourId: tourParam,
    week,
    eventCount: events.length,
  });

  return NextResponse.json(body);
}
