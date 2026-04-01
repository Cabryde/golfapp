 "use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import type { TournamentApiResponse, TournamentEvent } from "@/types/tournaments";

const TOUR_OPTIONS = [
  { value: "pga", label: "PGA Tour" },
  { value: "lpga", label: "LPGA Tour" },
  { value: "champions", label: "PGA Tour Champions" },
  { value: "korn-ferry-tour", label: "Korn Ferry Tour" },
];

function getCurrentWeekStart() {
  const now = new Date();
  const day = now.getUTCDay();
  const offset = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setUTCDate(now.getUTCDate() + offset);
  return monday.toISOString().slice(0, 10);
}

const statusClassByType: Record<TournamentEvent["status"], string> = {
  upcoming: "text-blue-400",
  in_progress: "text-emerald-400",
  completed: "text-zinc-400",
  unknown: "text-zinc-400",
};

const Map = dynamic(() => import("./map/Map"), {
  ssr: false,
  loading: () => (
    <section className="mb-8 h-[240px] w-full animate-pulse rounded-xl border border-zinc-800 bg-zinc-900 md:h-[360px]" />
  ),
});

export default function Home() {
  const [tourId, setTourId] = useState("pga");
  const [week, setWeek] = useState(getCurrentWeekStart());
  const [events, setEvents] = useState<TournamentEvent[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const abortController = new AbortController();

    async function loadTournaments() {
      setIsLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/tournaments?tourId=${tourId}&week=${week}`, {
          signal: abortController.signal,
        });
        if (!response.ok) {
          throw new Error("Could not load tournaments right now.");
        }
        const payload = (await response.json()) as TournamentApiResponse;
        setEvents(payload.events);
      } catch (requestError) {
        if (abortController.signal.aborted) {
          return;
        }
        setEvents([]);
        setError(
          requestError instanceof Error ? requestError.message : "Unexpected error loading tournaments.",
        );
      } finally {
        if (!abortController.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void loadTournaments();
    return () => abortController.abort();
  }, [tourId, week]);

  const tournamentsWithCoordinates = useMemo(
    () => events.filter((event) => event.lat !== null && event.lng !== null).length,
    [events],
  );

  return (
    <div className="flex min-h-screen flex-1 flex-col items-center justify-center bg-zinc-950 px-4 font-sans">
      <main className="mt-12 flex w-full max-w-4xl flex-1 flex-col items-center justify-center rounded-lg bg-zinc-950 px-6 py-16">
        <h1 className="text-4xl font-bold tracking-tight mb-6 text-green-700 dark:text-green-300 text-center">
          Golf Dashboard
        </h1>
        <h2 className="mb-6 text-center text-xl font-semibold text-zinc-200">
          Weekly Tournaments
        </h2>
        <div className="mb-6 grid w-full grid-cols-1 gap-4 rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 md:grid-cols-2">
          <label className="flex flex-col gap-2 text-sm font-semibold text-zinc-300">
            Tour
            <select
              value={tourId}
              onChange={(event) => setTourId(event.target.value)}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100 outline-none ring-0"
            >
              {TOUR_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-2 text-sm font-semibold text-zinc-300">
            Week (start date)
            <input
              type="date"
              value={week}
              onChange={(event) => setWeek(event.target.value)}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100 outline-none ring-0"
            />
          </label>
        </div>

        <Map events={events} />

        <div className="mb-5 w-full text-sm text-zinc-300">
          {isLoading ? "Loading weekly tournaments..." : `${events.length} events loaded`}
          {!isLoading && events.length > 0 && ` • ${tournamentsWithCoordinates} mapped`}
          {error ? ` • ${error}` : null}
        </div>

        <div className="flex w-full flex-col gap-4">
          {events.map((tournament) => (
            <div
              key={tournament.id}
              className="rounded-2xl border border-emerald-900/60 bg-zinc-900 px-6 py-5 shadow-lg"
            >
              <div className="text-3xl font-semibold text-zinc-100">{tournament.name}</div>
              <div className="mt-1 text-xl text-zinc-400">{tournament.venueName}</div>
              <div className="mt-1 text-xl text-zinc-400">{tournament.dateLabel}</div>
              <div className={`mt-1 text-3xl font-semibold ${statusClassByType[tournament.status]}`}>
                {tournament.statusLabel}
              </div>
              <div className="mt-1">
                {tournament.detailUrl ? (
                  <a
                    className="text-2xl font-semibold text-emerald-500 hover:text-emerald-400"
                    href={tournament.detailUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View details ↓
                  </a>
                ) : (
                  <span className="text-2xl font-semibold text-zinc-500">Details unavailable</span>
                )}
              </div>
              {tournament.lat === null || tournament.lng === null ? (
                <div className="mt-2 text-sm text-zinc-500">Location unavailable for map pin</div>
              ) : null}
            </div>
          ))}
          {!isLoading && events.length === 0 && !error ? (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-zinc-300">
              No events found for this week.
            </div>
          ) : null}
          {error ? (
            <div className="rounded-xl border border-red-900 bg-red-950/40 p-4 text-red-200">
              {error}
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}