import { Component, EventEmitter, Input, Output, OnChanges, SimpleChanges, computed, signal } from '@angular/core';
import { BoardComponent } from '../board/board.component';
import { Board3dComponent } from '../board3d/board3d.component';
import { Board, BOARD_COLUMNS, BOARD_SIZE } from '../../models/board.model';
import { Cell } from '../../models/cell.model';
import { SHIP_CONFIGS } from '../../models/ship.model';
import { completePlacement, createEmptyBoard, createRandomBoard, editPlacement, rebuildPlacement } from '../../models/fleet';

type Position = Pick<Cell, 'row' | 'col'>;
const keyOf = (board: Board) => board.ships.map(s => [s.id, s.positions[0].row, s.positions[0].col, Number(s.isHorizontal)].join(':')).sort().join(';');
const firstFree = (board: Board) => SHIP_CONFIGS.findIndex((_, id) => !board.ships.some(s => s.id === id));
const same = (a: Position | null, b: Position) => !!a && a.row === b.row && a.col === b.col;

@Component({
  selector: 'app-fleet-placement',
  standalone: true,
  imports: [BoardComponent, Board3dComponent],
  templateUrl: './fleet-placement.component.html',
  styleUrl: './fleet-placement.component.scss',
})
export class FleetPlacementComponent implements OnChanges {
  private readonly draft = signal<Board>(createEmptyBoard());
  private readonly isLocked = signal(false);
  @Input({ required: true }) set board(value: Board) { this.draft.set(value); }
  @Input() set locked(value: boolean) { this.isLocked.set(value); }
  get locked(): boolean { return this.isLocked(); }
  @Input() use3D = false;
  @Input() confirmLabel = 'Начать игру';
  @Output() readonly boardChange = new EventEmitter<Board>();
  @Output() readonly confirm = new EventEmitter<void>();
  @Output() readonly renderingUnavailable = new EventEmitter<void>();
  readonly current = this.draft.asReadonly();
  readonly fleet = SHIP_CONFIGS;
  readonly sizes = [4, 3, 2, 1];
  readonly selected = signal(0);
  readonly horizontal = signal(true);
  readonly anchor = signal<Position | null>(null);
  readonly hover = signal<Position | null>(null);
  readonly hint = signal('');
  readonly history = signal<Board[]>([]);
  readonly ship = computed(() => this.current().ships.find(s => s.id === this.selected()));
  readonly placed = computed(() => new Set(this.current().ships.map(s => s.id)));
  readonly full = computed(() => completePlacement(this.current()));
  readonly size = computed(() => this.fleet[this.selected()]?.size ?? 0);
  readonly cursor = computed(() => this.anchor() ?? this.hover());
  readonly preview = computed<Position[]>(() => {
    const p = this.cursor();
    if (!p || this.isLocked()) return [];
    return Array.from({length: this.size()}, (_, i) => ({
      row: p.row + (this.horizontal() ? 0 : i), col: p.col + (this.horizontal() ? i : 0),
    })).filter(q => q.row >= 0 && q.col >= 0 && q.row < BOARD_SIZE && q.col < BOARD_SIZE);
  });
  private readonly candidate = computed(() => {
    const p = this.cursor();
    return !this.isLocked() && p ? editPlacement(this.current(), this.selected(), p.row, p.col, this.horizontal()) : null;
  });
  readonly valid = computed(() => this.candidate() !== null);
  readonly unchanged = computed(() => {
    const s = this.ship(), p = this.anchor();
    return !!s && !!p && same(p, s.positions[0]) && (s.size === 1 || s.isHorizontal === this.horizontal());
  });
  readonly canApply = computed(() => !this.isLocked() && !!this.anchor() && this.valid() && !this.unchanged());
  readonly pending = computed(() => !!this.anchor() && !this.unchanged());
  readonly status = computed(() => {
    if (this.isLocked()) return 'Флот подтверждён. Ожидаем соперника.';
    const p = this.cursor();
    if (p && this.size() && !this.unchanged()) {
      const coord = BOARD_COLUMNS[p.col] + (p.row + 1);
      if (this.valid()) return coord + (this.anchor() ? ' · Подтвердите место кнопкой или повторным нажатием.' : ' · Нажмите, чтобы выбрать место.');
      const overEdge = this.preview().length < this.size();
      return coord + (overEdge ? ' · Корабль выходит за край поля.' : ' · Нет места: оставьте клетку между кораблями.');
    }
    return this.hint() || (this.full() ? 'Флот готов. Можно редактировать до подтверждения.' : 'Выберите клетку, затем подтвердите место.');
  });
  private lastBoard = '';

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['locked'] && this.isLocked()) {
      this.history.set([]); this.clearCursor();
    }
    if (changes['board']) {
      const signature = keyOf(this.current());
      if (changes['board'].firstChange || this.lastBoard !== signature) {
        this.history.set([]); this.selectNext(); this.hint.set('');
      }
      this.lastBoard = signature;
    }
  }

  select(id: number): void {
    if (this.locked || !this.fleet[id]) return;
    this.clearCursor();
    this.selected.set(id); this.hint.set('');
    const ship = this.ship();
    if (ship) {
      this.horizontal.set(ship.isHorizontal); this.anchor.set(ship.positions[0]);
      this.hint.set('Выберите новое место, поверните или уберите корабль.');
    }
  }

  tap(cell: Position): void {
    if (this.locked) return;
    if (same(this.anchor(), cell) && this.canApply()) { this.apply(); return; }
    const occupant = this.current().cells[cell.row]?.[cell.col]?.shipId;
    if (occupant !== undefined && occupant !== this.selected()) { this.select(occupant); return; }
    if (this.selected() < 0 && occupant === undefined) { this.hint.set('Выберите корабль на поле или в списке.'); return; }
    this.anchor.set({row: cell.row, col: cell.col});
    this.hint.set('');
  }

  rotate(): void {
    if (!this.locked && this.size() > 1) this.horizontal.update(v => !v);
  }

  apply(): void {
    const board = this.candidate();
    if (!board || !this.canApply()) return;
    this.publish(board, 'Корабль размещён.');
  }

  remove(): void {
    if (this.locked || !this.ship()) return;
    const id = this.selected();
    const board = rebuildPlacement(this.current().ships.filter(s => s.id !== id));
    if (board) { this.publish(board, 'Корабль убран с поля.'); this.selected.set(id); }
  }

  shuffle(): void { if (!this.locked) this.publish(createRandomBoard(), 'Новая расстановка готова.'); }
  clear(): void { if (!this.locked && this.current().ships.length) this.publish(createEmptyBoard(), 'Поле очищено.'); }

  undo(): void {
    const previous = this.history().at(-1);
    if (!previous || this.locked) return;
    this.history.update(items => items.slice(0, -1));
    this.publish(previous, 'Последнее изменение отменено.', false);
  }

  finish(): void { if (!this.locked && this.full() && !this.pending()) this.confirm.emit(); }
  cancel(): void { if (!this.locked) { this.selectNext(); this.hint.set('Редактирование отменено.'); } }
  trackCell(cell: Position | null): void { if (!this.locked) this.hover.set(cell); }

  private clearCursor(): void { this.anchor.set(null); this.hover.set(null); }
  private selectNext(): void { this.selected.set(firstFree(this.current())); this.horizontal.set(true); this.clearCursor(); }
  private publish(board: Board, message: string, remember = true): void {
    if (remember) { const prior = this.current(); this.history.update(items => [...items.slice(-24), prior]); }
    this.draft.set(board); this.lastBoard = keyOf(board);
    this.selectNext(); this.hint.set(message); this.boardChange.emit(board);
  }
}
