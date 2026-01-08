import { NBAGame, createNBAGame, GameStatus } from '../models/NBAGame';
import { logger } from '../utils/logger';

/**
 * BallDontLie API v1 Response Types
 */
interface BallDontLieGame {
  id: number;
  date: string;
  season: number;
  status: string; // ISO timestamp like "2026-01-04T00:30:00Z"
  period: number; // 0 = scheduled, 1-4 = quarters, 5+ = OT
  time: string | null; // "MM:SS" or null if not in progress
  postseason: boolean;
  home_team_score: number;
  visitor_team_score: number;
  datetime: string;
  home_team: BallDontLieTeam;
  visitor_team: BallDontLieTeam;
  // Quarter scores
  home_q1: number | null;
  home_q2: number | null;
  home_q3: number | null;
  home_q4: number | null;
  visitor_q1: number | null;
  visitor_q2: number | null;
  visitor_q3: number | null;
  visitor_q4: number | null;
}

interface BallDontLieTeam {
  id: number;
  abbreviation: string;
  city: string;
  conference: string;
  division: string;
  full_name: string;
  name: string;
}

/**
 * BallDontLie NBA Data Fetcher
 * Fetches live NBA game data from balldontlie.io v1 API
 */
export class BallDontLieNBAFetcher {
  private baseUrl: string = 'https://api.balldontlie.io/v1';
  private apiKey?: string;

  constructor(apiKey?: string) {
    this.apiKey = apiKey?.trim() || undefined;
  }

  private getHeaders(): Record<string, string> {
    // balldontlie v1 uses Authorization header with API key directly (no Bearer)
    return this.apiKey ? { Authorization: this.apiKey } : {};
  }

  async isAvailable(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/games?per_page=1`, {
        headers: this.getHeaders()
      });

      if (response.status === 401 || response.status === 403) {
        logger.error('BallDontLie API unauthorized — check API key');
        return false;
      }

      return response.ok;
    } catch (error) {
      logger.error('BallDontLie availability check failed', { error });
      return false;
    }
  }

  /**
   * Fetch all live games for a specific date
   * @param dateStr - Date string in YYYY-MM-DD format
   * @param includeScheduled - If true, includes scheduled games (period = 0)
   */
  async fetchLiveGames(dateStr?: string, includeScheduled: boolean = false): Promise<NBAGame[]> {
    try {
      const date = dateStr || new Date().toISOString().split('T')[0];
      logger.info(`Fetching games from BallDontLie for ${date}`, { includeScheduled });

      const url = `${this.baseUrl}/games?dates[]=${date}&per_page=100`;
      const response = await fetch(url, { headers: this.getHeaders() });

      if (!response.ok) {
        logger.error(`BallDontLie request failed: ${response.status}`);
        return [];
      }

      const data = await response.json() as { data: BallDontLieGame[] };
      const games = data.data || [];

      // Filter: live = period > 0 (in progress or finished), or include scheduled if requested
      const filteredGames = includeScheduled 
        ? games 
        : games.filter(g => g.period > 0);

      const nbaGames: NBAGame[] = filteredGames.map(game => 
        this.convertToNBAGame(game)
      );

      logger.info(`Fetched ${nbaGames.length} live/completed games`, { date });
      return nbaGames;
    } catch (error) {
      logger.error('Failed to fetch live games from BallDontLie', { error });
      return [];
    }
  }

  /**
   * Fetch a specific game by ID
   */
  async fetchGameById(gameId: string): Promise<NBAGame | null> {
    try {
      logger.info(`Fetching game ${gameId} from BallDontLie`);

      // Try to parse gameId as numeric ID first
      const numericId = parseInt(gameId, 10);
      if (!isNaN(numericId)) {
        const url = `${this.baseUrl}/games/${numericId}`;
        const response = await fetch(url, { headers: this.getHeaders() });

        if (response.ok) {
          const game = await response.json() as BallDontLieGame;
          return this.convertToNBAGame(game);
        }
      }

      // Fallback: search by team abbreviations (LAL@GSW format)
      const [awayAbbr, homeAbbr] = gameId.includes('@') 
        ? gameId.split('@').map(t => t.trim())
        : [gameId, ''];

      if (homeAbbr) {
        return await this.findGameByTeams(awayAbbr, homeAbbr);
      }

      logger.warning(`Game ${gameId} not found in BallDontLie`);
      return null;
    } catch (error) {
      logger.error(`Failed to fetch game ${gameId}`, { error });
      return null;
    }
  }

  /**
   * Find a game by team abbreviations
   * Searches today and the next 7 days for the game
   */
  private async findGameByTeams(awayAbbr: string, homeAbbr: string): Promise<NBAGame | null> {
    try {
      // Search today and next 7 days
      const today = new Date();
      for (let i = 0; i <= 7; i++) {
        const searchDate = new Date(today);
        searchDate.setDate(today.getDate() + i);
        const dateStr = searchDate.toISOString().split('T')[0];
        
        const url = `${this.baseUrl}/games?dates[]=${dateStr}&per_page=100`;
        const response = await fetch(url, { headers: this.getHeaders() });

        if (!response.ok) continue;

        const data = await response.json() as { data: BallDontLieGame[] };
        const games = data.data || [];

        const game = games.find(g =>
          (g.visitor_team.abbreviation === awayAbbr && g.home_team.abbreviation === homeAbbr) ||
          (g.visitor_team.abbreviation === homeAbbr && g.home_team.abbreviation === awayAbbr)
        );
        
        if (game) return this.convertToNBAGame(game);
      }

      return null;
    } catch (error) {
      logger.error('Failed to find game by teams', { error });
      return null;
    }
  }

  /**
   * Convert BallDontLie v1 game format to NBAGame
   */
  private convertToNBAGame(game: BallDontLieGame): NBAGame {
    const gameStatus = this.parseStatus(game);
    const quarter = game.period || 0;
    
    // Parse time (MM:SS) or default to 0
    let gameClockSeconds = 0;
    if (game.time && game.time.includes(':')) {
      const [minutes, seconds] = game.time.split(':').map(Number);
      gameClockSeconds = (minutes || 0) * 60 + (seconds || 0);
    }

    const gameId = `${game.visitor_team.abbreviation}@${game.home_team.abbreviation}-${game.date}`;

    return createNBAGame({
      gameId,
      homeTeam: game.home_team.abbreviation,
      awayTeam: game.visitor_team.abbreviation,
      scheduledStartTime: new Date(game.datetime || game.date),
      currentQuarter: quarter,
      gameClockSeconds,
      homeScore: game.home_team_score || 0,
      awayScore: game.visitor_team_score || 0,
      gameStatus
    });
  }

  private parseStatus(game: BallDontLieGame): GameStatus {
    // period = 0 means scheduled
    // period 1-4 or time is set means live
    // period > 0 with time null and scores > 0 means finished
    if (game.period === 0) return GameStatus.SCHEDULED;
    if (game.time !== null) return GameStatus.LIVE;
    if (game.period > 0 && (game.home_team_score > 0 || game.visitor_team_score > 0)) {
      return GameStatus.FINISHED;
    }
    return GameStatus.SCHEDULED;
  }
}
