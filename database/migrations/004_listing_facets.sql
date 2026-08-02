-- =====================================================
-- Y-AXIS Platform · Migration 004 — Industry-standard listing facets
-- psql -d yaxis_proptech -f migrations/004_listing_facets.sql
-- =====================================================

ALTER TABLE projects ADD COLUMN IF NOT EXISTS property_type TEXT;  -- apartment | villa | plot | row_house | penthouse
ALTER TABLE projects ADD COLUMN IF NOT EXISTS lat NUMERIC(9,6);
ALTER TABLE projects ADD COLUMN IF NOT EXISTS lng NUMERIC(9,6);
CREATE INDEX IF NOT EXISTS idx_projects_type ON projects(property_type);

UPDATE projects SET property_type = 'apartment', lat = 13.035800, lng = 77.597000 WHERE slug = 'serene-lakefront-residences';
UPDATE projects SET property_type = 'plot',      lat = 13.243700, lng = 77.713900 WHERE slug = 'axis-park-plots';
UPDATE projects SET property_type = 'apartment', lat = 12.969800, lng = 77.750000 WHERE slug = 'whitefield-worklive-towers';
UPDATE projects SET property_type = 'apartment', lat = 12.901000, lng = 77.785800 WHERE slug = 'sarjapur-green-terraces';
UPDATE projects SET property_type = 'villa',     lat = 13.100700, lng = 77.596300 WHERE slug = 'yelahanka-hillcrest-villas';
UPDATE projects SET property_type = 'apartment', lat = 12.845200, lng = 77.660200 WHERE slug = 'electronic-city-nexus';
