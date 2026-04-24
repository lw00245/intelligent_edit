-- V1 minimal schema for user, wallet, payment and frame tasks.

create table if not exists users (
  id bigserial primary key,
  username varchar(64) not null unique,
  password_hash text not null,
  status smallint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists user_wallet (
  user_id bigint primary key references users(id) on delete cascade,
  balance_credits bigint not null default 0 check (balance_credits >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists wallet_ledger (
  id bigserial primary key,
  user_id bigint not null references users(id) on delete cascade,
  change_type varchar(20) not null,
  delta_credits bigint not null,
  balance_after bigint not null check (balance_after >= 0),
  source_type varchar(20) not null,
  source_id varchar(64),
  idempotency_key varchar(128) unique,
  created_at timestamptz not null default now()
);

create index if not exists idx_wallet_ledger_user_time on wallet_ledger(user_id, created_at desc);

create table if not exists payment_order (
  id uuid primary key,
  user_id bigint not null references users(id) on delete restrict,
  out_trade_no varchar(64) not null unique,
  provider varchar(20) not null,
  amount_cents bigint not null check (amount_cents > 0),
  credits_to_add bigint not null check (credits_to_add > 0),
  status varchar(20) not null default 'pending',
  provider_trade_no varchar(128),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_payment_order_user_time on payment_order(user_id, created_at desc);

create table if not exists task_job (
  id uuid primary key,
  user_id bigint,
  task_name varchar(128) not null,
  project_path text not null,
  base_lora varchar(256),
  status varchar(20) not null,
  params_json jsonb not null,
  queue_name varchar(64) not null,
  upstream_task_id varchar(128),
  upstream_status_json jsonb,
  attempt_count int not null default 0,
  max_attempts int not null default 3,
  last_error text,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);

create index if not exists idx_task_job_user_time on task_job(user_id, created_at desc);
create index if not exists idx_task_job_status_time on task_job(status, created_at desc);
create index if not exists idx_task_job_upstream_task_id on task_job(upstream_task_id);

create table if not exists download_charge (
  id bigserial primary key,
  task_id uuid not null unique references task_job(id) on delete cascade,
  user_id bigint,
  charge_status varchar(20) not null,
  charge_credits bigint not null,
  ledger_id bigint references wallet_ledger(id),
  download_token varchar(128),
  token_expire_at timestamptz,
  download_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
