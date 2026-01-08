# Trigger Catalog Documentation

## Overview

The Trigger Catalog is a static, declarative collection of trigger definitions that are loaded at system startup. Each trigger is defined as pure data with no execution logic.

## Design Principles

1. **Declarative**: Triggers are defined as data structures, not code
2. **Parameters-driven**: All trigger behavior is controlled by parameters
3. **No execution logic**: Triggers only define WHAT to detect, not HOW
4. **Loadable at startup**: All triggers are loaded into memory when the system starts
5. **Extensible**: New triggers can be added without changing core logic

## Trigger Catalog Structure

Located in: [src/catalog/triggers.ts](src/catalog/triggers.ts)

### Current Triggers

#### 1. Scoring Run Triggers

**10+ Point Run (2 Minutes)**
- **ID**: `scoring-run-10-120s`
- **Condition**: One team scores ≥10 unanswered points within ≤120 seconds
- **Parameters**:
  - `points`: 10
  - `timeWindowSeconds`: 120
  - `unanswered`: true
- **Repeatable**: Yes
- **Outcome**: Full game total

**15+ Point Run (3 Minutes)**
- **ID**: `scoring-run-15-180s`
- **Condition**: One team scores ≥15 unanswered points within ≤180 seconds
- **Parameters**:
  - `points`: 15
  - `timeWindowSeconds`: 180
  - `unanswered`: true
- **Repeatable**: Yes
- **Outcome**: Full game total

**Quick 8-Point Burst (1 Minute)**
- **ID**: `scoring-run-8-60s`
- **Condition**: One team scores ≥8 points within ≤60 seconds
- **Parameters**:
  - `points`: 8
  - `timeWindowSeconds`: 60
  - `unanswered`: false (can include opponent scoring)
- **Repeatable**: Yes
- **Outcome**: Full game total

#### 2. Scoring Drought Triggers

**3-Minute Scoring Drought**
- **ID**: `scoring-drought-180s`
- **Condition**: No points scored by either team for ≥180 seconds
- **Parameters**:
  - `droughtDurationSeconds`: 180
  - `bothTeams`: true
- **Repeatable**: Yes
- **Outcome**: Full game total

**4-Minute Extended Drought**
- **ID**: `scoring-drought-240s`
- **Condition**: No points scored by either team for ≥240 seconds
- **Parameters**:
  - `droughtDurationSeconds`: 240
  - `bothTeams`: true
  - `minimumQuarter`: 2
- **Repeatable**: Yes
- **Outcome**: Full game total

## Trigger Catalog Service

Located in: [src/services/TriggerCatalogService.ts](src/services/TriggerCatalogService.ts)

### Key Methods

```typescript
// Load catalog at startup
await triggerCatalogService.loadCatalog();

// Get all active triggers
const active = triggerCatalogService.getActiveTriggers();

// Get triggers by type
const runs = triggerCatalogService.getTriggersByType(ConditionType.SCORING_RUN);
const droughts = triggerCatalogService.getTriggersByType(ConditionType.SCORING_DROUGHT);

// Get specific trigger
const trigger = triggerCatalogService.getTriggerById('scoring-run-10-120s');

// Get statistics
const stats = triggerCatalogService.getCatalogStats();

// Validate catalog
const validation = triggerCatalogService.validateCatalog();
```

### Validation

The catalog service validates:
- Required fields (triggerId, triggerName, parameters)
- Parameter completeness based on condition type
- Data consistency

## Adding New Triggers

To add a new trigger, add it to the `TRIGGER_CATALOG` array in [src/catalog/triggers.ts](src/catalog/triggers.ts):

```typescript
{
  triggerId: 'your-trigger-id',
  sport: Sport.NBA,
  triggerName: 'Your Trigger Name',
  description: 'Detailed description',
  conditionType: ConditionType.YOUR_TYPE,
  parameters: {
    // Your parameters
  },
  outcomeType: OutcomeType.FULL_GAME_TOTAL,
  isRepeatable: true,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date()
}
```

## Trigger Parameters by Type

### Scoring Run Parameters
- `points` (number): Minimum points threshold
- `timeWindowSeconds` (number): Time window for the run
- `unanswered` (boolean): Whether points must be unanswered
- `minPointsPerPossession` (number): Minimum points per possession

### Scoring Drought Parameters
- `droughtDurationSeconds` (number): Minimum drought duration
- `bothTeams` (boolean): Whether both teams must be scoreless
- `minimumQuarter` (number): Earliest quarter where trigger applies

## Future Extensions

Potential new trigger types:
- **Momentum Shift**: Rapid change in score differential
- **Close Game**: Score differential within threshold
- **Quarter Performance**: Specific quarter scoring patterns
- **Pace**: Possessions or scoring rate triggers
- **Lead Changes**: Frequency of lead changes

## Usage in System

1. System starts
2. Trigger catalog loads via `loadCatalog()`
3. Catalog is validated
4. Active triggers are extracted
5. Trigger evaluation engine uses these definitions
6. No code changes needed to add new triggers
