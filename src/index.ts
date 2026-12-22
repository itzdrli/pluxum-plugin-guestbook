import { failure, isEntityId, type Principal } from '@pluxum/domain'
import { definePlugin } from '@pluxum/sdk'
import { Result } from 'better-result'
import { count, desc, eq } from 'drizzle-orm'
import { z } from 'zod'

import { Entry, EntryList } from './contract.ts'
import { entries, tables } from './database.ts'
import type { ApiService, ForumService } from './host.ts'
import { BODY_MAX, EXT_ID, PAGE_SIZE } from './shared.ts'

export type { ApiService, ForumService }

/** One member may sign this often. */
const SIGN_LIMIT = 5
const SIGN_WINDOW_MS = 60_000

const ListInput = z.object({
	page: z.coerce.number().int().min(1).max(10_000).default(1),
	limit: z.coerce.number().int().min(1).max(PAGE_SIZE).default(PAGE_SIZE),
})
const SignInput = z.object({ body: z.string().trim().min(1).max(BODY_MAX) })
const RemoveInput = z.object({ id: z.uuid() })

export default class GuestbookPlugin extends definePlugin({
	id: 'guestbook',
	inject: ['forum', 'api'],
	database: tables,
}) {
	override setup(): void {
		this.forum.registerUiSlots({ id: EXT_ID, slots: ['home.sidebar'] })
		this.forum.registerUserRemoval({
			id: `${EXT_ID}.removal`,
			remove: ({ userId }) => this.ctx.db.delete(entries).where(eq(entries.authorId, userId)),
		})
		this.api.registerExtAction({
			extId: EXT_ID,
			action: 'list',
			method: 'GET',
			login: false,
			input: ListInput,
			output: EntryList,
			handle: ({ principal, input }) => this.list(principal, input.page, input.limit),
		})
		this.api.registerExtAction({
			extId: EXT_ID,
			action: 'sign',
			method: 'POST',
			login: true,
			input: SignInput,
			output: Entry,
			handle: ({ principal, input }) => this.sign(principal, input.body),
		})
		this.api.registerExtAction({
			extId: EXT_ID,
			action: 'remove',
			method: 'POST',
			login: true,
			input: RemoveInput,
			output: z.object({ id: z.string() }),
			handle: ({ principal, input }) => this.remove(principal, input.id),
		})
	}

	private async list(viewer: Principal, page: number, limit: number) {
		const [rows, totals] = await Promise.all([
			this.ctx.db
				.select()
				.from(entries)
				.orderBy(desc(entries.createdAt), entries.id)
				.limit(limit)
				.offset((page - 1) * limit),
			this.ctx.db.select({ total: count() }).from(entries),
		])
		return Result.ok({
			items: await this.present(viewer, rows),
			total: totals[0]?.total ?? 0,
			pageSize: limit,
		})
	}

	private async sign(principal: Principal, body: string) {
		const { userId } = principal
		if (userId === null) return Result.err(failure('unauthenticated', 'auth.required'))
		// Whoever may start a thread may sign. A ban takes both away.
		if (!this.forum.can(principal, 'thread.create')) {
			return Result.err(failure('forbidden', 'permission.denied'))
		}
		const rate = await this.ctx.rates.consume(`sign:${userId}`, SIGN_LIMIT, SIGN_WINDOW_MS)
		if (!rate.allowed) {
			const seconds = Math.max(1, Math.ceil(rate.retryAfterMs / 1000))
			return Result.err(failure('rate_limited', 'rate.limited', { bucket: 'messages', seconds }))
		}
		const rows = await this.ctx.db.insert(entries).values({ authorId: userId, body }).returning()
		const [entry] = await this.present(principal, rows)
		if (entry === undefined) throw new Error('The new guestbook entry was not returned')
		return Result.ok(entry)
	}

	private async remove(principal: Principal, id: string) {
		const [row] = await this.ctx.db.select().from(entries).where(eq(entries.id, id))
		if (row === undefined) return Result.err(failure('not_found', 'route.not_found'))
		if (!this.mayRemove(principal, row.authorId)) {
			return Result.err(failure('forbidden', 'permission.denied'))
		}
		await this.ctx.db.delete(entries).where(eq(entries.id, id))
		return Result.ok({ id })
	}

	/** Rows as the viewer sees them, with the authors' current names. */
	private async present(
		viewer: Principal,
		rows: readonly (typeof entries.$inferSelect)[],
	): Promise<Entry[]> {
		const ids = [...new Set(rows.map((row) => row.authorId))].filter(isEntityId)
		const authors = new Map(
			await Promise.all(
				ids.map(async (id) => {
					const found = await this.forum.getUser(id, viewer)
					return [id, found.isOk() ? found.value : null] as const
				}),
			),
		)
		return rows.map((row) => {
			const author = authors.get(row.authorId)
			return {
				id: row.id,
				body: row.body,
				createdAt: row.createdAt.toISOString(),
				author: author
					? { id: author.id, handle: author.handle, displayName: author.displayName }
					: null,
				removable: this.mayRemove(viewer, row.authorId),
			}
		})
	}

	/** Authors remove their own entries; whoever may delete any post removes any. */
	private mayRemove(viewer: Principal, authorId: string): boolean {
		if (viewer.userId === null) return false
		return viewer.userId === authorId || this.forum.can(viewer, 'post.delete.any')
	}
}
