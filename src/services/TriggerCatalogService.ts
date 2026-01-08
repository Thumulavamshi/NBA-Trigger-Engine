import { TriggerDefinition, ConditionType, Sport } from '../models';
import {
  TRIGGER_CATALOG,
  getActiveTriggers,
  getTriggersByType,
  getTriggerById,
  getTriggersBySport,
  getCatalogStats
} from '../catalog/triggers';
import { logger } from '../utils/logger';

/**
 * Trigger Catalog Service
 * Manages loading and accessing the trigger catalog
 */
export class TriggerCatalogService {
  private static instance: TriggerCatalogService;
  private triggers: TriggerDefinition[];
  private isLoaded: boolean = false;

  private constructor() {
    this.triggers = [];
  }

  public static getInstance(): TriggerCatalogService {
    if (!TriggerCatalogService.instance) {
      TriggerCatalogService.instance = new TriggerCatalogService();
    }
    return TriggerCatalogService.instance;
  }

  /**
   * Load triggers from catalog at startup
   */
  public async loadCatalog(): Promise<void> {
    try {
      logger.info('Loading trigger catalog...');
      
      // In a real system, this might load from database or external file
      // For now, we load from the static catalog
      this.triggers = [...TRIGGER_CATALOG];
      
      const stats = getCatalogStats();
      logger.info('Trigger catalog loaded successfully', {
        total: stats.total,
        active: stats.active,
        byType: stats.byType
      });
      
      this.isLoaded = true;
    } catch (error) {
      logger.error('Failed to load trigger catalog', { error });
      throw new Error('Trigger catalog loading failed');
    }
  }

  /**
   * Validate that catalog is loaded
   */
  private ensureLoaded(): void {
    if (!this.isLoaded) {
      throw new Error('Trigger catalog not loaded. Call loadCatalog() first.');
    }
  }

  /**
   * Get all triggers
   */
  public getAllTriggers(): TriggerDefinition[] {
    this.ensureLoaded();
    return [...this.triggers];
  }

  /**
   * Get active triggers
   */
  public getActiveTriggers(): TriggerDefinition[] {
    this.ensureLoaded();
    return getActiveTriggers();
  }

  /**
   * Get triggers by condition type
   */
  public getTriggersByType(type: ConditionType): TriggerDefinition[] {
    this.ensureLoaded();
    return getTriggersByType(type);
  }

  /**
   * Get trigger by ID
   */
  public getTriggerById(triggerId: string): TriggerDefinition | undefined {
    this.ensureLoaded();
    return getTriggerById(triggerId);
  }

  /**
   * Get triggers by sport
   */
  public getTriggersBySport(sport: Sport): TriggerDefinition[] {
    this.ensureLoaded();
    return getTriggersBySport(sport);
  }

  /**
   * Get catalog statistics
   */
  public getCatalogStats() {
    this.ensureLoaded();
    return getCatalogStats();
  }

  /**
   * Reload catalog (useful for hot-reloading in development)
   */
  public async reloadCatalog(): Promise<void> {
    this.isLoaded = false;
    await this.loadCatalog();
  }

  /**
   * Validate triggers in catalog
   */
  public validateCatalog(): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    for (const trigger of this.triggers) {
      // Check required fields
      if (!trigger.triggerId) {
        errors.push('Trigger missing triggerId');
      }
      if (!trigger.triggerName) {
        errors.push(`Trigger ${trigger.triggerId} missing triggerName`);
      }
      if (!trigger.parameters) {
        errors.push(`Trigger ${trigger.triggerId} missing parameters`);
      }

      // Validate parameters based on condition type
      if (trigger.conditionType === ConditionType.SCORING_RUN) {
        if (!trigger.parameters.points || !trigger.parameters.timeWindowSeconds) {
          errors.push(`Scoring run trigger ${trigger.triggerId} missing required parameters`);
        }
      }

      if (trigger.conditionType === ConditionType.SCORING_DROUGHT) {
        if (!trigger.parameters.droughtDurationSeconds) {
          errors.push(`Scoring drought trigger ${trigger.triggerId} missing droughtDurationSeconds`);
        }
      }
    }

    const valid = errors.length === 0;
    
    if (!valid) {
      logger.warning('Trigger catalog validation failed', { errors });
    } else {
      logger.info('Trigger catalog validation passed');
    }

    return { valid, errors };
  }
}

export const triggerCatalogService = TriggerCatalogService.getInstance();
