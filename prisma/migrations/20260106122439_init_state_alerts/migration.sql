-- CreateTable
CREATE TABLE "TriggerDefinition" (
    "trigger_id" TEXT NOT NULL,
    "sport" TEXT NOT NULL,
    "trigger_name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "condition_type" TEXT NOT NULL,
    "parameters" JSONB NOT NULL,
    "outcome_type" TEXT NOT NULL,
    "is_repeatable" BOOLEAN NOT NULL,
    "is_active" BOOLEAN NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TriggerDefinition_pkey" PRIMARY KEY ("trigger_id")
);

-- CreateTable
CREATE TABLE "GameState" (
    "game_id" TEXT NOT NULL,
    "home_team" TEXT NOT NULL,
    "away_team" TEXT NOT NULL,
    "current_quarter" INTEGER NOT NULL,
    "game_clock_seconds" INTEGER NOT NULL,
    "home_score" INTEGER NOT NULL,
    "away_score" INTEGER NOT NULL,
    "game_status" TEXT NOT NULL,
    "scheduled_start_time" TIMESTAMP(3) NOT NULL,
    "actual_start_time" TIMESTAMP(3),
    "last_updated" TIMESTAMP(3) NOT NULL,
    "score_history" JSONB,
    "rolling_windows" JSONB,
    "triggers_fired" JSONB,
    "last_evaluation_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GameState_pkey" PRIMARY KEY ("game_id")
);

-- CreateTable
CREATE TABLE "TriggerEvaluationResult" (
    "id" TEXT NOT NULL,
    "trigger_id" TEXT NOT NULL,
    "game_id" TEXT NOT NULL,
    "timestamp_fired" TIMESTAMP(3) NOT NULL,
    "condition_snapshot" JSONB NOT NULL,
    "historical_metrics" JSONB,
    "trigger_parameters" JSONB NOT NULL,
    "is_processed" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,

    CONSTRAINT "TriggerEvaluationResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OddsSnapshot" (
    "snapshot_id" TEXT NOT NULL,
    "game_id" TEXT NOT NULL,
    "sportsbook_name" TEXT NOT NULL,
    "market_type" TEXT NOT NULL,
    "line_value" DOUBLE PRECISION NOT NULL,
    "odds_over" DOUBLE PRECISION,
    "odds_under" DOUBLE PRECISION,
    "team" TEXT,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "is_live" BOOLEAN NOT NULL,
    "metadata" JSONB,

    CONSTRAINT "OddsSnapshot_pkey" PRIMARY KEY ("snapshot_id")
);

-- CreateTable
CREATE TABLE "TriggerHistoricalMetric" (
    "id" SERIAL NOT NULL,
    "trigger_id" TEXT NOT NULL,
    "hit_rate_overall" DOUBLE PRECISION,
    "hit_rate_recent" DOUBLE PRECISION,
    "average_delta_vs_pregame" DOUBLE PRECISION,
    "last_occurrence_game_id" TEXT,
    "last_occurred_at" TIMESTAMP(3),
    "sample_size" INTEGER,
    "data" JSONB,

    CONSTRAINT "TriggerHistoricalMetric_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Alert" (
    "id" TEXT NOT NULL,
    "trigger_evaluation_result_id" TEXT NOT NULL,
    "trigger_id" TEXT NOT NULL,
    "game_id" TEXT NOT NULL,
    "alert_payload" JSONB NOT NULL,
    "emitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "delivery_channel" TEXT NOT NULL,
    "status" TEXT NOT NULL,

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TriggerEvaluationResult_trigger_id_idx" ON "TriggerEvaluationResult"("trigger_id");

-- CreateIndex
CREATE INDEX "TriggerEvaluationResult_game_id_idx" ON "TriggerEvaluationResult"("game_id");

-- CreateIndex
CREATE INDEX "TriggerEvaluationResult_timestamp_fired_idx" ON "TriggerEvaluationResult"("timestamp_fired");

-- CreateIndex
CREATE INDEX "OddsSnapshot_game_id_idx" ON "OddsSnapshot"("game_id");

-- CreateIndex
CREATE INDEX "OddsSnapshot_market_type_idx" ON "OddsSnapshot"("market_type");

-- CreateIndex
CREATE INDEX "OddsSnapshot_timestamp_idx" ON "OddsSnapshot"("timestamp");

-- CreateIndex
CREATE INDEX "TriggerHistoricalMetric_trigger_id_idx" ON "TriggerHistoricalMetric"("trigger_id");

-- CreateIndex
CREATE UNIQUE INDEX "TriggerHistoricalMetric_trigger_id_key" ON "TriggerHistoricalMetric"("trigger_id");

-- CreateIndex
CREATE INDEX "Alert_game_id_idx" ON "Alert"("game_id");

-- CreateIndex
CREATE INDEX "Alert_trigger_id_idx" ON "Alert"("trigger_id");

-- CreateIndex
CREATE INDEX "Alert_emitted_at_idx" ON "Alert"("emitted_at");

-- AddForeignKey
ALTER TABLE "TriggerEvaluationResult" ADD CONSTRAINT "TriggerEvaluationResult_trigger_id_fkey" FOREIGN KEY ("trigger_id") REFERENCES "TriggerDefinition"("trigger_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TriggerEvaluationResult" ADD CONSTRAINT "TriggerEvaluationResult_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "GameState"("game_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OddsSnapshot" ADD CONSTRAINT "OddsSnapshot_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "GameState"("game_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TriggerHistoricalMetric" ADD CONSTRAINT "TriggerHistoricalMetric_trigger_id_fkey" FOREIGN KEY ("trigger_id") REFERENCES "TriggerDefinition"("trigger_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_trigger_evaluation_result_id_fkey" FOREIGN KEY ("trigger_evaluation_result_id") REFERENCES "TriggerEvaluationResult"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_trigger_id_fkey" FOREIGN KEY ("trigger_id") REFERENCES "TriggerDefinition"("trigger_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "GameState"("game_id") ON DELETE RESTRICT ON UPDATE CASCADE;
