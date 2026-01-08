import { OddsFetcher, RawOddsResponse } from './OddsFetcher';
import { OddsSnapshot, MarketType, createOddsSnapshot } from '../models';
import { logger } from '../utils/logger';

/**
 * Mock ESPN Sportsbook Fetcher
 * Simulates odds from ESPN with realistic mock data
 */
export class MockESPNOddsFetcher implements OddsFetcher {
  getSportsbookName(): string {
    return 'ESPN';
  }

  async isAvailable(): Promise<boolean> {
    // Mock fetcher is always available
    return true;
  }

  async fetchOdds(gameId: string): Promise<OddsSnapshot[]> {
    try {
      logger.info(`Fetching odds from ESPN for game ${gameId}`);
      
      // Simulate API call delay
      await new Promise(resolve => setTimeout(resolve, 100));

      // Generate mock odds based on game ID
      const response = this.generateMockResponse(gameId);
      return this.normalizeResponse(response);
    } catch (error) {
      logger.error(`Failed to fetch odds from ESPN for game ${gameId}`, { error });
      return [];
    }
  }

  private generateMockResponse(gameId: string): RawOddsResponse {
    // Generate consistent but varying odds based on game ID hash
    const hash = gameId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const baseTotal = 210 + (hash % 30);
    const baseSpread = -5 + (hash % 5);

    return {
      gameId,
      sportsbook: 'ESPN',
      lines: [
        {
          marketType: 'total',
          lineValue: baseTotal + 0.5,
          oddsOver: -110,
          oddsUnder: -110
        },
        {
          marketType: 'spread',
          team: 'home',
          lineValue: baseSpread,
          oddsOver: -110,
          oddsUnder: -110
        }
      ],
      timestamp: new Date().toISOString(),
      isLive: true
    };
  }

  private normalizeResponse(response: RawOddsResponse): OddsSnapshot[] {
    return response.lines.map((line, index) => {
      const marketType = this.parseMarketType(line.marketType);
      
      return createOddsSnapshot({
        snapshotId: `espn-${response.gameId}-${index}`,
        gameId: response.gameId,
        sportsbookName: response.sportsbook,
        marketType,
        lineValue: line.lineValue,
        oddsOver: line.oddsOver,
        oddsUnder: line.oddsUnder,
        team: line.team,
        isLive: response.isLive
      });
    });
  }

  private parseMarketType(market: string): MarketType {
    const typeMap: Record<string, MarketType> = {
      'total': MarketType.TOTAL,
      'spread': MarketType.SPREAD,
      'moneyline': MarketType.MONEYLINE,
      'team_total': MarketType.TEAM_TOTAL
    };
    return typeMap[market] || MarketType.TOTAL;
  }
}

/**
 * Mock DraftKings Sportsbook Fetcher
 * Simulates odds from DraftKings with realistic mock data
 */
export class MockDraftKingsOddsFetcher implements OddsFetcher {
  getSportsbookName(): string {
    return 'DraftKings';
  }

  async isAvailable(): Promise<boolean> {
    return true;
  }

  async fetchOdds(gameId: string): Promise<OddsSnapshot[]> {
    try {
      logger.info(`Fetching odds from DraftKings for game ${gameId}`);
      
      // Simulate API call delay
      await new Promise(resolve => setTimeout(resolve, 120));

      const response = this.generateMockResponse(gameId);
      return this.normalizeResponse(response);
    } catch (error) {
      logger.error(`Failed to fetch odds from DraftKings for game ${gameId}`, { error });
      return [];
    }
  }

  private generateMockResponse(gameId: string): RawOddsResponse {
    const hash = gameId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const baseTotal = 212 + (hash % 30);
    const baseSpread = -4.5 + (hash % 5);

    return {
      gameId,
      sportsbook: 'DraftKings',
      lines: [
        {
          marketType: 'total',
          lineValue: baseTotal + 0.5,
          oddsOver: -110,
          oddsUnder: -110
        },
        {
          marketType: 'spread',
          team: 'home',
          lineValue: baseSpread,
          oddsOver: -110,
          oddsUnder: -110
        },
        {
          marketType: 'moneyline',
          team: 'home',
          lineValue: -200,
          oddsOver: -200
        }
      ],
      timestamp: new Date().toISOString(),
      isLive: true
    };
  }

  private normalizeResponse(response: RawOddsResponse): OddsSnapshot[] {
    return response.lines.map((line, index) => {
      const marketType = this.parseMarketType(line.marketType);
      
      return createOddsSnapshot({
        snapshotId: `draftkings-${response.gameId}-${index}`,
        gameId: response.gameId,
        sportsbookName: response.sportsbook,
        marketType,
        lineValue: line.lineValue,
        oddsOver: line.oddsOver,
        oddsUnder: line.oddsUnder,
        team: line.team,
        isLive: response.isLive
      });
    });
  }

  private parseMarketType(market: string): MarketType {
    const typeMap: Record<string, MarketType> = {
      'total': MarketType.TOTAL,
      'spread': MarketType.SPREAD,
      'moneyline': MarketType.MONEYLINE,
      'team_total': MarketType.TEAM_TOTAL
    };
    return typeMap[market] || MarketType.TOTAL;
  }
}

/**
 * Mock FanDuel Sportsbook Fetcher
 * Simulates odds from FanDuel with realistic mock data
 */
export class MockFanDuelOddsFetcher implements OddsFetcher {
  getSportsbookName(): string {
    return 'FanDuel';
  }

  async isAvailable(): Promise<boolean> {
    return true;
  }

  async fetchOdds(gameId: string): Promise<OddsSnapshot[]> {
    try {
      logger.info(`Fetching odds from FanDuel for game ${gameId}`);
      
      // Simulate API call delay
      await new Promise(resolve => setTimeout(resolve, 90));

      const response = this.generateMockResponse(gameId);
      return this.normalizeResponse(response);
    } catch (error) {
      logger.error(`Failed to fetch odds from FanDuel for game ${gameId}`, { error });
      return [];
    }
  }

  private generateMockResponse(gameId: string): RawOddsResponse {
    const hash = gameId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const baseTotal = 211 + (hash % 30);
    const baseSpread = -5.5 + (hash % 5);

    return {
      gameId,
      sportsbook: 'FanDuel',
      lines: [
        {
          marketType: 'total',
          lineValue: baseTotal + 0.5,
          oddsOver: -110,
          oddsUnder: -110
        },
        {
          marketType: 'spread',
          team: 'home',
          lineValue: baseSpread,
          oddsOver: -110,
          oddsUnder: -110
        }
      ],
      timestamp: new Date().toISOString(),
      isLive: true
    };
  }

  private normalizeResponse(response: RawOddsResponse): OddsSnapshot[] {
    return response.lines.map((line, index) => {
      const marketType = this.parseMarketType(line.marketType);
      
      return createOddsSnapshot({
        snapshotId: `fanduel-${response.gameId}-${index}`,
        gameId: response.gameId,
        sportsbookName: response.sportsbook,
        marketType,
        lineValue: line.lineValue,
        oddsOver: line.oddsOver,
        oddsUnder: line.oddsUnder,
        team: line.team,
        isLive: response.isLive
      });
    });
  }

  private parseMarketType(market: string): MarketType {
    const typeMap: Record<string, MarketType> = {
      'total': MarketType.TOTAL,
      'spread': MarketType.SPREAD,
      'moneyline': MarketType.MONEYLINE,
      'team_total': MarketType.TEAM_TOTAL
    };
    return typeMap[market] || MarketType.TOTAL;
  }
}
