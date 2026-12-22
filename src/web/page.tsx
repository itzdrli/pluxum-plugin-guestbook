import { useLingui } from '@lingui/react'
import {
	defineWebPluginPage,
	useExtAction,
	useViewer,
	type WebPluginPageProps,
} from '@pluxum/sdk/web'
import {
	Button,
	EmptyState,
	FormError,
	IconButton,
	Notice,
	PageHeader,
	Pager,
	Panel,
	TextInputField,
	Timestamp,
} from '@pluxum/ui'
import { NotebookPen, Trash2 } from 'lucide-react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'

import type { Entry, EntryList } from '../contract.ts'
import { BODY_MAX, EXT_ID } from '../shared.ts'

type PageData = EntryList & Readonly<{ page: number }>

export const guestbookPage = defineWebPluginPage<PageData>({
	path: '/guestbook',
	loader: async ({ api, i18n, page }) => {
		const list = api.orThrow(await api.call<EntryList>(`/ext/${EXT_ID}/list?page=${page}`))
		return {
			title: i18n._('guestbook.title'),
			description: i18n._('guestbook.about'),
			data: { ...list, page },
		}
	},
	component: Guestbook,
})

function Guestbook({ data }: WebPluginPageProps<PageData>) {
	const { _ } = useLingui()
	const viewer = useViewer()
	return (
		<>
			<PageHeader title={_('guestbook.title')} description={_('guestbook.about')} />
			{viewer?.user ? <SignForm /> : <Notice>{_('guestbook.login')}</Notice>}
			{data.items.length === 0 ? (
				<EmptyState icon={NotebookPen} title={_('guestbook.empty')} />
			) : (
				<Panel as="ul" className="guestbook-list">
					{data.items.map((entry) => (
						<EntryRow key={entry.id} entry={entry} />
					))}
				</Panel>
			)}
			<Pager page={data.page} pageSize={data.pageSize} total={data.total} />
		</>
	)
}

/** The host submits the action and then reloads the page's data, so the new entry shows by itself. */
function SignForm() {
	const { _ } = useLingui()
	const action = useExtAction(EXT_ID)
	const submit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		const body = new FormData(event.currentTarget).get('body')
		if (typeof body === 'string' && body.trim() !== '') action.submit('sign', { body })
	}
	return (
		<form onSubmit={submit} className="guestbook-form">
			{/* A signed entry gives the field a new key, which empties it. */}
			<TextInputField
				key={signedId(action.data)}
				name="body"
				label={_('guestbook.field')}
				maxLength={BODY_MAX}
				required
			/>
			<FormError message={action.error} />
			<Button type="submit" tone="primary" isDisabled={action.busy}>
				{_('guestbook.sign')}
			</Button>
		</form>
	)
}

function EntryRow({ entry }: { entry: Entry }) {
	const { _ } = useLingui()
	const action = useExtAction(EXT_ID)
	return (
		<li className="guestbook-entry">
			<div className="guestbook-entry-text">
				<p className="guestbook-faint">
					{entry.author ? (
						<Link to={`/u/${entry.author.id}`}>{entry.author.displayName}</Link>
					) : (
						_('guestbook.gone')
					)}{' '}
					<Timestamp iso={entry.createdAt} />
				</p>
				<p className="guestbook-body">{entry.body}</p>
				<FormError message={action.error} />
			</div>
			{entry.removable && (
				<IconButton
					label={_('guestbook.remove')}
					isDisabled={action.busy}
					onPress={() => action.submit('remove', { id: entry.id })}
				>
					<Trash2 aria-hidden />
				</IconButton>
			)}
		</li>
	)
}

/** The ID of the entry the last `sign` stored, or `new` before the first. */
function signedId(data: unknown): string {
	if (typeof data !== 'object' || data === null || !('value' in data)) return 'new'
	const { value } = data
	if (typeof value !== 'object' || value === null || !('id' in value)) return 'new'
	return String(value.id)
}
