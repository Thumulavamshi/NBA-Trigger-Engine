import { OddsFetcher } from './OddsFetcher';
import { OddsSnapshot, MarketType } from '../models';
import { OddsNormalizationService } from './OddsNormalizationService';
import { logger } from '../utils/logger';

/**
 * Odds Service Configuration
 */
export interface OddsServiceConfig {
  /** Array of odds fetchers to use, in fallback order */
  fetchers: OddsFetcher[];
  /** Enable caching of odds */
  enableCache?: boolean;
  /** Cache TTL in milliseconds */
  cacheTTL?: number;
}

/**
 * Cached odds entry
 */
interface CachedOdds {
  snapshots: OddsSnapshot[];
  timestamp: Date;
}

/**
 * Odds Service
 * Central service for fetching, normalizing, and managing betting odds
 * with support for multiple sportsbooks and graceful fallback
 */
export class OddsService {
  private static instance: OddsService;
  private fetchers: OddsFetcher[];
  private enableCache: boolean;
  private cacheTTL: number;
  private oddsCache: Map<string, CachedOdds> = new Map();

  private constructor(config: OddsServiceConfig) {
    this.fetchers = config.fetchers || [];
    this.enableCache = config.enableCache ?? true;
    this.cacheTTL = config.cacheTTL ?? 30000; // 30 seconds default
  }

  /**
   * Initialize the Odds Service with configuration
   */
  public static initialize(config: OddsServiceConfig): OddsService {
    OddsService.instance = new OddsService(config);
    logger.info('OddsService initialized', {
      numFetchers: config.fetchers.length,
      enableCache: config.enableCache ?? true
    });
    return OddsService.instance;
  }

  /**
   * Get singleton instance (must be initialized first)
   */
  public static getInstance(): OddsService {
    if (!OddsService.instance) {
      throw new Error('OddsService not initialized. Call initialize() first.');
    }
    return OddsService.instance;
  }

  /**
   * Fetch odds for a game with fallback support
   * Attempts each fetcher in order until one succeeds
   */
  public async fetchOdds(gameId: string): Promise<OddsSnapshot[]> {
    const cacheKey = `odds-${gameId}`;

    // Check cache first
    if (this.enableCache && this.oddsCache.has(cacheKey)) {
      const cached = this.oddsCache.get(cacheKey)!;
      const age = Date.now() - cached.timestamp.getTime();
      
      if (age < this.cacheTTL) {
        logger.info(`Returning cached odds for game ${gameId}`, { age });
        return cached.snapshots;
      }
    }

    // Try each fetcher with fallback
    for (const fetcher of this.fetchers) {
      try {
        const isAvailable = await fetcher.isAvailable();
        if (!isAvailable) {
          logger.warning(`${fetcher.getSportsbookName()} unavailable, trying next fetcher`);
          continue;
        }

        const odds = await fetcher.fetchOdds(gameId);
        
        if (odds && odds.length > 0) {
          // Normalize and validate
          const normalized = OddsNormalizationService.normalize(odds);
          
          // Cache result
          if (this.enableCache) {
            this.oddsCache.set(cacheKey, {
              snapshots: normalized,
              timestamp: new Date()
            });
          }

          logger.info(`Successfully fetched odds from ${fetcher.getSportsbookName()} for game ${gameId}`, {
            snapshots: odds.length
          });
          
          return normalized;
        }
      } catch (error) {
        logger.warning(`Failed to fetch odds from ${fetcher.getSportsbookName()}`, { error });
        // Continue to next fetcher
      }
    }

    // All fetchers failed
    logger.error(`All odds fetchers failed for game ${gameId}`);
    return [];
  }

  /**
   * Fetch odds from all available fetchers and combine results
   */
  public async fetchOddsFromAll(gameId: string): Promise<OddsSnapshot[]> {
    const allOdds: OddsSnapshot[] = [];
    const errors: string[] = [];

    for (const fetcher of this.fetchers) {
      try {
        const isAvailable = await fetcher.isAvailable();
        if (!isAvailable) {
          logger.warning(`${fetcher.getSportsbookName()} unavailable`);
          continue;
        }

        const odds = await fetcher.fetchOdds(gameId);
        if (odds && odds.length > 0) {
          const normalized = OddsNormalizationService.normalize(odds);
          allOdds.push(...normalized);
        }
      } catch (error) {
        const errorMsg = `Failed to fetch from ${fetcher.getSportsbookName()}: ${error}`;
        logger.warning(errorMsg);
        errors.push(errorMsg);
      }
    }

    logger.info(`Fetched odds from all sources for game ${gameId}`, {
      totalSnapshots: allOdds.length,
      errors: errors.length
    });

    return allOdds;
  }

  /**
   * Get consensus odds for a specific market
   */
  public async getConsensusOdds(gameId: string, marketType: MarketType) {
    const allOdds = await this.fetchOddsFromAll(gameId);
    
    if (allOdds.length === 0) {
      logger.warning(`No odds available for consensus calculation, game ${gameId}`);
      return null;
    }

    return OddsNormalizationService.getConsensusLine(allOdds, gameId, marketType);
  }

  /**
   * Get the best available odds from any sportsbook
   */
  public async getBestOdds(gameId: string, marketType: MarketType) {
    const allOdds = await this.fetchOddsFromAll(gameId);
    
    if (allOdds.length === 0) {
      logger.warning(`No odds available for best line, game ${gameId}`);
      return null;
    }

    return OddsNormalizationService.compareOdds(allOdds, gameId, marketType);
  }

  /**
   * Clear the odds cache
   */
  public clearCache(): void {
    this.oddsCache.clear();
    logger.info('Odds cache cleared');
  }

  /**
   * Get cache statistics
   */
  public getCacheStats(): { size: number; entries: Array<{ key: string; age: number }> } {
    const entries = Array.from(this.oddsCache.entries()).map(([key, value]) => ({
      key,
      age: Date.now() - value.timestamp.getTime()
    }));

    return {
      size: this.oddsCache.size,
      entries
    };
  }

  /**
   * Register a new fetcher (useful for dynamic sportsbook registration)
   */
  public registerFetcher(fetcher: OddsFetcher): void {
    this.fetchers.push(fetcher);
    logger.info(`Registered new odds fetcher: ${fetcher.getSportsbookName()}`);
  }

  /**
   * Get list of registered fetchers
   */
  public getRegisteredFetchers(): string[] {
    return this.fetchers.map(f => f.getSportsbookName());
  }

  /**
   * Health check: verify at least one fetcher is available
   */
  public async healthCheck(): Promise<{ healthy: boolean; availableFetchers: string[] }> {
    const available: string[] = [];

    for (const fetcher of this.fetchers) {
      try {
        if (await fetcher.isAvailable()) {
          available.push(fetcher.getSportsbookName());
        }
      } catch (error) {
        logger.warning(`Health check failed for ${fetcher.getSportsbookName()}`);
      }
    }

    const healthy = available.length > 0;
    if (!healthy) {
      logger.error('OddsService health check failed: no available fetchers');
    }

    return { healthy, availableFetchers: available };
  }
}

export const oddsService = OddsService.getInstance;
