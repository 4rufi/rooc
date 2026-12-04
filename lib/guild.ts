export interface Field {
  key: string;
  label: string;
  required?: boolean;
  options?: string[];
  type?: 'text' | 'textarea' | 'datetime-local' | 'url' | 'member' | 'number';
  max?: number;
}
interface Section {
  title: string;
  singular: string;
  description: string;
  fields: Field[];
}
const character: Field = { key: 'character', label: 'Personaje', required: true, max: 80 };
const job: Field = { key: 'job', label: 'Clase', max: 80 };
const notes: Field = { key: 'notes', label: 'Notas', type: 'textarea', max: 500 };
const role: Field = { key: 'role', label: 'Rol en combate', options: ['Daño', 'Soporte', 'Tanque', 'Flexible'] };
export const sections = {
  members: {
    title: 'Integrantes', singular: 'integrante', description: 'Directorio de personajes y seguimiento de incorporaciones.',
    fields: [character, job, role, { key: 'status', label: 'Estado', options: ['Activo', 'Aspirante', 'En pausa'] },
      { key: 'rank', label: 'Rango', options: ['Miembro', 'Oficial', 'Líder'] }, notes]
  },
  builds: {
    title: 'Builds', singular: 'build', description: 'Configuraciones de combate, habilidades, atributos y equipo recomendado.',
    fields: [{ key: 'name', label: 'Nombre de la build', required: true }, job, { key: 'member', label: 'Integrante', type: 'member' },
      { key: 'mode', label: 'Modalidad', options: ['PvE', 'PvP', 'WoE', 'MVP', 'Mixta'] },
      { key: 'stats', label: 'Atributos', type: 'textarea' }, { key: 'skills', label: 'Habilidades', type: 'textarea' },
      { key: 'gear', label: 'Equipo y cartas', type: 'textarea' }, notes]
  },
  equipment: {
    title: 'Equipo', singular: 'objeto', description: 'Inventario compartido de objetos, cartas y refinamientos.',
    fields: [{ key: 'name', label: 'Objeto', required: true }, character, job,
      { key: 'slot', label: 'Posición', options: ['Arma','Escudo','Armadura','Capa','Calzado','Accesorio','Cabeza superior','Cabeza media','Cabeza inferior','Otro'] },
      { key: 'refine', label: 'Refinamiento', type: 'number', max: 30 }, { key: 'cards', label: 'Cartas', max: 200 }, notes]
  },
  events: {
    title: 'Agenda', singular: 'actividad', description: 'Coordina horarios, responsables y puntos de encuentro.',
    fields: [{ key: 'name', label: 'Actividad', required: true }, { key: 'when', label: 'Inicio (hora local)', type: 'datetime-local', required: true },
      { key: 'mode', label: 'Tipo', options: ['WoE', 'MVP', 'Mazmorra', 'Reunión', 'Otro'] },
      { key: 'member', label: 'Responsable', type: 'member' }, { key: 'place', label: 'Punto de encuentro' }, notes]
  },
  resources: {
    title: 'Recursos', singular: 'recurso', description: 'Canales del gremio, guías y herramientas compartidas.',
    fields: [{ key: 'name', label: 'Nombre', required: true }, { key: 'category', label: 'Categoría', options: ['Discord', 'Guía', 'Herramienta', 'Otro'] },
      { key: 'url', label: 'Enlace HTTPS', type: 'url', required: true, max: 2048 }, notes]
  }
} satisfies Record<string, Section>;
export type Group = keyof typeof sections;
export type Values = Record<string, string>;
export interface Entry { id: number; values: Values }
export type Records = Record<Group, Entry[]>;
export const groups = Object.keys(sections) as Group[];
export function fieldsFor(group: Group): Field[] { return sections[group].fields; }
export function entryName(entry: Entry) { return entry.values.name || entry.values.character; }
export function emptyValues(group: Group): Values {
  return Object.fromEntries(fieldsFor(group).map(f => [f.key, f.options?.[0] ?? (f.type === 'number' ? '0' : '')]));
}
