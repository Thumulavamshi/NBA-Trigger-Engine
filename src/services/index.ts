/**
 * Services Module
 * Central exports for all service layer components
 */

// Trigger Catalog
export { TriggerCatalogService, triggerCatalogService } from './TriggerCatalogService';

// Odds Integration
export { OddsFetcher, RawOddsResponse } from './OddsFetcher';
export { 
  MockESPNOddsFetcher, 
  MockDraftKingsOddsFetcher, 
  MockFanDuelOddsFetcher 
} from './MockOddsFetchers';
export { TheOddsAPIFetcher } from './TheOddsAPIFetcher';
export { OddsNormalizationService } from './OddsNormalizationService';
export { OddsService, OddsServiceConfig, oddsService } from './OddsService';

// NBA Data Integration
export { BallDontLieNBAFetcher } from './BallDontLieNBAFetcher';

// Persistence and alerts
export { gameStateService, GameStateService } from './GameStateService';
export { historicalMetricsService, HistoricalMetricsService } from './HistoricalMetricsService';
export { alertService, AlertService, AlertPayload } from './AlertService';
export { triggerEvaluationService, TriggerEvaluationService } from './TriggerEvaluationService';

// Evaluators
export * from './evaluators';

// Live Scanner
export { LiveScannerService, ScannerStatus, ScannerStats } from './LiveScannerService';

// Mock Game Simulator (for testing)
export { MockGameSimulator, mockGameSimulator, SimulationScenario, SimulationResult } from './MockGameSimulator';
