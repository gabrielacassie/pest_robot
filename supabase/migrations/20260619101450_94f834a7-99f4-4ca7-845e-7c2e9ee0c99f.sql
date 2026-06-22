
ALTER TABLE public.detections
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS accuracy_m DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS device_id TEXT,
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'browser';

CREATE INDEX IF NOT EXISTS detections_geo_idx ON public.detections(user_id, latitude, longitude);
CREATE INDEX IF NOT EXISTS detections_pestname_idx ON public.detections(pest_name);

CREATE TABLE IF NOT EXISTS public.robot_api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL,
  label TEXT,
  key_hash TEXT NOT NULL UNIQUE,
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.robot_api_keys TO authenticated;
GRANT ALL ON public.robot_api_keys TO service_role;
ALTER TABLE public.robot_api_keys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "robot_keys_own" ON public.robot_api_keys FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "robot_keys_admin_read" ON public.robot_api_keys FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE INDEX IF NOT EXISTS robot_keys_user_idx ON public.robot_api_keys(user_id);
CREATE TRIGGER robot_keys_updated BEFORE UPDATE ON public.robot_api_keys
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
