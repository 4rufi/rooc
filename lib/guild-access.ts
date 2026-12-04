import { env } from 'cloudflare:workers';

export function mayManage(request: Request) {
  const secret = env.GUILD_ADMIN_KEY;
  if (!secret) return import.meta.env.DEV && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(request.url).hostname);
  return request.headers.get('Authorization') === 'Bearer ' + secret;
}
export function denied() {
  return Response.json({error: 'Se necesita la clave de gestión del gremio.'}, {status: 403});
}
