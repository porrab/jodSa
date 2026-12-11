begin;
set local lock_timeout = '5s';

create table public.api_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text,
  token_hash text unique not null,
  prefix text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

alter table public.api_tokens enable row level security;
alter table public.api_tokens force row level security;

create policy "api tokens owner select" on public.api_tokens
  for select to authenticated using (user_id = auth.uid());
create policy "api tokens owner insert" on public.api_tokens
  for insert to authenticated with check (user_id = auth.uid());
create policy "api tokens owner update" on public.api_tokens
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- The owner API cannot call account_balances() with the service role: that
-- security-invoker function would see every account. This user-parameterized
-- variant is shared by /accounts and /api/v1/accounts and filters before the
-- aggregate. Authenticated callers can request only themselves; the API's
-- service-role caller must still pass and filter the token owner's user_id.
create function public.owner_account_balances(p_user_id uuid)
returns table (user_id uuid, account_id uuid, balance_satang bigint)
language sql
stable
set search_path = ''
as $$
  select a.user_id,
         a.id as account_id,
         a.opening_balance_satang + coalesce(t.delta, 0) as balance_satang
  from public.accounts a
  left join (
    select acct_id, sum(delta)::bigint as delta
    from (
      select account_id as acct_id,
             case type
               when 'income' then amount_satang::bigint
               when 'divest' then amount_satang::bigint
               else -amount_satang::bigint
             end as delta
      from public.transactions
      where user_id = p_user_id
      union all
      select to_account_id, amount_satang::bigint
      from public.transactions
      where user_id = p_user_id and type = 'transfer' and to_account_id is not null
    ) legs
    group by acct_id
  ) t on t.acct_id = a.id
  where a.user_id = p_user_id
    and (auth.uid() = p_user_id or auth.role() = 'service_role')
$$;

revoke all on function public.owner_account_balances(uuid) from public, anon;
grant execute on function public.owner_account_balances(uuid) to authenticated, service_role;

commit;
