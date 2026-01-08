# Odds Integration Layer (SET 7)

## Overview

The Odds Integration Layer joins sports context with betting context, enabling Triggr to capture and analyze betting odds at the moment triggers fire. This layer supports multiple sportsbooks, provides odds normalization, and gracefully handles unavailable data sources.

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    OddsService                          │
│           (Central coordination & caching)              │
└─────────────────────────────────────────────────────────┘
                          │
        ┌─────────────────┼─────────────────┐
        │                 │                 │
    ┌───▼───┐         ┌──▼────┐        ┌───▼────┐
    │ ESPN  │         │DraftK │        │FanDuel │
    │Fetcher│         │ Fetch │        │Fetcher │
    └───────┘         └───────┘        ────────┘
        │                 │                 │
        └─────────────────┼─────────────────┘
                          │
            ┌─────────────▼──────────────┐
            │ OddsNormalizationService   │
            │  (normalize, compare,      │
            │   detect movement)         │
            └────────────────────────────┘
                          │
                    ┌─────▼─────┐
                    │OddsSnapshot│
                    │(normalized)│
                    └───────────┘
```

## Components

### 1. OddsFetcher Interface (`OddsFetcher.ts`)

**Purpose**: Abstraction for fetching odds from different sportsbooks

**Interface**:
```typescript
interface OddsFetcher {
  getSportsbookName(): string;
  fetchOdds(gameId: string): Promise<OddsSnapshot[]>;
  isAvailable(): Promise<boolean>;
}
```

**Design Principles**:
- Decoupled from implementation details
- Each sportsbook has its own fetcher
- Consistent error handling
- Availability checks for graceful fallback

### 2. Mock Sportsbook Fetchers (`MockOddsFetchers.ts`)

**Implementations**:
- `MockESPNOddsFetcher`
- `MockDraftKingsOddsFetcher`
- `MockFanDuelOddsFetcher`

**Features**:
- Generates realistic, deterministic mock odds based on game ID
- Simulates API call latency (90-120ms)
- Supports multiple market types (total, spread, moneyline, team_total)
- Returns normalized `OddsSnapshot` objects

**Mock Behavior**:
- Odds vary consistently based on game ID hash
- All fetchers always report as available
- Totals typically range: 210-240
- Spreads typically range: -7.5 to -2.5

### 3. OddsNormalizationService (`OddsNormalizationService.ts`)

**Purpose**: Normalize, analyze, and compare odds across sportsbooks

**Key Methods**:

| Method | Purpose |
|--------|---------|
| `normalize()` | Ensures consistent format across all sportsbooks |
| `compareOdds()` | Finds best lines and consensus |
| `getConsensusLine()` | Calculates average line with standard deviation |
| `detectLineMovement()` | Identifies odds shifts |
| `americanToImpliedProbability()` | Converts odds to probability |
| `isOutlier()` | Flags suspicious odds |
| `validate()` | Checks data integrity |

**Example Usage**:
```typescript
// Get consensus total line across all books
const consensus = OddsNormalizationService.getConsensusLine(
  allOdds,
  gameId,
  MarketType.TOTAL
);
// Returns: { consensus: 218.5, stdDev: 1.2, range: { min: 217, max: 220 } }

// Detect if a line has moved significantly
const movement = OddsNormalizationService.detectLineMovement(
  previousOdds,
  currentOdds,
  gameId,
  MarketType.TOTAL,
  0.5 // threshold
);
// Returns: { hasMovement: true, movement: 1.5, direction: 'up' }
```

### 4. OddsService (`OddsService.ts`)

**Purpose**: Central orchestration for odds fetching with fallback and caching

**Configuration**:
```typescript
interface OddsServiceConfig {
  fetchers: OddsFetcher[];
  enableCache?: boolean;        // Default: true
  cacheTTL?: number;            // Default: 30000ms
}
```

**Key Features**:

#### Fallback Strategy
- Tries each fetcher in order
- Skips unavailable fetchers
- Returns first successful result
- Logs failures for debugging

#### Caching
- In-memory cache with TTL
- Configurable cache lifetime (default 30s)
- Automatic cache invalidation
- Cache statistics available

#### Multi-Source Aggregation
- `fetchOdds()`: Returns best single result (with fallback)
- `fetchOddsFromAll()`: Aggregates from all available sources
- Useful for consensus calculations and line comparisons

#### Health Checks
```typescript
const health = await oddsService.healthCheck();
// Returns: { healthy: boolean, availableFetchers: string[] }
```

**Example Usage**:
```typescript
// Initialize service
const oddsService = OddsService.initialize({
  fetchers: [
    new MockESPNOddsFetcher(),
    new MockDraftKingsOddsFetcher(),
    new MockFanDuelOddsFetcher()
  ],
  enableCache: true,
  cacheTTL: 30000
});

// Fetch with fallback
const odds = await oddsService.fetchOdds(gameId);

// Get consensus from all sources
const consensus = await oddsService.getConsensusOdds(
  gameId,
  MarketType.TOTAL
);

// Get best available line
const best = await oddsService.getBestOdds(
  gameId,
  MarketType.SPREAD
);
```

## Data Models

### OddsSnapshot
Captures odds at a specific moment for a specific market:

```typescript
interface OddsSnapshot {
  snapshotId: string;           // Unique identifier
  gameId: string;               // NBA game ID
  sportsbookName: string;       // e.g., "ESPN"
  marketType: MarketType;       // TOTAL, SPREAD, etc.
  lineValue: number;            // The actual line
  oddsOver?: number;            // American odds for over
  oddsUnder?: number;           // American odds for under
  team?: string;                // For spread/moneyline
  timestamp: Date;              // When captured
  isLive: boolean;              // Live or pregame
  metadata?: Record<string, any>;
}
```

### MarketType Enum
```typescript
enum MarketType {
  TOTAL = 'total',              // Over/Under points
  SPREAD = 'spread',            // Point spread
  MONEYLINE = 'moneyline',      // Win/Loss
  TEAM_TOTAL = 'team_total'     // Team points
}
```

## Graceful Fallback Handling

The odds integration layer gracefully handles unavailable data:

### Fetcher Unavailability
```
1. ESPN fails → 2. Try DraftKings → 3. Try FanDuel → 4. Return empty array
```

### Benefits
- One sportsbook outage doesn't break Triggr
- Automatic retry with next sportsbook
- All attempts logged for debugging
- Service remains operational with degraded odds coverage

### Fallback Example
```typescript
// If ESPN is down, automatically tries DraftKings
const odds = await oddsService.fetchOdds(gameId);
// Logger shows: "ESPN unavailable, trying next fetcher"
// Logger shows: "Successfully fetched odds from DraftKings"
```

## Integration with Trigger Evaluation

When a trigger fires, capture the odds snapshot:

```typescript
// In trigger evaluation
if (triggerFired) {
  // Get current odds snapshot
  const odds = await oddsService.fetchOdds(gameId);
  
  // Store with trigger result
  const result: TriggerEvaluationResult = {
    triggerId,
    gameId,
    timestamp: new Date(),
    condition: triggerSnapshot,
    oddsSnapshot: odds[0], // Best available
    historical: metrics
  };
}
```

## Monitoring & Debugging

### Cache Statistics
```typescript
const stats = oddsService.getCacheStats();
// Returns: { size: 5, entries: [...] }
```

### Registered Fetchers
```typescript
const fetchers = oddsService.getRegisteredFetchers();
// Returns: ["ESPN", "DraftKings", "FanDuel"]
```

### Health Status
```typescript
const health = await oddsService.healthCheck();
if (!health.healthy) {
  logger.error('No odds sources available!');
}
```

## Configuration Best Practices

### Development
```typescript
OddsService.initialize({
  fetchers: [
    new MockESPNOddsFetcher(),
    new MockDraftKingsOddsFetcher()
  ],
  enableCache: true,
  cacheTTL: 60000  // 1 minute for testing
});
```

### Production
```typescript
OddsService.initialize({
  fetchers: [
    new RealESPNOddsFetcher(),      // Real API
    new RealDraftKingsOddsFetcher(),
    new RealFanDuelOddsFetcher(),
    new MockOddsFetcher()            // Fallback
  ],
  enableCache: true,
  cacheTTL: 30000  // 30 seconds
});
```

## Testing Strategy

**Mocking**:
- All mock fetchers provide consistent, repeatable data
- Deterministic odds based on game ID
- Configurable simulated latency

**Unit Tests**:
```typescript
it('should return cached odds within TTL', async () => {
  const service = OddsService.initialize({ ... });
  const odds1 = await service.fetchOdds(gameId);
  const odds2 = await service.fetchOdds(gameId);
  expect(odds1).toBe(odds2); // Same reference
});

it('should fallback to next fetcher on failure', async () => {
  // Mock first fetcher to fail
  // Verify second fetcher is called
});
```

## Performance Characteristics

| Operation | Time | Notes |
|-----------|------|-------|
| Cache hit | <1ms | In-memory lookup |
| Single fetcher | 90-120ms | Mocked API latency |
| All fetchers | 300-400ms | Parallel optimal |
| Consensus calc | <5ms | Math-only, no I/O |
| Health check | 300-400ms | Checks all fetchers |

## Error Handling

```typescript
// All errors are logged but don't crash the system
try {
  const odds = await oddsService.fetchOdds(gameId);
  if (odds.length === 0) {
    logger.warning('No odds available', { gameId });
    // Proceed without odds
  }
} catch (error) {
  logger.error('Odds fetch error', { error, gameId });
  // Gracefully degrade
}
```

## Future Extensions

### Real Sportsbook Integration
Replace mock fetchers with real implementations:
- ESPN API
- DraftKings API
- FanDuel API
- Additional books (BetMGM, Caesars, etc.)

### Advanced Features
- Line movement alerts
- Sharp money detection
- Hedging recommendations
- Implied probability tracking
- Closing line value (CLV) analysis

### Database Persistence
- Store all odds snapshots
- Historical line tracking
- Performance analytics
