import { BaseTriggerEvaluator } from './BaseTriggerEvaluator';
import { ScoringRunEvaluator } from './ScoringRunEvaluator';
import { ScoringDroughtEvaluator } from './ScoringDroughtEvaluator';
import { ConditionType, TriggerDefinition } from '../../models';
import { logger } from '../../utils/logger';

/**
 * Evaluator Factory
 * Creates and manages trigger evaluators based on condition type
 * 
 * Uses the Factory Pattern to:
 * - Map condition types to their corresponding evaluators
 * - Instantiate evaluators on demand
 * - Support easy extensibility for new trigger types
 */
export class EvaluatorFactory {
  private static instance: EvaluatorFactory;
  private evaluators: Map<ConditionType, BaseTriggerEvaluator>;

  private constructor() {
    this.evaluators = new Map();
    this.registerDefaultEvaluators();
  }

  /**
   * Get singleton instance
   */
  public static getInstance(): EvaluatorFactory {
    if (!EvaluatorFactory.instance) {
      EvaluatorFactory.instance = new EvaluatorFactory();
    }
    return EvaluatorFactory.instance;
  }

  /**
   * Register all default evaluators
   */
  private registerDefaultEvaluators(): void {
    // Register scoring run evaluator
    this.registerEvaluator(new ScoringRunEvaluator());
    
    // Register scoring drought evaluator
    this.registerEvaluator(new ScoringDroughtEvaluator());

    logger.info('EvaluatorFactory initialized', {
      registeredEvaluators: this.getRegisteredTypes()
    });
  }

  /**
   * Register a custom evaluator
   * @param evaluator - The evaluator instance to register
   */
  public registerEvaluator(evaluator: BaseTriggerEvaluator): void {
    this.evaluators.set(evaluator.conditionType, evaluator);
    logger.info(`Registered evaluator for ${evaluator.conditionType}`);
  }

  /**
   * Get an evaluator for a specific condition type
   * @param conditionType - The condition type to get evaluator for
   * @returns The evaluator or null if not found
   */
  public getEvaluator(conditionType: ConditionType): BaseTriggerEvaluator | null {
    const evaluator = this.evaluators.get(conditionType);
    if (!evaluator) {
      logger.warning(`No evaluator registered for condition type: ${conditionType}`);
      return null;
    }
    return evaluator;
  }

  /**
   * Get an evaluator for a specific trigger
   * @param trigger - The trigger definition
   * @returns The evaluator or null if not found
   */
  public getEvaluatorForTrigger(trigger: TriggerDefinition): BaseTriggerEvaluator | null {
    return this.getEvaluator(trigger.conditionType);
  }

  /**
   * Check if an evaluator exists for a condition type
   * @param conditionType - The condition type to check
   */
  public hasEvaluator(conditionType: ConditionType): boolean {
    return this.evaluators.has(conditionType);
  }

  /**
   * Get all registered condition types
   */
  public getRegisteredTypes(): ConditionType[] {
    return Array.from(this.evaluators.keys());
  }

  /**
   * Validate that all triggers in a catalog have corresponding evaluators
   * @param triggers - Array of trigger definitions to validate
   * @returns Object with validation result and missing types
   */
  public validateTriggerCoverage(triggers: TriggerDefinition[]): {
    valid: boolean;
    missingTypes: ConditionType[];
    coveredTriggers: number;
    uncoveredTriggers: string[];
  } {
    const missingTypes = new Set<ConditionType>();
    const uncoveredTriggers: string[] = [];

    for (const trigger of triggers) {
      if (!this.hasEvaluator(trigger.conditionType)) {
        missingTypes.add(trigger.conditionType);
        uncoveredTriggers.push(trigger.triggerId);
      }
    }

    return {
      valid: missingTypes.size === 0,
      missingTypes: Array.from(missingTypes),
      coveredTriggers: triggers.length - uncoveredTriggers.length,
      uncoveredTriggers
    };
  }

  /**
   * Get evaluator statistics
   */
  public getStats(): {
    totalEvaluators: number;
    evaluatorTypes: string[];
  } {
    return {
      totalEvaluators: this.evaluators.size,
      evaluatorTypes: this.getRegisteredTypes()
    };
  }
}

// Export singleton instance getter
export const getEvaluatorFactory = () => EvaluatorFactory.getInstance();

export default EvaluatorFactory;
