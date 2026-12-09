CREATE OR REPLACE VIEW verified_tasks AS
SELECT t.*, COALESCE(u.claimed_pct, 0) AS verified_pct, u.id AS approved_update_id,
       (SELECT min(created_at) FROM progress_updates w WHERE w.task_id=t.id AND w.review_status='PENDING') AS pending_since
FROM tasks t LEFT JOIN LATERAL (
 SELECT id, claimed_pct FROM progress_updates WHERE task_id=t.id AND review_status='APPROVED'
 ORDER BY reviewed_at DESC, id DESC LIMIT 1
) u ON true;

CREATE OR REPLACE VIEW verified_milestones AS
SELECT m.*, COALESCE(avg(t.verified_pct),0) AS verified_pct, count(t.id)::int AS task_count
FROM milestones m LEFT JOIN verified_tasks t ON t.milestone_id=m.id GROUP BY m.id;

CREATE OR REPLACE FUNCTION prevent_published_report_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status='PUBLISHED' THEN RAISE EXCEPTION 'Published reports are immutable'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION audit_portal_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE actor text := nullif(current_setting('impactbridge.actor',true),'');
BEGIN
 IF actor IS NOT NULL THEN
  INSERT INTO audit_events(actor_id,entity_type,entity_id,action,detail)
  VALUES(actor,TG_TABLE_NAME,NEW.id,TG_OP,jsonb_strip_nulls(jsonb_build_object(
   'status',to_jsonb(NEW)->>'status','reviewStatus',to_jsonb(NEW)->>'review_status')));
 END IF;
 RETURN NEW;
END $$;

DO $$
DECLARE table_name text;
BEGIN
 FOREACH table_name IN ARRAY ARRAY['donors','funding_requests','assessments','projects','proposals','milestones','tasks','progress_updates','reports'] LOOP
  EXECUTE format('DROP TRIGGER IF EXISTS portal_audit ON %I',table_name);
  EXECUTE format('CREATE TRIGGER portal_audit AFTER INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION audit_portal_change()',table_name);
 END LOOP;
END $$;
CREATE INDEX IF NOT EXISTS audit_entity_created ON audit_events(entity_type,entity_id,created_at DESC);
CREATE INDEX IF NOT EXISTS requests_owner ON funding_requests(partnership_owner_id);
CREATE INDEX IF NOT EXISTS proposals_project ON proposals(project_id);
CREATE INDEX IF NOT EXISTS assessments_lead ON assessments(lead_id);
CREATE INDEX IF NOT EXISTS profiles_supervisor ON profiles(supervisor_id);
CREATE OR REPLACE FUNCTION keep_accepted_proposal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status='ACCEPTED' AND TG_OP='UPDATE' THEN RAISE EXCEPTION 'Accepted proposals are immutable'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS accepted_proposal_immutable ON proposals;
CREATE TRIGGER accepted_proposal_immutable BEFORE UPDATE ON proposals FOR EACH ROW EXECUTE FUNCTION keep_accepted_proposal();
