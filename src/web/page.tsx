import { useLingui } from '@lingui/react'
import {
	defineWebPluginPage,
	useExtAction,
	useViewer,
	type WebPluginPageProps,
} from '@pluxum/sdk/web'
import {
	Button,
	ConfirmDialog,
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
import { type FormEvent, useEffect, useRef, useState } from 'react'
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
	const [blankError, setBlankError] = useState<string | undefined>()
	const submit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		if (action.busy) return
		const body = new FormData(event.currentTarget).get('body')
		if (typeof body !== 'string' || body.trim() === '') {
			setBlankError(_('guestbook.blank'))
			return
		}
		setBlankError(undefined)
		action.submit('sign', { body })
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
			<FormError message={blankError ?? action.error} />
			<Button type="submit" tone="primary" isDisabled={action.busy} isPending={action.busy}>
				{_('guestbook.sign')}
			</Button>
		</form>
	)
}

function EntryRow({ entry }: { entry: Entry }) {
	const { _ } = useLingui()
	const action = useExtAction(EXT_ID)
	const [confirmOpen, setConfirmOpen] = useState(false)
	const removing = useRef(false)
	useEffect(() => {
		if (!removing.current || action.busy) return
		removing.current = false
		if (!action.error) setConfirmOpen(false)
	}, [action.busy, action.error])
	return (
		<li className="guestbook-entry">
			<div className="guestbook-entry-text">
				<p className="guestbook-faint">
					{entry.author ? (
						<Link to={`/u/${entry.author.handle}`}>{entry.author.displayName}</Link>
					) : (
						_('guestbook.gone')
					)}{' '}
					<Timestamp iso={entry.createdAt} />
				</p>
				<p className="guestbook-body">{entry.body}</p>
			</div>
			{entry.removable && (
				<>
					<IconButton
						label={_('guestbook.remove')}
						isDisabled={action.busy}
						onPress={() => setConfirmOpen(true)}
					>
						<Trash2 aria-hidden />
					</IconButton>
					<ConfirmDialog
						isOpen={confirmOpen}
						onOpenChange={(open) => {
							if (!action.busy) setConfirmOpen(open)
						}}
						title={_('guestbook.remove_confirm')}
						confirmLabel={_('guestbook.remove')}
						confirmTone="danger"
						isPending={action.busy}
						error={action.error}
						onConfirm={() => {
							if (action.busy) return
							removing.current = true
							action.submit('remove', { id: entry.id })
						}}
					/>
				</>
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
