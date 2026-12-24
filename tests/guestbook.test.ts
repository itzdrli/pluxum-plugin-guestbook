// Runs the plugin on the real runtime with its real migration (PGlite in memory). Only the forum's
// two services are stand-ins, since the forum core is not published as a package.
import { resolve } from 'node:path'
import type { Principal } from '@pluxum/domain'
import { createTestRuntime, type TestRuntimeHarness } from '@pluxum/runtime/testing'
import { definePlugin } from '@pluxum/sdk'
import type { ApiService, ForumService } from '@pluxum/sdk/forum'
import { Result } from 'better-result'
import { afterEach, beforeEach, expect, test } from 'vitest'

import type { EntryList } from '../src/contract.ts'
import GuestbookPlugin from '../src/index.ts'

const member = (n: number): Principal => ({
	userId: `00000000-0000-4000-8000-00000000000${n}`,
	roles: ['member'],
})
const alice = member(1)
const bob = member(2)
const banned = member(3)
const admin: Principal = { ...member(4), roles: ['admin'] }
const guest: Principal = { userId: null, roles: ['guest'] }

type Action = Parameters<ApiService['registerExtAction']>[0]
let actions: Map<string, Action>
let removeUser: (userId: string) => Promise<void>
let harness: TestRuntimeHarness

class FakeForum extends definePlugin({ id: 'fake-forum', provides: 'forum' }) {
	override setup(): ForumService {
		const used: Partial<ForumService> = {
			registerUiSlots: () => () => {},
			registerUserRemoval: ({ remove }) => {
				removeUser = async (userId) => {
					await remove({ userId, ghostId: alice.userId ?? '' })
				}
				return () => {}
			},
			can: (principal, action) =>
				action === 'thread.create'
					? principal.userId !== banned.userId
					: principal.roles.includes('admin'),
			getUser: async (id) => Result.ok({ id, handle: 'user', displayName: `User ${id.at(-1)}` }),
		}
		return used as ForumService
	}
}

class FakeApi extends definePlugin({ id: 'fake-api', provides: 'api' }) {
	override setup(): ApiService {
		const used: Partial<ApiService> = {
			registerExtAction: (action) => {
				actions.set(action.action, action as unknown as Action)
				return () => {}
			},
		}
		return used as ApiService
	}
}

async function parsed(schema: Action['input'], value: unknown): Promise<unknown> {
	const result = await schema['~standard'].validate(value)
	if (result.issues) throw new Error(result.issues[0]?.message ?? 'invalid')
	return result.value
}

/** Calls an action as the host does: input parsed first, output checked last. */
async function call<T>(principal: Principal, name: string, input: unknown = {}) {
	const action = actions.get(name)
	if (action === undefined) throw new Error(`No action "${name}"`)
	const result = await action.handle({
		principal,
		input: await parsed(action.input, input),
		signal: new AbortController().signal,
	})
	return result.isOk()
		? { value: (await parsed(action.output, result.value)) as T }
		: { code: result.error.code }
}

beforeEach(async () => {
	actions = new Map()
	harness = await createTestRuntime()
	harness.register(FakeForum)
	harness.register(FakeApi)
	harness.register(GuestbookPlugin, { migrations: resolve(import.meta.dirname, '../migrations') })
	await harness.runtime.startAll()
})
afterEach(() => harness.close())

test('lists entries newest first, a page at a time', async () => {
	for (const body of ['one', 'two', 'three']) await call(alice, 'sign', { body })
	const first = await call<EntryList>(guest, 'list', { limit: '2' })
	expect(first.value?.items.map((entry) => entry.body)).toEqual(['three', 'two'])
	expect(first.value).toMatchObject({ total: 3, items: [{ author: { displayName: 'User 1' } }, {}] })
	const second = await call<EntryList>(guest, 'list', { limit: '2', page: '2' })
	expect(second.value?.items.map((entry) => entry.body)).toEqual(['one'])
})

test('only the author and moderators remove an entry', async () => {
	const { value } = await call<{ id: string }>(alice, 'sign', { body: 'mine' })
	const id = value?.id
	expect(await call(bob, 'remove', { id })).toEqual({ code: 'forbidden' })
	expect((await call<EntryList>(bob, 'list')).value?.items[0]?.removable).toBe(false)
	expect((await call<EntryList>(admin, 'list')).value?.items[0]?.removable).toBe(true)
	expect(await call(alice, 'remove', { id })).toEqual({ value: { id } })
	expect(await call(alice, 'remove', { id })).toEqual({ code: 'not_found' })
})

test('refuses banned members, blank text and signing too often', async () => {
	expect(await call(banned, 'sign', { body: 'hi' })).toEqual({ code: 'forbidden' })
	await expect(call(alice, 'sign', { body: '   ' })).rejects.toThrow()
	for (let n = 0; n < 5; n += 1) await call(alice, 'sign', { body: `${n}` })
	expect(await call(alice, 'sign', { body: 'sixth' })).toEqual({ code: 'rate_limited' })
	expect(await call(bob, 'sign', { body: 'still fine' })).toHaveProperty('value')
})

test("a removed account's entries go with it", async () => {
	await call(alice, 'sign', { body: 'a' })
	await call(bob, 'sign', { body: 'b' })
	await removeUser(alice.userId ?? '')
	const { value } = await call<EntryList>(guest, 'list')
	expect(value?.items.map((entry) => entry.body)).toEqual(['b'])
})
