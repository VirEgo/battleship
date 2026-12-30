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
      --bg: #1e1a16;
      --surface: #2a2420;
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
      height: 100%;
      padding: 8px 8px 8px 0;
      overflow: hidden;
    }

    .sidebar {
      display: flex;
      flex-direction: column;
      gap: 8px;
      height: 100%;
      padding: 12px;
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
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

    .select {
      width: 100%;
      padding: 8px 12px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      border-radius: var(--radius-sm);
      font-size: 13px;
      font-weight: 500;
      min-height: 38px;
      cursor: pointer;
      transition: border-color 0.2s;
    }

    .select:focus {
      outline: none;
      border-color: var(--accent);
    }

    .actions {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-top: auto;
    }

    .btn-primary {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 10px 20px;
      border: none;
      border-radius: var(--radius-sm);
      background: var(--accent);
      color: #e8ddd0;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;
      min-height: 42px;
    }

    .btn-primary:hover:not(:disabled) {
      background: var(--accent-hover);
      transform: translateY(-1px);
      box-shadow: 0 4px 16px rgba(192, 112, 96, 0.3);
    }

    .btn-primary:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }

    .btn-secondary {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 10px 20px;
      border: 1px solid var(--border);
      background: transparent;
      color: var(--text-secondary);
      border-radius: var(--radius-sm);
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s;
      min-height: 42px;
    }

    .btn-secondary:hover {
      border-color: var(--border-strong);
      color: var(--text);
      background: var(--surface);
    }

    .btn-ghost-sidebar {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 8px 16px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--text-tertiary);
      border-radius: var(--radius-sm);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s;
    }

    .btn-ghost-sidebar:hover {
      color: var(--text);
      background: rgba(255, 255, 255, 0.06);
    }

    .btn-ghost-sidebar svg {
      flex-shrink: 0;
    }

    .fleet-status {
      text-align: center;
      font-size: 12px;
      color: var(--text-tertiary);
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

    .stat-value.accent {
      color: var(--accent);
    }

    .stat-value.gold {
      color: var(--gold);
    }

    .result-section {
      flex: 1;
      justify-content: center;
      gap: 16px;
    }

    .result-banner {
      text-align: center;
      font-size: 22px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 3px;
      padding: 16px;
      border-radius: var(--radius-sm);
    }

    .result-banner.win {
      color: var(--gold);
      text-shadow: 0 0 30px rgba(240, 180, 41, 0.3);
    }

    .result-banner.lose {
      color: var(--danger);
    }

    .stat-group {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    @media (max-width: 600px) {
      :host {
        padding: 0 0 8px;
      }

      .sidebar {
        border-radius: 0;
        border-left: none;
        border-right: none;
        max-height: 240px;
      }

      .combat-section {
        flex-direction: row;
        flex-wrap: wrap;
        justify-content: center;
      }

      .actions {
        flex-direction: row;
      }

      .btn-primary, .btn-secondary {
        flex: 1;
      }
    }
      .btn-primary, .btn-secondary, .btn-ghost-sidebar { min-height:44px; }
    @media (max-width:1024px), (pointer:coarse) and (max-width:1366px) {
      :host { height:auto; padding:0; overflow:visible; }
      .sidebar { height:auto; max-height:none; overflow:visible; }
      .combat-section { flex:initial; }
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
