
-- =========================================================
-- SESSIONS
-- =========================================================
CREATE TABLE public.sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  device_info TEXT,
  scan_count INT NOT NULL DEFAULT 0,
  pest_count INT NOT NULL DEFAULT 0,
  healthy_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sessions TO authenticated;
GRANT ALL ON public.sessions TO service_role;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sessions_own" ON public.sessions FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "sessions_admin_read" ON public.sessions FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER sessions_updated BEFORE UPDATE ON public.sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX sessions_user_idx ON public.sessions(user_id, started_at DESC);

-- =========================================================
-- DETECTIONS
-- =========================================================
CREATE TABLE public.detections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id UUID REFERENCES public.sessions(id) ON DELETE SET NULL,
  pest_name TEXT NOT NULL,
  confidence NUMERIC,
  image_url TEXT,
  bbox JSONB,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.detections TO authenticated;
GRANT ALL ON public.detections TO service_role;
ALTER TABLE public.detections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "detections_own" ON public.detections FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "detections_admin_read" ON public.detections FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER detections_updated BEFORE UPDATE ON public.detections
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX detections_user_idx ON public.detections(user_id, detected_at DESC);
CREATE INDEX detections_pest_idx ON public.detections(user_id, pest_name);

-- Backfill detections from existing scans
INSERT INTO public.detections (id, user_id, pest_name, confidence, image_url, detected_at, created_at, updated_at)
SELECT id, user_id, pest_name, confidence, image_url, detected_at, created_at, updated_at
FROM public.scans
ON CONFLICT (id) DO NOTHING;

-- =========================================================
-- TREATMENTS
-- =========================================================
CREATE TABLE public.treatments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  detection_id UUID REFERENCES public.detections(id) ON DELETE SET NULL,
  pest_name TEXT NOT NULL,
  treatment_name TEXT NOT NULL,
  area_label TEXT,
  notes TEXT,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'applied',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.treatments TO authenticated;
GRANT ALL ON public.treatments TO service_role;
ALTER TABLE public.treatments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "treatments_own" ON public.treatments FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "treatments_admin_read" ON public.treatments FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER treatments_updated BEFORE UPDATE ON public.treatments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX treatments_user_idx ON public.treatments(user_id, applied_at DESC);

-- Backfill treatments from scans rows that already have a treatment recorded
INSERT INTO public.treatments (user_id, detection_id, pest_name, treatment_name, applied_at)
SELECT user_id, id, pest_name, treatment, COALESCE(updated_at, detected_at)
FROM public.scans
WHERE treatment IS NOT NULL;

-- =========================================================
-- NOTIFICATIONS
-- =========================================================
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  severity TEXT NOT NULL DEFAULT 'info',
  action_url TEXT,
  related_id UUID,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
-- Users can read/update (mark read) their own; only service_role/admin can insert arbitrary rows
CREATE POLICY "notifications_own_read" ON public.notifications FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "notifications_own_update" ON public.notifications FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "notifications_own_delete" ON public.notifications FOR DELETE TO authenticated
  USING (auth.uid() = user_id);
CREATE POLICY "notifications_admin_insert" ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER notifications_updated BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX notifications_user_idx ON public.notifications(user_id, created_at DESC);

-- =========================================================
-- Auto-close reminders when a treatment is recorded
-- =========================================================
CREATE OR REPLACE FUNCTION public.auto_close_reminder_on_treatment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.treatment_reminders
     SET status = 'completed', completed_at = now()
   WHERE user_id = NEW.user_id
     AND status = 'pending'
     AND pest_name = NEW.pest_name
     AND (NEW.detection_id IS NULL OR scan_id = NEW.detection_id OR scan_id IS NULL);
  RETURN NEW;
END;
$$;

CREATE TRIGGER treatments_auto_close_reminders
AFTER INSERT ON public.treatments
FOR EACH ROW EXECUTE FUNCTION public.auto_close_reminder_on_treatment();
