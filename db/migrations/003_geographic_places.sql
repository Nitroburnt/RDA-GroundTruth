CREATE TABLE IF NOT EXISTS geographic_places (
  id integer PRIMARY KEY,
  name text NOT NULL,
  search_text text NOT NULL,
  country_code text NOT NULL,
  country text NOT NULL,
  region text,
  district text,
  feature text NOT NULL,
  population bigint NOT NULL DEFAULT 0,
  document tsvector GENERATED ALWAYS AS (to_tsvector('simple', search_text)) STORED
);

CREATE INDEX IF NOT EXISTS geographic_places_document ON geographic_places USING gin (document);

ALTER TABLE funding_requests ADD COLUMN IF NOT EXISTS preferred_place_id integer REFERENCES geographic_places(id);
ALTER TABLE funding_requests ADD COLUMN IF NOT EXISTS preferred_place_label text;

CREATE OR REPLACE FUNCTION funding_place_matches(
  preferred text, place_id integer, site text, district text, region text, from_assessment boolean
) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT CASE
    WHEN preferred IS NULL THEN true
    WHEN place_id IS NULL THEN
      coalesce(lower(preferred) IN (lower(site), lower(district), lower(region)), false)
    ELSE EXISTS (
      SELECT 1 FROM geographic_places g WHERE g.id=place_id
        AND CASE
          WHEN g.feature='A.PCLI' THEN g.country_code='IN' OR $6
          WHEN g.feature='A.ADM1' THEN lower(g.name)=lower($5)
          ELSE lower(g.name) IN (lower($3),lower($4))
            AND (g.region IS NULL OR lower(g.region)=lower($5) OR
              (nullif($5,'') IS NULL AND g.country_code='IN'
                AND g.feature LIKE 'P.%' AND g.population>=100000))
        END
        AND (g.country_code='IN' OR $6)
    )
  END;
$$;
