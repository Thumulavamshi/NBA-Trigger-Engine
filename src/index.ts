import { logger } from './utils/logger';
import config from './config';
import {
  NBAGame,
  TriggerDefinition,
  TriggerEvaluationResult,
  OddsSnapshot,
  GameStatus,
  Sport,
  ConditionType,
  OutcomeType,
  MarketType,
  createNBAGame,
  createTriggerDefinition,
  createTriggerEvaluationResult,
  createOddsSnapshot
} from './models';
import { triggerCatalogService } from './services/TriggerCatalogService';

/**
 * NBA Trigger System - Entry Point
 * Backend-only system for detecting and evaluating NBA game triggers
 */

async function main() {
  logger.info('=== NBA Trigger System Starting ===');
  
  const appConfig = config.getConfig();
  logger.info('Configuration loaded', {
    pollingInterval: appConfig.api.pollingIntervalMs,
    logLevel: appConfig.logging.level
  });

  // Load trigger catalog at startup
  await triggerCatalogService.loadCatalog();
  
  // Validate catalog
  const validation = triggerCatalogService.validateCatalog();
  if (!validation.valid) {
    logger.error('Trigger catalog validation failed', { errors: validation.errors });
    process.exit(1);
  }

  // Display catalog statistics
  const stats = triggerCatalogService.getCatalogStats();
  logger.info('Trigger catalog statistics', stats);

  // Get and display active triggers
  const activeTriggers = triggerCatalogService.getActiveTriggers();
  logger.info(`Loaded ${activeTriggers.length} active triggers`);
  
  activeTriggers.forEach(trigger => {
    logger.info(`  - ${trigger.triggerName}`, {
      id: trigger.triggerId,
      type: trigger.conditionType,
      params: trigger.parameters
    });
  });

  // Example: Create a sample NBA game
  const sampleGame = createNBAGame({
    gameId: 'nba-2026-01-02-lal-gsw',
    homeTeam: 'GSW',
    awayTeam: 'LAL',
    scheduledStartTime: new Date('2026-01-02T19:00:00'),
    currentQuarter: 2,
    gameClockSeconds: 360,
    homeScore: 45,
    awayScore: 42,
    gameStatus: GameStatus.LIVE
  });
  
  logger.info('Sample NBA Game created', { 
    gameId: sampleGame.gameId,
    status: sampleGame.gameStatus,
    score: `${sampleGame.awayTeam} ${sampleGame.awayScore} @ ${sampleGame.homeTeam} ${sampleGame.homeScore}`
  });

  // Example: Get specific trigger types
  const scoringRunTriggers = triggerCatalogService.getTriggersByType(ConditionType.SCORING_RUN);
  const scoringDroughtTriggers = triggerCatalogService.getTriggersByType(ConditionType.SCORING_DROUGHT);
  
  logger.info('Trigger breakdown by type', {
    scoringRuns: scoringRunTriggers.length,
    scoringDroughts: scoringDroughtTriggers.length
  });

  logger.info('=== NBA Trigger System Ready ===');
  logger.info('✅ SET 1: Domain models initialized');
  logger.info('✅ SET 2: Trigger catalog loaded');
  logger.info('Next steps: Implement per-game state management and live scanning');
}

// Run the application
main().catch((error) => {
  logger.error('Fatal error in main', { error: error.message, stack: error.stack });
  process.exit(1);
});
