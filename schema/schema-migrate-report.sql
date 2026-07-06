-- AddDays migration: add full-report snapshot column to scores.
-- Apply: npx wrangler d1 execute adddays_db --remote --file=schema/schema-migrate-report.sql
ALTER TABLE scores ADD COLUMN report TEXT;
