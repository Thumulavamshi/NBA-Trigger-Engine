import { BallDontLieNBAFetcher } from './BallDontLieNBAFetcher';
import { GameStateService, gameStateService } from './GameStateService';
import { TriggerEvaluationService, triggerEvaluationService } from './TriggerEvaluationService';
import { AlertService, alertService, AlertPayload } from './AlertService';
import { OddsService } from './OddsService';
import { HistoricalMetricsService, historicalMetricsService } from './HistoricalMetricsService';
import { GameState, EvaluationResult, ScoreSnapshot } from './evaluators';
import { NBAGame, GameStatus } from '../models';
import { logger } from '../utils/logger';
import config from '../config';

/**
 * Scanner status enum
 */
export enum ScannerStatus {
  STOPPED = 'stopped',
  RUNNING = 'running',
  PAUSED = 'paused',
  ERROR = 'error'
}

/**
 * Scanner statistics
 */
export interface ScannerStats {
  status: ScannerStatus;
  gamesScanned: number;
  triggersEvaluated: number;
  alertsSent: number;
  errors: number;
  lastScanTime: Date | null;
  lastScanDurationMs: number;
  uptime: number;
}

/**
 * Live Scanner Service
 * The main orchestration service that:
 * 1. Polls for live NBA games
 * 2. Updates game state
 * 3. Evaluates triggers
 * 4. Sends alerts when triggers fire
 */
export class LiveScannerService {
  private static instance: LiveScannerService;
  
  private nbaFetcher: BallDontLieNBAFetcher;
  private oddsService: OddsService | null = null;
  
  private status: ScannerStatus = ScannerStatus.STOPPED;
  private pollingInterval: number;
  private scannerTimer: NodeJS.Timeout | null = null;
  private startTime: Date | null = null;
  
  // In-memory game state cache for quick access
  private gameStates: Map<string, GameState> = new Map();
  
  // Statistics
  private stats: ScannerStats = {
    status: ScannerStatus.STOPPED,
    gamesScanned: 0,
    triggersEvaluated: 0,
    alertsSent: 0,
    errors: 0,
    lastScanTime: null,
    lastScanDurationMs: 0,
    uptime: 0
  };

  private constructor(nbaApiKey?: string) {
    const apiConfig = config.getApiConfig();
    this.nbaFetcher = new BallDontLieNBAFetcher(nbaApiKey || apiConfig.ballDontLieApiKey);
    this.pollingInterval = apiConfig.pollingIntervalMs || 10000;

    logger.info('LiveScannerService initialized', {
      pollingInterval: this.pollingInterval
    });
  }

  /**
   * Initialize singleton instance
   */
  public static initialize(nbaApiKey?: string): LiveScannerService {
    if (!LiveScannerService.instance) {
      LiveScannerService.instance = new LiveScannerService(nbaApiKey);
    }
    return LiveScannerService.instance;
  }

  /**
   * Get singleton instance
   */
  public static getInstance(): LiveScannerService {
    if (!LiveScannerService.instance) {
      throw new Error('LiveScannerService not initialized. Call initialize() first.');
    }
    return LiveScannerService.instance;
  }

  /**
   * Set the odds service (must be initialized separately)
   */
  public setOddsService(service: OddsService): void {
    this.oddsService = service;
  }

  /**
   * Start the scanner
   */
  public async start(): Promise<void> {
    if (this.status === ScannerStatus.RUNNING) {
      logger.warning('Scanner is already running');
      return;
    }

    logger.info('Starting LiveScannerService...');
    this.status = ScannerStatus.RUNNING;
    this.stats.status = ScannerStatus.RUNNING;
    this.startTime = new Date();

    // Run initial scan immediately
    await this.runScanCycle();

    // Set up polling interval
    this.scannerTimer = setInterval(async () => {
      if (this.status === ScannerStatus.RUNNING) {
        await this.runScanCycle();
      }
    }, this.pollingInterval);

    logger.info('LiveScannerService started', { pollingInterval: this.pollingInterval });
  }

  /**
   * Stop the scanner
   */
  public stop(): void {
    if (this.scannerTimer) {
      clearInterval(this.scannerTimer);
      this.scannerTimer = null;
    }

    this.status = ScannerStatus.STOPPED;
    this.stats.status = ScannerStatus.STOPPED;
    logger.info('LiveScannerService stopped');
  }

  /**
   * Pause the scanner (keeps timer but skips processing)
   */
  public pause(): void {
    this.status = ScannerStatus.PAUSED;
    this.stats.status = ScannerStatus.PAUSED;
    logger.info('LiveScannerService paused');
  }

  /**
   * Resume the scanner from paused state
   */
  public resume(): void {
    if (this.status === ScannerStatus.PAUSED) {
      this.status = ScannerStatus.RUNNING;
      this.stats.status = ScannerStatus.RUNNING;
      logger.info('LiveScannerService resumed');
    }
  }

  /**
   * Run a single scan cycle
   */
  private async runScanCycle(): Promise<void> {
    const startTime = Date.now();
    
    try {
      logger.info('Starting scan cycle');

      // 1. Fetch live games
      const games = await this.fetchLiveGames();
      
      if (games.length === 0) {
        logger.info('No live games found');
        return;
      }

      logger.info(`Found ${games.length} live games`);

      // 2. Process each game
      for (const game of games) {
        try {
          await this.processGame(game);
          this.stats.gamesScanned++;
        } catch (error) {
          logger.error(`Error processing game ${game.gameId}`, { 
            error: error instanceof Error ? error.message : error 
          });
          this.stats.errors++;
        }
      }

      // Update scan statistics
      this.stats.lastScanTime = new Date();
      this.stats.lastScanDurationMs = Date.now() - startTime;

      logger.info('Scan cycle complete', {
        gamesProcessed: games.length,
        duration: this.stats.lastScanDurationMs
      });

    } catch (error) {
      logger.error('Scan cycle failed', { 
        error: error instanceof Error ? error.message : error 
      });
      this.stats.errors++;
      
      // Don't stop the scanner on transient errors
      // Only stop on fatal/repeated errors
    }
  }

  /**
   * Fetch live games from the API
   */
  private async fetchLiveGames(): Promise<NBAGame[]> {
    try {
      // Fetch today's games that are in progress
      const today = new Date().toISOString().split('T')[0];
      const games = await this.nbaFetcher.fetchLiveGames(today, false);
      
      // Filter to only live games (in progress)
      return games.filter(g => g.gameStatus === GameStatus.LIVE);
    } catch (error) {
      logger.error('Failed to fetch live games', { 
        error: error instanceof Error ? error.message : error 
      });
      return [];
    }
  }

  /**
   * Process a single game: update state, evaluate triggers, send alerts
   */
  private async processGame(game: NBAGame): Promise<void> {
    const gameId = game.gameId;

    // 1. Update game state
    const gameState = await this.updateGameState(game);

    // 2. Evaluate triggers
    const results = await triggerEvaluationService.evaluateTriggers(gameState);
    this.stats.triggersEvaluated += results.length;

    // 3. Process triggered alerts
    for (const result of results) {
      if (result.triggered) {
        await this.processTriggeredAlert(result, gameState);
      }
    }
  }

  /**
   * Update game state with latest data
   */
  private async updateGameState(game: NBAGame): Promise<GameState> {
    // Get existing state or create new
    let existingState = this.gameStates.get(game.gameId);
    
    // Build new score snapshot
    const newSnapshot: ScoreSnapshot = {
      timestamp: new Date(),
      quarter: game.currentQuarter,
      gameClockSeconds: game.gameClockSeconds,
      homeScore: game.homeScore,
      awayScore: game.awayScore
    };

    // Build score history
    let scoreHistory: ScoreSnapshot[] = existingState?.scoreHistory || [];
    
    // Only add snapshot if score changed or significant time passed
    const lastSnapshot = scoreHistory[scoreHistory.length - 1];
    if (!lastSnapshot || 
        lastSnapshot.homeScore !== newSnapshot.homeScore || 
        lastSnapshot.awayScore !== newSnapshot.awayScore ||
        lastSnapshot.quarter !== newSnapshot.quarter) {
      scoreHistory.push(newSnapshot);
    }

    // Limit history size (keep last 200 snapshots)
    if (scoreHistory.length > 200) {
      scoreHistory = scoreHistory.slice(-200);
    }

    // Build game state
    const gameState: GameState = {
      gameId: game.gameId,
      homeTeam: game.homeTeam,
      awayTeam: game.awayTeam,
      currentQuarter: game.currentQuarter,
      gameClockSeconds: game.gameClockSeconds,
      homeScore: game.homeScore,
      awayScore: game.awayScore,
      gameStatus: game.gameStatus,
      scheduledStartTime: game.scheduledStartTime,
      actualStartTime: game.actualStartTime,
      scoreHistory,
      rollingWindows: existingState?.rollingWindows || {},
      triggersFired: existingState?.triggersFired || [],
      lastEvaluationAt: new Date()
    };

    // Update in-memory cache
    this.gameStates.set(game.gameId, gameState);

    // Persist to database
    await gameStateService.upsertFromGame(game, {
      scoreHistory,
      triggersFired: gameState.triggersFired,
      lastEvaluationAt: gameState.lastEvaluationAt
    });

    return gameState;
  }

  /**
   * Process a triggered alert
   */
  private async processTriggeredAlert(
    result: EvaluationResult,
    gameState: GameState
  ): Promise<void> {
    try {
      // Check for duplicate (already fired)
      if (gameState.triggersFired.includes(result.trigger.triggerId) && !result.trigger.isRepeatable) {
        logger.info(`Skipping duplicate trigger: ${result.trigger.triggerId}`);
        return;
      }

      // Fetch odds snapshot if available
      let oddsSnapshot: Record<string, any> | undefined;
      let pregameLine: Record<string, any> | undefined;

      if (this.oddsService) {
        try {
          const odds = await this.oddsService.fetchOdds(gameState.gameId);
          if (odds.length > 0) {
            oddsSnapshot = {
              spreads: odds.filter(o => o.marketType === 'spread'),
              totals: odds.filter(o => o.marketType === 'total'),
              moneylines: odds.filter(o => o.marketType === 'moneyline'),
              fetchedAt: new Date().toISOString()
            };
          }
        } catch (error) {
          logger.warning('Failed to fetch odds for alert', { 
            error: error instanceof Error ? error.message : error 
          });
        }
      }

      // Fetch historical metrics
      let historicalMetrics: Record<string, any> | undefined;
      try {
        const metrics = await historicalMetricsService.getHistoricalMetrics(result.trigger.triggerId);
        if (metrics) {
          historicalMetrics = {
            hitRateOverall: metrics.hitRateOverall,
            hitRateRecent: metrics.hitRateRecent,
            averageDeltaVsPregame: metrics.averageDeltaVsPregame,
            sampleSize: metrics.sampleSize
          };
        }
      } catch (error) {
        logger.warning('Failed to fetch historical metrics', { 
          error: error instanceof Error ? error.message : error 
        });
      }

      // Save evaluation result to database
      const dbResult = await triggerEvaluationService.createEvaluationResult({
        triggerId: result.trigger.triggerId,
        gameId: gameState.gameId,
        conditionSnapshot: result.conditionSnapshot,
        triggerParameters: result.trigger.parameters,
        historicalMetrics,
        timestampFired: result.timestampFired,
        notes: result.description
      });

      // Build alert payload
      const alertPayload: AlertPayload = {
        triggerId: result.trigger.triggerId,
        gameId: gameState.gameId,
        teams: {
          home: gameState.homeTeam,
          away: gameState.awayTeam
        },
        gameTime: {
          quarter: gameState.currentQuarter,
          gameClockSeconds: gameState.gameClockSeconds
        },
        triggerDetails: {
          triggerName: result.trigger.triggerName,
          description: result.description,
          triggeringTeam: result.triggeringTeam,
          conditionType: result.trigger.conditionType,
          parameters: result.trigger.parameters,
          ...result.conditionSnapshot.additionalContext
        },
        oddsSnapshot,
        pregameLine,
        historicalMetrics
      };

      // Create and send alert
      await alertService.createAlert({
        triggerEvaluationResultId: dbResult.id,
        triggerId: result.trigger.triggerId,
        gameId: gameState.gameId,
        payload: alertPayload,
        deliveryChannel: 'console',
        status: 'pending'
      });

      // Mark trigger as fired in game state
      gameState.triggersFired.push(result.trigger.triggerId);
      this.gameStates.set(gameState.gameId, gameState);

      // Update database
      await gameStateService.markTriggerFired(
        gameState.gameId,
        result.trigger.triggerId,
        result.timestampFired || new Date()
      );

      this.stats.alertsSent++;

      // Log alert (console delivery)
      logger.info('🚨 ALERT TRIGGERED', {
        trigger: result.trigger.triggerName,
        game: `${gameState.awayTeam} @ ${gameState.homeTeam}`,
        score: `${gameState.awayScore}-${gameState.homeScore}`,
        quarter: gameState.currentQuarter,
        description: result.description,
        triggeringTeam: result.triggeringTeam
      });

    } catch (error) {
      logger.error('Failed to process triggered alert', {
        triggerId: result.trigger.triggerId,
        gameId: gameState.gameId,
        error: error instanceof Error ? error.message : error
      });
      this.stats.errors++;
    }
  }

  /**
   * Get scanner statistics
   */
  public getStats(): ScannerStats {
    const now = Date.now();
    return {
      ...this.stats,
      uptime: this.startTime ? now - this.startTime.getTime() : 0
    };
  }

  /**
   * Get current scanner status
   */
  public getStatus(): ScannerStatus {
    return this.status;
  }

  /**
   * Get game state from cache
   */
  public getGameState(gameId: string): GameState | undefined {
    return this.gameStates.get(gameId);
  }

  /**
   * Get all cached game states
   */
  public getAllGameStates(): Map<string, GameState> {
    return this.gameStates;
  }

  /**
   * Clear game state cache
   */
  public clearGameStateCache(): void {
    this.gameStates.clear();
    logger.info('Game state cache cleared');
  }

  /**
   * Force a single scan cycle (for testing/manual triggering)
   */
  public async forceScan(): Promise<void> {
    await this.runScanCycle();
  }

  /**
   * Health check
   */
  public async healthCheck(): Promise<{
    healthy: boolean;
    status: ScannerStatus;
    nbaApiAvailable: boolean;
    stats: ScannerStats;
  }> {
    const nbaAvailable = await this.nbaFetcher.isAvailable();
    const healthy = this.status === ScannerStatus.RUNNING && nbaAvailable;

    return {
      healthy,
      status: this.status,
      nbaApiAvailable: nbaAvailable,
      stats: this.getStats()
    };
  }
}

export default LiveScannerService;
