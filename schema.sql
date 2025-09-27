create table if not exists ledger (
  id serial primary key,
  ts timestamptz not null default now(),
  player text not null,
  game text not null,
  area text not null,
  amount integer not null,
  outcome jsonb not null
);
