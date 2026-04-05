import type { TournamentCompetitor } from "@/types/tournaments";

export type CompetitorRow = TournamentCompetitor & { displayPos: string };

function scoreKey(c: TournamentCompetitor): string | number {
  if (c.scoreValue !== null && Number.isFinite(c.scoreValue)) {
    return c.scoreValue;
  }
  return "\uffff";
}

export function computePositions(competitors: TournamentCompetitor[]): CompetitorRow[] {
  if (!competitors.length) return [];
  const sorted = [...competitors].sort((a, b) => {
    const sa = scoreKey(a);
    const sb = scoreKey(b);
    if (typeof sa === "number" && typeof sb === "number") return sa - sb;
    return String(sa).localeCompare(String(sb));
  });

  let pos = 1;
  const rows: CompetitorRow[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && scoreKey(sorted[i]) !== scoreKey(sorted[i - 1])) {
      pos = i + 1;
    }
    let displayPos = pos === i + 1 ? String(pos) : `T${pos}`;
    const sameCount = sorted.filter((s) => scoreKey(s) === scoreKey(sorted[i])).length;
    if (sameCount === 1) {
      displayPos = String(pos);
    }
    rows.push({ ...sorted[i], displayPos });
  }
  return rows;
}
