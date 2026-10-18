-- Private document storage.
--
-- Until now a document was only a pasted link (file_url) to wherever the
-- file happened to be hosted — typically a Google Drive / Dropbox share
-- that anyone holding the link could open, forever. Documents are now
-- uploaded into private storage (a private S3/R2 bucket, or a local
-- directory that is never served statically) and opened only through
-- short-lived signed links issued to the unit's owner or to staff.
-- file_url stays for legacy rows and for staff-added public references
-- (e.g. an approval published on a government site).

ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS storage_key text,
  ADD COLUMN IF NOT EXISTS file_name text,
  ADD COLUMN IF NOT EXISTS mime_type text,
  ADD COLUMN IF NOT EXISTS size_bytes integer,
  ADD COLUMN IF NOT EXISTS sha256 text,
  ADD COLUMN IF NOT EXISTS uploaded_by uuid REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE documents DROP CONSTRAINT IF EXISTS documents_has_source_check;
ALTER TABLE documents ADD CONSTRAINT documents_has_source_check
  CHECK (storage_key IS NOT NULL OR file_url IS NOT NULL);

-- Every time someone opens a stored document: who, when, from where.
-- Identity documents warrant an answer to "who has looked at my passport?"
CREATE TABLE IF NOT EXISTS document_access_log (
  id          uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  user_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  role        text,
  ip          text,
  accessed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_document_access_doc ON document_access_log (document_id, accessed_at DESC);
