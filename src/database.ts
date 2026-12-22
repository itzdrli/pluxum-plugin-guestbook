import { pluginSchema } from '@pluxum/sdk'
import { index, text, timestamp, uuid } from 'drizzle-orm/pg-core'

/** Everything the plugin stores lives in the PostgreSQL schema `plugin_guestbook`. */
const schema = pluginSchema('guestbook')

export const entries = schema.table(
	'entries',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		authorId: text('author_id').notNull(),
		body: text('body').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		index('entries_created_at_idx').on(table.createdAt.desc(), table.id),
		index('entries_author_id_idx').on(table.authorId),
	],
)

export const tables = { entries }
