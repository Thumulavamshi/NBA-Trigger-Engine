import { OddsFetcher } from './OddsFetcher';
import { OddsSnapshot, MarketType, createOddsSnapshot } from '../models';
import { logger } from '../utils/logger';

/**
 * The Odds API Response Types
 */
interface TheOddsAPIGame {
  id: string;
  sport_key: string;
  commence_time: string;
  home_team: string;
  away_team: string;
  bookmakers: TheOddsAPIBookmaker[];
}

interface TheOddsAPIBookmaker {
  key: string;
  title: string;
  last_update: string;
  markets: TheOddsAPIMarket[];
}

interface TheOddsAPIMarket {
  key: string; // 'h2h', 'spreads', 'totals'
  outcomes: TheOddsAPIOutcome[];
}

interface TheOddsAPIOutcome {
  name: string;
  price: number; // American odds
  point?: number; // For spreads and totals
}

/**
 * Real implementation of OddsFetcher using The Odds API
 * Fetches live NBA odds from multiple sportsbooks
 */
export class TheOddsAPIFetcher implements OddsFetcher {
  private apiKey: string;
  private baseUrl: string = 'https://api.the-odds-api.com/v4';
  private sport: string = 'basketball_nba';
  private regions: string = 'us'; // US sportsbooks
  private markets: string = 'h2h,spreads,totals'; // All market types
  private oddsFormat: string = 'american';

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  getSportsbookName(): string {
    return 'TheOddsAPI';
  }

  async isAvailable(): Promise<boolean> {
    try {
      // Simple health check - just verify API responds
      const url = `${this.baseUrl}/sports/${this.sport}/odds?apiKey=${this.apiKey}&regions=${this.regions}&markets=${this.markets}&oddsFormat=${this.oddsFormat}`;
      const response = await fetch(url);
      
      if (response.status === 401) {
        logger.error('The Odds API: Invalid API key');
        return false;
      }
      
      if (response.status === 429) {
        logger.error('The Odds API: Rate limit reached');
        return false;
      }

      return response.ok;
    } catch (error) {
      logger.error('The Odds API availability check failed', { error });
      return false;
    }
  }

  async fetchOdds(gameId: string): Promise<OddsSnapshot[]> {
    try {
      logger.info(`Fetching odds from The Odds API for game ${gameId}`);

      const url = `${this.baseUrl}/sports/${this.sport}/odds?apiKey=${this.apiKey}&regions=${this.regions}&markets=${this.markets}&oddsFormat=${this.oddsFormat}`;
      
      const response = await fetch(url);

      if (!response.ok) {
        logger.error(`The Odds API request failed: ${response.status} ${response.statusText}`);
        return [];
      }

      // Check remaining requests in header
      const remainingRequests = response.headers.get('x-requests-remaining');
      if (remainingRequests) {
        logger.info(`The Odds API requests remaining: ${remainingRequests}`);
      }

      const games: TheOddsAPIGame[] = await response.json() as TheOddsAPIGame[];
      
      // Find the specific game by matching team names with gameId
      // gameId format might be like "LAL@GSW" or similar
      const game = this.findGameById(games, gameId);
      
      if (!game) {
        logger.error(`Game ${gameId} not found in The Odds API response`);
        return [];
      }

      // Convert all bookmaker odds to OddsSnapshot format
      const snapshots: OddsSnapshot[] = [];
      
      for (const bookmaker of game.bookmakers) {
        const bookmakerSnapshots = this.convertBookmakerToSnapshots(
          game,
          bookmaker
        );
        snapshots.push(...bookmakerSnapshots);
      }

      logger.info(`Fetched ${snapshots.length} odds snapshots for game ${gameId}`);
      return snapshots;

    } catch (error) {
      logger.error(`Failed to fetch odds from The Odds API for game ${gameId}`, { error });
      return [];
    }
  }

  /**
   * List available games with basic info (useful for clients to know gameIds)
   */
  async listAvailableGames(): Promise<Array<{ gameId: string; homeTeam: string; awayTeam: string; commenceTime: string }>> {
    try {
      const url = `${this.baseUrl}/sports/${this.sport}/odds?apiKey=${this.apiKey}&regions=${this.regions}&markets=${this.markets}&oddsFormat=${this.oddsFormat}`;
      const response = await fetch(url);

      if (!response.ok) {
        logger.error(`The Odds API games list failed: ${response.status} ${response.statusText}`);
        return [];
      }

      const games: TheOddsAPIGame[] = await response.json() as TheOddsAPIGame[];

      return games.map(g => ({
        gameId: g.id,
        homeTeam: g.home_team,
        awayTeam: g.away_team,
        commenceTime: g.commence_time
      }));
    } catch (error) {
      logger.error('Failed to list games from The Odds API', { error });
      return [];
    }
  }

  /**
   * Fetch all live games with odds
   */
  async fetchAllLiveGames(): Promise<TheOddsAPIGame[]> {
    try {
      const url = `${this.baseUrl}/sports/${this.sport}/odds?apiKey=${this.apiKey}&regions=${this.regions}&markets=${this.markets}&oddsFormat=${this.oddsFormat}`;
      
      const response = await fetch(url);
      
      if (!response.ok) {
        logger.error(`The Odds API request failed: ${response.status}`);
        return [];
      }

      const games: TheOddsAPIGame[] = await response.json() as TheOddsAPIGame[];
      
      // Filter to only live/upcoming games
      const now = new Date();
      return games.filter(game => new Date(game.commence_time) <= now);
      
    } catch (error) {
      logger.error('Failed to fetch all games from The Odds API', { error });
      return [];
    }
  }

  private findGameById(games: TheOddsAPIGame[], gameId: string): TheOddsAPIGame | undefined {
    // Try exact match first
    let game = games.find(g => g.id === gameId);
    if (game) return game;

    // Try matching by team names (gameId might be "LAL@GSW")
    const teams = gameId.split('@').map(t => t.trim());
    if (teams.length === 2) {
      game = games.find(g => 
        (g.away_team.includes(teams[0]) || teams[0].includes(g.away_team)) &&
        (g.home_team.includes(teams[1]) || teams[1].includes(g.home_team))
      );
    }

    return game;
  }

  private convertBookmakerToSnapshots(
    game: TheOddsAPIGame,
    bookmaker: TheOddsAPIBookmaker
  ): OddsSnapshot[] {
    const snapshots: OddsSnapshot[] = [];
    const isLive = new Date(game.commence_time) <= new Date();

    for (const market of bookmaker.markets) {
      const marketSnapshots = this.convertMarketToSnapshots(
        game.id,
        bookmaker,
        market,
        isLive
      );
      snapshots.push(...marketSnapshots);
    }

    return snapshots;
  }

  private convertMarketToSnapshots(
    gameId: string,
    bookmaker: TheOddsAPIBookmaker,
    market: TheOddsAPIMarket,
    isLive: boolean
  ): OddsSnapshot[] {
    const snapshots: OddsSnapshot[] = [];
    const timestamp = new Date(bookmaker.last_update);

    switch (market.key) {
      case 'totals':
        // Total points over/under
        const overOutcome = market.outcomes.find(o => o.name === 'Over');
        const underOutcome = market.outcomes.find(o => o.name === 'Under');
        
        if (overOutcome && underOutcome && overOutcome.point !== undefined) {
          snapshots.push(createOddsSnapshot({
            snapshotId: `${bookmaker.key}-${gameId}-total-${Date.now()}`,
            gameId,
            sportsbookName: bookmaker.title,
            marketType: MarketType.TOTAL,
            lineValue: overOutcome.point,
            oddsOver: overOutcome.price,
            oddsUnder: underOutcome.price,
            isLive
          }));
        }
        break;

      case 'spreads':
        // Point spread for each team
        for (const outcome of market.outcomes) {
          if (outcome.point !== undefined) {
            snapshots.push(createOddsSnapshot({
              snapshotId: `${bookmaker.key}-${gameId}-spread-${outcome.name}-${Date.now()}`,
              gameId,
              sportsbookName: bookmaker.title,
              marketType: MarketType.SPREAD,
              lineValue: outcome.point,
              oddsOver: outcome.price,
              team: outcome.name,
              isLive
            }));
          }
        }
        break;

      case 'h2h':
        // Moneyline (head to head)
        for (const outcome of market.outcomes) {
          snapshots.push(createOddsSnapshot({
            snapshotId: `${bookmaker.key}-${gameId}-moneyline-${outcome.name}-${Date.now()}`,
            gameId,
            sportsbookName: bookmaker.title,
            marketType: MarketType.MONEYLINE,
            lineValue: outcome.price,
            team: outcome.name,
            isLive
          }));
        }
        break;
    }

    return snapshots;
  }
}
