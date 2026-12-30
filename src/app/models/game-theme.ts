export type GameTheme = 'classic' | 'new-year';

export const THEME_STORAGE_KEY = 'battleship.theme';

// Use the player's local calendar. Automatic selection never overwrites an
// explicit preference, including a choice made during the holiday season.
export function seasonalTheme(date: Date = new Date()): GameTheme {
  const month = date.getMonth();
  return month === 11 || (month === 0 && date.getDate() <= 14) ? 'new-year' : 'classic';
}

export function initialGameTheme(date: Date = new Date()): GameTheme {
  try {
    const stored = globalThis.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'classic' || stored === 'new-year') return stored;
  } catch {
    // Storage can be blocked (private browsing, policy, disabled cookies).
  }
  return seasonalTheme(date);
}

export function saveGameTheme(theme: GameTheme): void {
  try {
    const storage = globalThis.localStorage;
    if (storage.getItem(THEME_STORAGE_KEY) !== theme) storage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // The selected theme remains usable for the current page.
  }
}
