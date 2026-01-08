import dotenv from 'dotenv';
import { EnvironmentConfig } from '../types';

// Load environment variables
dotenv.config();

/**
 * Scanner Configuration
 */
export interface ScannerConfig {
  /** Polling interval in milliseconds */
  pollingIntervalMs: number;
  /** Maximum score history entries to keep per game */
  maxScoreHistorySize: number;
  /** Enable auto-start of scanner on server startup */
  autoStart: boolean;
}

/**
 * Alert Configuration
 */
export interface AlertConfig {
  /** Enabled delivery channels */
  channels: string[];
  /** Webhook URL for custom integrations */
  webhookUrl?: string;
  /** Discord webhook URL */
  discordWebhookUrl?: string;
  /** Slack webhook URL */
  slackWebhookUrl?: string;
  /** Maximum alerts per minute (rate limit) */
  maxAlertsPerMinute: number;
  /** Cooldown period per trigger in seconds */
  triggerCooldownSeconds: number;
}

/**
 * Trigger Evaluation Configuration
 */
export interface TriggerConfig {
  /** Enable scoring run triggers */
  enableScoringRun: boolean;
  /** Enable scoring drought triggers */
  enableScoringDrought: boolean;
  /** Minimum quarter for drought detection */
  droughtMinQuarter: number;
  /** Exclude halftime from drought calculations */
  droughtExcludeHalftime: boolean;
}

/**
 * Extended Environment Configuration
 */
export interface ExtendedConfig extends EnvironmentConfig {
  scanner: ScannerConfig;
  alerts: AlertConfig;
  triggers: TriggerConfig;
  environment: 'development' | 'staging' | 'production';
}

/**
 * Configuration validation result
 */
export interface ConfigValidation {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Configuration loader for the application
 * Loads and validates environment variables
 */
export class Config {
  private static instance: Config;
  private config: ExtendedConfig;
  private validationResult: ConfigValidation;

  private constructor() {
    this.config = this.loadConfig();
    this.validationResult = this.validateConfig();
    
    if (!this.validationResult.valid) {
      console.error('Configuration validation failed:');
      this.validationResult.errors.forEach(err => console.error(`  ❌ ${err}`));
      
      // In production, fail fast on critical errors
      if (this.config.environment === 'production') {
        throw new Error('Invalid configuration for production environment');
      }
    }
    
    // Log warnings
    this.validationResult.warnings.forEach(warn => {
      console.warn(`  ⚠️ ${warn}`);
    });
  }

  public static getInstance(): Config {
    if (!Config.instance) {
      Config.instance = new Config();
    }
    return Config.instance;
  }

  private loadConfig(): ExtendedConfig {
    const environment = (process.env.NODE_ENV || 'development') as 'development' | 'staging' | 'production';
    
    return {
      database: {
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '5432', 10),
        database: process.env.DB_NAME || 'nba_triggers',
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || ''
      },
      redis: {
        url: process.env.UPSTASH_REDIS_REST_URL || '',
        token: process.env.UPSTASH_REDIS_REST_TOKEN || ''
      },
      api: {
        nbaApiKey: process.env.NBA_API_KEY || '',
        ballDontLieApiKey: process.env.BALLDONTLIE_API_KEY || '',
        theOddsApiKey: process.env.THE_ODDS_API_KEY || '',
        pollingIntervalMs: parseInt(process.env.POLLING_INTERVAL_MS || '10000', 10)
      },
      logging: {
        level: (process.env.LOG_LEVEL as any) || 'info'
      },
      scanner: {
        pollingIntervalMs: parseInt(process.env.POLLING_INTERVAL_MS || '10000', 10),
        maxScoreHistorySize: parseInt(process.env.MAX_SCORE_HISTORY_SIZE || '200', 10),
        autoStart: process.env.SCANNER_AUTO_START === 'true'
      },
      alerts: {
        channels: (process.env.ALERT_CHANNELS || 'console').split(',').map(s => s.trim()),
        webhookUrl: process.env.ALERT_WEBHOOK_URL,
        discordWebhookUrl: process.env.DISCORD_WEBHOOK_URL,
        slackWebhookUrl: process.env.SLACK_WEBHOOK_URL,
        maxAlertsPerMinute: parseInt(process.env.MAX_ALERTS_PER_MINUTE || '20', 10),
        triggerCooldownSeconds: parseInt(process.env.TRIGGER_COOLDOWN_SECONDS || '300', 10)
      },
      triggers: {
        enableScoringRun: process.env.ENABLE_SCORING_RUN !== 'false',
        enableScoringDrought: process.env.ENABLE_SCORING_DROUGHT !== 'false',
        droughtMinQuarter: parseInt(process.env.DROUGHT_MIN_QUARTER || '1', 10),
        droughtExcludeHalftime: process.env.DROUGHT_EXCLUDE_HALFTIME !== 'false'
      },
      environment
    };
  }

  private validateConfig(): ConfigValidation {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Required environment variables
    if (!process.env.DATABASE_URL) {
      errors.push('DATABASE_URL is required');
    }

    // API keys validation
    if (!this.config.api.ballDontLieApiKey) {
      warnings.push('BALLDONTLIE_API_KEY not set - game data fetching may be limited');
    }

    if (!this.config.api.theOddsApiKey) {
      warnings.push('THE_ODDS_API_KEY not set - odds data will not be available');
    }

    // Polling interval validation
    if (this.config.scanner.pollingIntervalMs < 5000) {
      warnings.push('POLLING_INTERVAL_MS is less than 5000ms - this may cause rate limiting');
    }

    if (this.config.scanner.pollingIntervalMs > 60000) {
      warnings.push('POLLING_INTERVAL_MS is greater than 60s - triggers may fire late');
    }

    // Rate limit validation
    if (this.config.alerts.maxAlertsPerMinute > 100) {
      warnings.push('MAX_ALERTS_PER_MINUTE is very high - may cause spam');
    }

    // Alert channel validation
    const validChannels = ['console', 'webhook', 'discord', 'slack'];
    for (const channel of this.config.alerts.channels) {
      if (!validChannels.includes(channel)) {
        warnings.push(`Unknown alert channel: ${channel}`);
      }
    }

    // Webhook URL validation
    if (this.config.alerts.channels.includes('webhook') && !this.config.alerts.webhookUrl) {
      errors.push('ALERT_WEBHOOK_URL required when webhook channel is enabled');
    }

    if (this.config.alerts.channels.includes('discord') && !this.config.alerts.discordWebhookUrl) {
      errors.push('DISCORD_WEBHOOK_URL required when discord channel is enabled');
    }

    if (this.config.alerts.channels.includes('slack') && !this.config.alerts.slackWebhookUrl) {
      errors.push('SLACK_WEBHOOK_URL required when slack channel is enabled');
    }

    // Production-specific validations
    if (this.config.environment === 'production') {
      if (this.config.logging.level === 'debug') {
        warnings.push('Debug logging enabled in production - may impact performance');
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings
    };
  }

  public getConfig(): ExtendedConfig {
    return this.config;
  }

  public getDatabaseConfig() {
    return this.config.database;
  }

  public getRedisConfig() {
    return this.config.redis;
  }

  public getApiConfig() {
    return this.config.api;
  }

  public getLoggingConfig() {
    return this.config.logging;
  }

  public getScannerConfig(): ScannerConfig {
    return this.config.scanner;
  }

  public getAlertConfig(): AlertConfig {
    return this.config.alerts;
  }

  public getTriggerConfig(): TriggerConfig {
    return this.config.triggers;
  }

  public getEnvironment(): string {
    return this.config.environment;
  }

  public getValidationResult(): ConfigValidation {
    return this.validationResult;
  }

  public isProduction(): boolean {
    return this.config.environment === 'production';
  }

  public isDevelopment(): boolean {
    return this.config.environment === 'development';
  }
}

export default Config.getInstance();
