-- NULL preserves legacy headcount splits; new bills record explicit sharers.
alter table public.session_expenses
  add column if not exists split_participant_ids uuid[] null;
