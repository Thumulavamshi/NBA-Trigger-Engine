/**
 * Sport Type Enum
 */
export enum Sport {
  NBA = 'NBA'
}

/**
 * Condition Type Enum
 * Defines the type of trigger condition
 */
export enum ConditionType {
  SCORING_RUN = 'scoring_run',
  SCORING_DROUGHT = 'scoring_drought',
  MOMENTUM_SHIFT = 'momentum_shift',
  CLOSE_GAME = 'close_game'
}

/**
 * Outcome Type Enum
 * Defines what outcome is being measured when trigger fires
 */
export enum OutcomeType {
  FULL_GAME_TOTAL = 'full_game_total',
  FULL_GAME_SPREAD = 'full_game_spread',
  TEAM_TOTAL = 'team_total',
  QUARTER_TOTAL = 'quarter_total'
}

/**
 * Trigger Parameters
 * Generic parameters that can be customized per trigger
 */
export interface TriggerParameters {
  /** Points threshold (e.g., 10 for "10 unanswered points") */
  points?: number;
  
  /** Time window in seconds */
  timeWindowSeconds?: number;
  
  /** Score differential */
  scoreDifferential?: number;
  
  /** Any additional custom parameters */
  [key: string]: any;
}

/**
 * Trigger Definition Model
 * Data-driven trigger definition (no execution logic)
 */
export interface TriggerDefinition {
  /** Unique identifier for this trigger */
  triggerId: string;
  
  /** Sport this trigger applies to */
  sport: Sport;
  
  /** Human-readable trigger name */
  triggerName: string;
  
  /** Human-readable description of what this trigger detects */
  description: string;
  
  /** Type of condition this trigger checks */
  conditionType: ConditionType;
  
  /** Parameters that define the trigger's behavior */
  parameters: TriggerParameters;
  
  /** What outcome is being measured when this trigger fires */
  outcomeType: OutcomeType;
  
  /** Whether this trigger fires once per game or can fire multiple times */
  isRepeatable: boolean;
  
  /** Whether this trigger is currently active */
  isActive: boolean;
  
  /** When this trigger was created */
  createdAt: Date;
  
  /** When this trigger was last modified */
  updatedAt: Date;
}

/**
 * Factory function to create a new Trigger Definition
 */
export function createTriggerDefinition(params: {
  triggerId: string;
  sport: Sport;
  triggerName: string;
  description: string;
  conditionType: ConditionType;
  parameters: TriggerParameters;
  outcomeType: OutcomeType;
  isRepeatable?: boolean;
  isActive?: boolean;
}): TriggerDefinition {
  const now = new Date();
  return {
    triggerId: params.triggerId,
    sport: params.sport,
    triggerName: params.triggerName,
    description: params.description,
    conditionType: params.conditionType,
    parameters: params.parameters,
    outcomeType: params.outcomeType,
    isRepeatable: params.isRepeatable ?? false,
    isActive: params.isActive ?? true,
    createdAt: now,
    updatedAt: now
  };
}
