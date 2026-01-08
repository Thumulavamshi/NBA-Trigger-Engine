/**
 * Example: Using The Odds API in your application
 * 
 * This shows how to initialize and use the OddsService with The Odds API
 */

import config from '../config';
import { OddsService, TheOddsAPIFetcher } from '../services';
import { MarketType } from '../models';

/**
 * Initialize OddsService with The Odds API
 */
export function initializeOddsService() {
  const apiConfig = config.getApiConfig();
  
  // Create The Odds API fetcher
  const theOddsAPI = new TheOddsAPIFetcher(apiConfig.theOddsApiKey);
  
  // Initialize service with The Odds API as primary source
  const oddsService = OddsService.initialize({
    fetchers: [theOddsAPI],
    enableCache: true,
    cacheTTL: 30000 // 30 seconds
  });
  
  return oddsService;
}

/**
 * Example: Fetch odds for a specific game
 */
export async function fetchGameOdds(gameId: string) {
  const oddsService = OddsService.getInstance();
  
  // Get odds with automatic caching and fallback
  const odds = await oddsService.fetchOdds(gameId);
  
  console.log(`Found ${odds.length} odds snapshots for game ${gameId}`);
  
  // Group by market type
  const totalOdds = odds.filter(o => o.marketType === MarketType.TOTAL);
  const spreadOdds = odds.filter(o => o.marketType === MarketType.SPREAD);
  const moneylineOdds = odds.filter(o => o.marketType === MarketType.MONEYLINE);
  
  console.log('Market breakdown:', {
    totals: totalOdds.length,
    spreads: spreadOdds.length,
    moneylines: moneylineOdds.length
  });
  
  return odds;
}

/**
 * Example: Get consensus total from multiple sportsbooks
 */
export async function getConsensuTotal(gameId: string) {
  const oddsService = OddsService.getInstance();
  
  // Get consensus from all available sportsbooks
  const consensus = await oddsService.getConsensusOdds(gameId, MarketType.TOTAL);
  
  if (consensus) {
    console.log('Consensus Total:', {
      line: consensus.consensus,
      stdDev: consensus.stdDev,
      range: consensus.range
    });
  }
  
  return consensus;
}

/**
 * Example: Find the best spread line
 */
export async function getBestSpread(gameId: string) {
  const oddsService = OddsService.getInstance();
  
  // Find the best available spread
  const bestLines = await oddsService.getBestOdds(gameId, MarketType.SPREAD);
  
  if (bestLines) {
    console.log('Best Spread Lines:', bestLines);
  }
  
  return bestLines;
}

/**
 * Example: Check service health
 */
export async function checkOddsServiceHealth() {
  const oddsService = OddsService.getInstance();
  
  const health = await oddsService.healthCheck();
  
  console.log('Odds Service Health:', {
    healthy: health.healthy,
    availableSources: health.availableFetchers
  });
  
  if (!health.healthy) {
    console.error('No odds sources available!');
  }
  
  return health;
}

/**
 * Example: Monitor API usage (The Odds API returns remaining requests in headers)
 */
export async function monitorAPIUsage(gameId: string) {
  const apiConfig = config.getApiConfig();
  const fetcher = new TheOddsAPIFetcher(apiConfig.theOddsApiKey);
  
  // Fetch odds directly to see API response headers
  const odds = await fetcher.fetchOdds(gameId);
  
  // The fetcher logs remaining requests automatically
  console.log(`Fetched ${odds.length} odds snapshots`);
  
  return odds;
}

// Example usage in your main application:
// 
// const oddsService = initializeOddsService();
// 
// // Fetch odds when a game starts
// const odds = await fetchGameOdds('LAL@GSW');
// 
// // Get consensus before making decisions
// const consensus = await getConsensuTotal('LAL@GSW');
// 
// // Find best lines for a user
// const bestSpread = await getBestSpread('LAL@GSW');
