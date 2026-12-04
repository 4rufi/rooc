// Run with node --import tsx --test tests/discord-access.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {discordGate} from '../lib/discord-access.ts';

test('Discord membership gates the portal and API across the session lifecycle', async t => {
  const sql = new DatabaseSync(':memory:');
  t.after(() => sql.close());
  sql.exec(readFileSync(new URL('../drizzle/0002_discord_sessions.sql', import.meta.url),'utf8'));
  const db = {
    prepare(source) {
      const statement = sql.prepare(source);
      return {bind(...args) { return {first:()=>statement.get(...args), run:()=>statement.run(...args)}; }};
    },
    batch(batch) { return batch.map(s=>s.run()); }
  };
  const env = {DB:db, DISCORD_CLIENT_ID:'123456789012345678', DISCORD_CLIENT_SECRET:'test', DISCORD_GUILD_ID:'987654321012345678'};
  const origin = 'https://portal.example';
  const gate = (path, cookies='', method='GET') => discordGate(new Request(origin+path,{method,headers:{cookie:cookies, origin}}), env);
  let memberStatus = 200;
  t.mock.method(globalThis,'fetch',async (target, options) => {
    if (target.endsWith('/oauth2/token')) {
      assert.equal(options.body.get('redirect_uri'),origin+'/auth/discord/callback');
      return Response.json({access_token:'test-access-token', expires_in:3600});
    }
    assert.equal(target,'https://discord.com/api/v10/users/@me/guilds/'+env.DISCORD_GUILD_ID+'/member');
    assert.equal(options.headers.Authorization,'Bearer test-access-token');
    return Response.json({user:{id:'123'}},{status:memberStatus});
  });
  for (const path of ['/','/api/guild','/api/equipment']) assert.equal((await gate(path)).status,401);
  const start = await gate('/auth/discord');
  const state = new URL(start.headers.get('Location')).searchParams.get('state');
  const stateCookie = start.headers.getSetCookie()[0].split(';')[0];
  const callback = '/auth/discord/callback?code=test&state='+state;
  assert.equal((await gate(callback)).status,400);
  memberStatus = 404;
  assert.equal((await gate(callback,stateCookie)).status,403);
  memberStatus = 200;
  const login = async () => {
    const result = await gate(callback,stateCookie);
    assert.equal(result.status,303);
    return result.headers.getSetCookie().find(c=>c.startsWith('__Host-niflheim_session=')).split(';')[0];
  };
  const session = await login();
  assert.equal(await gate('/api/guild',session),null);
  sql.exec('UPDATE discord_sessions SET checked_at=0');
  memberStatus = 429;
  assert.equal((await gate('/api/equipment',session)).status,503);
  memberStatus = 404;
  assert.equal((await gate('/api/equipment',session)).status,403);
  assert.equal((await gate('/',session)).status,401);
  memberStatus = 200;
  const second = await login();
  assert.equal((await gate('/auth/logout',second,'POST')).status,303);
  assert.equal((await gate('/api/guild',second)).status,401);
});
