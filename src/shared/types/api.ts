export type InitResponse = {
  type: 'init';
  postId: string;
  count: number;
};

export type IncrementResponse = {
  type: 'increment';
  postId: string;
  count: number;
};

export type DecrementResponse = {
  type: 'decrement';
  postId: string;
  count: number;
};

// New types for the mountain climbing game
export interface PlayerInput {
  left: boolean;
  right: boolean;
  jump: boolean;
  timestamp: number;
  sessionId?: string; // Add optional sessionId
}

export type GameState = {
  playerX: number;
  playerY: number;
  velocityX: number;
  velocityY: number;
  isGrounded: boolean;
  isJumping: boolean;
  mountainHeight: number;
  gameComplete: boolean;
};

export type AggregatedInput = {
  horizontalDirection: number; // -1 (left), 0 (neutral), or 1 (right)
  jumpRequested: boolean;
  playerCount: number;
  averageInputAge: number; // For debugging input lag
};

export type GameStateResponse = {
  type: 'gamestate';
  state: GameState;
  aggregatedInput: AggregatedInput;
  debugInfo?: {
    inputsReceived: number;
    lastUpdate: number;
  };
};

export type InputSubmissionResponse = {
  type: 'input_received';
  success: boolean;
  playerCount: number;
  debugInfo?: {
    inputAge: number;
    queueSize: number;
  };
};
