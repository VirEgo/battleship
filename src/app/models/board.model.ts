import { Cell } from './cell.model';
import { Ship } from './ship.model';

export const BOARD_SIZE = 10;
export const BOARD_COLUMNS = ['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ж', 'З', 'И', 'К'] as const;

export interface Board {
  cells: Cell[][];
  ships: Ship[];
}
