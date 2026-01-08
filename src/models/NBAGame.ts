/**
 * Game Status Enum
 * Represents the current state of an NBA game
 */
export enum GameStatus {
  SCHEDULED = 'scheduled',
  LIVE = 'live',
  FINISHED = 'finished'
}

/**
 * NBA Game Model
 * Core domain model representing an NBA game with all relevant state
 */
export interface NBAGame {
  /** Unique identifier for the game */
  gameId: string;
  
  /** Home team name or identifier */
  homeTeam: string;
  
  /** Away team name or identifier */
  awayTeam: string;
  
  /** Current quarter (1-4 for regulation, 5+ for overtime) */
  currentQuarter: number;
  
  /** Game clock in seconds remaining in current quarter */
  gameClockSeconds: number;
  
  /** Current score for home team */
  homeScore: number;
  
  /** Current score for away team */
  awayScore: number;
  
  /** Current status of the game */
  gameStatus: GameStatus;
  
  /** Scheduled start time */
  scheduledStartTime: Date;
  
  /** Actual start time (if game has started) */
  actualStartTime?: Date;
  
  /** Timestamp when this data was captured */
  lastUpdated: Date;
}

/**
 * Factory function to create a new NBA Game
 */
export function createNBAGame(params: {
  gameId: string;
  homeTeam: string;
  awayTeam: string;
  scheduledStartTime: Date;
  currentQuarter?: number;
  gameClockSeconds?: number;
  homeScore?: number;
  awayScore?: number;
  gameStatus?: GameStatus;
}): NBAGame {
  return {
    gameId: params.gameId,
    homeTeam: params.homeTeam,
    awayTeam: params.awayTeam,
    currentQuarter: params.currentQuarter ?? 0,
    gameClockSeconds: params.gameClockSeconds ?? 720, // 12 minutes in seconds
    homeScore: params.homeScore ?? 0,
    awayScore: params.awayScore ?? 0,
    gameStatus: params.gameStatus ?? GameStatus.SCHEDULED,
    scheduledStartTime: params.scheduledStartTime,
    lastUpdated: new Date()
  };
}
