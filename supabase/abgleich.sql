-- Familienorganizer · Einkaufsliste und Aufgaben für den Abgleich freigeben (ab v3.6)
-- Einmal ausführen in Supabase: SQL Editor → New query → einfügen → Run
-- Darf mehrfach laufen und löscht nichts. Legt fehlende Tabellen an und gibt sie für angemeldete Geräte frei.

create table if not exists public.shopping_items (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 120),
  done        boolean not null default false,
  created_at  timestamptz not null default now(),
  done_at     timestamptz,
  created_by  uuid default auth.uid()
);

-- Zugriff nur für eingeloggte Familienmitglieder
alter table public.shopping_items enable row level security;

-- Freigabe für die App (seit Herbst 2026 in Supabase nötig). Nur angemeldet, ohne Anmeldung kein Zugriff
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.shopping_items to authenticated;
revoke all on public.shopping_items from anon;

drop policy if exists "Familie darf alles" on public.shopping_items;
create policy "Familie darf alles" on public.shopping_items
  for all to authenticated
  using (true) with check (true);

-- Live-Sync (Änderungen erscheinen sofort auf allen Geräten)
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'shopping_items') then
    alter publication supabase_realtime add table public.shopping_items;
  end if;
end $$;

create table if not exists public.todos (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 1 and 200),
  assignee    text not null default 'beide' check (assignee in ('beide', 'stefan', 'kiara')),
  due         date,                                   -- leer = ohne Datum
  repeat      text not null default 'none' check (repeat in ('none', 'daily', 'weekly', 'monthly')),
  done        boolean not null default false,
  done_at     timestamptz,                            -- bei wiederkehrenden: zuletzt erledigt
  created_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);

create index if not exists todos_open_due on public.todos (done, due);

-- Zugriff nur für eingeloggte Familienmitglieder
alter table public.todos enable row level security;

-- Freigabe für die App (seit Herbst 2026 in Supabase nötig). Nur angemeldet, ohne Anmeldung kein Zugriff
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.todos to authenticated;
revoke all on public.todos from anon;

drop policy if exists "Familie darf alles" on public.todos;
create policy "Familie darf alles" on public.todos
  for all to authenticated
  using (true) with check (true);

-- Live-Sync (Änderungen erscheinen sofort auf allen Geräten)
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'todos') then
    alter publication supabase_realtime add table public.todos;
  end if;
end $$;

-- App sieht die Änderung sofort
notify pgrst, 'reload schema';
