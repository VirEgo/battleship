import { Cell } from './cell.model';
import { Ship } from './ship.model';

export const BOARD_SIZE = 10;

export interface Board {
  cells: Cell[][];
  ships: Ship[];
}
