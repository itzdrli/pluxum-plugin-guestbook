// The parts of the forum's `forum` and `api` services this plugin calls. The published packages do
// not carry types for these services yet, so the plugin declares what it uses.
import type { Principal, UserDto } from '@pluxum/domain'
import type { Result } from 'better-result'
import type { z } from 'zod'

export type Failure = Readonly<{ code: string; message: string; key?: string }>

export interface ForumService {
	/** Names the slots the plugin's frontend fills; its pages are served only while this stands. */
	registerUiSlots(contribution: Readonly<{ id: string; slots: readonly string[] }>): () => void
	/** Runs when an account is removed, so the plugin can drop what it holds about it. */
	registerUserRemoval(
		contribution: Readonly<{
			id: string
			remove: (request: Readonly<{ userId: string }>) => Promise<unknown>
		}>,
	): () => void
	/** Whether the member may do this; bans and custom roles are taken into account. */
	can(principal: Principal, action: string): boolean
	getUser(userId: string, viewer: Principal): Promise<Result<UserDto, Failure>>
}

export interface ApiService {
	/** Serves `/api/forum/ext/<extId>/<action>`; the host checks login, input and output. */
	registerExtAction<Input extends z.ZodType, Output extends z.ZodType>(
		contribution: Readonly<{
			extId: string
			action: string
			method: 'GET' | 'POST'
			login: boolean
			input: Input
			output: Output
			handle: (
				request: Readonly<{ principal: Principal; input: z.output<Input>; signal: AbortSignal }>,
			) => Promise<Result<z.output<Output>, Failure>>
		}>,
	): () => void
}

declare module '@pluxum/sdk' {
	interface Services {
		forum: ForumService
		api: ApiService
	}
}
