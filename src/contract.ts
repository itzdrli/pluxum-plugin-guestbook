// What the server answers and the frontend reads.
import { z } from 'zod'

export const Entry = z.object({
	id: z.string(),
	body: z.string(),
	createdAt: z.string(),
	author: z.object({ id: z.string(), handle: z.string(), displayName: z.string() }).nullable(),
	/** Whether the viewer may remove it. */
	removable: z.boolean(),
})
export type Entry = z.infer<typeof Entry>

export const EntryList = z.object({
	items: z.array(Entry),
	total: z.number().int().min(0),
	pageSize: z.number().int().min(1),
})
export type EntryList = z.infer<typeof EntryList>
