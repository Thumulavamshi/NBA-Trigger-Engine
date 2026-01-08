/**
 * Service to map between different NBA team naming formats
 */
export class TeamMappingService {
  // Map team abbreviations to full names used by The Odds API
  private static readonly TEAM_MAP: Record<string, string> = {
    // Atlantic Division
    'BOS': 'Boston Celtics',
    'BKN': 'Brooklyn Nets',
    'NYK': 'New York Knicks',
    'PHI': 'Philadelphia 76ers',
    'TOR': 'Toronto Raptors',
    
    // Central Division
    'CHI': 'Chicago Bulls',
    'CLE': 'Cleveland Cavaliers',
    'DET': 'Detroit Pistons',
    'IND': 'Indiana Pacers',
    'MIL': 'Milwaukee Bucks',
    
    // Southeast Division
    'ATL': 'Atlanta Hawks',
    'CHA': 'Charlotte Hornets',
    'MIA': 'Miami Heat',
    'ORL': 'Orlando Magic',
    'WAS': 'Washington Wizards',
    
    // Northwest Division
    'DEN': 'Denver Nuggets',
    'MIN': 'Minnesota Timberwolves',
    'OKC': 'Oklahoma City Thunder',
    'POR': 'Portland Trail Blazers',
    'UTA': 'Utah Jazz',
    
    // Pacific Division
    'GSW': 'Golden State Warriors',
    'LAC': 'Los Angeles Clippers',
    'LAL': 'Los Angeles Lakers',
    'PHX': 'Phoenix Suns',
    'SAC': 'Sacramento Kings',
    
    // Southwest Division
    'DAL': 'Dallas Mavericks',
    'HOU': 'Houston Rockets',
    'MEM': 'Memphis Grizzlies',
    'NOP': 'New Orleans Pelicans',
    'SAS': 'San Antonio Spurs',
  };

  /**
   * Convert team abbreviation to full name
   * @param abbreviation - Team abbreviation (e.g., 'SAS', 'MEM')
   * @returns Full team name (e.g., 'San Antonio Spurs', 'Memphis Grizzlies')
   */
  static getFullName(abbreviation: string): string | undefined {
    return this.TEAM_MAP[abbreviation.toUpperCase()];
  }

  /**
   * Convert full name to abbreviation
   * @param fullName - Full team name (e.g., 'San Antonio Spurs')
   * @returns Team abbreviation (e.g., 'SAS')
   */
  static getAbbreviation(fullName: string): string | undefined {
    const normalized = fullName.toLowerCase().trim();
    for (const [abbr, name] of Object.entries(this.TEAM_MAP)) {
      if (name.toLowerCase() === normalized) {
        return abbr;
      }
    }
    return undefined;
  }

  /**
   * Find matching Odds API game based on team abbreviations
   * @param awayAbbr - Away team abbreviation
   * @param homeAbbr - Home team abbreviation
   * @param oddsGames - List of games from The Odds API
   * @returns Matching game ID or undefined
   */
  static findMatchingOddsGame(
    awayAbbr: string,
    homeAbbr: string,
    oddsGames: Array<{ gameId: string; homeTeam: string; awayTeam: string }>
  ): string | undefined {
    const awayFull = this.getFullName(awayAbbr);
    const homeFull = this.getFullName(homeAbbr);

    if (!awayFull || !homeFull) {
      return undefined;
    }

    const match = oddsGames.find(
      game => game.awayTeam === awayFull && game.homeTeam === homeFull
    );

    return match?.gameId;
  }

  /**
   * Check if team abbreviation is valid
   */
  static isValidAbbreviation(abbr: string): boolean {
    return abbr.toUpperCase() in this.TEAM_MAP;
  }

  /**
   * Get all team abbreviations
   */
  static getAllAbbreviations(): string[] {
    return Object.keys(this.TEAM_MAP);
  }

  /**
   * Get all full team names
   */
  static getAllFullNames(): string[] {
    return Object.values(this.TEAM_MAP);
  }
}
