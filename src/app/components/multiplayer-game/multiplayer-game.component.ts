import { Component, Output, EventEmitter, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MultiplayerService } from '../../services/multiplayer.service';
import { Cell } from '../../models/cell.model';
import { FleetPlacementComponent } from '../fleet-placement/fleet-placement.component';
import { CombatBoardsComponent } from '../combat-boards/combat-boards.component';
import { GamePhase } from '../../models/game-state.model';
import { StatusComponent } from '../status/status.component';
import { FLEET_HEALTH } from '../../models/fleet';

@Component({
  selector: 'app-multiplayer-game',
  standalone: true,
  imports: [CommonModule, FleetPlacementComponent, CombatBoardsComponent, StatusComponent],
  templateUrl: './multiplayer-game.component.html',
  styleUrl: './multiplayer-game.component.scss',
})
export class MultiplayerGameComponent {
  @Output() onLeave = new EventEmitter<void>();

  use3D = signal(false);
  readonly battlePhase = computed<GamePhase>(() => {
    const phase = this.mpService.phase();
    return phase === 'gameOver' ? 'gameOver' : phase === 'playing' ? (this.mpService.paused() ? 'paused' : 'playing') : 'placement';
  });
  readonly fleetHealth = FLEET_HEALTH;
  readonly playerShots = computed(() => this.mpService.myShotCount());
  readonly aiShots = computed(() => this.mpService.enemyShotCount());
  readonly playerHits = computed(() => this.hitCount(this.mpService.enemyBoard()));
  readonly aiHits = computed(() => this.hitCount(this.mpService.myBoard()));
  readonly playerHealth = computed(() => this.fleetHealth - this.aiHits());
  readonly aiHealth = computed(() => this.fleetHealth - this.playerHits());
  readonly score = computed(() => {
    const board = this.mpService.enemyBoard();
    // Ships are straight and cannot touch. Count each sunk ship's first cell once.
    const sunk = board.flat().filter(c => c.state === 'sunk' &&
      board[c.row - 1]?.[c.col]?.state !== 'sunk' && board[c.row]?.[c.col - 1]?.state !== 'sunk').length;
    return this.playerHits() * 10 + sunk * 50;
  });

  private hitCount(board: Cell[][]): number {
    return board.flat().filter(c => c.state === 'hit' || c.state === 'sunk').length;
  }

  constructor(public mpService: MultiplayerService) { }

  toggle3D(): void {
    this.use3D.update((v) => !v);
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
