/**
 * Market Type Enum
 * Defines the type of betting market
 */
export enum MarketType {
  TOTAL = 'total',          // Over/Under total points
  SPREAD = 'spread',        // Point spread
  MONEYLINE = 'moneyline',  // Win/Loss odds
  TEAM_TOTAL = 'team_total' // Individual team total
}

/**
 * Odds Snapshot Model
 * Captures betting odds at a specific point in time
 */
export interface OddsSnapshot {
  /** Unique identifier for this snapshot */
  snapshotId: string;
  
  /** Game ID this snapshot is for */
  gameId: string;
  
  /** Name of the sportsbook providing these odds */
  sportsbookName: string;
  
  /** Type of betting market */
  marketType: MarketType;
  
  /** The line value (e.g., 220.5 for totals, -7.5 for spread) */
  lineValue: number;
  
  /** Odds for the over/favorite (in American format, e.g., -110) */
  oddsOver?: number;
  
  /** Odds for the under/underdog (in American format, e.g., -110) */
  oddsUnder?: number;
  
  /** For spreads/moneylines: which team this line is for */
  team?: string;
  
  /** Timestamp when this snapshot was captured */
  timestamp: Date;
  
  /** Whether these are live or pre-game odds */
  isLive: boolean;
  
  /** Additional metadata */
  metadata?: Record<string, any>;
}

/**
 * Factory function to create a new Odds Snapshot
 */
export function createOddsSnapshot(params: {
  snapshotId: string;
  gameId: string;
  sportsbookName: string;
  marketType: MarketType;
  lineValue: number;
  oddsOver?: number;
  oddsUnder?: number;
  team?: string;
  isLive?: boolean;
}): OddsSnapshot {
  return {
    snapshotId: params.snapshotId,
    gameId: params.gameId,
    sportsbookName: params.sportsbookName,
    marketType: params.marketType,
    lineValue: params.lineValue,
    oddsOver: params.oddsOver,
    oddsUnder: params.oddsUnder,
    team: params.team,
    timestamp: new Date(),
    isLive: params.isLive ?? false
  };
}

/**
 * Odds Comparison
 * Helper to compare odds across multiple sportsbooks
 */
export interface OddsComparison {
  gameId: string;
  marketType: MarketType;
  snapshots: OddsSnapshot[];
  bestLineOver?: OddsSnapshot;
  bestLineUnder?: OddsSnapshot;
  averageLine: number;
  comparedAt: Date;
}
