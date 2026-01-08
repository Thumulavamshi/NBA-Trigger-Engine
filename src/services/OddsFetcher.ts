import { OddsSnapshot } from '../models/OddsSnapshot';

/**
 * OddsFetcher Interface
 * Abstraction for fetching odds from different sportsbooks
 */
export interface OddsFetcher {
  /**
   * Get the name of this sportsbook
   */
  getSportsbookName(): string;

  /**
   * Fetch current odds for a specific game
   * @param gameId - The NBA game ID
   * @returns Array of odds snapshots, or empty array if unavailable
   */
  fetchOdds(gameId: string): Promise<OddsSnapshot[]>;

  /**
   * Check if the fetcher is available (can reach the service)
   */
  isAvailable(): Promise<boolean>;
}

/**
 * Raw odds response from external API
 */
export interface RawOddsResponse {
  gameId: string;
  sportsbook: string;
  lines: Array<{
    marketType: string;
    lineValue: number;
    oddsOver?: number;
    oddsUnder?: number;
    team?: string;
  }>;
  timestamp: string;
  isLive: boolean;
}
