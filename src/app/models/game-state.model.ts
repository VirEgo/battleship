import { Board } from './board.model';

export type GamePhase = 'placement' | 'playing' | 'paused' | 'gameOver';

export interface GameState {
  phase: GamePhase;
  playerBoard: Board;
  aiBoard: Board;
  isPlayerTurn: boolean;
  winner: 'player' | 'ai' | null;
  playerShots: number;
  aiShots: number;
  playerHits: number;
  aiHits: number;
  message: string;
  difficulty: 'easy' | 'medium' | 'hard';
  playerHealth: number;
  aiHealth: number;
  score: number;
  level: number;
}
