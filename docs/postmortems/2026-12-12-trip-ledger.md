# TRIP-FIX-1..6: trip ledger and selective splits

## Summary

A bill's numeric `split_among` determined the size of a share but did not identify
who owed one. Every current non-payer was charged, including people who did not
share the bill and people who joined later. Payer summaries also retained amounts
already confirmed as paid, while bill badges treated any confirmed slip as full
settlement. The local fix records explicit sharers, reconciles confirmed amounts
per debtor and bill, and gives pending slips their own UI state. These changes are
uncommitted; migration 0018 and browser validation remain for Claude's review.

## Root cause and mechanism

`computeTripLedger` and `computeTripDebts` in `lib/trip.ts` both iterated all
participants except the expense payer. `perHead` divided by `split_among`; that
headcount carried no participant identity. A ฿300 taxi divided by two therefore
charged ฿150 to each of three non-payers in a four-person trip: ฿450 owed to the
payer. A personal split of one charged the full bill to every other participant.
Joining a trip changed the participant set used for every existing bill.

`computeTripLedger` credited `owedToThem` with gross shares and never subtracted
confirmed slips. Its separate `paid` accumulation was not bounded to the relevant
bill, so an overpayment could also hide an unrelated unpaid share in the summary.
`computeTripDebts` already subtracted confirmed payments per debtor and expense,
leaving the two summaries inconsistent.

In `app/pay/[token]/trip-client.tsx`, `iPaid` used `.some(s => s.confirmed)`.
Consequently a ฿10 confirmed slip against a ฿40 share showed the settled badge
and removed the payment button despite ฿30 remaining. Unconfirmed slips were
ignored for that badge, leaving another payment available while confirmation was
pending. Neither the amount nor the slip date produced an advisory warning.
The authenticated owner embed reused this same component and inherited its
statuses.

## Fix

Migration `db/migrations/0018_trip_split_participants.sql` adds only the nullable
`uuid[]` column, using `add column if not exists`. There are no new tables, RLS
policies, functions, or grants, and no backfill. NULL preserves legacy eligibility
and numeric division, including late-joiner and split-one behavior on old rows.
Non-NULL lists identify the sharers, and their length determines the divisor.
The payer never owes themselves, whether included in the list or not.

Both ledger functions now use `sharersOf` and the same per-expense settlement
calculation. Confirmed payments reduce receivables, capped at each debtor's share.
Overpayment cannot settle a different bill. Rounding remains `Math.round`, and
opposing bills remain separate gross obligations payable to their own payer QR.

Add and edit sheets use member checkboxes. New bills select all current members
by default; selecting only the payer creates a personal bill. A late joiner owes
an explicit bill only after its payer adds them. Create and edit boundaries
validate UUIDs, normalize case, deduplicate, require 1–99 distinct IDs, and verify
every ID against participants in that session. `split_among` is derived from the
validated list. Anonymous PATCH checks the open trip, participant token, bill's
session, and payer identity, and shares the existing IP/session rate-limit bucket.
Owner actions use the authenticated user-session client and require the owner to
be the bill's payer. Edits never change confirmed or unconfirmed slip records.

The shared bill UI shows exactly one non-payer state: excluded, pending, owes a
remainder, or settled. Pending hides the payment button; a confirmed partial
payment exposes the remainder and defaults the next payment to it. Amount
mismatch and a slip older than trip creation by more than 24 hours show localized
advisories without blocking submission. Both entry pages pass session creation
time into the sheet. The owner seed takes precedence over a different guest
identity stored in the same browser, keeping payer edits aligned with owner actions.

## How it was found

The owner's three-person rehearsal and ten-case audit supplied the reproductions.
Local fixtures in `tests/unit/trip.test.ts` reproduced A, B, and C before the fix:
the payer still awaited 8000 satang after both shares were confirmed, the taxi
produced three 15000-satang debts instead of one, and the late joiner owed 6000
satang instead of zero. Eighteen existing tests still passed in that same run.

Source tracing isolated the selection loop, gross receivable accumulation, and
boolean `iPaid` branch. The differential ruled out rounding and debt netting as
causes: the failures occurred on exact divisions with one bill, while existing
rounding and gross-pair tests remained green. Those same three reproductions now
pass, together with the remaining A–J cases, warning boundaries, and mocked
authorization checks.

## How it slipped through

M6 ledger fixtures used `split_among == member count`. That made iterating all
members appear equivalent to selecting a bill's sharers. They did not cover a
subset, a personal bill, or membership changes after creation. Existing tests
asserted initial `owedToThem` values, but never asserted that `owedToThem`
decreased after confirmed slips. Payment tests checked `paid` independently, so
they did not catch the inconsistency with the payer's receivable. The previous UI
flow also allowed another manual slip while the first waited for confirmation;
it did not assert a pending state or the remainder after partial confirmation.

## Validation and limits

- Local A–J ledger regressions, legacy NULL cases, warning boundaries, UUID/list
  validation, and mocked create/edit authorization tests pass. The service-role
  containment check also passes.
- Full local Vitest run: **52 files passed, 1 skipped; 483 tests passed,
  34 skipped**. `TEST_SUPABASE_URL` was removed only from the test child process
  so the existing live RLS suite could not connect to a database.
- TypeScript passes, including the new Playwright scenario and the existing trip
  fixtures adapted to explicit participant lists and pending/partial behavior.
- Lint exits 0 with pre-existing unused-variable warnings in untouched files.
- Requested `pnpm -s tsc --noEmit`, `pnpm -s vitest run`, and `pnpm -s lint` each
  exit 1 at the launcher: pnpm is unavailable on PATH and its discovered binary
  is denied execution. Installed TypeScript, Vitest, and Next lint entry points
  were run through Node instead; no dependency was added or installed.
- The locale parity test exposed four pre-existing missing key counterparts
  (`th.quickAdd.invest/divest`, `en.transaction.invest/divest`). Adding them makes
  the complete Thai and English leaf-key sets identical as requested.
- `tests/e2e/trip-8-selective-split.spec.ts` covers four initial members with two
  sharers, exclusion of a late joiner until payer edit, partial confirmation,
  remaining default amount, both advisory warnings, and pending-button hiding.
  It was type-checked only. E2E, migration application, and live RLS checks were
  not run. No real user data was read or written, and no commit or push was made.

## Follow-up

Claude reviews the local changes, prepares the approved apply script, and applies
migration 0018 only with the owner's approval. Browser/E2E validation follows the
migration. Those steps are outside this code-and-tests run.
