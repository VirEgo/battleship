import { Component, input, signal, computed, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GameService } from '../../services/game.service';

@Component({
  selector: 'app-board3d-overlay',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="hud">
      <div class="hud-corner top-left">
        <div class="stat-card">
          <div class="stat-card-header">
            <div class="dot player-dot"></div>
            <span class="stat-card-label">Ваш флот</span>
          </div>
          <div class="bar">
            <div class="bar-fill player-fill" [style.width.%]="playerHealthPercent()"></div>
          </div>
          <div class="stat-card-hp">{{ playerHealth() }} / 20</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-header">
            <div class="dot enemy-dot"></div>
            <span class="stat-card-label">Противник</span>
          </div>
          <div class="bar">
            <div class="bar-fill enemy-fill" [style.width.%]="aiHealthPercent()"></div>
          </div>
          <div class="stat-card-hp">{{ aiHealth() }} / 20</div>
        </div>
      </div>

      <div class="hud-corner top-right">
        <div class="stat-card">
          <div class="stat-row">
            <span class="stat-label">Очки</span>
            <span class="stat-value accent">{{ score() }}</span>
          </div>
          <div class="stat-row">
            <span class="stat-label">Уровень</span>
            <span class="stat-value">{{ level() }}</span>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host {
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 10;
    }

    .hud {
      position: relative;
      width: 100%;
      height: 100%;
    }

    .hud-corner {
      position: absolute;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .top-left {
      top: 12px;
      left: 12px;
      width: 180px;
    }

    .top-right {
      top: 12px;
      right: 12px;
      width: 160px;
    }

    .stat-card {
      background: rgba(42, 36, 32, 0.95);
      border: 1px solid rgba(80, 70, 55, 0.5);
      border-radius: 10px;
      padding: 10px 14px;
      pointer-events: auto;
      backdrop-filter: blur(8px);
    }

    .stat-card-header {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 6px;
    }

    .stat-card-label {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 1px;
      color: #a09080;
    }

    .dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
    }

    .player-dot {
      background: #5a9a8a;
      box-shadow: 0 0 6px rgba(90, 154, 138, 0.5);
    }

    .enemy-dot {
      background: #c05050;
      box-shadow: 0 0 6px rgba(192, 80, 80, 0.5);
    }

    .bar {
      width: 100%;
      height: 6px;
      background: rgba(100, 85, 65, 0.4);
      border-radius: 3px;
      overflow: hidden;
    }

    .bar-fill {
      height: 100%;
      border-radius: 3px;
      transition: width 0.6s cubic-bezier(0.4, 0, 0.2, 1);
    }

    .player-fill {
      background: linear-gradient(90deg, #5a9a8a, #6ab0a0);
      box-shadow: 0 0 8px rgba(90, 154, 138, 0.4);
    }

    .enemy-fill {
      background: linear-gradient(90deg, #c05050, #d06060);
      box-shadow: 0 0 8px rgba(192, 80, 80, 0.4);
    }

    .stat-card-hp {
      font-size: 11px;
      color: rgba(255, 255, 255, 0.5);
      text-align: right;
      margin-top: 4px;
    }

    .stat-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 3px 0;
    }

    .stat-label {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 1px;
      color: rgba(255, 255, 255, 0.5);
    }

    .stat-value {
      font-size: 14px;
      font-weight: 700;
      color: #e8ddd0;
    }

    .stat-value.accent {
      color: #c07060;
    }

    @media (max-width: 800px) {
      .top-left { width: 140px; }
      .top-right { width: 130px; }
      .stat-card { padding: 8px 10px; }
    }

    @media (max-width: 500px) {
      .top-left { top: 6px; left: 6px; width: 120px; }
      .top-right { top: 6px; right: 6px; width: 110px; }
      .bar { height: 5px; }
    }
  `],
})
export class Board3dOverlayComponent {
  private gameService = inject(GameService);

  playerHealth = input<number>(20);
  aiHealth = input<number>(20);
  score = input<number>(0);
  level = input<number>(1);
  message = input<string>('');
  phase = input<string>('placement');
  isPlayerTurn = input<boolean>(true);
  difficulty = input<string>('medium');
  playerShots = input<number>(0);
  aiShots = input<number>(0);
  playerHits = input<number>(0);
  aiHits = input<number>(0);

  playerHealthPercent = computed(() => (this.playerHealth() / 20) * 100);
  aiHealthPercent = computed(() => (this.aiHealth() / 20) * 100);
}
