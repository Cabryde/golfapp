import { NextRequest, NextResponse } from "next/server";
import type { TournamentApiResponse, TournamentEvent, TournamentStatus } from "@/types/tournaments";

type EspnScoreboardResponse = {
  events?: EspnEvent[];
};

type EspnEvent = {
  id?: string;
  name?: string;
  shortName?: string;
  date?: string;
  status?: {
    type?: {
      state?: string;
      description?: string;
      detail?: string;
    };
  };
  competitions?: Array<{
    venue?: {
      fullName?: string;
      address?: {
        city?: string;
        state?: string;
        country?: string;
      };
    };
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

type EspnStatusType = {
  state?: string;
  description?: string;
  detail?: string;
};

const ESPN_BASE_URL = "https://site.api.espn.com/apis/site/v2/sports/golf";
const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const NOMINATIM_REQUEST_GAP_MS = 1000;

const geocodeCache = new Map<string, { lat: number; lng: number }>();
let geocodeQueue: Promise<void> = Promise.resolve();
let lastGeocodeAt = 0;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function parseDateRange(week: string) {
  const start = new Date(`${week}T00:00:00Z`);
  if (Number.isNaN(start.getTime())) {
    return null;
  }

  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  return { start, end };
}

function toEspnDateRange(start: Date, end: Date) {
  const format = (date: Date) => {
    const y = date.getUTCFullYear();
    const m = `${date.getUTCMonth() + 1}`.padStart(2, "0");
    const d = `${date.getUTCDate()}`.padStart(2, "0");
    return `${y}${m}${d}`;
  };

  return `${format(start)}-${format(end)}`;
}

function formatDateLabel(dateInput?: string) {
  if (!dateInput) {
    return "Date TBD";
  }

  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    return "Date TBD";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(date);
}

function getStatus(statusType?: EspnStatusType): {
  status: TournamentStatus;
  label: string;
} {
  const state = statusType?.state?.toLowerCase();
  const label = statusType?.description ?? statusType?.detail ?? "Unknown";

  if (state === "pre") {
    return { status: "upcoming", label: "Upcoming" };
  }
  if (state === "in") {
    return { status: "in_progress", label: "In Progress" };
  }
  if (state === "post") {
    return { status: "completed", label: "Completed" };
  }
  return { status: "unknown", label };
}

function inRequestedWeek(eventDate: string | undefined, weekStart: Date, weekEnd: Date) {
  if (!eventDate) {
    return true;
  }

  const date = new Date(eventDate);
  if (Number.isNaN(date.getTime())) {
    return true;
  }

  return date >= weekStart && date <= weekEnd;
}

async function geocodeVenue(venueName: string) {
  const normalizedVenue = venueName.trim().toLowerCase();
  if (!normalizedVenue) {
    return null;
  }

  const cached = geocodeCache.get(normalizedVenue);
  if (cached) {
    return cached;
  }

  let result: { lat: number; lng: number } | null = null;

  geocodeQueue = geocodeQueue.then(async () => {
    const now = Date.now();
    const elapsed = now - lastGeocodeAt;
    if (elapsed < NOMINATIM_REQUEST_GAP_MS) {
      await sleep(NOMINATIM_REQUEST_GAP_MS - elapsed);
    }

    const params = new URLSearchParams({
      q: venueName,
      format: "jsonv2",
      limit: "1",
    });

    const response = await fetch(`${NOMINATIM_URL}?${params.toString()}`, {
      headers: {
        "User-Agent": "golf-dashboard-app/1.0 (contact: local-dev)",
        Accept: "application/json",
      },
      cache: "no-store",
    });
    lastGeocodeAt = Date.now();

    if (!response.ok) {
      return;
    }

    const payload = (await response.json()) as NominatimResult[];
    const firstHit = payload[0];
    if (!firstHit) {
      return;
    }

    const lat = Number(firstHit.lat);
    const lng = Number(firstHit.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return;
    }

    result = { lat, lng };
    geocodeCache.set(normalizedVenue, result);
  });

  await geocodeQueue;
  return result;
}

function getVenueName(event: EspnEvent) {
  const venue = event.competitions?.[0]?.venue;
  const fullName = venue?.fullName?.trim();
  if (fullName) {
    return fullName;
  }

  const city = venue?.address?.city?.trim();
  const state = venue?.address?.state?.trim();
  const country = venue?.address?.country?.trim();
  const fallback = [city, state, country].filter(Boolean).join(", ");
  return fallback || "Venue TBD";
}

function getDetailUrl(event: EspnEvent) {
  return event.links?.find((link) => link.rel?.includes("details"))?.href;
}

export async function GET(request: NextRequest) {
  const tourId = request.nextUrl.searchParams.get("tourId") ?? "pga";
  const week = request.nextUrl.searchParams.get("week");
  if (!week) {
    return NextResponse.json({ error: "Missing 'week' query parameter." }, { status: 400 });
  }

  const weekRange = parseDateRange(week);
  if (!weekRange) {
    return NextResponse.json({ error: "Invalid 'week'. Expected YYYY-MM-DD." }, { status: 400 });
  }

  const espnRange = toEspnDateRange(weekRange.start, weekRange.end);
  const scoreboardUrl = `${ESPN_BASE_URL}/${encodeURIComponent(tourId)}/scoreboard?dates=${espnRange}`;

  const espnResponse = await fetch(scoreboardUrl, {
    cache: "no-store",
  });

  if (!espnResponse.ok) {
    return NextResponse.json(
      { error: "Failed to fetch ESPN scoreboard data." },
      { status: espnResponse.status },
    );
  }

  const data = (await espnResponse.json()) as EspnScoreboardResponse;
  const espnEvents = data.events ?? [];

  const filtered = espnEvents.filter((event) =>
    inRequestedWeek(event.date, weekRange.start, weekRange.end),
  );

  const events: TournamentEvent[] = [];
  for (const event of filtered) {
    const venueName = getVenueName(event);
    const geocode = venueName === "Venue TBD" ? null : await geocodeVenue(venueName);
    const status = getStatus(event.status?.type);
    const name = event.shortName?.trim() || event.name?.trim() || "Unnamed Tournament";

    events.push({
      id: event.id ?? `${name}-${event.date ?? Math.random().toString(36).slice(2)}`,
      name,
      venueName,
      dateLabel: formatDateLabel(event.date),
      status: status.status,
      statusLabel: status.label,
      detailUrl: getDetailUrl(event),
      lat: geocode?.lat ?? null,
      lng: geocode?.lng ?? null,
    });
  }

  const body: TournamentApiResponse = {
    tourId,
    week,
    events,
  };

  return NextResponse.json(body);
}
