-- Выполнить в Supabase (SQL Editor) ДО выкладки нового кода
alter table public.registrations
  add column if not exists audience text,
  add column if not exists goal text,
  add column if not exists child_name text,
  add column if not exists child_age text,
  add column if not exists preferred_time text;
