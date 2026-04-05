export type TournamentStatus = "upcoming" | "in_progress" | "completed" | "unknown";

/** Raw ESPN status type name when present (e.g. STATUS_IN_PROGRESS). */
export type EspnStatusTypeName =
  | "STATUS_SCHEDULED"
  | "STATUS_IN_PROGRESS"
  | "STATUS_FINAL"
  | string;

export type TournamentCompetitor = {
  displayName: string;
  /** Numeric or string score value for sorting */
  scoreValue: number | null;
  scoreDisplay: string | null;
  positionDisplay: string | null;
  positionId: string | number | null;
  thru: number | null;
  linescores: Array<{ displayValue: string }>;
};

export type TournamentVenueAddress = {
  city?: string;
  state?: string;
  country?: string;
};

export type TournamentEvent = {
  id: string;
  tourId: string;
  name: string;
  shortName: string;
  venueName: string;
  venueFullName: string;
  venueAddress: TournamentVenueAddress | null;
  date: string | null;
  endDate: string | null;
  dateLabel: string;
  status: TournamentStatus;
  statusLabel: string;
  /** ESPN status.type.name when available */
  statusTypeName?: EspnStatusTypeName;
  detailUrl?: string;
  lat: number | null;
  lng: number | null;
  purse: string | null;
  competitors: TournamentCompetitor[];
};

export type TournamentApiResponse = {
  tourId: string;
  week: string;
  events: TournamentEvent[];
};

export const GOLF_TOURS = [
  { id: "pga", name: "PGA TOUR", color: "#1e4d8c", accent: "#60a5fa" },
  { id: "eur", name: "DP World Tour", color: "#1a4a28", accent: "#4ade80" },
  { id: "champ", name: "Champions", color: "#5c3a0a", accent: "#fbbf24" },
  { id: "lpga", name: "LPGA", color: "#5c0a3a", accent: "#f472b6" },
] as const;

export type GolfTourId = (typeof GOLF_TOURS)[number]["id"];
