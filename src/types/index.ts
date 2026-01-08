/**
 * Type Definitions for the NBA Trigger System
 * Common types used across the application
 */

/**
 * Team identifier - can be name or abbreviation
 */
export type TeamId = string;

/**
 * Timestamp in ISO 8601 format
 */
export type Timestamp = string;

/**
 * Configuration for environment variables
 */
export interface EnvironmentConfig {
  database: DatabaseConfig;
  redis: RedisConfig;
  api: ApiConfig;
  logging: LoggingConfig;
}

export interface DatabaseConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
}

export interface RedisConfig {
  url: string;
  token: string;
}

export interface ApiConfig {
  nbaApiKey: string;
  ballDontLieApiKey?: string;
  theOddsApiKey: string;
  pollingIntervalMs: number;
}

export interface LoggingConfig {
  level: 'debug' | 'info' | 'warning' | 'error';
}

/**
 * Service response wrapper
 */
export interface ServiceResponse<T> {
  success: boolean;
  data?: T;
  error?: ServiceError;
}

export interface ServiceError {
  code: string;
  message: string;
  details?: any;
}

/**
 * Pagination parameters
 */
export interface PaginationParams {
  page: number;
  limit: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
}
