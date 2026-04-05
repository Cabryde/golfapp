const STORAGE_KEY = "golf_favorites";

export function getGolfFavorites(): string[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]") as string[];
  } catch {
    return [];
  }
}

export function saveGolfFavorites(favs: string[]) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(favs));
}

export function toggleGolfFavorite(name: string): string[] {
  const favs = [...getGolfFavorites()];
  const idx = favs.indexOf(name);
  if (idx >= 0) {
    favs.splice(idx, 1);
  } else {
    favs.push(name);
  }
  saveGolfFavorites(favs);
  return favs;
}

export function isGolfFavorite(name: string): boolean {
  return getGolfFavorites().includes(name);
}
