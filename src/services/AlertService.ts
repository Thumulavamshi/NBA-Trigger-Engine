import prisma from '../config/prisma';
import { logger } from '../utils/logger';

export interface AlertPayload {
  triggerId: string;
  gameId: string;
  teams: { home: string; away: string };
  gameTime: { quarter: number; gameClockSeconds: number };
  triggerDetails: Record<string, any>;
  oddsSnapshot?: Record<string, any>;
  pregameLine?: Record<string, any>;
  historicalMetrics?: Record<string, any>;
  [key: string]: any;
}

export interface CreateAlertInput {
  triggerEvaluationResultId: string;
  triggerId: string;
  gameId: string;
  payload: AlertPayload;
  deliveryChannel?: string;
  status?: string;
}

export type DeliveryChannel = 'console' | 'webhook' | 'discord' | 'slack';

export interface WebhookConfig {
  url: string;
  headers?: Record<string, string>;
}

export interface AlertServiceConfig {
  /** Enabled delivery channels */
  channels: DeliveryChannel[];
  /** Webhook configuration */
  webhook?: WebhookConfig;
  /** Discord webhook URL */
  discordWebhook?: string;
  /** Slack webhook URL */
  slackWebhook?: string;
  /** Rate limit: max alerts per minute */
  maxAlertsPerMinute?: number;
  /** Cooldown period per trigger in seconds */
  triggerCooldownSeconds?: number;
}

/**
 * Alert Service
 * Handles alert creation, delivery, and rate limiting
 */
export class AlertService {
  private config: AlertServiceConfig;
  private alertCounts: Map<string, number[]> = new Map(); // triggerId -> timestamps
  private lastAlertTimestamps: Map<string, Date> = new Map(); // triggerId -> last alert time

  constructor(config?: Partial<AlertServiceConfig>) {
    this.config = {
      channels: config?.channels || ['console'],
      webhook: config?.webhook,
      discordWebhook: config?.discordWebhook || process.env.DISCORD_WEBHOOK_URL,
      slackWebhook: config?.slackWebhook || process.env.SLACK_WEBHOOK_URL,
      maxAlertsPerMinute: config?.maxAlertsPerMinute || 20,
      triggerCooldownSeconds: config?.triggerCooldownSeconds || 300 // 5 minutes default
    };
  }

  /**
   * Create and send an alert
   */
  async createAlert(input: CreateAlertInput) {
    // Check rate limits
    if (!this.checkRateLimits(input.triggerId)) {
      logger.warning('Alert rate limited', { triggerId: input.triggerId, gameId: input.gameId });
      return null;
    }

    // Create alert in database
    const alert = await prisma.alert.create({
      data: {
        triggerEvaluationResultId: input.triggerEvaluationResultId,
        triggerId: input.triggerId,
        gameId: input.gameId,
        alertPayload: input.payload,
        deliveryChannel: input.deliveryChannel ?? this.config.channels.join(','),
        status: 'pending'
      }
    });

    // Deliver alert through configured channels
    const deliveryResults = await this.deliverAlert(alert.id, input.payload);

    // Update alert status based on delivery results
    const allSuccessful = deliveryResults.every(r => r.success);
    await prisma.alert.update({
      where: { id: alert.id },
      data: { 
        status: allSuccessful ? 'delivered' : 'partial_failure'
      }
    });

    // Record alert for rate limiting
    this.recordAlert(input.triggerId);

    return alert;
  }

  /**
   * Deliver alert through all configured channels
   */
  private async deliverAlert(
    alertId: string, 
    payload: AlertPayload
  ): Promise<Array<{ channel: string; success: boolean; error?: string }>> {
    const results: Array<{ channel: string; success: boolean; error?: string }> = [];

    for (const channel of this.config.channels) {
      try {
        switch (channel) {
          case 'console':
            this.deliverToConsole(payload);
            results.push({ channel, success: true });
            break;
          
          case 'webhook':
            if (this.config.webhook) {
              await this.deliverToWebhook(payload, this.config.webhook);
              results.push({ channel, success: true });
            }
            break;
          
          case 'discord':
            if (this.config.discordWebhook) {
              await this.deliverToDiscord(payload, this.config.discordWebhook);
              results.push({ channel, success: true });
            }
            break;
          
          case 'slack':
            if (this.config.slackWebhook) {
              await this.deliverToSlack(payload, this.config.slackWebhook);
              results.push({ channel, success: true });
            }
            break;
        }
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Unknown error';
        logger.error(`Failed to deliver alert to ${channel}`, { error: errorMsg, alertId });
        results.push({ channel, success: false, error: errorMsg });
      }
    }

    return results;
  }

  /**
   * Deliver alert to console (logging)
   */
  private deliverToConsole(payload: AlertPayload): void {
    const { teams, gameTime, triggerDetails } = payload;
    const quarterStr = gameTime.quarter <= 4 ? `Q${gameTime.quarter}` : `OT${gameTime.quarter - 4}`;
    const clockMinutes = Math.floor(gameTime.gameClockSeconds / 60);
    const clockSeconds = gameTime.gameClockSeconds % 60;
    const clockStr = `${clockMinutes}:${clockSeconds.toString().padStart(2, '0')}`;

    logger.info('═══════════════════════════════════════════════');
    logger.info(`🚨 TRIGGER ALERT: ${triggerDetails.triggerName}`);
    logger.info(`   Game: ${teams.away} @ ${teams.home}`);
    logger.info(`   Time: ${quarterStr} ${clockStr}`);
    logger.info(`   ${triggerDetails.description}`);
    if (payload.historicalMetrics) {
      const metrics = payload.historicalMetrics;
      logger.info(`   Hit Rate: ${metrics.hitRateOverall ? (metrics.hitRateOverall * 100).toFixed(1) + '%' : 'N/A'}`);
    }
    logger.info('═══════════════════════════════════════════════');
  }

  /**
   * Deliver alert to a webhook URL
   */
  private async deliverToWebhook(payload: AlertPayload, config: WebhookConfig): Promise<void> {
    const response = await fetch(config.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...config.headers
      },
      body: JSON.stringify({
        type: 'nba_trigger_alert',
        timestamp: new Date().toISOString(),
        payload
      })
    });

    if (!response.ok) {
      throw new Error(`Webhook delivery failed: ${response.status} ${response.statusText}`);
    }

    logger.info('Alert delivered to webhook', { url: config.url });
  }

  /**
   * Deliver alert to Discord webhook
   */
  private async deliverToDiscord(payload: AlertPayload, webhookUrl: string): Promise<void> {
    const { teams, gameTime, triggerDetails } = payload;
    const quarterStr = gameTime.quarter <= 4 ? `Q${gameTime.quarter}` : `OT${gameTime.quarter - 4}`;
    const clockMinutes = Math.floor(gameTime.gameClockSeconds / 60);
    const clockSeconds = gameTime.gameClockSeconds % 60;
    const clockStr = `${clockMinutes}:${clockSeconds.toString().padStart(2, '0')}`;

    const embed = {
      title: `🚨 ${triggerDetails.triggerName}`,
      color: 0xff6b6b, // Red color
      fields: [
        { name: 'Game', value: `${teams.away} @ ${teams.home}`, inline: true },
        { name: 'Time', value: `${quarterStr} ${clockStr}`, inline: true },
        { name: 'Details', value: triggerDetails.description || 'Trigger condition met', inline: false }
      ],
      timestamp: new Date().toISOString()
    };

    if (payload.historicalMetrics?.hitRateOverall) {
      embed.fields.push({
        name: 'Historical Hit Rate',
        value: `${(payload.historicalMetrics.hitRateOverall * 100).toFixed(1)}%`,
        inline: true
      });
    }

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ embeds: [embed] })
    });

    if (!response.ok) {
      throw new Error(`Discord delivery failed: ${response.status}`);
    }

    logger.info('Alert delivered to Discord');
  }

  /**
   * Deliver alert to Slack webhook
   */
  private async deliverToSlack(payload: AlertPayload, webhookUrl: string): Promise<void> {
    const { teams, gameTime, triggerDetails } = payload;
    const quarterStr = gameTime.quarter <= 4 ? `Q${gameTime.quarter}` : `OT${gameTime.quarter - 4}`;
    const clockMinutes = Math.floor(gameTime.gameClockSeconds / 60);
    const clockSeconds = gameTime.gameClockSeconds % 60;
    const clockStr = `${clockMinutes}:${clockSeconds.toString().padStart(2, '0')}`;

    const message = {
      text: `🚨 *${triggerDetails.triggerName}*`,
      blocks: [
        {
          type: 'header',
          text: { type: 'plain_text', text: `🚨 ${triggerDetails.triggerName}` }
        },
        {
          type: 'section',
          fields: [
            { type: 'mrkdwn', text: `*Game:*\n${teams.away} @ ${teams.home}` },
            { type: 'mrkdwn', text: `*Time:*\n${quarterStr} ${clockStr}` }
          ]
        },
        {
          type: 'section',
          text: { type: 'mrkdwn', text: `*Details:* ${triggerDetails.description}` }
        }
      ]
    };

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(message)
    });

    if (!response.ok) {
      throw new Error(`Slack delivery failed: ${response.status}`);
    }

    logger.info('Alert delivered to Slack');
  }

  /**
   * Check if alert passes rate limits
   */
  private checkRateLimits(triggerId: string): boolean {
    const now = new Date();

    // Check trigger cooldown
    const lastAlert = this.lastAlertTimestamps.get(triggerId);
    if (lastAlert) {
      const secondsSinceLastAlert = (now.getTime() - lastAlert.getTime()) / 1000;
      if (secondsSinceLastAlert < this.config.triggerCooldownSeconds!) {
        return false;
      }
    }

    // Check global rate limit
    const oneMinuteAgo = now.getTime() - 60000;
    let totalAlerts = 0;
    
    for (const [, timestamps] of this.alertCounts) {
      const recentCount = timestamps.filter(t => t > oneMinuteAgo).length;
      totalAlerts += recentCount;
    }

    if (totalAlerts >= this.config.maxAlertsPerMinute!) {
      return false;
    }

    return true;
  }

  /**
   * Record an alert for rate limiting
   */
  private recordAlert(triggerId: string): void {
    const now = Date.now();
    
    // Record in alert counts
    if (!this.alertCounts.has(triggerId)) {
      this.alertCounts.set(triggerId, []);
    }
    this.alertCounts.get(triggerId)!.push(now);

    // Clean old entries (older than 1 minute)
    const oneMinuteAgo = now - 60000;
    for (const [id, timestamps] of this.alertCounts) {
      this.alertCounts.set(id, timestamps.filter(t => t > oneMinuteAgo));
    }

    // Record last alert timestamp
    this.lastAlertTimestamps.set(triggerId, new Date());
  }

  /**
   * Check for duplicate alerts
   */
  async isDuplicateAlert(triggerId: string, gameId: string, windowMinutes: number = 5): Promise<boolean> {
    const windowStart = new Date(Date.now() - windowMinutes * 60 * 1000);
    
    const existingAlert = await prisma.alert.findFirst({
      where: {
        triggerId,
        gameId,
        emittedAt: { gte: windowStart }
      }
    });

    return !!existingAlert;
  }

  /**
   * List alerts for a game
   */
  listAlertsForGame(gameId: string) {
    return prisma.alert.findMany({
      where: { gameId },
      orderBy: { emittedAt: 'desc' }
    });
  }

  /**
   * List recent alerts
   */
  listRecent(limit: number = 50) {
    return prisma.alert.findMany({
      orderBy: { emittedAt: 'desc' },
      take: limit
    });
  }

  /**
   * Update alert status
   */
  async updateStatus(alertId: string, status: string) {
    return prisma.alert.update({
      where: { id: alertId },
      data: { status }
    });
  }

  /**
   * Get alert statistics
   */
  async getStats() {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const [totalAlerts, alertsLastHour, alertsLastDay, pendingAlerts] = await Promise.all([
      prisma.alert.count(),
      prisma.alert.count({ where: { emittedAt: { gte: oneHourAgo } } }),
      prisma.alert.count({ where: { emittedAt: { gte: oneDayAgo } } }),
      prisma.alert.count({ where: { status: 'pending' } })
    ]);

    return {
      totalAlerts,
      alertsLastHour,
      alertsLastDay,
      pendingAlerts
    };
  }
}

export const alertService = new AlertService();