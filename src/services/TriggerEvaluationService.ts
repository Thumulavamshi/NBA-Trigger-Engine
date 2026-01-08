import prisma from '../config/prisma';
import { TriggerParameters, TriggerDefinition } from '../models';
import { EvaluatorFactory, GameState, EvaluationResult, ScoreSnapshot } from './evaluators';
import { triggerCatalogService } from './TriggerCatalogService';
import { logger } from '../utils/logger';

export interface ConditionSnapshotInput {
  quarter: number;
  gameClockSeconds: number;
  homeScore: number;
  awayScore: number;
  triggeringTeam?: string;
  additionalContext?: Record<string, any>;
  [key: string]: any;
}

export interface CreateEvaluationResultInput {
  triggerId: string;
  gameId: string;
  conditionSnapshot: ConditionSnapshotInput;
  triggerParameters: TriggerParameters;
  historicalMetrics?: Record<string, any>;
  notes?: string;
  timestampFired?: Date;
}

/**
 * Trigger Evaluation Service
 * Handles trigger evaluation logic and stores results
 */
export class TriggerEvaluationService {
  private evaluatorFactory: EvaluatorFactory;

  constructor() {
    this.evaluatorFactory = EvaluatorFactory.getInstance();
  }

  /**
   * Evaluate all active triggers against a game state
   * @param gameState - The current game state to evaluate
   * @returns Array of evaluation results for triggers that fired
   */
  async evaluateTriggers(gameState: GameState): Promise<EvaluationResult[]> {
    const results: EvaluationResult[] = [];
    const activeTriggers = triggerCatalogService.getActiveTriggers();

    logger.info(`Evaluating ${activeTriggers.length} triggers for game ${gameState.gameId}`);

    for (const trigger of activeTriggers) {
      try {
        // Skip if trigger already fired for this game (non-repeatable)
        if (!trigger.isRepeatable && gameState.triggersFired.includes(trigger.triggerId)) {
          continue;
        }

        // Get the appropriate evaluator
        const evaluator = this.evaluatorFactory.getEvaluatorForTrigger(trigger);
        if (!evaluator) {
          logger.warning(`No evaluator found for trigger ${trigger.triggerId} (${trigger.conditionType})`);
          continue;
        }

        // Evaluate the trigger
        const result = evaluator.evaluate(gameState, trigger);
        if (result && result.triggered) {
          results.push(result);
          logger.info(`Trigger fired: ${trigger.triggerId}`, {
            gameId: gameState.gameId,
            triggerName: trigger.triggerName,
            description: result.description
          });
        }
      } catch (error) {
        logger.error(`Error evaluating trigger ${trigger.triggerId}`, { 
          error: error instanceof Error ? error.message : error,
          gameId: gameState.gameId 
        });
      }
    }

    logger.info(`Evaluation complete: ${results.length} triggers fired for game ${gameState.gameId}`);
    return results;
  }

  /**
   * Evaluate specific triggers against a game state
   * @param gameState - The current game state
   * @param triggerIds - Array of trigger IDs to evaluate
   */
  async evaluateSpecificTriggers(
    gameState: GameState, 
    triggerIds: string[]
  ): Promise<EvaluationResult[]> {
    const results: EvaluationResult[] = [];

    for (const triggerId of triggerIds) {
      const trigger = triggerCatalogService.getTriggerById(triggerId);
      if (!trigger) {
        logger.warning(`Trigger not found: ${triggerId}`);
        continue;
      }

      if (!trigger.isActive) {
        logger.warning(`Trigger is inactive: ${triggerId}`);
        continue;
      }

      const evaluator = this.evaluatorFactory.getEvaluatorForTrigger(trigger);
      if (!evaluator) {
        continue;
      }

      const result = evaluator.evaluate(gameState, trigger);
      if (result && result.triggered) {
        results.push(result);
      }
    }

    return results;
  }

  /**
   * Create an evaluation result in the database
   */
  async createEvaluationResult(input: CreateEvaluationResultInput) {
    return prisma.triggerEvaluationResult.create({
      data: {
        triggerId: input.triggerId,
        gameId: input.gameId,
        timestampFired: input.timestampFired ?? new Date(),
        conditionSnapshot: input.conditionSnapshot,
        historicalMetrics: input.historicalMetrics ?? {},
        triggerParameters: input.triggerParameters,
        isProcessed: false,
        notes: input.notes
      }
    });
  }

  /**
   * Save evaluation results to the database
   * @param results - Array of evaluation results to save
   */
  async saveEvaluationResults(results: EvaluationResult[]): Promise<void> {
    for (const result of results) {
      await this.createEvaluationResult({
        triggerId: result.trigger.triggerId,
        gameId: result.gameId,
        conditionSnapshot: result.conditionSnapshot,
        triggerParameters: result.trigger.parameters,
        timestampFired: result.timestampFired,
        notes: result.description
      });
    }
  }

  /**
   * List evaluation results for a game
   */
  listByGame(gameId: string) {
    return prisma.triggerEvaluationResult.findMany({
      where: { gameId },
      orderBy: { timestampFired: 'desc' }
    });
  }

  /**
   * Get recent evaluation results
   */
  listRecent(limit: number = 50) {
    return prisma.triggerEvaluationResult.findMany({
      orderBy: { timestampFired: 'desc' },
      take: limit
    });
  }

  /**
   * Mark an evaluation result as processed
   */
  async markAsProcessed(resultId: string) {
    return prisma.triggerEvaluationResult.update({
      where: { id: resultId },
      data: { isProcessed: true }
    });
  }

  /**
   * Get evaluator coverage statistics
   */
  getEvaluatorStats() {
    const activeTriggers = triggerCatalogService.getActiveTriggers();
    return this.evaluatorFactory.validateTriggerCoverage(activeTriggers);
  }
}

export const triggerEvaluationService = new TriggerEvaluationService();