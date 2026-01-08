import { TriggerParameters } from './TriggerDefinition';

/**
 * Trigger Condition Snapshot
 * Captures the exact state when a trigger fired
 */
export interface TriggerConditionSnapshot {
  /** Current quarter when trigger fired */
  quarter: number;
  
  /** Game clock in seconds when trigger fired */
  gameClockSeconds: number;
  
  /** Home team score when trigger fired */
  homeScore: number;
  
  /** Away team score when trigger fired */
  awayScore: number;
  
  /** The team that caused the trigger (if applicable) */
  triggeringTeam?: string;
  
  /** Any additional context about what triggered it */
  additionalContext?: Record<string, any>;
}

/**
 * Historical Metrics Reference
 * References to historical data related to this trigger
 */
export interface HistoricalMetricsReference {
  /** How often this trigger has occurred historically */
  historicalOccurrenceRate?: number;
  
  /** Win rate after this trigger fires */
  historicalWinRate?: Record<string, number>;
  
  /** Average point differential after trigger */
  averagePointDifferential?: number;
  
  /** Sample size for historical data */
  sampleSize?: number;
  
  /** Additional metrics */
  [key: string]: any;
}

/**
 * Trigger Evaluation Result Model
 * Records when a trigger fires and all relevant context
 */
export interface TriggerEvaluationResult {
  /** Unique identifier for this evaluation result */
  resultId: string;
  
  /** ID of the trigger that fired */
  triggerId: string;
  
  /** ID of the game where trigger fired */
  gameId: string;
  
  /** Exact timestamp when trigger fired */
  timestampFired: Date;
  
  /** Snapshot of game state when trigger fired */
  conditionSnapshot: TriggerConditionSnapshot;
  
  /** Reference to historical metrics at time of trigger */
  historicalMetrics: HistoricalMetricsReference;
  
  /** The parameters that were active when this trigger fired */
  triggerParameters: TriggerParameters;
  
  /** Whether this trigger result has been processed/acted upon */
  isProcessed: boolean;
  
  /** Any notes or additional information */
  notes?: string;
}

/**
 * Factory function to create a new Trigger Evaluation Result
 */
export function createTriggerEvaluationResult(params: {
  resultId: string;
  triggerId: string;
  gameId: string;
  conditionSnapshot: TriggerConditionSnapshot;
  triggerParameters: TriggerParameters;
  historicalMetrics?: HistoricalMetricsReference;
}): TriggerEvaluationResult {
  return {
    resultId: params.resultId,
    triggerId: params.triggerId,
    gameId: params.gameId,
    timestampFired: new Date(),
    conditionSnapshot: params.conditionSnapshot,
    historicalMetrics: params.historicalMetrics ?? {},
    triggerParameters: params.triggerParameters,
    isProcessed: false
  };
}
