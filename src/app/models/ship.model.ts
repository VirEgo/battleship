export type ShipType = 'carrier' | 'battleship' | 'cruiser' | 'submarine' | 'destroyer';

export interface Ship {
  id: number;
  type: ShipType;
  size: number;
  positions: { row: number; col: number }[];
  hits: number;
  isSunk: boolean;
  isHorizontal: boolean;
}

export const SHIP_CONFIGS: { type: ShipType; size: number }[] = [
  { type: 'battleship', size: 4 },
  { type: 'cruiser', size: 3 },
  { type: 'cruiser', size: 3 },
  { type: 'destroyer', size: 2 },
  { type: 'destroyer', size: 2 },
  { type: 'destroyer', size: 2 },
  { type: 'submarine', size: 1 },
  { type: 'submarine', size: 1 },
  { type: 'submarine', size: 1 },
  { type: 'submarine', size: 1 },
];
