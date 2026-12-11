// Owner-authorized migration only (owner approved in chat 2026-12-11). Never import from application code.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const assert = require('node:assert/strict')
async function main() {
  if (process.argv.length !== 3 || process.argv[2] !== '--apply-owner-approved-0017') throw { code: 'EXPLICIT_APPLY_REQUIRED' }
  const root = path.resolve(__dirname, '..')
  const source = fs.readFileSync(path.join(root, 'db/migrations/0017_api_tokens.sql'), 'utf8')
  const sha = crypto.createHash('sha256').update(source).digest('hex')
  assert.equal(sha, 'e6d250678e1a62b5f9e55e076a814083d4a07796a78f5331dc923fc7091d77a7', 'SQL_SHA_MISMATCH')
  const env = require('dotenv').parse(fs.readFileSync(path.join(root, '.env.local')))
  const api = new URL(env.NEXT_PUBLIC_SUPABASE_URL), database = new URL(env.DATABASE_URL)
  const ref = api.hostname.split('.')[0]
  if (!api.hostname.endsWith('.supabase.co') || (database.hostname !== `db.${ref}.supabase.co` && decodeURIComponent(database.username) !== `postgres.${ref}`)) throw { code: 'TARGET_MISMATCH' }
  assert.match(source, /^begin;\s*/i); assert.match(source, /\scommit;\s*$/i)
  const body = source.replace(/^begin;\s*/i, '').replace(/\scommit;\s*$/i, '')
  const sql = require('postgres')(env.DATABASE_URL, { prepare: false, max: 1, connect_timeout: 10, idle_timeout: 1, ssl: 'require', onnotice: () => {} })
  try {
    const result = await sql.begin(async tx => {
      const plain = rows => JSON.parse(JSON.stringify([...rows]))
      const tables = async () => plain(await tx.unsafe(`select c.relname, c.relrowsecurity, c.relforcerowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' order by c.relname`))
      const policies = async () => plain(await tx.unsafe(`select tablename, policyname, cmd, roles::text, qual, with_check from pg_policies where schemaname='public' order by tablename, policyname`))
      const fns = async () => plain(await tx.unsafe(`select p.proname, pg_get_function_identity_arguments(p.oid) args, p.prosecdef from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' order by 1,2`))
      const before = { tables: await tables(), policies: await policies(), fns: await fns() }
      assert.ok(!before.tables.some(t => t.relname === 'api_tokens'), 'API_TOKENS_ALREADY_EXISTS')
      assert.ok(!before.fns.some(f => f.proname === 'owner_account_balances'), 'FUNCTION_ALREADY_EXISTS')
      await tx.unsafe(body)
      const after = { tables: await tables(), policies: await policies(), fns: await fns() }
      // Nothing that existed before may change.
      assert.deepEqual(after.tables.filter(t => t.relname !== 'api_tokens'), before.tables, 'EXISTING_TABLE_SECURITY_CHANGED')
      assert.deepEqual(after.policies.filter(p => p.tablename !== 'api_tokens'), before.policies, 'EXISTING_POLICIES_CHANGED')
      assert.deepEqual(after.fns.filter(f => f.proname !== 'owner_account_balances'), before.fns, 'EXISTING_FUNCTIONS_CHANGED')
      const t = after.tables.find(x => x.relname === 'api_tokens')
      assert.ok(t && t.relrowsecurity && t.relforcerowsecurity, 'API_TOKENS_RLS_NOT_FORCED')
      const p = after.policies.filter(x => x.tablename === 'api_tokens').map(x => x.cmd).sort()
      assert.deepEqual(p, ['INSERT', 'SELECT', 'UPDATE'], 'API_TOKENS_POLICY_SET')
      const f = after.fns.find(x => x.proname === 'owner_account_balances')
      assert.ok(f && f.prosecdef === false, 'FUNCTION_MUST_BE_SECURITY_INVOKER')
      const anonExec = await tx.unsafe(`select has_function_privilege('anon', 'public.owner_account_balances(uuid)', 'execute') ok`)
      assert.equal(anonExec[0].ok, false, 'ANON_CAN_EXECUTE')
      return { sqlSha256: sha, apiTokensRls: 'forced', policies: p, functionSecurity: 'invoker', anonExecute: false }
    })
    console.log(JSON.stringify(result))
  } finally { await sql.end({ timeout: 5 }) }
}
main().catch(error => { console.error(error?.code === 'ERR_ASSERTION' ? 'ERR_ASSERTION: ' + error.message.split('\n')[0] : (error?.code ?? error?.message ?? 'FAILED')); process.exit(1) })
