import { OddsSnapshot, MarketType, OddsComparison } from '../models';
import { logger } from '../utils/logger';

/**
 * Odds Normalization Service
 * Normalizes odds from different sportsbooks into a common format
 * and provides comparison and analysis utilities
 */
export class OddsNormalizationService {
  /**
   * Normalize odds to a standard format
   * Ensures consistent handling of different sportsbook formats
   */
  static normalize(odds: OddsSnapshot[]): OddsSnapshot[] {
    return odds.map(odd => ({
      ...odd,
      timestamp: odd.timestamp instanceof Date ? odd.timestamp : new Date(odd.timestamp)
    }));
  }

  /**
   * Compare odds from multiple sportsbooks for the same market
   */
  static compareOdds(snapshots: OddsSnapshot[], gameId: string, marketType: MarketType): OddsComparison {
    const filtered = snapshots.filter(s => s.gameId === gameId && s.marketType === marketType);

    const bestLineOver = filtered.reduce((best, current) => {
      if (!best) return current;
      if (!current.oddsOver || !best.oddsOver) return best;
      // Better odds for over means higher (closer to 0 or positive)
      return current.oddsOver > best.oddsOver ? current : best;
    });

    const bestLineUnder = filtered.reduce((best, current) => {
      if (!best) return current;
      if (!current.oddsUnder || !best.oddsUnder) return best;
      // Better odds for under means higher (closer to 0 or positive)
      return current.oddsUnder > best.oddsUnder ? current : best;
    });

    const averageLine = filtered.length > 0
      ? filtered.reduce((sum, s) => sum + s.lineValue, 0) / filtered.length
      : 0;

    return {
      gameId,
      marketType,
      snapshots: filtered,
      bestLineOver,
      bestLineUnder,
      averageLine,
      comparedAt: new Date()
    };
  }

  /**
   * Get the consensus line across sportsbooks
   * Returns the average line with standard deviation
   */
  static getConsensusLine(snapshots: OddsSnapshot[], gameId: string, marketType: MarketType): {
    consensus: number;
    stdDev: number;
    range: { min: number; max: number };
  } {
    const filtered = snapshots.filter(s => s.gameId === gameId && s.marketType === marketType);

    if (filtered.length === 0) {
      return {
        consensus: 0,
        stdDev: 0,
        range: { min: 0, max: 0 }
      };
    }

    const lines = filtered.map(s => s.lineValue);
    const consensus = lines.reduce((a, b) => a + b, 0) / lines.length;
    
    const variance = lines.reduce((sum, line) => {
      return sum + Math.pow(line - consensus, 2);
    }, 0) / lines.length;

    const stdDev = Math.sqrt(variance);
    const min = Math.min(...lines);
    const max = Math.max(...lines);

    return {
      consensus,
      stdDev,
      range: { min, max }
    };
  }

  /**
   * Detect consensus shift (odds movement) across sportsbooks
   * Useful for identifying sharp money or line adjustments
   */
  static detectLineMovement(
    previousSnapshots: OddsSnapshot[],
    currentSnapshots: OddsSnapshot[],
    gameId: string,
    marketType: MarketType,
    threshold: number = 0.5
  ): { hasMovement: boolean; movement: number; direction: 'up' | 'down' | 'none' } {
    const prev = this.getConsensusLine(previousSnapshots, gameId, marketType);
    const curr = this.getConsensusLine(currentSnapshots, gameId, marketType);

    const movement = curr.consensus - prev.consensus;
    const hasMovement = Math.abs(movement) >= threshold;
    const direction = movement > 0 ? 'up' : movement < 0 ? 'down' : 'none';

    return {
      hasMovement,
      movement,
      direction: direction as 'up' | 'down' | 'none'
    };
  }

  /**
   * Convert American odds to implied probability
   */
  static americanToImpliedProbability(americanOdds: number): number {
    if (americanOdds > 0) {
      return 100 / (americanOdds + 100);
    } else {
      return Math.abs(americanOdds) / (Math.abs(americanOdds) + 100);
    }
  }

  /**
   * Check if odds are significantly outliers compared to consensus
   */
  static isOutlier(snapshot: OddsSnapshot, allSnapshots: OddsSnapshot[], threshold: number = 2): boolean {
    const consensus = this.getConsensusLine(
      allSnapshots,
      snapshot.gameId,
      snapshot.marketType
    );

    const standardDeviations = Math.abs(snapshot.lineValue - consensus.consensus) / consensus.stdDev;
    return standardDeviations > threshold;
  }

  /**
   * Validate odds snapshot for integrity
   */
  static validate(snapshot: OddsSnapshot): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!snapshot.snapshotId) {
      errors.push('snapshotId is required');
    }

    if (!snapshot.gameId) {
      errors.push('gameId is required');
    }

    if (!snapshot.sportsbookName) {
      errors.push('sportsbookName is required');
    }

    if (snapshot.lineValue === undefined || snapshot.lineValue === null) {
      errors.push('lineValue is required');
    }

    if (!snapshot.timestamp) {
      errors.push('timestamp is required');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }
}
