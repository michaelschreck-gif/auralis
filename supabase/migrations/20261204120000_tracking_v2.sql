-- ─────────────────────────────────────────────────────────────────────────────
-- Halo Tracking 2.0, Etappe 1: Prompt-Set, Messung mit Websuche, Kennzahlen
-- (docs/tracking-2.0-konzept.md, Vorgaben in lib/halo/tracking-config.ts).
--
-- Nur additiv: neue Tabellen und neue Spalten, nichts wird gelöscht oder
-- umbenannt. Die bisherige Messung (measurements, measurement_answers) läuft
-- unverändert weiter; die neue rechnet im Schattenbetrieb mit.
-- Geschrieben wird per service_role (Messung), gelesen über RLS wie bei
-- measurements (can_access_person).
-- ─────────────────────────────────────────────────────────────────────────────

-- Eigene Quellen für Citations: LinkedIn-Profil und weitere Profile/Seiten
-- (Firmen-Website, Xing, Autorenseiten …). Die Website steht schon in website_url.
alter table public.persons add column if not exists linkedin_url text
  check (linkedin_url is null or char_length(linkedin_url) <= 300);
alter table public.persons add column if not exists own_source_urls text[] not null default '{}'
  check (cardinality(own_source_urls) <= 20);

-- Festes Prompt-Set je Thema. Ein geänderter Prompt wird nicht überschrieben,
-- sondern archiviert und neu angelegt – so beginnt seine Zeitreihe neu.
create table if not exists public.prompts (
  id           uuid primary key default gen_random_uuid(),
  person_id    uuid not null references public.persons(id) on delete cascade,
  topic_id     uuid not null references public.topics(id) on delete cascade,
  text         text not null check (char_length(text) between 3 and 500),
  branded      boolean not null default false,
  intent       text check (intent is null or intent in ('recommendation', 'comparison', 'expert', 'decision', 'about')),
  -- 1 = wichtigster Prompt des Themas; bestimmt, welche Modelle messen (topPrompts).
  rank         smallint not null check (rank between 1 and 100),
  language     text not null default 'de',
  origin       text not null default 'suggested' check (origin in ('suggested', 'custom')),
  -- false = Vorschlag zum Tauschen (Halo Plus), wird nicht gemessen.
  selected     boolean not null default true,
  archived_at  timestamptz,
  created_at   timestamptz not null default now()
);

create index if not exists prompts_topic_idx on public.prompts (topic_id, rank) where archived_at is null and selected;
create index if not exists prompts_person_idx on public.prompts (person_id) where archived_at is null;

-- Eine Messung nach neuer Methode je Thema.
create table if not exists public.tracking_measurements (
  id                     uuid primary key default gen_random_uuid(),
  person_id              uuid not null references public.persons(id) on delete cascade,
  topic_id               uuid not null references public.topics(id) on delete cascade,
  -- Messung nach alter Methode aus demselben Lauf (Schattenbetrieb), falls vorhanden.
  legacy_measurement_id  uuid references public.measurements(id) on delete set null,
  trigger                public.trigger_type not null,
  tier                   text not null check (tier in ('check', 'plus')),
  mentions_score         smallint check (mentions_score between 0 and 100),
  citations_score        smallint check (citations_score between 0 and 100),
  sentiment_score        smallint check (sentiment_score between 0 and 100),
  ai_score               smallint check (ai_score between 0 and 100),
  google_score           smallint check (google_score between 0 and 100),
  halo_score             smallint check (halo_score between 0 and 100),
  answers_total          integer not null default 0,
  answers_ok             integer not null default 0,
  cost_usd               numeric(10, 6) not null default 0,
  -- Zusatzwerte (Share of Voice, Unternehmen mitgenannt, häufigste fremde Quellen).
  extras                 jsonb,
  created_at             timestamptz not null default now()
);

create index if not exists tracking_measurements_topic_idx on public.tracking_measurements (topic_id, created_at desc);
create index if not exists tracking_measurements_person_idx on public.tracking_measurements (person_id, created_at desc);

-- Eine Antwort = ein Prompt bei einem Modell.
create table if not exists public.tracking_answers (
  id                       uuid primary key default gen_random_uuid(),
  tracking_measurement_id  uuid not null references public.tracking_measurements(id) on delete cascade,
  person_id                uuid not null references public.persons(id) on delete cascade,
  prompt_id                uuid references public.prompts(id) on delete set null,
  prompt                   text not null,
  branded                  boolean not null default false,
  provider                 text not null,
  model                    text not null,
  response                 text,
  error                    text,
  mentioned                boolean not null default false,
  position                 smallint,
  company_mentioned        boolean,
  competitors_mentioned    text[] not null default '{}',
  -- [{url, title, domain, own}] – zitiert bzw. von der Suche gelesen.
  cited_sources            jsonb not null default '[]',
  consulted_sources        jsonb not null default '[]',
  own_cited                boolean not null default false,
  sentiment                public.sentiment_type,
  sentiment_reason         text,
  sentiment_by             text check (sentiment_by is null or sentiment_by in ('model', 'wordlist')),
  searches                 smallint,
  input_tokens             integer,
  output_tokens            integer,
  cost_usd                 numeric(10, 6),
  latency_ms               integer,
  created_at               timestamptz not null default now()
);

create index if not exists tracking_answers_measurement_idx on public.tracking_answers (tracking_measurement_id);
create index if not exists tracking_answers_prompt_idx on public.tracking_answers (prompt_id, created_at desc);
create index if not exists tracking_answers_person_idx on public.tracking_answers (person_id, created_at desc);

-- Jeder Modellaufruf mit Tokens und Kosten (Messung, Sentiment, Prompt-Vorschläge),
-- Grundlage für „Kosten je Konto“ im Admin.
create table if not exists public.model_calls (
  id             uuid primary key default gen_random_uuid(),
  person_id      uuid references public.persons(id) on delete set null,
  purpose        text not null check (purpose in ('measure', 'sentiment', 'prompt_suggest')),
  provider       text not null,
  model          text not null,
  input_tokens   integer,
  output_tokens  integer,
  searches       smallint,
  cost_usd       numeric(10, 6),
  ok             boolean not null default true,
  created_at     timestamptz not null default now()
);

create index if not exists model_calls_person_idx on public.model_calls (person_id, created_at desc);
create index if not exists model_calls_created_idx on public.model_calls (created_at desc);

alter table public.prompts                enable row level security;
alter table public.tracking_measurements  enable row level security;
alter table public.tracking_answers       enable row level security;
alter table public.model_calls            enable row level security;

-- Nutzer lesen nur; geschrieben wird per service_role. Prompts ändern (nur Halo Plus)
-- läuft über eine Server Action, die den Tarif prüft – so kann ein Check-Konto sein
-- festes Set nicht direkt über die API ändern.
drop policy if exists "prompts: person read" on public.prompts;
create policy "prompts: person read" on public.prompts
  for select using (public.can_access_person(person_id));

drop policy if exists "tracking_measurements: person read" on public.tracking_measurements;
create policy "tracking_measurements: person read" on public.tracking_measurements
  for select using (public.can_access_person(person_id));
drop policy if exists "tracking_answers: person read" on public.tracking_answers;
create policy "tracking_answers: person read" on public.tracking_answers
  for select using (public.can_access_person(person_id));

-- Kosten: nur Admins.
drop policy if exists "model_calls: admin read" on public.model_calls;
create policy "model_calls: admin read" on public.model_calls
  for select using (public.is_app_admin());
