-- Keep existing donor assignments. Backfill only when legacy records identify one executive.
DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM information_schema.columns
            WHERE table_schema=current_schema() AND table_name='funding_requests' AND column_name='partnership_owner_id') THEN
  WITH legacy AS (
   SELECT donor_id, partnership_owner_id FROM funding_requests
   UNION ALL
   SELECT donor_id, partnership_owner_id FROM projects WHERE donor_id IS NOT NULL
  ), unambiguous AS (
   SELECT l.donor_id, min(l.partnership_owner_id) AS owner_id
   FROM legacy l JOIN profiles p ON p.user_id=l.partnership_owner_id
   WHERE p.role='PARTNERSHIP_EXEC'
   GROUP BY l.donor_id HAVING count(DISTINCT l.partnership_owner_id)=1
  )
  UPDATE donors d SET account_owner_id=u.owner_id,updated_at=now()
  FROM unambiguous u WHERE d.id=u.donor_id AND d.account_owner_id IS NULL;
 END IF;

 IF EXISTS (SELECT 1 FROM donors d LEFT JOIN profiles p ON p.user_id=d.account_owner_id
            WHERE p.role IS DISTINCT FROM 'PARTNERSHIP_EXEC') THEN
  RAISE EXCEPTION 'Every donor must have an unambiguous Partnerships Executive before this migration can proceed';
 END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_user_role ON profiles(user_id,role);
ALTER TABLE donors ADD COLUMN IF NOT EXISTS account_owner_role text GENERATED ALWAYS AS ('PARTNERSHIP_EXEC'::text) STORED;
ALTER TABLE donors ALTER COLUMN account_owner_id SET NOT NULL;
ALTER TABLE donors DROP CONSTRAINT IF EXISTS donors_owner_fk;
ALTER TABLE donors ADD CONSTRAINT donors_owner_fk
 FOREIGN KEY (account_owner_id,account_owner_role) REFERENCES profiles(user_id,role);
CREATE INDEX IF NOT EXISTS donors_account_owner ON donors(account_owner_id);

ALTER TABLE funding_requests DROP COLUMN IF EXISTS partnership_owner_id;
ALTER TABLE projects DROP COLUMN IF EXISTS partnership_owner_id;
