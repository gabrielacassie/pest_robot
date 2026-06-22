INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'::app_role FROM auth.users WHERE email = 'bassicassie@gmail.com'
ON CONFLICT (user_id, role) DO NOTHING;
DELETE FROM public.user_roles
WHERE role = 'farmer'
  AND user_id IN (SELECT id FROM auth.users WHERE email = 'bassicassie@gmail.com');