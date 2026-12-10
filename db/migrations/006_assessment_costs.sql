ALTER TABLE assessments
  ADD COLUMN IF NOT EXISTS requested_by text REFERENCES profiles(user_id),
  ADD COLUMN IF NOT EXISTS cost_inr numeric(14,2),
  ADD COLUMN IF NOT EXISTS cost_reason text,
  ADD COLUMN IF NOT EXISTS cost_requested_by text REFERENCES profiles(user_id),
  ADD COLUMN IF NOT EXISTS cost_requested_at timestamptz,
  ADD COLUMN IF NOT EXISTS cost_allocated_by text REFERENCES profiles(user_id),
  ADD COLUMN IF NOT EXISTS cost_allocated_at timestamptz;

DO $$
BEGIN
  ALTER TABLE assessments ADD CONSTRAINT assessment_cost_state CHECK (
    ((cost_inr IS NULL AND cost_reason IS NULL AND cost_requested_by IS NULL AND cost_requested_at IS NULL) OR
     (cost_inr IS NOT NULL AND cost_inr > 0 AND cost_reason IS NOT NULL AND length(trim(cost_reason)) BETWEEN 1 AND 500
      AND cost_requested_by IS NOT NULL AND cost_requested_at IS NOT NULL))
    AND ((cost_allocated_by IS NULL AND cost_allocated_at IS NULL) OR
         (cost_allocated_by IS NOT NULL AND cost_allocated_at IS NOT NULL AND cost_inr IS NOT NULL))
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
