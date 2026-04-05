"use client";

import { useCallback, useEffect, useState } from "react";
import type { TournamentApiResponse, TournamentEvent } from "@/types/tournaments";
import { GOLF_TOURS } from "@/types/tournaments";
import {
  getCurrentWeekMondayLocal,
  getMondayFromAnyLocalDateString,
  toLocalMondayDateString,
} from "./dateUtils";

type Props = {
  open: boolean;
  onClose: () => void;
  onPickWeek: (weekYmd: string) => void;
};

function formatScheduleDate(ev: TournamentEvent): string {
  if (!ev.date) return ev.dateLabel;
  const start = new Date(ev.date);
  const end = ev.endDate ? new Date(ev.endDate) : null;
  const opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
  if (!end || Number.isNaN(end.getTime()) || start.getTime() === end.getTime()) {
    return start.toLocaleDateString("en-US", opts);
  }
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  if (sameMonth) {
    return `${start.toLocaleDateString("en-US", opts)} – ${end.getDate()}`;
  }
  return `${start.toLocaleDateString("en-US", opts)} – ${end.toLocaleDateString("en-US", opts)}`;
}

export function ScheduleModal({ open, onClose, onPickWeek }: Props) {
  const [loading, setLoading] = useState(false);
  const [byTour, setByTour] = useState<Record<string, TournamentEvent[]>>({});
  const [error, setError] = useState<string | null>(null);

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const now = new Date();
      const weeks: Date[] = [];
      for (let w = -12; w <= 12; w++) {
        const d = new Date(now);
        d.setDate(d.getDate() + w * 7);
        weeks.push(d);
      }
      const sampleDates = [weeks[0], weeks[12], weeks[24]];
      const weekParams = sampleDates.map((d) => toLocalMondayDateString(d));

      const results = await Promise.all(
        weekParams.map((week) =>
          fetch(`/api/tournaments?week=${encodeURIComponent(week)}&tourId=all`).then((r) => {
            if (!r.ok) throw new Error("Schedule fetch failed");
            return r.json() as Promise<TournamentApiResponse>;
          }),
        ),
      );

      const merged: Record<string, TournamentEvent[]> = {};
      for (const t of GOLF_TOURS) {
        merged[t.id] = [];
      }
      for (const body of results) {
        for (const ev of body.events) {
          const list = merged[ev.tourId];
          if (list && !list.some((e) => e.id === ev.id)) {
            list.push(ev);
          }
        }
      }
      for (const t of GOLF_TOURS) {
        merged[t.id].sort((a, b) => {
          const da = a.date ? new Date(a.date).getTime() : 0;
          const db = b.date ? new Date(b.date).getTime() : 0;
          return da - db;
        });
      }
      setByTour(merged);
    } catch {
      setError("Could not load schedule.");
      setByTour({});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadSchedule();
    }
  }, [open, loadSchedule]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[2000] flex justify-center overflow-y-auto bg-black/70 px-5 py-14 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="schedule-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[80vh] w-full max-w-[700px] overflow-y-auto rounded-[14px] border border-[var(--golf-border)] bg-[var(--golf-card)] shadow-2xl">
        <div className="sticky top-0 z-[1] flex items-center justify-between border-b border-[var(--golf-border)] bg-[var(--golf-card)] px-6 py-5">
          <h2 id="schedule-title" className="text-lg font-extrabold text-[var(--golf-white)]">
            Season Schedule
          </h2>
          <button
            type="button"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--golf-border)] text-[var(--golf-muted)] transition-colors hover:border-[var(--golf-green-mid)] hover:text-[var(--golf-green-light)]"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </div>
        <div className="px-6 py-4">
          {loading ? (
            <div className="flex flex-col items-center gap-4 py-16">
              <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-[var(--golf-border)] border-t-[var(--golf-green-light)]" />
              <p className="text-sm text-[var(--golf-muted)]">Loading schedule…</p>
            </div>
          ) : null}
          {error ? (
            <div className="rounded-lg border border-red-900/50 bg-red-950/30 p-4 text-red-200">{error}</div>
          ) : null}
          {!loading &&
            GOLF_TOURS.map((tour) => {
              const events = byTour[tour.id] ?? [];
              if (!events.length) return null;
              return (
                <div key={tour.id} className="mb-6">
                  <div
                    className="mb-3 border-b border-[var(--golf-border)] pb-2 text-xs font-bold uppercase tracking-wider"
                    style={{ color: tour.accent }}
                  >
                    {tour.name}
                  </div>
                  {events.map((ev) => {
                    const nowMon = getCurrentWeekMondayLocal();
                    const evWeek = ev.date ? getMondayFromAnyLocalDateString(ev.date.slice(0, 10)) : "";
                    const isThisWeek = evWeek === nowMon;
                    const isPast = Boolean(evWeek && evWeek < nowMon);
                    let statusCls = "text-[var(--golf-blue)]";
                    let statusText = "Upcoming";
                    if (isThisWeek) {
                      statusCls = "text-[var(--golf-green-light)] bg-[#4ade80]/10 px-2 py-0.5 rounded-xl";
                      statusText = "This Week";
                    } else if (isPast) {
                      statusCls = "text-[var(--golf-muted)]";
                      statusText = "Completed";
                    }
                    const pickVal = ev.date ? ev.date.slice(0, 10) : "";
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        className="flex w-full cursor-pointer items-center gap-3 border-b border-[#1a2e214d] py-2 text-left text-[13px] transition-colors last:border-b-0 hover:bg-[#4ade80]/5"
                        onClick={() => {
                          if (pickVal) {
                            onPickWeek(getMondayFromAnyLocalDateString(pickVal));
                            onClose();
                          }
                        }}
                      >
                        <span className="min-w-[100px] shrink-0 text-[11px] text-[var(--golf-muted)]">
                          {formatScheduleDate(ev)}
                        </span>
                        <span className="flex-1 font-semibold text-[var(--golf-white)]">{ev.name}</span>
                        <span className={`shrink-0 text-[11px] ${statusCls}`}>{statusText}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
