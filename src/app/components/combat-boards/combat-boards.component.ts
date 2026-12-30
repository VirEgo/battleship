import { Component, DestroyRef, computed, input, linkedSignal, output, signal } from '@angular/core';
import { BoardComponent } from '../board/board.component';
import { Board } from '../../models/board.model';
import { Cell } from '../../models/cell.model';
import { FLEET_HEALTH } from '../../models/fleet';

type Side = 'own' | 'enemy';
export const COMPACT_BATTLE_QUERY = '(max-width: 1024px), (pointer: coarse) and (max-width: 1366px)';

@Component({
  selector: 'app-combat-boards',
  standalone: true,
  imports: [BoardComponent],
  templateUrl: './combat-boards.component.html',
  styleUrl: './combat-boards.component.scss',
})
export class CombatBoardsComponent {
  readonly ownBoard = input.required<Board>();
  readonly enemyBoard = input.required<Board>();
  readonly myTurn = input(true);
  readonly canShoot = input(false);
  readonly ownHealth = input(FLEET_HEALTH);
  readonly enemyHealth = input(FLEET_HEALTH);
  readonly shots = input(0);
  readonly hits = input(0);
  readonly shot = output<Cell>();

  protected readonly maxHealth = FLEET_HEALTH;
  protected readonly sides: readonly Side[] = ['own', 'enemy'];
  private readonly compact = signal(false);
  // A manual inspection stays selected until the actual turn changes, not merely when a shot is pending.
  protected readonly selected = linkedSignal<Side>(() => this.myTurn() ? 'enemy' : 'own');
  protected readonly visible = computed(() => this.compact() ? [this.selected()] : this.sides);
  protected readonly isCompact = this.compact.asReadonly();

  constructor(destroy: DestroyRef) {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(COMPACT_BATTLE_QUERY);
    const update = () => this.compact.set(media.matches);
    update();
    media.addEventListener('change', update);
    destroy.onDestroy(() => media.removeEventListener('change', update));
  }
}
