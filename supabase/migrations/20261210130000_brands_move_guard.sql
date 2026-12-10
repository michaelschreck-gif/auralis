-- Halo für Marken, Etappe M1 (Nachtrag): Eine Marke darf nicht in ein anderes Konto
-- verschoben werden, solange ihr Personen zugeordnet sind (Michael, 10.12.2026).
-- Nur additiv: ersetzt die Trigger-Funktion aus 20261210120000_brands.sql; der Trigger
-- persons_check_brand_link feuert bereits bei Änderungen an account_id.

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
  if tg_op = 'UPDATE' and new.kind = 'brand' and new.account_id is distinct from old.account_id then
    if exists (select 1 from public.persons p where p.brand_id = new.id) then
      raise exception 'Marke kann nicht in ein anderes Konto verschoben werden, solange ihr Personen zugeordnet sind';
    end if;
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
