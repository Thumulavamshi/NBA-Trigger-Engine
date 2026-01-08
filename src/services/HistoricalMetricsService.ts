import prisma from '../config/prisma';
import { TriggerDefinition } from '../models';

export interface HistoricalMetricsInput {
  hitRateOverall?: number;
  hitRateRecent?: number;
  averageDeltaVsPregame?: number;
  lastOccurrenceGameId?: string;
  lastOccurredAt?: Date;
  sampleSize?: number;
  data?: Record<string, any>;
}

export class HistoricalMetricsService {
  async upsertTriggerDefinition(def: TriggerDefinition) {
    return prisma.triggerDefinition.upsert({
      where: { triggerId: def.triggerId },
      create: {
        triggerId: def.triggerId,
        sport: def.sport,
        triggerName: def.triggerName,
        description: def.description,
        conditionType: def.conditionType,
        parameters: def.parameters,
        outcomeType: def.outcomeType,
        isRepeatable: def.isRepeatable,
        isActive: def.isActive,
        createdAt: def.createdAt,
        updatedAt: def.updatedAt
      },
      update: {
        triggerName: def.triggerName,
        description: def.description,
        conditionType: def.conditionType,
        parameters: def.parameters,
        outcomeType: def.outcomeType,
        isRepeatable: def.isRepeatable,
        isActive: def.isActive,
        updatedAt: def.updatedAt
      }
    });
  }

  async syncCatalog(defs: TriggerDefinition[]) {
    const tasks = defs.map(def => this.upsertTriggerDefinition(def));
    return Promise.all(tasks);
  }

  upsertHistoricalMetrics(triggerId: string, metrics: HistoricalMetricsInput) {
    return prisma.triggerHistoricalMetric.upsert({
      where: { triggerId },
      create: {
        triggerId,
        hitRateOverall: metrics.hitRateOverall,
        hitRateRecent: metrics.hitRateRecent,
        averageDeltaVsPregame: metrics.averageDeltaVsPregame,
        lastOccurrenceGameId: metrics.lastOccurrenceGameId,
        lastOccurredAt: metrics.lastOccurredAt,
        sampleSize: metrics.sampleSize,
        data: metrics.data
      },
      update: {
        hitRateOverall: metrics.hitRateOverall,
        hitRateRecent: metrics.hitRateRecent,
        averageDeltaVsPregame: metrics.averageDeltaVsPregame,
        lastOccurrenceGameId: metrics.lastOccurrenceGameId,
        lastOccurredAt: metrics.lastOccurredAt,
        sampleSize: metrics.sampleSize,
        data: metrics.data
      }
    });
  }

  getHistoricalMetrics(triggerId: string) {
    return prisma.triggerHistoricalMetric.findUnique({ where: { triggerId } });
  }

  listAllMetrics() {
    return prisma.triggerHistoricalMetric.findMany({
      include: { trigger: true }
    });
  }
}

export const historicalMetricsService = new HistoricalMetricsService();