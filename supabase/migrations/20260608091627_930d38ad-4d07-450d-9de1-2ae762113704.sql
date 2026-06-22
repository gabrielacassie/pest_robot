
CREATE TABLE public.treatment_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  scan_id uuid REFERENCES public.scans(id) ON DELETE CASCADE,
  pest_name text NOT NULL,
  treatment text,
  area_label text,
  notes text,
  due_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.treatment_reminders TO authenticated;
GRANT ALL ON public.treatment_reminders TO service_role;

ALTER TABLE public.treatment_reminders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "reminders_select_own" ON public.treatment_reminders FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "reminders_insert_own" ON public.treatment_reminders FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "reminders_update_own" ON public.treatment_reminders FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "reminders_delete_own" ON public.treatment_reminders FOR DELETE USING (auth.uid() = user_id);
CREATE POLICY "reminders_admin_all" ON public.treatment_reminders FOR ALL USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER trg_reminders_updated_at
BEFORE UPDATE ON public.treatment_reminders
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_reminders_user_due ON public.treatment_reminders(user_id, due_at);
