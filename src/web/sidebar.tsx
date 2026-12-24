import { useLingui } from '@lingui/react'
import { getForumJson, Panel, StageLink } from '@pluxum/ui'
import { useQuery } from '@tanstack/react-query'

import type { EntryList } from '../contract.ts'
import { EXT_ID } from '../shared.ts'

const SHOWN = 3

/** `home.sidebar`: the latest entries and the way to the guestbook. */
export function LatestEntries() {
	const { _ } = useLingui()
	const latest = useQuery({
		queryKey: [EXT_ID, 'latest'],
		queryFn: ({ signal }) => getForumJson<EntryList>(`/ext/${EXT_ID}/list?limit=${SHOWN}`, signal),
		refetchOnMount: 'always',
	})
	const items = latest.data?.items ?? []
	return (
		<section aria-labelledby="guestbook-heading" className="guestbook-latest">
			<h2 id="guestbook-heading" className="section-label">
				{_('guestbook.title')}
			</h2>
			<Panel className="guestbook-panel">
				{latest.isPending && <p className="guestbook-faint">{_('guestbook.loading')}</p>}
				{latest.isError && <p className="guestbook-faint">{_('guestbook.load_failed')}</p>}
				{latest.isSuccess && items.length === 0 && (
					<p className="guestbook-faint">{_('guestbook.empty')}</p>
				)}
				{items.map((entry) => (
					<p key={entry.id} className="guestbook-line">
						<strong>{entry.author?.displayName ?? _('guestbook.gone')}</strong> {entry.body}
					</p>
				))}
				<StageLink to="/guestbook" className="guestbook-more">
					{_('guestbook.open')}
				</StageLink>
			</Panel>
		</section>
	)
}
