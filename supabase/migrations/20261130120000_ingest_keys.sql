-- Per-user import keys for ingest-sms.
--
-- Until now the only key was the SMS_INGEST_SECRET function secret, tied to one
-- user (SMS_INGEST_USER_ID). Each user can now make their own key in Settings,
-- one per import channel ('gmail' for the Gmail script, 'shortcut' for the
-- iPhone Shortcut). Only a SHA-256 hash is stored: the key itself is shown once,
-- baked into the script the user copies. Making a new key for a channel
-- replaces the old one, which stops working at once.

CREATE TABLE public.ingest_keys (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  channel      TEXT NOT NULL CHECK (channel IN ('gmail', 'shortcut')),
  key_hash     TEXT NOT NULL UNIQUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ,
  UNIQUE (user_id, channel)
);

ALTER TABLE public.ingest_keys ENABLE ROW LEVEL SECURITY;

-- Users see (and can revoke) their own keys; only create_ingest_key() makes them
CREATE POLICY "Users can view their own ingest keys"
  ON public.ingest_keys FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their own ingest keys"
  ON public.ingest_keys FOR DELETE USING (auth.uid() = user_id);

-- Makes (or replaces) the caller's key for one channel and returns it, once.
CREATE OR REPLACE FUNCTION public.create_ingest_key(p_channel TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_key  TEXT;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF p_channel NOT IN ('gmail', 'shortcut') THEN RAISE EXCEPTION 'Unknown channel'; END IF;

  -- 244 random bits from two v4 UUIDs
  v_key := 'nsk_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');

  INSERT INTO public.ingest_keys (user_id, channel, key_hash)
  VALUES (v_user, p_channel, encode(sha256(convert_to(v_key, 'UTF8')), 'hex'))
  ON CONFLICT (user_id, channel) DO UPDATE
    SET key_hash = EXCLUDED.key_hash, created_at = now(), last_used_at = NULL;

  RETURN v_key;
END;
$$;

REVOKE ALL ON FUNCTION public.create_ingest_key(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_ingest_key(TEXT) TO authenticated;
