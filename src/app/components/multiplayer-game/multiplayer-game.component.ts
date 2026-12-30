import { Component, Output, EventEmitter, OnInit, OnDestroy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MultiplayerService } from '../../services/multiplayer.service';
import { Cell } from '../../models/cell.model';
import { BoardComponent } from '../board/board.component';
import { Board3dComponent } from '../board3d/board3d.component';
import { Board3dOverlayComponent } from '../board3d/board3d-overlay.component';
import { StatusComponent } from '../status/status.component';
import { SHIP_CONFIGS } from '../../models/ship.model';

@Component({
  selector: 'app-multiplayer-game',
  standalone: true,
  imports: [CommonModule, BoardComponent, Board3dComponent, Board3dOverlayComponent, StatusComponent],
  template: `
    <div class="mp-game">
      <header class="topbar">
        <div class="topbar-left">
          <svg class="topbar-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
          </svg>
          <h1 class="topbar-title">Мультиплеер</h1>
          <span class="room-badge">{{ mpService.roomCode() }}</span>
        </div>
        <div class="topbar-center">
          <app-status
            [message]="mpService.message()"
            [isPlayerTurn]="mpService.isMyTurn()"
            [phase]="mpService.phase() === 'playing' ? 'playing' : 'placement'"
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
          <button class="btn-ghost" (click)="leaveGame()">Выйти</button>
        </div>
      </header>

      @if (mpService.phase() === 'placement') {
        <div class="placement-area">
          <p class="placement-hint">Расставляйте корабли. Выберите корабль и кликните на доску.</p>
          <div class="placement-actions">
            <button class="btn-secondary" (click)="randomizeShips()">Случайно</button>
            <button class="btn-primary" [disabled]="!allShipsPlaced()" (click)="placeShips()">Разместить корабли</button>
          </div>
        </div>
      }

      @if (mpService.phase() === 'placement' || mpService.phase() === 'playing' || mpService.phase() === 'gameOver') {
        <div class="arena">
          <div class="boards">
            @if (mpService.myBoard().length > 0) {
              <div class="board-section">
                @if (use3D()) {
                  <app-board3d
                    [board]="mpService.myBoardData()"
                    label="Ваш флот"
                    [clickable]="mpService.phase() === 'placement'"
                    [isEnemy]="false"
                    [placementPreview]="placementPreviewCells()"
                    (cellClicked)="onPlayerBoardClick($event)"
                    (cellHovered)="onPlayerBoardHover($event)"
                    (cellLeft)="onPlayerBoardLeave()"
                  />
                  @if (mpService.phase() === 'playing' || mpService.phase() === 'gameOver') {
                    <app-board3d-overlay
                      [playerHealth]="playerHealth()"
                      [aiHealth]="aiHealth()"
                      [score]="score()"
                      [level]="1"
                      [message]="mpService.message()"
                      [phase]="mpService.phase() === 'playing' ? 'playing' : 'gameOver'"
                      [isPlayerTurn]="mpService.isMyTurn()"
                      difficulty="medium"
                      [playerShots]="playerShots()"
                      [aiShots]="aiShots()"
                      [playerHits]="playerHits()"
                      [aiHits]="aiHits()"
                    />
                  }
                } @else {
                  <app-board
                    [board]="mpService.myBoardData()"
                    label="Ваш флот"
                    [clickable]="mpService.phase() === 'placement'"
                    [isEnemy]="false"
                    (cellClicked)="onPlayerBoardClick($event)"
                  />
                }
              </div>
            }

            @if (mpService.phase() !== 'placement' && mpService.enemyBoard().length > 0) {
              <div class="board-section">
                @if (use3D()) {
                  <app-board3d
                    [board]="mpService.enemyBoardData()"
                    label="Флот противника"
                    [clickable]="mpService.phase() === 'playing' && mpService.isMyTurn()"
                    [isEnemy]="true"
                    (cellClicked)="onShoot($event)"
                  />
                } @else {
                  <app-board
                    [board]="mpService.enemyBoardData()"
                    label="Флот противника"
                    [clickable]="mpService.phase() === 'playing' && mpService.isMyTurn()"
                    [isEnemy]="true"
                    (cellClicked)="onShoot($event)"
                  />
                }
              </div>
            }
          </div>

          <div class="sidebar">
            @if (mpService.phase() === 'placement') {
              <div class="section">
                <div class="section-title">Размещение флота</div>
                <div class="ship-grid">
                  @for (item of fleet; track $index) {
                    <button
                      class="ship-block"
                      [class.active]="selectedShipIndex() === $index && !item.placed"
                      [class.placed]="item.placed"
                      [disabled]="item.placed"
                      (click)="selectShip($index)"
                    >
                      <div class="ship-blocks">
                        @for (seg of [].constructor(item.size); track $index) {
                          <div class="ship-seg" [class.filled]="!item.placed"></div>
                        }
                      </div>
                      <span class="ship-size">{{ item.size }}</span>
                    </button>
                  }
                </div>
                <div class="action-row">
                  <button class="btn-icon-label" (click)="toggleOrientation()">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M1 4v6h6"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>
                    </svg>
                    {{ mpService.isHorizontal() ? 'Гориз.' : 'Верт.' }}
                  </button>
                </div>
              </div>
            }

            @if (mpService.phase() === 'playing') {
              <div class="section combat-section">
                <div class="turn-banner" [class.your-turn]="mpService.isMyTurn()">
                  <div class="turn-dot"></div>
                  <span>{{ mpService.isMyTurn() ? 'Ваш ход' : 'Ход противника' }}</span>
                </div>
                <div class="stat-row">
                  <span class="stat-label">Ваши HP</span>
                  <span class="stat-value success">{{ playerHealth() }} / 20</span>
                </div>
                <div class="stat-row">
                  <span class="stat-label">Противник HP</span>
                  <span class="stat-value danger">{{ aiHealth() }} / 20</span>
                </div>
              </div>
            }
          </div>
        </div>
      }

      @if (mpService.phase() === 'gameOver') {
        <div class="game-over-overlay">
          <div class="game-over-card">
            <h2 class="game-over-title" [class.win]="mpService.winner() === mpService.role()">
              {{ mpService.winner() === mpService.role() ? 'Победа!' : 'Поражение' }}
            </h2>
            <button class="btn-primary" (click)="leaveGame()">В лобби</button>
          </div>
        </div>
      }
    </div>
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
      display: block;
      width: 100%;
      height: 100%;
    }

    .mp-game {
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
      border-bottom: 1px solid var(--border);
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
      color: var(--accent);
      flex-shrink: 0;
    }

    .topbar-title {
      font-size: clamp(14px, 2vw, 18px);
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 3px;
      margin: 0;
    }

    .room-badge {
      padding: 3px 10px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius-sm);
      color: var(--accent);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 2px;
      font-family: 'Inter', monospace;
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
      border: 1px solid var(--border);
      background: transparent;
      color: var(--text-secondary);
      border-radius: var(--radius-sm);
      cursor: pointer;
      font-size: 13px;
      font-weight: 600;
      transition: all 0.2s;
      min-height: 36px;
    }

    .mode-btn:hover {
      border-color: rgba(100, 85, 65, 0.4);
      color: var(--text);
    }

    .mode-btn.active {
      background: rgba(192, 112, 96, 0.15);
      border-color: var(--accent);
      color: var(--accent);
    }

    .mode-btn svg {
      flex-shrink: 0;
    }

    .btn-ghost {
      padding: 6px 14px;
      border: 1px solid var(--border);
      background: transparent;
      color: var(--text-secondary);
      border-radius: var(--radius-sm);
      cursor: pointer;
      font-size: 13px;
      font-weight: 600;
      transition: all 0.2s;
      min-height: 36px;
    }

    .btn-ghost:hover {
      color: var(--danger);
      border-color: rgba(192, 80, 80, 0.3);
    }

    .placement-area {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      padding: 24px;
      flex-shrink: 0;
    }

    .placement-hint {
      color: var(--text-tertiary);
      font-size: 13px;
      margin: 0;
    }

    .btn-primary {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 12px 28px;
      border: none;
      border-radius: var(--radius-sm);
      background: var(--accent);
      color: #e8ddd0;
      font-size: 15px;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;
      min-height: 44px;
    }

    .btn-primary:hover {
      background: var(--accent-hover);
      transform: translateY(-1px);
      box-shadow: 0 4px 16px rgba(192, 112, 96, 0.25);
    }

    .placement-area {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      padding: 16px;
      flex-shrink: 0;
    }

    .placement-hint {
      color: var(--text-tertiary);
      font-size: 13px;
      margin: 0;
    }

    .placement-actions {
      display: flex;
      gap: 8px;
    }

    .arena {
      flex: 1;
      display: grid;
      grid-template-columns: 1fr 220px;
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
      position: relative;
    }

    .sidebar {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px;
      background: var(--bg);
      border-left: 1px solid var(--border);
      overflow-y: auto;
    }

    .section {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .section-title {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 1.5px;
      color: var(--text-tertiary);
    }

    .ship-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .ship-block {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      padding: 8px 6px;
      background: transparent;
      border: 1px solid var(--border);
      border-radius: var(--radius-sm);
      cursor: pointer;
      transition: all 0.2s;
      min-width: 44px;
    }

    .ship-block:hover:not(:disabled) {
      border-color: var(--accent);
      background: rgba(192, 112, 96, 0.1);
    }

    .ship-block.active {
      border-color: var(--accent);
      background: rgba(192, 112, 96, 0.15);
    }

    .ship-block.placed {
      opacity: 0.3;
      cursor: not-allowed;
    }

    .ship-blocks {
      display: flex;
      gap: 2px;
    }

    .ship-seg {
      width: 10px;
      height: 10px;
      border-radius: 2px;
      border: 1px solid var(--text-tertiary);
    }

    .ship-seg.filled {
      background: var(--accent);
      border-color: var(--accent);
    }

    .ship-size {
      font-size: 10px;
      color: var(--text-tertiary);
    }

    .action-row {
      display: flex;
      gap: 6px;
    }

    .btn-icon-label {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 8px 12px;
      border: 1px solid var(--border);
      background: transparent;
      color: var(--text-secondary);
      border-radius: var(--radius-sm);
      cursor: pointer;
      font-size: 12px;
      font-weight: 600;
      transition: all 0.2s;
    }

    .btn-icon-label:hover {
      border-color: var(--border-strong);
      color: var(--text);
      background: var(--surface);
    }

    .btn-icon-label svg {
      flex-shrink: 0;
    }

    .combat-section {
      flex: 1;
      justify-content: center;
      align-items: center;
      text-align: center;
      gap: 16px;
    }

    .turn-banner {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 12px 20px;
      border-radius: var(--radius-sm);
      background: var(--surface);
      border: 1px solid var(--border);
      color: var(--text-secondary);
      font-size: 14px;
      font-weight: 600;
    }

    .turn-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--text-tertiary);
      transition: all 0.3s;
    }

    .turn-banner.your-turn .turn-dot {
      background: var(--success);
      box-shadow: 0 0 8px rgba(90, 154, 138, 0.5);
      animation: turnBlink 1.5s ease-in-out infinite;
    }

    @keyframes turnBlink {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.4; }
    }

    .stat-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 6px 10px;
      background: var(--surface);
      border-radius: var(--radius-sm);
    }

    .stat-label {
      font-size: 12px;
      color: var(--text-tertiary);
    }

    .stat-value {
      font-size: 14px;
      font-weight: 700;
      color: var(--text);
    }

    .stat-value.success {
      color: var(--success);
    }

    .stat-value.danger {
      color: var(--danger);
    }

    .game-over-overlay {
      position: fixed;
      inset: 0;
      background: rgba(20, 16, 12, 0.9);
      backdrop-filter: blur(16px);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }

    .game-over-card {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 24px;
      padding: 48px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      text-align: center;
    }

    .game-over-title {
      font-size: clamp(28px, 6vw, 42px);
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 4px;
      margin: 0;
    }

    .game-over-title.win {
      color: var(--gold);
      text-shadow: 0 0 40px rgba(208, 144, 80, 0.3);
    }

    .game-over-title:not(.win) {
      color: var(--danger);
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

      .sidebar {
        border-left: none;
        border-top: 1px solid var(--border);
      }

      .combat-section {
        flex-direction: row;
        flex-wrap: wrap;
        justify-content: center;
      }
    }
  `]
})
export class MultiplayerGameComponent implements OnInit, OnDestroy {
  @Output() onLeave = new EventEmitter<void>();

  use3D = signal(false);
  placementPreviewCells = signal<{ row: number; col: number }[]>([]);
  playerHealth = signal(20);
  aiHealth = signal(20);
  score = signal(0);
  playerShots = signal(0);
  aiShots = signal(0);
  playerHits = signal(0);
  aiHits = signal(0);

  private shipSpecs = [
    { size: 4, label: '4' },
    { size: 3, label: '3' },
    { size: 3, label: '3' },
    { size: 2, label: '2' },
    { size: 2, label: '2' },
    { size: 2, label: '2' },
    { size: 1, label: '1' },
    { size: 1, label: '1' },
    { size: 1, label: '1' },
    { size: 1, label: '1' },
  ];

  get fleet() {
    return this.shipSpecs.map((spec, i) => ({
      ...spec,
      placed: i < this.mpService.myShips().length,
    }));
  }

  get selectedShipIndex() {
    return this.mpService.selectedShipIndex;
  }

  get allShipsPlaced() {
    return this.mpService.allShipsPlaced;
  }

  constructor(public mpService: MultiplayerService) { }

  ngOnInit(): void {
    this.mpService.onOpponentLeft = () => {
      this.onLeave.emit();
    };

    this.mpService.onShotResult = (data) => {
      if (data.shotBy === this.mpService.playerId()) {
        this.playerShots.update(s => s + 1);
        if (data.result.hit) {
          this.playerHits.update(h => h + 1);
          this.aiHealth.update(h => Math.max(0, h - 1));
          this.score.update(s => s + 10);
        }
      } else {
        this.aiShots.update(s => s + 1);
        if (data.result.hit) {
          this.aiHits.update(h => h + 1);
          this.playerHealth.update(h => Math.max(0, h - 1));
        }
        if (data.result.sunk) {
          this.score.update(s => s + 50);
        }
      }
    };

    this.mpService.onGameStart = () => {
      this.playerHealth.set(20);
      this.aiHealth.set(20);
      this.score.set(0);
      this.playerShots.set(0);
      this.aiShots.set(0);
      this.playerHits.set(0);
      this.aiHits.set(0);
    };
  }

  ngOnDestroy(): void {
    this.mpService.onOpponentLeft = null;
    this.mpService.onShotResult = null;
    this.mpService.onTurnChange = null;
    this.mpService.onGameOver = null;
    this.mpService.onGameStart = null;
    this.mpService.onOpponentJoined = null;
  }

  placeShips(): void {
    if (!this.allShipsPlaced()) {
      this.randomizeShips();
    }
    this.mpService.placeShips();
  }

  randomizeShips(): void {
    this.mpService.randomizeShips();
    this.placementPreviewCells.set([]);
  }

  selectShip(index: number): void {
    this.mpService.selectedShipIndex.set(index);
  }

  toggleOrientation(): void {
    this.mpService.isHorizontal.update(v => !v);
  }

  toggle3D(): void {
    this.use3D.update((v) => !v);
  }

  onPlayerBoardClick(cell: Cell): void {
    if (this.mpService.phase() !== 'placement') return;
    this.mpService.placeShip(cell.row, cell.col);
    this.placementPreviewCells.set([]);
  }

  onPlayerBoardHover(cell: Cell): void {
    if (this.mpService.phase() !== 'placement') return;
    const previewCells = this.mpService.getPlacementPreviewCells(cell.row, cell.col);
    this.placementPreviewCells.set(previewCells);
  }

  onPlayerBoardLeave(): void {
    this.placementPreviewCells.set([]);
  }

  onShoot(cell: Cell): void {
    if (this.mpService.phase() !== 'playing' || !this.mpService.isMyTurn()) return;
    this.mpService.shoot(cell.row, cell.col);
  }

  leaveGame(): void {
    this.mpService.leaveRoom();
    this.onLeave.emit();
  }
}
