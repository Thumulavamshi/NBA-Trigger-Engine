import { TriggerDefinition, TriggerParameters, ConditionType } from '../../models';

/**
 * Score snapshot representing game state at a specific point in time
 */
export interface ScoreSnapshot {
  /** Timestamp when this snapshot was taken */
  timestamp: Date;
  /** Current quarter (1-4, 5+ for overtime) */
  quarter: number;
  /** Game clock in seconds remaining */
  gameClockSeconds: number;
  /** Home team score at this moment */
  homeScore: number;
  /** Away team score at this moment */
  awayScore: number;
}

/**
 * Game state representing all available data for trigger evaluation
 */
export interface GameState {
  /** Unique game identifier */
  gameId: string;
  /** Home team identifier */
  homeTeam: string;
  /** Away team identifier */
  awayTeam: string;
  /** Current quarter */
  currentQuarter: number;
  /** Game clock in seconds */
  gameClockSeconds: number;
  /** Current home team score */
  homeScore: number;
  /** Current away team score */
  awayScore: number;
  /** Game status (scheduled, live, final) */
  gameStatus: string;
  /** Scheduled start time */
  scheduledStartTime?: Date;
  /** Actual start time */
  actualStartTime?: Date;
  /** Score history - array of score snapshots over time */
  scoreHistory: ScoreSnapshot[];
  /** Rolling windows for quick calculations */
  rollingWindows: Record<string, any>;
  /** Triggers that have already fired for this game */
  triggersFired: string[];
  /** Last time triggers were evaluated */
  lastEvaluationAt?: Date;
}

/**
 * Result of evaluating a trigger
 */
export interface EvaluationResult {
  /** Whether the trigger condition was met */
  triggered: boolean;
  /** The trigger definition that was evaluated */
  trigger: TriggerDefinition;
  /** Game ID this evaluation was for */
  gameId: string;
  /** Timestamp when the trigger fired */
  timestampFired?: Date;
  /** Which team triggered the condition (if applicable) */
  triggeringTeam?: 'home' | 'away';
  /** Details about the condition that was met */
  conditionSnapshot: {
    quarter: number;
    gameClockSeconds: number;
    homeScore: number;
    awayScore: number;
    triggeringTeam?: string;
    /** Additional context specific to the trigger type */
    additionalContext?: Record<string, any>;
  };
  /** Human-readable description of what happened */
  description?: string;
}

/**
 * Abstract base class for trigger evaluators
 * All specific evaluators (ScoringRunEvaluator, etc.) must extend this class
 */
export abstract class BaseTriggerEvaluator {
  /** The condition type this evaluator handles */
  abstract readonly conditionType: ConditionType;

  /**
   * Evaluate a trigger against the current game state
   * @param gameState - Current state of the game
   * @param trigger - Trigger definition to evaluate
   * @returns EvaluationResult if trigger fires, null otherwise
   */
  abstract evaluate(gameState: GameState, trigger: TriggerDefinition): EvaluationResult | null;

  /**
   * Check if the evaluator can handle the given trigger
   * @param trigger - Trigger definition to check
   */
  canHandle(trigger: TriggerDefinition): boolean {
    return trigger.conditionType === this.conditionType;
  }

  /**
   * Check if the trigger has already fired for this game
   * For non-repeatable triggers, prevents duplicate firing
   */
  protected hasAlreadyFired(gameState: GameState, trigger: TriggerDefinition): boolean {
    if (trigger.isRepeatable) {
      return false;
    }
    return gameState.triggersFired.includes(trigger.triggerId);
  }

  /**
   * Check if there's enough data to evaluate the trigger
   * Override in subclasses for specific data requirements
   */
  protected hasEnoughData(gameState: GameState, trigger: TriggerDefinition): boolean {
    // Default: need at least 2 score snapshots to detect changes
    return gameState.scoreHistory.length >= 2;
  }

  /**
   * Validate that required parameters are present in trigger definition
   */
  protected validateParameters(
    trigger: TriggerDefinition, 
    requiredParams: string[]
  ): boolean {
    for (const param of requiredParams) {
      if (trigger.parameters[param] === undefined) {
        return false;
      }
    }
    return true;
  }

  /**
   * Create a standard evaluation result
   */
  protected createResult(
    triggered: boolean,
    gameState: GameState,
    trigger: TriggerDefinition,
    options: {
      triggeringTeam?: 'home' | 'away';
      additionalContext?: Record<string, any>;
      description?: string;
      timestampFired?: Date;
    } = {}
  ): EvaluationResult {
    return {
      triggered,
      trigger,
      gameId: gameState.gameId,
      timestampFired: options.timestampFired ?? new Date(),
      triggeringTeam: options.triggeringTeam,
      conditionSnapshot: {
        quarter: gameState.currentQuarter,
        gameClockSeconds: gameState.gameClockSeconds,
        homeScore: gameState.homeScore,
        awayScore: gameState.awayScore,
        triggeringTeam: options.triggeringTeam 
          ? (options.triggeringTeam === 'home' ? gameState.homeTeam : gameState.awayTeam)
          : undefined,
        additionalContext: options.additionalContext
      },
      description: options.description
    };
  }

  /**
   * Calculate elapsed game time between two snapshots in seconds
   * Handles quarter boundaries
   */
  protected calculateElapsedTime(start: ScoreSnapshot, end: ScoreSnapshot): number {
    const QUARTER_LENGTH = 720; // 12 minutes = 720 seconds
    
    // Same quarter - simple calculation
    if (start.quarter === end.quarter) {
      return start.gameClockSeconds - end.gameClockSeconds;
    }

    // Different quarters
    let elapsed = start.gameClockSeconds; // Time remaining in start quarter
    
    // Add full quarters in between
    const fullQuarters = end.quarter - start.quarter - 1;
    elapsed += fullQuarters * QUARTER_LENGTH;
    
    // Add time elapsed in end quarter
    elapsed += QUARTER_LENGTH - end.gameClockSeconds;
    
    return elapsed;
  }
}

export default BaseTriggerEvaluator;
