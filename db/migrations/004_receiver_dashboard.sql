CREATE TABLE IF NOT EXISTS receiver_organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 150),
  organization_type text NOT NULL CHECK (organization_type IN ('COMPANY','INSTITUTION','NONPROFIT','OTHER')),
  location text,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS receiver_organizations_name_unique ON receiver_organizations(lower(trim(name)));

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS receiver_id uuid REFERENCES receiver_organizations(id);
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_role_check CHECK (
  role IN ('PARTNERSHIP_MANAGER','PARTNERSHIP_EXEC','OPERATIONS_MANAGER','TEAM_LEAD','FIELD_WORKER','DONOR','RECEIVER')
);
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_receiver_role_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_receiver_role_check CHECK ((role='RECEIVER')=(receiver_id IS NOT NULL));
CREATE INDEX IF NOT EXISTS profiles_receiver ON profiles(receiver_id);

ALTER TABLE projects ADD COLUMN IF NOT EXISTS receiver_id uuid REFERENCES receiver_organizations(id);
CREATE INDEX IF NOT EXISTS projects_receiver_status ON projects(receiver_id,status);

CREATE TABLE IF NOT EXISTS project_delivery_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id),
  entry_on date NOT NULL,
  description text NOT NULL CHECK (length(trim(description)) BETWEEN 2 AND 500),
  spent_inr numeric(14,2) NOT NULL DEFAULT 0 CHECK (spent_inr>=0),
  work_minutes integer NOT NULL DEFAULT 0 CHECK (work_minutes>=0),
  recorded_by text NOT NULL REFERENCES profiles(user_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  voided_at timestamptz,
  voided_by text REFERENCES profiles(user_id),
  void_reason text,
  CHECK (spent_inr>0 OR work_minutes>0),
  CHECK ((voided_at IS NULL AND voided_by IS NULL AND void_reason IS NULL)
    OR (voided_at IS NOT NULL AND voided_by IS NOT NULL AND nullif(trim(void_reason),'') IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS project_delivery_entries_date ON project_delivery_entries(project_id,entry_on DESC,id);

DROP TRIGGER IF EXISTS portal_audit ON receiver_organizations;
CREATE TRIGGER portal_audit AFTER INSERT OR UPDATE ON receiver_organizations
  FOR EACH ROW EXECUTE FUNCTION audit_portal_change();
DROP TRIGGER IF EXISTS portal_audit ON project_delivery_entries;
CREATE TRIGGER portal_audit AFTER INSERT OR UPDATE ON project_delivery_entries
  FOR EACH ROW EXECUTE FUNCTION audit_portal_change();
