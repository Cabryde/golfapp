export type OpenMeteoCurrent = {
  temperature_2m: number;
  weather_code: number;
  wind_speed_10m: number;
  wind_direction_10m: number;
  precipitation_probability?: number;
};

export function wxIcon(code: number): string {
  if (code === 0) return "☀️";
  if (code <= 3) return "⛅";
  if (code <= 48) return "🌫️";
  if (code <= 57) return "🌦️";
  if (code <= 67) return "🌧️";
  if (code <= 77) return "🌨️";
  if (code <= 82) return "🌦️";
  if (code <= 86) return "🌨️";
  return "⛈️";
}

export function wxDesc(code: number): string {
  if (code === 0) return "Clear sky";
  if (code === 1) return "Mostly clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code <= 48) return "Foggy";
  if (code <= 57) return "Drizzle";
  if (code <= 67) return "Rain";
  if (code <= 77) return "Snow";
  if (code <= 82) return "Rain showers";
  return "Thunderstorm";
}

export function windDirLabel(deg: number): string {
  return ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(deg / 45) % 8];
}

export async function fetchOpenMeteoCurrent(
  lat: number,
  lng: number,
  signal?: AbortSignal,
): Promise<OpenMeteoCurrent | null> {
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
      "&current=temperature_2m,weather_code,wind_speed_10m,wind_direction_10m,precipitation_probability" +
      "&temperature_unit=fahrenheit&wind_speed_unit=mph";
    const r = await fetch(url, { signal });
    if (!r.ok) return null;
    const d = (await r.json()) as { current?: OpenMeteoCurrent };
    return d.current ?? null;
  } catch {
    return null;
  }
}
