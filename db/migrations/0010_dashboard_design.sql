ALTER TABLE widgets ADD COLUMN IF NOT EXISTS appearance jsonb;
ALTER TABLE widgets ADD COLUMN IF NOT EXISTS grid_cell jsonb;
ALTER TABLE dashboards ADD COLUMN IF NOT EXISTS background jsonb;
