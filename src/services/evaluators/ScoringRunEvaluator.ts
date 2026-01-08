import { BaseTriggerEvaluator, GameState, EvaluationResult, ScoreSnapshot } from './BaseTriggerEvaluator';
import { TriggerDefinition, ConditionType } from '../../models';
import { logger } from '../../utils/logger';

/**
 * Interface for a detected scoring run
 */
interface ScoringRun {
  /** Team that made the run */
  team: 'home' | 'away';
  /** Points scored during the run */
  points: number;
  /** Duration of the run in seconds */
  durationSeconds: number;
  /** Start snapshot */
  startSnapshot: ScoreSnapshot;
  /** End snapshot */
  endSnapshot: ScoreSnapshot;
  /** Whether opponent scored any points (false = unanswered) */
  opponentScored: boolean;
}

/**
 * Scoring Run Evaluator
 * Detects when one team goes on a scoring run (e.g., "10-0 run in 2 minutes")
 * 
 * Required Parameters:
 * - points: Minimum points for the run (e.g., 10)
 * - timeWindowSeconds: Maximum time window for the run (e.g., 120)
 * - unanswered: If true, opponent must score 0 points during the run
 */
export class ScoringRunEvaluator extends BaseTriggerEvaluator {
  readonly conditionType = ConditionType.SCORING_RUN;

  /**
   * Evaluate if a scoring run trigger should fire
   */
  evaluate(gameState: GameState, trigger: TriggerDefinition): EvaluationResult | null {
    // Check if trigger already fired (for non-repeatable triggers)
    if (this.hasAlreadyFired(gameState, trigger)) {
      return null;
    }

    // Validate required parameters
    const requiredParams = ['points', 'timeWindowSeconds'];
    if (!this.validateParameters(trigger, requiredParams)) {
      logger.warning('ScoringRunEvaluator: Missing required parameters', { 
        triggerId: trigger.triggerId,
        parameters: trigger.parameters 
      });
      return null;
    }

    // Check if we have enough data
    if (!this.hasEnoughData(gameState, trigger)) {
      return null;
    }

    const { points = 10, timeWindowSeconds = 120, unanswered = true } = trigger.parameters;

    // Detect scoring runs
    const run = this.detectScoringRun(
      gameState.scoreHistory,
      points as number,
      timeWindowSeconds as number,
      unanswered as boolean
    );

    if (run) {
      const teamName = run.team === 'home' ? gameState.homeTeam : gameState.awayTeam;
      const description = unanswered
        ? `${teamName} on a ${run.points}-0 run in ${Math.round(run.durationSeconds)}s`
        : `${teamName} scored ${run.points} points in ${Math.round(run.durationSeconds)}s`;

      logger.info('Scoring run detected', {
        gameId: gameState.gameId,
        triggerId: trigger.triggerId,
        team: teamName,
        points: run.points,
        duration: run.durationSeconds
      });

      return this.createResult(true, gameState, trigger, {
        triggeringTeam: run.team,
        description,
        additionalContext: {
          runPoints: run.points,
          runDurationSeconds: run.durationSeconds,
          unanswered: !run.opponentScored,
          startQuarter: run.startSnapshot.quarter,
          startGameClock: run.startSnapshot.gameClockSeconds,
          endQuarter: run.endSnapshot.quarter,
          endGameClock: run.endSnapshot.gameClockSeconds
        }
      });
    }

    return null;
  }

  /**
   * Detect a scoring run in the score history
   * @param history - Array of score snapshots (most recent last)
   * @param targetPoints - Minimum points for the run
   * @param maxDuration - Maximum duration in seconds
   * @param mustBeUnanswered - If true, opponent must not score
   * @returns ScoringRun if found, null otherwise
   */
  private detectScoringRun(
    history: ScoreSnapshot[],
    targetPoints: number,
    maxDuration: number,
    mustBeUnanswered: boolean
  ): ScoringRun | null {
    if (history.length < 2) {
      return null;
    }

    // Sort history by time (oldest first for processing)
    const sortedHistory = [...history].sort((a, b) => {
      // First by quarter (ascending)
      if (a.quarter !== b.quarter) return a.quarter - b.quarter;
      // Then by game clock (descending - higher clock = earlier in quarter)
      return b.gameClockSeconds - a.gameClockSeconds;
    });

    // Try to find runs starting from each snapshot
    for (let startIdx = 0; startIdx < sortedHistory.length - 1; startIdx++) {
      const startSnapshot = sortedHistory[startIdx];

      // Look forward from this starting point
      for (let endIdx = startIdx + 1; endIdx < sortedHistory.length; endIdx++) {
        const endSnapshot = sortedHistory[endIdx];

        // Calculate duration
        const duration = this.calculateElapsedTime(startSnapshot, endSnapshot);
        
        // Skip if duration exceeds maximum
        if (duration > maxDuration) {
          break; // No point looking further for this start point
        }

        // Calculate point differentials
        const homeScored = endSnapshot.homeScore - startSnapshot.homeScore;
        const awayScored = endSnapshot.awayScore - startSnapshot.awayScore;

        // Check home team run
        if (homeScored >= targetPoints) {
          if (!mustBeUnanswered || awayScored === 0) {
            return {
              team: 'home',
              points: homeScored,
              durationSeconds: duration,
              startSnapshot,
              endSnapshot,
              opponentScored: awayScored > 0
            };
          }
        }

        // Check away team run
        if (awayScored >= targetPoints) {
          if (!mustBeUnanswered || homeScored === 0) {
            return {
              team: 'away',
              points: awayScored,
              durationSeconds: duration,
              startSnapshot,
              endSnapshot,
              opponentScored: homeScored > 0
            };
          }
        }
      }
    }

    // Alternative approach: check from most recent snapshot backwards (sliding window)
    const mostRecent = sortedHistory[sortedHistory.length - 1];
    
    for (let i = sortedHistory.length - 2; i >= 0; i--) {
      const earlierSnapshot = sortedHistory[i];
      const duration = this.calculateElapsedTime(earlierSnapshot, mostRecent);

      if (duration > maxDuration) {
        break;
      }

      const homeScored = mostRecent.homeScore - earlierSnapshot.homeScore;
      const awayScored = mostRecent.awayScore - earlierSnapshot.awayScore;

      // Check home team run (most recent)
      if (homeScored >= targetPoints) {
        if (!mustBeUnanswered || awayScored === 0) {
          return {
            team: 'home',
            points: homeScored,
            durationSeconds: duration,
            startSnapshot: earlierSnapshot,
            endSnapshot: mostRecent,
            opponentScored: awayScored > 0
          };
        }
      }

      // Check away team run (most recent)
      if (awayScored >= targetPoints) {
        if (!mustBeUnanswered || homeScored === 0) {
          return {
            team: 'away',
            points: awayScored,
            durationSeconds: duration,
            startSnapshot: earlierSnapshot,
            endSnapshot: mostRecent,
            opponentScored: homeScored > 0
          };
        }
      }
    }

    return null;
  }

  /**
   * Override to require more history for scoring run detection
   */
  protected hasEnoughData(gameState: GameState, trigger: TriggerDefinition): boolean {
    // Need at least 2 snapshots to calculate a run
    // More snapshots give better detection
    return gameState.scoreHistory.length >= 2;
  }
}

export default ScoringRunEvaluator;
