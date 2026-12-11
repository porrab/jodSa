// Owner-authorized migration only (owner approved in chat 2026-12-12: "อนุมัติ แก้ทั้งชุด"). Never import from application code.
// 0018 adds one nullable column, session_expenses.split_participant_ids uuid[]. Nothing else may change.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const assert = require('node:assert/strict')
const EXPECTED_SHA = 'dfd56ab849775594cb6c1a2fd5991b0aba004bcdada905c6d062e181d0fd4892'
async function main() {
  if (process.argv.length !== 3 || process.argv[2] !== '--apply-owner-approved-0018') throw { code: 'EXPLICIT_APPLY_REQUIRED' }
  const root = path.resolve(__dirname, '..')
  const source = fs.readFileSync(path.join(root, 'db/migrations/0018_trip_split_participants.sql'), 'utf8')
  const sha = crypto.createHash('sha256').update(source).digest('hex')
  assert.equal(sha, EXPECTED_SHA, 'SQL_SHA_MISMATCH')
  const env = require('dotenv').parse(fs.readFileSync(path.join(root, '.env.local')))
  const api = new URL(env.NEXT_PUBLIC_SUPABASE_URL), database = new URL(env.DATABASE_URL)
  const ref = api.hostname.split('.')[0]
  if (!api.hostname.endsWith('.supabase.co') || (database.hostname !== `db.${ref}.supabase.co` && decodeURIComponent(database.username) !== `postgres.${ref}`)) throw { code: 'TARGET_MISMATCH' }
  const body = source.replace(/^\s*begin;\s*/i, '').replace(/\s*commit;\s*$/i, '')
  const sql = require('postgres')(env.DATABASE_URL, { prepare: false, max: 1, connect_timeout: 10, idle_timeout: 1, ssl: 'require', onnotice: () => {} })
  try {
    const result = await sql.begin(async tx => {
      const plain = rows => JSON.parse(JSON.stringify([...rows]))
      const tables = async () => plain(await tx.unsafe(`select c.relname, c.relrowsecurity, c.relforcerowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' order by c.relname`))
      const policies = async () => plain(await tx.unsafe(`select tablename, policyname, cmd, roles::text, qual, with_check from pg_policies where schemaname='public' order by tablename, policyname`))
      const fns = async () => plain(await tx.unsafe(`select p.proname, pg_get_function_identity_arguments(p.oid) args, p.prosecdef from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' order by 1,2`))
      const cols = async () => plain(await tx.unsafe(`select table_name, column_name, udt_name, is_nullable, column_default from information_schema.columns where table_schema='public' order by table_name, ordinal_position`))
      const count = async () => Number((await tx.unsafe(`select count(*)::int n from public.session_expenses`))[0].n)
      const before = { tables: await tables(), policies: await policies(), fns: await fns(), cols: await cols(), rows: await count() }
      assert.ok(!before.cols.some(c => c.table_name === 'session_expenses' && c.column_name === 'split_participant_ids'), 'COLUMN_ALREADY_EXISTS')
      await tx.unsafe(body)
      const after = { tables: await tables(), policies: await policies(), fns: await fns(), cols: await cols(), rows: await count() }
      assert.deepEqual(after.tables, before.tables, 'TABLE_SECURITY_CHANGED')
      assert.deepEqual(after.policies, before.policies, 'POLICIES_CHANGED')
      assert.deepEqual(after.fns, before.fns, 'FUNCTIONS_CHANGED')
      const isNew = c => c.table_name === 'session_expenses' && c.column_name === 'split_participant_ids'
      assert.deepEqual(after.cols.filter(c => !isNew(c)), before.cols, 'OTHER_COLUMNS_CHANGED')
      const col = after.cols.find(isNew)
      assert.ok(col && col.udt_name === '_uuid' && col.is_nullable === 'YES' && col.column_default === null, 'NEW_COLUMN_SHAPE')
      assert.equal(after.rows, before.rows, 'ROW_COUNT_CHANGED')
      const nonNull = Number((await tx.unsafe(`select count(*)::int n from public.session_expenses where split_participant_ids is not null`))[0].n)
      assert.equal(nonNull, 0, 'EXISTING_ROWS_TOUCHED')
      return { sqlSha256: sha, column: 'session_expenses.split_participant_ids uuid[] null', existingRows: after.rows, policiesUnchanged: true }
    })
    console.log(JSON.stringify(result))
  } finally { await sql.end({ timeout: 5 }) }
}
main().catch(error => { console.error(error?.code === 'ERR_ASSERTION' ? 'ERR_ASSERTION: ' + error.message.split('\n')[0] : (error?.code ?? error?.message ?? 'FAILED')); process.exit(1) })
