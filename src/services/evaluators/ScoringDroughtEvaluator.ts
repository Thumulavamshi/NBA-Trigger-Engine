import { BaseTriggerEvaluator, GameState, EvaluationResult, ScoreSnapshot } from './BaseTriggerEvaluator';
import { TriggerDefinition, ConditionType } from '../../models';
import { logger } from '../../utils/logger';

/**
 * Interface for a detected scoring drought
 */
interface ScoringDrought {
  /** Which team(s) had the drought */
  affectedTeams: 'home' | 'away' | 'both';
  /** Duration of the drought in seconds */
  durationSeconds: number;
  /** Start snapshot */
  startSnapshot: ScoreSnapshot;
  /** End snapshot (or current state) */
  endSnapshot: ScoreSnapshot;
  /** Whether the drought is still ongoing */
  isOngoing: boolean;
}

/**
 * Scoring Drought Evaluator
 * Detects when teams go without scoring for an extended period
 * 
 * Required Parameters:
 * - droughtDurationSeconds: Minimum duration for the drought (e.g., 180 = 3 minutes)
 * - bothTeams: If true, neither team can score; if false, only one team
 * 
 * Optional Parameters:
 * - minimumQuarter: Minimum quarter for the drought to count (default: 1)
 * - excludeHalftime: Whether to exclude halftime from drought calculation (default: true)
 * - excludeQuarterBreaks: Whether to exclude quarter breaks (default: true)
 */
export class ScoringDroughtEvaluator extends BaseTriggerEvaluator {
  readonly conditionType = ConditionType.SCORING_DROUGHT;

  /**
   * Evaluate if a scoring drought trigger should fire
   */
  evaluate(gameState: GameState, trigger: TriggerDefinition): EvaluationResult | null {
    // Check if trigger already fired (for non-repeatable triggers)
    if (this.hasAlreadyFired(gameState, trigger)) {
      return null;
    }

    // Validate required parameters
    const requiredParams = ['droughtDurationSeconds'];
    if (!this.validateParameters(trigger, requiredParams)) {
      logger.warning('ScoringDroughtEvaluator: Missing required parameters', {
        triggerId: trigger.triggerId,
        parameters: trigger.parameters
      });
      return null;
    }

    // Check if we have enough data
    if (!this.hasEnoughData(gameState, trigger)) {
      return null;
    }

    const { 
      droughtDurationSeconds, 
      bothTeams = true,
      minimumQuarter = 1,
      excludeHalftime = true,
      excludeQuarterBreaks = true
    } = trigger.parameters;

    // Check minimum quarter requirement
    if (gameState.currentQuarter < minimumQuarter) {
      return null;
    }

    // Detect scoring drought
    const drought = this.detectScoringDrought(
      gameState.scoreHistory,
      droughtDurationSeconds,
      bothTeams,
      excludeHalftime,
      excludeQuarterBreaks
    );

    if (drought) {
      let description: string;
      const durationMinutes = Math.floor(drought.durationSeconds / 60);
      const durationRemainder = Math.round(drought.durationSeconds % 60);

      if (drought.affectedTeams === 'both') {
        description = `No scoring from either team for ${durationMinutes}:${durationRemainder.toString().padStart(2, '0')}`;
      } else {
        const teamName = drought.affectedTeams === 'home' ? gameState.homeTeam : gameState.awayTeam;
        description = `${teamName} scoreless for ${durationMinutes}:${durationRemainder.toString().padStart(2, '0')}`;
      }

      logger.info('Scoring drought detected', {
        gameId: gameState.gameId,
        triggerId: trigger.triggerId,
        affectedTeams: drought.affectedTeams,
        duration: drought.durationSeconds
      });

      return this.createResult(true, gameState, trigger, {
        triggeringTeam: drought.affectedTeams === 'both' ? undefined : drought.affectedTeams,
        description,
        additionalContext: {
          droughtDurationSeconds: drought.durationSeconds,
          affectedTeams: drought.affectedTeams,
          isOngoing: drought.isOngoing,
          startQuarter: drought.startSnapshot.quarter,
          startGameClock: drought.startSnapshot.gameClockSeconds,
          endQuarter: drought.endSnapshot.quarter,
          endGameClock: drought.endSnapshot.gameClockSeconds
        }
      });
    }

    return null;
  }

  /**
   * Detect a scoring drought in the score history
   * @param history - Array of score snapshots
   * @param minDuration - Minimum drought duration in seconds
   * @param bothTeams - If true, check for both teams not scoring
   * @param excludeHalftime - Exclude halftime period
   * @param excludeQuarterBreaks - Exclude quarter breaks
   * @returns ScoringDrought if found, null otherwise
   */
  private detectScoringDrought(
    history: ScoreSnapshot[],
    minDuration: number,
    bothTeams: boolean,
    excludeHalftime: boolean,
    excludeQuarterBreaks: boolean
  ): ScoringDrought | null {
    if (history.length < 2) {
      return null;
    }

    // Sort history by time (oldest first)
    const sortedHistory = [...history].sort((a, b) => {
      if (a.quarter !== b.quarter) return a.quarter - b.quarter;
      return b.gameClockSeconds - a.gameClockSeconds;
    });

    // Check for ongoing drought from most recent score change
    const drought = this.findDroughtPeriod(
      sortedHistory,
      minDuration,
      bothTeams,
      excludeHalftime,
      excludeQuarterBreaks
    );

    return drought;
  }

  /**
   * Find a drought period within the score history
   */
  private findDroughtPeriod(
    sortedHistory: ScoreSnapshot[],
    minDuration: number,
    bothTeams: boolean,
    excludeHalftime: boolean,
    excludeQuarterBreaks: boolean
  ): ScoringDrought | null {
    // Track last scoring moment for each team
    let lastHomeScoreIdx = -1;
    let lastAwayScoreIdx = -1;
    let lastAnyScoreIdx = -1;

    // Find the most recent snapshot
    const currentSnapshot = sortedHistory[sortedHistory.length - 1];

    // Go through history and find when teams last scored
    for (let i = sortedHistory.length - 1; i >= 1; i--) {
      const current = sortedHistory[i];
      const previous = sortedHistory[i - 1];

      // Check if home team scored
      if (current.homeScore > previous.homeScore) {
        if (lastHomeScoreIdx === -1) lastHomeScoreIdx = i;
        if (lastAnyScoreIdx === -1) lastAnyScoreIdx = i;
      }

      // Check if away team scored
      if (current.awayScore > previous.awayScore) {
        if (lastAwayScoreIdx === -1) lastAwayScoreIdx = i;
        if (lastAnyScoreIdx === -1) lastAnyScoreIdx = i;
      }

      // If we found all we need, stop
      if (bothTeams) {
        if (lastAnyScoreIdx !== -1) break;
      } else {
        if (lastHomeScoreIdx !== -1 && lastAwayScoreIdx !== -1) break;
      }
    }

    // Determine drought start
    let droughtStartIdx: number;
    let affectedTeams: 'home' | 'away' | 'both';

    if (bothTeams) {
      // For "both teams" drought, we need the last time ANY scoring happened
      if (lastAnyScoreIdx === -1) {
        // No scoring detected in entire history - use first snapshot
        droughtStartIdx = 0;
      } else {
        droughtStartIdx = lastAnyScoreIdx;
      }
      affectedTeams = 'both';
    } else {
      // Check individual team droughts
      // Use the team with the longer drought
      const homeDroughtStart = lastHomeScoreIdx === -1 ? 0 : lastHomeScoreIdx;
      const awayDroughtStart = lastAwayScoreIdx === -1 ? 0 : lastAwayScoreIdx;

      if (homeDroughtStart < awayDroughtStart) {
        droughtStartIdx = homeDroughtStart;
        affectedTeams = 'home';
      } else if (awayDroughtStart < homeDroughtStart) {
        droughtStartIdx = awayDroughtStart;
        affectedTeams = 'away';
      } else {
        // Same drought length, default to both
        droughtStartIdx = homeDroughtStart;
        affectedTeams = 'both';
      }
    }

    const droughtStartSnapshot = sortedHistory[droughtStartIdx];

    // Calculate drought duration
    let duration = this.calculateElapsedTime(droughtStartSnapshot, currentSnapshot);

    // Adjust for halftime if needed (between Q2 and Q3)
    if (excludeHalftime) {
      if (droughtStartSnapshot.quarter <= 2 && currentSnapshot.quarter >= 3) {
        // Subtract halftime duration (approximately 15-20 minutes, use 15 minutes = 900s)
        // Actually, we should just not count this as a continuous drought
        // For simplicity, reduce duration by an estimate
        duration -= 900; // Subtract 15 minutes for halftime
      }
    }

    // Adjust for quarter breaks if needed
    if (excludeQuarterBreaks && droughtStartSnapshot.quarter !== currentSnapshot.quarter) {
      const quartersCrossed = currentSnapshot.quarter - droughtStartSnapshot.quarter;
      // Each quarter break is about 2-3 minutes, use 2 minutes = 120s
      duration -= quartersCrossed * 120;
    }

    // Check if drought meets minimum duration
    if (duration >= minDuration) {
      return {
        affectedTeams,
        durationSeconds: duration,
        startSnapshot: droughtStartSnapshot,
        endSnapshot: currentSnapshot,
        isOngoing: true // Current state shows drought is still active
      };
    }

    return null;
  }

  /**
   * Override to require more history for drought detection
   */
  protected hasEnoughData(gameState: GameState, trigger: TriggerDefinition): boolean {
    // Need reasonable history to detect droughts
    return gameState.scoreHistory.length >= 3;
  }
}

export default ScoringDroughtEvaluator;
