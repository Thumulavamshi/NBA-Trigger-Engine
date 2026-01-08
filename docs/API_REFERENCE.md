# API Reference

Complete documentation for all NBA Trigger Engine endpoints.

**Base URL**: `http://localhost:3000`

---

## Table of Contents

1. [Health & Status](#health--status)
2. [Scanner Control](#scanner-control)
3. [Game Data](#game-data)
4. [Odds Data](#odds-data)
5. [Game State](#game-state)
6. [Triggers](#triggers)
7. [Alerts](#alerts)
8. [Simulation](#simulation)
9. [Error Handling](#error-handling)

---

## Health & Status

### GET /health

Check the health of all system components.

**Response:**
```json
{
  "status": "ok",
  "oddsHealthy": true,
  "nbaDataHealthy": true,
  "availableOddsFetchers": ["TheOddsAPI"],
  "hasOddsApiKey": true,
  "hasBallDontLieApiKey": true
}
```

| Field | Type | Description |
|-------|------|-------------|
| `status` | string | Overall system status |
| `oddsHealthy` | boolean | Odds service availability |
| `nbaDataHealthy` | boolean | NBA data service availability |
| `availableOddsFetchers` | string[] | List of active odds providers |
| `hasOddsApiKey` | boolean | TheOddsAPI key configured |
| `hasBallDontLieApiKey` | boolean | BallDontLie API key configured |

---

## Scanner Control

### POST /scanner/start

Start the live scanning engine. Begins polling for live games at the configured interval.

**Response:**
```json
{
  "message": "Scanner started",
  "status": "running",
  "stats": {
    "status": "running",
    "gamesScanned": 0,
    "triggersEvaluated": 0,
    "alertsSent": 0,
    "errors": 0,
    "lastScanTime": null,
    "lastScanDurationMs": 0,
    "uptime": 0
  }
}
```

---

### POST /scanner/stop

Stop the live scanning engine.

**Response:**
```json
{
  "message": "Scanner stopped",
  "status": "stopped"
}
```

---

### POST /scanner/pause

Pause the scanner (keeps timer but skips processing).

**Response:**
```json
{
  "message": "Scanner paused",
  "status": "paused"
}
```

---

### POST /scanner/resume

Resume a paused scanner.

**Response:**
```json
{
  "message": "Scanner resumed",
  "status": "running"
}
```

---

### POST /scanner/scan

Force an immediate scan cycle (useful for testing).

**Response:**
```json
{
  "message": "Scan cycle completed",
  "stats": {
    "status": "running",
    "gamesScanned": 3,
    "triggersEvaluated": 15,
    "alertsSent": 1,
    "errors": 0,
    "lastScanTime": "2026-01-08T12:00:00.000Z",
    "lastScanDurationMs": 245,
    "uptime": 3600000
  }
}
```

---

### GET /scanner/status

Get comprehensive scanner health and statistics.

**Response:**
```json
{
  "healthy": true,
  "status": "running",
  "nbaApiAvailable": true,
  "stats": {
    "status": "running",
    "gamesScanned": 156,
    "triggersEvaluated": 780,
    "alertsSent": 12,
    "errors": 2,
    "lastScanTime": "2026-01-08T12:00:00.000Z",
    "lastScanDurationMs": 245,
    "uptime": 7200000
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `healthy` | boolean | Scanner running and APIs available |
| `status` | enum | `stopped`, `running`, `paused`, `error` |
| `nbaApiAvailable` | boolean | BallDontLie API reachable |
| `stats.gamesScanned` | number | Total games processed |
| `stats.triggersEvaluated` | number | Total trigger evaluations |
| `stats.alertsSent` | number | Total alerts dispatched |
| `stats.errors` | number | Total errors encountered |
| `stats.lastScanTime` | ISO date | Last successful scan |
| `stats.lastScanDurationMs` | number | Duration of last scan |
| `stats.uptime` | number | Scanner uptime in milliseconds |

---

### GET /scanner/games

Get all game states currently cached by the scanner.

**Response:**
```json
{
  "count": 3,
  "games": [
    {
      "gameId": "12345",
      "teams": "Celtics @ Lakers",
      "score": "98-102",
      "quarter": 4,
      "gameClockSeconds": 180,
      "triggersFired": 2,
      "scoreHistoryLength": 45
    }
  ]
}
```

---

### GET /scanner/evaluators

Get evaluator coverage statistics.

**Response:**
```json
{
  "registeredEvaluators": ["scoring_run", "scoring_drought"],
  "triggerCoverage": {
    "total": 5,
    "covered": 5,
    "uncovered": 0,
    "coveragePercent": 100
  },
  "uncoveredTriggers": []
}
```

---

## Game Data

### GET /games/live

Fetch live NBA games for today.

**Query Parameters:**
| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `date` | string | today | Date in YYYY-MM-DD format |
| `includeScheduled` | boolean | false | Include scheduled (not started) games |

**Example:**
```bash
curl "http://localhost:3000/games/live?date=2026-01-08&includeScheduled=true"
```

**Response:**
```json
{
  "count": 5,
  "games": [
    {
      "gameId": "12345",
      "homeTeam": "LAL",
      "awayTeam": "BOS",
      "homeScore": 102,
      "awayScore": 98,
      "currentQuarter": 4,
      "gameClockSeconds": 180,
      "gameStatus": "live",
      "scheduledStartTime": "2026-01-08T19:30:00.000Z"
    }
  ]
}
```

---

### GET /games/:gameId

Fetch a specific game by ID.

**Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `gameId` | string | The game identifier |

**Response:**
```json
{
  "game": {
    "gameId": "12345",
    "homeTeam": "LAL",
    "awayTeam": "BOS",
    "homeScore": 102,
    "awayScore": 98,
    "currentQuarter": 4,
    "gameClockSeconds": 180,
    "gameStatus": "live",
    "scheduledStartTime": "2026-01-08T19:30:00.000Z",
    "actualStartTime": "2026-01-08T19:35:00.000Z"
  }
}
```

**Error Response (404):**
```json
{
  "error": "Game 12345 not found"
}
```

---

## Odds Data

### GET /odds/games

List all games with available odds data.

**Response:**
```json
{
  "count": 8,
  "games": [
    {
      "id": "abc123",
      "sport": "basketball_nba",
      "homeTeam": "Los Angeles Lakers",
      "awayTeam": "Boston Celtics",
      "commenceTime": "2026-01-08T19:30:00.000Z"
    }
  ]
}
```

---

### GET /odds/:gameId

Fetch odds for a specific game.

**Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `gameId` | string | The odds game identifier |

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `market` | string | Filter by market type: `spread`, `total`, `moneyline` |

**Example:**
```bash
curl "http://localhost:3000/odds/abc123?market=spread"
```

**Response:**
```json
{
  "gameId": "abc123",
  "count": 12,
  "odds": [
    {
      "sportsbook": "DraftKings",
      "marketType": "spread",
      "selection": "Los Angeles Lakers",
      "line": -5.5,
      "odds": -110,
      "timestamp": "2026-01-08T12:00:00.000Z",
      "isLive": true
    }
  ]
}
```

---

### GET /game-with-odds/:gameId

Fetch game data combined with matched odds data.

**Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `gameId` | string | The BallDontLie game identifier |

**Response:**
```json
{
  "gameId": "12345",
  "game": {
    "gameId": "12345",
    "homeTeam": "LAL",
    "awayTeam": "BOS",
    "homeScore": 102,
    "awayScore": 98,
    "currentQuarter": 4,
    "gameClockSeconds": 180,
    "gameStatus": "live"
  },
  "odds": {
    "count": 18,
    "data": [...],
    "oddsGameId": "abc123",
    "matchedTeams": {
      "away": "Boston Celtics",
      "home": "Los Angeles Lakers"
    }
  }
}
```

---

## Game State

### GET /state/games

List all persisted game states.

**Response:**
```json
{
  "count": 3,
  "states": [
    {
      "id": "uuid-1234",
      "gameId": "12345",
      "homeTeam": "LAL",
      "awayTeam": "BOS",
      "homeScore": 102,
      "awayScore": 98,
      "currentQuarter": 4,
      "gameClockSeconds": 180,
      "gameStatus": "live",
      "triggersFired": ["scoring-run-10-120s"],
      "lastEvaluationAt": "2026-01-08T12:00:00.000Z"
    }
  ]
}
```

---

### GET /state/:gameId

Get state for a specific game.

**Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `gameId` | string | The game identifier |

**Response:**
```json
{
  "state": {
    "id": "uuid-1234",
    "gameId": "12345",
    "homeTeam": "LAL",
    "awayTeam": "BOS",
    "homeScore": 102,
    "awayScore": 98,
    "currentQuarter": 4,
    "gameClockSeconds": 180,
    "gameStatus": "live",
    "scoreHistory": [
      {
        "recordedAt": "2026-01-08T11:30:00.000Z",
        "homeScore": 25,
        "awayScore": 28,
        "currentQuarter": 1,
        "gameClockSeconds": 420
      }
    ],
    "rollingWindows": {},
    "triggersFired": ["scoring-run-10-120s"],
    "lastEvaluationAt": "2026-01-08T12:00:00.000Z"
  }
}
```

---

## Triggers

### GET /triggers

List all active trigger definitions.

**Response:**
```json
{
  "count": 5,
  "triggers": [
    {
      "triggerId": "scoring-run-10-120s",
      "triggerName": "10-0 Scoring Run (2 min)",
      "description": "Detect when one team goes on a 10-0 run within 2 minutes",
      "sport": "NBA",
      "conditionType": "scoring_run",
      "parameters": {
        "points": 10,
        "timeWindowSeconds": 120,
        "unanswered": true
      },
      "outcomeType": "live_spread",
      "isRepeatable": false,
      "isActive": true
    }
  ]
}
```

---

### GET /triggers/metrics

List historical metrics for all triggers.

**Response:**
```json
{
  "count": 5,
  "metrics": [
    {
      "id": "uuid-1234",
      "triggerId": "scoring-run-10-120s",
      "hitRateOverall": 0.68,
      "hitRateRecent": 0.72,
      "averageDeltaVsPregame": 2.5,
      "sampleSize": 145,
      "lastOccurredAt": "2026-01-07T23:45:00.000Z",
      "trigger": {
        "triggerName": "10-0 Scoring Run (2 min)"
      }
    }
  ]
}
```

---

### POST /triggers/:triggerId/metrics

Upsert historical metrics for a trigger.

**Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `triggerId` | string | The trigger identifier |

**Request Body:**
```json
{
  "hitRateOverall": 0.68,
  "hitRateRecent": 0.72,
  "averageDeltaVsPregame": 2.5,
  "sampleSize": 145,
  "lastOccurrenceGameId": "12345",
  "lastOccurredAt": "2026-01-07T23:45:00.000Z"
}
```

**Response:**
```json
{
  "metrics": {
    "id": "uuid-1234",
    "triggerId": "scoring-run-10-120s",
    "hitRateOverall": 0.68,
    "hitRateRecent": 0.72,
    "averageDeltaVsPregame": 2.5,
    "sampleSize": 145,
    "lastOccurredAt": "2026-01-07T23:45:00.000Z"
  }
}
```

---

## Alerts

### GET /alerts/recent

List recent alerts (last 100).

**Response:**
```json
{
  "count": 12,
  "alerts": [
    {
      "id": "uuid-alert-1",
      "triggerId": "scoring-run-10-120s",
      "gameId": "12345",
      "alertPayload": {
        "triggerId": "scoring-run-10-120s",
        "gameId": "12345",
        "teams": { "home": "Lakers", "away": "Celtics" },
        "gameTime": { "quarter": 2, "gameClockSeconds": 480 },
        "triggerDetails": {
          "triggerName": "10-0 Scoring Run (2 min)",
          "description": "Lakers on a 10-0 run in 95s",
          "triggeringTeam": "home"
        }
      },
      "deliveryChannel": "console",
      "status": "delivered",
      "createdAt": "2026-01-08T12:00:00.000Z"
    }
  ]
}
```

---

### GET /alerts/game/:gameId

List alerts for a specific game.

**Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `gameId` | string | The game identifier |

**Response:**
```json
{
  "count": 2,
  "alerts": [...]
}
```

---

### POST /alerts

Manually create an alert (for testing).

**Request Body:**
```json
{
  "triggerId": "scoring-run-10-120s",
  "gameId": "12345",
  "conditionSnapshot": {
    "quarter": 2,
    "gameClockSeconds": 480,
    "homeScore": 55,
    "awayScore": 45,
    "triggeringTeam": "home"
  },
  "triggerParameters": {
    "points": 10,
    "timeWindowSeconds": 120,
    "unanswered": true
  },
  "payload": {
    "triggerId": "scoring-run-10-120s",
    "gameId": "12345",
    "teams": { "home": "Lakers", "away": "Celtics" },
    "gameTime": { "quarter": 2, "gameClockSeconds": 480 },
    "triggerDetails": {
      "triggerName": "10-0 Scoring Run (2 min)",
      "description": "Lakers on a 10-0 run"
    }
  }
}
```

**Response:**
```json
{
  "alert": {
    "id": "uuid-alert-new",
    "triggerId": "scoring-run-10-120s",
    "gameId": "12345",
    "status": "delivered"
  },
  "evaluationResult": {
    "id": "uuid-eval-1",
    "triggerId": "scoring-run-10-120s",
    "gameId": "12345",
    "timestampFired": "2026-01-08T12:00:00.000Z"
  }
}
```

---

## Simulation

### GET /simulate/scenarios

List available simulation scenarios.

**Response:**
```json
{
  "count": 5,
  "scenarios": [
    {
      "key": "SCORING_RUN_10_0",
      "name": "10-0 Scoring Run",
      "description": "Home team goes on a 10-0 run in under 2 minutes",
      "eventsCount": 4
    },
    {
      "key": "SCORING_DROUGHT",
      "name": "Scoring Drought",
      "description": "3+ minute scoring drought in Q3",
      "eventsCount": 1
    },
    {
      "key": "MULTIPLE_TRIGGERS",
      "name": "Multiple Triggers",
      "description": "Both scoring run and drought happen in same game",
      "eventsCount": 5
    },
    {
      "key": "NORMAL_GAME",
      "name": "Normal Game",
      "description": "Back-and-forth game with no trigger conditions",
      "eventsCount": 8
    },
    {
      "key": "QUICK_BURST",
      "name": "Quick 8-Point Burst",
      "description": "Away team scores 8 points in under 60 seconds",
      "eventsCount": 3
    }
  ]
}
```

---

### POST /simulate/:scenarioKey

Run a specific simulation scenario.

**Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `scenarioKey` | string | One of: `SCORING_RUN_10_0`, `SCORING_DROUGHT`, `MULTIPLE_TRIGGERS`, `NORMAL_GAME`, `QUICK_BURST` |

**Query Parameters:**
| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `speed` | number | 10 | Speed multiplier (1 = real-time, 10 = 10x faster) |

**Example:**
```bash
curl -X POST "http://localhost:3000/simulate/SCORING_RUN_10_0?speed=10"
```

**Response:**
```json
{
  "success": true,
  "result": {
    "scenario": "10-0 Scoring Run",
    "duration": 8500,
    "triggersDetected": 1,
    "alertsSent": 1,
    "events": [
      {
        "time": 0,
        "type": "score",
        "details": "Game started: Celtics @ Lakers (48-45)"
      },
      {
        "time": 10,
        "type": "score",
        "details": "Lakers +2 Layup (Score: 48-47)"
      },
      {
        "time": 85,
        "type": "trigger",
        "details": "Trigger fired: scoring-run-10-120s"
      },
      {
        "time": 85,
        "type": "alert",
        "details": "Alert sent: Lakers on a 10-0 run in 85s"
      }
    ]
  }
}
```

**Error Response (404):**
```json
{
  "error": "Scenario 'INVALID' not found",
  "available": ["SCORING_RUN_10_0", "SCORING_DROUGHT", "MULTIPLE_TRIGGERS", "NORMAL_GAME", "QUICK_BURST"]
}
```

**Error Response (409):**
```json
{
  "error": "Simulation already running"
}
```

---

### POST /simulate/all

Run all simulation scenarios sequentially.

**Query Parameters:**
| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `speed` | number | 20 | Speed multiplier |

**Response:**
```json
{
  "success": true,
  "summary": {
    "totalScenarios": 5,
    "totalTriggersDetected": 4,
    "results": [
      {
        "scenario": "10-0 Scoring Run",
        "triggersDetected": 1,
        "alertsSent": 1
      },
      {
        "scenario": "Scoring Drought",
        "triggersDetected": 1,
        "alertsSent": 1
      }
    ]
  }
}
```

---

### POST /simulate/stop

Stop a running simulation.

**Response:**
```json
{
  "message": "Simulation stopped"
}
```

---

## Error Handling

All endpoints follow consistent error response format:

### Error Response Structure

```json
{
  "error": "Human-readable error message",
  "details": "Optional additional details"
}
```

### HTTP Status Codes

| Code | Meaning |
|------|---------|
| 200 | Success |
| 201 | Created (for POST creating new resources) |
| 400 | Bad Request (missing required fields) |
| 404 | Not Found (resource doesn't exist) |
| 409 | Conflict (e.g., simulation already running) |
| 500 | Internal Server Error |

### Common Errors

**Missing Required Fields (400):**
```json
{
  "error": "triggerId, gameId, conditionSnapshot, triggerParameters, and payload are required"
}
```

**Resource Not Found (404):**
```json
{
  "error": "Game 12345 not found"
}
```

**API Failure (500):**
```json
{
  "error": "Failed to fetch live games"
}
```

---

## Rate Limits

### External APIs

| API | Limit | Notes |
|-----|-------|-------|
| BallDontLie | 60 req/min | Free tier |
| TheOddsAPI | 500 req/month | Requests are cached for 30s |

### Internal Rate Limits

| Feature | Limit |
|---------|-------|
| Alerts per minute | 20 (configurable) |
| Trigger cooldown | 5 minutes per trigger per game |

---

## WebSocket Events (Future)

*Planned for future release*

```javascript
// Connect to WebSocket
const ws = new WebSocket('ws://localhost:3000/ws');

// Event types
ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  
  switch(data.type) {
    case 'ALERT_FIRED':
      // New trigger alert
      break;
    case 'SCORE_UPDATE':
      // Game score changed
      break;
    case 'SCANNER_STATUS':
      // Scanner status change
      break;
  }
};
```

---

## SDK Examples

### JavaScript/TypeScript

```typescript
// Start scanner
await fetch('http://localhost:3000/scanner/start', { method: 'POST' });

// Check status
const status = await fetch('http://localhost:3000/scanner/status')
  .then(r => r.json());

console.log(`Scanner is ${status.status}`);
console.log(`Games scanned: ${status.stats.gamesScanned}`);
console.log(`Alerts sent: ${status.stats.alertsSent}`);
```

### Python

```python
import requests

# Start scanner
requests.post('http://localhost:3000/scanner/start')

# Get status
status = requests.get('http://localhost:3000/scanner/status').json()
print(f"Scanner is {status['status']}")
print(f"Games scanned: {status['stats']['gamesScanned']}")
```

### cURL

```bash
# Start scanner
curl -X POST http://localhost:3000/scanner/start

# Check status
curl http://localhost:3000/scanner/status | jq

# Run simulation
curl -X POST "http://localhost:3000/simulate/SCORING_RUN_10_0?speed=10"

# Get recent alerts
curl http://localhost:3000/alerts/recent | jq
```

---

## Changelog

### v1.0.0 (2026-01-08)
- Initial release
- Core scanner engine
- Trigger evaluation system
- Multi-channel alerts
- Simulation engine
- Full REST API

---

<p align="center">
  <b>For support, open an issue on GitHub.</b>
</p>
