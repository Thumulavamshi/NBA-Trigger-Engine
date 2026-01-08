/**
 * Automated API Test Script
 * Tests all endpoints and reports results
 * 
 * Usage: npx ts-node scripts/test-api.ts
 * 
 * Output: Creates API_test_results.txt with all responses
 */

import * as fs from 'fs';
import * as path from 'path';

const BASE_URL = process.env.API_URL || 'http://localhost:3000';
const OUTPUT_FILE = path.join(process.cwd(), 'API_test_results.txt');

interface TestResult {
  endpoint: string;
  method: string;
  status: number | string;
  success: boolean;
  duration: number;
  response?: any;
  error?: string;
}

const results: TestResult[] = [];

async function testEndpoint(
  method: 'GET' | 'POST',
  endpoint: string,
  body?: any,
  description?: string
): Promise<TestResult> {
  const url = `${BASE_URL}${endpoint}`;
  const start = Date.now();
  
  try {
    const options: RequestInit = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    
    if (body) {
      options.body = JSON.stringify(body);
    }

    const response = await fetch(url, options);
    const duration = Date.now() - start;
    
    let data: any;
    try {
      data = await response.json();
    } catch {
      data = await response.text();
    }

    const result: TestResult = {
      endpoint: `${method} ${endpoint}`,
      method,
      status: response.status,
      success: response.ok,
      duration,
      response: data
    };

    results.push(result);
    
    const statusIcon = response.ok ? '✅' : '❌';
    console.log(`${statusIcon} ${method} ${endpoint} - ${response.status} (${duration}ms)`);
    if (description) console.log(`   ${description}`);
    
    return result;
  } catch (error: any) {
    const duration = Date.now() - start;
    const result: TestResult = {
      endpoint: `${method} ${endpoint}`,
      method,
      status: 'ERROR',
      success: false,
      duration,
      error: error.message
    };
    
    results.push(result);
    console.log(`❌ ${method} ${endpoint} - ERROR: ${error.message}`);
    return result;
  }
}

async function runTests() {
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('🧪 NBA Alerts System - API Test Suite');
  console.log(`📍 Base URL: ${BASE_URL}`);
  console.log('═══════════════════════════════════════════════════════════════\n');

  // ============= HEALTH & BASIC ENDPOINTS =============
  console.log('📋 HEALTH & BASIC ENDPOINTS');
  console.log('─────────────────────────────────────────────────────────────────');
  
  await testEndpoint('GET', '/health', null, 'Server health check');
  await testEndpoint('GET', '/triggers', null, 'List all active triggers');

  // ============= GAME DATA ENDPOINTS =============
  console.log('\n🏀 GAME DATA ENDPOINTS');
  console.log('─────────────────────────────────────────────────────────────────');
  
  await testEndpoint('GET', '/games/live', null, 'List live games today');
  await testEndpoint('GET', '/games/live?includeScheduled=true', null, 'Include scheduled games');
  
  // ============= ODDS ENDPOINTS =============
  console.log('\n💰 ODDS ENDPOINTS');
  console.log('─────────────────────────────────────────────────────────────────');
  
  await testEndpoint('GET', '/odds/games', null, 'List games with odds');

  // ============= GAME STATE ENDPOINTS =============
  console.log('\n📊 GAME STATE ENDPOINTS');
  console.log('─────────────────────────────────────────────────────────────────');
  
  await testEndpoint('GET', '/state/games', null, 'List all game states');

  // ============= TRIGGER METRICS ENDPOINTS =============
  console.log('\n📈 TRIGGER METRICS ENDPOINTS');
  console.log('─────────────────────────────────────────────────────────────────');
  
  await testEndpoint('GET', '/triggers/metrics', null, 'List all trigger metrics');

  // ============= ALERTS ENDPOINTS =============
  console.log('\n🚨 ALERTS ENDPOINTS');
  console.log('─────────────────────────────────────────────────────────────────');
  
  await testEndpoint('GET', '/alerts/recent', null, 'List recent alerts');

  // ============= SCANNER ENDPOINTS =============
  console.log('\n🔍 SCANNER ENDPOINTS');
  console.log('─────────────────────────────────────────────────────────────────');
  
  await testEndpoint('GET', '/scanner/status', null, 'Get scanner status');
  await testEndpoint('GET', '/scanner/games', null, 'Get cached game states');
  await testEndpoint('GET', '/scanner/evaluators', null, 'Get evaluator coverage');

  // ============= SIMULATION ENDPOINTS =============
  console.log('\n🎮 SIMULATION ENDPOINTS');
  console.log('─────────────────────────────────────────────────────────────────');
  
  await testEndpoint('GET', '/simulate/scenarios', null, 'List available scenarios');

  // ============= SCANNER CONTROL (Interactive Tests) =============
  console.log('\n🎛️  SCANNER CONTROL (Start/Stop)');
  console.log('─────────────────────────────────────────────────────────────────');
  
  await testEndpoint('POST', '/scanner/start', null, 'Start the scanner');
  await new Promise(resolve => setTimeout(resolve, 2000)); // Wait 2 seconds
  await testEndpoint('GET', '/scanner/status', null, 'Check scanner is running');
  await testEndpoint('POST', '/scanner/pause', null, 'Pause the scanner');
  await testEndpoint('POST', '/scanner/resume', null, 'Resume the scanner');
  await testEndpoint('POST', '/scanner/stop', null, 'Stop the scanner');

  // ============= SIMULATION TEST =============
  console.log('\n🎬 SIMULATION TEST (Running a scenario)');
  console.log('─────────────────────────────────────────────────────────────────');
  
  const simResult = await testEndpoint(
    'POST', 
    '/simulate/SCORING_RUN_10_0?speed=100', 
    null, 
    'Run scoring run simulation at 100x speed'
  );
  
  if (simResult.success && simResult.response?.result) {
    console.log(`   📊 Triggers detected: ${simResult.response.result.triggersDetected}`);
    console.log(`   📝 Events: ${simResult.response.result.events?.length || 0}`);
  }

  // ============= SUMMARY =============
  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log('📊 TEST SUMMARY');
  console.log('═══════════════════════════════════════════════════════════════');
  
  const passed = results.filter(r => r.success).length;
  const failed = results.filter(r => !r.success).length;
  const totalDuration = results.reduce((sum, r) => sum + r.duration, 0);
  
  console.log(`\n   Total Tests:  ${results.length}`);
  console.log(`   ✅ Passed:     ${passed}`);
  console.log(`   ❌ Failed:     ${failed}`);
  console.log(`   ⏱️  Duration:   ${totalDuration}ms`);
  console.log(`   📈 Success:    ${((passed / results.length) * 100).toFixed(1)}%`);

  if (failed > 0) {
    console.log('\n❌ FAILED TESTS:');
    results.filter(r => !r.success).forEach(r => {
      console.log(`   - ${r.endpoint}: ${r.status} ${r.error || ''}`);
    });
  }

  console.log('\n═══════════════════════════════════════════════════════════════\n');
  
  // Save results to file
  saveResultsToFile();
  
  // Return exit code based on results
  process.exit(failed > 0 ? 1 : 0);
}

/**
 * Save all test results and responses to a file
 */
function saveResultsToFile() {
  const timestamp = new Date().toISOString();
  let output = '';
  
  output += '═══════════════════════════════════════════════════════════════════════════════\n';
  output += '                    NBA Alerts System - API Test Results\n';
  output += '═══════════════════════════════════════════════════════════════════════════════\n';
  output += `Generated: ${timestamp}\n`;
  output += `Base URL: ${BASE_URL}\n`;
  output += '═══════════════════════════════════════════════════════════════════════════════\n\n';

  // Summary
  const passed = results.filter(r => r.success).length;
  const failed = results.filter(r => !r.success).length;
  const totalDuration = results.reduce((sum, r) => sum + r.duration, 0);
  
  output += '📊 SUMMARY\n';
  output += '───────────────────────────────────────────────────────────────────────────────\n';
  output += `Total Tests:  ${results.length}\n`;
  output += `Passed:       ${passed}\n`;
  output += `Failed:       ${failed}\n`;
  output += `Duration:     ${totalDuration}ms\n`;
  output += `Success Rate: ${((passed / results.length) * 100).toFixed(1)}%\n\n`;

  // Detailed results
  output += '═══════════════════════════════════════════════════════════════════════════════\n';
  output += '                           DETAILED RESPONSES\n';
  output += '═══════════════════════════════════════════════════════════════════════════════\n\n';

  for (const result of results) {
    const statusIcon = result.success ? '✅' : '❌';
    output += `${statusIcon} ${result.endpoint}\n`;
    output += '───────────────────────────────────────────────────────────────────────────────\n';
    output += `Status:   ${result.status}\n`;
    output += `Duration: ${result.duration}ms\n`;
    output += `Success:  ${result.success}\n`;
    
    if (result.error) {
      output += `Error:    ${result.error}\n`;
    }
    
    output += '\nResponse:\n';
    output += '```json\n';
    try {
      output += JSON.stringify(result.response, null, 2);
    } catch {
      output += String(result.response);
    }
    output += '\n```\n\n';
    output += '═══════════════════════════════════════════════════════════════════════════════\n\n';
  }

  // Write to file
  fs.writeFileSync(OUTPUT_FILE, output, 'utf8');
  console.log(`📁 Results saved to: ${OUTPUT_FILE}`);
}

// Run the tests
runTests().catch(error => {
  console.error('Test runner failed:', error);
  process.exit(1);
});
