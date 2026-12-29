-- A private schema keeps server-only data outside Supabase's exposed public API.
REVOKE ALL ON SCHEMA structor FROM PUBLIC;
CREATE TABLE structor.owners (id uuid PRIMARY KEY, password_hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX one_local_owner ON structor.owners ((true));
CREATE TABLE structor.sessions (token_hash text PRIMARY KEY, owner_id uuid NOT NULL REFERENCES structor.owners, expires_at timestamptz NOT NULL);
CREATE TABLE structor.projects (id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES structor.owners, name text NOT NULL, current_revision uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX projects_owner ON structor.projects(owner_id);
CREATE TABLE structor.revisions (id uuid PRIMARY KEY, project_id uuid NOT NULL REFERENCES structor.projects, parent_id uuid REFERENCES structor.revisions, design_id uuid, author uuid NOT NULL REFERENCES structor.owners, summary text NOT NULL, snapshot jsonb NOT NULL CHECK(snapshot->>'version'='2'), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(project_id,id));
ALTER TABLE structor.projects ADD CONSTRAINT current_project_revision FOREIGN KEY(id,current_revision) REFERENCES structor.revisions(project_id,id) DEFERRABLE INITIALLY DEFERRED;
CREATE TABLE structor.elements (revision_id uuid NOT NULL REFERENCES structor.revisions, id uuid NOT NULL, design_id uuid NOT NULL, floor_id uuid NOT NULL, type text NOT NULL, record jsonb NOT NULL, PRIMARY KEY(revision_id,id));
CREATE INDEX elements_lookup ON structor.elements(revision_id,design_id,floor_id,type);
CREATE INDEX elements_data ON structor.elements USING gin(record);
CREATE TABLE structor.relationships (revision_id uuid NOT NULL REFERENCES structor.revisions, element_id uuid NOT NULL, target_id uuid NOT NULL, kind text NOT NULL, PRIMARY KEY(revision_id,element_id,target_id,kind), FOREIGN KEY(revision_id,element_id) REFERENCES structor.elements, FOREIGN KEY(revision_id,target_id) REFERENCES structor.elements);
CREATE TABLE structor.proposals (id uuid PRIMARY KEY, project_id uuid NOT NULL REFERENCES structor.projects, base_revision uuid NOT NULL, design_id uuid NOT NULL, status text NOT NULL CHECK(status IN ('ready','accepted','rejected')), intent jsonb NOT NULL, snapshot jsonb NOT NULL, effects jsonb NOT NULL, accepted_revision uuid REFERENCES structor.revisions, created_at timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(project_id,base_revision) REFERENCES structor.revisions(project_id,id));
CREATE TABLE structor.messages (id uuid PRIMARY KEY, project_id uuid NOT NULL REFERENCES structor.projects, revision_id uuid REFERENCES structor.revisions, role text NOT NULL, content jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE structor.jobs (id uuid PRIMARY KEY, project_id uuid NOT NULL REFERENCES structor.projects, base_revision uuid NOT NULL REFERENCES structor.revisions, status text NOT NULL CHECK(status IN ('queued','running','completed','cancelled','failed','interrupted')), progress integer NOT NULL DEFAULT 0, input jsonb NOT NULL, result jsonb, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE structor.assets (id uuid PRIMARY KEY, project_id uuid NOT NULL REFERENCES structor.projects, storage_key text NOT NULL UNIQUE, original_name text NOT NULL, media_type text NOT NULL, size integer NOT NULL, checksum text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE structor.audit (id uuid PRIMARY KEY, project_id uuid NOT NULL REFERENCES structor.projects, owner_id uuid NOT NULL REFERENCES structor.owners, action text NOT NULL, detail jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
-- Requirements, constraints, calculations, issues and sources live in typed immutable snapshots.
-- These projections are rebuilt by the same transaction that inserts a revision.
CREATE TABLE structor.records (revision_id uuid NOT NULL REFERENCES structor.revisions, kind text NOT NULL, id text NOT NULL, record jsonb NOT NULL, PRIMARY KEY(revision_id,kind,id));
REVOKE ALL ON ALL TABLES IN SCHEMA structor FROM PUBLIC;
