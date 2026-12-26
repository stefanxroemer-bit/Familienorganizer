-- Familienorganizer · Kalender-Links direkt in der App (ab v2.0)
-- Einmal ausführen in Supabase: SQL Editor → New query → einfügen → Run
-- Darf mehrfach laufen. Ersetzt die Edge Function "kalender" und die Secrets ICAL_FAMILIE / ICAL_KIND.
--
-- Warum überhaupt Supabase? Apple und Google erlauben Webseiten nicht, Kalender direkt zu laden.
-- Die Datenbank holt sie deshalb für die App ab. Der Link wird nur hier gespeichert und nie zurückgegeben.

create extension if not exists http with schema extensions;

create table if not exists public.kalender_links (
  name        text primary key check (name in ('familie', 'kind')),
  url         text not null,
  updated_at  timestamptz not null default now()
);

-- Niemand liest oder schreibt die Tabelle direkt, nur die Funktionen unten
alter table public.kalender_links enable row level security;
revoke all on public.kalender_links from public, anon, authenticated;

-- Intern: eine Kalender-Adresse laden. Ergebnis: {"ics": …} oder {"fehler": "code"}
create or replace function public.kalender_laden(p_url text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '6500');
  select status, content into r from extensions.http_get(p_url);
  if r.status <> 200 then return jsonb_build_object('fehler', 'status_' || r.status); end if;
  if r.content is null or position('BEGIN:VCALENDAR' in left(r.content, 500)) = 0 then
    return jsonb_build_object('fehler', 'kein_kalender');
  end if;
  return jsonb_build_object('ics', r.content);
exception when others then
  return jsonb_build_object('fehler', 'nicht_erreichbar');
end $$;

-- App: Link prüfen und speichern (leerer Link = trennen)
create or replace function public.kalender_speichern(p_name text, p_url text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u text := regexp_replace(btrim(coalesce(p_url, '')), '^(webcal|http)://', 'https://', 'i'); e jsonb;
begin
  if p_name is null or p_name not in ('familie', 'kind') then return jsonb_build_object('fehler', 'name'); end if;
  if u = '' then delete from public.kalender_links where name = p_name; return jsonb_build_object('getrennt', true); end if;
  -- nur bekannte Kalender-Anbieter, damit die Funktion nicht beliebige Adressen abruft
  if length(u) > 2000 or u !~* '^https://([a-z0-9-]+\.)*(icloud\.com|calendar\.google\.com|outlook\.live\.com|outlook\.office365\.com)/[^[:space:]]+$' then
    return jsonb_build_object('fehler', 'adresse');
  end if;
  e := public.kalender_laden(u);
  if e ? 'fehler' then return e; end if;
  insert into public.kalender_links (name, url) values (p_name, u)
    on conflict (name) do update set url = excluded.url, updated_at = now();
  return e;
end $$;

-- App: gespeicherten Kalender abrufen
create or replace function public.kalender_abrufen(p_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u text;
begin
  select url into u from public.kalender_links where name = p_name;
  if u is null then return jsonb_build_object('fehler', 'kein_link'); end if;
  return public.kalender_laden(u);
end $$;

-- Nur eingeloggte Familienmitglieder
revoke all on function public.kalender_laden(text) from public, anon, authenticated;
revoke all on function public.kalender_speichern(text, text) from public, anon;
revoke all on function public.kalender_abrufen(text) from public, anon;
grant execute on function public.kalender_speichern(text, text) to authenticated;
grant execute on function public.kalender_abrufen(text) to authenticated;

-- App sieht die neuen Funktionen sofort
notify pgrst, 'reload schema';
