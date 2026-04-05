export type CourseInfo = {
  desc: string;
  par: number;
  yardage: string;
  designer: string;
  opened: number;
};

export const GOLF_COURSES: Record<string, CourseInfo> = {
  "augusta national": {
    desc: "Home of The Masters since 1934. Amen Corner (11–13), flowering azaleas, and the most coveted invitation in sport. Designed by MacKenzie & Bobby Jones.",
    par: 72,
    yardage: "7,475 yds",
    designer: "MacKenzie & Jones",
    opened: 1932,
  },
  "pebble beach": {
    desc: "Clifftop links along Monterey Bay. The oceanside 18th — into the prevailing wind — is among the great finishing holes in golf. Regular US Open host.",
    par: 72,
    yardage: "7,075 yds",
    designer: "Neville & Grant",
    opened: 1919,
  },
  "torrey pines": {
    desc: "Municipal masterpiece overlooking the Pacific. The South Course hosted Tiger’s 2008 US Open playoff win. Exposed to Pacific winds; unforgiving when conditions turn.",
    par: 72,
    yardage: "7,765 yds",
    designer: "William Bell",
    opened: 1957,
  },
  "tpc sawgrass": {
    desc: "Home of The Players Championship. The island-green par-3 17th is the most replicated — and most feared — hole in professional golf. 100,000+ balls lost here annually.",
    par: 72,
    yardage: "7,215 yds",
    designer: "Pete Dye",
    opened: 1980,
  },
  riviera: {
    desc: '"The Riviera of America." Kikuyu rough, a bunker in the middle of the 10th fairway, and decades of Hollywood glamour. Ben Hogan’s home course in his 1940s prime.',
    par: 71,
    yardage: "7,322 yds",
    designer: "George Thomas",
    opened: 1927,
  },
  "bay hill": {
    desc: "Arnold Palmer’s home course in Orlando. The King’s Invitational. Holes 17 and 18 consistently produce the highest scoring stretch on the PGA TOUR schedule.",
    par: 72,
    yardage: "7,466 yds",
    designer: "Dick Wilson",
    opened: 1961,
  },
  "muirfield village": {
    desc: "Jack Nicklaus’s Ohio masterpiece, co-designed with Pete Dye. Tight tree-lined fairways, false-front greens, and Scioto Creek lurking throughout. Home of the Memorial.",
    par: 72,
    yardage: "7,392 yds",
    designer: "Nicklaus & Dye",
    opened: 1974,
  },
  kapalua: {
    desc: "Opens the season each January on Maui. Built on a former pineapple plantation. The Plantation Course’s strong tradewinds and dramatic elevation changes defy conventional scoring.",
    par: 73,
    yardage: "7,596 yds",
    designer: "Coore & Crenshaw",
    opened: 1991,
  },
  waialae: {
    desc: "Classic Seth Raynor design near Diamond Head, Honolulu. The Sony Open in Hawaii. Calm conditions and receptive greens typically produce low scoring and course-record contention.",
    par: 70,
    yardage: "7,044 yds",
    designer: "Seth Raynor",
    opened: 1927,
  },
  "bethpage black": {
    desc: 'New York public course with a warning sign: "Extremely difficult — recommended only for highly skilled golfers." It means it. Hosted two US Opens and the 2019 PGA Championship.',
    par: 71,
    yardage: "7,468 yds",
    designer: "Joseph Burbeck",
    opened: 1936,
  },
  congressional: {
    desc: "Washington D.C. institution. Four US Opens held here, most recently 2011. The 10th over water and the brutally long finishing stretch test every club in the bag.",
    par: 70,
    yardage: "7,600 yds",
    designer: "Devereux Emmet",
    opened: 1924,
  },
  "tpc scottsdale": {
    desc: "The Waste Management Phoenix Open’s home. The par-3 16th is fully enclosed by grandstands and holds 20,000 spectators — loudest hole in golf. A true party-meets-sport experience.",
    par: 71,
    yardage: "7,216 yds",
    designer: "Tom Weiskopf & Jay Morrish",
    opened: 1987,
  },
  "shadow creek": {
    desc: "Steve Wynn’s ultra-private Las Vegas oasis. Streams, waterfalls, and pine trees carved from the Nevada desert. Occasionally hosts the CJ Cup at Shadow Creek.",
    par: 72,
    yardage: "7,560 yds",
    designer: "Tom Fazio",
    opened: 1990,
  },
  "harbour town": {
    desc: "Pete Dye’s South Carolina gem on Hilton Head. Tight fairways, small greens, and Calibogue Sound. The RBC Heritage’s lighthouse 18th is one of the game’s most photogenic finishers.",
    par: 71,
    yardage: "7,099 yds",
    designer: "Pete Dye & Jack Nicklaus",
    opened: 1969,
  },
  "quail hollow": {
    desc: 'Charlotte’s crown jewel. Host of the Wells Fargo Championship and the 2017 PGA Championship. "The Green Mile" — holes 16–18 — is among the toughest three-hole stretch on tour.',
    par: 71,
    yardage: "7,521 yds",
    designer: "George Cobb",
    opened: 1961,
  },
  colonial: {
    desc: "Fort Worth classic. Ben Hogan’s home course where he won five times. The Crowne Plaza Invitational / Charles Schwab Challenge is one of tour’s most atmospheric events.",
    par: 70,
    yardage: "7,209 yds",
    designer: "John Bredemus",
    opened: 1936,
  },
};

export function courseKeyFromVenueName(venueName: string): string | null {
  if (!venueName) return null;
  const v = venueName.toLowerCase();
  return (
    Object.keys(GOLF_COURSES).find(
      (k) => v.includes(k) || k.split(" ").every((w) => v.includes(w)),
    ) ?? null
  );
}
