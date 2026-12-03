-- Registro delle cancellazioni account (28/10/2026).
-- Senza dati personali: solo quando e' stato cancellato e quando era stato
-- creato l'account, per spiegare i cali nei conteggi della dashboard.
create table if not exists private.account_deletions_log (
  deleted_at timestamptz not null default now(),
  user_created_at timestamptz
);

alter table private.account_deletions_log enable row level security;
revoke all on private.account_deletions_log from public, anon, authenticated;

create or replace function private._log_account_deletion()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  insert into private.account_deletions_log (user_created_at) values (old.created_at);
  return old;
end;
$$;

revoke all on function private._log_account_deletion() from public, anon, authenticated;

drop trigger if exists trg_log_account_deletion on auth.users;
create trigger trg_log_account_deletion
  before delete on auth.users
  for each row execute function private._log_account_deletion();
