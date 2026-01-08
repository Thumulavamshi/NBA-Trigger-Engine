import express, { Request, Response } from 'express';
import cors from 'cors';
import config from './config';
import { TriggerCatalogService, triggerCatalogService } from './services/TriggerCatalogService';
import { OddsService, TheOddsAPIFetcher, BallDontLieNBAFetcher, gameStateService, historicalMetricsService, alertService, triggerEvaluationService, LiveScannerService, ScannerStatus } from './services';
import { TeamMappingService } from './services/TeamMappingService';
import { MarketType, NBAGame } from './models';
import { logger } from './utils/logger';

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;

// Initialize services
const apiConfig = config.getApiConfig();
const oddsFetcher = new TheOddsAPIFetcher(apiConfig.theOddsApiKey);
const oddsService = OddsService.initialize({ fetchers: [oddsFetcher], enableCache: true, cacheTTL: 30000 });
const nbaFetcher = new BallDontLieNBAFetcher(apiConfig.ballDontLieApiKey);

// Initialize the Live Scanner Service
const liveScanner = LiveScannerService.initialize(apiConfig.ballDontLieApiKey);
liveScanner.setOddsService(oddsService);

// Persist trigger catalog to DB for historical metrics alignment
(async () => {
  await triggerCatalogService.loadCatalog();
  await historicalMetricsService.syncCatalog(triggerCatalogService.getAllTriggers());
  logger.info('Trigger catalog synced to database');
})();

app.get('/health', async (_req: Request, res: Response) => {
  const oddsHealth = await oddsService.healthCheck();
  const nbaAvailable = await nbaFetcher.isAvailable();
  res.json({
    status: 'ok',
    oddsHealthy: oddsHealth.healthy,
    nbaDataHealthy: nbaAvailable,
    availableOddsFetchers: oddsHealth.availableFetchers,
    hasOddsApiKey: Boolean(apiConfig.theOddsApiKey),
    hasBallDontLieApiKey: Boolean(apiConfig.ballDontLieApiKey)
  });
});

app.get('/triggers', (_req: Request, res: Response) => {
  const triggers = triggerCatalogService.getActiveTriggers();
  res.json({ count: triggers.length, triggers });
});

app.get('/games/live', async (req: Request, res: Response) => {
  try {
    const date = req.query.date as string | undefined;
    const includeScheduled = req.query.includeScheduled === 'true';
    const games = await nbaFetcher.fetchLiveGames(date, includeScheduled);

    await Promise.all(games.map(async (game) => {
      await persistGameState(game);
    }));

    res.json({ count: games.length, games });
  } catch (error: any) {
    logger.error('Failed to fetch live games', { error: error?.message });
    res.status(500).json({ error: 'Failed to fetch live games' });
  }
});

app.get('/games/:gameId', async (req: Request, res: Response) => {
  try {
    const { gameId } = req.params;
    const game = await nbaFetcher.fetchGameById(gameId);
    
    if (!game) {
      return res.status(404).json({ error: `Game ${gameId} not found` });
    }
    
    if (game) {
      await persistGameState(game);
    }

    res.json({ game });
  } catch (error: any) {
    logger.error('Failed to fetch game', { error: error?.message });
    res.status(500).json({ error: 'Failed to fetch game' });
  }
});

// IMPORTANT: /odds/games must come BEFORE /odds/:gameId to avoid route conflict
app.get('/odds/games', async (_req: Request, res: Response) => {
  try {
    const games = await oddsFetcher.listAvailableGames();
    res.json({ count: games.length, games });
  } catch (error: any) {
    logger.error('Failed to list odds games', { error: error?.message });
    res.status(500).json({ error: 'Failed to list odds games' });
  }
});

app.get('/odds/:gameId', async (req: Request, res: Response) => {
  const { gameId } = req.params;
  const market = req.query.market as string | undefined;

  try {
    const odds = await oddsService.fetchOdds(gameId);
    const normalizedMarket = market?.toLowerCase();
    const filtered = normalizedMarket
      ? odds.filter(o => o.marketType === normalizedMarket)
      : odds;

    res.json({ gameId, count: filtered.length, odds: filtered });
  } catch (error: any) {
    logger.error('Failed to fetch odds', { gameId, error: error?.message });
    res.status(500).json({ error: 'Failed to fetch odds' });
  }
});

app.get('/game-with-odds/:gameId', async (req: Request, res: Response) => {
  const { gameId } = req.params;

  try {
    // Fetch game data
    const game = await nbaFetcher.fetchGameById(gameId);
    
    if (!game) {
      return res.status(404).json({ error: `Game ${gameId} not found` });
    }

    // Extract team abbreviations from the game
    const awayAbbr = game.awayTeam;
    const homeAbbr = game.homeTeam;

    // Get available odds games
    const oddsGames = await oddsFetcher.listAvailableGames();
    
    // Find matching odds gameId using team mapping
    const oddsGameId = TeamMappingService.findMatchingOddsGame(awayAbbr, homeAbbr, oddsGames);
    
    // Fetch odds if matching game found
    const odds = oddsGameId ? await oddsService.fetchOdds(oddsGameId) : [];

    res.json({ 
      gameId, 
      game, 
      odds: { 
        count: odds.length, 
        data: odds,
        oddsGameId: oddsGameId || null,
        matchedTeams: oddsGameId ? {
          away: TeamMappingService.getFullName(awayAbbr),
          home: TeamMappingService.getFullName(homeAbbr)
        } : null
      } 
    });
  } catch (error: any) {
    logger.error('Failed to fetch game with odds', { gameId, error: error?.message });
    res.status(500).json({ error: 'Failed to fetch game with odds' });
  }
});

// Game state endpoints (SET 3)
app.get('/state/games', async (_req: Request, res: Response) => {
  try {
    const states = await gameStateService.listAll();
    res.json({ count: states.length, states });
  } catch (error: any) {
    logger.error('Failed to list game states', { error: error?.message });
    res.status(500).json({ error: 'Failed to list game states' });
  }
});

app.get('/state/:gameId', async (req: Request, res: Response) => {
  try {
    const state = await gameStateService.get(req.params.gameId);
    if (!state) {
      return res.status(404).json({ error: 'Game state not found' });
    }
    res.json({ state });
  } catch (error: any) {
    logger.error('Failed to fetch game state', { error: error?.message });
    res.status(500).json({ error: 'Failed to fetch game state' });
  }
});

// Historical metrics endpoints (SET 9)
app.get('/triggers/metrics', async (_req: Request, res: Response) => {
  try {
    const metrics = await historicalMetricsService.listAllMetrics();
    res.json({ count: metrics.length, metrics });
  } catch (error: any) {
    logger.error('Failed to list historical metrics', { error: error?.message });
    res.status(500).json({ error: 'Failed to list historical metrics' });
  }
});

app.post('/triggers/:triggerId/metrics', async (req: Request, res: Response) => {
  try {
    const triggerId = req.params.triggerId;
    const metrics = req.body || {};
    const saved = await historicalMetricsService.upsertHistoricalMetrics(triggerId, metrics);
    res.json({ metrics: saved });
  } catch (error: any) {
    logger.error('Failed to upsert historical metrics', { error: error?.message });
    res.status(500).json({ error: 'Failed to upsert historical metrics' });
  }
});

// Alert endpoints (SET 10)
app.get('/alerts/recent', async (_req: Request, res: Response) => {
  try {
    const alerts = await alertService.listRecent();
    res.json({ count: alerts.length, alerts });
  } catch (error: any) {
    logger.error('Failed to list alerts', { error: error?.message });
    res.status(500).json({ error: 'Failed to list alerts' });
  }
});

app.get('/alerts/game/:gameId', async (req: Request, res: Response) => {
  try {
    const alerts = await alertService.listAlertsForGame(req.params.gameId);
    res.json({ count: alerts.length, alerts });
  } catch (error: any) {
    logger.error('Failed to list game alerts', { error: error?.message });
    res.status(500).json({ error: 'Failed to list game alerts' });
  }
});

app.post('/alerts', async (req: Request, res: Response) => {
  try {
    const { triggerId, gameId, conditionSnapshot, triggerParameters, payload, historicalMetrics, notes } = req.body || {};

    if (!triggerId || !gameId || !conditionSnapshot || !triggerParameters || !payload) {
      return res.status(400).json({ error: 'triggerId, gameId, conditionSnapshot, triggerParameters, and payload are required' });
    }

    const evaluation = await triggerEvaluationService.createEvaluationResult({
      triggerId,
      gameId,
      conditionSnapshot,
      triggerParameters,
      historicalMetrics,
      notes
    });

    const alert = await alertService.createAlert({
      triggerEvaluationResultId: evaluation.id,
      triggerId,
      gameId,
      payload
    });

    res.status(201).json({ alert, evaluationResult: evaluation });
  } catch (error: any) {
    logger.error('Failed to create alert', { error: error?.message });
    res.status(500).json({ error: 'Failed to create alert' });
  }
});

// ============= SCANNER ENDPOINTS =============

// Start the scanner
app.post('/scanner/start', async (_req: Request, res: Response) => {
  try {
    await liveScanner.start();
    res.json({ 
      message: 'Scanner started', 
      status: liveScanner.getStatus(),
      stats: liveScanner.getStats() 
    });
  } catch (error: any) {
    logger.error('Failed to start scanner', { error: error?.message });
    res.status(500).json({ error: 'Failed to start scanner' });
  }
});

// Stop the scanner
app.post('/scanner/stop', (_req: Request, res: Response) => {
  try {
    liveScanner.stop();
    res.json({ 
      message: 'Scanner stopped', 
      status: liveScanner.getStatus() 
    });
  } catch (error: any) {
    logger.error('Failed to stop scanner', { error: error?.message });
    res.status(500).json({ error: 'Failed to stop scanner' });
  }
});

// Pause the scanner
app.post('/scanner/pause', (_req: Request, res: Response) => {
  try {
    liveScanner.pause();
    res.json({ 
      message: 'Scanner paused', 
      status: liveScanner.getStatus() 
    });
  } catch (error: any) {
    logger.error('Failed to pause scanner', { error: error?.message });
    res.status(500).json({ error: 'Failed to pause scanner' });
  }
});

// Resume the scanner
app.post('/scanner/resume', (_req: Request, res: Response) => {
  try {
    liveScanner.resume();
    res.json({ 
      message: 'Scanner resumed', 
      status: liveScanner.getStatus() 
    });
  } catch (error: any) {
    logger.error('Failed to resume scanner', { error: error?.message });
    res.status(500).json({ error: 'Failed to resume scanner' });
  }
});

// Force a scan cycle (manual trigger)
app.post('/scanner/scan', async (_req: Request, res: Response) => {
  try {
    await liveScanner.forceScan();
    res.json({ 
      message: 'Scan cycle completed', 
      stats: liveScanner.getStats() 
    });
  } catch (error: any) {
    logger.error('Failed to run scan cycle', { error: error?.message });
    res.status(500).json({ error: 'Failed to run scan cycle' });
  }
});

// Get scanner status and stats
app.get('/scanner/status', async (_req: Request, res: Response) => {
  try {
    const health = await liveScanner.healthCheck();
    res.json(health);
  } catch (error: any) {
    logger.error('Failed to get scanner status', { error: error?.message });
    res.status(500).json({ error: 'Failed to get scanner status' });
  }
});

// Get cached game states from scanner
app.get('/scanner/games', (_req: Request, res: Response) => {
  try {
    const gameStates = liveScanner.getAllGameStates();
    const games = Array.from(gameStates.entries()).map(([id, state]) => ({
      gameId: id,
      teams: `${state.awayTeam} @ ${state.homeTeam}`,
      score: `${state.awayScore}-${state.homeScore}`,
      quarter: state.currentQuarter,
      gameClockSeconds: state.gameClockSeconds,
      triggersFired: state.triggersFired.length,
      scoreHistoryLength: state.scoreHistory.length
    }));
    res.json({ count: games.length, games });
  } catch (error: any) {
    logger.error('Failed to get scanner games', { error: error?.message });
    res.status(500).json({ error: 'Failed to get scanner games' });
  }
});

// Get evaluator coverage statistics
app.get('/scanner/evaluators', (_req: Request, res: Response) => {
  try {
    const coverage = triggerEvaluationService.getEvaluatorStats();
    res.json(coverage);
  } catch (error: any) {
    logger.error('Failed to get evaluator stats', { error: error?.message });
    res.status(500).json({ error: 'Failed to get evaluator stats' });
  }
});

// ============= SIMULATION ENDPOINTS =============

import { MockGameSimulator, mockGameSimulator } from './services';

// List available simulation scenarios
app.get('/simulate/scenarios', (_req: Request, res: Response) => {
  try {
    const scenarios = mockGameSimulator.getAvailableScenarios();
    res.json({ count: scenarios.length, scenarios });
  } catch (error: any) {
    logger.error('Failed to get scenarios', { error: error?.message });
    res.status(500).json({ error: 'Failed to get scenarios' });
  }
});

// Run a specific simulation scenario
app.post('/simulate/:scenarioKey', async (req: Request, res: Response) => {
  try {
    const { scenarioKey } = req.params;
    const speed = parseInt(req.query.speed as string) || 10;

    const scenario = MockGameSimulator.SCENARIOS[scenarioKey];
    if (!scenario) {
      return res.status(404).json({ 
        error: `Scenario '${scenarioKey}' not found`,
        available: Object.keys(MockGameSimulator.SCENARIOS)
      });
    }

    if (mockGameSimulator.isSimulationRunning()) {
      return res.status(409).json({ error: 'Simulation already running' });
    }

    const result = await mockGameSimulator.runScenario(scenario, speed);
    res.json({ success: true, result });
  } catch (error: any) {
    logger.error('Simulation failed', { error: error?.message });
    res.status(500).json({ error: 'Simulation failed', details: error?.message });
  }
});

// Run all simulation scenarios
app.post('/simulate/all', async (req: Request, res: Response) => {
  try {
    const speed = parseInt(req.query.speed as string) || 20;

    if (mockGameSimulator.isSimulationRunning()) {
      return res.status(409).json({ error: 'Simulation already running' });
    }

    const results = await mockGameSimulator.runAllScenarios(speed);
    const summary = {
      totalScenarios: results.length,
      totalTriggersDetected: results.reduce((sum, r) => sum + r.triggersDetected, 0),
      results
    };
    res.json({ success: true, summary });
  } catch (error: any) {
    logger.error('All simulations failed', { error: error?.message });
    res.status(500).json({ error: 'Simulations failed', details: error?.message });
  }
});

// Stop running simulation
app.post('/simulate/stop', (_req: Request, res: Response) => {
  try {
    mockGameSimulator.stop();
    res.json({ message: 'Simulation stopped' });
  } catch (error: any) {
    logger.error('Failed to stop simulation', { error: error?.message });
    res.status(500).json({ error: 'Failed to stop simulation' });
  }
});

// ============= SERVER STARTUP =============

app.listen(PORT, () => {
  logger.info(`HTTP API server running on port ${PORT}`);
  logger.info(`📡 Available endpoints:`);
  logger.info(`   GET  /health - Server and service health`);
  logger.info(`   GET  /triggers - List all active triggers`);
  logger.info(`   GET  /games/live - List live games today`);
  logger.info(`   GET  /games/:gameId - Get specific game data`);
  logger.info(`   GET  /odds/games - List games with odds IDs`);
  logger.info(`   GET  /odds/:gameId - Get odds for a game`);
  logger.info(`   GET  /game-with-odds/:gameId - Game + odds combined`);
  logger.info(`   GET  /state/games - List cached game state`);
  logger.info(`   GET  /state/:gameId - Get game state`);
  logger.info(`   GET  /triggers/metrics - List trigger metrics`);
  logger.info(`   POST /triggers/:triggerId/metrics - Upsert metrics`);
  logger.info(`   GET  /alerts/recent - List alerts`);
  logger.info(`   GET  /alerts/game/:gameId - List alerts for game`);
  logger.info(`   POST /alerts - Create alert and evaluation result`);
  logger.info(`🔍 Scanner endpoints:`);
  logger.info(`   POST /scanner/start - Start live scanner`);
  logger.info(`   POST /scanner/stop - Stop live scanner`);
  logger.info(`   POST /scanner/pause - Pause scanner`);
  logger.info(`   POST /scanner/resume - Resume scanner`);
  logger.info(`   POST /scanner/scan - Force a scan cycle`);
  logger.info(`   GET  /scanner/status - Get scanner health and stats`);
  logger.info(`   GET  /scanner/games - Get cached game states`);
  logger.info(`   GET  /scanner/evaluators - Get evaluator coverage`);
  logger.info(`🎮 Simulation endpoints:`);
  logger.info(`   GET  /simulate/scenarios - List available scenarios`);
  logger.info(`   POST /simulate/:scenarioKey - Run a scenario`);
  logger.info(`   POST /simulate/all - Run all scenarios`);
  logger.info(`   POST /simulate/stop - Stop running simulation`);
});

// Graceful shutdown handlers
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully...');
  liveScanner.stop();
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully...');
  liveScanner.stop();
  process.exit(0);
});

// Persist/merge per-game state (SET 3)
async function persistGameState(game: NBAGame) {
  const existing = await gameStateService.get(game.gameId);
  const history = Array.isArray(existing?.scoreHistory) ? existing?.scoreHistory : [];
  const lastEntry = history[history.length - 1] as any;
  const now = new Date();

  const shouldAppend = !lastEntry ||
    lastEntry.homeScore !== game.homeScore ||
    lastEntry.awayScore !== game.awayScore ||
    lastEntry.currentQuarter !== game.currentQuarter;

  const updatedHistory = shouldAppend
    ? [...history, {
        recordedAt: now.toISOString(),
        homeScore: game.homeScore,
        awayScore: game.awayScore,
        currentQuarter: game.currentQuarter,
        gameClockSeconds: game.gameClockSeconds
      }]
    : history;

  // Avoid unbounded growth
  const trimmedHistory = updatedHistory.slice(-200);

  await gameStateService.upsertFromGame(game, {
    scoreHistory: trimmedHistory,
    rollingWindows: (typeof existing?.rollingWindows === 'object' && existing?.rollingWindows !== null) ? existing.rollingWindows : {},
    triggersFired: Array.isArray(existing?.triggersFired) ? (existing.triggersFired as string[]).filter((item): item is string => item !== null) : [],
    lastEvaluationAt: existing?.lastEvaluationAt ?? undefined
  });
}

