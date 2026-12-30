import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SHIP_CONFIGS } from '../../models/ship.model';

@Component({
  selector: 'app-controls',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="sidebar">
      @if (phase === 'placement') {
        <div class="section">
          <div class="section-title">Размещение флота</div>
          <div class="ship-grid">
            @for (item of fleet; track $index) {
              <button
                class="ship-block"
                [class.active]="selectedSize === item.size && !item.placed"
                [class.placed]="item.placed"
                [disabled]="item.placed"
                (click)="onSizeSelect(item.size)"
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
            <button
              class="btn-icon-label"
              (click)="onOrientationToggle()"
              title="Повернуть корабль"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M1 4v6h6"/>
                <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>
              </svg>
              {{ isHorizontal ? 'Гориз.' : 'Верт.' }}
            </button>
          </div>
        </div>

        <div class="section">
          <div class="section-title">Сложность</div>
          <select
            class="select"
            [ngModel]="difficulty"
            (ngModelChange)="onDifficultyChange($event)"
          >
            <option value="easy">Лёгкая</option>
            <option value="medium">Средняя</option>
            <option value="hard">Сложная</option>
          </select>
        </div>

        <div class="actions">
          <button class="btn-secondary" (click)="onRandomize()">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="16 3 21 3 21 8"/>
              <line x1="4" y1="20" x2="21" y2="3"/>
              <polyline points="21 16 21 21 16 21"/>
              <line x1="15" y1="15" x2="21" y2="21"/>
              <line x1="4" y1="4" x2="9" y2="9"/>
            </svg>
            Случайно
          </button>
          <button
            class="btn-primary"
            [disabled]="!canStart"
            (click)="onStartGame()"
          >
            Начать игру
          </button>
        </div>

        <div class="fleet-status">
          <span>На доске: {{ shipsCount }}/10</span>
        </div>
      }

      @if (phase === 'playing' || phase === 'paused') {
        <div class="section combat-section">
          <div class="turn-banner" [class.your-turn]="phase === 'playing' && isPlayerTurn">
            <div class="turn-dot"></div>
            <span>{{ phase === 'paused' ? 'Пауза' : isPlayerTurn ? 'Ваш ход' : 'Ход противника' }}</span>
          </div>

          <div class="stat-row">
            <span class="stat-label">Очки</span>
            <span class="stat-value accent">{{ score }}</span>
          </div>
        </div>

        <div class="actions">
          @if (phase === 'playing') {
            <button class="btn-secondary" (click)="onPause()">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="6" y="4" width="4" height="16"/>
                <rect x="14" y="4" width="4" height="16"/>
              </svg>
              Пауза
            </button>
          }
          @if (phase === 'paused') {
            <button class="btn-primary" (click)="onResume()">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polygon points="5 3 19 12 5 21 5 3"/>
              </svg>
              Продолжить
            </button>
          }
          <button class="btn-ghost-sidebar" (click)="onRestart()">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="23 4 23 10 17 10"/>
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
            </svg>
            Новая игра
          </button>
        </div>
      }

      @if (phase === 'gameOver') {
        <div class="section result-section">
          <div class="result-banner" [class.win]="winner === 'player'" [class.lose]="winner === 'ai'">
            {{ winner === 'player' ? 'Победа!' : 'Поражение' }}
          </div>

          <div class="stat-group">
            <div class="stat-row">
              <span class="stat-label">Очки</span>
              <span class="stat-value gold">{{ score }}</span>
            </div>
            <div class="stat-row">
              <span class="stat-label">Уровень</span>
              <span class="stat-value">{{ level }}</span>
            </div>
            <div class="stat-row">
              <span class="stat-label">Выстрелы</span>
              <span class="stat-value">{{ playerShots }}</span>
            </div>
            <div class="stat-row">
              <span class="stat-label">Попадания</span>
              <span class="stat-value">{{ playerHits }}</span>
            </div>
            <div class="stat-row">
              <span class="stat-label">Точность</span>
              <span class="stat-value accent">
                {{ playerShots > 0 ? ((playerHits / playerShots) * 100).toFixed(1) : 0 }}%
              </span>
            </div>
          </div>
        </div>

        <div class="actions">
          <button class="btn-primary" (click)="onNextLevel()">
            Следующий уровень
          </button>
          <button class="btn-secondary" (click)="onRestart()">
            Новая игра
          </button>
        </div>
      }
    </div>
  `,
  styles: [`

    :host {
      display:block;
      width:100%;
      min-width:0;
      align-self:start;
    }

    .sidebar {
      display:flex;
      flex-direction:column;
      gap:14px;
      min-width:0;
      padding:16px;
      background:var(--surface);
      border:1px solid var(--border);
      border-radius:var(--radius-lg);
      box-shadow:var(--shadow);
    }

    .section {
      display:flex;
      flex-direction:column;
      gap:10px;
      min-width:0;
    }

    .section-title {
      font-size:13px;
      font-weight:700;
      color:var(--text);
    }

    .ship-grid {
      display:flex;
      flex-wrap:wrap;
      gap:6px;
    }

    button,select { font:inherit; }
    button {
      min-height:44px;
      touch-action:manipulation;
      cursor:pointer;
      transition:background .16s ease,border-color .16s ease,color .16s ease;
    }

    button:disabled {
      cursor:default;
      opacity:.64;
    }

    button:focus-visible, .select:focus-visible {
      outline:2px solid var(--focus,var(--accent));
      outline-offset:2px;
    }

    .ship-block {
      display:flex;
      flex-direction:column;
      justify-content:center;
      align-items:center;
      gap:4px;
      padding:8px 6px;
      background:var(--surface-alt);
      border:1px solid var(--border);
      border-radius:var(--radius-sm);
      min-width:44px;
      color:var(--text);
    }

    .ship-block.active {
      border-color:var(--accent);
      background:var(--sea);
      box-shadow:inset 0 0 0 1px var(--accent);
    }

    .ship-block.placed {
      background:var(--success-soft);
    }

    .ship-blocks {
      display:flex;
      gap:2px;
    }

    .ship-seg {
      width:10px;
      height:10px;
      border-radius:3px;
      border:1px solid var(--accent);
    }

    .ship-seg.filled {
      background:var(--ship);
    }

    .ship-size {
      font-size:12px;
      color:var(--text-secondary);
    }

    .action-row {
      display:flex;
      gap:6px;
    }

    .btn-icon-label,
    .btn-primary,
    .btn-secondary,
    .btn-ghost-sidebar {
      display:flex;
      align-items:center;
      justify-content:center;
      gap:7px;
      padding:8px 12px;
      border:1px solid var(--border-strong);
      background:var(--surface);
      color:var(--text);
      border-radius:var(--radius-sm);
      font-size:13px;
      font-weight:650;
      line-height:1.2;
    }

    .btn-icon-label svg,
    .btn-primary svg,
    .btn-secondary svg,
    .btn-ghost-sidebar svg {
      flex-shrink:0;
    }

    .select {
      width:100%;
      padding:8px 12px;
      border:1px solid var(--border-strong);
      background:var(--surface);
      color:var(--text);
      border-radius:var(--radius-sm);
      font-size:13px;
      font-weight:600;
      min-height:44px;
      cursor:pointer;
    }

    .actions {
      display:flex;
      flex-direction:column;
      gap:6px;
    }

    .btn-primary {
      background:var(--accent);
      border-color:var(--accent);
      color:var(--on-accent);
      font-weight:700;
    }

    .btn-primary:disabled {
      background:var(--surface-alt);
      color:var(--text-secondary);
      border-color:var(--border);
      opacity:1;
    }

    .btn-ghost-sidebar {
      color:var(--text-secondary);
      border-color:transparent;
    }

    @media (hover:hover) {
      button:hover:not(:disabled) {
        background:var(--surface-alt);
        border-color:var(--accent);
      }
      .btn-primary:hover:not(:disabled) {
        background:var(--accent-hover);
        border-color:var(--accent-hover);
      }
    }

    .fleet-status {
      text-align:center;
      font-size:12px;
      color:var(--text-secondary);
    }

    .combat-section {
      align-items:stretch;
      gap:10px;
    }

    .turn-banner {
      display:flex;
      align-items:center;
      justify-content:center;
      gap:8px;
      padding:10px 12px;
      border-radius:var(--radius-sm);
      background:var(--surface-alt);
      border:1px solid var(--border);
      color:var(--text-secondary);
      font-size:13px;
      font-weight:650;
      text-align:center;
    }

    .turn-dot {
      flex:none;
      width:8px;
      height:8px;
      border-radius:50%;
      background:var(--text-secondary);
    }

    .turn-banner.your-turn {
      background:var(--success-soft);
      border-color:var(--border-strong);
      color:var(--text);
    }

    .turn-banner.your-turn .turn-dot {
      background:var(--success);
    }

    .stat-row {
      display:flex;
      justify-content:space-between;
      align-items:center;
      padding:9px 12px;
      gap:8px;
      background:var(--surface-alt);
      border-radius:var(--radius-sm);
    }

    .stat-label {
      font-size:13px;
      color:var(--text-secondary);
    }

    .stat-value {
      flex:none;
      font-size:15px;
      font-weight:750;
      color:var(--text);
      font-variant-numeric:tabular-nums;
    }

    .stat-value.accent,
    .stat-value.gold {
      color:var(--accent);
    }

    .result-section {
      gap:12px;
    }

    .result-banner {
      text-align:center;
      font-size:23px;
      font-weight:750;
      padding:16px;
      line-height:1.2;
      border-radius:var(--radius-md);
    }

    .result-banner.win {
      color:var(--accent);
      background:var(--success-soft);
    }

    .result-banner.lose {
      color:var(--danger);
      background:var(--danger-soft);
    }

    .stat-group {
      display:flex;
      flex-direction:column;
      gap:6px;
    }

    @media (max-width:1024px), (pointer:coarse) and (max-width:1366px) {
      .sidebar { padding:12px; }
      .combat-section { display:grid; grid-template-columns:repeat(auto-fit,minmax(120px,1fr)); gap:8px; }
      .actions { flex-direction:row; flex-wrap:wrap; }
      .actions button { flex:1 1 auto; }
    }
  `]
})
export class ControlsComponent {
  @Input() phase: 'placement' | 'playing' | 'paused' | 'gameOver' = 'placement';
  @Input() selectedSize = 4;
  @Input() isHorizontal = true;
  @Input() difficulty: 'easy' | 'medium' | 'hard' = 'medium';
  @Input() placedShipIds: readonly number[] = [];
  @Input() isPlayerTurn = true;
  @Input() canStart = false;
  @Input() shipsCount = 0;
  @Input() playerShots = 0;
  @Input() playerHits = 0;
  @Input() aiShots = 0;
  @Input() aiHits = 0;
  @Input() playerHealth = 20;
  @Input() aiHealth = 20;
  @Input() score = 0;
  @Input() level = 1;
  @Input() winner: 'player' | 'ai' | null = null;

  @Output() sizeSelect = new EventEmitter<number>();
  @Output() orientationToggle = new EventEmitter<void>();
  @Output() difficultyChange = new EventEmitter<string>();
  @Output() randomize = new EventEmitter<void>();
  @Output() startGame = new EventEmitter<void>();
  @Output() pause = new EventEmitter<void>();
  @Output() resume = new EventEmitter<void>();
  @Output() restart = new EventEmitter<void>();
  @Output() nextLevel = new EventEmitter<void>();

  get fleet() {
    return SHIP_CONFIGS.map((spec, id) => ({ size: spec.size, placed: this.placedShipIds.includes(id) }));
  }

  onSizeSelect(size: number): void {
    this.sizeSelect.emit(size);
  }

  onOrientationToggle(): void {
    this.orientationToggle.emit();
  }

  onDifficultyChange(value: string): void {
    this.difficultyChange.emit(value);
  }

  onRandomize(): void {
    this.randomize.emit();
  }

  onStartGame(): void {
    this.startGame.emit();
  }

  onPause(): void {
    this.pause.emit();
  }

  onResume(): void {
    this.resume.emit();
  }

  onRestart(): void {
    this.restart.emit();
  }

  onNextLevel(): void {
    this.nextLevel.emit();
  }
}
