"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { getGolfFavorites, toggleGolfFavorite } from "@/lib/golfFavorites";
import type { TournamentApiResponse, TournamentEvent } from "@/types/tournaments";
import { GOLF_TOURS } from "@/types/tournaments";
import { ScheduleModal } from "./golf/ScheduleModal";
import {
  formatWeekRange,
  getCurrentWeekMondayLocal,
  getMondayFromAnyLocalDateString,
  getSunday,
  isPastWeek,
  isSameWeekAsToday,
  jumpMonthLocal,
  localMondayDateFromParts,
  parseWeekParam,
  shiftWeekLocal,
} from "./golf/dateUtils";
import { cardElementId, TournamentCard } from "./golf/tournamentCard";

const TOUR_FILTER_IDS = ["all", ...GOLF_TOURS.map((t) => t.id)] as const;
type TourFilterId = (typeof TOUR_FILTER_IDS)[number];

function parseTourParam(value: string | null): TourFilterId {
  if (value && TOUR_FILTER_IDS.includes(value as TourFilterId)) {
    return value as TourFilterId;
  }
  return "all";
}

const TournamentMap = dynamic(() => import("@/app/map/Map"), {
  ssr: false,
  loading: () => (
    <section className="relative h-[240px] w-full animate-pulse border-b-2 border-[var(--golf-border)] bg-[var(--golf-card)] md:h-[360px]" />
  ),
});

export function GolfDashboardSkeleton() {
  return (
    <div className="golf-dashboard min-h-screen bg-[var(--golf-bg)] font-[family-name:var(--font-inter)] text-[var(--golf-white)]">
      <header className="sticky top-0 z-[1000] flex animate-pulse items-center justify-between border-b border-[var(--golf-border)] bg-[rgba(9,14,11,.95)] px-7 py-3.5 backdrop-blur-md" />
      <div className="h-12 animate-pulse bg-[var(--golf-card)]" />
      <section className="h-[240px] md:h-[360px] animate-pulse bg-[var(--golf-card2)]" />
      <main className="mx-auto max-w-[1440px] px-7 py-7">
        <div className="h-4 w-48 animate-pulse rounded bg-[var(--golf-border)]" />
      </main>
    </div>
  );
}

export function GolfDashboard() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const weekRaw = parseWeekParam(searchParams.get("week"));
  const week = weekRaw ? getMondayFromAnyLocalDateString(weekRaw) : getCurrentWeekMondayLocal();
  const tourFilter = parseTourParam(searchParams.get("tour") ?? searchParams.get("tourId"));

  const updateQuery = useCallback(
    (updates: { week?: string; tour?: TourFilterId }) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("week", updates.week ?? week);
      params.set("tour", updates.tour ?? tourFilter);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams, tourFilter, week],
  );

  const [events, setEvents] = useState<TournamentEvent[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [showFavsOnly, setShowFavsOnly] = useState(false);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpPanelYear, setJumpPanelYear] = useState(() => new Date().getFullYear());
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const loadIdRef = useRef(0);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setFavorites(getGolfFavorites());
  }, []);

  useEffect(() => {
    if (weekRaw && weekRaw !== week) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("week", week);
      params.set("tour", tourFilter);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    }
  }, [week, weekRaw, tourFilter, pathname, router, searchParams]);

  const mondayDate = useMemo(() => {
    const [y, m, d] = week.split("-").map(Number);
    return new Date(y, m - 1, d);
  }, [week]);
  const sundayDate = useMemo(() => getSunday(new Date(mondayDate)), [mondayDate]);
  const weekRangeLabel = useMemo(
    () => formatWeekRange(mondayDate, sundayDate),
    [mondayDate, sundayDate],
  );

  const filteredEvents = useMemo(() => {
    if (tourFilter === "all") return events;
    return events.filter((e) => e.tourId === tourFilter);
  }, [events, tourFilter]);

  const favoritesSet = useMemo(() => new Set(favorites), [favorites]);

  const mapEvents = filteredEvents;

  const visibleEvents = useMemo(() => {
    if (!showFavsOnly) return filteredEvents;
    return filteredEvents.filter((ev) =>
      ev.competitors.some((c) => favoritesSet.has(c.displayName)),
    );
  }, [filteredEvents, showFavsOnly, favoritesSet]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const out: Array<{
      name: string;
      event: TournamentEvent;
      pos: string;
      score: string;
    }> = [];
    for (const event of events) {
      for (const c of event.competitors) {
        if (c.displayName.toLowerCase().includes(q)) {
          const pos = c.positionDisplay ?? "—";
          const score = c.scoreDisplay ?? "—";
          out.push({ name: c.displayName, event, pos, score });
        }
      }
    }
    return out;
  }, [events, searchQuery]);

  const searchMatchCount = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return 0;
    return filteredEvents.reduce(
      (n, ev) => n + ev.competitors.filter((c) => c.displayName.toLowerCase().includes(q)).length,
      0,
    );
  }, [filteredEvents, searchQuery]);

  const loadWeek = useCallback(
    async (silent?: boolean) => {
      const id = ++loadIdRef.current;
      if (!silent) {
        setIsLoading(true);
        setError(null);
      }
      try {
        const response = await fetch(
          `/api/tournaments?week=${encodeURIComponent(week)}&tourId=all`,
          { cache: "no-store" },
        );
        if (!response.ok) {
          throw new Error("Could not load tournaments right now.");
        }
        const payload = (await response.json()) as TournamentApiResponse;
        if (id !== loadIdRef.current) return;
        setEvents(payload.events);
      } catch (e) {
        if (id !== loadIdRef.current) return;
        setEvents([]);
        setError(e instanceof Error ? e.message : "Unexpected error loading tournaments.");
      } finally {
        if (id === loadIdRef.current && !silent) {
          setIsLoading(false);
        }
      }
    },
    [week],
  );

  useEffect(() => {
    void loadWeek();
  }, [loadWeek]);

  const hasLive = useMemo(
    () => events.some((e) => e.status === "in_progress"),
    [events],
  );
  const isCurrentWeek = isSameWeekAsToday(week);

  useEffect(() => {
    if (!isCurrentWeek || !hasLive) {
      return;
    }
    const t = setInterval(() => {
      void loadWeek(true);
    }, 60_000);
    return () => clearInterval(t);
  }, [hasLive, isCurrentWeek, loadWeek]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("click", onDocClick);
    return () => document.removeEventListener("click", onDocClick);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        document.getElementById("golf-search-input")?.focus();
      }
      if (e.key === "Escape") {
        (document.activeElement as HTMLElement)?.blur?.();
        setScheduleOpen(false);
        setDropdownOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const onToggleFavorite = useCallback((name: string) => {
    const next = toggleGolfFavorite(name);
    setFavorites(next);
  }, []);

  const sectionTitle = isSameWeekAsToday(week)
    ? "This Week's Tournaments"
    : isPastWeek(week)
      ? "Past Results"
      : "Upcoming Tournaments";

  const pickDate = (ymd: string) => {
    if (!ymd) return;
    updateQuery({ week: getMondayFromAnyLocalDateString(ymd) });
  };

  const selectPlayer = (eventId: string, _playerName: string) => {
    setDropdownOpen(false);
    const el = document.getElementById(cardElementId(eventId));
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    el?.classList.add("golf-card-flash");
    window.setTimeout(() => el?.classList.remove("golf-card-flash"), 3000);
  };

  const mapBadge = mapEvents.length === 1 ? "1 event" : `${mapEvents.length} events`;

  return (
    <div className="golf-dashboard min-h-screen bg-[var(--golf-bg)] font-[family-name:var(--font-inter)] text-[var(--golf-white)]">
      <header className="sticky top-0 z-[1000] flex items-center justify-between border-b border-[var(--golf-border)] bg-[rgba(9,14,11,.95)] px-7 py-3.5 backdrop-blur-md max-[480px]:px-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-[radial-gradient(circle_at_35%_35%,#3d9e5a,#1a4a28)] text-base shadow-md">
            ⛳
          </div>
          <h1 className="text-[19px] font-extrabold tracking-tight">Golf This Week</h1>
        </div>
        <div className="flex items-center gap-3">
          <div
            className={`items-center gap-1.5 text-xs font-semibold text-[var(--golf-red)] ${hasLive && isCurrentWeek ? "flex" : "hidden"}`}
          >
            <span className="golf-live-dot h-2 w-2 rounded-full bg-[var(--golf-red)]" />
            LIVE
          </div>
          <button
            type="button"
            className="rounded-md border border-[var(--golf-border)] px-3.5 py-1.5 text-xs text-[var(--golf-muted)] transition-colors hover:border-[var(--golf-green-mid)] hover:text-[var(--golf-green-light)]"
            onClick={() => void loadWeek()}
          >
            ↻ Refresh
          </button>
          <button
            type="button"
            className="rounded-md border border-[var(--golf-border)] px-3.5 py-1.5 text-xs text-[var(--golf-muted)] transition-colors hover:border-[var(--golf-green-mid)] hover:text-[var(--golf-green-light)]"
            onClick={() => setScheduleOpen(true)}
            title="Season Schedule"
          >
            📅 Schedule
          </button>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-center gap-1.5 border-b border-[var(--golf-border)] bg-[var(--golf-card)] px-7 py-2.5 max-[480px]:gap-1 max-[480px]:px-3">
        <button
          type="button"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--golf-border)] text-sm text-[var(--golf-muted)] transition-colors hover:border-[var(--golf-green-mid)] hover:text-[var(--golf-green-light)]"
          title="Previous week"
          onClick={() => updateQuery({ week: shiftWeekLocal(week, -1) })}
        >
          ‹
        </button>
        <div className="min-w-[220px] px-2 text-center max-[480px]:min-w-0">
          <div className="text-sm font-semibold text-[var(--golf-white)]">{weekRangeLabel}</div>
          <div className="mt-0.5 text-[11px] font-normal text-[var(--golf-muted)]">
            {mondayDate.getFullYear()}
          </div>
        </div>
        <button
          type="button"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--golf-border)] text-sm text-[var(--golf-muted)] transition-colors hover:border-[var(--golf-green-mid)] hover:text-[var(--golf-green-light)] disabled:opacity-30"
          title="Next week"
          onClick={() => updateQuery({ week: shiftWeekLocal(week, 1) })}
          disabled={false}
        >
          ›
        </button>
        <div className="flex w-full basis-full flex-wrap justify-center gap-1 md:basis-auto md:w-auto">
          <button
            type="button"
            className="whitespace-nowrap rounded-lg border border-[var(--golf-green-mid)] bg-[var(--golf-green)] px-2.5 py-1 text-[11px] font-semibold text-[var(--golf-green-light)]"
            onClick={() => updateQuery({ week: getCurrentWeekMondayLocal() })}
          >
            This Week
          </button>
          <button
            type="button"
            className="whitespace-nowrap rounded-lg border border-[var(--golf-border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--golf-muted)] transition-colors hover:border-[var(--golf-green-mid)] hover:text-[var(--golf-green-light)]"
            onClick={() => updateQuery({ week: shiftWeekLocal(week, -1) })}
          >
            Last Week
          </button>
          <button
            type="button"
            className="whitespace-nowrap rounded-lg border border-[var(--golf-border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--golf-muted)] transition-colors hover:border-[var(--golf-green-mid)] hover:text-[var(--golf-green-light)]"
            onClick={() => updateQuery({ week: shiftWeekLocal(week, 1) })}
          >
            Next Week
          </button>
          <button
            type="button"
            className="whitespace-nowrap rounded-lg border border-[var(--golf-border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--golf-muted)] transition-colors hover:border-[var(--golf-green-mid)] hover:text-[var(--golf-green-light)]"
            onClick={() => updateQuery({ week: jumpMonthLocal(week, -1) })}
          >
            Last Month
          </button>
          <button
            type="button"
            className="whitespace-nowrap rounded-lg border border-[var(--golf-border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--golf-muted)] transition-colors hover:border-[var(--golf-green-mid)] hover:text-[var(--golf-green-light)]"
            onClick={() => updateQuery({ week: jumpMonthLocal(week, 1) })}
          >
            Next Month
          </button>
          <button
            type="button"
            className="whitespace-nowrap rounded-lg border border-[var(--golf-border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--golf-muted)] transition-colors hover:border-[var(--golf-green-mid)] hover:text-[var(--golf-green-light)]"
            onClick={() => {
              setJumpOpen((o) => {
                if (!o) setJumpPanelYear(mondayDate.getFullYear());
                return !o;
              });
            }}
          >
            More ▾
          </button>
        </div>
        <input
          type="date"
          className="cursor-pointer rounded-lg border border-[var(--golf-border)] bg-[var(--golf-card2)] px-2.5 py-1 text-xs text-[var(--golf-white)] [color-scheme:dark]"
          value={week}
          onChange={(e) => pickDate(e.target.value)}
          title="Jump to a specific date"
        />
      </div>

      <div
        className={`flex flex-col gap-2.5 border-b border-[var(--golf-border)] bg-[var(--golf-card)] px-7 py-3 ${jumpOpen ? "" : "hidden"}`}
      >
        <div className="mx-auto grid max-w-[500px] grid-cols-6 gap-1.5">
          {MONTHS.map((label, monthIndex) => (
            <button
              key={label}
              type="button"
              className={`rounded-lg border border-[var(--golf-border)] bg-[var(--golf-card2)] px-1.5 py-1.5 text-center text-xs font-semibold text-[var(--golf-muted)] transition-colors hover:border-[var(--golf-green-mid)] hover:text-[var(--golf-green-light)] ${
                jumpPanelYear === new Date().getFullYear() && monthIndex === new Date().getMonth()
                  ? "border-[var(--golf-green-mid)] bg-[var(--golf-green)] text-[var(--golf-green-light)]"
                  : ""
              }`}
              onClick={() => {
                updateQuery({ week: localMondayDateFromParts(jumpPanelYear, monthIndex, 10) });
                setJumpOpen(false);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-center gap-4">
          <button
            type="button"
            className="rounded-lg border border-[var(--golf-border)] bg-[var(--golf-card2)] px-2 py-1.5 text-xs font-semibold text-[var(--golf-muted)] hover:border-[var(--golf-green-mid)] hover:text-[var(--golf-green-light)]"
            onClick={() => setJumpPanelYear((y) => y - 1)}
          >
            ‹ Prev Year
          </button>
          <span className="min-w-[50px] text-center text-sm font-bold text-[var(--golf-white)]">
            {jumpPanelYear}
          </span>
          <button
            type="button"
            className="rounded-lg border border-[var(--golf-border)] bg-[var(--golf-card2)] px-2 py-1.5 text-xs font-semibold text-[var(--golf-muted)] hover:border-[var(--golf-green-mid)] hover:text-[var(--golf-green-light)]"
            onClick={() => setJumpPanelYear((y) => y + 1)}
          >
            Next Year ›
          </button>
        </div>
      </div>

      {isPastWeek(week) ? (
        <div className="flex items-center justify-center gap-2 border-b border-[rgba(251,191,36,0.15)] bg-[rgba(251,191,36,0.06)] px-7 py-1.5 text-xs font-medium text-[var(--golf-gold)]">
          📋 Viewing past results
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--golf-border)] bg-[var(--golf-card)] px-7 py-2 max-[480px]:px-3">
        <div ref={searchWrapRef} className="relative max-w-[360px] flex-1">
          <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-[var(--golf-muted)]">
            🔍
          </span>
          <input
            id="golf-search-input"
            type="text"
            placeholder="Search players..."
            className="w-full rounded-lg border border-[var(--golf-border)] bg-[var(--golf-card2)] py-1.5 pl-8 pr-16 text-[13px] text-[var(--golf-white)] outline-none placeholder:text-[var(--golf-muted)] placeholder:opacity-70 focus:border-[var(--golf-green-mid)]"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setDropdownOpen(e.target.value.trim().length >= 2);
            }}
            onFocus={() => {
              if (searchQuery.trim().length >= 2) setDropdownOpen(true);
            }}
          />
          {searchQuery ? (
            <button
              type="button"
              className="absolute right-2 top-1/2 -translate-y-1/2 px-1.5 text-sm text-[var(--golf-muted)]"
              onClick={() => {
                setSearchQuery("");
                setDropdownOpen(false);
              }}
            >
              ×
            </button>
          ) : null}
          {dropdownOpen && searchQuery.trim().length >= 2 ? (
            <div className="absolute left-0 right-0 top-full z-[1100] mt-1 max-h-80 overflow-y-auto rounded-lg border border-[var(--golf-border)] bg-[var(--golf-card)] shadow-xl">
              {searchResults.length === 0 ? (
                <div className="px-3.5 py-4 text-center text-[13px] text-[var(--golf-muted)]">
                  No players found matching &quot;{searchQuery.trim()}&quot;
                </div>
              ) : (
                <>
                  {searchResults.slice(0, 15).map((r, i) => (
                    <button
                      key={`${r.event.id}-${r.name}-${i}`}
                      type="button"
                      className="flex w-full cursor-pointer items-center gap-2.5 border-b border-[#1a2e2166] px-3.5 py-2.5 text-left text-[13px] transition-colors last:border-b-0 hover:bg-[#4ade80]/10"
                      onClick={() => selectPlayer(r.event.id, r.name)}
                    >
                      <span className="min-w-7 text-center text-[11px] text-[var(--golf-muted)]">
                        {r.pos}
                      </span>
                      <span className="flex-1 font-semibold text-[var(--golf-white)]">{r.name}</span>
                      <span className="max-w-[180px] truncate text-[11px] text-[var(--golf-muted)]">
                        {r.event.shortName}
                      </span>
                      <span className="min-w-9 text-right text-sm font-bold text-[var(--golf-white)]">
                        {r.score}
                      </span>
                    </button>
                  ))}
                  {searchResults.length > 15 ? (
                    <div className="px-3.5 py-3 text-center text-[13px] text-[var(--golf-muted)]">
                      +{searchResults.length - 15} more results
                    </div>
                  ) : null}
                </>
              )}
            </div>
          ) : null}
        </div>
        <span className="whitespace-nowrap text-xs text-[var(--golf-muted)]">
          {searchQuery.trim().length >= 2 && searchResults.length > 0
            ? `${searchResults.length} player${searchResults.length !== 1 ? "s" : ""}`
            : searchQuery.trim() && searchMatchCount > 0
              ? `${searchMatchCount} player${searchMatchCount !== 1 ? "s" : ""} found`
              : ""}
        </span>
        <button
          type="button"
          className={`whitespace-nowrap rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
            showFavsOnly
              ? "border-[var(--golf-green-mid)] bg-[var(--golf-green)] text-[var(--golf-green-light)]"
              : "border-[var(--golf-border)] text-[var(--golf-muted)] hover:border-[var(--golf-green-mid)] hover:text-[var(--golf-green-light)]"
          }`}
          onClick={() => setShowFavsOnly((v) => !v)}
        >
          ★ Favorites
        </button>
      </div>

      <div className="flex gap-2 overflow-x-auto border-b border-[var(--golf-border)] bg-[var(--golf-card)] px-7 py-2.5 max-[480px]:px-3">
        {TOUR_FILTER_IDS.map((tid) => (
          <button
            key={tid}
            type="button"
            className={`shrink-0 rounded-full border px-4 py-1 text-xs font-semibold transition-colors ${
              tourFilter === tid
                ? "border-[var(--golf-green-mid)] bg-[var(--golf-green)] text-[var(--golf-green-light)]"
                : "border-[var(--golf-border)] text-[var(--golf-muted)] hover:border-[var(--golf-green-mid)] hover:text-[var(--golf-green-light)]"
            }`}
            onClick={() => updateQuery({ tour: tid })}
          >
            {tid === "all" ? "All Tours" : GOLF_TOURS.find((t) => t.id === tid)?.name ?? tid}
          </button>
        ))}
      </div>

      <TournamentMap events={mapEvents} badge={mapBadge} />

      <main className="mx-auto max-w-[1440px] px-7 py-7 max-[800px]:px-4">
        <p className="mb-5 text-[11px] font-bold uppercase tracking-wider text-[var(--golf-muted)]">
          {sectionTitle}
        </p>

        {isLoading ? (
          <div className="flex flex-col items-center gap-4 py-20">
            <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-[var(--golf-border)] border-t-[var(--golf-green-light)]" />
            <p className="text-sm text-[var(--golf-muted)]">Fetching live golf data…</p>
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-900/50 bg-red-950/30 p-4 text-red-200">{error}</div>
        ) : visibleEvents.length === 0 ? (
          <div className="py-16 text-center">
            <h3 className="mb-2 text-lg font-semibold text-[var(--golf-white)]">
              {filteredEvents.length > 0 ? "No events match your filters" : "No events this week"}
            </h3>
            <p className="text-sm text-[var(--golf-muted)]">
              {filteredEvents.length > 0
                ? "Try turning off the favorites filter or choosing a different tour."
                : isPastWeek(week)
                  ? "No tournament data found for this week."
                  : "Check back closer to tournament time."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[repeat(auto-fill,minmax(580px,1fr))]">
            {visibleEvents.map((ev) => (
              <TournamentCard
                key={ev.id}
                event={ev}
                searchQuery={searchQuery}
                favorites={favoritesSet}
                isPastWeek={isPastWeek(week)}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        )}
      </main>

      <ScheduleModal
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        onPickWeek={(w) => updateQuery({ week: w })}
      />
    </div>
  );
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
