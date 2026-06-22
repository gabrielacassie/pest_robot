
-- 1) Per-user scans table
CREATE TABLE IF NOT EXISTS public.scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  pest_name text NOT NULL,
  confidence numeric,
  image_url text,
  treatment text,
  detected_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS scans_user_id_idx ON public.scans(user_id);

ALTER TABLE public.scans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "scans_select_own" ON public.scans
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "scans_insert_own" ON public.scans
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "scans_update_own" ON public.scans
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "scans_delete_own" ON public.scans
  FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "scans_admin_all" ON public.scans
  FOR ALL USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER scans_set_updated_at
  BEFORE UPDATE ON public.scans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2) Pre-provision admin@pestscan.com as admin
DO $$
DECLARE
  v_user_id uuid;
BEGIN
  SELECT id INTO v_user_id FROM auth.users WHERE email = 'admin@pestscan.com';

  IF v_user_id IS NULL THEN
    v_user_id := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_user_id, 'authenticated', 'authenticated',
      'admin@pestscan.com',
      crypt('PestScan!Admin2026', gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"display_name":"PestScan Admin"}'::jsonb,
      now(), now(), '', '', '', ''
    );

    INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
    VALUES (gen_random_uuid(), v_user_id,
      jsonb_build_object('sub', v_user_id::text, 'email', 'admin@pestscan.com'),
      'email', v_user_id::text, now(), now(), now());
  END IF;

  -- Ensure profile row
  INSERT INTO public.profiles (id, email, display_name)
  VALUES (v_user_id, 'admin@pestscan.com', 'PestScan Admin')
  ON CONFLICT (id) DO NOTHING;

  -- Remove farmer role if auto-assigned, ensure admin role
  DELETE FROM public.user_roles WHERE user_id = v_user_id AND role = 'farmer';
  INSERT INTO public.user_roles (user_id, role)
  VALUES (v_user_id, 'admin')
  ON CONFLICT (user_id, role) DO NOTHING;
END $$;
