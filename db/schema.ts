import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
export const equipment = sqliteTable('equipment', {
 id: integer('id').primaryKey({autoIncrement:true}), character: text('character').notNull(), job: text('job').notNull().default(''), slot: text('slot').notNull(), name: text('name').notNull(), refine: integer('refine').notNull().default(0), cards: text('cards').notNull().default(''), notes: text('notes').notNull().default(''), updatedAt: text('updated_at').notNull()
});

export const guildEntries = sqliteTable('guild_entries', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  section: text('section').notNull(),
  details: text('details', { mode: 'json' }).$type<Record<string, string>>().notNull()
});
