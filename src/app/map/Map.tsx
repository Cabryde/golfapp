"use client";

import "leaflet/dist/leaflet.css";
import { divIcon, LatLngBounds } from "leaflet";
import { useEffect, useMemo } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import type { TournamentEvent } from "@/types/tournaments";
import { cardElementId } from "@/components/golf/tournamentCard";

const CARTO_DARK_TILE_URL =
  "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";
const CARTO_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';

function createEventIcon(live: boolean, shortName: string, dateLabel: string) {
  const pulse = live
    ? `<div class="golf-marker-pulse-ring" style="position:absolute;inset:2px;background:rgba(248,113,113,.35);border-radius:50%"></div>`
    : "";
  const fill = live ? "#ef4444" : "#1e4d2c";
  const stroke = live ? "#f87171" : "#4ade80";
  const borderCol = live ? "rgba(248,113,113,.4)" : "rgba(74,222,128,.25)";
  const html = `
    <div style="position:relative;cursor:pointer;white-space:nowrap">
      <div style="display:flex;align-items:center;gap:6px">
        <div style="position:relative;width:28px;height:28px;flex-shrink:0">
          ${pulse}
          <div style="position:absolute;inset:4px;background:${fill};border:2px solid ${stroke};border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:11px">⛳</div>
        </div>
        <div style="background:rgba(9,14,11,.88);border:1px solid ${borderCol};border-radius:6px;padding:4px 8px;backdrop-filter:blur(6px)">
          <div style="font-family:var(--font-inter),Inter,sans-serif;font-size:11px;font-weight:700;color:#edfff4;line-height:1.3">${escapeAttr(shortName)}</div>
          <div style="font-family:var(--font-inter),Inter,sans-serif;font-size:10px;color:#7aaa8a;line-height:1.3">${escapeAttr(dateLabel)}</div>
        </div>
      </div>
    </div>`;
  return divIcon({
    className: "golf-map-marker-root",
    html,
    iconSize: [200, 34],
    iconAnchor: [14, 17],
  });
}

function escapeAttr(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/"/g, "&quot;");
}

function FitToMarkers({ events }: { events: TournamentEvent[] }) {
  const map = useMap();

  useEffect(() => {
    map.invalidateSize({ pan: false });

    if (events.length === 0) {
      map.setView([36, -98], 4);
      return;
    }

    const points = events
      .filter((event) => event.lat !== null && event.lng !== null)
      .map((event) => [event.lat as number, event.lng as number] as [number, number]);

    if (points.length === 0) {
      map.setView([36, -98], 4);
      return;
    }

    if (points.length === 1) {
      map.setView(points[0], 9);
      return;
    }

    map.fitBounds(new LatLngBounds(points), { padding: [40, 40] });
  }, [events, map]);

  return null;
}

type Props = {
  events: TournamentEvent[];
  badge: string;
};

export default function Map({ events, badge }: Props) {
  const mappedEvents = useMemo(
    () => events.filter((event) => event.lat !== null && event.lng !== null),
    [events],
  );

  return (
    <section className="relative mb-0 h-[240px] w-full overflow-hidden border-b-2 border-[var(--golf-border)] md:h-[360px]">
      <MapContainer
        center={[36, -98]}
        zoom={4}
        scrollWheelZoom={true}
        className="h-full w-full"
      >
        <TileLayer attribution={CARTO_ATTRIBUTION} url={CARTO_DARK_TILE_URL} />
        <FitToMarkers events={mappedEvents} />
        {mappedEvents.map((event) => {
          const live = event.status === "in_progress";
          const icon = createEventIcon(live, event.shortName, event.dateLabel);
          const anchor = `#${cardElementId(event.id)}`;
          const stColor = live ? "#dc2626" : "#2563eb";
          return (
            <Marker
              key={event.id}
              position={[event.lat as number, event.lng as number]}
              icon={icon}
            >
              <Popup className="golf-event-popup" closeButton={true}>
                <div
                  className="min-w-[170px] p-1"
                  style={{ fontFamily: "var(--font-inter), Inter, sans-serif" }}
                >
                  <div className="mb-1 text-[13px] font-bold text-zinc-900">{event.name}</div>
                  <div className="mb-1 text-[11px] text-zinc-600">{event.venueFullName}</div>
                  <div className="mb-1 text-[11px] text-zinc-600">{event.dateLabel}</div>
                  <div className="mb-1 text-[11px] font-semibold" style={{ color: stColor }}>
                    {event.statusLabel}
                  </div>
                  <a
                    href={anchor}
                    className="mt-1.5 block text-xs font-semibold text-[#1e4d2c] no-underline"
                  >
                    View details ↓
                  </a>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
      <div className="pointer-events-none absolute right-3 top-3 z-[500] rounded-lg border border-[var(--golf-border)] bg-[rgba(9,14,11,.88)] px-3.5 py-1.5 text-xs text-[var(--golf-muted)] backdrop-blur-sm">
        {badge}
      </div>
    </section>
  );
}
