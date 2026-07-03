CREATE TABLE IF NOT EXISTS public.association_autofirma_bridge (
  id text PRIMARY KEY,
  payload text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_association_autofirma_bridge_expires_at
  ON public.association_autofirma_bridge (expires_at);

ALTER TABLE public.association_autofirma_bridge ENABLE ROW LEVEL SECURITY;
