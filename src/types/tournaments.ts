export type TournamentStatus = "upcoming" | "in_progress" | "completed" | "unknown";

export type TournamentEvent = {
  id: string;
  name: string;
  venueName: string;
  dateLabel: string;
  status: TournamentStatus;
  statusLabel: string;
  detailUrl?: string;
  lat: number | null;
  lng: number | null;
};

export type TournamentApiResponse = {
  tourId: string;
  week: string;
  events: TournamentEvent[];
};
