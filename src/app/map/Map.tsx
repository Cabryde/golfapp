"use client";

import "leaflet/dist/leaflet.css";
import { divIcon, LatLngBounds } from "leaflet";
import { useEffect, useMemo } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import type { TournamentEvent } from "@/types/tournaments";

const CARTO_DARK_TILE_URL =
  "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";
const CARTO_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';

const markerIcon = divIcon({
  className: "event-marker",
  html: '<span class="event-marker-dot"></span>',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

function FitToMarkers({ events }: { events: TournamentEvent[] }) {
  const map = useMap();

  useEffect(() => {
    if (events.length === 0) {
      map.setView([30, -20], 2);
      return;
    }

    const points = events
      .filter((event) => event.lat !== null && event.lng !== null)
      .map((event) => [event.lat as number, event.lng as number] as [number, number]);

    if (points.length === 0) {
      map.setView([30, -20], 2);
      return;
    }

    if (points.length === 1) {
      map.setView(points[0], 6);
      return;
    }

    map.fitBounds(new LatLngBounds(points), { padding: [35, 35] });
  }, [events, map]);

  return null;
}

const statusClassByType: Record<TournamentEvent["status"], string> = {
  upcoming: "text-blue-600",
  in_progress: "text-emerald-600",
  completed: "text-zinc-500",
  unknown: "text-zinc-500",
};

export default function Map({ events }: { events: TournamentEvent[] }) {
  const mappedEvents = useMemo(
    () => events.filter((event) => event.lat !== null && event.lng !== null),
    [events],
  );

  return (
    <section className="mb-8 w-full h-[240px] md:h-[360px] overflow-hidden rounded-xl border border-zinc-800">
      <MapContainer
        center={[30, -20]}
        zoom={2}
        scrollWheelZoom={true}
        className="h-full w-full"
      >
        <TileLayer attribution={CARTO_ATTRIBUTION} url={CARTO_DARK_TILE_URL} />
        <FitToMarkers events={mappedEvents} />
        {mappedEvents.map((event) => (
          <Marker key={event.id} position={[event.lat as number, event.lng as number]} icon={markerIcon}>
            <Popup className="event-popup" closeButton={true}>
              <div className="relative w-[240px] rounded-2xl bg-white p-1">
                <h3 className="pr-6 text-2xl font-semibold text-zinc-800">{event.name}</h3>
                <p className="mt-1 text-lg text-zinc-600">{event.venueName}</p>
                <p className="mt-1 text-lg text-zinc-600">{event.dateLabel}</p>
                <p className={`mt-1 text-[28px] font-semibold ${statusClassByType[event.status]}`}>
                  {event.statusLabel}
                </p>
                {event.detailUrl ? (
                  <a
                    href={event.detailUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex text-2xl font-semibold text-emerald-700 hover:text-emerald-600"
                  >
                    View details ↓
                  </a>
                ) : (
                  <span className="mt-1 inline-flex text-2xl font-semibold text-zinc-400">
                    Details unavailable
                  </span>
                )}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </section>
  );
}
