# REVIEW-INBOX

Briefs from reviewer agents: correction briefs from pm-desk, E2E bug briefs from qa-lab (ids `QA-*`),
spec changes from idea-forge (`SPEC-*`). Newest on top; **open items above closed history**.
Dev session: work through OPEN items, mark each `[x]` and note what was done, then ask the sender for a
re-check (qa-lab re-tests `QA-*` items; pm-desk re-reviews the rest).

<!-- all paths in this file are relative to workspace root E:\claudeWorkSpace -->

> **Pruned 2026-07-17 by pm-desk** (1316 → this). Resolved blocks were cut, not archived: every durable
> record survives in `pm-desk/projects/jodsa/reviews/` and `qa-lab/projects/jodsa/runs/` (both versioned
> in git). Each CLOSED line below cites its record. Open items were carried forward verbatim in substance.

---

# OPEN

## [TRIP-FIX-20261212] Trip ledger fixes + selective split — awaiting independent review, 2026-12-12
**From:** owner via Claude (rehearsal + 10-case audit) · **Status:** SHIPPED to `main` locally, NOT pushed · **Migration 0018 applied** (owner approved in chat 2026-12-12; `scripts/apply-0018-approved.cjs`, sql sha `dfd56ab8…4892`, existing rows untouched, policies unchanged).
Codex (gpt-5.6-sol via Invoke-Delegate) wrote the code; Claude reviewed, changed one status-order line in `lib/trip.ts` (settled wins over a stray pending duplicate), fixed the `trip-5-owner` toast selector, applied 0018, and committed.
- [x] **TRIP-FIX-1** ledger: `sharersOf` + `expenseSettlement` shared by `computeTripLedger`/`computeTripDebts`; `owedToThem` now subtracts confirmed slips (case A). NULL `split_participant_ids` = legacy behaviour.
- [x] **TRIP-FIX-2** per-bill status: excluded / pending / owes remainder / settled (cases D, F).
- [x] **TRIP-FIX-3** pick who shares when adding a bill (anon route + owner action, server-validated ids) (cases B, G).
- [x] **TRIP-FIX-4** payer edits who shares after creation — `PATCH /api/sessions/[token]/expenses/[id]`, rate-limited (case C, late joiner).
- [x] **TRIP-FIX-5** soft warnings: amount ≠ remaining share; slip older than trip start − 1 day.
- [x] **TRIP-FIX-6** unit cases A–J in `tests/unit/trip.test.ts`; E2E `tests/e2e/trip-8-selective-split.spec.ts`; post-mortem `docs/postmortems/2026-12-12-trip-ledger.md`.
- **Evidence (Claude, this session):** raw tsc 0; vitest 483 passed / 34 skipped; prod-build E2E trip-1..8 + m9-trip + m4-guest-pay + m3-groups + ux-sessions-copy 22/22 (trip-5 after the selector fix); phone-viewport rehearsal with real corpus slips (screens kept outside the repo).
- **Not verified:** real phones, LINE in-app browser, iOS photo picker — owner to run a ฿1 trip with friends. The live Vercel site still runs the old code until push; it keeps writing NULL (legacy) rows, which the new code reads unchanged.
- **Open question for review:** a member who is in no bill sees "จ่ายครบแล้ว 🎉"; overpayment beyond a share is capped silently (unchanged from before).

## [OWNER-API-20261202] Read-only owner API so the fin-desk monthly review can fetch numbers without a browser — 2026-12-02 · from owner, brief by Claude

**Status:** API-1..4 SHIPPED 2026-12-11. Codex (gpt-5.6-sol via Invoke-Delegate) wrote `05c6229`; Claude reviewed it.
- Gates: tsc 0, vitest 442/34, build 0.
- Migration 0017 was applied with owner approval in chat on 2026-12-11 via `scripts/apply-0017-approved.cjs`. Its guards held: SQL sha, RLS forced, policies are SELECT/INSERT/UPDATE only, the function is invoker, anon cannot execute, and existing tables, policies and functions are unchanged.
- `owner-api.spec.ts` passed 2/2 on the production build. Claude fixed the spec's budget-page assertion, which expected decimals where the page shows whole baht.
- API-5 done 2026-12-12.

**Why:** the scheduled task `fin-desk-monthly-review` reads `/accounts`, `/invest` and `/budgets` through the shared
Chrome. The 2026-12-02 run fetched nothing because Chrome asked for site permission and nobody was there to approve
it (fin-desk `567ee83`). The owner wants the review to pull the same numbers over HTTP instead.

**Scope (read-only, owner's own data only):**
- [x] **API-1 Personal access token.**
  - Settings gets "สร้าง token สำหรับดึงข้อมูล". The token is shown once, then stored only as a hash; it can be revoked and records `last_used_at`. Scope is fixed to read.
  - One owner-scoped table with RLS and a new migration `0017_*`. **The migration needs owner authorization.**
  - Expired, revoked or unknown tokens return 401, with one error shape.
- [x] **API-2 Endpoints, all `GET`, `Authorization: Bearer <token>`, JSON, money in integer minor units plus currency:**
  - `/api/v1/accounts`: each account's balance and the total. The figures must match `/accounts`.
  - `/api/v1/holdings`: units, value, cost and the valuation source per holding. Use the `getHoldingsTotal` /
    `PortfolioValuationNotes` path (`lib/invest/portfolio.ts`), so the API cannot drift from the Holdings and Overview tabs. Mixed currencies stay
    per-currency; never add USD to THB.
  - `/api/v1/budgets?month=YYYY-MM`: per-category budget, spent amount and the over flag, using the same `lib/budget.ts` functions as the UI.
  - No write endpoints. No list of users. No service-role read that is not filtered to the token's user.
- [x] **API-3 Tests.**
  - Unit: hash and verify, and revoke.
  - Production E2E with test users A and B: A's token never returns B's rows; a revoked token gets 401.
  - Each endpoint's totals equal what the page shows for the same seeded qa-* user.
- [x] **API-4 Light abuse guard.** A per-token rate limit, for example 60 requests per minute. The token never appears in logs or error bodies.
- [x] **API-5 (Claude, after ship).** Done 2026-12-12: the owner's token file is in place, and all three live endpoints return 200 (accounts: 8 rows; holdings: 9 rows, 2 currency totals; budgets 2026-12: 4 rows). The task prompt was replaced on 2026-12-11; the old one is backed up.
  - Switch `fin-desk-monthly-review` to call the API, with the token stored outside every repo.
  - Chrome becomes the fallback.
  - Also update the task prompt's stale parts: SGOV, the 70/15/15 target, and the bugs that are already closed.

- [ ] **API-6 (follow-up, not urgent): honour the AGENTS.md rule "no service-role on a user request path".**
  - After verifying the token, mint a short-lived Supabase JWT for that user and query as the user, so RLS enforces isolation.
  - Today the admin client plus `.eq('user_id')` filters is relied on, and is covered by the A/B isolation E2E.

**Out of scope:** writing transactions through the API, third-party access, and OAuth.

---

## [HOME-BUDGET-20261120] Home budget strip breaks once a budget exists — APPROVED 2026-11-21 with follow-ups HB-6..HB-10 · from owner (phone), triaged by Claude

**Claude re-check 2026-11-21:** HB-1..4 `45ceba6` `a1365c6` `3346322` `05ceb81`, HB-5 `b325aa3`..`e8f4fb7`. tsc 0; vitest
422/34; build 0. Contact sheets inspected: home-over, home-category-long, budgets-over, transactions, accounts,
invest-overview, session-detail, group-detail. The budget strip now sizes to its content, with no bleed or overlap, and wraps correctly
at 320. Not inspected by Claude: plan result, holding detail, recurring, settings, more, import, sheets, dark sheets.
Onboarding: `m9-onboarding` failed 1 of 3 runs for Claude as well (`toBeHidden` on a Radix sheet still in DOM with
`data-state=closed`). No onboarding or sheet code changed in this round, so the flake is pre-existing (HB-9).

**HB-6..HB-10 Claude re-check 2026-11-21 — APPROVED.** `4de73fe` `b652cc1` `5562ed3` `d020754` `e93b95c`. tsc 0;
vitest 432/34; `daysRemainingInBangkokMonth` = daysInMonth - day + 1 in Asia/Bangkok, shared by Home and Budgets
(both show อีก 10 วัน on 2026-11-21, once per card). Contact sheets home-over, budgets-over, invest-overview: labels
on one line (the investment amount moves under its label at 320), the title การลงทุน stays on one line with "+ เพิ่ม", no nav repeat. Full E2E,
the m9 repeat and the matrix are Codex's numbers (197/4/0, 25/25, 0 rule failures), not re-run by Claude.

- [x] **HB-6 [M] Home money header labels break mid-word at 320.** In `components/home-money-header.tsx`, "เงินในบัญชี" and
  "เงินลงทุน" wrap to 2–3 lines next to 7-digit amounts. Keep labels on one line (`whitespace-nowrap`); let the
  amount shrink or move under the label below ~360px.
  Implementation 2026-11-21: nowrap labels; the amount scales and wraps beneath the label instead of squeezing it. Populated production matrix: 112 captures, 0 rule failures, including single-line label checks. Awaiting Claude image review; Codex opened no images.
- [x] **HB-7 [M] Days remaining disagree and repeat.** Home counts today (`daysInMonth - day + 1`), Budgets does not
  (`lastDay - date`): on 2026-11-21 Home shows อีก 10 วัน and Budgets อีก 9 วัน. Each card also shows it twice (header + footer).
  **Owner decided 2026-11-21: count today on both** (`daysInMonth - day + 1`); daily allowance divides by that. Was: Claude recommended counting today on both, because the daily allowance can still be spent today,
  and showing it once (header only).
  Implementation 2026-11-21: both pages and their daily allowance use daysRemainingInBangkokMonth (includes today). Removed over-budget footer repetitions. Budget helper/render regressions: 17 passed, covering Nov 21/30, leap/non-leap February, Bangkok midnight, both cards and daily division. Awaiting independent re-check.
- [x] **HB-8 [M] Invest page title wraps at 320.** "การลงทุน" breaks into "การ / ลงทุน" beside the wide "เพิ่มสินทรัพย์"
  button. Keep the title on one line; at narrow widths use the icon with the short label "เพิ่ม" (same as other pages).
  Implementation 2026-11-21: nowrap investment title; below 360px Add shows icon + localized short label, preserving the full accessible name. Populated production matrix: 0 rule failures, including single-line title checks at 320px. Awaiting Claude image review.
- [x] **HB-9 [L] Pre-existing flake: m9-onboarding sheet close.** Assert the closed state (`data-state=closed`/removed)
  or run with reducedMotion, instead of `toBeHidden` racing the exit animation. Do not raise timeouts.
  Implementation 2026-11-21: assert no open sheet remains; scope active dialogs to data-state=open. The first-log check accepts the counted heading and checks the persisted transaction row (not a body-wide amount), without depending on Radix background aria-hidden teardown. Final production --repeat-each=5 --no-deps: 25/25 passed. Earlier focused attempts exposed the counted-heading and accessibility-teardown races (21/25, then 24/25); no timeout increased. Final gates: TypeScript/build exit 0; Vitest 432 passed / 34 skipped (one worker; a concurrent run timed out in the service-role guard); full production E2E run once, 197 passed / 4 skipped / 0 failed, including Honey 28/28 with --update-snapshots=none. No baselines changed. Matrix 112 captures / 0 rule failures; disposable deletion verified Auth 404. No images opened, migrations, workspace scripts or push. Awaiting independent Claude review.
- [x] **HB-10 [L] Matrix capture artifact.** Full-page shots repeat the fixed bottom nav mid-image, and stitched columns
  leave white blocks. Hide fixed nav during full-page capture (or capture per viewport) so reviews are not misleading.
  Implementation 2026-11-21: hide fixed navigation only during capture; pad uneven column heights with the actual application surface (OKLCH converted to sRGB), preserving all original PNG names. Production matrix: 112 captures / 0 rule failures; returned qa user ID deleted and verified Auth 404. Evidence is in workspace commit 09f4653 (separate repository). No images opened; Claude reviews the images.

Implementation 2026-11-20: HB-1 45ceba6, HB-2 a1365c6, HB-3 3346322, HB-4 05ceb81; HB-5 guard b325aa3 and page fixes Home f0d602f, Budgets f5c74cc, Transactions e061999, Plan 2128770. Final matrix: 112 captures / 0 rule failures / 1,152 report-only ellipses; disposable deletion verified Auth 404. TypeScript/build pass, Vitest 422/34 skipped, Honey 28/28 with updates disabled. E2E: original full invocation interrupted after 75 verified passes; remaining 126 continued with 121 passed / 4 skipped / 1 onboarding failure. Combined 196/4/1 of 201. Focused unchanged onboarding recheck 1/1 passed; original failure retained, cause unverified. No full rerun. See record for non-rule functional finding. Record: project/jodsa/docs/postmortems/2026-11-20-home-budget.md; evidence: design-studio/reviews/jodsa/2026-11-20-populated/index.md. No image opened by Codex; existing Home assertions unchanged. Sender checkboxes remain open for independent Claude re-check. Historical decision superseded by HB-7 on 2026-11-21: both pages now include today in remaining days.

Original diagnosis: The owner reports that the Home budget area still looks broken. Every audit and after screenshot used test user A with
**no budget**, so the budget-set branch was never captured. Diagnosis from code only. No screenshot of the
owner's state yet, so which of these the owner sees is unconfirmed.

- [x] **HB-1 [H] Fixed section height.** `app/(app)/dashboard/page.tsx:153` sets `h-[134px]` on the mobile
  `home-budget` section. The budget-set strip has 4 rows (title, remaining, progress bar, spent line). Any
  wrap (long category name, 320px width, large amounts) overflows into "รายการวันนี้". In the no-budget
  state the same fixed height plus `h-full` (`components/home-budget-strip.tsx:29`) stretches a one-line
  link into a ~110px yellow band. Fix: drop the fixed height, size to content, keep `shrink-0`.
- [x] **HB-2 [H] Over-budget blush bleeds.** `home-budget-strip.tsx:48` uses `-mx-5 -my-4` to paint
  `bg-blush` edge to edge, but the parent pads `pt-4 pb-2`, so the blush overruns the bottom border.
  Fix: put the background on the section (or match the negative margins to the real padding).
- [x] **HB-3 [M] Remaining row cannot wrap.** `:58` keeps "เหลือ ฿x" and "จากงบ ฿y" on one row with no
  wrap/min-w-0. Allow wrap or stack at narrow widths. The title row (`:50`) needs `min-w-0` and truncation for long
  category names.
- [x] **HB-4 [L] Double chevron and arrow in copy.** `noBudgetLine` ends in "ตั้งงบ ›" and the link also
  renders a ChevronRight. The Home investment row text also contains "›" and repeats itself before truncating
  ("ยังไม่ได้กรอกมูลค่า › · ยังไม่กรอกมู…"). Remove arrows from copy and keep the icon only.
- [x] **HB-5 [M] Guard: data-state × width screenshots.** Extend the FB-3 mobile guard / capture job to seed
  and capture Home (and Budgets) in these states: no budget, budget under, near limit, over budget,
  category budget with a long name, million-baht amounts. Capture each at 320, 375 and 414px, light + dark. Add
  assertions: no text overflow beyond its box, no section taller than its content by more than 24px, no
  sibling sections overlapping. Claude reviews the images, not Codex.

Acceptance: screenshots of every HB-5 state at all three widths, no overlap or bleed, and the existing Home
tests are unchanged in strength.

## [UX-ROUND-20261118] FB-1..4 + DS-8..14 review — APPROVED 2026-11-20 (was CHANGES 2026-11-19)

**Re-review 2026-11-20:** RV-UX-1 `385ab10`, RV-UX-2 `c82ceac`, RV-UX-3 `e5b49bf`, RV-UX-4 quarantine `58e6471`.
Claude re-derived: the plan checkbox is outside the `<details>` directly above สร้างแผน; Holdings and Overview
share `getHoldingsTotal` + `PortfolioValuationNotes` (after shot: both ฿3,800.00 for A); the tab reads แผน on one
line; plan-bottom is a real scrolled capture. Production build 0; M13 isolation + sync + 11 ux-* specs
`--no-deps`: 17 passed, 3 skipped (RV-M13-4 fixme + capture/audit jobs), 0 failed. Codex's own full E2E did
not start (temporary config load error); the full suite was not re-run by Claude either.
L note: when every holding lacks FX, both views show the same ฿0.00 plus the red excluded-FX note; it is consistent, not hidden.

Codex `3e7ef35..8da0d34`. Claude re-derived: tsc 0; vitest 422/34; the after screenshots
(34 at 375×812) inspected for holdings, overview, plan, settings and dark home. FB-1..4, DS-9, DS-11,
DS-12, DS-13, DS-14 look as briefed. Not pushed.

**M13 RV-M13-4 red is pre-existing, not caused by this round.** Claude ran isolation + sync in
production build `--no-deps`: HEAD 1 failure in 4 runs, base `a643b50` 2 failures in 4 runs, the same
assertion each time (expected ฿323.45, still ฿200.00). Tracked as RV-UX-4; it does not block this round.

- [x] **RV-UX-1 [H] Plan cannot be generated without discovering a hidden checkbox.**
  - Implementation 2026-11-19: acknowledgement stays visible directly above Generate while the full disclaimer remains collapsed. Source RED then GREEN 1/1; final production gates pending. Record: project/jodsa/docs/postmortems/2026-11-19-ux-round.md. Awaiting independent re-check.
  `plan-client.tsx:362–367`: the new `disclaimerAck` checkbox sits inside the collapsed `<details>`,
  and `สร้างแผน` is disabled until it is ticked (`:443`). On load, the user sees a greyed button and no
  reason (after/light-invest-plan.jpg). Fix: keep the full disclaimer in the `<details>`, but render the
  checkbox outside it, directly above `สร้างแผน`, always visible. E2E: fresh load with the details
  closed shows the checkbox; ticking it enables the button.
- [x] **RV-UX-2 [M] Holdings and Overview still disagree on the same portfolio (the original DS-8 complaint).**
  - Implementation 2026-11-19: Holdings displays the exact Overview aggregate and shared valuation notes, including cost fallback. Unit RED then GREEN 30/30; same-fixture equality E2E 1/1 passed. Final production gates pending; awaiting independent re-check.
  For A, Holdings shows `—` + "ยังไม่ระบุมูลค่าหรือ FX 2 รายการ", while Overview shows `฿3,800.00`
  valued at cost for the 2 unpriced holdings. Fix: Holdings shows the same number as Overview with the
  same "valued at cost" note; show `—` only where Overview also has no figure. E2E: same fixture,
  `holdings-total` text equals the Overview total text.
- [x] **RV-UX-3 [L]** (a) `missingValueStatus` says "หรือ FX", which is jargon: use "ยังไม่ระบุมูลค่า {count} รายการ".
  - Implementation 2026-11-19: approved plain copy + English, short nowrap Plan tab, explicit main-container bottom capture. Line-wrap RED/GREEN; production capture2/2; Honey28/28 with updates disabled. Eight after images in workspace f01256c, bottom scroll174/920/746 in both themes. Awaiting independent re-check.
  (b) The tab label "แผนรายเดือน" wraps to two lines at 375px: shorten it to "แผน", or keep the label on one line.
  (c) after/`*-invest-plan-bottom.jpg` is the same view as the top shot (it never scrolled), so there is no
  after-evidence for the plan bottom. Recapture it.
- [ ] **RV-UX-4 [M] RV-M13-4 is flaky on base and HEAD.** The test reads `before` as ฿200.00, but its own
  first buy is only ฿100, which suggests it sees another holding. Check first for test-data leakage
  (the test's `accounts` insert is never deleted; earlier runs may leave holdings behind). Then check
  refresh coalescing. Do not loosen the 2200 ms assertion without a cause.
  Quarantined via test.fixme in `58e6471`; Next/react-dom patch discarded. Parked.
  Timebox 2026-11-21: fresh disposable qa-* user pins the starting total to ฿100.00 without resetting A; finally deletes the user and verifies Auth 404 plus zero transactions/asset_transactions/holdings/accounts. Production isolation + sync --no-deps --repeat-each=5: 29 passed / 1 failed; RV-M13-4 4/5 (repeat3 stayed ฿100.00 instead of ฿223.45 at 2200ms). Restored test.fixme; framework and timeout unchanged.
  Final gates 2026-11-21: TypeScript exit 0; Vitest 434 passed / 34 skipped; production build exit 0 (sandbox EPERM on first attempt, elevated build passed); full production E2E run once, 197 passed / 4 skipped / 0 failed, including Honey 28/28 with --update-snapshots=none and no baseline changes. Separate JODSA_UX_MATRIX=1: 112 captures / 0 rule failures; disposable deletion verified Auth 404. DS-6 N2..N7 verified already fixed (cb7bb28, 791309f, d47e5ac, 7389703, 594ae71, 2d8ac64); SPEC-4 small fixes: 8472b34, 2e8e26e, 5a46aa9. RV-UX-4 remains quarantined; no images opened, migrations, workspace scripts, subagents or push.
  **Claude review 2026-11-21 (`4d43a4a`):** fixture change read and accepted (qa-* user, cascade delete, filtered service-role checks only, 2200 ms unchanged). Re-ran tsc exit 0, vitest 434/34 skipped, build exit 0; E2E/matrix counts taken from Codex, not re-run. Stays open and parked: the flake survives a clean fixture (4/5), so leakage is ruled out and refresh timing is the remaining suspect.

## [COPY-POLISH-20261118] Thai UI copy, 49 strings — APPROVED 2026-11-18

Source: `design-studio/reviews/jodsa/2026-11-18-copy-polish/final-th-changes.json`. Gemini drafted
it; Claude restored meaning in 7 strings (rich-text tag, licence/no-simulation disclaimer, "do not sell
just because it rose", direct vs look-through, total-loss wording, email, onboarding). Codex `87830c0`.
Claude re-derived: th.json changes exactly the 49 approved keys and no others; en.json untouched;
the test edits are only text swaps plus one added `<strong>` assertion; the light-sessions baseline
diff is text-only (subtitle 3 lines -> 2); tsc 0; vitest 419/34. E2E and visual runs were taken from
Codex's report, not re-run. Not covered: hardcoded strings outside `messages/`, and the long helper
copy that DS-10/12/13 will cut.

## [DS-AUDIT-20261118] Mobile density, hierarchy and Honey consistency — 2026-11-18

**From:** design-studio · **Status:** OPEN — CHANGES · **Severity:** 1 H / 6 M / 0 L.
**Reviewed:** production build of `1794da0`, CSS viewport 375×812, Thai, light + dark,
test user A. Application code was read only. Full review, coverage/limits and evidence:
`design-studio/reviews/jodsa/2026-11-18-mobile-audit/README.md`.
**Exclusion:** FB-1–FB-4 remain with their current implementer; do not duplicate them.

**Implementation handoff (2026-11-18): FB-1–FB-4 and DS-8–DS-14 implemented; awaiting independent re-check. Overall gates RED: final full production E2E 161 passed/1 M13 Overview-refresh failure. TypeScript/build pass; Vitest 422/34 skipped; Honey 28/28 with updates disabled; 34 after images in root commit 8da0d34. M13 security isolation passes 3/3 with --no-deps; the unchanged sync assertion remains unresolved. Review a643b50..11eb1ed. Full results, exclusions and evidence: project/jodsa/docs/postmortems/2026-11-18-mobile-ux.md.**

### Invest — Holdings / holding detail

- [x] **DS-8 [H] Missing values masquerade as a zero total; the note outweighs the figure.**
  - Implementation DS-8 (2026-11-18): Pass the already-computed Overview totals to Holdings; present no total when no valued holding exists, with a stacked short missing/FX status. Validation: Three new unit regressions RED then GREEN; shared portfolio suite 30/30 and typecheck passed. No second valuation or FX arithmetic. Awaiting independent re-check.
  Holdings shows `≈ ฿0.00`, beside a multi-line “uses cost” note, while Overview shows
  `฿100,000.00` for the same six A holdings. Use the same valuation eligibility/fallback
  as Overview, or show `—` with a short missing-value state when no meaningful total is
  available. Do not format missing as zero. Stack one shortened status below a
  full-width label/amount instead of balancing two unequal text columns. Keep valuation
  policy in detail. Read-only trace: `project/jodsa/app/(app)/invest/invest-client.tsx:576–599`.
  **Claude review add-on (2026-11-18):** the same total also sums `current_value_minor`
  across currencies and labels it THB (`getHoldingDisplay` returns the raw value in the
  holding's own currency, `lib/invest/portfolio.ts:441`), so a $267.96 USD holding would
  count as ฿267.96. The DS-8 fix must convert with the same FX path Overview uses; add a
  unit test with one THB and one USD holding.
  Screenshots: `design-studio/reviews/jodsa/2026-11-18-mobile-audit/light-invest-holdings.jpg`,
  `design-studio/reviews/jodsa/2026-11-18-mobile-audit/dark-invest-holdings.jpg`,
  `design-studio/reviews/jodsa/2026-11-18-mobile-audit/light-invest-overview.jpg`.
- [x] **DS-9 [M] Missing-value prose takes display-number emphasis in holding detail.**
  - Implementation DS-9 (2026-11-18): Reserve display size for the amount or dash; show missing-value status at 14px, preserving cost and edit action. Validation: Shared holding tests remain 30/30; source verifies separate text-sm status; 14px status asserted in the 34-image production capture job. Awaiting independent re-check.
  `ยังไม่ได้อัปเดตมูลค่าปัจจุบัน` fills two 36px lines and dominates cost/trades/actions.
  Reserve display size for the amount or `—`; shorten the status to `ยังไม่ระบุมูลค่า`
  at 14px and retain the existing cost line/edit action. No extra explanatory panel.
  Screenshots: `design-studio/reviews/jodsa/2026-11-18-mobile-audit/light-holding-detail.jpg`,
  `design-studio/reviews/jodsa/2026-11-18-mobile-audit/dark-holding-detail.jpg`.

### Invest — Monthly plan

- [x] **DS-10 [M] Explanations and target setup bury the monthly-money task.**
  - Implementation DS-10 (2026-11-18): Keep a short collapsed summary; require opening the full unchanged disclaimer and acknowledging it before generation; put money/currency before all six targets. Validation: Typecheck and two targeted dev tests passed: acknowledgement/input order and FB-2 classification. Updated shared plan helper preserves all behavioral assertions. Awaiting independent re-check.
  The full disclaimer, another paragraph and six target fields consume almost the first
  viewport. Keep one visible decision-support/no-auto-trading line, with the full
  disclaimer expandable before generation; move money/currency immediately below it.
  Follow with the six targets, replacing their paragraph with `รวมต้องได้ 100%` beside
  the heading. Preserve the acknowledgement and full disclaimer. This is a proposed
  presentation amendment to the brief, not authorization to remove risk information.
  Screenshots: `design-studio/reviews/jodsa/2026-11-18-mobile-audit/light-invest-plan.jpg`,
  `design-studio/reviews/jodsa/2026-11-18-mobile-audit/dark-invest-plan.jpg`,
  `design-studio/reviews/jodsa/2026-11-18-mobile-audit/dark-invest-plan-bottom.jpg`.

### Invest — Overview / header

- [x] **DS-11 [M] Utilities precede the focal metric; Add misses Honey's 44px target.**
  - Implementation DS-11 (2026-11-18): Show summary before utilities, make snapshot ghost with short text and unchanged aria-label, and use the 44px Add variant. Validation: Targeted dev E2E 1/1 passed: metric order, ghost action, full accessible name and measured Add height. Awaiting independent re-check.
  Two equal-weight utilities lead the summary, while the main Add measures 40px high
  (Honey Primary M = 44px). Move utilities after the summary, demote snapshot to ghost
  and shorten its visible caption to `เก็บยอด`, preserving its accessible meaning.
  Use the 44px primary variant for Add. No new menu is needed for just two actions.
  Screenshots: `design-studio/reviews/jodsa/2026-11-18-mobile-audit/light-invest-overview.jpg`,
  `design-studio/reviews/jodsa/2026-11-18-mobile-audit/dark-invest-overview.jpg`.
  Measurements: `design-studio/reviews/jodsa/2026-11-18-mobile-audit/measurements.json`.

### Settings

- [x] **DS-12 [M] Optional configuration fills several viewports before basic account actions.**
  - Implementation DS-12 (2026-11-18): CSV, Vision and Push use state summaries; Language and Theme stay open. Vision cost, restrictions and privacy remain before key entry; destructive warning retained. Validation: M11/M12 5/5 plus disclosure/privacy-order test 1/1 passed; final item regressions passed; overall full gate RED on M13 refresh (see handoff). Awaiting independent re-check.
  CSV filters, inactive Vision key entry/instructions and push scheduling are all
  expanded. Retain Language/Theme, then collapse CSV, Vision and Push behind a short
  state. Expand filters on export; reveal Vision key/restriction instructions when
  enabling it, keeping billing/privacy/restriction information before key entry.
  Shorten CSV helper to `ส่งออกรายการเป็น CSV`; preserve the destructive warning.
  Screenshots: `design-studio/reviews/jodsa/2026-11-18-mobile-audit/light-settings.jpg`,
  `design-studio/reviews/jodsa/2026-11-18-mobile-audit/light-settings-middle.jpg`,
  `design-studio/reviews/jodsa/2026-11-18-mobile-audit/light-settings-bottom.jpg`,
  `design-studio/reviews/jodsa/2026-11-18-mobile-audit/dark-settings.jpg`.

### Sessions

- [x] **DS-13 [M] The list front-loads QR instructions even for split trips, then repeats them when empty.**
  - Implementation DS-13 (2026-11-18): Sessions remove the populated instruction paragraph, use one action-led empty prompt, and retain the short slip/not-bank-verified note. QR copy stays in the payment-type choice. Validation: Targeted empty/populated/payment-choice E2E 1/1 passed; final item regressions passed; overall full gate RED on M13 refresh (see handoff). Awaiting independent re-check.
  Remove the populated-list instructional paragraph. Keep one short action-led empty
  prompt; place QR-specific copy with the existing payment-type choice. Retain a short
  “recorded from slip / not bank-verified” notice where slips/totals appear.
  Screenshots: `design-studio/reviews/jodsa/2026-11-18-mobile-audit/light-sessions-populated.jpg`,
  `design-studio/reviews/jodsa/2026-11-18-mobile-audit/light-sessions-empty.jpg`,
  `design-studio/reviews/jodsa/2026-11-18-mobile-audit/dark-session-detail.jpg`.

### Shared navigation

- [x] **DS-14 [M] Dark active glyph is pale ink on honey.**
  - Implementation DS-14 (2026-11-18): Only the active navigation SVG uses primary-foreground; labels retain foreground. Validation: RED reproduced the wrong computed icon color; GREEN SVG/label color test 1/1 passed. Unit suite 422 passed/34 skipped; final item regressions passed; overall full gate RED on M13 refresh (see handoff). Awaiting independent re-check.
  The active Home/More SVG inherits foreground ink on a honey pill, losing the
  brown-on-honey contrast the FAB already has. Apply `--primary-foreground` to only
  the active SVG; keep the label's ink color and existing pill. Read-only trace:
  `project/jodsa/components/app-nav.tsx:78`.
  Screenshots: `design-studio/reviews/jodsa/2026-11-18-mobile-audit/dark-home.jpg`,
  `design-studio/reviews/jodsa/2026-11-18-mobile-audit/dark-more.jpg`,
  `design-studio/reviews/jodsa/2026-11-18-mobile-audit/light-home.jpg`.

**Acceptance:** recapture the cited surfaces at 375×812 in both themes with A; preserve
existing actions, six target classes, money semantics, privacy and risk/trust notices.
Check theme, settled tab/sheet state, 44px Add and the no-valuation state explicitly.
**Not inspected / limits:** payment-session detail requires a receiving QR absent from A;
populated recurring/confirmation, reconciliation after start, QR upload, custom-asset
creation, generated-plan detail, error states, destructive flows and every edit variant
were not comprehensively inspected. Coverage is enumerated in the review. This is not
an exhaustive behavioral or accessibility certification. Chrome captures a 375×811 JPEG
for the verified 375×812 CSS viewport. Initial localhost navigation accidentally reused
a non-A session; it was stopped without saving an image or mutating data. All saved app
evidence is A-only on the separate 127.0.0.1 origin. Only existing E2E helpers seeded A.

## [OWNER-FB-20261118] Invest page bugs and text density — 2026-11-18 · from owner (phone), triaged by Claude
- [x] **[FB-1] H — "เพิ่มสินทรัพย์" in the page header does nothing on the ภาพรวม and แผนรายเดือน tabs.** Root cause (verified in code): `invest-tabs.tsx` dispatches `window` event `jodsa:holding-add`, but the only listener is inside `InvestClient`, which mounts only on the ถือครอง tab. Fix: own `addOpen` state in `InvestTabs` and render the add sheet there, so it works from every tab (or switch to the holdings tab and open it). E2E: click the header button on all three tabs and assert the sheet opens.
  - Implemented 2026-11-18; parent-owned sheet, production RED→GREEN regression on all three tabs. Awaiting independent re-check. Record: `project/jodsa/docs/postmortems/2026-11-18-mobile-ux.md`.
- [x] **[FB-2] H — horizontal overflow on แผนรายเดือน at phone width.** `plan-client.tsx:302`, the classify row is one non-wrapping flex row (long asset name + Select + "บันทึกการจัดประเภท" button), so the button runs off the screen and the whole page shifts sideways. Fix: stack it (name on its own line; select + button below, full width), `min-w-0` on flex children.
  - Implementation FB-2 (2026-11-18): Stack the long asset name, full-width picker and save action; bound flex children. Validation: Production RED: right edge 467.109375 > 375; targeted dev regression GREEN 1/1 and final full-production regression passed. Awaiting independent re-check.
- [x] **[FB-3] M — guard the whole class of bug.** Add a production E2E that, at 375×812, visits every signed-in page and every tab (invest ×3, budgets tabs, settings, …) and asserts `document.documentElement.scrollWidth <= clientWidth` and that no visible button is clipped past the viewport's right edge. Make it a standing regression.
  - Implementation FB-3 (2026-11-18): Add a standing 375x812 both-theme guard for signed-in routes, nested group/trip pages, all budget/invest tabs and add sheets. Validation: Final production standing guard passed in both themes, including a seeded recurring confirmation route; redirects and 404 headings are rejected. Awaiting independent re-check.
- [x] **[FB-4] M — too much helper text (owner: "ลายตา").** The INVEST-ENTRY-UX hints (requested by Claude) put one line under every field. Keep at most one short hint visible: price only (the most error-prone). Move the rest into the existing collapsible "กรอกจากใบยืนยันคำสั่งซื้อยังไง?" panel. Keep the check line. The owner also reports unbalanced layouts on some pages; that part waits for a design pass.
  - Implementation FB-4 (2026-11-18): Keep only price guidance beside fields; move quantity/date/FX/fee/check explanations to the existing guide and retain numeric checks. Validation: Entry UX dev regression passed 2/2, including THB fee conversion, buy/sell totals and four locale/theme variants. Awaiting independent re-check.

## [INVEST-ENTRY-UX] Make manual investment entry self-explaining — 2026-11-18 · from owner via Claude

**Claude review 2026-11-18 (`c5d3d13`, `a95815b`, `02a5742`, `f9ab73a`): APPROVED.** Re-derived: raw tsc 0; Vitest 419/34; `pnpm build` 0; production E2E in one run (entry-ux 2, invest-m1 6, m3 5, m5 9, c2 6, ballast 7, honey-visual 28, setup 1) = **64 passed**. C2 and ballast pass together with no fixture prep, so the order dependency Codex reported did not reproduce here. `tradeTotalMinor` is shared by `computeCostBasis` and the check line, so they cannot drift. The refactor does not change behaviour. `feeFromBaht` does exact bigint half-up rounding (checked by hand: 4.06 THB at 33.80 → 0.12 USD). The fee input is unnamed and a hidden `fees` field submits the asset-currency value. Raw-diff scan found no owner numbers, account numbers or names; the examples are invented.
- L: the honey-visual baselines do not cover the invest forms, so the new hints, toggle and check line have no visual snapshot. The owner should look at them on a phone once.

### Implementation handoff — 2026-11-18, ready for independent review

- [x] Implemented in `c5d3d13` (shared totals/fee conversion), `a95815b`
  (forms/hints), `02a5742` (production UX tests and malformed-fee guard).
  Review **`839bfc7..02a5742`**, **9 files, +347/-56**. Key seams: exact THB-to-asset
  fee rounding; `tradeTotalMinor` shared with server cost basis; visible fee input
  versus canonical hidden fees; FX clearing; unchanged funded-buy cash semantics.
- The shared entry fields cover add holding and buy/sell/dividend/fee entry, keep
  existing field ids/action names, add transaction FX, currency-labelled fees,
  generic-first th/en Dime source hints, and a collapsed text mapping table.
  Holding edit and bulk price updates explain the current-value source too.
  Buy checks add fees; sell checks subtract them to show net proceeds. THB is an
  approximation using the existing FX helper. No schema/server-action changes.
- The THB fee switch is disabled/explained without positive FX. Clearing FX while
  using THB preserves the last converted asset fee, turns THB mode off, and disables
  it. Zero/coupon fees remain valid. A browser regression found comma-only text
  passed the initial input pattern (RED: validity true, expected false); the final
  pattern requires digits/proper thousands groups, preventing invalid THB fees from
  silently becoming zero. That same regression and canonical DB fee checks now pass.
- All examples are invented (including the supplied 0.5000000 / 100.00 / 0.12 / 34.00
  example). No private owner corpus, numbers or screenshots were read or committed.
  No new dependency, migration or push.

Fresh final checks: raw `rtk proxy npx.cmd tsc --noEmit --incremental false` exit 0;
`pnpm build` exit 0 (existing unused-import/variable warnings); Vitest **419 passed /
34 skipped**, **45 files passed / 1 skipped**. The 34 skips are the existing RLS
integration unit file gated by missing TEST_* environment variables. Five new unit
tests cover THB conversion, missing/invalid FX, rounding, zero fees, and buy/sell
check totals against `computeCostBasis`.

Production (`JODSA_E2E_PRODUCTION=1`, port 3100), final build, per-file runs:

| Spec | Passed | Skipped |
| --- | ---: | ---: |
| invest-entry-ux | 2 | 0 |
| invest-m1 | 6 | 0 |
| invest-m3 | 5 | 0 |
| invest-m5 | 9 | 0 |
| c2-invest-divest | 6 | 0 |
| ballast | 7 | 0 |
| honey-visual | 28 | 0 |

**63 behavioral/visual tests passed**, plus initial A/B setup **1 passed**. New UX
tests verify normalized fees/FX in A's ledger, buy/sell totals, missing/cleared FX,
Thai/English and light/dark at 390×844, mapping-table visibility and no overflow.
Honey ran with `--update-snapshots=none`. **Changed baseline files: none** (the
existing Honey invest surface is the list, not these opened forms).
Post-run check: zero project Next/Playwright processes and zero listeners on
3000/3100. Tracked evidence/baselines are unchanged; pre-existing untracked evidence
was not staged.

**Existing test precondition to review separately:** the extra ballast run directly
after C2 timed out on the Thai language button because C2 cleanup leaves A with no
accounts, so the first-account onboarding dialog blocks Settings. The run was stopped;
no assertion was changed. Honey's normal fixture then seeded A's accounts, and the
unchanged ballast spec passed all 7 tests. Local failure artifacts are ignored under
`.playwright/invest-entry-ux-2026-11-18/ballast-precondition/`. This is a setup-order
assumption, not an investment-entry assertion failure; standalone ballast should
establish its own first-account prerequisite in a separate test-maintenance task.

The owner parked M2 (OCR) and asked for the manual forms to teach the user what to type. Claude compared the
add-holding / add-transaction / edit-holding forms in `app/(app)/invest/invest-client.tsx` with Dime's
order-detail and holdings screens (private corpus in qa-lab). Where users get stuck:
- **Price:** the broker shows two "price" lines (`ราคา: ใช้ราคาตลาด` and `ราคาที่ได้จริง`). Only the second is correct.
- **Qty:** the broker calls it `จำนวนหุ้น`, with up to 7 decimals. Our label is `จำนวนหน่วย`.
- **Fees (biggest trap):** `ค่าธรรมเนียม` shows no currency. For a buy, the broker shows commission and VAT **in THB**;
  for a sell, the fees are **in USD** (and a coupon can cancel the commission). The field is stored in the asset
  currency, so a user who types the THB commission gets a cost basis that is wrong by about 34×.
- **Date:** the broker shows `วันที่ส่งคำสั่ง` and `วันที่คำสั่งสำเร็จ`. Use the completion date.
- **FX:** the broker prints `อัตราแลกเปลี่ยน 1 USD = xx.xx THB` on buys. Our hint does not say where to find it.
- **Cash out of the account:** this should equal the large THB total at the top of a buy order, which includes fees.
- **Current value (edit holding / update prices):** comes from `มูลค่าสินทรัพย์ (USD)` on the holdings list.

Deliverable:
1. Every field above gets a one-line hint naming where the number comes from, generic first, then the
   broker term, e.g. "ราคาที่ซื้อได้จริงต่อหุ้น (ใน Dime คือ 'ราคาที่ได้จริง')". th + en.
2. The fee label shows its currency (`ค่าธรรมเนียม (USD)`). Add a small "กรอกเป็นบาท" toggle that converts
   THB → asset currency with the FX field (disabled and explained when FX is empty).
3. A live **check line** under the numbers: `qty × price + fees = 50.12 USD ≈ 1,704.08 ฿` (invented example), recalculated as the
   user types, with the hint "ควรตรงกับ 'จำนวนเงิน (USD)' และยอดบาทในหน้ารายละเอียดคำสั่ง". This is the
   main way to catch typos. Use integer-minor arithmetic like the rest of the module.
4. A collapsible "กรอกจากใบยืนยันคำสั่งซื้อยังไง?" panel with a text mapping table (no screenshots).
5. **No real owner numbers or screenshots in this public repo.** Examples use invented values only
   (e.g. qty 0.5000000, price 100.00, fee 0.12, FX 34.00).

Acceptance: hints render in th/en, light and dark; the THB-fee toggle converts correctly (unit tests, including
FX empty and rounding); the check line matches the server-side cost-basis maths for buy and sell (unit test
against the same helper); existing invest E2E stays green; honey-visual baselines change only for the invest
forms on purpose; no schema change.

## [M13-STEP3] Private Broadcast live-sync — ready for independent review, 2026-11-18

### RV-M13-4 fix handoff — 2026-11-18

- [x] Implementation fixed; awaiting independent re-check. Regression commit
  `b394592`; fix and this record are in the following commit. Review base:
  `b706fe1`, head: this fix commit; seams: `editing()` and the new invest E2E.
- **Root cause / mechanism:** `editing()` included bare `form`, confusing an idle
  inline action form with active editing. The snapshot form on invest Overview
  kept the queue blocked, so its 500ms retry could never refresh server data.
  Earlier coverage only used transactions and its transient dialog; it missed
  permanent forms on invest/plan.
- **Fix:** remove only bare `form`. Visible dialogs/alertdialogs (including sheets),
  busy elements, focused fields and pending same-origin writes still defer refresh.
  Optional focus optimisation is unchanged in this bounded fix.
- **Reproduction / validation:** new A-only production E2E opens invest Overview,
  verifies the snapshot form is visible and no dialog is open, then funds a buy
  through `record_buy_with_cash` on the authenticated test client. Before the fix:
  expected `฿323.45`, received stale `฿200.00` at 2200ms (RED). With the fix: GREEN,
  portfolio value updates within 2200ms and no document navigation occurs.
  A preliminary test-authoring run used button instead of tab and timed out;
  it was corrected before the RED proof, and its exact A fixture ids were cleaned.
- **Fresh checks:** raw `rtk proxy npx.cmd tsc --noEmit --incremental false` exit 0;
  Vitest 414 passed / 34 skipped (44 files passed / 1 skipped). All skips are the
  existing RLS integration unit file's missing TEST_* environment gate. `pnpm build`
  exit 0 with existing unused-variable/import warnings. Production port 3100:
  sync **3/3**, isolation **3/3**, Honey **28/28 + setup 1/1**, no E2E skips.
  Existing transactions sheet deferral and lazy-chunk tests remain green.
  Honey ran with `--update-snapshots=none`; no baseline, migration or dependency changes.
  Post-run check: zero project Next/Playwright processes and zero listeners on
  3000/3100; tracked evidence unchanged. No push.

**Claude re-review 2026-11-18 (`b394592`, `8ad7afd`): M13 APPROVED.** RV-M13-4 fixed: the bare `form` selector was dropped (one-line change), and a new `/invest` E2E covers a page that always renders an inline form and still updates live with no navigation. Re-derived: raw tsc 0; Vitest 414/34; `pnpm build` 0; production E2E `m13-realtime-sync` 3 + `m13-realtime-isolation` 3 + `honey-visual` 28 + setup = **35 passed**. The two L notes below stay open as non-blocking.

**Claude review 2026-11-18 (`649f9b3`, `e33db5b`, `27eee6a`): CHANGES NEEDED (one M).** Re-derived: raw tsc 0; Vitest 414/34; `pnpm build` 0; production E2E `m13-realtime-sync` + `m13-realtime-isolation` + `honey-visual` **34 passed** (setup + 2 + 3 + 28). Design is sound: lazy chunk after hydration, private `user:<uid>` channel on the authenticated client, 500 ms coalescing, reconnect reconciles on SUBSCRIBED, Serwist `reloadOnOnline: false` so no full reload, no mount on /pay.
- **[RV-M13-4] M — `editing()` treats ANY visible `<form>` as "user is editing", so live-sync never fires on pages with a permanent inline form.** `/invest` (`portfolio-dashboard.tsx:297`, the snapshot `<form action={snapAction}>` button is always rendered) and the plan page (`plan-client.tsx:401`, an inline form inside a Card) keep `blocked()` true forever, so a queued refresh retries every 500 ms and never runs. The E2E only exercises `/transactions`, which has no inline form, so it does not catch this. Fix: drop the bare `form` selector; defer only on an open dialog/alertdialog/sheet, `[aria-busy="true"]`, a focused text field, or a pending same-origin write. Add an E2E on `/invest` (or another page with an inline form): a DB change made while that page is open and no dialog is open must show up within ~2 s.
- L: `resume` runs on every window `focus`, so each click back into the window triggers a refresh even when nothing changed. Consider refreshing on focus only if the channel had dropped or an event was queued.
- L (note, not a change): the global `window.fetch` wrapper is the riskiest part of this feature. It is restored on unmount and only counts same-origin non-GET requests. Keep it covered by the existing optimistic-flow specs.

Gate prerequisite: `386c920` records 0016 applied and Broadcast isolation passed.
Implementation commits: `649f9b3` (500ms queue + three unit tests), `e33db5b`
(subscriber, dynamic loader, authenticated layout and online reconciliation).
Review coordinates: `386c920..e33db5b`, 6 files / 130 insertions; additionally
review `tests/e2e/m13-realtime-sync.spec.ts` in this handoff commit.

The authenticated `(app)` layout mounts a small client loader; Next's `ssr:false`
dynamic import runs only after hydration. The subscriber uses the browser session,
private `user:<uid>` Broadcast topic, and server-rendered data via router.refresh.
It removes its channel when hidden/offline/unmounted, reconciles on SUBSCRIBED
(including reconnect), and coalesces bursts. Same-origin mutation fetches remain
pending through their streamed response body; visible dialogs/busy states or active inputs
hold one pending refresh. No guest `/pay` mount, service-role use, migration or new dependency.

Important integration seam: Serwist defaults to location.reload on `online`, which
the no-navigation E2E caught after the data assertions had passed. `reloadOnOnline:
false` lets the subscriber reconcile instead; no SW cache strategy was changed.
Check subscription lifecycle, mutation/form gating, and this reconnect seam.

Fresh verification (production port 3100, JODSA_E2E_PRODUCTION=1):
- Raw `rtk proxy npx.cmd tsc --noEmit --incremental false`: exit 0. A concurrent
  earlier attempt ran out of memory; the separate rerun passed.
- `rtk proxy pnpm -s vitest run`: 414 passed / 34 skipped, 44 files passed / 1 skipped.
  All 34 skips are the existing RLS integration unit file: its TEST_SUPABASE_*
  and TEST_USER_* environment gate is not configured in this unit-test run.
- `rtk proxy pnpm build`: exit 0, existing unused-import/variable warnings only.
- `m13-realtime-sync.spec.ts --project=chromium --no-deps`: 2 passed / 0 skipped.
  Two fresh A contexts: UI add/edit/delete propagation (2200ms assertion limits),
  queued refresh while a sheet is open, offline/online reconciliation with one row,
  and zero reader document navigations. Fixtures are removed by their created ids.
- `m13-realtime-isolation.spec.ts --project=chromium --no-deps`: 3 passed / 0 skipped
  (accounts, transactions, budgets); original hostile-channel/injection checks unchanged.
- Full `honey-visual.spec.ts --project=chromium --update-snapshots=none`:
  28 passed / 0 skipped plus setup 1 passed. No baseline updates.

Bundle proof: production chunk `7052.b25d297981ef0242.js` contains the subscriber.
The second sync E2E holds all initial JS requests before hydration and asserts this
chunk is absent, then releases hydration and asserts its request and mount marker.
Only A/B sessions were used. Post-run process/port check found no project Next or
Playwright node process and no listener on 3000/3100. Tracked evidence/baselines
are unchanged. No push. Awaiting independent review, not a self-approval.

## [M13-BROADCAST-GATE] Owner chose private Broadcast — awaiting 0016 authorization

**Claude review 2026-11-17 (`e854a6c`, `d8097bf`).** 0016 OK: sha `4d9e26ab…f5986b` re-derived and matching. It drops the three tables from the publication (closes the 0015 DELETE leak), adds a SECURITY DEFINER trigger fn (`search_path=''`, owner postgres, EXECUTE revoked from public/anon/authenticated) that sends `{table, op, id}` only to `user:<owner>` with private=true, and wraps each send so a realtime error cannot roll back a ledger write. It adds one SELECT-only policy on realtime.messages and no INSERT policy. The apply script refuses without the flag (exit 1) and asserts the publication drop, policy shape, fn privileges, the trigger tgtype 29 on all three tables, and that RLS/identity are unchanged. Raw tsc 0; Vitest 404/34. The gate spec has a warm-up probe (fixes the run-1 race), checks the exact payload keys, has a hostile private join on `user:<B>`, and covers injection over WS and the HTTP fallback.
- **2026-11-17 GATE PASSED.** Script fixed in `1a67542` (SQL and sha unchanged; review OK). Claude applied 0016 under the owner's authorization: `{"sqlSha256":"4d9e26ab…","realtimeSendWarns":true,"triggerExceptionsSwallowed":true,"broadcastPolicies":1,"postgresChangesRemoved":true}`. The 0015 postgres_changes leak is closed (tables are no longer in the publication). Gate spec `m13-realtime-isolation` (`08d3df6`, `--no-deps`): **3/3 passed, twice in a row** (accounts, transactions, budgets). Covered: own events delivered; no cross-user events; private hostile join on `user:<B>` gets nothing; public `user:<B>` gets nothing; WS and HTTP injection never reach B. **Codex may now build Step 3 (the subscriber feature).**
- **[RV-M13-3] H — `apply-0016-approved.cjs` cannot pass; blocks the gate.** RESOLVED `1a67542`. Owner authorized 0016 in chat (2026-11-17). Claude ran the script twice; both runs failed with `PUBLICATION_DROP_MISMATCH` (`+ Result(0) [] / - []`) and rolled back. Run 2 passed the `0016_ALREADY_APPLIED` check, so the database is unchanged. Cause: `assert.deepEqual` (strict) compares the postgres.js `Result` (an Array subclass) with a plain array, so even equal content fails. Fix: normalise query results to plain values before comparing (e.g. map members to `schema.table` strings, `[...rows]`/JSON round-trip for tables/publication). Check the later asserts for the same trap: `policy.roles` (a `name[]`, which may come back as `"{authenticated}"` or a Result-like array) and the `after.tables`/`after.publication` comparisons. Run the after-snapshot comparisons against a fake `Result` in a unit test. The SQL and its sha must not change.
- **[RV-M13-2] M — add a public-channel attempt to the gate before it runs.** RESOLVED `08d3df6`. The hostile subscriber joins `user:<B>` only with `private: true`. Also have A join `user:<B>` with `private: false` (a public channel on the same topic name) and assert it receives none of B's trigger messages, and that a public `send` from it never reaches B's private channel. That is the cheapest way for an attacker to try, and the current spec does not cover it.

2026-11-17: 0015 was applied and the postgres_changes gate proved foreign PK-only
DELETE delivery. Owner chose database Broadcast instead. Prepared (NOT applied)
`0016_realtime_broadcast.sql`, SHA256
`4d9e26abe799c3579f1bf982587223e472b215839fa2a4d0760b1a2e70f5986b`.
It removes the three public tables from supabase_realtime, installs one postgres-owned
trigger function with empty search_path and trigger-only EXECUTE, emits only table/op/id
to private per-user topics, and sends both topics on ownership changes. Each send has
its own swallowed exception block so realtime failures cannot abort a user write.
Rollback SQL is in the migration; intentionally does not restore the leaking publication.

Official sources checked: https://supabase.com/docs/guides/realtime/broadcast shows
realtime.send(payload jsonb, event text, topic text, private boolean), and
https://supabase.com/kb/troubleshooting/realtime-warn-sending-broadcast-message describes
send insert failures as warnings. A read-only pg_proc check on this project returned
signatureExists=true, result=void, language=plpgsql, exceptionRaisesWarning=true;
no user rows queried. apply-0016-approved.cjs rechecks the exact regprocedure, return
and exception/RAISE WARNING definition before mutation. It fails closed on mismatch.
Before/after assertions preserve RLS, replica identity and unrelated publication membership;
pre-existing realtime.messages policies require separate review. After apply only the
authenticated SELECT topic+extension policy may exist, with no client INSERT policy.

Rewritten standing spec has private A/B channels, A's unauthorized B-topic subscription
and send attempt, raw payload retention, exact minimal payload keys, bidirectional
foreign-id checks, own INSERT/UPDATE/DELETE controls and 5s isolation windows. Both sockets
warm up through observable throwaway writes before measured operations (no fixed settle).
Cleanup uses only created ids. Run only after Claude applies 0016 with owner authorization.

Offline verification: raw npx tsc exit 0; Vitest 404 passed / 34 existing RLS tests skipped;
pnpm build exit 0; apply script syntax passes and no-flag invocation rejects before credentials/connection.
Feature subscriber, refresh coalescing/deferral, production sync/offline/bundle E2E and
honey-visual remain gated on successful live Broadcast isolation. No push or apply.

## [M13-GATE] Realtime publication and DELETE isolation — awaiting owner authorization, 2026-11-17

**Claude review 2026-11-17 (`3e4b58d`, `eb05b35`).** Migration OK: sha256 `fa2f1586…49eb7` re-derived and matching; idempotent; replica identity untouched; script refuses without the flag (`EXPLICIT_APPLY_REQUIRED`, exit 1); before/after assertions cover publication options, RLS, replica identity and membership. Raw tsc 0. Rollback if ever needed: `alter publication supabase_realtime drop table public.transactions, public.accounts, public.budgets`.
- **2026-11-17 gate result — FAILED on DELETE (owner decision needed).** Owner authorized 0015 in chat; Claude applied it (`apply-0015-approved.cjs`, sha `fa2f1586…49eb7`, publication now has public.accounts/budgets/transactions, replica identity unchanged). Gate spec at `0c79392`, two runs:
  - Run 1: no leak; `accounts` failed the positive control "A unfiltered must receive its own INSERT" (10 s). Looks like a subscribe warm-up race; the spec needs a short settle after SUBSCRIBED or a retry-free warm-up event.
  - Run 2: INSERT and UPDATE isolated on both A channels, but **B's DELETE reached A's unfiltered channel**: `{"table":"accounts","eventType":"DELETE","new":{},"old":{"id":"<B's uuid>"}}`. Only the PK and commit time leak; no user_id, name or amount. This matches Supabase's documented behaviour (RLS cannot be applied to DELETE events). `transactions` and `budgets` were skipped (serial), so they are unverified but share the mechanism.
  - Publication left in place; no app code subscribes yet. Rollback: `alter publication supabase_realtime drop table public.transactions, public.accounts, public.budgets`.
- **[RV-M13-1] M — isolation spec tests the client filter, not RLS.** RESOLVED `0c79392`. Fix before running the gate.** Both subscribers pass `filter: user_id=eq.<uid>`, so a pass only proves Realtime honours the filter. The security property is that a client that **omits** the filter (anyone holding the public anon key plus any account) still never receives another user's rows. Add an unfiltered subscriber for A on each table (`{ event: '*', schema: 'public', table }`, no filter) next to the filtered one, and run the same foreign-event check on it. Keep the filtered positive controls. Note: with a filter and default replica identity, A's own DELETE may never arrive (the `old` record has only the PK, so `user_id=eq.` cannot match); if the filtered DELETE positive control times out, report that as a finding rather than loosening the assertion. The feature will then need the unfiltered channel plus the client-side user_id guard, or an invalidate-on-any-delete strategy.

Step 0 only: `db/migrations/0015_realtime_publication.sql` adds transactions,
accounts and budgets to supabase_realtime idempotently. No REPLICA IDENTITY change.
SHA256: `fa2f15864823591ad6ffdf42a399f0632df05a657aa2dc41b8e9427e55349eb7`.
Pinned `scripts/apply-0015-approved.cjs` requires `--apply-owner-approved-0015`,
checks target project and catalog before/after in one transaction, preserves existing
publication members/options, RLS flags and replica identities. NOT applied.

Standing spec `tests/e2e/m13-realtime-isolation.spec.ts` uses A/B authenticated
websockets with user_id filters. It creates only test rows, observes raw payloads
(no client-side guard), requires own INSERT/UPDATE/DELETE positive controls on both
sockets, checks A for B's row including PK-only old payloads for a 5s window per
operation, and deletes only the created ids. Serial mode stops subsequent tables
on failure. Any leak throws CROSS_USER_REALTIME_EVENT with the exact test payload.
Run only after authorization/application, with --project=chromium --no-deps to
avoid provisioning via global setup. No service-role reads or listUsers in spec.

Offline validation: raw npx tsc --noEmit --incremental false exit 0; apply script
node --check exit 0; invocation without flag exits 1 EXPLICIT_APPLY_REQUIRED.
No live isolation run yet: DELETE isolation remains UNKNOWN. No realtime feature,
publication application, production E2E, bundle check or visual run performed.
After gate passes, implement coalesced router.refresh (not TanStack cache changes),
visibility/focus lifecycle and mutation/form deferral, then remaining M13 tests.

## [M12] SPEC-3 BYO Vision OCR — ready for independent review, 2026-11-17

**Claude review 2026-11-17: APPROVED (code).** Re-derived on `bc84b78`: raw tsc 0; Vitest 403 passed / 34 skipped; `pnpm build` 0; production E2E `m12-vision` + `honey-visual` 33 passed (setup + 28 + 4). Read the full diff: key goes only in the `X-Goog-Api-Key` header to vision.googleapis.com; errors carry the status code only; every Vision failure falls back to Tesseract; only `add-slip-sheet` (host session, signed in) and `slip-queue` opt in, guest `pay-client`/`trip-client` stay on Tesseract (static test + E2E with a planted key); the E2E records app-origin URLs, headers and bodies, including a real server action, and finds no key. `findUserByEmail` signs in as A, no listUsers. Settings baselines: only the new section was added, in both themes. `extract.ts` untouched.
- Open, owner only: one real-key run (a slip Tesseract misreads must read correctly via Vision). Needs the owner's own restricted Google key; cannot be automated.
- L (non-blocking): `vision.ts` and `vision-settings.tsx` pack several statements per line; split them up the next time those files are touched.

Implemented browser-direct Vision TEXT_DETECTION with header-only key, original-image
JPEG downscale (2000px), 15s abort, safe status-only errors and Tesseract fallback.
Only authenticated add-slip/queue callers opt in; guest pay/trip remain default Tesseract.
Settings default OFF with explicit acknowledgement; removing a key clears key, enabled
and acknowledgement. No migration, dependency, server env or SW caching changes.

Validation: raw npx tsc --noEmit --incremental false exit 0; Vitest 403 passed / 34
existing RLS tests skipped; pnpm build exit 0; production M12 E2E 4/4 and honey-visual
28/28 (--no-deps to avoid provisioning B). E2E mocks Google and uses user A only.
Only light-settings-chromium-win32.png and dark-settings-chromium-win32.png updated
for the intentional Settings section. No real API key used. Chromium from the public
production /login origin could read HTTP 403 from an empty Google annotate POST with
an empty X-Goog-Api-Key header (no image): CORS/preflight worked for that probe;
successful OCR with a real restricted/billed key remains unverified. No proxy added.
Optional test-key button omitted. Review seams: opt-in/ack boundary, guest isolation,
key never reaching app-origin requests, original-image upload, fallback and settings.

## [RV-M10] Push notifications partial review (`6cdf694`, `ea9df1b`) — 2026-11-10 · from Claude review
**Status:** OPEN · **Severity:** H. Raw tsc 0, Vitest 375/34 skipped, but **`pnpm build` exits 1**, so these commits must not be pushed (Vercel deploys main). Migration 0014 is NOT ready for owner authorization: RV-M10-2 changes its schema. Codex's own open list (E2E, unit tests, skip flow) still stands on top of these.
- **RV-M10-1 (H) build red:** `@typescript-eslint/no-explicit-any` errors in `app/actions/notifications.ts` (2) and `app/api/cron/notify/route.ts` (6). Also `Attempted import error: 'web-push' does not contain a default export`, so `webpush.setVapidDetails` is undefined at runtime. **Fix:** `import * as webpush from 'web-push'` (or named imports); type the new tables (add them to `lib/supabase/types.ts` by hand to match 0014) and drop the `any` casts. `pnpm build` must exit 0.
- **RV-M10-2 (H) recurring push misses unmaterialized occurrences:** the cron selects `transactions` with `occurrence_date = today`, but materialization is lazy-on-read (`lib/recurrence/materialize.ts`, called only from dashboard and recurring pages). A user who has not opened the app today has no row yet, so the "จ่ายยัง?" push never fires, which is the whole point of type 2. **Fix:** in the cron, compute due-today dates from `recurring_rules` with the pure `generateOccurrenceDates`, minus `recurring_exceptions`. Key `push_deliveries` by `(user_id, rule_id, occurrence_date)` instead of `occurrence_id` (change 0014 now, it is not applied). The notification links to `/recurring/confirm?rule=<id>&date=<yyyy-mm-dd>`; that page runs `materializeOccurrences` for today under the user session, then offers Confirm / Skip on the real row.
- **RV-M10-3 (M) daily idempotency and multi-device:** `slot_at = now.toISOString()` is unique per call, so a scheduler retry in the same slot resends. And because the delivery insert runs per subscription, a user's second device hits the unique index and never gets the push. **Fix:** `slot_at` = the slot boundary (`<day>T12:00:00+07:00` / `T22:00`); insert one delivery per user, then send to every subscription of that user.
- **RV-M10-4 (M) subscription upsert vs RLS:** `push_subscriptions` has no UPDATE policy, so `upsert(onConflict: 'endpoint')` fails when the same user re-subscribes, and on a shared device the previous user's row cannot be replaced, so that user keeps receiving pushes on someone else's device. **Fix:** a SECURITY INVOKER-safe path, e.g. a SECURITY DEFINER `claim_push_subscription(endpoint, p256dh, auth)` with fixed `search_path`, deleting any row for that endpoint and inserting for `auth.uid()`, EXECUTE revoked from anon/public and granted to authenticated. Also remove the device's subscription on sign-out.
- **RV-M10-5 (M) settings UI:** `enabled` starts `false` even when the browser is already subscribed, so the button reads "subscribe" but tapping it unsubscribes. No try/finally (busy stays on after a throw), no message when permission is denied, and none of the required prefs controls (daily on/off, recurring on/off, quiet hours) persisted to `user_settings`.
- **RV-M10-6 (M) confirm page:** no Skip, hardcoded Thai, no th/en keys, shows nothing about which payment is being confirmed (rule name, amount, account), plain layout outside Honey tokens.
- **RV-M10-7 (L):** push bodies are hardcoded Thai regardless of the user's locale; `push_subscriptions` / `transactions` selects are unpaged; the guard test passes vacuously if its regex stops matching, so also assert it detects `app/api/cron/notify/supabase.ts`.
## [RV-M10-17] GitHub schedule never lands in the send window — 2026-11-16 · from Claude review
**Status:** FIXED in code 2026-11-17 (`f7be6cd`): new `vercel.json` with two daily crons, GitHub workflow now dispatch-only, config regression test; Claude re-ran Vitest 389/34 and build 0. **Not yet proven:** Vercel accepting the crons on this plan (watch the deploy) and a real push reaching a device. **Original finding (H):** Since `7672bcd` (six attempts a day) GitHub fired only **one scheduled run per half-day, 5 to 7 hours late**: 2026-11-12 21:49Z, 11-13 13:01Z and 21:23Z, 11-14 12:06Z and 19:53Z, 11-15 12:40Z and 20:21Z (Bangkok 04:49, 20:01, 04:23, 19:06, 02:53, 19:40, 03:21). All seven returned `{"sent":0,"slot":null}`, so the send path never ran and the Web Push delivery itself is still untested, not failed. The owner reports no notification and asks whether to switch to a native app; the evidence points at the scheduler, not at Web Push.
- Move scheduling to Vercel: `vercel.json` `crons` with two daily entries for `/api/cron/notify`, `0 5 * * *` and `0 15 * * *` (Vercel sends `Authorization: Bearer $CRON_SECRET` itself; daily schedules fit Hobby, which may fire anywhere inside the hour, still inside 12:xx/22:xx Bangkok). Remove the `schedule:` block from `notify-cron.yml` but keep `workflow_dispatch` for manual smoke tests. Update README. Watch the deploy: if Vercel rejects the cron config on this plan, fall back to an external scheduler (owner-created account) instead of GitHub.
- Separately the owner should press "ส่งแจ้งเตือนทดสอบ" once to prove device delivery without waiting for a slot.
- **CLOSED 2026-11-18:** owner reports the daily notification arrived at 12:55 Bangkok, so the Vercel cron fires in the 12:xx slot and sends end to end. RV-M10-17 fully proven.
- **Update 2026-11-17:** owner pressed "ส่งแจ้งเตือนทดสอบ" on the phone and the notification arrived. Real Web Push delivery (VAPID keys, subscription, SW `push` handler) is proven end to end. Still unproven: that a Vercel cron run fires in the 12:xx/22:xx slot and sends the daily summary; check after the first slot (owner report or Vercel → Settings → Cron Jobs).

## [RV-M10-16] GitHub dropped the first scheduled notify-cron run — 2026-11-12 · from Claude review
**Status:** RESOLVED 2026-11-12 (`9a54d22`): three attempts per slot (`7,27,47`), README updated; Claude re-ran Vitest 388/34 and read the new claim/release tests. Needs a push to take effect. **Original finding (M):** The 2026-11-12 05:05 UTC (12:05 Bangkok) scheduled run never happened: at 12:45 UTC `gh run list --event schedule` is empty, while the workflow (id 414859366) is `active` on `main` of a public repo and three `workflow_dispatch` runs succeeded. GitHub documents that scheduled runs can be delayed or dropped under load, especially near the top of the hour. One attempt per slot is therefore not reliable. Because the route claims each slot once (`push_deliveries` unique index), extra attempts inside the same Bangkok hour are harmless.
- Fire three attempts per slot, e.g. `cron: '7,27,47 5 * * *'` and `cron: '7,27,47 15 * * *'` (off the :00/:05 rush), keep `workflow_dispatch`, and update the header comment and README note. Add a Vitest case (or extend the delivery test) proving a second call in the same slot sends nothing and reports `skipped.alreadyClaimed`.

## [RV-M10-14] Live push sends 0 and nothing says why — 2026-11-11 · from Claude review
**Update 2026-11-11 (`4f7e057`, `db8a93f`):** diagnostics, step-specific messages and the session-scoped test button reviewed; raw tsc 0, Vitest 386 passed / 34 skipped, build exit 0, `m10-push` E2E passes on the production build. Pushed so the next scheduled run reports its cause. One leftover (**RESOLVED 2026-11-12 `67c0f8a`**: message fallback with redaction + test; Claude re-ran Vitest 387/34, build 0, honey-visual 29/29, reviewed the dark baseline):
- **RV-M10-15 (L) settings baselines stale again:** `honey-visual` `light settings` fails only because the new outline "ส่งแจ้งเตือนทดสอบ" button now sits beside "เปิดการแจ้งเตือน" (intended); the serial suite then skips 17. Update only `light-settings` and `dark-settings` and rerun the whole `honey-visual` spec. Also: `pushFailure` drops `error.message` for non-HTTP failures (e.g. a malformed key throws before any request), so a local failure reports `{statusCode:null, body:""}`; fall back to the redacted message when there is no body.

**Status (original):** OPEN · **Severity:** M. After the owner enabled notifications on a phone, two in-slot `workflow_dispatch` runs (43051860210 at 22:47, 43052329849 at 22:50 Bangkok) both returned `{"sent":0}`. Checked live without owner data: the VAPID public key is inlined in the settings bundle (`BFYtLd…cE20`), `/sw.js` is served with push/showNotification/notificationclick handlers and registers on `/settings`, and the CRON_SECRET matches (200 not 401). The cause cannot be told apart from outside because (a) `app/api/cron/notify/route.ts` swallows every `sendNotification` failure except 404/410 and returns only `sent`, and (b) `components/push-settings.tsx` maps every failure (unsupported browser, iOS not installed as PWA, missing key, subscribe rejection, save error) to one generic message. Reading the production tables to diagnose was blocked by the auto-mode classifier (owner data), so the fix is self-reporting, not a manual read.
- Cron response and logs must carry aggregate diagnostics, no endpoints or keys: `{ slot, users, devices, claimed, sent, failed: [{ statusCode, body (first 200 chars) }], skipped: { quiet, dailyOff, recurringOff, alreadyClaimed } }`, plus `console.error` per failure with the same fields.
- Settings must say which step failed (unsupported / not installed on iOS / permission denied / missing key / subscribe failed / save failed with the server message), and offer a **"ส่งแจ้งเตือนทดสอบ" / "Send test notification"** button: a server action that, under the user session, reads the user's own `push_subscriptions` (RLS) and sends one test push to each, returning the same per-device status codes. No service role, no migration.

## [RV-M10-SCHED] Push scheduler decision — 2026-11-11 · from owner via Claude
**Status:** DONE 2026-11-11. Workflow `467fcda` reviewed (secret via `env:`, `permissions: {}`, no third-party actions) and pushed; manual `workflow_dispatch` run 43051860210 at 15:47 UTC (22:47 Bangkok, inside the slot) returned `{"sent":0}` with the secret masked, so the GitHub and Vercel secrets match and the in-slot path ran clean with no subscribers. A real push to a device is still unproven. Originally: DECIDED, workflow OPEN for Codex. The owner chose **GitHub Actions** as the scheduler for `/api/cron/notify` instead of Vercel cron (Hobby limit unverified). Owner reports the 4 env vars are added in Vercel (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET`); the same `CRON_SECRET` goes into the repo's Actions secrets. Schedule `5 5 * * *` and `5 15 * * *` (12:05 / 22:05 Bangkok, minute 5 to avoid top-of-hour queueing; the route accepts the whole 12:xx / 22:xx hour and is idempotent). Known limits: GitHub can delay scheduled runs, and disables schedules after 60 days without repo activity. Still no `crons` in `vercel.json`.

## [RV-M10-R2] Re-review of the RV-M10 fixes (`8236aa0`, `945852f`, `2e095f2`) — 2026-11-10 · from Claude review
**Update 2026-11-10 (`519eec7`, `0731a88`, `9e76e67`):** RV-M10-8..10 fixed and re-derived: raw tsc 0, Vitest 382 passed / 34 skipped, `pnpm build` exit 0, 0014 sha256 `cedc59c9…a166` matches the pin, migration is additive only (3 new tables with RLS, 6 owner policies, 1 security-definer function with anon revoked). **0014 is ready for owner authorization.** One item left for the E2E run:
- **RV-M10-11 (L) E2E second-skip step cannot pass:** after the first Skip the confirm page renders the `alreadySkipped` status with no buttons, so `tests/e2e/m10-push.spec.ts` clicking `ข้ามรายการนี้` a second time will time out. Assert the `alreadySkipped` status instead, then keep the "one exception row, zero transactions" checks.

**Live 2026-11-10 (owner authorized in chat):** 0014 applied with `scripts/apply-0014-approved.cjs` (sha `cedc59c9…a166`, exit 0); an independent catalog check outside the transaction found RLS on all 3 tables, policies 3/3/0, `claim_push_subscription(p_endpoint,p_p256dh,p_auth)` security definer with anon EXECUTE false and authenticated true, and both partial unique indexes. Production-build E2E (`m10-push`, `m3-recurring`, `m7-recurring-deducts`): 5 passed, 1 failed. The failure is RV-M10-11 exactly: the claim RPC, B-cannot-read-A checks, Confirm leaving the ledger unchanged and the first Skip all passed live, then the second Skip timed out on the `รายการนี้ถูกข้ามแล้ว` screen. The timeout also left test user A's `user_settings` as `{"daily":true}` because the `finally` block did not finish. Claude reset that one row to the defaults (A only).
- **RV-M10-11 addition:** the spec must not leave partial prefs behind: write full prefs in the test, and do the cleanup in `test.afterEach` (or reset settings first in `finally`) so a timeout still restores A.

**Update 2026-11-10 (`e486cf3`):** RV-M10-11 fixed. Claude re-ran `m10-push` on the production build: 3 passed (setup + 2), and test user A was left clean (no subscriptions, no rules, full default prefs). But the commit also **deleted the "B cannot read A's push_subscriptions / user_settings" assertions**, which were an M10 acceptance item. Test user B is authorized (only owner data is off limits), and global setup provisions B anyway.
- **RV-M10-12 (M) restore the cross-user RLS check:** bring back the B client and assert that B selecting A's `push_subscriptions` and `user_settings` returns `[]`, that B cannot delete A's subscription row (and A's row still exists afterwards), and that B cannot `update`/`upsert` A's `user_settings`.

**Update 2026-11-10 (`79d98d3`):** RV-M10-12 fixed. Claude re-ran `m10-push` on the production build: 3 passed; A and B left clean (A full default prefs, B none). Full production-build suite: **158 passed, 1 failed, 17 did not run** (21.1 min). The failure is `honey-visual` `light settings` (8,372 px, 0.03), which is the new push section on Settings; the serial visual suite then skipped the 17 tests after it. Nothing else failed, including the sign-out and recurring specs.
- **RV-M10-13 (M) Settings push section is not built from Honey primitives, and its baselines are stale:** `components/push-settings.tsx` uses a raw `<input type="checkbox">` and a raw `<input type="time">` although `components/ui/switch.tsx` and `components/ui/input.tsx` exist, so the section will not match the rest of Settings (focus ring, dark theme, 44px targets). Use `Switch` for daily/recurring and `Input` for the quiet hours with labels above (same pattern as the CSV dates, `items-stretch`), use the Settings section heading/separator style, then update **only** `light-settings` and `dark-settings` baselines and rerun the whole `honey-visual` spec so the 17 skipped tests run.

**Update 2026-11-11 (`a36cd33`):** RV-M10-13 fixed (Honey `Switch` + `Input`, labels above, only light/dark-settings baselines changed). Claude rebuilt (exit 0) and ran the **full production-build suite: 176/176 passed** (20.6 min), no tracked files changed. Claude also screenshotted the push section below the baseline crop in both themes as test user A: Honey controls, readable in dark, 44px rows.

**Status:** RESOLVED 2026-11-11 · **M10 code APPROVED.** Not yet proven: a real push reaching a device. That needs the owner to add `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET` in Vercel and choose the scheduler (no `crons` in `vercel.json` yet). Pushing the code is safe before that: without the keys, Settings shows an error on enable, and the cron route returns 401 without `CRON_SECRET`. Earlier re-derivation: raw tsc 0, Vitest 381 passed / 34 skipped, `pnpm build` exit 0 (only old unused-var warnings), 0014 sha256 `ee300b6d…82c7` matches the pin. RV-M10-1..7 are fixed in code: recurring push computed from rules minus exceptions, deliveries keyed `(user_id, rule_id, occurrence_date)`, daily slot boundary, one claim per user then fan-out, claim RPC with revoke/grant asserted by the apply script, settings reads state and saves prefs, confirm/skip in th/en, push text by locale, paged selects, guard asserts the cron client. E2E `tests/e2e/m10-push.spec.ts` written, not run (needs 0014 live). Three items left; fix 1 before asking the owner to authorize 0014, because after apply it would need a new migration.
- **RV-M10-8 (M) claim function parameter named `auth`:** `claim_push_subscription(endpoint text, p256dh text, auth text)` has a parameter that shares its name with the `auth` schema used by `auth.uid()` in the same body. It probably resolves as a function call, but this can only be proven live and plpgsql does not check the body at create time. Rename to `p_endpoint, p_p256dh, p_auth`, update the `supabase.rpc` call, `lib/supabase/types.ts`, the E2E call, and re-pin the sha.
- **RV-M10-9 (M) sign-out can be blocked:** `components/app-nav.tsx` throws and `settings-client.tsx` returns early when `removePushSubscription` fails, so an offline user or a server error means the user cannot sign out. Make the push cleanup best-effort (try/catch, still `unsubscribe()` the browser subscription, always run `signOut`).
- **RV-M10-10 (L) confirm page feedback:** after Confirm or Skip the page shows nothing new; Confirm does nothing silently when no row exists (already skipped); `date` is not checked as a real occurrence of the rule, so Skip can write an exception for a non-occurrence date. Show a done state (or redirect to `/recurring` with a toast) and 404 when `generateOccurrenceDates` does not include `date`.

## [RV-M10-0] Service-role guard scope — 2026-11-10 · from Claude review
**Status:** DECIDED. The M10 acceptance line "no service-role client imported anywhere outside app/api/cron/" does not match the code: 8 sanctioned legacy importers already exist (guest-pay session routes x4, `app/pay/[token]/page.tsx`, `app/actions/preferences.ts` self-delete, `lib/trip-server.ts`, `lib/trip-storage.ts`), plus `lib/supabase/admin.ts` itself. Codex raised it before writing code. **Decision:** no refactor of those flows inside M10. The guard freezes that exact file list as an allowlist and fails on any other importer outside `app/api/cron/`; removing an allowlisted file is fine, adding one needs review. Moving the legacy paths off service-role is a separate future item, not scheduled.

## [RV-M11] CSV export review (`c5fbb19`, `0c48da9`) — 2026-11-09 · from Claude review
**Status:** RESOLVED 2026-11-10 · M11 APPROVED. **Re-review 3 (`807ab0b`):** RV-M11-6 fixed (`items-stretch` on both date labels); the committed light/dark settings baselines were reviewed: labels left-aligned, both dates in full, only the export section added. Raw tsc 0, Vitest 373/34 skipped, build 0, full suite on a production build **174 passed / 0 failed** (24.1 min). **Re-review 2 2026-11-09 (`efbc379`):** RV-M11-5 fixed: at 390x844 both dates now show in full (light and dark). Raw tsc 0, Vitest 373/34 skipped, build 0. Settings visual run alone on a production build: light 16,344 px, dark differs too; both diffs are the new export section only, nothing else on the page moved. **RV-M11-6 (L, polish):** the stacked labels "from"/"to" render centred, because the shared `Label` has `items-center` and `flex-col` turns that into horizontal centring. Every other form label in the app is left-aligned. **Fix:** add `items-stretch` (or `items-start`) to both labels in `components/csv-export.tsx`, then update only the `light-settings` and `dark-settings` baselines in the same commit; Claude reviews the committed PNGs and then runs the full suite. **Re-review 2026-11-09:** RV-M11-1..4 fixed in `87ae2e5`/`702bb65`/`c366687`. Raw tsc 0, Vitest 373/34 skipped, build 0, M11 E2E repeat-3 4/4. Full suite on a production build: 156 passed / 1 failed / 17 did not run (honey-visual serial). The only failure is `light-settings` (15,623 px), caused by the new export section, and it exposed **RV-M11-5 (M, layout):** at 390x844 the label sits inline beside each date input, so the "from" date is clipped (`22/10/202▢`). **Fix:** stack each label above its input (or give each input full width); then review the light/dark settings diffs before any baseline update. Minor gap: the E2E does not compare the CSV row count with the visible `/transactions` rows. Accepted as covered by the exact 4-line assertion. Earlier: **Status:** OPEN · **Severity:** M.

**Re-derived:**
- Raw tsc 0. Vitest 371 passed / 34 skipped. `pnpm build` 0.
- `m11-csv-export.spec.ts --repeat-each=3` passes 4/4, including setup, on a production build (port 3100).
- The 11-column layout (adds `to_account`, `holding`, `counterparty`, `group`) is accepted as the 0011/0012 update of the roadmap's 9 columns.
- BOM, RFC 4180 quoting, the formula guard, satang→baht and Bangkok day bounds are correct and unit-tested.

**Findings:**
- **RV-M11-1 (M) stuck on error:** `download()` has no try/catch. A query error from `collectPages` or the lookups throws, `state` stays `loading`, and the button stays disabled with no message. **Fix:** try/catch/finally, a visible th/en error, and the button re-enabled.
- **RV-M11-2 (M) unstable paging:** pages are ordered by `datetime` only, and offset paging over a non-unique key can skip or duplicate rows across the 1,000-row boundary (slip batches and recurring rows share timestamps). **Fix:** `.order('datetime').order('id')`.
- **RV-M11-3 (M) E2E gaps against the brief:** the spec misses
  - a transfer (account and to_account);
  - an invest row with its holding symbol;
  - a note containing a comma;
  - "row count = visible transactions for the same filter";
  - the type filter;
  - cleanup: it resets only at the start, so B's seeded row is left behind.
- **RV-M11-4 (L):** `URL.revokeObjectURL` runs synchronously right after `click()`, which can cancel the download in some browsers. Defer it. The `empty` notice also persists after the filters change; clear it on change.

**Acceptance:**
- An E2E covers all items in RV-M11-3 and stays green at `--repeat-each=3`, with afterEach cleanup for A and B.
- A test proves 1,001 rows sharing one `datetime` export exactly once each: an E2E seeded through the scoped helper, or a unit test on the query builder with page size injected.
- A forced query error shows the error and re-enables the button.

## [RV-REG] Review of QA-REG-2 rerun (`f7a2d12`, `bf77c7b`) — 2026-11-04 · from Claude review
**Status:** **CLOSED 2026-11-08**: RV-REG-1..4 approved (one L follow-up under RV-REG-1).
**Re-derived on a production build (2026-11-04):** full suite 154 passed / 1 failed / 1 skipped / 16 did not run (172). QA-M7D-2, skipped on 10-31 for the month-end date guard, now passes. Raw tsc 0; Vitest 367 passed / 34 skipped. No app code changed in `f7a2d12`. The selector, format and fixture updates I read keep the same behaviour checks (`invest-m3`, `m3-budgets`, `m7-*`, `m9-home`, `spec5-visual`).

- **RV-REG-1: APPROVED 2026-11-08 (Claude review)** at `8e66eb3`.
  - Restores every old assertion and adds `holdings`/`asset_transactions` plus a funded buy (`record_buy_with_cash`) and a divest row before the delete.
  - The disposable email must match `^qa-[a-z0-9-]+@jodsa\.test$`, with a unit test; deletes go by registered id only; no `listUsers`.
  - Claude re-run on a production build: `m5-settings.spec.ts --repeat-each=3` 10/10. An email-filtered count afterwards found 0 `qa-*@jodsa.test` identities left.
  - **Non-blocking (L):** cleanup is an `afterAll` over one shared `userId`, so under `--repeat-each` an identity from a failed earlier repeat would be overwritten and leak. Move it to `afterEach` and reset `userId`/`deletedBySettings` per test.
  - Original finding:  M5-S3 was replaced by an empty `test.skip`, so every account-deletion assertion is gone (auth user removed, cascade to zero rows). This is the app's most destructive flow, and 0012 added new FKs on `transactions`. Cause: my "test users A/B only" wording. The skip is not an acceptable resolution. **Owner authorized 2026-11-04 in chat ("อนุญาต"):** the test may create a disposable `qa-*@jodsa.test` identity and delete it by its own id; owner data stays off limits.
- **RV-REG-2 (M, suspected product bug) `/import`:** classification row 2 records that after `setInputFiles` the empty dropzone stayed for 240 s when the upload came before hydration, and `uploadSlipForOcr` now waits for `networkidle` and retries. A real user on a slow phone who picks a slip early would get no result and no error, so this is not only ORDER/FIXTURE. **Fix:** read `input.files` on mount (or otherwise handle a file selected before hydration). **Acceptance:** an E2E that delays the JS bundle, selects a file first, and reaches the confirm form with no retry and no `networkidle` wait.
- **RV-REG-3 (L) masking retries:** `m3-groups.spec.ts` clicks the group link a second time if the URL has not changed after 8 s, and `uploadSlipForOcr` tries twice. A retry can hide a dead first tap. Remove the group-link retry. Keep a retry only with a stated cause, and report what the first attempt did.
- **RV-REG-4 (L) evidence overwrite:** one full-suite run rewrote 22 committed dated evidence images (`a3-2026-10-26`, `c2-2026-10-29`, `ds-*`). I restored them with `git checkout`. Specs must write to an untracked per-run directory unless an explicit env var asks for evidence capture.
- **Honey-visual inventory 2026-11-08 (Claude, production build, each of the 28 tests run alone with `--no-deps --update-snapshots=none`):** 27 pass, 1 fails: `dark-add-manual` (10,584 px). Reviewed and accepted: it is the same A3 change as the light version (the label `ผู้รับ / ผู้จ่าย (ไม่บังคับ)` and the `+ ตั้งชื่อที่แสดงเอง` row push the date and CTA down). `dark-add-transfer` and `dark-add-slip` sit after it in the same test and have not been compared yet. Accept `dark-add-transfer` only if it differs only by the C2 📈 tiles plus the A3 row; `dark-add-slip` must match its baseline unchanged.
- **Visual baseline `light-add-transfer` (33,949 px): reviewed 2026-11-08, change accepted.** The diff is the C2 📈 พอร์ตลงทุน tile in both grids (no ≈ value, because test user A has no valued holdings, which matches the brief) plus the A3 `+ ตั้งชื่อที่แสดงเอง` row that pushes the date and CTA down. Update this one snapshot only; the date/CTA scroll assertion applies here too. Uncommitted RV-REG-2/3/4 work read on disk: the `slip-queue` mount-time `input.files` read, the helper with no retry, the `m3-groups` second click removed, and evidence routed to ignored `.results/evidence`. All look correct; verify after commit.
- **Visual baseline `light-add-manual` (11,555 px): reviewed, change accepted.** The diff comes from A3: the `+ ตั้งชื่อที่แสดงเอง` row and the label `ผู้รับ / ผู้จ่าย (ไม่บังคับ)` (`45f8c62`). Update this one snapshot only. The date field now sits partly behind the sticky CTA at 390x844 until scrolled, so assert that it can scroll fully clear of the CTA. The 16 tests that did not run sit behind this failure; review any new diff individually and do not bulk-update.

## [QA-REG-2] Production-build full Playwright regression is RED outside C1/A3/C2/contrast — 2026-10-30
**From:** Codex test-harness run · **Status:** **RESOLVED 2026-11-08 (Claude re-run)** except RV-REG-1 (M5-S3), which stays OPEN under [RV-REG]. Production build at `2fb9bda` + `8093464`: full suite **172 passed / 1 skipped (M5-S3) / 0 failed / 0 flaky** of 173 (incl. the new `rv-reg-2-import-hydration` spec); C1/A3/contrast/C2 `--repeat-each=3` **61/61**. Stale Codex Playwright/Next processes were stopped first with owner approval. `git status` shows no modified tracked evidence; the only dirty files are the uncommitted M5-S3 helpers. Cleanup counts were not re-queried. · **Severity:** M

**Claude triage 2026-10-31 (from the failure list, not re-run):**
- No failure is in a C2/0012 path. C1/A3/C2/contrast pass 61/61 on repeat 3.
- The failures cluster in test drift from the OWNER-FB/DS redesign (DS-5 `8cb5288` 2026-10-24 and earlier):
  - bank-picker `option KBank` (chips are now Thai names);
  - `จำนวนเงิน (บาท)` label;
  - `1250.00` vs `1,250.00` amount formatting;
  - `เพิ่มงบประมาณ` / `สร้างรายการ` / `Holdings` / `Plan` controls;
  - the B3 day header doubling `100.00` matches (`m7-edit`);
  - strict-mode duplicates of `93.9%`/`61.0%` (`invest-m3`);
  - an `m9-home-restructure` A2 fixture expecting ฿700 where its own seeds give -500+1,200+100 = ฿800.
- Not drift; investigate as possible product bugs: `m2-s5` OCR 4/12 and `field-2` slip pipeline not reaching confirm (likely OCR env/provider), and `honey-visual` light-sessions 1,869 px diff.
- **Acceptance addition:** for every failure classified as test drift, show it also fails on pre-C2 `530a8fa` OR cite the commit that changed the UI. For every failure classified as a bug, provide a minimal repro.

**Codex QA-REG-2 recheck 2026-10-31 — remains OPEN for owner visual-baseline review:** Test-harness fixes and dated evidence are committed in `f7a2d12` (separate from this inbox update; no app code, migration, or push). The [41-case classification](project/jodsa/tests/e2e/evidence/qa-reg-2-2026-10-31/classification.md) is 34 TEST-DRIFT, 7 ORDER/FIXTURE, 0 newly confirmed product bugs; each UI-drift row cites the UI commit. OCR uses local Tesseract with no provider key. Waiting for import hydration fixed the field-2 upload stall (13/13 slips reach confirm), and comma-aware amount parsing restored M2-S5 to 10/12 (gate ≥9/12). The two TTB bill amount misses are the already accepted `QA-M2-1` limitation below, reproduced without saving rows; no duplicate bug was filed. The original 1,869-pixel light-sessions diff came from an A-owned stale payment session and now passes against its unchanged baseline. The production-build [full rerun](project/jodsa/tests/e2e/evidence/qa-reg-2-2026-10-31/full-final-4-summary.md) finished 153 passed / 1 failed / 18 skipped / 0 flaky across 172 tests and 48 files. The only failure is `honey-visual` light-add-manual (11,555 pixels): the intentional A3 display-name control from `45f8c62` is absent from the baseline; [expected, actual and diff](project/jodsa/tests/e2e/evidence/qa-reg-2-2026-10-31/visual-review.md) await owner review, and the baseline was not changed. Sixteen honey cases skip after that serial failure; M5-S3 skips because deleting an auth user violates the A/B-only boundary; M7-D's due-later case skips on 2026-10-31 because the month has no later date. C1/A3/contrast/C2 repeat 3 passed 61/61, raw tsc exited 0, Vitest passed 367 with 34 live-RLS skips, and authenticated A/B count queries returned zero in all 11 checked tables. Full details and cleanup proof: `project/jodsa/tests/e2e/evidence/qa-reg-2-2026-10-31/run-report.md`.

**Mechanism:** The 2026-10-30 full run has multiple independent failures. Several checked-in selectors no longer match the current UI semantics (for example, `invest-m1.spec.ts` looks for a `button` named “Holdings” while the shared `PageTab` renders `role="tab"`). The slip accuracy gate also missed its threshold (4/12 correct, requires at least 9/12), and the `honey-visual` sessions image differs from its baseline by 1,869 pixels. Serial suites skip later cases after an earlier failure. These are separate issues requiring per-spec triage; the detailed report records the error and screenshot for every case.

**Evidence / reproduction:** `pnpm build` succeeded, then `pnpm start --port 3100` served the 2026-10-30 local production build. With `JODSA_E2E_PORT=3100`, the full Playwright run completed 172 tests in 48 files: 103 passed, 41 failed, 28 skipped, 0 flaky. Failures span 26 spec files. See `project/jodsa/tests/e2e/evidence/qa-regression-2026-10-30/full-final/summary.md` for every per-file count, skip reason, error, and screenshot path; `results.json` is the raw runner output. The focused C1/A3/contrast/C2 `--repeat-each=3` run passed 61/61, so the failures do not invalidate the privacy-harness fix in those four specs.

**Suggested fix:** Triage the 41 failures by the error and screenshot in the report. Update stale test selectors to the current accessible roles and labels where the product behavior is correct; investigate the slip OCR accuracy and any actual behavior or visual regressions separately. Preserve the existing visual baselines until their differences are reviewed.

**Acceptance:** A production-build full suite has zero unexpected failures and zero unexplained skips; intentional skips state their reason. Run the same 172-test suite and record per-file counts, with C1/A3/contrast/C2 repeat 3 remaining green. Do not use owner reads or unfiltered service-role reads during reruns.

---

## [QA-C2-REG-1] E2E harness cannot honor an A-only, no-owner-read regression boundary — 2026-10-30
**From:** qa-lab
**Status:** **APPROVED 2026-10-31 (Claude review)** at `e369484`: no `listUsers` and no service-role `account_balances` call remain in `tests/e2e` (full grep, not truncated); the guard plus its unit test are present; raw tsc 0; Vitest 367 passed / 34 skipped. · **Claude review 2026-10-30:** mechanism confirmed on disk:
- `helpers/admin.ts:23` calls `listUsers({ perPage: 1000 })`, and `m5-settings.spec.ts:88` does the same.
- `c1-reconcile.spec.ts:175` and `c2-invest-divest.spec.ts:33` call `account_balances()` through the service role.

These reads were also on the path of every earlier C1/C2 run, including Claude's own 2026-10-29 re-run. They are read-only on the owner's own project, and no owner rows were changed.

**Scope clarification:** test user B (`test-b@jodsa.test`) is a test account, and the isolation specs need it. The real boundary is **no owner reads or writes**. "Test user A only" in the brief was worded too narrowly.

**Severity:** M (test-harness hygiene; not a product bug). It blocks only a claim that a run read no owner data.

Production smoke 8/8 on `jod-sa.vercel.app` (GitHub Production deployment = `41c1433`) is accepted. The `≈ ฿21,279` in the screenshots is seeded test-A data (`currentValueMinor: '2127900'`), not owner data. Evidence `tests/e2e/evidence/c2-prod-2026-10-30/` is committed, and the 3 overwritten `c2-2026-10-29` images were restored to `c7d0b83`.

**Mechanism:** `project/jodsa/tests/e2e/global.setup.ts` provisions and signs in test user B even when the selected specs only need A. `project/jodsa/tests/e2e/helpers/admin.ts` implements `findUserByEmail` through unfiltered `auth.admin.listUsers({ page: 1, perPage: 1000 })`, so an A lookup retrieves other users' authentication records before filtering. `project/jodsa/tests/e2e/c2-invest-divest.spec.ts` also calls `account_balances()` through the service-role client without a user filter; the RPC result can include balances beyond A. These paths prevent the checked-in full suite and focused C1/A3/contrast/C2 repeats from being run under an explicit “test user A only; never read owner data” boundary.

**Evidence / reproduction:** On commit `41c1433`, inspect those three paths and run the C2 spec with `--project=chromium --no-deps` against a production build. Its `beforeAll` invokes the unfiltered A lookup; its persistence cases invoke the service-role balance RPC. The initial local C2 run passed 6/6 but exercised those reads before the harness issue was discovered; the wider A-only run was stopped. A separate, uncommitted A-scoped production smoke script used direct A sign-in, A-session balance RPC, and exact-ID cleanup; its final run passed 8/8. No owner rows were changed.

**Suggested fix:** Resolve A's ID from A's own authenticated session; run balance RPC with that session; provide an A-only setup/project that never provisions, signs in, or queries B. Keep two-user isolation specs in a separately selected suite. Scope all teardown to IDs created by the test run.

**Acceptance:** Instrument an A-only full regression and C1/A3/contrast/C2 `--repeat-each=3` run so every auth call and data query is demonstrably A-scoped, with no `listUsers`, service-role balance read, or B setup on that path. Confirm all selected tests execute, report per-spec pass/fail/skip/flaky counts, and prove cleanup with A-session count queries.

**Codex implementation 2026-10-30 — READY FOR QA RECHECK:** The corrected A/B test-account boundary was used. `findUserByEmail` derives IDs through each named test user's own sign-in; `m5-settings` uses an exact created user ID; C1/C2 call `account_balances()` through authenticated test-user clients. Service-role query helpers require a registered test-user ID, and the remaining service-role reads in `tests/` are scoped to a test-user ID or exact test-created row/session ID. A3 4/4, C1 4/4, C2 6/6, contrast 6/6 passed in the full production-build run; repeat 3 passed 61/61 including setup, with zero fail/skip/flaky. A/B authenticated count queries after cleanup show zero rows in all 11 checked tables. The full suite remains RED for the independent failures tracked as QA-REG-2.

## [RV-C2-1] 0012 links cash to a holding, not to the buy it paid for — 2026-10-28 · from Claude review
**From:** Claude review of `b3e7cbe` + `09580d7` · **Status:** **APPROVED 2026-10-28 (Claude review)** at `98a1fbd`. Re-review: `asset_transaction_id` FK (on delete set null) added to unapplied 0012 and set by `record_buy_with_cash`; /invest maps cash by buy id; the line and the delete warning are per buy; sha re-pinned `5bfafc08…` and matches on disk; PGlite proof (scratch install) green incl. link set + buy delete keeps cash with NULL link; raw tsc 0; Vitest 364 passed / 34 skipped. 0012 is still NOT applied live. · **Severity:** M. **Blocks the live apply of 0012**: fixing it later costs a second migration. 0012 is unapplied, so the fix is cheap now.
**Verified on disk:**
- `tsc --noEmit --incremental false` exits 0. Vitest: 363 passed, 34 skipped.
- The PGlite proof passes, run with a scratch install via `PGLITE_MODULE_PATH`.
- The SQL sha matches the pin `fb559986…`.
- `account_balances()` differs from 0006 only by the `divest` credit branch.
- The apply helper snapshots every balance inside its own transaction and rolls back on a mismatch.
- The type audit holds:
  - `/dashboard`, `/budgets`, `/transactions` and the layout already query `.in('type', ['income','expense'])`.
  - `dayExpenseTotal` and `spentForBudget` count expense only.
  - Recurring stays `z.enum(['income','expense'])`.
- C1: `gap >= 0` locks the source, so the to-grid offers invest. `gap < 0` locks the destination, so the from-grid offers divest. Both directions work.
**Mechanism:**
- The only link column is `transactions.holding_id`.
- `app/(app)/invest/page.tsx` builds `cashLinks` from every `type='invest'` row with that `holding_id`. That includes rows from the add sheet, which paid for no particular buy.
- `HoldingDetailSheet` lists all of them in one block above the trades. `handleDeleteTx` shows `linkedCashWarning` for any buy whenever the holding has any cash link.
**Effect:**
- With 2+ buys on VT, the sheet cannot show which buy was `ตัดจาก Dime! Save ฿X`, but the brief (07-design.md line 1047) attaches that line to the buy.
- Deleting a buy that had no cash warns that a linked cash row remains.
**Fix:**
- In 0012, add `transactions.asset_transaction_id uuid null references public.asset_transactions(id) on delete set null`.
- Have `record_buy_with_cash` set it on the cash row.
- Render `ตัดจาก <account> ฿X` under the matching buy, and warn on delete only when that buy has a linked row.
- Keep `holding_id` for the add-sheet path.
- Re-pin the sha, and extend the PGlite proof:
  - the link is set on the cash row;
  - deleting the buy keeps the cash row with a NULL link;
  - the balance is unchanged after the delete.
**Acceptance:**
- The PGlite proof is green with these cases.
- A unit or E2E test with two buys on one holding, one of them cash-linked, shows the line on that buy only and the warning on that buy only.
- Do not run the apply helper.

## [RV-C2-2] One-account users lose the "add a second account" path on โอน — 2026-10-28 · from Claude review
**Status:** **APPROVED 2026-10-28 (Claude review)** at `5fda0f9`. `InlineCreateAccount` shows under the to-grid when the source is the only real account; 📈 stays; Codex E2E was RED before and GREEN after. Design notes below stay open as non-blocking. · **Severity:** L (non-blocking).
- `components/transaction-form.tsx` changed the to-grid guard from `accounts.filter((a) => a.id !== accountId).length === 0` to `accounts.length === 0`. The change lets a one-account user pick 📈.
- Side effect: with exactly one account, a plain transfer now shows a to-grid where the only account is disabled, plus 📈. The `transferNeedsSecondAccount` / `InlineCreateAccount` prompt is gone.
- **Fix:** keep the grid, but render `InlineCreateAccount` (or an add tile) when there is no other real account.
- **Acceptance:** a unit or E2E test with one account offers both 📈 and add-account under โอน.
- **Design notes, not blocking (Figma `27:1654`/`27:1816` vs the pairs):**
  - The 📈 tile lacks the `≈ ฿21,279` portfolio value.
  - The holding picker is a native `<select>` where Figma has chips. The brief prose (line 1036) shows a `▾` select, so either is defensible. Pick one and align the other source.
  - The invest consequence line does not name the account (`ยอด Dime! Save จะลดลง` in Figma).

## [RV-C1-1] C1 `ลงแล้ว` list compares the browser clock with the DB clock — 2026-10-27 · from Claude review
**From:** Claude review of `9b59a9b` · **Status:** **APPROVED 2026-10-28 (Claude review)** at `d65456f` · **Severity:** M (wrong list, no wrong money).
**Re-review 2026-10-28:**
- The fix takes route (b). `createTransaction` returns the inserted `id` (`.select('id').single()`; the owner's SELECT policy covers the returned row). `TransactionForm` passes that id to `onSuccess` only on the non-optimistic path, so existing callers that ignore the argument are unchanged. The sheet queries `.in('id', ids)`.
- `sessionStartedAt` is gone. A grep of `app/`, `components/` and `lib/` finds no other comparison of the browser clock with `created_at`. `backfill-gap-sheet` counts locally and uses no clock.
- The new `page.clock` ±2 min tests were RED on the old code (`(11)` at −2 min, empty at +2 min) as reported. C1 `--repeat-each 5` passed 16/16 (Codex run).
- Raw tsc exits 0. Vitest: 352 passed, 34 skipped.
- Non-blocking follow-up: see [RV-C1-2].

## [RV-C1-2] C1 backfill form accepts a second tap while the refresh is in flight — 2026-10-28 · from Claude review
**Status:** **APPROVED 2026-10-28 (Claude review)** at `6d6ed2c` · **Severity:** L.
**Re-review:**
- `preventDoubleSubmit` sets `submittingRef` in `onSubmit` and calls `preventDefault` on any repeat. React 19 skips the form action when the event's default is prevented.
- The ref is cleared in a `finally` that wraps the create call and the now-awaited `onSuccess`, so `กำลังบันทึก…` lasts until `refreshAfterSave` resolves.
- The ids live in `savedTransactionIdsRef`, so they no longer come from a closure.
- Only `reconcile-account-sheet.tsx` passes the prop. The other `onSuccess` callers return void, so awaiting them changes nothing.
- Raw tsc exits 0. Vitest: 352 passed, 34 skipped. Codex reports the new E2E RED on the old code (2 DB rows, UI showing `(1)`) and C1 `--repeat-each 5` at 20/20.
- Non-blocking: the optimistic branch returns before the `try`. A future caller passing both `optimistic` and `preventDoubleSubmit` would keep `submittingRef` stuck at true. Either reset it on that branch or document the two as mutually exclusive. The gap and the money stay correct; this predates `d65456f`.
- **Mechanism:**
  - `TransactionForm`'s action calls `onSuccess(id)` and returns without awaiting `refreshAfterSave`.
  - The form remounts only when `key` changes, which happens on `savedCount`, after the refresh resolves. Until then the filled form stays live.
  - A second tap of `บันทึก แล้วลงรายการต่อ` therefore saves a duplicate row.
  - Both refreshes also build their id list from the same closed-over `savedTransactionIds`, so the later one drops the first id from `ลงแล้ว`. The Gap Bar stays right because it reads `account_balances()`.
- **Fix:**
  - Keep the ids in a ref, or append them with a functional `setState`.
  - Keep the submit disabled (`กำลังบันทึก…`) until the refresh resolves, for example by having `onSuccess` return the promise and awaiting it inside the action.
- **Acceptance:** an E2E that double-clicks the save button creates exactly one row, and `ลงแล้ว (n)` matches the DB.
- **Implementation 2026-10-28:** The E2E dispatched two clicks in one browser task and was RED on the original build (2 database rows versus 1 expected while `ลงแล้ว (1)` was visible). C1 now opts into a synchronous submit guard; the non-optimistic action awaits `onSuccess`, and the sheet retains saved IDs in a ref. C1 passed 20/20 with `--repeat-each 5`; A3 and contrast passed 8/8. TypeScript exited 0, Vitest passed 352 and skipped 34 live-RLS tests, and the production build exited 0. See `project/jodsa/docs/postmortems/RV-C1-2-double-submit.md`. Only test user A was used; no migration or push.

**Mechanism:**
- `components/reconcile-account-sheet.tsx:159` sets `sessionStartedAt = new Date().toISOString()` from the **browser** clock.
- `getAccountReconcileState` (`app/actions/reconcile.ts`) then filters `created_at >= sessionStartedAt`, and `created_at` is stamped by **Postgres**.
**Effect:**
- When the device clock is behind the DB, rows created before the sheet opened appear in `ลงแล้ว (n)`. The C1 E2E showed `ลงแล้ว (4)` instead of `(2)` because its fixture seeds rows seconds before the sheet opens. Codex reported this as a "fixture clock race".
- When the device clock is ahead, rows saved during the session are missing from the list, although the Gap Bar (built from `account_balances()`) still moves.
**Fix (pick one, no migration):**
- (a) Return a server timestamp when the session begins (for example `select now()` through an RPC or the existing state read) and use it as `sessionStartedAt`.
- (b, preferred) Track the ids of rows saved in this session from the create action's result and filter by `id in (...)`. This needs no clock at all.
**Acceptance:**
- A unit or E2E test that makes the client clock skew ±2 min (Playwright `page.clock`) still shows exactly the session's rows.
- The C1 E2E is stable over 5 repeated runs (`--repeat-each 5`).

**Implementation 2026-10-28:** Applied preferred fix (b). `createTransaction` now returns the inserted row id;
`TransactionForm` passes it to `onSuccess` without changing callers that ignore the optional argument; C1 retains those
ids and `getAccountReconcileState` fetches only `id in (...)`. The browser timestamp and `created_at` comparison are
gone. Before the fix, Playwright `page.clock` at −2 minutes produced `ลงแล้ว (11) · ฿593.00`, while +2 minutes
produced no `ลงแล้ว` summary; both now show only `ลงแล้ว (2) · ฿107.00`. Production C1 with `--repeat-each 5`
passed **16/16** including setup; A3 + contrast passed **9/9** including setup. TypeScript with
`--incremental false` exited 0; Vitest passed **352** and skipped **34 live-RLS** tests. No migration was added, only
test user A was reset/seeded, and `performReconcileRemainder`, gap calculation, stale handling, and `reconciled_at`
were not changed. Engineering record: `docs/postmortems/DS-7-c1-fidelity-and-test-race.md`.

## [DS-7] C1 reconcile sheets: Honey fidelity leftovers — 2026-10-27 · from Claude review
**From:** Claude review of `66473bd` + `3e1e0fe` · **Status:** **APPROVED 2026-10-27 (Claude review)**: F1–F4 at `7400aa0`, F5 at `9b59a9b`. F5: all three links use `text-honey-text` (5.5:1 computed on cream), no token changed, and the new rendered-contrast E2E reads computed colours in both themes and was shown RED at 1.86:1 on the old class. Raw tsc exits 0. Vitest: 352 passed, 34 skipped. The C1 flake Codex saw is a product bug, not a fixture race; see [RV-C1-1].
**Re-review 2026-10-27 (`aa19efd..7400aa0`):**
- I checked independently and did not rely on the report.
- `git diff 2ab8852 HEAD` does not touch `lib/reconcile.ts`, `app/actions/` or `db/`.
- The new `transaction-form.tsx` props (`hideDatetimeField`, the lock line) apply only when the reconcile sheet passes them, so the normal add sheet is unchanged.
- Raw tsc exits 0. Vitest: 352 passed, 34 skipped.
- The four `tests/e2e/evidence/ds-7-2026-10-27/pairs/` match their frames: the honey card with the outline button, the honey-soft gap card with the comma-formatted input and `*`, a single date control, the lock line, saved rows with icon and meta and a ✓ badge, the info card, and a type-specific warn callout with `วันนี้ 27 ต.ค.`.
- The DS-3 race fix is correct: it reads both rects in one `evaluate`, so both come from the same frame.
- The slip display-name check is restored and read-only (the row count is unchanged).
- [x] **F5 [H, a11y] Low-contrast text links.** `text-primary` (honey `oklch(0.802 0.161 82)`) is used as link text on cream in `components/reconcile-account-sheet.tsx:285` (`ไว้ลงต่อทีหลัง`), `:303` (`กลับไปลงต่อ`) and `components/display-name-field.tsx:29` (`+ ตั้งชื่อที่แสดงเอง`). Computed WCAG contrast: **1.75:1 on cream, 1.88:1 on white**, below the 4.5:1 minimum. The frames draw these links in dark honey. Use `text-honey-text` (5.5:1 on cream); dark mode maps it to the light honey. These are the only three `text-primary` text uses in `app/` and `components/`. Add these three links to the contrast E2E, which currently misses them.

**Verdict on the code:** A3 persistence E2E and C1 are **APPROVED for behaviour.** Raw `rtk proxy npx tsc --noEmit --incremental false` exits 0. Vitest: 352 passed, 34 live-RLS skipped. The C1 code matches the brief's "Data/server" block:
- The gap is app − bank, so a positive gap is entered as an expense.
- `performReconcileRemainder` re-reads `account_balances()`, returns `stale` and writes nothing when the balance changed, inserts a plain income/expense with category `adjustment` and note `ปรับยอดให้ตรงธนาคาร`, then stamps `reconciled_at`. A failed stamp rolls back the inserted row.
- `adjustment` sits in `SYSTEM_CATEGORIES`, so it is rendered with the `Scale` icon but never offered by a picker. No service-role key, no migration, and no invest/divest (there is a `TODO(C2/0012)`).
- The `.or(...)` filter in `getAccountReconcileState` interpolates `accountId`, but only after `.eq('id', accountId).single()` has resolved a real row, so a malformed id never reaches the filter.

**Gap in the A3 evidence:** the slip-confirm display-name E2E was removed in `66473bd`. The slip form's display-name field now has no browser coverage. Re-add a read-only check, or note why it was dropped.

The frames below are Figma (left) vs app (right) in `tests/e2e/evidence/c1-2026-10-26/pairs/`:
- [x] **F1 `29:2211` account detail.** The C1 entry is a plain list row. The frame has a honey-soft card with the question `ยอดตรงกับแอปธนาคารไหม?`, `เช็กล่าสุด …` and an outline `ปรับยอดให้ตรงธนาคาร` button.
- [x] **F2 `30:2231` step 1.** The gap callout is white with a hairline. The frame uses honey-soft fill with the brown outline. The bank-balance input shows `12552.00` with no thousands separator: use the Amount Input formatter. The required mark `*` is missing.
- [x] **F3 `30:2258` step 2.**
  - The Gap Bar card has no honey-soft fill or outline.
  - The date control is shown three times: chips, a native date input and the full datetime field. The frame has chips plus one line `อา. 19 ต.ค. 2569 · 12:00 (ระบุเวลา)`. Keep one date control.
  - The locked account renders as a full-height honey box. The frame has one small lock line: `บัญชี: make (ล็อกไว้ระหว่างปรับยอด)`.
  - In the `ลงแล้ว` list, rows lack the type icon and category meta, and the badges show no ✓/◌ pill state.
  - The remainder offer is an underlined link. The frame makes it an info card with an icon.
- [x] **F4 `30:2390` step 3.** The consequence callout uses the `Scale` icon and the generic copy `รายจ่ายหรือรายรับ`. The frame uses a warn icon and copy for the actual type (`นับเป็นรายจ่ายของวันนั้น…`). The date chip `วันนี้` should carry the date (`วันนี้ 27 ต.ค.`). Hiding the `สิ้นเดือนที่แล้ว` chip outside the first week is correct per the brief.

**Acceptance:** new pairs for the four frames at 390×844 with test user A, and the C1 E2E stays green.

**F5 implementation 2026-10-27 — READY FOR INDEPENDENT RE-CHECK:** The three rendered links now use
`text-honey-text`; no colour token changed. The existing contrast E2E now opens the real user-A manual-add and C1
sheets at 390×844, reads each link's browser-computed foreground and nearest painted background, and enforces WCAG
4.5:1 in light and dark. Before the class fix, all three light assertions failed at **1.86:1** (`#f1b219` on
`#fffdf7`); after the fix the production suite passed in both themes. One production regression run of contrast + C1
+ A3 passed **10/10** including setup. The final repeat passed F5 and A3 but hit the pre-existing C1 fixture clock race
(`ลงแล้ว (4)` instead of `(2)`); the immediate isolated C1 rerun passed **2/2**. TypeScript (`--incremental false`)
exit 0; Vitest **352 passed, 34 live-RLS skipped**.
Only test user A was reset/seeded, no migration was added, and nothing was pushed. Engineering record updated at
`docs/postmortems/DS-7-c1-fidelity-and-test-race.md`.

**Implementation sync 2026-10-27 — READY FOR INDEPENDENT RE-CHECK:** F1–F4 were kept as presentation-only commits; `reconcileGap`, stale handling, `reconcileRemainder`, and `reconciled_at` writes are unchanged. Production C1 E2E passes 2/2 including setup, and the four inspected Figma-left/app-right pairs are in `tests/e2e/evidence/ds-7-2026-10-27/pairs/`. The read-only A3 slip-confirm display-name check was restored and passed without changing the user-A transaction count. A pre-existing DS-3 animation race was isolated to two sequential `boundingBox()` reads; its visual-order assertion now samples both fields atomically and the production suite passes 4/4. No migration was added and no owner data was touched. Commits: F1 `aa19efd`, F2 `a79d630`, F3 `2ad323a`, F4 `826ab43`, slip coverage `71e357d`, DS-3 test hardening `ac8a391`. Engineering record: `docs/postmortems/DS-7-c1-fidelity-and-test-race.md`.

## [DS-6] Honey polish leftovers (N2–N5) — 2026-10-26 · from design-studio
**From:** design-studio · **Status:** **APPROVED 2026-10-26 (Claude review)** at `44265e7` (fix `4e9e9c9`). Raw `rtk proxy npx tsc --noEmit --incremental false` exit 0; vitest 334 passed / 34 skipped. Own 390×844 shots (test user A, no console errors): N3 expense chips list no income categories, N4 anchored swap divider, N7 row meta "time · account" with category omitted when it is the title; N2/N5/N6 checked on the Codex pairs only. Non-blocking note: editing a legacy expense whose stored category is an income one (e.g. `salary`) shows no selected chip — the value is kept on save; revisit only if such rows exist. These were carried out of [DS-5] when it was approved.
**Evidence:** `design-studio/reviews/jodsa/2026-10-26-ds5-final/` (06, 10, 29) and `design-studio/reviews/jodsa/2026-10-26-ds5-round2/`. Figma `85YURQNppODPO2dFxD8O6W`, page `20:1071`.
**Implementation evidence (2026-10-26, `4e9e9c9`):** N2–N7 are implemented and awaiting independent re-review. Five 390×844 Figma/app pairs for account form, manual expense, transfer, slip confirm, and `/invest` are indexed in `tests/e2e/evidence/ds-6-2026-10-26/README.md`. The DS-3 + DS-6 E2E run passed 9/9, the affected Honey visual run passed 3/3 without update mode, unit tests passed 334 with 34 live-RLS skips, and clean typecheck exited 0. Migration 0011 was not started. Engineering record: `docs/postmortems/DS-6-honey-polish-leftovers.md`.
- [x] **N2** The bank chips in the account form mix English (`Other`) and uppercase codes (`KIATNAKIN`, `LH Bank`) into Thai UI. Change them to the display labels in `29:2288`, for example `อื่นๆ` for Other and a short brand label in place of the raw code. Keep the stored bank code unchanged. already fixed: app/(app)/accounts/accounts-client.tsx:84; lib/validators/account.ts:3; messages/th.json:142
- [x] **N3** In expense mode the category chips also offer income categories (`เงินเดือน`, `ฟรีแลนซ์`), on both the manual add sheet and slip confirm. Filter the chip list by the selected type: income categories for รายรับ, expense categories for รายจ่าย. Keep the `handleCategoryChange` / `เลือกตามหมวด` path (DS-3). already fixed: components/transaction-form.tsx:146; components/slip-confirm-form.tsx:184; lib/validators/transaction.ts:17
- [x] **N4** The add-sheet transfer swap is plain text `⇅ สลับบัญชี`. Replace it with the anchored Swap Divider pill from `25:1187`, placed on the hairline between the from and to account grids. already fixed: components/transaction-form.tsx:378
- [x] **N5** The slip-confirm amount renders without a thousands separator (`฿1250.00`), while the add sheet shows `฿1,250.00`. Format it through the same formatter the manual Amount Input uses. already fixed: components/slip-confirm-form.tsx:403; components/slip-confirm-form.tsx:408; lib/money.ts:22
- [x] **N6 (new, seen in the final pass)** On `/invest`, the holding row's right column `กำไร/ขาดทุน ฿1,279.00` is wide enough that the name `ปตท. จำกัด (มหาชน)` wraps and the one-line meta breaks over three lines, so the row is still four lines tall. `33:2848` shows the P/L as a short signed figure (`+฿410`) under the value. Drop the `กำไร/ขาดทุน` label in the row (keep it in the holding sheet) so the name and meta each fit on one line. already fixed: app/(app)/invest/invest-client.tsx:612; app/(app)/invest/invest-client.tsx:623
- [x] **N7 (F5, owner-accepted 2026-10-26)** Tx Row meta is now `time · account · category · payee`, where category and payee appear only when they are not the title (brief v6 Tx Row spec, idea-forge `3eea6c1`; Figma variant `22:1144`). Update the shared `components/transaction-row-copy.tsx` so Home, `/transactions` and detail follow it; keep the title rule from DS-3. F1–F4, F6, F7 adopted the app's existing behaviour into the frames, so they need no app change. already fixed: components/transaction-row-copy.tsx:88; app/(app)/transactions/transactions-client.tsx:180
**Acceptance:** one 390×844 Figma/app pair each for the account form, manual expense, transfer, slip confirm and `/invest`, using test user A; DS-3 E2E stays green.

## [DS-5] Honey fidelity pass — all screens vs Figma — 2026-10-24 · from design-studio
**From:** design-studio · **Status:** **APPROVED 2026-10-26** at `4fd79ed` (fix `581cc5e`). C4, S2, S7 and S9 are FIXED, with no regression on Home, the add sheet or `/transactions`, no hydration error, and clean `tsc` exit 0. Evidence: `design-studio/reviews/jodsa/2026-10-26-ds5-final/index.md`. N2–N5 moved to [DS-6]. **Retraction (Claude, 2026-10-26):** the round-2 "TYPECHECK [M]" item was a false positive — the error came from the `rtk` wrapper around `npx tsc`; the project's own TypeScript 5.9.3 (`rtk proxy npx tsc --noEmit --incremental false`) exits 0 on both the old and new `tsconfig.json`. The `.next/*` excludes Codex added are harmless and may stay. **F1–F7:** accepted by owner 2026-10-26 — Figma/brief being updated by design-studio.

**Supersedes:** [DS-4] (folded into C1, C3, C4 and C6 below)
**Implementation evidence (2026-10-24, `8cb5288`):** all C1–C13 shared primitives were completed before S1–S16. Section C (F1–F7) was deliberately left unchanged, and migrations 0011/0012 were not started. Forty 390×844 Figma/app pairs are indexed in `tests/e2e/evidence/ds-5/README.md`. After visual comparison, the Honey baseline was refreshed and then passed 29/29 without update mode. DS-3, contrast, and the signup journey remain green; exact commands and counts are recorded in the implementing commit.
**Verdict: CHANGES.** 40 built screens were compared with their Honey frames: 36 light and 4 dark. The finding count is
**9 H · 15 M · 5 L** (29 findings: 13 shared-component, 16 per-screen).
**Evidence:** side-by-side JPGs (Figma left, app right, 390×844, E2E test user A only, jodsa `eabc254`) are in
`design-studio/reviews/jodsa/2026-10-24-honey-fidelity/`; `index.md` maps each screen to its node and file, and
the harness is in `harness/`.
**Spec:** `idea-forge/ideas/jodsa/docs/07-design.md` § "Visual language v6 — Honey". Figma `85YURQNppODPO2dFxD8O6W`,
page `20:1071`; the component sets are in section `20:1072`.
**Not checked, because not built yet:** C1 frames `30:2231/2258/2390`, C2 `27:1654/27:1816`, the A3 display-name field, the C1
entry on the account sheet, and the C2 linked-cash parts of `33:3140`/`33:3189`.
Severity: **H** changes how the screen reads · **M** visible mismatch · **L** polish.

### A. Shared components first (fixing one primitive fixes many screens)
- [x] **C1 [H] Native `Select` dropdowns where the frames use chips or tiles.** These are: category (add sheet, slip confirm), bank
  (account form), period/scope/category (budget form), type/account/frequency (recurring form), trade type (add
  trade) and language/theme (settings). Spec: **Chip** (On = honey-soft + 1.5px `--honey-edge` + check icon, pill 36px, wrapping
  row); account choice = **Account Tile** grid; type = **Type Segmented**. Nodes: Chip/Account Tile/Type Segmented in
  `20:1072`; screens `27:1357`, `28:1781`, `29:2288`, `31:2545`, `32:2742`, `33:3189`, `34:3436`. Keep the
  `handleCategoryChange` path and the `เลือกตามหมวด` hint (DS-3).
- [x] **C2 [H] Forms open as centred `Dialog`s.** This affects the account, budget, recurring and add-holding forms. The spec is a bottom sheet:
  **Sheet Header** (grabber 40×4, title 20/600, a plain 44px ×), surface body, `--hero` scrim, sticky primary. A centred
  dialog is a v3 anti-pattern. Nodes `29:2288`, `31:2545`, `32:2742`; Sheet Header `21:1195`.
- [x] **C3 [H] Amount input.** The app shows a left-aligned filled well under a `จำนวนเงิน (บาท) *` label. The spec is the **Amount Input**:
  a muted 14 caption `จำนวนเงิน` centred over a **36/700 tabular** figure, with a hairline below; it is the focal point of every add
  sheet. Applies to add manual/transfer, slip confirm and the recurring form. Nodes `21:1186`, `27:1357`, `27:1487`, `28:1781`.
- [x] **C4 [M] Mode tabs and type control.** The pencil/camera icons are missing, and the active tab is a raised pill, not a 3px brown
  underline. There is an extra `ประเภท` label above the type control, and the label reads `โอนเงิน`; the frame says `โอน`. Nodes Mode Tabs `25:1163/25:1175`,
  Type Segmented `25:1112–25:1150`.
- [x] **C5 [M] Nav.**
  - The Home icon is a 4-square grid; the spec is a house. Budgets is a piggy bank; the spec is a wallet.
  - Active state is a honey disc around the icon; the spec is a honey pill (padding 2/12, 1.5px outline) + a 600 ink label.
  - On More sub-pages (`/accounts`, `/invest`, `/import`, `/recurring`, `/groups`, `/sessions`, `/settings`) no tab is
    active; เพิ่มเติม should be.
  - Nodes `22:1288/1323/1358/1393`.
- [x] **C6 [M] Page Header.** Every list page puts a large `+ เพิ่ม…` button on its own row under the title. On `/transactions`
  this duplicates the FAB. The spec is **title 28/700 + one Primary M pill (`+ เพิ่ม`, `+ เพิ่มบัญชี`…) on the same row**. Nodes
  `23:1218`; `29:1937`, `29:2119`, `31:2339`, `31:2606`, `32:2652`, `33:2848`, `34:3093`.
- [x] **C7 [H] Cards around each item, with inline pencil/trash icons, instead of hairline rows.** This shows on budgets, groups, recurring,
  sessions, settings, invest overview and the group-detail summary. v6: "lists use hairline rows … no card around each row".
  Use **List Row** / **Tx Row**, and move edit/delete into the item's detail sheet (destructive kept apart). Nodes `31:2339`, `31:2606`,
  `32:2652`, `34:3093`, `34:3436`, `33:2932`.
- [x] **C8 [H] `/budgets` does not use the Budget Band.**
  - The app shows `฿8,343.00 / ฿10,000.00` inside a blush inner box, with satang.
  - Labels wrap ("ทั้งหมด ราย / เดือน").
  - The spec is **Budget Band**: title row `งบเดือนนี้ · ทั้งหมด … อีก N วัน ›`, `เหลือ ฿8,052` 20/600 + `จาก ฿10,000` 14 muted, a 10px
    honey fill with outline, and a caption. **Over** = blush band + alert icon + `เกินงบ ฿x` in `--destructive`.
  - Nodes `22:1195`, `22:1210`; `31:2339`.
- [x] **C9 [M] Tx Row is not used** in group detail (category beside the title, full date, a red ×) or in the holding trades list. Spec
  Tx Row `22:1122…`; nodes `31:2671`, `33:3140`.
- [x] **C10 [M] Page Tabs.** `/budgets` and `/invest` use underline tabs. On `/invest` the tabs sit **above** the page title. The spec is
  a segmented `--muted` track under the header. Nodes `25:1195–25:1211`; `31:2339`, `33:2848`.
- [x] **C11 [L] Sheet close button.** Some sheets (breakdown, slip queue) draw an outlined circle around ×, and the add-sheet header
  has ~40px of dead space under the title. Spec: Sheet Header `21:1195`.
- [x] **C12 [M] Date formats are mixed.** Day headers show the CE year (`ส. 24 ต.ค. 2026`), holdings show BE (`1/1/2569`),
  recurring shows ISO (`2026-11-25`), and the detail sheet shows `24 ต.ค. 2026`. The frames use `พ. 21 ต.ค.` (no year in the current year) and
  `8 ก.ย. 2569`. Pick one Thai date formatter and use it everywhere (ties to Phase B #2).
- [x] **C13 [M] The primary action in detail sheets.** `แก้ไข` is a honey Primary in the transaction, account and holding sheets, and the destructive text
  sits right under it. The spec is **Secondary** แก้ไข, with destructive apart (rule: destructive never next to the primary). Nodes `29:2082`, `29:2211`,
  `33:3140`.

### B. Per-screen leftovers
- [x] **S1 [H] Transaction detail sheet.** The title is the generic `รายการ`, and the amount sits left beside a red stripe with only one meta
  line. The spec is **title = shown name**, centred Amount Input (`รายจ่าย · อาหาร` caption), then a field list (ชื่อที่แสดง,
  ผู้รับ/ผู้จ่าย, บัญชี, วันเวลา, กลุ่ม, ที่มา). The user currently cannot see the category, group or source. Node `29:2082`.
- [x] **S2 [H] Slip confirm still renders the legacy form.** It has a `ยืนยันรายการ` sub-header, a type Select, an amount text field, a category Select and a
  `Ref (จาก QR)` field. **An `OCR debug` disclosure is visible to users.** Spec `28:1781`: privacy line, read badge + slip thumb,
  Amount Input, category chips → AccountGrid → payee → `+ ตั้งชื่อที่แสดงเอง` → date → CTA. Hide OCR debug outside dev.
- [x] **S3 [H] Slip queue.**
  - A failed row shows the raw English `The source image could not be decoded.` Use Thai, for example `อ่านรูปนี้ไม่ได้`.
  - Row meta shows the file name (`slip-a.png`); the spec is `date · account`.
  - With nothing ready, the CTA reads `ตรวจสลิปที่เหลือ (0)`.
  - Close-with-unsaved is an inline banner with `ปิดทิ้ง` right beside the primary. The spec puts destructive apart (Dialog `23:1213`).
  - Nodes `28:1893`, `28:2001`.
- [x] **S4 [H] Payment session detail overflows 390px.** The link card and URL are clipped past the right edge. Node `34:3227`.
- [x] **S5 [L] Home.**
  - The hero uses a radial gradient (v3: no gradients on content surfaces); spec is a flat `--hero`.
  - The budget band has ~32px of extra bottom padding.
  - Node `26:1166` / `34:3525`.
- [x] **S6 [M] Balance breakdown.** The caption `บัญชี + ลงทุน (ลงทุนเป็นมูลค่าที่กรอกเอง)` is missing above the total, and the investments heading uses a 📈
  emoji. Honey uses the TrendingUp icon, no emoji. Node `26:1368`.
- [x] **S7 [M] Accounts.**
  - There is no `รวม 6 บัญชี ฿…` summary.
  - The bank is drawn as a honey-soft pill that reads like a *selected chip*; the spec is a List Row `make · KBank` with the balance right.
  - Node `29:2119`.
- [x] **S8 [M] Account detail.** The balance is left-aligned with no caption, and there are no recent rows. Spec: centred Amount Input (`ยอดคงเหลือ · KBank ••1234`)
  + recent Tx Rows. Node `29:2211`.
- [x] **S9 [M] Invest holdings.** There is no total or unpriced note, and the rows lack the symbol disc and the P&L line. Node `33:2848`.
- [x] **S10 [M] Invest overview.** The app uses a donut chart where the spec has single-colour honey % bars with words, the total sits inside a card, and
  `อัปเดตราคา` / `บันทึกสแนปช็อต` are not at the top. Node `33:2932` / dark `34:3621`.
- [x] **S11 [M] Add trade** renders inline inside the holding sheet with a type Select. The spec is its own sheet with type chips. Node `33:3189`.
- [x] **S12 [M] Recurring.** Each rule card leads with the amount and shows ISO dates. Spec: Tx Row (title = category, see frame note F1) + a last-run line.
  Node `32:2652`.
- [x] **S13 [M] Sessions / trip.**
  - The trip row shows a meaningless `฿0.00 / ฿0.00 บันทึก` and an inline trash icon.
  - In trip manage, `ปิดทริป` sits among the link buttons; the spec separates it as a destructive item.
  - Nodes `34:3093`, `34:3164`.
- [x] **S14 [L] Import** has no page title or privacy line. Node `32:2828`.
- [x] **S15 [L] Settings** has no `ออกจากระบบ` row on mobile. Node `34:3436`.
- [x] **S16 [L] Trust notes** use a beige panel; the spec is `--info-soft` + info icon. This affects guest pay, guest trip and trip manage. Nodes `34:3288`,
  `34:3318`, `34:3164`.

### C. Where the frame is wrong or the app is better (design-studio will update Figma/brief; do not "fix" the app)
- **F1** The recurring frame titles rules by name (`ค่าเช่าห้อง`), but `recurring_rules` has no name column. The frame will
  title by category. A rule name would be new behaviour and an owner call.
- **F2** The invest plan frame shows 3 asset classes; the app correctly lists all six target inputs and the full disclaimer.
  The frame will follow the app's content in Honey styling.
- **F3** First run: the app auto-opens the first-account sheet with the mascot (J4, v4 F4 allowed). That beats the frame's inline card, so
  the frame will show the sheet.
- **F4** Transfer rows: the app titles `→ Dime! Save` with `make` in the meta. That avoids repeating the account and follows the brief's
  "account shown once". The frame's `โอน make → Dime! Save` will change.
- **F5 (owner call)** The frames show the category in Tx Row meta (`12:30 · make · อาหาร`); the v6 brief rule (time · account ·
  payee-when-not-title) and the app drop it. design-studio recommends adding the category to meta. Until the owner decides,
  the app keeps the brief rule.
- **F6** Trip/payment owner pages: the app's link block (URL + คัดลอก + เปิดดู) is more useful than the frame's single button.
  Keep it, and fix the S4 overflow and the destructive placement.
- **F7** More: the app's honey-soft icon discs on the tiles are nicer than the frame's; the frame will adopt them.

### Suggested fix order
1. **Primitives:** C1 Chip/select replacement, C3 Amount Input, C2 sheet instead of dialog, C6 Page Header, C10 Page Tabs, C5 Nav icons and
   active state, C11, C13.
2. **Money components:** C8 Budget Band on `/budgets`, C7 hairline List/Tx Rows replacing per-item cards, C9 Tx Row everywhere,
   C12 one date formatter.
3. **Per-screen H:** S2 slip confirm (hide OCR debug), S3 slip queue copy and CTA, S1 transaction detail, S4 overflow.
4. **M/L leftovers:** S5–S16.

### Acceptance
- **One side-by-side per screen** against its Figma node: Figma export left, app right at 390×844, test user A. Use the same
  pairs as `design-studio/reviews/jodsa/2026-10-24-honey-fidelity/index.md` (dark for D1–D4), and attach them to the fix
  commit. The R4 `honey-visual` baselines snapshot the app itself, so they cannot prove fidelity.
- **DS-3 E2E stays green** (category-before-account, `เลือกตามหมวด` hint, accountTouched precedence, Tx Row title/meta), and so do
  the contrast spec (`tests/e2e/m9-contrast.spec.ts`) and the existing journey E2E.
- **Re-baseline `honey-visual.spec.ts` only after the pairs match**, screen by screen. Do not re-baseline to make a red pair pass.
- Out of scope: no migration (0011/0012 are untouched by this item). Section C items are not app changes.
- **Not design (for QA):** the Next.js dev overlay shows "1 Issue" on `/accounts`, `/groups`, `/sessions` and `/sessions/[id]`.
  That is a runtime warning or error worth a look.

### Re-review 2026-10-25 (design-studio, independent)
**Evidence:** I re-ran my own harness, not Codex's pairs. It covered the same 40 states, at 390×844, as test user A only, against jodsa `ce023ec`. The Figma-left/app-right pairs, `index.md`
and the harness are in `design-studio/reviews/jodsa/2026-10-25-ds5-recheck/`. Codex's `tests/e2e/evidence/ds-5/` pairs were treated as
a claim and not used for these verdicts.
**Not viewed by eye this round:** 01, 02, 04, 31, 37, 38, 39, D1, D2, D4. They were captured, but not used for any verdict below.
**Totals:** 17 FIXED · 10 PARTIAL · 1 NOT FIXED · 1 REGRESSED (29 gaps) + 5 NEW.

| Gap | Verdict | What the re-shot pair shows |
|---|---|---|
| C1 Select → chips/tiles | FIXED | Chips on the add sheet, slip confirm, account/budget/recurring forms, add trade and settings; AccountGrid in forms. |
| C2 Dialog → bottom sheet | FIXED | Account, budget, recurring and add-trade forms are sheets with grabber + 44px ×. |
| C3 Amount Input | FIXED | Centred caption + large figure + hairline (manual, transfer, slip, recurring). See N5 for slip formatting. |
| C4 Mode tabs / type control | PARTIAL | Icons, underline, `โอน` and no `ประเภท` label are all done. The active mode tab still renders as a raised card with a shadow. The slip-confirm and recurring type controls have no type icons, and the recurring control lists รายจ่าย first. |
| C5 Nav | FIXED | House/wallet icons, honey pill active state, and เพิ่มเติม active on More sub-pages. |
| C6 Page Header | PARTIAL | Title and action are on one row everywhere. The action labels are long (`+ เพิ่มรายการประจำ`, `+ เพิ่มงบประมาณ`, `+ สร้างรายการ`); on `/recurring` the title wraps to two lines. Spec: short `+ เพิ่ม`-style labels. |
| C7 Per-item cards → hairline rows | PARTIAL | Budgets, groups, recurring, sessions and settings are now hairline rows. Still card stacks: trip manage `34:3164`, payment detail `34:3227`, the group-detail summary card, and the boxed trade row in the holding sheet. |
| C8 Budget Band on `/budgets` | FIXED | Normal and Over bands match `22:1195`/`22:1210`. |
| C9 Tx Row everywhere | PARTIAL | Group detail now uses Tx Row. The holding-sheet trade is still a bordered box (`33:3140`). |
| C10 Page Tabs | FIXED | Segmented track under the header on `/budgets` and `/invest`. |
| C11 Sheet close button | PARTIAL | The plain × is fixed. The add sheet still has ~40px of dead space under `บันทึกรายการ`. |
| C12 One date formatter | **REGRESSED [H]** | `/transactions` throws **"Hydration failed because the server rendered text didn't match the client"**. The server renders `เมื่อวาน · ส. 24`; the client renders `เมื่อวาน · เสาร์ 24 ต.ค. 2569`. After hydration every heading shows a full weekday + the BE year **in the current year** (`วันนี้ · อาทิตย์ 25 ต.ค. 2569`); spec `พ. 21 ต.ค.`. **Likely cause, unverified:** `lib/date-display.ts` `calendarYear()` does `Number(Intl.DateTimeFormat('th-TH-u-ca-buddhist', {year}).format())`. If the browser's ICU returns `พ.ศ. 2569`, this gives `NaN` and `includeYear` becomes true. Node and Chrome ICU also differ for `weekday:'short'` (`ส.` vs `เสาร์`). Fix: format on one side only, or derive the year from `formatToParts`. Screenshot: `overlay-transactions-hydration-error.png`. |
| C13 Detail-sheet primary | FIXED | `แก้ไข` is Secondary in the transaction, account and holding sheets. |
| S1 Transaction detail | FIXED | Shown-name title, centred amount, full field list. |
| S2 Slip confirm | PARTIAL | OCR debug, Ref field and type Select are gone; chips and centred amount are in. Still missing: the slip thumb + read badge row from `28:1781`. See N5. |
| S3 Slip queue | FIXED | Thai error copy, date · account meta, proper CTA; close-confirm is a Dialog. |
| S4 Payment detail overflow | FIXED | No horizontal clipping at 390. |
| S5 Home polish | NOT FIXED [L] | The hero still has a radial gradient; the budget band keeps ~32px of extra bottom padding. |
| S6 Breakdown | FIXED | Caption present; the emoji is replaced by the TrendingUp icon. |
| S7 Accounts | PARTIAL | The bank pill is gone. The total is a small inline line `รวม 6 บัญชี ฿19,250.38`; spec `29:2119` shows a 28/700 figure. |
| S8 Account detail | FIXED | Centred amount and recent Tx Rows. |
| S9 Invest holdings | PARTIAL | Total, symbol disc and P&L line are in. The `มูลค่ารวม (THB) · กรอกเอง` label is missing, and the holding name truncates (`ปตท. จำกัด ...`) because the two chips stack beside it. |
| S10 Invest overview | FIXED | Single-colour % bars, actions at the top, no card. |
| S11 Add trade | FIXED | Its own sheet with type chips. |
| S12 Recurring | PARTIAL | Hairline rows, category title and BE dates are in. Rows have no type badge icon (spec Tx Row), and the page title wraps (C6). |
| S13 Sessions / trip | PARTIAL | The list is fixed (no ฿0.00 line, no trash). Trip manage and payment detail are still cards. `ปิดรับ` still sits inside the link block next to คัดลอก/เปิดดู; spec: destructive apart. |
| S14 Import | FIXED | Title and privacy line. |
| S15 Settings logout | FIXED | `ออกจากระบบ` row present. |
| S16 Trust notes | FIXED | `--info-soft` + info icon on trip manage (`35`). Guest pay and guest trip were not viewed this round. |

**NEW (not in DS-5 originally):**
- **N1 [M]** The recurring form's account tiles show `—` instead of balances (`27-recurring-form.jpg`). In the add sheet the same AccountGrid shows balances.
- **N2 [L]** Bank chips in the account form mix English (`Other`) and uppercase codes (`KIATNAKIN`, `LH Bank`) into Thai UI. Spec `29:2288` uses Thai labels (`อื่นๆ`).
- **N3 [L]** Expense-mode category chips also offer income categories (`เงินเดือน`, `ฟรีแลนซ์`). This is probably carried over from the old Select; it should be filtered by type.
- **N4 [L]** The add-sheet transfer swap is plain text `⇅ สลับบัญชี`. The anchored Swap Divider pill `25:1187` is not used.
- **N5 [L]** The slip-confirm amount renders without a thousands separator (`฿1250.00`); the add sheet shows `฿1,250.00`.

**Reviewer note 2026-10-25 (Claude):** C12 cause partly confirmed — on this machine Node 24 formats `Intl.DateTimeFormat('th-TH-u-ca-buddhist',{year:'numeric'})` as `"พ.ศ. 2569"`, so `Number()` is `NaN` and `valueYear !== currentYear` is always true; any runtime whose ICU emits the prefix shows the year, and server/client ICU differ on the weekday form too. Fix by computing the year numerically (e.g. `formatToParts` → `year` part, or Gregorian year from an `en-CA` Bangkok date) and render headings from one deterministic formatter; add a unit test that asserts no year in the current year, and an E2E that fails on any console hydration error. Also verified at `ce023ec`: `tsc` 0, vitest 333 passed / 34 skipped.

**Implementation sync 2026-10-25 (`64bc644`):** addressed C12 first, then N1, then every item marked PARTIAL in C → S order. C12 now derives numeric Bangkok date parts through one formatter path; the current-year unit test and hydration-console E2E are in `tests/unit/date-display.test.ts` and `tests/e2e/ds5-date-hydration.spec.ts`. The same E2E verifies recurring account balances for N1. Fourteen fresh 390×844 Figma/app pairs for every changed page are indexed in `tests/e2e/evidence/ds-5-recheck-2026-10-25/README.md`; Honey baselines were updated only after those pairs were inspected. Final gates: `tsc` exit 0; vitest 334 passed / 34 skipped; DS-3 + C12/N1 + contrast 8/8; Honey visual 29/29 without update mode. F1–F7 and migration 0011 remain untouched. DS-5 stays open for independent design-studio re-review.

### Re-review round 2 — 2026-10-26 (design-studio, independent)
**Evidence:** I ran my own harness again and did not use Codex's `ds-5-recheck-2026-10-25/` pairs. It covered 17 states at 390×844 with E2E test user A only, against jodsa `42031ad`.
The Figma-left/app-right pairs, `index.md` and the harness are in `design-studio/reviews/jodsa/2026-10-26-ds5-round2/`. The run passed 3/3 tests with 16/16 steps OK.
**Console:** I captured console errors, warnings and page errors on `/transactions`, `/dashboard`, `/accounts`, `/budgets`, `/groups`, `/groups/[id]`,
`/recurring`, `/invest`, `/sessions` and both `/sessions/[id]` pages, and while the add/slip sheet was open. **There was no hydration error and no `pageerror`, and no dev-overlay
issue badge appeared on any route** (`harness/console-capture.txt`). The only entries are Radix "Missing `Description`" warnings on the recurring and holding sheets.
**Totals for the 13 items re-checked:** 9 FIXED · 4 PARTIAL · 0 NOT FIXED · 0 REGRESSED. Home and the add sheet show no regressions.

| Gap | Round 2 | What the re-shot pair shows |
|---|---|---|
| C12 Date formatter | FIXED | There is no hydration error on `/transactions`. Headings read `วันนี้ · อา. 25 ต.ค.`, `เมื่อวาน · ส. 24 ต.ค.` and `ศ. 23 ต.ค.`: short weekday and no year in the current year, matching `29:1937`. A previous-year heading lies below the captured viewport, so the with-year branch rests on `tests/unit/date-display.test.ts` (not seen by eye). |
| N1 Recurring tiles | FIXED | The recurring-form AccountGrid shows balances (`฿420`, `฿5,630`, `-฿1,299`…). |
| C4 Mode tabs / type control | **PARTIAL [L]** | The slip-confirm and recurring type controls now have icons, with รายรับ first: fixed. The active mode tab still looks raised. `probe-add-sheet.spec.ts` reads its computed `box-shadow` as `0 1px 2px -1px …, 0 8px 22px -12px …`. Cause: `SegmentedItem` adds `shadow-soft` when active (`components/ui/segmented.tsx:29`), and `tailwind-merge` does not treat the custom `shadow-soft` as a shadow class, so the `shadow-none` that `app-shell.tsx` passes does not cancel it. Fix: drop `shadow-soft` for the tab use (or teach `cn` that `shadow-soft` is a shadow). Spec `25:1163`: a flat 3px underline. |
| C6 Page Header | FIXED | `/recurring`, `/budgets` and `/sessions` now use `+ เพิ่ม`, and every title fits on one row. `/accounts`, `/groups` and `/invest` keep `+ เพิ่มบัญชี`/`+ เพิ่มกลุ่ม`/`+ เพิ่มสินทรัพย์`, as in their frames. |
| C7 Cards → hairline rows | FIXED | The trip manage, payment detail, group-detail summary and `สรุปของคุณ` blocks are now hairline sections, not cards. |
| C9 Tx Row in holding sheet | FIXED | The trade is a hairline row with an icon disc, a date, the amount and a chevron. In my capture it shows its focus-visible fill only because the sheet was opened from a deep link (see `index.md`). |
| C11 Add-sheet header | FIXED | Measured in the live DOM: 20px from the title box to the mode tabs. The frame has about 22px. This region is pixel-identical to my round-1 capture, so my round-1 "~40px dead space" was a misreading, not something `64bc644` changed. |
| S2 Slip confirm | **PARTIAL [L]** | The thumb row now exists, but it reads `✦ พร้อม` (green text) above the file name `slip-a.png`. Spec `28:1781` has a green `✓ อ่านจากสลิปแล้ว` pill above `KBank · เลขอ้างอิง 0142…88`. The file name is the same meaningless meta S3 removed from the queue. Use bank + masked ref from the parsed slip. |
| S5 Home polish | FIXED | The hero is a flat `--hero`. The budget band's bottom gap matches the frame (about 40px from caption to divider in the pair, vs about 60px before). |
| S7 Accounts total | **PARTIAL [L]** | The whole sentence `รวม 6 บัญชี ฿19,051.38` is now 28/700, so the label shouts as loudly as the money. Spec `29:2119`: a muted 14 caption `รวม 6 บัญชี`, then `฿26,940.38` alone at 28/700. |
| S9 Invest holdings | **PARTIAL [L]** | `มูลค่ารวม (THB) · กรอกเอง` is in, and the name no longer truncates. But asset class and sleeve still render as two stacked badge chips beside the name, so `ปตท. จำกัด (มหาชน)` wraps and the row is four lines tall. Spec `33:2848`: one muted meta line `หุ้นไทย (SET) · หลัก (Core) · 10 หน่วย`. The total `≈ ฿21,279.00` is 18/600, where the spec has a 28/700 figure (`≈ ฿27,379`). |
| S12 Recurring | FIXED | The rows have a type badge icon and a category title, and the page title fits on one line. Note (not blocking): the last-run text is inline in the meta, so the meta wraps to three lines. The frame puts `หักล่าสุด:` on its own line under the row. |
| S13 Sessions / trip | FIXED | Trip manage and payment detail are hairline sections. On payment detail, `ปิดรับ` is now a full-width destructive outline button below the slip list, away from the link block (seen). On trip manage, `ปิดทริป` is below the fold in my capture. The code at `trip-manage-client.tsx:127` renders it the same way, after the trip content. |

**Still open, unchanged (not re-checked beyond a glance):** N2 (not viewed), N3 (still visible: expense chips offer `เงินเดือน`/`ฟรีแลนซ์`), N4 (still visible: plain `⇅ สลับบัญชี`) and N5 (still visible: `฿1250.00` on slip confirm), all [L]. S3, which was FIXED in round 1, was captured (`11-add-slip-queue.jpg`) but not viewed.
**To approve DS-5:** fix C4, S2, S7 and S9 above. Each needs one pair: 06, 10, 15 and 29. N2–N5 can then move to their own item.

**Implementation sync 2026-10-25 (`581cc5e`):** completed C4, S2, S7, S9 and the clean-typecheck configuration. The four 390×844 Figma/app pairs are indexed in `tests/e2e/evidence/ds-5-open-items-2026-10-25/README.md`; they were inspected before updating the two affected Accounts Honey baselines. Gates: focused DS-5 E2E 5/5, DS-3 + contrast 6/6, focused Honey visual 7/7 without update mode, Vitest 334 passed / 34 skipped, and `pnpm -s tsc --noEmit --incremental false` exit 0. Compiler `--listFiles` contains only `.next/types/routes.d.ts` and `.next/types/validator.ts` under `.next`. Post-mortem: `docs/postmortems/DS-5-round2-open-items.md`. N2–N5 remain separate; F1–F7 and migration 0011 were not touched. DS-5 awaits independent design-studio re-review.

**F1–F7: accepted by owner 2026-10-26 — Figma/brief being updated by design-studio** (no app change).

## [DS-4] Add sheet + /transactions header still differ from the Honey frames — 2026-10-23 · from review session (Claude)
**Status:** SUPERSEDED by DS-5 (2026-10-24). Every point below is folded into [DS-5] (C1, C3, C4, C6); the text is kept for history.
Original status: OPEN — R3 residue, not DS-3 scope. Found in the reviewer's own 390×844 shots (test user A) vs Figma `27:1357` and the
transactions frame in section `29:1936`. R4 baselines snapshot the app, so they could not catch these.
- **Category is a `Select` dropdown**; Figma uses a wrapping row of category **chips** (selected = honey fill + ✓ + brown outline).
- **Amount is a left-aligned input well under a "จำนวนเงิน (บาท) *" label**; Figma centres a small muted "จำนวนเงิน" over a large
  focal figure, hairline below. The extra "ประเภท" label above the type segmented control is not in the frame.
- **Mode tabs** lack the pencil/camera icons and the underline style of the frame.
- **`/transactions` header** has a large full-width-style "+ เพิ่มรายการ" button that duplicates the FAB; Figma: title + search icon +
  small "+ เพิ่ม" honey pill on one row.
**Acceptance:** side-by-side vs the Figma nodes for manual expense, transfer and `/transactions`; DS-3 E2E stays green (category
chips must keep the same `handleCategoryChange` path and the `เลือกตามหมวด` hint).

## [DS-3] Add sheet: หมวดหมู่ before บัญชี · Tx Row title rule — 2026-10-23 · from review session (Claude) for owner + design-studio
**Status:** RESOLVED 2026-10-23 — manual and slip-confirm now render category before account without changing the `accountTouched` guard; the right label distinguishes category defaults, slip matches, and manual selection. Home, `/transactions`, and detail share one Tx Row title/meta implementation. DS-3 E2E passes the category-default/manual-touch cases plus payee-less/payee rows on all three surfaces; Figma/app pairs are in `project/jodsa/tests/e2e/evidence/ds-3/side-by-side-*.png`. Migration 0011 was not started.
**Reviewer re-check 2026-10-23 (Claude): CONFIRMED** at `247acf3` — `tsc` 0, vitest 333/34 skipped; own shots: category sits above the account grid, payee-less rows title = category with meta "time · account" on `/transactions`. Visual gaps outside DS-3 scope filed as [DS-4].
**Disk sync:** implementation, E2E, and Figma comparison evidence landed in `5fdeb78`.

**1. Owner decision 2026-10-23: category before account.** `components/transaction-form.tsx` `handleCategoryChange`
re-defaults `accountId` from `lastByCategory` unless `accountTouched`. With the account grid above the category
chips, picking a category makes the already-passed grid selection jump. New order for expense/income: amount →
หมวดหมู่ → บัญชี → ผู้รับ/ผู้จ่าย → date → save; the grid's right label reads `เลือกตามหมวด <category>` when the
account came from the category default (else the current `เลือกแล้ว: <name>`). Same order in
`components/slip-confirm-form.tsx` (its slip-matched account can also be re-defaulted, see `reapplyAccountDefault`).
Transfer / ลงทุน / ถอนจากพอร์ต have no category — unchanged. Keep the `accountTouched` precedence exactly as is.
Spec: 07-design.md v6 "Category before account (2026-10-23)" (idea-forge `c60b9eb`); Figma manual `27:1357`
(hint `27:1402`), slip confirm `28:1781`.

**2. Tx Row title rule not followed (found re-checking DS-2).** Home today rows render the **account** as the title
with the category beside it and only the time as meta ("make เดินทาง / 22:46"). Brief v6 Tx Row: title =
display name ?? payee ?? **category**; meta = time · account (· payee when it is not the title), account shown once.
Fix in the shared row so Home, `/transactions` and detail stay consistent.

**Acceptance:** E2E: choose a category whose last-used account differs → the grid selection changes *below* the
chips and the hint shows `เลือกตามหมวด …`; pick an account manually, then change category → account unchanged.
Row title/meta assertions for a payee-less and a payee row. Side-by-side vs Figma for manual + slip confirm.

## [DS-2] Home: remove quick-add and match the Honey Figma frame — 2026-10-23 · from review session (Claude) for owner + design-studio
**Status:** RESOLVED 2026-10-23 — `/dashboard` now follows the Honey Home composition (hero → budget band → today list) with the centre ＋ FAB as its sole add entry. Quick-add coverage now opens the global sheet, the 390×844 evidence pairs for filled / empty-today / over-budget / dark live in `tests/e2e/evidence/ds-2/side-by-side-*.png`, and only the Home light/dark baselines were refreshed after those comparisons. Migration 0011 was not started.
**Disk sync:** implementation and evidence landed in `6f54606`.
**Reviewer re-check 2026-10-23 (Claude): CONFIRMED** at `c66de6d` — quick-add gone (no `QuickAddCard` use left), `tsc` 0, vitest 333 passed / 34 skipped; own 390×844 screenshots (test user A, light + dark) show hero two-line sub-rows with dots, flat budget band without satang, and 3 today rows above the nav, matching Figma `26:1166`/`34:3525`. One rule gap carried to [DS-3] item 2 (Tx Row title). Empty/over-budget states taken from Codex evidence, not re-shot.

**Owner decision 2026-10-23:** remove the จดเร็ว quick-add block (`components/quick-add-card.tsx` usage on
`/dashboard`) from Home entirely. The centre ＋ FAB is the only entry point; its sheet's สลิป mode keeps OWNER-FB #9
satisfied. Home = Hero card → Budget band → รายการวันนี้. Spec: `idea-forge/ideas/jodsa/docs/07-design.md` v6
section, "Home without quick-add (2026-10-23)" (idea-forge `4506100`); Figma `85YURQNppODPO2dFxD8O6W` light Home
`26:1166`, dark `34:3525`, empty-today `42:3786`, component `Today List` `42:3719`.

**Fidelity gaps found by side-by-side at 390×844 (test user A), besides the quick-add:**
- Hero sub-lines are single rows with the update date jammed inline ("≈฿21,279.00 · อัปเดต 23 ต.ค."). Figma: two-line
  rows (label + muted meta "6 บัญชี" / "อัปเดต …"), amount right + chevron, hairline between, coloured dot markers.
- Budget is a bordered card with everything bold and `.00` ("เหลือ ฿8,541.00 จาก ฿10,000.00", days on the amount
  row). Figma: flat band with hairlines, header row "งบเดือนนี้ … อีก N วัน ›", bold "เหลือ ฿8,052" + muted small
  "จาก ฿10,000" (no satang), footer "ใช้ไป … · ใช้ได้อีกวันละ ~…".
- Overall type/padding run larger than the frame, so the today list starts below the fold. Use the brief's
  type scale and the frame's spacing (hero 0/324, budget 324/150, today list from 474, first 3 rows above the nav).

**Acceptance:** (1) no quick-add on `/dashboard`; ＋ → sheet → สลิป works; existing quick-add E2E assertions are
moved to the sheet, not deleted. (2) At 390×844, light + dark, the first today row is fully visible above the nav
with 3 seeded rows. (3) Attach a **side-by-side** of each Home state (filled, empty-today, over-budget, dark) next
to its Figma node export — the R4 baselines are self-referential (they snapshot the app, not Figma) and cannot
prove fidelity on their own. (4) Re-baseline `honey-visual.spec.ts` Home only after (3).

Reviewer note on RV-OWNERFB-2: browser-confirmed 2026-10-23 — ฿1,459 expense + ฿15,000 income against ฿10,000
shows "เหลือ ฿8,541".

## [RV-OWNERFB-2] Home budget strip counts income as spending — 2026-10-21 · from review session (Claude)
**Status:** RESOLVED 2026-10-22 — `spentForBudget` now rejects non-expense rows defensively; the unit regression mixes ฿500 expense with ฿1,200 income, and the B2 browser fixture proves the strip still shows ฿9,500 remaining. Focused unit tests pass 6/6, typecheck passes, and the Home E2E spec passes 6/6. A full 110-test E2E attempt was not green: 35 tests passed before unrelated cross-feature 120-second timeouts began, so the repeated timeout run was stopped. Post-mortem: `docs/postmortems/RV-OWNERFB-2-home-budget-income.md`.

Reported by design-studio's screenshots,
confirmed by source and by the reviewer's own 2026-10-21 screenshot (฿500 expense + ฿1,200 income against a
฿10,000 budget showed "เหลือ ฿8,300", i.e. ฿1,700 spent).

`app/(app)/dashboard/page.tsx` queries `monthTx` with `.in('type', ['income', 'expense'])` (it also feeds
`buildLastAccountMap`) and passes it straight to `budgetStatus(budget, monthTx as ExpenseRow[], now)`.
`lib/budget.ts` documents that budgets track expense only and that **the caller** must pass `type='expense'` rows;
it does not filter. So every income row inflates "spent", "เหลือ", the bar and "ใช้ได้อีกวันละ", and can flip the
strip to "เกินงบ". The pre-B2 one-liner had the same call, so this likely predates `cb67fae`. Fix: filter to
`type === 'expense'` before `budgetStatus` (or make `spentForBudget` ignore non-expense rows defensively, with the
row type in `ExpenseRow`). Check `/budgets` and any other `budgetStatus` caller for the same pattern. Tests: a unit
test with mixed income/expense rows, and extend the B2 E2E fixture with an income row so ฿9,500 still holds.

## [RV-OWNERFB-1] Home B1 counts fully-sold holdings in the investment total — 2026-10-21 · from review session (Claude)
**Status:** RESOLVED — 2026-10-21. Home now reads the investment ledger, applies the same ledger-quantity-zero rule as QA-INVEST-1, and omits closed holdings from both the investment total and breakdown. The focused stale-value unit test reproduced the pre-fix failure (`120000n` received instead of `0n`); the fixed suite passes 332 tests with 34 live-RLS tests skipped. The deterministic browser fixture proves Home and `/invest` both show ฿1,000 while a fully sold holding retains a stale ฿5,000 stored value, and the Home breakdown contains only the active holding (`5 passed`). Typecheck and lint pass. Production owner data and deployment were not changed or verified.
**Reviewer re-check 2026-10-21 (Claude): CONFIRMED** at `d81940d`. Source fix in `8ea8585` reviewed; `tsc` 0, lint 0,
vitest 332 passed / 34 skipped re-run independently. Mobile (iPhone 13) screenshots on the E2E test user: Home shows
≈฿1,700 = ฿700 cash + ≈฿1,000 investments with the stale ฿5,000 sold holding omitted; breakdown sheet lists 6 accounts.
A2 `4fd4291` matches brief A2 (3-col tiles with balances, ✓ selected state, dimmed-in-place transfer source, swap);
B3 daily "จ่าย" total and B4 type icons/signs visible on `/transactions`. A one-off Next dev-overlay "1 Issue" on the
first cold run did not reproduce on two re-runs with console capture (no errors/warnings).

**Post-mortem:** `docs/postmortems/RV-OWNERFB-1-home-closed-holding.md`.

`app/(app)/dashboard/page.tsx` sums `valueCurrentHolding()` (`lib/invest/portfolio.ts`) over **every** row of
`holdings`, reading the stored `current_value_minor` "without loading the trade ledger". QA-INVEST-1 (`e6ff4cb`)
established that the stored current value is **stale once ledger quantity reaches 0** and made ledger quantity
authoritative everywhere in `/invest`. Home now bypasses that rule, so a fully sold holding (the owner sold SGOV on
2026-10-07) is still added to เงินทั้งหมด and listed in `components/balance-breakdown-sheet.tsx` — Home and `/invest`
will disagree. Fix: derive closed status from the ledger (reuse the cost-basis / `aggregateByAsset` path, or a
lightweight per-holding qty sum) and exclude qty === 0 holdings from both the total and the breakdown list. Add a
unit test with a fully sold holding that has a non-null stale `current_value_minor`, and an E2E assertion that Home's
investment sub-line equals the `/invest` total.

Verified as claimed at `677092d`: `tsc` 0, lint 0, vitest 331 passed / 34 skipped. New light-theme type tokens
measure 5.24–5.92:1 on card and page background (dark 6.21–8.31:1), meeting the B4 brief. The `/invest` date fix
(`b3d044f`) is correct for new writes; existing shifted rows remain unrepaired, as the post-mortem states.

## [SPEC-6] Ballast sleeve: classification and reporting — 2026-10-10
**From:** idea-forge
**Status:** RESOLVED — 2026-10-20: implementation `8b16f02`, applied owner-authorized SQL 0010, independent QA GREEN `757ef83` and PM APPROVED `33bff60`. Acceptance covers code and targeted behavior; deployment and owner reclassification are not certified.
**Related:** QA-INVEST-2.

### Approved change
- [x] Extend `holdings.sleeve` to `core|ballast|satellite|risk_capital`; preserve default core, legacy labels and risk-capital warnings.
- [x] Add Ballast / ตัวถ่วง (Ballast), portfolio-role wording and contextual helper to create/edit forms, badges, allocation and snapshots.
- [x] Hand-author the next CHECK-constraint migration and align schema metadata, Supabase types and Zod validation. Preserve rows, policies, grants, defaults and NOT NULL; no automatic backfill.
- [x] Reclassify only through explicit authenticated user edits; preserve broker, ledger, quantities, valuation, FX, cost and P&L. Historical snapshots and plans remain unchanged.
- [x] Verify four-value validation/persistence, 60/20/10/10 allocation, same-asset/different-sleeve grouping, old/new snapshots, Thai/English create-edit-reload and live two-user isolation. Coordinate with QA-INVEST-1 valuation fixes.

**Closure evidence:** `qa-lab/projects/jodsa/runs/QA-SPEC6-ballast-live-2026-10-19.md` and sanitized summary: 32 behavior cases + setup passed, zero skips/failures/flakes; 327 unit tests passed / 34 API-level live-RLS tests skipped, typecheck/lint exit 0. `pm-desk/projects/jodsa/reviews/SPEC-6-ballast-review-2026-10-20.md` independently approves code/spec and targeted behavior. Paths are workspace-root-relative. Post-mortem: `project/jodsa/docs/postmortems/QA-INVEST-2-ballast-classification.md`. Separate DB NULL/unknown/default DML probes, production build/deployment and owner edits were not run; historical-plan preservation is source-contract evidence, not a browser before/after comparison.

### Planner boundary and rollout
The actual field is `sleeve`, not `risk_group`. M5 drift is asset-class-based. Changing core to ballast alone must preserve drift, concentration, stress, risk-capital percentage, suggestions and verdict; missing proxy classification still blocks planning. Sleeve targets, new recommendations and OCR remain out of scope.

**Authority:** `idea-forge` commit `6e49465`; `idea-forge/ideas/jodsa-investments/README.md` Changelog 2026-10-10, `idea-forge/ideas/jodsa-investments/docs/02-architecture.md`, and `idea-forge/ideas/jodsa-investments/docs/04-roadmap.md`.
**Implementation seams:** `project/jodsa/docs/plans/QA-INVEST-2-ballast-proposal.md`.
Product/model approval is recorded. Exact SQL 0010 was separately authorized and applied on 2026-10-18 before live ballast QA writes; see `docs/plans/QA-INVEST-2-live-migration-2026-10-18.md`. Independent qa-lab/pm-desk verification is required; skipped live checks must be reported.

## [DS-1] Motion: focus ring fades in · progress bars animate `width` — 2026-10-04 · from design-studio
**From:** design-studio · **Status**: RESOLVED — 2026-10-12 sync: implemented in `project/jodsa` commit `e6ff4cb`; independent qa-lab GREEN at `ff94715`.
**Closure evidence:** `qa-lab/projects/jodsa/runs/QA-review-2026-10-10.md`; focused keyboard-focus and budget reduced-motion browser checks passed. All six progress fills and the nav shadow token were source-reviewed; transient OCR fills were not separately rendered.
**Evidence:** code (git grep at `7d80848`) + rendered desktop at 1440×900 on `pnpm dev` (QA user A). Found
while trialling the external Hallmark audit rubric (gates 14 / 15 / 48); the rules now live in
`design-studio/.claude/skills/design-review/SKILL.md` lens 4.

1. **Focus ring transitions in (a11y).** `project/jodsa/components/ui/button.tsx:8` uses `transition-all`, so
   the `focus-visible` ring/outline animates in instead of appearing instantly — keyboard users briefly have no
   indicator, on every button in the app. → Replace with the properties that should animate, e.g.
   `transition-[color,background-color,border-color,opacity,transform]`; leave outline/box-shadow untransitioned.
2. **Progress bars animate `width` (layout property).** `transition-all` + inline `width:%` on:
   `project/jodsa/components/budget-bar.tsx:40`, `project/jodsa/components/add-slip-sheet.tsx:148`,
   `project/jodsa/app/(app)/import/import-client.tsx:214` and `:330`, `project/jodsa/app/pay/[token]/pay-client.tsx:206`,
   `project/jodsa/app/pay/[token]/trip-client.tsx:371`. → Full-width fill with `origin-left` +
   `transform: scaleX(p)` and `transition-transform`; keep the existing reduced-motion fallback behaviour.
3. *(minor)* **Inline shadow colour.** `project/jodsa/components/app-nav.tsx:73` hard-codes
   `rgb(16 60 48 / 0.28)` in the mobile bar's shadow → lift to a `--shadow-*` token in `app/globals.css`
   beside `--shadow-float`.

Not filed here (owner / design-studio call first): the desktop layout — no `lg:`/`xl:` breakpoint anywhere,
content capped at `max-w-4xl` (896 px) centred in a 1216 px main, ~340 px idle gutters, phone-width controls
stretched (quick-add type buttons 260 px each). That is the known v5 desktop gap, not a DS-1 fix.

## [OWNER-FB-20261003] Owner usability feedback batch — 2026-10-03 · from owner (via fin-desk session)
> **▶ RESUMED 2026-10-22 — restyle in Honey first.** The owner chose design-studio's Direction D "Honey".
> Brief: `idea-forge/ideas/jodsa/docs/07-design.md` section "Visual language v6 — Honey (OWNER-CONFIRMED
> 2026-10-22)" (idea-forge `bc7197a`); Figma file `85YURQNppODPO2dFxD8O6W`, page "D — Honey · All screens"
> (node ids per screen in the brief). Order: **fix [RV-OWNERFB-2] first**, then the brief's "Restyle build
> order" **R0 tokens → R1 primitives → R2 shared money components → R3 screens → R4 verify**, then continue
> **migration 0011 → A3 → migration 0012 → C2 → C1 built directly in Honey**. Visual-only steps: no schema or
> behaviour change; one step per commit; re-run E2E each step. 0011/0012 still need explicit owner
> authorization before being applied to the live DB.
**Status**: OPEN — **Phase A + B CLEARED FOR BUILD 2026-10-21.** The owner confirmed the design-studio
addendum in two rounds; the brief is `idea-forge/ideas/jodsa/docs/07-design.md` section "Revision 2026-10-20 —
OWNER-FB batch (OWNER-CONFIRMED 2026-10-21)" (idea-forge `1b4dccd`). Build in **its "(a) Build order"**:
B4 colour tokens → B3 daily total → B2 budget strip → B1 home headline → A2 account grid → A1 add sheet with
multi-slip queue + bulk save → migration 0011 (`note`, `reconciled_at`) → A3 payee + display name → migration 0012
(`invest`, `divest`, `holding_id`) → C2 ลงทุน / ถอนจากพอร์ต → C1 reconcile-by-backfill **only after Phase B #2 is fixed**.
Key owner calls (do not re-decide): payee is kept everywhere, display name is optional; the reconcile remainder
**counts** as expense/income under system category `ปรับยอดให้ตรงธนาคาร` (no adjust types); Home headline is
เงินทั้งหมด with cash and investments as visible sub-lines; slips of any count stay in the same sheet.
Migrations 0011/0012 are hand-authored and need explicit owner authorization before being applied to the live DB.
One item per commit; ask qa-lab / design-studio to re-check each slice. Phase C (#11) stays plan-only.

**Build progress 2026-10-21 — READY FOR INDEPENDENT RE-CHECK (not self-certified):**
- [x] Honey restyle R0 tokens — `860f73b`; R1 primitives — `d77512e`; R2 shared money components —
  `9621e60`; R3 screens — `715debd`; R4 visual/contrast verification — this commit. R4 has 32 light/dark
  baselines for currently implemented surfaces and 31/31 visual+contrast E2E passing; future A3/C2/C1
  frames remain explicitly deferred in `docs/visual-audit/honey-r4.md`.
- [x] B4 colour tokens + type icons/signs — `0f4c2e6`.
- [x] B3 daily expense totals — `b79aff1`.
- [x] B2 Home monthly-budget strip — `cb67fae`.
- [x] B1 combined money headline + cash/investment sub-lines + breakdown/deep links — `4324626`.
- [x] Phase B `/invest` date defect — fix `b3d044f`, close record `8d65be3`.
- [x] Phase B `/budgets` all-zero observation — not reproducible on current production; non-zero E2E guard
  `1dd8c10`. The historical 2026-10-01 run has no reconstructed root cause.
- [x] RV-OWNERFB-1 Home closed-holding parity fix — resolved before A2 as owner ordered.
- [x] A2 `AccountGrid` — `4fd4291`; balance tiles, stable transfer grids, swap control and keyboard/a11y behavior.
- [x] A1 unified add sheet + multi-slip queue — `6e8d136`; Home and `/transactions` share the manual/slip sheet, `/import` and share target reuse the same sequential queue, and ready slips support per-row bulk save.
- [x] Migration 0011 (`transactions.note`, `accounts.reconciled_at`) `306b12b`, applied live 2026-10-26 under owner authorization → A3 payee + display name `45f8c62`/`3829986`, persisted E2E `66473bd`.
- [x] C1 `ตามเก็บรายการที่ลืม` `3e1e0fe` + DS-7 `aa19efd`..`9b59a9b` + RV-C1-1 `d65456f` + RV-C1-2 `6d6ed2c`.
- [x] Migration 0012 (`invest`/`divest`, `holding_id`, `asset_transaction_id`, `account_balances()` divest credit, `record_buy_with_cash`) `b3e7cbe`+`98a1fbd`, applied live 2026-10-28 → C2 `09580d7`/`98a1fbd`/`5fda0f9`/`c7d0b83` (+ C1 📈 tile). Hardening 0013 (revoke anon EXECUTE) `38053fc`, applied live 2026-10-29. Production smoke 8/8 at `41c1433`.
- [x] Regression: QA-C2-REG-1 `e369484`, QA-REG-2 resolved 2026-11-08 (full suite 172/173 on a production build, repeat-3 61/61, pushed `17edabd`).
- **Build order (07-design.md "(a) Build order", steps 1–6) COMPLETE 2026-11-08.** Only RV-REG-1 (M5-S3 account-deletion E2E, disposable identity authorized) remains open from this batch.

**Implementation sync 2026-10-26:** migration 0011 was hand-authored in `306b12b` and validated against an ephemeral PGlite database: both nullable columns had the expected PostgreSQL types, existing data was preserved, 120-character notes passed, and 121-character notes failed the named CHECK. It was **not applied to Supabase/live**. A3 landed separately in `45f8c62`: payee remains `counterparty`, optional `note` becomes the display name for manual/slip/transfer forms, detail fields, optimistic previews, and the brief-v6 Tx Row rule. The read-only A3 E2E passed 3/3 without reset/seed/submit/global setup; Figma `27:1357` pairs are in `tests/e2e/evidence/a3-2026-10-26/`. Full persistence/browser verification remains blocked until the owner explicitly authorizes applying 0011 to live; do not deploy the A3 writer first.

**Implementation sync 2026-10-28 — READY FOR INDEPENDENT REVIEW, NOT FOR PRODUCTION:** migration 0012 and C2 are staged in two consecutive local commits. 0012 was hand-authored, hash-pinned and proved on isolated PGlite; its live apply helper was not run. C2 adds invest/divest cash UI, optional holding links, atomic `/invest` buy+cash RPC and type-assumption audit. Test user A only: C1 `--repeat-each=5` passed 20/20, A3 and contrast passed 8/8, C2 UI passed 2/2 while C2 persistence skipped because live test Supabase lacks the 0012 column. The full seam list, Figma pairs and release gate are in `docs/plans/OWNER-FB-C2-0012-handoff.md`. **Do not deploy C2 code before the owner explicitly authorizes 0012 and it is live.**

**Claude review 2026-10-26 (0011 + A3) — APPROVED for code, PUSH GATED.** I re-derived the evidence instead of trusting the report. Raw `rtk proxy npx tsc --noEmit --incremental false` exits 0. Vitest: 344 passed, 34 live-RLS skipped. The SQL in `306b12b` is additive only: two nullable columns, a named CHECK of at most 120 characters, `lock_timeout` 5s, and no backfill. NULL passes the CHECK, and the app trims empty input to undefined/NULL. Code in `45f8c62` matches brief v6. `note` is the title, then payee, then category. The detail sheet shows the display-name and payee rows only when each has a value. The field is the same on the manual form and the slip form. List pages use `select('*')`, so they pick up `note` with no further query change. The Figma `27:1357` pair matches the A3 region: label, ลบ, payee fallback helper and focus outline. The remaining differences (amount shown as `฿1250.00` while typing, the date input row) predate A3 and are out of scope.
- **Deploy-order gate (blocking for push, not for code):** `updateTransaction` always sends `note: null`, and create sends `note` whenever it is filled in. If `45f8c62` reaches Vercel before 0011 is on live Supabase, every edit fails with an unknown-column error. **Order: the owner authorizes → 0011 is applied to live → the columns are verified → then push.** Do not push `306b12b..3829986` before that.
- **A3 CLOSED 2026-10-26:** production-build persistence E2E with test user A now creates an expense whose
  display name is the row title and whose payee stays in meta, edits and clears that name back to the payee with
  `transactions.note IS NULL`, and repeats create/edit/clear for a transfer back to its destination fallback.
  A 121-character name is rejected by the validator and the database row count does not change. The run resets
  and seeds only user A; result: 4/4 passed (global setup + 3 A3 cases), no skips. Implementation/test commit follows.

**C1 implementation sync 2026-10-27 — READY FOR INDEPENDENT RE-CHECK:** the account-detail entry now opens
the three-step `ตามเก็บรายการที่ลืม` flow. It calculates the satang gap, keeps the account locked while normal
transactions save non-optimistically, re-reads `account_balances()` before moving the live Gap Bar, offers frequent
30-day combinations, and lists only server-confirmed rows. The last-resort action re-reads the balance server-side,
returns `stale` without writing when it changed, otherwise inserts a normal income/expense with system category
`adjustment` and stamps `accounts.reconciled_at`; a failed stamp rolls the inserted adjustment back. `category` is
free text, so no enum/CHECK or migration was needed. Migration 0012 was not run; invest/divest are deliberately absent
with a `TODO(C2/0012)` at the form seam. `/transactions` also finds missing Bangkok-day runs in the latest 14 days
(never before the first transaction), and opens a continuous backfill sheet with that date preset. Production-build E2E
resets/seeds only test user A and passes 2/2 (setup + C1 flow): two real backfill rows shrink the gap ฿412→฿352→฿305,
the remainder reaches ฿12,552, then the date-gap entry saves another real row on its preset date. DB assertions verify
`adjustment` + `reconciled_at`; no skips. Unit coverage for gap math, date-gap detection, and the remainder action service passes 8/8.
Figma/app pairs for `29:2211`, `30:2231`, `30:2258`, and `30:2390` are under
`tests/e2e/evidence/c1-2026-10-26/pairs/`. Implementation/test commit follows.
- **0011 APPLIED to live 2026-10-26** under the owner's chat authorization ("อนุญาตให้รัน migration 0011 กับ Supabase จริง"). It ran through `scripts/apply-0011-approved.cjs --apply-owner-approved-0011`, which needs that explicit flag and pins SQL sha256 `53553d03...3708`; exit 0. Verified after the run: `transactions.note text NULL`, `accounts.reconciled_at timestamptz NULL`, and `transactions_note_length` validated. Row counts did not change (175 transactions, 11 accounts) and both new columns are all NULL. PostgREST returns both columns with HTTP 200. The deploy-order gate is cleared and `306b12b..` was pushed. **Still open:** the persistence E2E above.
- **0012 APPLIED to live 2026-10-28** under the owner's chat authorization ("อนุญาตรัน 0012"). Ran `scripts/apply-0012-approved.cjs --apply-owner-approved-0012` (sha256 `5bfafc08...625b`), exit 0, `accountsChecked: 10`, all `account_balances()` identical before/after inside the same transaction. Read-only check after: `holding_id` + `asset_transaction_id` uuid NULL with ON DELETE SET NULL FKs; `transactions_type_check` has 5 types; `transfer_needs_to_account` unchanged; `account_balances()` and `record_buy_with_cash` SECURITY INVOKER with `search_path=""`; rows expense 172 / income 2 / transfer 7, zero links. Hardening note (L, non-blocking): `record_buy_with_cash` ACL still has `anon=X` from Supabase default privileges (`revoke ... from public` does not remove it); an anon call raises `Not authenticated`, so no exposure, but a later migration can `revoke execute ... from anon`. **C2 code (`09580d7`, `98a1fbd`, `5fda0f9`) may now be pushed.**
- **C2 follow-up APPROVED 2026-10-29 (Claude review)** at `ef74218` / `c7d0b83` / `38053fc` (+ idea-forge `6f66c2b`). Re-run: raw tsc 0; Vitest 364 passed / 34 skipped; PGlite 0012 + 0013 proofs green (scratch install); C2 E2E `--repeat-each=3` 18/18 against a production build (`pnpm build` + `pnpm start --port 3100`, `JODSA_E2E_PORT=3100`). Under `pnpm dev` the funded-buy case times out because the Next dev-tools badge covers the bottom-left `ลบ` link: a dev-only harness artifact, not a product bug, so run C2 E2E against a production server. Persistence cases cover invest/divest rows + balances, unchanged day total and Home budget strip, buy-linked cash per buy, buy delete keeps the cash with a NULL link, and C1 negative-gap divest; afterEach resets test user A only. Design: holding chips, named consequence line, `≈` value on the 📈 tile now match Figma 27:1654/27:1816 (the tile shows `.00` decimals, Figma shows none; cosmetic). 0013 (`18876f9c…ea8d`) revokes anon EXECUTE only; the helper asserts the ACL/definition/owner and rolls back on a mismatch. **0013 NOT applied; needs owner authorization in chat.**
- **0013 APPLIED to live 2026-10-29** under the owner's chat authorization ("รัน 0013 แล้ว push"). Ran `scripts/apply-0013-approved.cjs --apply-owner-approved-0013` (sha256 `18876f9c...ea8d`), exit 0. Read-only check after: `record_buy_with_cash` ACL `{postgres=X, authenticated=X, service_role=X}`, anon EXECUTE false, authenticated true.

Phasing (2026-10-20):
- **Phase A — design-studio drafts screens first, then build:** #1, #3, #4, #5, #6, #7, #8, #9, #10, #12 and the
  "ลงทุน" cash-to-holding gap below. Brief target: a dated OWNER-FB revision section in
  `idea-forge/ideas/jodsa/docs/07-design.md`, with the open owner decisions listed.
- **Phase B — defects, no screen design needed:** #2 (invest date shows next day — the `5a74ed7` review
  record) and the `/budgets` 6-month chart showing 0. Reproduce and fix with a failing test first; may run in
  parallel with Phase A design.
- **Phase C — architecture plan before any build:** #11 REST `app/api/v1` + personal access tokens. Needs a
  written plan (shared service layer vs. UI on REST, token storage/revocation, RLS) reviewed before code.

Verbatim (Thai), with a one-line reading of each:
1. ปุ่มบันทึกรายจ่ายด้วยสลิป — ถ้าหายาก ควรอยู่ตรงปุ่ม "+" แบบกรอกปกติด้วย → put slip-upload next to the normal "+ add" entry.
2. tune วันที่ให้ตรวจถูกขึ้น → improve date detection (slip OCR / import).
   Data point 2026-10-10: `/invest` transactions entered as `2026-10-07T20:30` (and SGOV `2026-09-08 20:30`) display as
   **8/10/2569** (and 9/9/2569) in the holding dialog — looks like a timezone/off-by-one-day display bug; verify.
   - [x] **Phase B `/invest` date defect fixed 2026-10-21** — production repro confirmed both shifted dates;
     `b3d044f` makes both investment write paths interpret `datetime-local` as explicit Bangkok time and adds a
     UTC-host regression test. Post-mortem: `docs/postmortems/OWNER-FB-invest-date-off-by-one.md`. Deployment and
     repair of already-shifted owner rows remain unverified and were not performed.
3. หน้าสรุปการเงินทั้งหมดมาจากไหน หุ้นด้วยไหม → the overall money summary must say what it sums, and whether `/invest` holdings are included.
4. เพิ่ม note ว่ารายการนี้ใช้ทำอะไร — ช่องผู้รับ/โอน: ไม่ใส่ = ใช้ชื่อเดิม, พิมพ์ = ใช้ตามที่พิมพ์ → editable label/note overriding the payee name.
5. แสดงใช้จ่ายรวมรายวันด้วย → daily spending total (e.g. per date header in `/transactions`).
6. flow เลือกบัญชีโอน เลียนแบบ MAKE by KBank (กล่องเลื่อน) — ถ้าติดข้อจำกัดเว็บก็ไม่เป็นไร → swipeable account picker for transfers; optional.
7. สีโอนยังดูไม่ชัดเจน → transfer rows need a more distinct colour.
8. หน้าหลักไม่ขึ้นเป้าหมาย ทำให้ไม่ตระหนักถึง → show savings goals on the home dashboard.
9. อัปสลิปจากหน้าแรกได้เลย ไม่ต้องย้ายหน้า → slip upload directly from home, no extra navigation.

10. **ปุ่ม "ปรับยอดให้ตรงธนาคาร" (owner-approved 2026-10-03)** → per account: owner types the real bank
    balance, the app computes the difference and writes one labelled adjustment transaction (expense or income)
    through the normal server action — validation + revalidation intact. Replaces the manual multi-form sync
    (and the temptation to write to Supabase with the service-role key, which `.env.local` reserves for migrations).

11. **ปรับ / migrate การเขียนข้อมูลให้มี REST endpoints (owner-requested 2026-10-03)** → today every write is
    a Next.js Server Action (build-scoped action id + session cookie), so no script/agent can sync data without
    driving the UI. Add `app/api/v1/...` route handlers (accounts, transactions, transfers, holdings) authenticated
    by a **revocable personal access token** (scoped to the owner's `user_id`, RLS still enforced — never the
    service-role key). Decide first: keep Server Actions for the UI and call shared service functions from both,
    vs. move the UI onto the REST layer. Largest item in this batch — design/plan before build.

12. **ตัวช่วยกรอกข้อมูลย้อนหลัง (owner-requested 2026-10-10)** → "อยากให้มีตัวช่วยกรอกข้อมูลย้อนหลังง่าย ๆ กรณีที่ลืม".
    Today backfilling a forgotten day = one full add-form per row, date picked by hand each time. Wanted (shape to be
    designed): pick a past date once → quick-add several rows for that day (amount · category · account) without
    re-opening the dialog; ideally "copy yesterday's recurring-looking rows" and a gap hint (days with no entries).
    Pairs with #10 (reconcile button): #12 fills in *what* was forgotten, #10 closes the remainder.

Gap found while syncing balances 2026-10-03: there is **no way to move cash into an investment** — a
transfer needs a destination *account*, and `/invest` buys don't debit any account. Buying VT+SGOV
(฿13,492.76 from Dime! Save) can only be recorded as an **expense** (inflates spending totals) or not at all
→ Dime! Save still shows ~฿12,552 that was spent on ETFs. Wanted: an "ลงทุน" transfer/link from an account to a holding.

Related observation (fin-desk monthly review 2026-10-01, not owner-reported): the `/budgets` → ภาพรวม
"รายรับ/รายจ่าย 6 เดือนล่าสุด" chart renders **0 for every month** although ~100 September expenses exist. Unverified
whether it is a query or a render defect — check while in this batch.

- [x] **Re-checked 2026-10-21 — not currently reproducible.** The signed-in production page renders non-zero
  bars (one income, two expense) from the owner's live book, so no speculative app fix was made. The existing
  M9 browser test only proved that Recharts mounted; it now also requires the seeded ฿500 current-month expense
  to produce a positive-height expense bar. Production deployment and the historical 2026-10-01 state remain
  distinct: this closes the current observation and regression gap, not a reconstructed root cause for that past run.

## [QA-INVEST-2] No ballast/defensive risk group — sleeve plan cannot be tracked — 2026-09-09 · from owner session
**Status**: RESOLVED — 2026-10-20, under approved SPEC-6; QA GREEN `757ef83`, PM APPROVED `33bff60`. No owner SGOV holding was backfilled or reclassified. Original report arose while recording real VT + SGOV purchases.

**2026-10-18 implementation update:** the original diagnosis below is retained as
historical context. The actual field is `sleeve`, and the existing planner computes
drift by asset class, not sleeve. SPEC-6 governs the approved reporting-only
fourth value. SQL 0010 is now applied with unchanged owner rows and security
metadata; browser acceptance subsequently passed and PM approved on 2026-10-20.
No SGOV backfill was performed.

**What's missing.** `risk_group` offers exactly three values (`db/schema.ts`, surfaced in the
add-holding dialog): `core` / `satellite` / `risk_capital`. The owner's standing allocation plan
(`fin-desk/advisory/profile.md`) runs on **three different sleeves**: แกนโต (growth core) ·
**ตัวถ่วง (ballast)** · ดาวเทียม (satellite). There is no bucket for ballast.

**Consequence.** SGOV — bought specifically as the ballast sleeve — had to be filed under `core`
alongside VT and VOO. The app now reports core ≈ 74% when the owner's plan means
**63.3% growth core + 11.8% ballast**. Those two numbers carry opposite meanings: growth core is
the thing being *diluted toward*, ballast is the thing being *held against* it. Merging them makes
the plan untrackable in the app that exists to track it.

**Why it matters beyond labelling.** M5's planner reasons over sleeve weights under the permanent
M0 guardrail (suggestions rest on concentration + drift). A ballast position counted as growth core
overstates equity exposure and understates the defensive sleeve, so drift is measured against the
wrong target — on a book where ballast is deliberately 11.8% and rising.

**Where to look.** `risk_group` enum in `db/schema.ts` + the holdings form and the aggregation that
feeds the concentration/plan views. Adding a fourth value is a migration plus a display pass; the
alternative (a free-text sleeve tag) is weaker because the planner needs a closed set.

**Not decided**: whether the fourth value is `ballast`/`defensive`, and whether existing `core` rows
need a backfill prompt. Product call — state it before building.

**Repro**: `/invest` → เพิ่มสินทรัพย์ → any asset → กลุ่มความเสี่ยง shows only the three options.

## [QA-INVEST-1] Fully-sold holding keeps its market value in `/invest` — 2026-09-05 · from owner session
**Status**: RESOLVED — 2026-10-12 sync: fixed in `project/jodsa` commit `e6ff4cb`; independent qa-lab GREEN at `ff94715`, focused spec `32ff8f3`.
**Closure evidence:** `qa-lab/projects/jodsa/runs/QA-review-2026-10-10.md`: five focused and twenty existing investment browser cases passed using synthetic QA accounts. Closed holdings remain as zero-valued history and are excluded from concentration/planning; active and reopened unclassified holdings still block planning. Production deployment and owner data were not verified or changed.
**Post-mortem:** `project/jodsa/docs/postmortems/QA-INVEST-1-closed-holding-stale-value.md`.

**What happened.** Recorded the owner's real ASML sale (0.0140444 units @ $1,870.35, fee $0.02,
2026-09-05) as a `ขาย` asset-transaction. The write succeeded and the units aggregation is correct —
the Assets tab now shows **ASML Holding N.V. · 0 หน่วย**.

**The defect.** With units at 0, the position still reports a non-zero market value and still occupies
a concentration slice:
- Assets tab row still reads **US$25.49** next to `0 หน่วย`.
- Overview `มูลค่ารวม` stayed **฿21,278.73** — unchanged across the sale.
- Concentration list still shows **ASML Holding N.V. 4.0%**.

Cost basis *did* update (`ต้นทุนรวม` ฿18,573.54 → ฿18,229.70, `กำไร` ฿2,705.19 → ฿3,049.03), so the sale
reached the ledger; only the market-value / concentration derivation ignores it.

**Why it matters beyond cosmetics.** Concentration is the **load-bearing input** for the M5 planner
under the permanent M0 guardrail (suggestions must rest on concentration + drift). A phantom 4.0% sleeve
skews every other weight — VOO 42.5% / NVDA 23.4% are computed against an inflated denominator, and NVDA
sits right under the owner's own ~25% trim trigger. A stale sold position can therefore move a real
buy/sell suggestion.

**Where to look.** The per-asset aggregation proven in INVEST-M3 (`reviews/INVEST-M3-review.md`) merges
transactions before computing concentration; the suspicion is that market value is derived from the
asset's last known price/snapshot rather than from `units × price`, so `units = 0` never zeroes it.

**Repro**: open `/invest` → any holding → เพิ่มรายการ → ประเภท `ขาย` for the full unit count → save →
reload → Assets tab and ภาพรวม.

**Not yet checked**: whether a fully-sold holding is meant to disappear from the list entirely, or stay
at 0/฿0 as history. That is a product decision — state it before fixing.

## [SPEC-4] `/invest` module — **1 milestone unbuilt** — 2026-07-14 · from idea-forge
**Status**: OPEN — GREENLIT Phase-2 build, **cannot close until M2 lands**. Builds INTO this app as the
`app/(app)/invest/` route group — not a fresh scaffold. Blueprint audited **SHIP, 0 blockers**.

**Authoritative spec (read in order):** `idea-forge/ideas/jodsa-investments/prompt.md` →
`docs/01-definition.md` (what/who/**non-goals**) → `docs/02-architecture.md` → `docs/04-roadmap.md`
(M0–M5 + acceptance) → `docs/05-risks.md` · `docs/06-audit.md`.
M5 analysis methodology: `Resources/portfolio-risk-review/portfolio-risk-methodology.md` (workspace root
— *not* `fin-desk/Resources/...`, which does not exist).

**Firm non-goals:** no order execution / broker integration **ever** · no paid market-data API in MVP
(manual prices) · not licensed advice · multi-tenant RLS isolation per new table.

### The only open milestone
- [ ] **M2 — Broker-Screenshot OCR** · **PARKED by the owner 2026-11-18.** A corpus now exists in the private qa-lab repo (`projects/jodsa/corpus/dime/`, 7 labelled screens and 8 order details). The account holds only 6 US stocks, so Thai stocks, funds and mixed-currency lists cannot be tested, and manual entry of 6 positions is cheap. Revisit if the portfolio gains asset types or more than 10 positions. The owner asked instead for clearer manual-entry UX: see [INVEST-ENTRY-UX]. · *Earlier:* **2026-11-08: owner asked to proceed; BLOCKED on the corpus.** Checked on disk: no broker screenshots under `qa-lab/projects/jodsa/corpus/`, and no `workers/portfolio.worker.ts`. Start build only after ≥10 labelled shots land. · complexity M · deps M1 (done) · **prereq: ~10 real Dime
  screenshots** — not yet collected; no corpus, no objective exit.
  Reuse the on-device worker; **image never uploaded**; ≥85% position-value correct; confirm grid with
  low-confidence flags.
  **Build note (from the Fable review):** `workers/slip.worker.ts` does QR/preprocess only (nested-WASM
  breaks Chrome/Safari); tesseract runs main-thread via dynamic import (`lib/slip/parse-image.ts`).
  `workers/portfolio.worker.ts` must copy that split — row-segmentation grammar is genuinely new work.
  **Verified unbuilt 2026-07-17:** no `workers/portfolio.worker.ts` on disk.

  **📸 Corpus spec — what the owner needs to shoot (asked 2026-07-17, answered here so it survives).**
  Target: `qa-lab/projects/jodsa/corpus/` (same home as the slip corpus; qa-lab is versioned now).
  The acceptance is **≥85% of positions' *current value*** correct — so the corpus must stress
  *row segmentation + number reading*, not variety for its own sake. ~10 shots covering:
  - **Varied position counts** (the roadmap's own word): one with **1–3** rows, one with **~5**, one with
    **10+ / needs scrolling** — row-splitting fails differently at each length.
  - **Each tab, because currency + name shape change:** `หุ้นสหรัฐฯ` (USD, short tickers) · `หุ้นไทย` (THB) ·
    `กองทุนรวม` (long Thai fund names that wrap — the hardest segmentation case) · `ทั้งหมด` (mixed currencies
    in one list — the case most likely to mis-assign a currency).
  - **Collapsed list vs one expanded row** — the expanded card exposes `จำนวนหุ้นคงเหลือ / ราคา / ต้นทุนต่อหุ้น /
    ต้นทุนรวม`; decide whether M2 reads only the list or also the detail, and shoot for that decision.
  - **Summary card visible** (`มูลค่าสินทรัพย์ทั้งหมด` + `1 USD = xx.xx THB`) in ≥1 shot — it carries the FX rate
    and a total the parser can self-check against.
  - **A losing position (red text)** if one exists — every current holding is green; red is a different
    render path and `-` signs are a classic OCR miss.
  - **Fractional qty with many decimals** (e.g. `0.0140444`) — already present, keep at least one.
  - **Light theme** if Dime has one; otherwise note that dark-only is the corpus's known limit.
  ⚠️ **Label every shot** (ground truth: symbol + current value per row). Unlabelled screenshots are not a
  corpus — "no corpus, no objective exit" is the M2 rule inherited from the slip milestone, and 85% is
  unmeasurable without the answers written down.

### Done (see CLOSED history for the verdict records)
M0 gate PASS · M1 · M3 · M5 — all code+unit APPROVED **and** qa-lab GREEN; migrations `0008` + `0009`
applied live; deployed.

### Residual non-blocking notes (pm-desk `INVEST-M5`, forward notes — **not correction items**)
- [x] **NO-TRADE regression coverage is the degenerate (exactly-on-target) case only.** Suggest a third
  fixture with real within-band drift (~±2–3pt) asserting `no_trade`, to pin `UNDERWEIGHT_THRESHOLD`
  against a future edit. Fixed 2026-11-21: Fixture C pins drifts [3,-3,2,-2,-2,2], no concentration, zero suggestions and no_trade with new money. Planner tests 28/28. Ref: `tests/unit/invest/planner/plan.test.ts:170`.
- [x] **`lib/invest/planner/plan.ts:130` `ASSET_CLASSES[0]` fallback — unreachable today, latent tomorrow.**
  A look-through-only concentrated row would get a silently mislabeled `assetClass`. Proved unreachable
  now (max table weight 0.09 vs the 25% flag). Becomes live only if the look-through table gains a >25%
  constituent. Fixed 2026-11-21: throw with the unmapped exposure key; removed the fallback import. New mocked-concentration invariant failed before the fix (did not throw), then passed; planner tests 29/29.
- [x] **`proxy-params.json` `annualVol` is dead config** — zero consumers (`stress.ts` reads only
  `stressScenarios`). It is exactly the input a VaR/vol calc would need, sitting unused, and M0's
  guardrail forbids that surface. Remove it, or annotate "intentionally unconsumed — see M0 guardrail"
  so a future session doesn't read it as an invitation. Fixed 2026-11-21: rg found only the seven config declarations and no consumers; removed all seven and corrected the source description. Planner suite 41/41.
- **Claude review 2026-11-21:** `8472b34`, `2e8e26e`, `5a46aa9` APPROVED. The new throw is unreachable from real data today (max look-through weight 0.09 < 25% flag), so it cannot break `/invest/plan`; DS-6 N2–N7 ticks (`cb7bb28`..`2d8ac64`) spot-checked against the cited lines.
- ✅ *Forward note 1 (plans immutability untested) — RESOLVED by `c646e93`: `plans.Update` typed `never`
  + a live RLS assertion that the DB denies an owner's own update. RLS suite 34/34.*

---

## [SPEC-3] Phase 2 backlog — M10–M13 (Push · CSV · BYO Vision · Realtime) — 2026-07-14 · from idea-forge
**Status**: **UNPARKED 2026-11-08 by the owner in chat** ("ทำตามนี้ต่อ" for SPEC-4 M2 + SPEC-3 M10–M13). **Order:** M11 first, because it needs no schema, infra or owner steps; then M10 (needs migration `0014` authorization plus VAPID/`CRON_SECRET` in Vercel), then M12 → M13. M2 (SPEC-4) runs in parallel once the owner's labelled Dime corpus lands; nothing in M10–M13 depends on it. Previous status: **PARKED** — blueprinted, **not the active target**. 2026-07-14 the owner chose the investment
module (SPEC-4) as the Phase-2 build instead. Keep M10–M13 as planned backlog; **do NOT start M10** until
the owner re-prioritizes. Net-new phase, not a fix to M1–M9.

**Ordering & why (when resumed): M10 → M11 → M12 → M13** — engagement + quick-win first; the two items
that **reverse an MVP non-goal** go last, each behind an explicit opt-in.

**Authoritative spec:** `idea-forge/ideas/jodsa/docs/04-roadmap.md` §"Phase 2" (deliverables +
acceptance) · `docs/02-architecture.md` §"Phase 2 subsystems" (the 🔴 cron service-role carve-out + the
two non-goal reversals) · `docs/05-risks.md` §"Phase 2 additions". The frozen snapshot at
`project/jodsa/docs/source-idea/` predates this phase — the live `idea-forge/ideas/jodsa/docs/` wins.

- [x] **M10 — Push Notifications (Web Push + Vercel Cron)** · L · deps M9 + M7-D. VAPID +
  `push_subscriptions` (owner RLS) + Serwist `push`/`notificationclick`. Delivery via
  `app/api/cron/notify/route.ts` (`CRON_SECRET`-gated) using `web-push`; daily reminder 12:00/22:00 ICT
  (= 05:00/15:00 UTC) + recurring-due "จ่ายยัง?" confirm (Confirm keeps the row; Skip writes
  `recurring_exceptions` **and reverses** the materialized occurrence — idempotent, reconciles with the
  M7-D lazy materializer, never double-deducts) + optional budget-over-limit (stretch).
  🔴 **The cron route is the ONE sanctioned server-side service-role path** (system trigger, no user
  input) — import the service-role client **only** under `app/api/cron/`; M10 acceptance includes a grep
  guard that nothing else does. iOS Web Push needs an installed PWA (16.4+) — say so in settings.
- [x] **M11 — CSV Export** · S · deps M9. Client-side only (no infra/schema): Settings → Export,
  date+type filter → in-browser CSV Blob download; satang→baht at format time; **UTF-8 BOM** for Excel
  Thai; RLS-scoped to the signed-in user.
- [x] **M12 — BYO Vision Key** ⚠️ *reverses "no server AI vision"* · M · deps M2. Opt-in, default OFF; key
  stored **only in the browser**, **browser calls Google Vision directly** — key never hits a JodSa
  origin. Only the OCR text source changes; `lib/slip/extract.ts` unchanged; any failure falls back to
  Tesseract. Mandatory one-time privacy acknowledge (image leaves device).
- [x] **M13 — Realtime Live-Sync** ⚠️ *reverses "sync-on-load only"* · L · deps M9. Supabase Realtime
  `postgres_changes` on the **authenticated** client (RLS filters the stream); lazy (not in first paint),
  subscribe-on-focus + reconnect-on-resume, patch TanStack Query cache. **Security-critical:** ship a
  2-user realtime-over-websocket isolation test (mirrors M4 anon-deny).

**Before writing M10 feature code:** confirm resolved versions of any new deps (`web-push`; Google Vision
is a REST call, no SDK) against the React 19 / Next 15 lockfile, and add `.env.example` entries
(`*_VAPID_*`, `CRON_SECRET`) — same discipline as `START-HERE.md`.

---

## [FIELD-4] UX/UI field feedback round 4 — **PARKED, do not build yet** — 2026-09-02 · from owner

**Status**: PARKED / collecting. The owner cleared all expense transactions on 2026-09-02 to start a fresh
book and will **use the app for ~1 month, then send one consolidated feedback batch** (~early Oct 2026).
Do **not** implement these piecemeal — they are logged now only so they survive the wait. Re-open as a
normal build item when the owner sends the full batch.

Two items captured so far:

- [ ] **Date input format** — the date field should start / display as **`dd/mm/yy`**. Current behaviour
  not yet audited against this; check the add-transaction date control and any other date entry point
  (recurring rule dates, filters) for the same convention.

- [ ] **Recurring rules — start/end date must be optional.** Today `recurring_rules.start_date` is
  `NOT NULL` (`db/schema.ts`, `0001_initial.sql`); `end_date` is already nullable. Desired semantics:
  **no dates given = runs indefinitely**. The owner explicitly said a **stop button** on the rule is an
  acceptable alternative to date-bounding — *"ไม่ต้องหักชั่วคราวก็ได้"* (a temporary-pause/skip mechanism is
  **not** required). So the minimum viable shape is: optional start/end + an explicit stop/deactivate
  action, no pause semantics.
  ⚠️ Touches schema + the materialization guard (`recurring_rules.materialized_through`,
  `0006_perf_balance_rpc_materialize_guard.sql`) — an unbounded rule changes what "already materialized"
  means. Design before coding; see the M7-D post-mortem (`docs/postmortems/M7-D-recurring-never-deducts.md`)
  for how this area has burned us before.

**Data context for whoever picks this up:** as of 2026-09-02 the owner's book is empty by design —
`transactions` 0 rows, `groups` 0 rows, all 6 accounts kept with their original opening balances, and the
`/invest` side (6 holdings, 6 asset_transactions, 2 plans) untouched. A JSON backup of the 26 deleted
transactions was handed to the owner; it is **not** in the repo.

---

## Open harness / user items

- [ ] **(id: QA-M7-H1)** [qa-lab harness — **not an app/dev defect**, non-blocking] — the M7/M3 E2E specs
  share one test user + a mixed reset strategy, so a consolidated one-shot run is order-flaky:
  `tests/e2e/m3-recurring.spec.ts` fails right after the OCR-heavy `m7-dup-override`, passes in
  isolation. qa-lab owns hardening its own suite. Open since 2026-07-11; out of scope of the
  2026-07-14 regression sweep (which hardened its sibling QA-M9-H1).
- [ ] **(id: M9-USER-1)** [user config step, non-blocking] — set `NEXT_PUBLIC_SITE_URL` in the Vercel env
  **and** add it to Supabase → Auth → Redirect URLs, so the `89f59e8` signup email-redirect resolves on
  prod. *pm-desk cannot verify Vercel/Supabase dashboard state from the repo — left open as unverified.*

---

## Known limitations (slip parser) — accepted, deferred realities · **not live bugs**

These are ruled scope decisions, not open work. Each is guarded by a standing regression assertion so it
can't silently get worse. Durable records: `pm-desk/projects/jodsa/reviews/M2-review.md` ·
`qa-lab/projects/jodsa/runs/{FIELD-2-close,M2-S5-retest}-2026-06-13.md`.

- **TTB จ่ายบิล amount → manual entry** (was `QA-M2-1`). Root cause: tesseract **drops the large bold
  number entirely** as an artifact — there is no text output for that region, so the OCR-split join fix
  (`extractAmount`'s `\d+\s+\.\d{2}` collapse) cannot help. 10/12 corpus slips still correct → M2's
  ≥9/10 acceptance holds. *Future path (post-M2, out of scope):* force a single-column bounding box on
  large centered text, or a fallback OCR engine for that layout region.
- **Biller NAME on bill payments → not extracted, field falls through to empty** (was `FIELD-2` /
  `QA-FIELD-2a` item 1, and the older `M2-9b`). **Scoped out by pm-desk verdict 2026-06-13** for
  **both TTB and KTB**: billers are id-based (`(NNNN…)`) with no name mask or label anchor; chasing them
  invites wrong captures, and **wrong-but-plausible is worse than empty**. `TTB_POSITIONAL` deliberately
  requires **≥2 mask matches** before firing — transfers carry two blocks (sender+recipient → last =
  recipient ✓), bills carry one (sender only) → fallback skipped → empty.
  ⚠️ **Do not "fix" this by loosening the ≥2 gate** — that regresses to showing the payer their own name.
- **Paotang merchant is best-effort** (confidence 0.5, the lowest tier). OCR quality on Paotang is poor
  — captures degrade (`ร้านสุกี้ รสเด็ด` → `รานสุก รสเดด`). The `G-Wallet ID:` anchor tolerates OCR
  variants (`[I!1l][D0]`, optional hyphen). Not a blocker by ruling.
- **`detectSourceApp` make/kplus/ktbnext patterns are best-effort** — only Paotang and ttb have
  corpus-verified brand text. Doesn't affect acceptance: `number_hint` ranks **above** app-signature in
  `resolveAccountDefault`, so MAKE-vs-KBank disambiguation works regardless.

**Standing regression guard:** `tests/e2e/field-2-counterparty-capture.spec.ts` — transfers/merchants
**must** pre-fill the recipient (KTB 3/3, TTB 2/2, KBank 2/2, Paotang 3/3); TTB & KTB **bills must stay
empty** (guards the sender from ever returning); Paotang `G-Wallet !0:` → `ปราณี`.

---

## Repo gotchas — **permanent; read before touching schema, routes, or the OCR panel**

- 🔴 **`drizzle-kit generate` is broken in this repo.** Every migration from `0007` on is **hand-authored
  SQL with RLS inline** (`0007`, `0008`, `0009` all were). `db/migrations/meta/_journal.json` is **stale**
  (lists only through idx 4) and there is a duplicate-numbered `0005` pair. Write the next migration by
  hand; update `db/schema.ts` + `lib/supabase/types.ts` to match by hand too.
- 🔴 **Never auto-apply a migration to live Supabase — surface it for owner sign-off.** When authorized,
  `0008`/`0009` were applied atomically via **postgres.js simple-protocol**, not drizzle-kit. Expect the
  new table's RLS suite in `tests/unit/rls.test.ts` to error at `beforeAll` with
  `Could not find the table 'public.<x>'` until the migration lands — that is the **expected** pre-apply
  state, not a regression.
- 🔴 **Runtime user data flows only through `supabase-js` + the user session** so RLS applies. Never
  Drizzle / direct connection / service-role on a request path. New tables ship RLS enabled + full owner
  policies + a **live 2-user isolation test** before merge.
- **New routes go in `app/(app)/<route>/`** — inside the auth-guard group (`app/(app)/layout.tsx`). A
  top-level `app/<route>/` renders with **no auth and no nav**. Nav v3 is a fixed 4-dest + FAB bar, so a
  new destination enters via `/more` + the desktop sidebar.
- **Design authority = `idea-forge/ideas/jodsa/docs/07-design.md` (v3)** — **not** the v1 snapshot at
  `project/jodsa/docs/source-idea/docs/07-design.md`. v3 tokens are live in `app/globals.css` since M9.
- **Money layers are separate and both are integer minor units, never floats.** `lib/money.ts` = THB
  satang, `integer` (int4) columns, expense core. `lib/invest/money.ts` = multi-currency + FX-at-cost,
  **`bigint`** columns (do not copy the int4 pattern — it caps at ~฿21.4M in satang). `tsconfig.json`
  targets **ES2020** specifically so bigint literals (`0n`) type-check. `decimal.js` is deliberately
  **not** a dependency — every ratio in the planner is already an approximate/proxy input.
- **Two opposite `NODE_ENV` gates that are easy to swap:** the Serwist SW is **disabled in dev** (needs a
  prod build to test); `rawTextDebug`, the OCR debug panel, is **enabled only in dev** (`next start`
  hides it — capture OCR text via `next dev`).
- **Recharts must stay out of `/dashboard` and `/invest` first-load chunks.** Verify by grepping every
  chunk `.next/app-build-manifest.json` lists for that page — don't take the bundle summary on faith.
- **Supabase free tier pauses after ~7 days idle** — an E2E/RLS suite failing to connect may just mean the
  project is paused.
- 🔴 **Turbopack can serve a stale build across a full dev-server restart.** Hit on 2026-07-20 (SPEC-5
  F2): a changed Tailwind class was on disk and `tailwind-merge` was proven correct in isolation, yet the
  DOM kept the previous class through three reload + two full restart cycles. **`rm -rf .next` was the
  only fix.** Before debugging "my class isn't applying", confirm the class is actually in the DOM's
  `className` — if it is missing entirely (rather than present-but-losing), suspect the build cache, not
  CSS precedence.
- **A shadcn base utility with a variant can silently beat your local override.** `components/ui/input.tsx`
  ships `md:text-sm` **and** `dark:bg-input/30`; both outrank an unprefixed override at their breakpoint /
  theme, which is how the amount field ended up 14px on desktop and invisible in light (SPEC-5 F2). When
  overriding size or background on `Input`, override the **variant** too (`md:text-…`, `dark:bg-…`).

---

# CLOSED — history (one line each; the cited record is the durable evidence)

**Expense core — M1–M9 COMPLETE 🎉 (2026-07-13).**
- **SPEC-5** (design-studio, design v4 visual-layer amendment — F1–F6 + SPEC5-1..4) CLOSED 2026-07-22 —
  **APPROVED**; both closure conditions met: SPEC5-1 datetime-restore landed (source + `toDatetimeLocal`
  class fix) and **QA-SPEC5 E2E GREEN** (F6 optimistic save + SPEC5-1 rollback, 11/11 — also caught &
  fixed a React-19 transition commit-timing defect that made F6 inert). Gates re-run at close: tsc 0 ·
  vitest 295/34-skip · Playwright 11/11. `pm-desk/projects/jodsa/reviews/SPEC-5-review.md` (CHANGES
  NEEDED) + `reviews/SPEC-5-close-review.md` (close) · `qa-lab/.../runs/QA-SPEC5-2026-07-21.md` (RED) +
  `runs/QA-SPEC5-reverify-2026-07-22.md` (GREEN) · post-mortem
  `project/jodsa/docs/postmortems/SPEC5-1-optimistic-save-inert.md`. Non-blocking follow-ups: light
  `--popover`==`--card` → design-studio; `revalidatePath`×4 not narrowed → Phase-2 tech-debt; owner
  live-account test expenses → owner deletes manually.
- **M9** CLOSED 2026-07-13 — UX Reset design v3; code+unit APPROVED + QA-M9 prod-build E2E GREEN, both
  independently re-verified. `pm-desk/projects/jodsa/reviews/M9-review.md` ·
  `qa-lab/projects/jodsa/runs/QA-M9-2026-07-13.md`.
- **M8** CLOSED 2026-07-12 — Smart Account Mapping; `0007` applied live; QA-M8 GREEN (live-RLS 18/18 +
  prod-build E2E). `reviews/M8-review.md` · `runs/QA-M8-2026-07-12.md`. (`M8-USER-1` resolved.)
- **M7** CLOSED 2026-07-11 — Ledger Correctness & Editing; QA-M7 prod-build E2E GREEN.
  `reviews/M7-review.md` · `runs/QA-M7-2026-07-11.md` · post-mortem
  `project/jodsa/docs/postmortems/M7-D-recurring-never-deducts.md`. (`M7-USER-1` closed 2026-07-17 by
  `67175fc` — the recurring fix is in the deployed line, prod-verified by QA-M7.)
- **SPEC-1** (idea-forge, 2026-07-07 field-feedback round 2 → M7/M8/M9) RESOLVED — all three shipped and
  closed. **SPEC-2** (M7-D recurring-never-deducts) RESOLVED — see the post-mortem above.
- **M6-TRIP** CLOSED — `reviews/M6-TRIP-review.md` · `runs/M6-TRIP-run-2026-06-19.md`.
- **M5 / M4 / M3 / M2 / M1** CLOSED — `reviews/{M3,M2,M1}-review.md` · `runs/{M5,M4,M3-retest,
  M2-S5-retest,M1-M2}-*.md`. Includes: `QA-M3-1` (deleted recurring occurrence recreated → `skipOccurrence`
  wired into `transactions-client.tsx`), `QA-M2-2` (K+ bare-name-before-PromptPay-mask positional
  pattern), `M2-5..M2-12` (EMVCo tag-62/05 ref_code, header-scan bank detection, `findTimeAfter`,
  decomposed sara-am `ํา`→`ำ` normalization), `M1-1..M1-4`. `M2-1` (≥9/10 accuracy) met at 10/12 corpus;
  `M2-2` (no image upload) and `M2-4` (soft-dedup) verified; `M2-3` (duplicate-QR rejection) was superseded
  by the `M2-7` dedup fix (per `pm-desk/projects/jodsa/progress.md`) and is now covered by the standing
  `tests/e2e/{m2-slip-import,m7-dup-override,trip-4-authz-dedup}.spec.ts` specs.
- **FIELD-1 / FIELD-2 / FIELD-3** CLOSED 2026-06-13 (post-MVP device-testing round) — mobile Save button
  behind the bottom nav (`pb-24 md:pb-6`, guarded by `tests/e2e/field-1-mobile-save.spec.ts`); counterparty
  pre-fill for KTB/TTB/Paotang layouts + the sender-as-counterparty correctness fix; bank-matched account
  auto-select. `runs/FIELD-{1-run,2-capture,2-retest,2-close}-2026-06-13.md`. Residual scope decisions →
  **Known limitations (slip parser)** above.

**`/invest` module (SPEC-4) — M0 · M1 · M3 · M5 done; M2 still open (see OPEN).**
- **QA-M5** GREEN 2026-07-17 — Plan tab, prod build + live Supabase, **9/9**, no app defects, no bug briefs
  filed. Order-independence real: `invest-m5` 10/10 twice; full `invest-*` suite 21/21 three times.
  `runs/QA-M5-invest-2026-07-17.md` (+ `runs/evidence/qa-m5-no-trade-2026-07-17.png`). NO-TRADE ruled a
  first-class outcome. Not covered, stated plainly: the **owner's real seeded portfolio** was not the
  fixture (an M0-*shaped* book was reconstructed as test user A), and fixtures use synthetic **FX 1.0**.
- **INVEST-M5** APPROVED (code+unit) 2026-07-16 — AI Monthly Buy/Sell Planner at `9b1a1c8`. M0 guardrail
  met **by omission** (repo-wide grep for VaR/CVaR/risk-contribution → zero); no-execution guard real and
  independently swept; NO-TRADE genuinely reachable; effective NVDA 27.36% inside M0's hand-derived 26–29%
  band. `reviews/INVEST-M5-review.md`. Residual forward notes → SPEC-4 above.
- **INVEST-M3** APPROVED 2026-07-15 — Portfolio Dashboard at `ac1b16c`; per-asset aggregation before
  concentration proven by a fixture that fails without the merge. `reviews/INVEST-M3-review.md`.
- **INVEST-M1** APPROVED 2026-07-14 — Holdings + Asset-Transaction Ledger; `0008` applied live, 2-user RLS
  proven. `reviews/INVEST-M1-review.md`.
- **QA-M1 + QA-M3** GREEN 2026-07-15 — prod-build E2E, live Supabase; 12/12 twice, order-independent; the
  blank-FX excluded-holding banner confirmed. `runs/QA-M1-M3-invest-2026-07-15.md`.
- **M0 gate** PASS 2026-07-16 (fin-desk, N=1 real portfolio) —
  `idea-forge/ideas/jodsa-investments/docs/M0-validation.md`. **Its guardrail is permanent and binds M5+:**
  load-bearing suggestions must rest on **concentration + drift** (robust to proxy), never on precise
  risk-contribution / VaR / CVaR math (directional + tagged only).
- **Fable build-readiness review** GO-WITH-NOTES 2026-07-14 — M1/M3/M5 notes spent; the durable ones were
  folded into **Repo gotchas** above.
- Migration applies: `0008` (2026-07-14) and `0009` (2026-07-16) both applied live by the orchestrator on
  owner authorization and independently verified (19/19 system assets classified, 0 `proxy_class` nulls).
  The stale classify-flow premise (`36e38d0`) is corrected — the owner's 3 custom assets **are** classified,
  so his first plan does **not** hit `blocked`.

**Regression sweeps.**
- **Standing sweep** GREEN 2026-07-14 — trip + M4 guest-pay + the new **anon-deny** DB-layer security
  spec, prod build, 23/23 twice. `runs/regression-sweep-2026-07-14.md`. `QA-M9-H1` resolved there
  (`m9-trip` hardened, 16/16 twice). `QA-M7-H1` stays open → see OPEN.
