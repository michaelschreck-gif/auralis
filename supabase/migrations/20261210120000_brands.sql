-- Halo für Marken, Etappe M1: Marken als zweite Art in persons (keine neue Tabelle,
-- weil Themen, Messungen, Prompts, Maßnahmen und can_access_person an person_id hängen).
-- Nur additiv. Bestehende Zeilen bekommen über den Standardwert kind = 'person'.
--
-- first_name/last_name bleiben NOT NULL; Marken speichern dort '' (Check unten).
-- Anzeige und Suche laufen bei Marken über brand_name (+ aliases), siehe subjectDisplayName().

alter table public.persons add column if not exists kind text not null default 'person'
  check (kind in ('person', 'brand'));
alter table public.persons add column if not exists brand_name text
  check (brand_name is null or char_length(brand_name) between 1 and 120);
alter table public.persons add column if not exists aliases text[] not null default '{}'
  check (cardinality(aliases) <= 5);
alter table public.persons add column if not exists industry text
  check (industry is null or char_length(industry) <= 120);
-- Person gehört zu Marke (Ambassadors). Wird die Marke gelöscht, bleibt die Person.
alter table public.persons add column if not exists brand_id uuid
  references public.persons(id) on delete set null;

create index if not exists persons_brand_idx on public.persons (brand_id) where brand_id is not null;

-- Marke: Markenname Pflicht, Vor-/Nachname leer.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'persons_brand_has_name') then
    alter table public.persons add constraint persons_brand_has_name
      check (kind <> 'brand' or (brand_name is not null and first_name = '' and last_name = ''));
  end if;
end $$;

-- brand_id nur auf eine Marke im selben Konto, nur Personen werden zugeordnet,
-- und die Art eines Messgegenstands ändert sich nach dem Anlegen nicht mehr.
-- security definer: die Prüfung sieht die Marke auch dann, wenn RLS sie dem Aufrufer verbirgt.
create or replace function public.persons_check_brand_link()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.kind is distinct from old.kind then
    raise exception 'persons.kind kann nach dem Anlegen nicht geändert werden';
  end if;
  if new.brand_id is not null then
    if new.kind <> 'person' then
      raise exception 'Nur Personen können einer Marke zugeordnet werden';
    end if;
    if not exists (
      select 1 from public.persons b
      where b.id = new.brand_id and b.kind = 'brand' and b.account_id = new.account_id
    ) then
      raise exception 'brand_id muss auf eine Marke im selben Konto zeigen';
    end if;
  end if;
  return new;
end;
$$;

create or replace trigger persons_check_brand_link
  before insert or update of kind, brand_id, account_id on public.persons
  for each row execute function public.persons_check_brand_link();
