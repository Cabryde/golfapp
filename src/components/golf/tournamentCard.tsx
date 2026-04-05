"use client";

import { useEffect, useState } from "react";
import { courseKeyFromVenueName, GOLF_COURSES } from "@/lib/golfCourses";
import type { TournamentEvent } from "@/types/tournaments";
import { GOLF_TOURS } from "@/types/tournaments";
import { computePositions } from "./leaderboardUtils";
import {
  fetchOpenMeteoCurrent,
  wxDesc,
  wxIcon,
  windDirLabel,
  type OpenMeteoCurrent,
} from "./weatherUtils";

export function cardElementId(eventId: string): string {
  return `card-${eventId.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
}

function scoreClass(val: string | null): string {
  if (val == null) return "text-[var(--golf-muted)]";
  const n = parseFloat(val.replace("+", ""));
  if (Number.isNaN(n) || n === 0) return "text-[var(--golf-muted)]";
  return n < 0 ? "text-[var(--golf-red)]" : "text-[var(--golf-blue)]";
}

function getWinner(event: TournamentEvent): string | null {
  if (event.statusTypeName !== "STATUS_FINAL" && event.status !== "completed") {
    return null;
  }
  const comps = event.competitors;
  if (!comps.length) return null;
  const w = comps.find((c) => c.positionId === 1 || c.positionId === "1");
  return w?.displayName ?? comps[0]?.displayName ?? null;
}

function statusPillClass(event: TournamentEvent): string {
  if (event.status === "in_progress") {
    return "border border-red-400/30 bg-red-500/10 text-[var(--golf-red)]";
  }
  if (event.status === "completed") {
    return "border border-[#4ade80]/25 bg-[#4ade80]/10 text-[var(--golf-green-light)]";
  }
  return "border border-blue-400/30 bg-blue-500/10 text-[var(--golf-blue)]";
}

type Props = {
  event: TournamentEvent;
  searchQuery: string;
  favorites: Set<string>;
  isPastWeek: boolean;
  onToggleFavorite: (name: string) => void;
};

export function TournamentCard({
  event,
  searchQuery,
  favorites,
  isPastWeek,
  onToggleFavorite,
}: Props) {
  const [weather, setWeather] = useState<OpenMeteoCurrent | null>(null);
  const tour = GOLF_TOURS.find((t) => t.id === event.tourId) ?? GOLF_TOURS[0];
  const winner = getWinner(event);
  const q = searchQuery.trim().toLowerCase();
  const hasSearchMatch =
    q.length > 0 &&
    event.competitors.some((c) => c.displayName.toLowerCase().includes(q));
  const venue = event.venueFullName || event.venueName;
  const loc =
    event.venueAddress?.city &&
    [event.venueAddress.city, event.venueAddress.state].filter(Boolean).join(", ");
  const courseKey = courseKeyFromVenueName(venue);
  const courseInfo = courseKey ? GOLF_COURSES[courseKey] : null;

  useEffect(() => {
    if (isPastWeek || event.lat == null || event.lng == null) {
      setWeather(null);
      return;
    }
    const ac = new AbortController();
    void fetchOpenMeteoCurrent(event.lat, event.lng, ac.signal).then(setWeather);
    return () => ac.abort();
  }, [event.lat, event.lng, isPastWeek]);

  const isScheduled = event.statusTypeName === "STATUS_SCHEDULED";
  const sorted = computePositions(event.competitors);
  const top = sorted.slice(0, 10);

  return (
    <div
      id={cardElementId(event.id)}
      className={`golf-card rounded-[14px] border border-[var(--golf-border)] bg-[var(--golf-card)] shadow-[var(--golf-shadow)] transition-colors hover:border-[var(--golf-green-mid)] ${
        hasSearchMatch ? "border-[var(--golf-gold)] shadow-[0_0_16px_rgba(251,191,36,0.15)]" : ""
      }`}
    >
      <div className="relative border-b border-[var(--golf-border)] px-6 pb-4 pt-5">
        <div
          className="mb-2 inline-block rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
          style={{
            background: `${tour.color}30`,
            color: tour.accent,
            border: `1px solid ${tour.color}60`,
          }}
        >
          {tour.name}
        </div>
        <h3 className="text-lg font-extrabold leading-tight text-[var(--golf-white)]">{event.name}</h3>
        {winner ? (
          <div className="mt-2 flex items-center gap-1 text-[13px] font-semibold text-[var(--golf-gold)]">
            🏆 Won by {winner}
          </div>
        ) : null}
        <div className="mt-2 flex flex-wrap gap-3.5 text-xs text-[var(--golf-muted)]">
          {loc ? <span>📍 {loc}</span> : null}
          <span>📅 {event.dateLabel}</span>
          {event.purse ? <span>💰 {event.purse}</span> : null}
        </div>
        <div
          className={`absolute right-5 top-5 rounded-full px-2.5 py-1 text-[11px] font-bold ${statusPillClass(event)}`}
        >
          {event.statusLabel}
        </div>
      </div>

      <div className="golf-card-grid">
        <div className="golf-card-panel p-4">
          <div className="mb-2.5 text-[10px] font-bold uppercase tracking-wider text-[var(--golf-muted)]">
            Leaderboard
          </div>
          {isScheduled ? (
            <p className="text-[13px] text-[var(--golf-muted)]">
              Tournament has not started yet. Check back when play begins.
            </p>
          ) : !event.competitors.length ? (
            <p className="text-[13px] text-[var(--golf-muted)]">Field not yet available</p>
          ) : (
            <div className="space-y-0">
              {top.map((c, i) => {
                const isFav = favorites.has(c.displayName);
                const isMatch = q.length > 0 && c.displayName.toLowerCase().includes(q);
                const thru = c.thru;
                const thruTxt = thru === 18 ? "F" : thru != null ? String(thru) : "";
                const sDisp = c.scoreDisplay ?? "—";
                return (
                  <div
                    key={`${c.displayName}-${i}`}
                    className={`flex items-center gap-2 border-b border-[#1a2e2199] py-1.5 text-[13px] last:border-b-0 ${
                      isFav ? "-mx-1 rounded bg-[rgba(251,191,36,0.06)] px-1" : ""
                    }`}
                  >
                    <span
                      className={`w-7 shrink-0 text-center text-[11px] text-[var(--golf-muted)] ${
                        i === 0 ? "font-bold text-[var(--golf-gold)]" : ""
                      }`}
                    >
                      {c.displayPos || c.positionDisplay || i + 1}
                    </span>
                    <span
                      className={`min-w-0 flex-1 truncate font-medium text-[var(--golf-white)] ${
                        isMatch ? "text-[var(--golf-gold)]" : ""
                      }`}
                    >
                      {c.displayName}
                    </span>
                    <button
                      type="button"
                      className={`shrink-0 cursor-pointer select-none text-sm transition-opacity ${
                        isFav ? "opacity-100" : "opacity-30 hover:opacity-70"
                      }`}
                      aria-label={isFav ? "Remove favorite" : "Add favorite"}
                      onClick={() => onToggleFavorite(c.displayName)}
                    >
                      ★
                    </button>
                    {c.linescores.length > 0 ? (
                      <div className="flex shrink-0 gap-0.5">
                        {c.linescores.map((ls, ri) => (
                          <span
                            key={ri}
                            className="min-w-[22px] rounded bg-[var(--golf-card2)] px-1 py-0.5 text-center text-[10px] text-[var(--golf-muted)]"
                          >
                            {ls.displayValue}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    <span className={`shrink-0 text-sm font-bold ${scoreClass(c.scoreDisplay)}`}>
                      {sDisp}
                    </span>
                    <span className="w-6 shrink-0 text-right text-[11px] text-[var(--golf-muted)]">
                      {thruTxt}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="golf-card-panel p-4">
          <div className="mb-2.5 text-[10px] font-bold uppercase tracking-wider text-[var(--golf-muted)]">
            Weather at the Course
          </div>
          {isPastWeek ? (
            <p className="text-[13px] text-[var(--golf-muted)]">
              Weather data not available for past events
            </p>
          ) : event.lat == null ? (
            <p className="text-[13px] text-[var(--golf-muted)]">Weather unavailable</p>
          ) : !weather ? (
            <p className="text-[13px] text-[var(--golf-muted)]">Loading weather…</p>
          ) : (
            <>
              <div className="flex items-start gap-3">
                <div className="text-[38px] leading-none">{wxIcon(weather.weather_code)}</div>
                <div>
                  <div className="text-[30px] font-extrabold leading-none text-[var(--golf-white)]">
                    {Math.round(weather.temperature_2m)}°F
                  </div>
                  <div className="mt-1 text-xs text-[var(--golf-muted)]">
                    {wxDesc(weather.weather_code)}
                  </div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-3 text-xs text-[var(--golf-muted)]">
                <span>
                  💨 {Math.round(weather.wind_speed_10m)} mph{" "}
                  {windDirLabel(weather.wind_direction_10m)}
                </span>
                <span>🌧️ {weather.precipitation_probability ?? 0}% rain</span>
              </div>
            </>
          )}
        </div>

        <div className="golf-card-panel p-4">
          <div className="mb-2.5 text-[10px] font-bold uppercase tracking-wider text-[var(--golf-muted)]">
            In the Field
          </div>
          {!event.competitors.length ? (
            <p className="text-[13px] text-[var(--golf-muted)]">Field TBA</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                {event.competitors.slice(0, 14).map((c) => {
                  const last = c.displayName.split(" ").slice(-1)[0];
                  const isFav = favorites.has(c.displayName);
                  return (
                    <span
                      key={c.displayName}
                      className={`rounded-full border px-2.5 py-1 text-xs text-[var(--golf-white)] ${
                        isFav
                          ? "border-[var(--golf-gold)] text-[var(--golf-gold)]"
                          : "border-[var(--golf-border)] bg-[var(--golf-card2)]"
                      }`}
                    >
                      {last}
                    </span>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] text-[var(--golf-muted)]">
                {event.competitors.length > 14
                  ? `+${event.competitors.length - 14} more · ${event.competitors.length} total`
                  : `${event.competitors.length} players`}
              </p>
            </>
          )}
        </div>

        <div className="golf-card-panel p-4">
          <div className="mb-2.5 text-[10px] font-bold uppercase tracking-wider text-[var(--golf-muted)]">
            Why This Course Matters
          </div>
          {courseInfo ? (
            <>
              <div className="mb-1.5 text-[13px] font-bold text-[var(--golf-green-light)]">{venue}</div>
              <p className="text-xs leading-relaxed text-[var(--golf-muted)]">{courseInfo.desc}</p>
              <div className="mt-2.5 flex flex-wrap gap-3.5">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[10px] uppercase tracking-wide text-[var(--golf-muted)]">Par</span>
                  <span className="text-[13px] font-bold text-[var(--golf-white)]">{courseInfo.par}</span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[10px] uppercase tracking-wide text-[var(--golf-muted)]">
                    Yardage
                  </span>
                  <span className="text-[13px] font-bold text-[var(--golf-white)]">
                    {courseInfo.yardage}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[10px] uppercase tracking-wide text-[var(--golf-muted)]">
                    Designer
                  </span>
                  <span className="text-[13px] font-bold text-[var(--golf-white)]">
                    {courseInfo.designer}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[10px] uppercase tracking-wide text-[var(--golf-muted)]">
                    Opened
                  </span>
                  <span className="text-[13px] font-bold text-[var(--golf-white)]">
                    {courseInfo.opened}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="mb-1.5 text-[13px] font-bold text-[var(--golf-green-light)]">{venue}</div>
              {loc ? (
                <p className="mb-1.5 text-xs text-[var(--golf-muted)]">📍 {loc}</p>
              ) : null}
              <p className="text-xs leading-relaxed text-[var(--golf-muted)]">
                One of the tour’s premier venues — strategic layout, demanding conditions, and history
                forged over decades of elite competition.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
