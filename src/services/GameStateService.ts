import prisma from '../config/prisma';
import { NBAGame } from '../models';

export interface GameStateExtras {
  scoreHistory?: any[];
  rollingWindows?: Record<string, any>;
  triggersFired?: string[];
  lastEvaluationAt?: Date;
}

export class GameStateService {
  async upsertFromGame(game: NBAGame, extras: GameStateExtras = {}) {
    const now = new Date();
    const existing = await prisma.gameState.findUnique({ where: { gameId: game.gameId } });

    if (!existing) {
      return prisma.gameState.create({
        data: {
          gameId: game.gameId,
          homeTeam: game.homeTeam,
          awayTeam: game.awayTeam,
          currentQuarter: game.currentQuarter,
          gameClockSeconds: game.gameClockSeconds,
          homeScore: game.homeScore,
          awayScore: game.awayScore,
          gameStatus: game.gameStatus,
          scheduledStartTime: game.scheduledStartTime,
          actualStartTime: game.actualStartTime,
          lastUpdated: now,
          scoreHistory: extras.scoreHistory ?? [],
          rollingWindows: extras.rollingWindows ?? {},
          triggersFired: extras.triggersFired ?? [],
          lastEvaluationAt: extras.lastEvaluationAt
        }
      });
    }

    return prisma.gameState.update({
      where: { gameId: game.gameId },
      data: {
        homeTeam: game.homeTeam,
        awayTeam: game.awayTeam,
        currentQuarter: game.currentQuarter,
        gameClockSeconds: game.gameClockSeconds,
        homeScore: game.homeScore,
        awayScore: game.awayScore,
        gameStatus: game.gameStatus,
        actualStartTime: game.actualStartTime ?? existing.actualStartTime,
        lastUpdated: now,
        scoreHistory: extras.scoreHistory ?? (existing.scoreHistory || []),
        rollingWindows: extras.rollingWindows ?? (existing.rollingWindows || {}),
        triggersFired: extras.triggersFired ?? (existing.triggersFired || []),
        lastEvaluationAt: extras.lastEvaluationAt ?? existing.lastEvaluationAt ?? undefined
      }
    });
  }

  get(gameId: string) {
    return prisma.gameState.findUnique({ where: { gameId } });
  }

  listAll(limit: number = 100) {
    return prisma.gameState.findMany({
      orderBy: { updatedAt: 'desc' },
      take: limit
    });
  }

  async markTriggerFired(gameId: string, triggerId: string, timestamp: Date) {
    const state = await this.get(gameId);
    const fired = Array.isArray(state?.triggersFired) ? state?.triggersFired : [];
    if (fired.includes(triggerId)) return state;

    return prisma.gameState.update({
      where: { gameId },
      data: {
        triggersFired: [...fired, triggerId],
        lastEvaluationAt: timestamp
      }
    });
  }
}

export const gameStateService = new GameStateService();