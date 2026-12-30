export interface Cell {
  row: number;
  col: number;
  state: 'empty' | 'ship' | 'miss' | 'hit' | 'sunk';
  shipId?: number;
}
