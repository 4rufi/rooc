import { eq, desc, and } from 'drizzle-orm';
import { getDb } from '@/db';
import { guildEntries } from '@/db/schema';
import { fieldsFor, groups, type Group, type Values } from '@/lib/guild';
import { denied, mayManage } from '@/lib/guild-access';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export const dynamic = 'force-dynamic';
function fail(error: string, status = 400) { return Response.json({error}, {status}); }
function validGroup(group: unknown): group is Exclude<Group, 'equipment'> {
  return groups.includes(group as Group) && group !== 'equipment';
}

export async function GET(request: Request) {
  try {
    const entries = await getDb().select().from(guildEntries).orderBy(desc(guildEntries.id));
    return Response.json({ entries, manage: mayManage(request) }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch { return fail('No se pudo leer el archivo del gremio. Comprueba las migraciones de D1.', 503); }
}

export async function POST(request: Request) {
  if (!mayManage(request)) return denied();
  const body = await request.json().catch(() => null);
  if (!isRecord(body) || !validGroup(body.group) || !isRecord(body.values)) return fail('Registro inválido.');
  const group = body.group;
  const values: Values = {};
  for (const field of fieldsFor(group)) {
    const raw = body.values[field.key] ?? '';
    if (typeof raw !== 'string') return fail('Valor inválido en ' + field.label);
    const value = raw.trim();
    if ((field.required && !value) || value.length > (field.max ?? (field.type === 'textarea' ? 2000 : 100)) ||
      (field.options && !field.options.includes(value))) return fail('Revisa el campo ' + field.label);
    if (field.type === 'url' && (!URL.canParse(value) || new URL(value).protocol !== 'https:')) return fail('Usa un enlace HTTPS válido.');
    if (field.type === 'datetime-local' && !Number.isFinite(Date.parse(value))) return fail('Fecha inválida.');
    values[field.key] = field.type === 'datetime-local' ? new Date(value).toISOString() : value;
  }
  try {
    const db = getDb();
    if (values.member && !(await db.select({id: guildEntries.id}).from(guildEntries)
      .where(and(eq(guildEntries.id, Number(values.member)), eq(guildEntries.section, 'members'))).get())) return fail('Elige un integrante del directorio.');
    if (body.id !== undefined) {
      if (typeof body.id !== 'number' || !Number.isSafeInteger(body.id)) return fail('ID inválido.');
      const updated = await db.update(guildEntries).set({details: values})
        .where(and(eq(guildEntries.id, body.id), eq(guildEntries.section, group))).returning({id: guildEntries.id});
      if (!updated.length) return fail('El registro ya no existe.', 404);
    } else await db.insert(guildEntries).values({ section: group, details: values });
    return Response.json({ok: true});
  } catch { return fail('No se pudo guardar el registro.', 500); }
}

export async function DELETE(request: Request) {
  if (!mayManage(request)) return denied();
  const params = new URL(request.url).searchParams;
  const id = Number(params.get('id')), group = params.get('group');
  if (!Number.isSafeInteger(id) || id < 1 || !validGroup(group)) return fail('Registro inválido.');
  try {
    await getDb().delete(guildEntries).where(and(eq(guildEntries.id, id), eq(guildEntries.section, group)));
    return Response.json({ok: true});
  } catch { return fail('No se pudo eliminar el registro.', 500); }
}
