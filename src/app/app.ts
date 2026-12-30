import { Component, ViewChild, signal, OnInit, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BoardComponent } from './components/board/board.component';
import { Board3dComponent } from './components/board3d/board3d.component';
import { Board3dOverlayComponent } from './components/board3d/board3d-overlay.component';
import { ControlsComponent } from './components/controls/controls.component';
import { StatusComponent } from './components/status/status.component';
import { LobbyComponent } from './components/lobby/lobby.component';
import { MultiplayerGameComponent } from './components/multiplayer-game/multiplayer-game.component';
import { GameService } from './services/game.service';
import { MultiplayerService } from './services/multiplayer.service';
import { Cell } from './models/cell.model';
import { ShipType, SHIP_CONFIGS } from './models/ship.model';
import { BOARD_SIZE } from './models/board.model';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule, BoardComponent, Board3dComponent, Board3dOverlayComponent,
    ControlsComponent, StatusComponent, LobbyComponent, MultiplayerGameComponent,
  ],
  template: `
    @if (gameMode() === 'menu') {
      <div class="menu">
        <div class="menu-bg" aria-hidden="true">
          <div class="radar-ring" style="--i: 1"></div>
          <div class="radar-ring" style="--i: 2"></div>
          <div class="radar-ring" style="--i: 3"></div>
          <div class="radar-sweep"></div>
          <div class="radar-dot" style="--x: 0.3; --y: 0.4; --d: 2s"></div>
          <div class="radar-dot" style="--x: 0.7; --y: 0.3; --d: 3.5s"></div>
          <div class="radar-dot" style="--x: 0.5; --y: 0.7; --d: 5s"></div>
        </div>
        <div class="menu-body">
          <div class="menu-brand">
            <svg class="menu-emblem" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="5" r="3"/><line x1="12" y1="22" x2="12" y2="8"/><path d="M5 12H2a10 10 0 0 0 20 0h-3"/>
            </svg>
            <h1 class="menu-title">Морской<br>бой</h1>
            <p class="menu-sub">Стратегическая морская игра</p>
          </div>
          <div class="menu-buttons">
            <button class="menu-btn" (click)="startSinglePlayer()">
              <svg class="menu-btn-icon" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="6" x2="10" y1="11" y2="11"/><line x1="8" y1="9" x2="8" y2="13"/><line x1="15" x2="15.01" y1="12" y2="12"/><line x1="18" x2="18.01" y1="10" y2="10"/>
                <path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z"/>
              </svg>
              <span class="menu-btn-label">Один игрок</span>
              <span class="menu-btn-desc">Против искусственного интеллекта</span>
            </button>
            <button class="menu-btn" (click)="startMultiplayer()">
              <svg class="menu-btn-icon" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
              <span class="menu-btn-label">Два игрока</span>
              <span class="menu-btn-desc">Онлайн мультиплеер</span>
            </button>
          </div>
        </div>
      </div>
    }

    @if (gameMode() === 'singleplayer') {
      <div class="game">
        <header class="topbar">
          <div class="topbar-left">
            <svg class="topbar-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="5" r="3"/><line x1="12" y1="22" x2="12" y2="8"/><path d="M5 12H2a10 10 0 0 0 20 0h-3"/>
            </svg>
            <h1 class="topbar-title">Морской бой</h1>
          </div>
          <div class="topbar-center">
            <app-status
              [message]="gameService.message()"
              [isPlayerTurn]="gameService.isPlayerTurn()"
              [phase]="gameService.phase()"
            />
          </div>
          <div class="topbar-right">
            <button
              class="mode-btn"
              [class.active]="use3D()"
              (click)="toggle3D()"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
                <polyline points="3.27 6.96 12 12.01 20.73 6.96"/>
                <line x1="12" y1="22.08" x2="12" y2="12"/>
              </svg>
              {{ use3D() ? '3D' : '2D' }}
            </button>
            <button class="btn-ghost" (click)="backToMenu()">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
                <polyline points="9 22 9 12 15 12 15 22"/>
              </svg>
              <span class="btn-ghost-text">Меню</span>
            </button>
          </div>
        </header>

        @if (gameService.isPaused()) {
          <div class="pause-overlay">
            <div class="pause-card">
              <div class="pause-title">Пауза</div>
              <p class="pause-hint">Игра приостановлена</p>
              <button class="btn-primary" (click)="onResume()">Продолжить</button>
            </div>
          </div>
        }

        <div class="arena">
          <div class="boards">
            <div class="board-section">
              @if (use3D()) {
                <app-board3d
                  #playerBoard3d
                  [board]="gameService.playerBoard()"
                  label="Ваш флот"
                  [clickable]="gameService.phase() === 'placement'"
                  [isEnemy]="false"
                  [placementPreview]="placementPreviewCells()"
                  (cellClicked)="onPlayerBoardClick($event)"
                  (cellHovered)="onPlayerBoardHover($event)"
                  (cellLeft)="onPlayerBoardLeave()"
                />
              } @else {
                <app-board
                  #playerBoard
                  [board]="gameService.playerBoard()"
                  label="Ваш флот"
                  [clickable]="gameService.phase() === 'placement'"
                  (cellClicked)="onPlayerBoardClick($event)"
                  (cellHovered)="onPlayerBoardHover($event)"
                  (cellLeft)="onPlayerBoardLeave($event)"
                />
              }
            </div>
            <div class="board-section">
              @if (use3D()) {
                <app-board3d
                  [board]="gameService.aiBoard()"
                  label="Флот противника"
                  [clickable]="gameService.phase() === 'playing' && gameService.isPlayerTurn()"
                  [isEnemy]="true"
                  (cellClicked)="onAiBoardClick($event)"
                />
              } @else {
                <app-board
                  [board]="gameService.aiBoard()"
                  label="Флот противника"
                  [clickable]="gameService.phase() === 'playing' && gameService.isPlayerTurn()"
                  [isEnemy]="true"
                  (cellClicked)="onAiBoardClick($event)"
                />
              }
            </div>
            @if (use3D()) {
              <app-board3d-overlay
                [playerHealth]="gameService.playerHealth()"
                [aiHealth]="gameService.aiHealth()"
                [score]="gameService.score()"
                [level]="gameService.level()"
                [message]="gameService.message()"
                [phase]="gameService.phase()"
                [isPlayerTurn]="gameService.isPlayerTurn()"
                [difficulty]="gameService.difficulty()"
                [playerShots]="gameService.playerShots()"
                [aiShots]="gameService.aiShots()"
                [playerHits]="gameService.playerHits()"
                [aiHits]="gameService.aiHits()"
              />
            }
          </div>

          <app-controls
            [phase]="gameService.phase()"
            [selectedSize]="selectedSize()"
            [isHorizontal]="isHorizontal()"
            [difficulty]="gameService.difficulty()"
            [canStart]="gameService.canStartGame()"
            [shipsCount]="gameService.playerBoard().ships.length"
            [playerShots]="gameService.playerShots()"
            [playerHits]="gameService.playerHits()"
            [aiShots]="gameService.aiShots()"
            [aiHits]="gameService.aiHits()"
            [playerHealth]="gameService.playerHealth()"
            [aiHealth]="gameService.aiHealth()"
            [score]="gameService.score()"
            [level]="gameService.level()"
            [winner]="gameService.winner()"
            (sizeSelect)="onSizeSelect($event)"
            (orientationToggle)="onOrientationToggle()"
            (difficultyChange)="onDifficultyChange($event)"
            (randomize)="onRandomize()"
            (startGame)="onStartGame()"
            (pause)="onPause()"
            (resume)="onResume()"
            (restart)="onRestart()"
            (nextLevel)="onNextLevel()"
          />
        </div>
      </div>
    }

    @if (gameMode() === 'multiplayer') {
      @if (mpService.phase() === 'idle' || mpService.phase() === 'waiting' || mpService.phase() === 'lobby') {
        <div class="mp-screen">
          <app-lobby (onBack)="backToMenu()">
            @if (mpService.phase() !== 'idle' && mpService.phase() !== 'waiting') {
              <app-multiplayer-game (onLeave)="onMpLeave()" />
            }
          </app-lobby>
        </div>
      } @else {
        <app-multiplayer-game (onLeave)="onMpLeave()" />
      }
    }
  `,
  styles: [`
    :host {
      --bg: #1e1a16;
      --surface: #2a2420;
      --surface-alt: #22201c;
      --border: rgba(80, 70, 55, 0.5);
      --border-strong: rgba(100, 85, 65, 0.6);
      --accent: #d4918a;
      --accent-hover: #c07060;
      --gold: #e8c4a0;
      --danger: #c05050;
      --success: #7cb89e;
      --text: #e8ddd0;
      --text-secondary: #a09080;
      --text-tertiary: #706050;
      --radius-sm: 6px;
      --radius-md: 10px;
      --radius-lg: 16px;
      display: block;
      width: 100vw;
      height: 100vh;
      height: 100dvh;
      overflow: hidden;
      background: var(--bg);
      color: var(--text);
    }

    .menu {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
      overflow: hidden;
      background: linear-gradient(180deg, #2a2218 0%, #241e16 50%, #1e1a14 100%);
    }

    .menu-bg {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
    }

    .radar-ring {
      position: absolute;
      width: min(80vw, 600px);
      height: min(80vw, 600px);
      border-radius: 50%;
      border: 1px solid rgba(100, 85, 65, calc(0.3 / var(--i)));
      animation: radarPulse 4s ease-in-out calc(var(--i) * 0.8s) infinite;
    }

    .radar-sweep {
      position: absolute;
      width: min(80vw, 600px);
      height: min(80vw, 600px);
      border-radius: 50%;
      background: conic-gradient(
        from 0deg,
        transparent 0%,
        rgba(192, 112, 96, 0.06) 30%,
        rgba(192, 112, 96, 0.1) 50%,
        transparent 70%
      );
      animation: radarSweep 4s linear infinite;
    }

    .radar-dot {
      position: absolute;
      width: 4px;
      height: 4px;
      border-radius: 50%;
      background: var(--accent);
      left: calc(var(--x) * 100%);
      top: calc(var(--y) * 100%);
      animation: radarBlip var(--d) ease-out infinite;
      box-shadow: 0 0 6px var(--accent);
    }

    @keyframes radarPulse {
      0%, 100% { opacity: 0.3; transform: scale(0.95); }
      50% { opacity: 0.6; transform: scale(1); }
    }

    @keyframes radarSweep {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }

    @keyframes radarBlip {
      0% { opacity: 0; transform: scale(0); }
      20% { opacity: 1; transform: scale(1); }
      100% { opacity: 0; transform: scale(0); }
    }

    .menu-body {
      position: relative;
      z-index: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 48px;
      text-align: center;
    }

    .menu-brand {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
    }

    .menu-emblem {
      width: 40px;
      height: 40px;
      margin-bottom: 8px;
      filter: drop-shadow(0 0 20px rgba(192, 112, 96, 0.3));
      color: #c07060;
    }

    .menu-title {
      font-size: clamp(40px, 10vw, 72px);
      font-weight: 800;
      line-height: 1.1;
      text-transform: uppercase;
      letter-spacing: 8px;
      color: #e8ddd0;
      text-shadow: none;
    }

    .menu-sub {
      font-size: clamp(13px, 2vw, 16px);
      color: #807060;
      letter-spacing: 3px;
      text-transform: uppercase;
      margin-top: 8px;
    }

    .menu-buttons {
      display: flex;
      gap: 16px;
      flex-wrap: wrap;
      justify-content: center;
    }

    .menu-btn {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 28px 40px;
      background: #3a3228;
      border: 1px solid rgba(100, 85, 65, 0.4);
      border-radius: var(--radius-lg);
      cursor: pointer;
      transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
      min-width: 200px;
      text-align: center;
      box-shadow: 0 4px 20px rgba(38, 70, 83, 0.06);
    }

    .menu-btn:hover {
      border-color: #c07060;
      background: #403830;
      transform: translateY(-4px);
      box-shadow: 0 12px 40px rgba(192, 112, 96, 0.15);
    }

    .menu-btn:active {
      transform: translateY(-2px);
    }

    .menu-btn-icon {
      width: 36px;
      height: 36px;
      margin-bottom: 4px;
      color: #c07060;
    }

    .menu-btn-label {
      font-size: 18px;
      font-weight: 700;
      color: #e8ddd0;
    }

    .menu-btn-desc {
      font-size: 12px;
      color: #807060;
    }

    .game {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 16px;
      border-bottom: 1px solid rgba(100, 85, 65, 0.4);
      background: rgba(42, 34, 24, 0.95);
      backdrop-filter: blur(12px);
      flex-shrink: 0;
      gap: 12px;
    }

    .topbar-left {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .topbar-icon {
      width: 18px;
      height: 18px;
      color: #c07060;
      flex-shrink: 0;
    }

    .topbar-title {
      font-size: clamp(14px, 2vw, 18px);
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 3px;
      margin: 0;
      color: #e8ddd0;
    }

    .topbar-center {
      display: flex;
      align-items: center;
      justify-content: center;
      flex: 1;
    }

    .topbar-right {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .mode-btn {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 14px;
      border: 1px solid rgba(100, 85, 65, 0.4);
      background: #3a3228;
      color: #a09080;
      border-radius: var(--radius-sm);
      cursor: pointer;
      font-size: 13px;
      font-weight: 600;
      transition: all 0.2s;
      min-height: 36px;
    }

    .mode-btn:hover {
      border-color: #807060;
      color: #e8ddd0;
    }

    .mode-btn.active {
      background: rgba(192, 112, 96, 0.15);
      border-color: #c07060;
      color: #c07060;
    }

    .mode-btn svg {
      flex-shrink: 0;
    }

    .btn-ghost {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 14px;
      border: 1px solid transparent;
      background: transparent;
      color: #807060;
      border-radius: var(--radius-sm);
      cursor: pointer;
      font-size: 13px;
      font-weight: 600;
      transition: all 0.2s;
      min-height: 36px;
    }

    .btn-ghost:hover {
      color: #e8ddd0;
      background: rgba(232, 221, 208, 0.06);
    }

    @media (max-width: 600px) {
      .btn-ghost-text { display: none; }
      .topbar-title { letter-spacing: 1px; }
    }

    .arena {
      flex: 1;
      display: grid;
      grid-template-columns: 1fr 240px;
      gap: 0;
      overflow: hidden;
      min-height: 0;
    }

    .boards {
      position: relative;
      display: flex;
      gap: 8px;
      padding: 8px;
      justify-content: center;
      align-items: stretch;
      overflow: hidden;
      min-width: 0;
      min-height: 0;
    }

    .board-section {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-width: 0;
      max-width: calc(50% - 4px);
      min-height: 0;
      height: 100%;
    }

    .pause-overlay {
      position: fixed;
      inset: 0;
      background: rgba(42, 34, 24, 0.9);
      backdrop-filter: blur(16px);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }

    .pause-card {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      padding: 48px;
      background: #3a3228;
      border: 1px solid rgba(100, 85, 65, 0.4);
      border-radius: var(--radius-lg);
      text-align: center;
    }

    .pause-title {
      font-size: clamp(32px, 8vw, 48px);
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 8px;
      color: #e8ddd0;
      animation: pausePulse 2s ease-in-out infinite;
    }

    .pause-hint {
      color: #807060;
      font-size: 14px;
    }

    @keyframes pausePulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.6; }
    }

    .btn-primary {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 12px 28px;
      border: none;
      border-radius: var(--radius-md);
      background: #c07060;
      color: #e8ddd0;
      font-size: 15px;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;
      min-height: 44px;
    }

    .btn-primary:hover {
      background: #a86050;
      transform: translateY(-2px);
      box-shadow: 0 6px 24px rgba(192, 112, 96, 0.3);
    }

    .mp-screen {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }

    @media (max-width: 800px) {
      .arena {
        grid-template-columns: 1fr;
        grid-template-rows: 1fr auto;
      }

      .boards {
        flex-direction: column;
        align-items: stretch;
      }

      .board-section {
        max-width: 100%;
        min-height: 200px;
        max-height: 50vh;
      }

      .menu-buttons {
        flex-direction: column;
        align-items: center;
      }

      .menu-btn {
        width: 100%;
        max-width: 260px;
      }
    }
  `]
})
export class App implements OnInit {
  @ViewChild('playerBoard') playerBoardComponent!: BoardComponent;
  @ViewChild('playerBoard3d') playerBoard3dComponent!: Board3dComponent;

  gameMode = signal<'menu' | 'singleplayer' | 'multiplayer'>('menu');
  selectedSize = signal(5);
  isHorizontal = signal(true);
  use3D = signal(true);
  placementPreviewCells = signal<{ row: number; col: number }[]>([]);
  private shipIndex = 0;
  private placedShips = new Set<number>();
  private lastAiHealth?: number;
  private lastPlayerHealth?: number;
  private animatedHits = new Set<string>();

  constructor(
    public gameService: GameService,
    public mpService: MultiplayerService,
  ) {
    effect(() => {
      const phase = this.gameService.phase();
      if (phase !== 'placement') {
        this.playerBoard3dComponent?.setGamePhase(phase === 'gameOver' ? 'gameover' : phase);
      }
    });

    effect(() => {
      const aiHealth = this.gameService.aiHealth();
      const shots = this.gameService.playerShots();
      if (shots > 0 && this.lastAiHealth !== undefined && aiHealth < this.lastAiHealth) {
        this.triggerHitEffect(false);
      }
      this.lastAiHealth = aiHealth;
    });

    effect(() => {
      const playerHealth = this.gameService.playerHealth();
      const shots = this.gameService.aiShots();
      if (shots > 0 && this.lastPlayerHealth !== undefined && playerHealth < this.lastPlayerHealth) {
        this.triggerHitEffect(true);
      }
      this.lastPlayerHealth = playerHealth;
    });
  }

  ngOnInit(): void {
    const path = window.location.pathname;
    const match = path.match(/^\/game\/([A-Z0-9]{6})$/i);
    if (match) {
      this.joinByCode(match[1].toUpperCase());
    }
  }

  private async joinByCode(code: string): Promise<void> {
    try {
      await this.mpService.connect();
      this.gameMode.set('multiplayer');
      this.mpService.joinRoom(code);
    } catch {
      this.mpService['state'].update(s => ({ ...s, message: 'Не удалось подключиться к серверу' }));
    }
  }

  startSinglePlayer(): void {
    this.gameMode.set('singleplayer');
  }

  async startMultiplayer(): Promise<void> {
    try {
      await this.mpService.connect();
      this.gameMode.set('multiplayer');
    } catch {
      this.mpService['state'].update(s => ({ ...s, message: 'Не удалось подключиться к серверу' }));
    }
  }

  backToMenu(): void {
    this.gameService.resetGame();
    this.mpService.disconnect();
    this.placedShips.clear();
    this.animatedHits.clear();
    this.shipIndex = 0;
    this.selectedSize.set(SHIP_CONFIGS[0].size);
    this.isHorizontal.set(true);
    this.gameMode.set('menu');
  }

  onMpLeave(): void {
    window.history.pushState({}, '', '/');
    this.gameMode.set('menu');
  }

  toggle3D(): void {
    this.use3D.update((v) => !v);
  }

  onPlayerBoardClick(cell: Cell): void {
    if (this.gameService.phase() !== 'placement') return;

    const board = this.gameService.playerBoard();
    const size = this.selectedSize();
    const type = SHIP_CONFIGS[this.shipIndex]?.type as ShipType;

    if (this.gameService.placeShip(board, cell.row, cell.col, size, type, this.isHorizontal(), this.shipIndex)) {
      this.placedShips.add(this.shipIndex);
      this.shipIndex = Math.min(this.shipIndex + 1, SHIP_CONFIGS.length - 1);
      this.selectedSize.set(SHIP_CONFIGS[this.shipIndex].size);
      this.playerBoardComponent?.clearPreview();
      this.placementPreviewCells.set([]);
      this.playerBoard3dComponent?.refreshShips();
    }
  }

  onPlayerBoardHover(cell: Cell): void {
    if (this.gameService.phase() !== 'placement') return;

    const board = this.gameService.playerBoard();
    const size = this.selectedSize();
    const isHorizontal = this.isHorizontal();

    const previewCells: { row: number; col: number }[] = [];
    for (let i = 0; i < size; i++) {
      const r = isHorizontal ? cell.row : cell.row + i;
      const c = isHorizontal ? cell.col + i : cell.col;
      if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
        previewCells.push({ row: r, col: c });
      }
    }

    this.playerBoardComponent?.setPreviewCells(previewCells);
    this.placementPreviewCells.set(previewCells);
  }

  onPlayerBoardLeave(_event?: Cell): void {
    this.playerBoardComponent?.clearPreview();
    this.placementPreviewCells.set([]);
  }

  onAiBoardClick(cell: Cell): void {
    this.gameService.playerShoot(cell.row, cell.col);
  }

  onSizeSelect(size: number): void {
    this.selectedSize.set(size);
  }

  onOrientationToggle(): void {
    this.isHorizontal.update((v) => !v);
  }

  onDifficultyChange(difficulty: string): void {
    this.gameService.setDifficulty(difficulty as 'easy' | 'medium' | 'hard');
  }

  onRandomize(): void {
    this.gameService.randomizePlayerBoard();
    this.placedShips.clear();
    this.shipIndex = 0;
    this.selectedSize.set(SHIP_CONFIGS[0].size);
    this.placementPreviewCells.set([]);
    this.playerBoard3dComponent?.refreshShips();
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
    this.placedShips.clear();
    this.animatedHits.clear();
    this.shipIndex = 0;
    this.selectedSize.set(SHIP_CONFIGS[0].size);
    this.isHorizontal.set(true);
  }

  onNextLevel(): void {
    this.gameService.nextLevel();
  }

  private triggerHitEffect(isPlayerBoard: boolean): void {
    const board = isPlayerBoard
      ? this.gameService.playerBoard()
      : this.gameService.aiBoard();
    const target = isPlayerBoard ? this.playerBoard3dComponent : null;
    if (!target) return;

    for (let r = 0; r < board.cells.length; r++) {
      for (let c = 0; c < board.cells[r].length; c++) {
        const key = `${r}_${c}`;
        if (board.cells[r][c].state === 'hit' && !this.animatedHits.has(key)) {
          this.animatedHits.add(key);
          target.animateCellHit(r, c);
          return;
        }
      }
    }
  }
}
