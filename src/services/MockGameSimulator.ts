import { NBAGame, GameStatus, createNBAGame } from '../models/NBAGame';
import { GameState, ScoreSnapshot } from './evaluators';
import { gameStateService } from './GameStateService';
import { triggerEvaluationService } from './TriggerEvaluationService';
import { alertService, AlertPayload } from './AlertService';
import { logger } from '../utils/logger';

/**
 * Simulation scenario type
 */
export interface SimulationScenario {
  name: string;
  description: string;
  /** Initial game setup */
  initialState: {
    homeTeam: string;
    awayTeam: string;
    homeScore: number;
    awayScore: number;
    quarter: number;
    gameClockSeconds: number;
  };
  /** Score events to simulate */
  events: ScoreEvent[];
}

/**
 * Score event in the simulation
 */
export interface ScoreEvent {
  /** Seconds after simulation start */
  timeOffset: number;
  /** Which team scores */
  team: 'home' | 'away';
  /** Points scored (2, 3, or 1 for free throw) */
  points: number;
  /** Optional description */
  description?: string;
}

/**
 * Simulation result
 */
export interface SimulationResult {
  scenario: string;
  duration: number;
  triggersDetected: number;
  alertsSent: number;
  events: Array<{
    time: number;
    type: 'score' | 'trigger' | 'alert';
    details: string;
  }>;
}

/**
 * Mock Game Simulator
 * Simulates NBA game progression for testing trigger detection
 */
export class MockGameSimulator {
  private static instance: MockGameSimulator;
  private isRunning: boolean = false;
  private currentSimulation: SimulationResult | null = null;
  private simulationTimer: NodeJS.Timeout | null = null;

  private constructor() {}

  public static getInstance(): MockGameSimulator {
    if (!MockGameSimulator.instance) {
      MockGameSimulator.instance = new MockGameSimulator();
    }
    return MockGameSimulator.instance;
  }

  /**
   * Predefined test scenarios
   */
  public static SCENARIOS: Record<string, SimulationScenario> = {
    // Scenario A: 10-0 scoring run
    SCORING_RUN_10_0: {
      name: '10-0 Scoring Run',
      description: 'Home team goes on a 10-0 run in under 2 minutes',
      initialState: {
        homeTeam: 'Lakers',
        awayTeam: 'Celtics',
        homeScore: 45,
        awayScore: 48,
        quarter: 2,
        gameClockSeconds: 480 // 8:00 Q2
      },
      events: [
        { timeOffset: 10, team: 'home', points: 2, description: 'Layup' },
        { timeOffset: 30, team: 'home', points: 3, description: '3-pointer' },
        { timeOffset: 55, team: 'home', points: 2, description: 'Dunk' },
        { timeOffset: 85, team: 'home', points: 3, description: '3-pointer' },
        // 10 points scored by home team with 0 by away = 10-0 run
      ]
    },

    // Scenario B: Scoring drought
    SCORING_DROUGHT: {
      name: 'Scoring Drought',
      description: '3+ minute scoring drought in Q3',
      initialState: {
        homeTeam: 'Warriors',
        awayTeam: 'Heat',
        homeScore: 68,
        awayScore: 65,
        quarter: 3,
        gameClockSeconds: 600 // 10:00 Q3
      },
      events: [
        // No scoring events for 3+ minutes (180+ seconds)
        { timeOffset: 200, team: 'home', points: 2, description: 'End drought' },
      ]
    },

    // Scenario C: Multiple triggers
    MULTIPLE_TRIGGERS: {
      name: 'Multiple Triggers',
      description: 'Both scoring run and drought happen in same game',
      initialState: {
        homeTeam: 'Bucks',
        awayTeam: 'Nuggets',
        homeScore: 30,
        awayScore: 32,
        quarter: 2,
        gameClockSeconds: 720 // 12:00 Q2
      },
      events: [
        // First: scoring run by away team
        { timeOffset: 10, team: 'away', points: 3, description: '3-pointer' },
        { timeOffset: 25, team: 'away', points: 2, description: 'Layup' },
        { timeOffset: 40, team: 'away', points: 2, description: 'Dunk' },
        { timeOffset: 60, team: 'away', points: 3, description: '3-pointer' },
        // Then: long drought
        { timeOffset: 270, team: 'home', points: 2, description: 'End drought' },
      ]
    },

    // Scenario D: No triggers (normal game)
    NORMAL_GAME: {
      name: 'Normal Game',
      description: 'Back-and-forth game with no trigger conditions',
      initialState: {
        homeTeam: 'Suns',
        awayTeam: 'Mavs',
        homeScore: 50,
        awayScore: 52,
        quarter: 2,
        gameClockSeconds: 360 // 6:00 Q2
      },
      events: [
        { timeOffset: 15, team: 'home', points: 2 },
        { timeOffset: 30, team: 'away', points: 3 },
        { timeOffset: 50, team: 'home', points: 2 },
        { timeOffset: 70, team: 'away', points: 2 },
        { timeOffset: 90, team: 'home', points: 3 },
        { timeOffset: 110, team: 'away', points: 2 },
        { timeOffset: 130, team: 'home', points: 2 },
        { timeOffset: 150, team: 'away', points: 3 },
      ]
    },

    // Scenario E: Quick 8-point burst
    QUICK_BURST: {
      name: 'Quick 8-Point Burst',
      description: 'Away team scores 8 points in under 60 seconds',
      initialState: {
        homeTeam: 'Clippers',
        awayTeam: 'Spurs',
        homeScore: 78,
        awayScore: 75,
        quarter: 3,
        gameClockSeconds: 300 // 5:00 Q3
      },
      events: [
        { timeOffset: 5, team: 'away', points: 3, description: '3-pointer' },
        { timeOffset: 20, team: 'away', points: 2, description: 'Fast break' },
        { timeOffset: 40, team: 'away', points: 3, description: 'Another 3' },
        // 8 points in 40 seconds
      ]
    }
  };

  /**
   * Run a simulation scenario
   * @param scenario - The scenario to run
   * @param speedMultiplier - How fast to run (1 = real-time, 10 = 10x faster)
   */
  public async runScenario(
    scenario: SimulationScenario,
    speedMultiplier: number = 10
  ): Promise<SimulationResult> {
    if (this.isRunning) {
      throw new Error('Simulation already running');
    }

    this.isRunning = true;
    const gameId = `sim-${Date.now()}`;
    const result: SimulationResult = {
      scenario: scenario.name,
      duration: 0,
      triggersDetected: 0,
      alertsSent: 0,
      events: []
    };

    logger.info(`Starting simulation: ${scenario.name}`, {
      gameId,
      speedMultiplier
    });

    try {
      // Initialize game state
      let currentState = this.initializeGameState(gameId, scenario);
      
      // Add initial snapshot to history
      const initialSnapshot: ScoreSnapshot = {
        timestamp: new Date(),
        quarter: currentState.currentQuarter,
        gameClockSeconds: currentState.gameClockSeconds,
        homeScore: currentState.homeScore,
        awayScore: currentState.awayScore
      };
      currentState.scoreHistory.push(initialSnapshot);

      result.events.push({
        time: 0,
        type: 'score',
        details: `Game started: ${currentState.awayTeam} @ ${currentState.homeTeam} (${currentState.awayScore}-${currentState.homeScore})`
      });

      // Process each event
      for (const event of scenario.events) {
        // Wait for the event time (scaled by speed multiplier)
        const waitTime = (event.timeOffset * 1000) / speedMultiplier;
        await this.delay(waitTime);

        // Update game state
        if (event.team === 'home') {
          currentState.homeScore += event.points;
        } else {
          currentState.awayScore += event.points;
        }

        // Update game clock (subtract elapsed time)
        const elapsedGameTime = event.timeOffset;
        currentState.gameClockSeconds = Math.max(0, currentState.gameClockSeconds - elapsedGameTime);

        // Handle quarter transitions
        if (currentState.gameClockSeconds <= 0 && currentState.currentQuarter < 4) {
          currentState.currentQuarter++;
          currentState.gameClockSeconds = 720; // Reset to 12:00
        }

        // Add score snapshot
        const snapshot: ScoreSnapshot = {
          timestamp: new Date(),
          quarter: currentState.currentQuarter,
          gameClockSeconds: currentState.gameClockSeconds,
          homeScore: currentState.homeScore,
          awayScore: currentState.awayScore
        };
        currentState.scoreHistory.push(snapshot);

        // Log score event
        result.events.push({
          time: event.timeOffset,
          type: 'score',
          details: `${event.team === 'home' ? currentState.homeTeam : currentState.awayTeam} +${event.points} ${event.description || ''} (Score: ${currentState.awayScore}-${currentState.homeScore})`
        });

        logger.info('Score update', {
          team: event.team,
          points: event.points,
          score: `${currentState.awayScore}-${currentState.homeScore}`,
          gameClock: currentState.gameClockSeconds
        });

        // Evaluate triggers
        const triggerResults = await triggerEvaluationService.evaluateTriggers(currentState);

        for (const triggerResult of triggerResults) {
          if (triggerResult.triggered) {
            result.triggersDetected++;
            
            result.events.push({
              time: event.timeOffset,
              type: 'trigger',
              details: `🚨 TRIGGER: ${triggerResult.trigger.triggerName} - ${triggerResult.description}`
            });

            // Mark trigger as fired
            currentState.triggersFired.push(triggerResult.trigger.triggerId);

            logger.info('Trigger detected!', {
              trigger: triggerResult.trigger.triggerName,
              description: triggerResult.description
            });
          }
        }
      }

      // Calculate total duration
      const lastEvent = scenario.events[scenario.events.length - 1];
      result.duration = lastEvent ? lastEvent.timeOffset : 0;

      logger.info('Simulation complete', {
        scenario: scenario.name,
        triggersDetected: result.triggersDetected,
        events: result.events.length
      });

    } finally {
      this.isRunning = false;
    }

    return result;
  }

  /**
   * Run simulation in real-time (blocking)
   */
  public async runRealTime(scenario: SimulationScenario): Promise<SimulationResult> {
    return this.runScenario(scenario, 1);
  }

  /**
   * Run simulation at 10x speed
   */
  public async runFast(scenario: SimulationScenario): Promise<SimulationResult> {
    return this.runScenario(scenario, 10);
  }

  /**
   * Run all predefined scenarios
   */
  public async runAllScenarios(speedMultiplier: number = 20): Promise<SimulationResult[]> {
    const results: SimulationResult[] = [];

    for (const [key, scenario] of Object.entries(MockGameSimulator.SCENARIOS)) {
      logger.info(`Running scenario: ${key}`);
      const result = await this.runScenario(scenario, speedMultiplier);
      results.push(result);
      
      // Brief pause between scenarios
      await this.delay(500);
    }

    return results;
  }

  /**
   * Initialize game state for simulation
   */
  private initializeGameState(gameId: string, scenario: SimulationScenario): GameState {
    return {
      gameId,
      homeTeam: scenario.initialState.homeTeam,
      awayTeam: scenario.initialState.awayTeam,
      currentQuarter: scenario.initialState.quarter,
      gameClockSeconds: scenario.initialState.gameClockSeconds,
      homeScore: scenario.initialState.homeScore,
      awayScore: scenario.initialState.awayScore,
      gameStatus: 'live',
      scoreHistory: [],
      rollingWindows: {},
      triggersFired: [],
      lastEvaluationAt: new Date()
    };
  }

  /**
   * Get list of available scenarios
   */
  public getAvailableScenarios(): Array<{ key: string; name: string; description: string }> {
    return Object.entries(MockGameSimulator.SCENARIOS).map(([key, scenario]) => ({
      key,
      name: scenario.name,
      description: scenario.description
    }));
  }

  /**
   * Check if simulation is running
   */
  public isSimulationRunning(): boolean {
    return this.isRunning;
  }

  /**
   * Stop current simulation
   */
  public stop(): void {
    if (this.simulationTimer) {
      clearTimeout(this.simulationTimer);
      this.simulationTimer = null;
    }
    this.isRunning = false;
    logger.info('Simulation stopped');
  }

  /**
   * Utility delay function
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => {
      this.simulationTimer = setTimeout(resolve, ms);
    });
  }
}

export const mockGameSimulator = MockGameSimulator.getInstance();
export default MockGameSimulator;
