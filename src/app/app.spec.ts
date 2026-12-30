import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { App } from './app';
import { MultiplayerService } from './services/multiplayer.service';

describe('App shell', () => {
  let fixture: ComponentFixture<App>;
  let multiplayer: MultiplayerService;
  let previousLocation: string;
  let previousHistoryState: unknown;
  let base: HTMLBaseElement;
  let previousBase: string | null;
  let createdBase: boolean;

  beforeEach(() => {
    previousLocation = window.location.href;
    previousHistoryState = window.history.state;
    const existing = document.querySelector('base');
    createdBase = !existing;
    base = existing ?? document.createElement('base');
    previousBase = base.getAttribute('href');
    base.setAttribute('href', '/battleship/');
    if (createdBase) document.head.prepend(base);
    window.history.replaceState({}, '', '/battleship/');
    TestBed.configureTestingModule({ imports: [App] });
    multiplayer = TestBed.inject(MultiplayerService);
    vi.spyOn(multiplayer, 'connect').mockResolvedValue(undefined);
    vi.spyOn(multiplayer, 'joinRoom').mockImplementation(() => {});
    vi.spyOn(multiplayer, 'disconnect').mockImplementation(() => {});
  });

  afterEach(() => {
    fixture?.destroy();
    vi.restoreAllMocks();
    window.history.replaceState(previousHistoryState, '', previousLocation);
    if (createdBase) base.remove();
    else if (previousBase === null) base.removeAttribute('href');
    else base.setAttribute('href', previousBase);
  });

  function mount(path = '/battleship/'): App {
    window.history.replaceState({}, '', path);
    fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    fixture.detectChanges();
    return app;
  }

  it('stages and confirms the selected hull, including a one-cell submarine, and resets both board and editor', () => {
    const app = mount();
    app.startSinglePlayer();
    fixture.detectChanges();
    const screen: HTMLElement = fixture.nativeElement;
    const click = (selector: string) => {
      screen.querySelector<HTMLButtonElement>(selector)!.click();
      fixture.detectChanges();
    };
    click('app-board app-cell button.cell');
    expect(app.gameService.playerBoard().ships).toHaveLength(0);
    click('[data-action="apply"]');
    expect(app.gameService.playerBoard().ships[0].size).toBe(4);
    click('[data-ship-id="6"]');
    screen.querySelectorAll<HTMLButtonElement>('app-board button.cell')[44].click();
    fixture.detectChanges();
    click('[data-action="apply"]');
    expect(app.gameService.playerBoard().ships.map(s => s.size)).toEqual([4, 1]);
    app.onRestart();
    fixture.detectChanges();
    expect(app.gameService.playerBoard().ships).toHaveLength(0);
    expect(screen.querySelector('[data-ship-id="0"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(screen.querySelector<HTMLButtonElement>('[data-action="apply"]')!.disabled).toBe(true);
  });

  it('uses the 2D board exclusively throughout single-player placement and battle', () => {
    const app = mount();
    app.startSinglePlayer();
    fixture.detectChanges();
    const screen: HTMLElement = fixture.nativeElement;
    const expect2D = () => {
      expect(screen.querySelectorAll('app-board').length).toBeGreaterThan(0);
      expect(screen.querySelector('app-board3d, canvas, .mode-btn')).toBeNull();
    };
    expect2D();
    const placementScroll = screen.querySelector<HTMLElement>('.game-scroll')!;
    placementScroll.scrollTop = 320;
    screen.querySelector<HTMLButtonElement>('[data-action="shuffle"]')!.click();
    fixture.detectChanges();
    screen.querySelector<HTMLButtonElement>('[data-action="confirm"]')!.click();
    fixture.detectChanges();
    expect(app.gameService.phase()).toBe('playing');
    expect2D();
    const battleScroll = screen.querySelector<HTMLElement>('.game-scroll')!;
    expect(battleScroll).not.toBe(placementScroll);
    expect(battleScroll.scrollTop).toBe(0);
    app.onPause();
    fixture.detectChanges();
    expect(screen.querySelector('.game-scroll')).toBe(battleScroll);
    app.onResume();
    fixture.detectChanges();
    expect(screen.querySelector('.game-scroll')).toBe(battleScroll);
    app.onRestart();
    fixture.detectChanges();
    expect(screen.querySelector('.game-scroll')).not.toBe(battleScroll);
    expect(screen.querySelector<HTMLElement>('.game-scroll')!.scrollTop).toBe(0);
  });

  it('opens a nested invite and joins exactly once after a successful connection', async () => {
    const room = signal<string | null>(null);
    vi.spyOn(multiplayer, 'roomCode').mockImplementation(room);
    const app = mount('/battleship/?room=abc123&lang=ru#game');
    await fixture.whenStable();
    expect(app.gameMode()).toBe('multiplayer');
    expect(multiplayer.connect).toHaveBeenCalledWith('ABC123');
    expect(multiplayer.joinRoom).toHaveBeenCalledExactlyOnceWith('ABC123');

    room.set('ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(window.location.pathname).toBe('/battleship/');
    expect(new URL(window.location.href).searchParams.get('room')).toBe('ABC123');
    expect(new URL(window.location.href).searchParams.get('lang')).toBe('ru');
    expect(window.location.hash).toBe('#game');
  });

  it('does not rejoin a restored room, and clears only the room part of the invite on Back', async () => {
    const room = signal<string | null>(null);
    vi.spyOn(multiplayer, 'roomCode').mockImplementation(room);
    vi.mocked(multiplayer.connect).mockImplementation(async () => { room.set('ABC123'); });
    const app = mount('/battleship/game/ABC123?lang=ru#invite');
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(multiplayer.connect).toHaveBeenCalledWith('ABC123');
    expect(multiplayer.joinRoom).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/battleship/');
    expect(new URL(window.location.href).searchParams.get('room')).toBe('ABC123');
    app.backToMenu();
    fixture.detectChanges();
    expect(app.gameMode()).toBe('menu');
    expect(window.location.pathname).toBe('/battleship/');
    expect(window.location.search).toBe('?lang=ru');
    expect(window.location.hash).toBe('#invite');
  });

  it('does not join an invited room if Back is pressed before the connection completes', async () => {
    let finishConnection!: () => void;
    vi.mocked(multiplayer.connect).mockReturnValue(new Promise<void>(resolve => { finishConnection = resolve; }));
    const app = mount();
    const pending = app.startMultiplayer('ABC123');
    app.backToMenu();
    finishConnection();
    await pending;
    fixture.detectChanges();
    expect(multiplayer.disconnect).toHaveBeenCalledOnce();
    expect(multiplayer.joinRoom).not.toHaveBeenCalled();
    expect(app.gameMode()).toBe('menu');
    expect(new URL(window.location.href).searchParams.has('room')).toBe(false);
  });

  it('ignores a previous invitation that completes after a new invitation has started', async () => {
    let finishOld!: () => void;
    let finishNew!: () => void;
    vi.mocked(multiplayer.connect)
      .mockReturnValueOnce(new Promise<void>(resolve => { finishOld = resolve; }))
      .mockReturnValueOnce(new Promise<void>(resolve => { finishNew = resolve; }));
    const app = mount();
    const previous = app.startMultiplayer('ABC123');
    app.backToMenu();
    const current = app.startMultiplayer('DEF456');

    finishOld();
    await previous;
    expect(multiplayer.joinRoom).not.toHaveBeenCalled();
    finishNew();
    await current;
    expect(multiplayer.joinRoom).toHaveBeenCalledExactlyOnceWith('DEF456');
    expect(app.gameMode()).toBe('multiplayer');
  });

  it('keeps the lobby accessible after a connection error', async () => {
    const message = 'Network unavailable';
    vi.spyOn(multiplayer, 'message').mockReturnValue(message);
    vi.mocked(multiplayer.connect).mockRejectedValue(new Error(message));
    const app = mount();
    await app.startMultiplayer('ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(app.gameMode()).toBe('multiplayer');
    expect(fixture.nativeElement.querySelector('app-lobby')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-lobby').textContent).toContain(message);
    expect(fixture.nativeElement.querySelector('app-lobby .join-group input').value).toBe('ABC123');
    expect(multiplayer.joinRoom).not.toHaveBeenCalled();
  });
});
