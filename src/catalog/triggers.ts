import {
  TriggerDefinition,
  Sport,
  ConditionType,
  OutcomeType
} from '../models';

/**
 * Trigger Catalog - Static Input
 * Declarative trigger definitions loaded at startup
 * 
 * Each trigger:
 * - Is defined declaratively (data, not code)
 * - Contains parameters
 * - Does NOT contain execution logic
 * - Can be loaded by the engine at startup
 */

export const TRIGGER_CATALOG: TriggerDefinition[] = [
  /**
   * SCORING RUN TRIGGER
   * Fires when one team scores ≥10 unanswered points within ≤120 seconds
   */
  {
    triggerId: 'scoring-run-10-120s',
    sport: Sport.NBA,
    triggerName: '10+ Point Scoring Run (2 Minutes)',
    description: 'One team scores 10 or more unanswered points within 120 seconds',
    conditionType: ConditionType.SCORING_RUN,
    parameters: {
      points: 10,
      timeWindowSeconds: 120,
      unanswered: true,
      minPointsPerPossession: 2 // typical basketball scoring
    },
    outcomeType: OutcomeType.FULL_GAME_TOTAL,
    isRepeatable: true,
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z')
  },

  /**
   * SCORING DROUGHT TRIGGER
   * Fires when neither team scores for ≥180 seconds (3 minutes)
   */
  {
    triggerId: 'scoring-drought-180s',
    sport: Sport.NBA,
    triggerName: 'Scoring Drought (3+ Minutes)',
    description: 'No points scored by either team for 3 or more minutes',
    conditionType: ConditionType.SCORING_DROUGHT,
    parameters: {
      droughtDurationSeconds: 180,
      bothTeams: true,
      minimumQuarter: 1 // Can occur in any quarter
    },
    outcomeType: OutcomeType.FULL_GAME_TOTAL,
    isRepeatable: true,
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z')
  },

  /**
   * ADDITIONAL TRIGGER: Extended Scoring Run
   * Fires when one team scores ≥15 unanswered points within ≤180 seconds
   */
  {
    triggerId: 'scoring-run-15-180s',
    sport: Sport.NBA,
    triggerName: '15+ Point Scoring Run (3 Minutes)',
    description: 'One team scores 15 or more unanswered points within 180 seconds',
    conditionType: ConditionType.SCORING_RUN,
    parameters: {
      points: 15,
      timeWindowSeconds: 180,
      unanswered: true,
      minPointsPerPossession: 2
    },
    outcomeType: OutcomeType.FULL_GAME_TOTAL,
    isRepeatable: true,
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z')
  },

  /**
   * ADDITIONAL TRIGGER: Quick Scoring Burst
   * Fires when one team scores ≥8 points within ≤60 seconds
   */
  {
    triggerId: 'scoring-run-8-60s',
    sport: Sport.NBA,
    triggerName: 'Quick 8-Point Burst (1 Minute)',
    description: 'One team scores 8 or more points within 60 seconds',
    conditionType: ConditionType.SCORING_RUN,
    parameters: {
      points: 8,
      timeWindowSeconds: 60,
      unanswered: false, // Can include opponent points
      minPointsPerPossession: 2
    },
    outcomeType: OutcomeType.FULL_GAME_TOTAL,
    isRepeatable: true,
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z')
  },

  /**
   * ADDITIONAL TRIGGER: Extended Scoring Drought
   * Fires when neither team scores for ≥240 seconds (4 minutes)
   */
  {
    triggerId: 'scoring-drought-240s',
    sport: Sport.NBA,
    triggerName: 'Extended Scoring Drought (4+ Minutes)',
    description: 'No points scored by either team for 4 or more minutes',
    conditionType: ConditionType.SCORING_DROUGHT,
    parameters: {
      droughtDurationSeconds: 240,
      bothTeams: true,
      minimumQuarter: 2 // More common in later quarters
    },
    outcomeType: OutcomeType.FULL_GAME_TOTAL,
    isRepeatable: true,
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z')
  }
];

/**
 * Get all active triggers from the catalog
 */
export function getActiveTriggers(): TriggerDefinition[] {
  return TRIGGER_CATALOG.filter(trigger => trigger.isActive);
}

/**
 * Get triggers by condition type
 */
export function getTriggersByType(type: ConditionType): TriggerDefinition[] {
  return TRIGGER_CATALOG.filter(trigger => trigger.conditionType === type);
}

/**
 * Get trigger by ID
 */
export function getTriggerById(triggerId: string): TriggerDefinition | undefined {
  return TRIGGER_CATALOG.find(trigger => trigger.triggerId === triggerId);
}

/**
 * Get triggers by sport
 */
export function getTriggersBySport(sport: Sport): TriggerDefinition[] {
  return TRIGGER_CATALOG.filter(trigger => trigger.sport === sport);
}

/**
 * Get catalog statistics
 */
export function getCatalogStats() {
  const total = TRIGGER_CATALOG.length;
  const active = getActiveTriggers().length;
  const byType = TRIGGER_CATALOG.reduce((acc, trigger) => {
    acc[trigger.conditionType] = (acc[trigger.conditionType] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return {
    total,
    active,
    inactive: total - active,
    byType
  };
}
