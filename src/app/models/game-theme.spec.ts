import { vi } from 'vitest';
import { initialGameTheme, saveGameTheme, seasonalTheme, THEME_STORAGE_KEY } from './game-theme';

describe('local holiday theme preference', () => {
  let previous: string | null;

  beforeEach(() => {
    previous = localStorage.getItem(THEME_STORAGE_KEY);
    localStorage.removeItem(THEME_STORAGE_KEY);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (previous === null) localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, previous);
  });

  it.each([
    [new Date(2026, 10, 30, 23, 59), 'classic'],
    [new Date(2026, 11, 1, 0, 0), 'new-year'],
    [new Date(2026, 11, 31, 23, 59), 'new-year'],
    [new Date(2027, 0, 1, 0, 0), 'new-year'],
    [new Date(2027, 0, 14, 23, 59), 'new-year'],
    [new Date(2027, 0, 15, 0, 0), 'classic'],
    [new Date(2027, 6, 1), 'classic'],
  ] as const)('uses the local date boundaries %s', (date, theme) => {
    expect(seasonalTheme(date)).toBe(theme);
    expect(initialGameTheme(date)).toBe(theme);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('respects explicit choices even in the opposite season', () => {
    const summer = new Date(2027, 6, 1);
    const winter = new Date(2026, 11, 30);
    saveGameTheme('classic');
    expect(initialGameTheme(winter)).toBe('classic');
    saveGameTheme('new-year');
    expect(initialGameTheme(summer)).toBe('new-year');
  });

  it('ignores malformed old preferences without overwriting them automatically', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'unrecognized');
    expect(initialGameTheme(new Date(2026, 11, 1))).toBe('new-year');
    expect(initialGameTheme(new Date(2027, 1, 1))).toBe('classic');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('unrecognized');
  });

  it('falls back to the calendar and never throws when storage is denied', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('Denied', 'SecurityError'); });
    expect(initialGameTheme(new Date(2026, 11, 31))).toBe('new-year');
    expect(initialGameTheme(new Date(2027, 0, 15))).toBe('classic');
    expect(() => saveGameTheme('classic')).not.toThrow();
  });

  it('does not duplicate writes when click and change represent the same choice', () => {
    const write = vi.spyOn(Storage.prototype, 'setItem');
    saveGameTheme('new-year');
    saveGameTheme('new-year');
    expect(write).toHaveBeenCalledExactlyOnceWith(THEME_STORAGE_KEY, 'new-year');
  });
});
