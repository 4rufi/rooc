// All guild pages and API routes pass through this gate before reaching Vinext.
const sessionCookie = '__Host-niflheim_session';
const stateCookie = '__Host-niflheim_state';
const callbackPath = '/auth/discord/callback';
const api = 'https://discord.com/api/v10';
const sessionSeconds = 8 * 60 * 60;
const membershipInterval = 5 * 60;

function cookie(name: string, value: string, seconds: number) {
  return name + '=' + value + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + seconds;
}
function readCookie(request: Request, name: string) {
  const prefix = name + '=';
  return (request.headers.get('Cookie') || '').split(';').map(s => s.trim())
    .find(s => s.startsWith(prefix))?.slice(prefix.length);
}
function redirect(location: string, cookies: string[] = []) {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  for (const value of cookies) headers.append('Set-Cookie', value);
  return new Response(null, {status: 303, headers});
}
function loginPage(message: string, status: number) {
  const html = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Niflheim · Acceso del gremio</title>
<style>body{color-scheme:dark;margin:0;min-height:100vh;display:grid;place-items:center;background:#0b131c url('/niflheim-hero.webp') center/cover;color:#eff6f3;font:1rem/1.55 system-ui}main{margin:1rem;padding:clamp(1.5rem,5vw,3rem);max-width:29rem;background:#101b26f5;border:1px solid #41605f;border-radius:12px}h1{font:2.8rem Georgia,serif;margin:0}p{margin:1rem 0 1.5rem}a{display:inline-block;padding:.65rem 1rem;border-radius:6px;background:#9ae1ce;color:#10252b;text-decoration:none;font-weight:650}</style>
<main><h1>Niflheim</h1><p>${message}</p><a href="/auth/discord">Entrar con Discord</a></main></html>`;
  return new Response(html, {status, headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
}
function problem(request: Request, message: string, status: number) {
  return new URL(request.url).pathname.startsWith('/api/')
    ? Response.json({error:message}, {status, headers:{'Cache-Control':'no-store'}})
    : loginPage(message, status);
}
async function sessionHash(value: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
}
async function membership(token: string, guild: string) {
  const result = await fetch(api + '/users/@me/guilds/' + guild + '/member', {headers:{Authorization:'Bearer '+token}});
  if ([401, 403, 404].includes(result.status)) return false;
  if (!result.ok) throw Error('Discord membership lookup unavailable');
  const member = await result.json() as {user?:{id?:string}; pending?:boolean};
  return Boolean(member.user?.id) && member.pending !== true;
}

export async function discordGate(request: Request, env: Cloudflare.Env): Promise<Response | null> {
  const url = new URL(request.url);
  const {DB:db, DISCORD_CLIENT_ID:client, DISCORD_CLIENT_SECRET:secret, DISCORD_GUILD_ID:guild} = env;
  const token = readCookie(request, sessionCookie);
  const now = Math.floor(Date.now()/1000);
  const unavailable = () => problem(request, 'El acceso del gremio no está disponible. Inténtalo de nuevo en unos minutos.', 503);
  if (!['GET','HEAD'].includes(request.method) && request.headers.get('Origin') !== url.origin)
    return problem(request,'Solicitud de otro origen.',403);
  try {
    if (url.pathname === '/auth/logout' && request.method === 'POST') {
      if (db && token) await db.prepare('DELETE FROM discord_sessions WHERE id = ?').bind(await sessionHash(token)).run();
      return redirect('/',[cookie(sessionCookie,'',0)]);
    }
    if (![client,guild].every(id => /^\d{17,20}$/.test(id || '')) || !client || !guild || !secret || !db)
      return problem(request,'Falta configurar el acceso de Discord en el portal del gremio.',503);
    const callback = url.origin + callbackPath;
    if (url.pathname === '/auth/discord' && request.method === 'GET') {
      const state = crypto.randomUUID();
      const authorize = new URL('https://discord.com/oauth2/authorize');
      authorize.search = new URLSearchParams({client_id:client,response_type:'code',redirect_uri:callback,
        scope:'guilds.members.read',state}).toString();
      return redirect(authorize.href,[cookie(stateCookie,state,600)]);
    }
    if (url.pathname === callbackPath && request.method === 'GET') {
      const state = readCookie(request,stateCookie), code = url.searchParams.get('code');
      if (!state || state !== url.searchParams.get('state') || !code)
        return loginPage('El ingreso se canceló o caducó. Vuelve a entrar con Discord.',400);
      const response = await fetch(api+'/oauth2/token',{method:'POST',body:new URLSearchParams({
        client_id:client,client_secret:secret,grant_type:'authorization_code',code,redirect_uri:callback
      })});
      if (!response.ok) return loginPage('Discord no pudo completar el ingreso. Vuelve a intentarlo.',response.status>=500?503:400);
      const payload = await response.json() as {access_token?:string;expires_in?:number};
      if (!payload.access_token || !payload.expires_in || payload.expires_in <= 0) return unavailable();
      if (!await membership(payload.access_token,guild)) return loginPage('El portal está reservado a miembros del servidor de Discord de Niflheim.',403);
      const id = crypto.randomUUID(), ttl = Math.min(sessionSeconds,payload.expires_in);
      await db.batch([
        db.prepare('DELETE FROM discord_sessions WHERE expires_at <= ?').bind(now),
        db.prepare('INSERT INTO discord_sessions (id, guild_id, access_token, expires_at, checked_at) VALUES (?, ?, ?, ?, ?)')
          .bind(await sessionHash(id),guild,payload.access_token,now+ttl,now)
      ]);
      return redirect('/',[cookie(stateCookie,'',0),cookie(sessionCookie,id,ttl)]);
    }
    const required = () => problem(request,'Inicia sesión con Discord para acceder al portal del gremio.',401);
    if (!token) return required();
    const id = await sessionHash(token);
    const session = await db.prepare('SELECT access_token, checked_at FROM discord_sessions WHERE id = ? AND guild_id = ? AND expires_at > ?')
      .bind(id,guild,now).first<{access_token:string;checked_at:number}>();
    if (!session) return required();
    if (session.checked_at + membershipInterval <= now) {
      if (!await membership(session.access_token,guild)) {
        await db.prepare('DELETE FROM discord_sessions WHERE id = ?').bind(id).run();
        return problem(request,'Tu cuenta ya no tiene acceso al gremio.',403);
      }
      await db.prepare('UPDATE discord_sessions SET checked_at = ? WHERE id = ?').bind(now,id).run();
    }
    return null;
  } catch {
    return unavailable();
  }
}
