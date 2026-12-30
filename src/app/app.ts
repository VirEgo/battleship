import { Component, signal, OnInit, effect } from '@angular/core';
import { FleetPlacementComponent } from './components/fleet-placement/fleet-placement.component';
import { CombatBoardsComponent, COMPACT_BATTLE_QUERY } from './components/combat-boards/combat-boards.component';
import { CommonModule } from '@angular/common';
import { ControlsComponent } from './components/controls/controls.component';
import { StatusComponent } from './components/status/status.component';
import { LobbyComponent } from './components/lobby/lobby.component';
import { MultiplayerGameComponent } from './components/multiplayer-game/multiplayer-game.component';
import { GameService } from './services/game.service';
import { MultiplayerService } from './services/multiplayer.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule, FleetPlacementComponent, CombatBoardsComponent,
    ControlsComponent, StatusComponent, LobbyComponent, MultiplayerGameComponent,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App implements OnInit {

  readonly gameMode = signal<'menu' | 'singleplayer' | 'multiplayer'>('menu');
  // A small/touch screen starts with the easy-to-tap chart; 3D is always one tap away.
  readonly use3D = signal(typeof window !== 'undefined' && !!window.matchMedia && !window.matchMedia(COMPACT_BATTLE_QUERY).matches);

  private connectionAttempt = 0;

  constructor(
    public gameService: GameService,
    public mpService: MultiplayerService,
  ) {
    let previousRoom: string | null = null;
    effect(() => {
      const room = this.mpService.roomCode();
      if (this.gameMode() === 'multiplayer' && (room || previousRoom)) this.updateRoomUrl(room);
      previousRoom = room;
    });
  }

  ngOnInit(): void {
    const url = new URL(window.location.href);
    const code = url.searchParams.get('room') ?? url.pathname.match(/\/game\/([a-z0-9]{6})\/?$/i)?.[1];
    if (code && /^[a-z0-9]{6}$/i.test(code)) void this.startMultiplayer(code.toUpperCase());
  }

  private updateRoomUrl(room: string | null): void {
    const url = new URL(window.location.href);
    url.pathname = url.pathname.replace(/\/game\/[a-z0-9]{6}\/?$/i, '/');
    if (room) url.searchParams.set('room', room);
    else url.searchParams.delete('room');
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url.href);
  }

  startSinglePlayer(): void {
    this.gameMode.set('singleplayer');
  }

  async startMultiplayer(code?: string): Promise<void> {
    const attempt = ++this.connectionAttempt;
    this.gameMode.set('multiplayer');
    try {
      await this.mpService.connect(code);
    } catch {
      return; // The lobby shows the connection error and lets the player retry.
    }
    if (code && attempt === this.connectionAttempt && this.gameMode() === 'multiplayer' && !this.mpService.roomCode()) this.mpService.joinRoom(code);
  }

  backToMenu(): void {
    ++this.connectionAttempt;
    this.onRestart();
    this.mpService.disconnect();
    this.updateRoomUrl(null);
    this.gameMode.set('menu');
  }

  onMpLeave(): void {
    this.backToMenu();
  }

  toggle3D(): void {
    this.use3D.update((v) => !v);
  }

  onStartGame(): void {
    this.gameService.startGame();
  }

  onPause(): void {
    this.gameService.pauseGame();
  }

  onResume(): void {
    this.gameService.resumeGame();
  }

  onRestart(): void {
    this.gameService.resetGame();
  }

  onNextLevel(): void {
    this.gameService.nextLevel();
  }
}
