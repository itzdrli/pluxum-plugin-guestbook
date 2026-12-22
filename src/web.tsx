import { defineWebPlugins } from '@pluxum/sdk/web'

import { EXT_ID } from './shared.ts'
import { guestbookPage } from './web/page.tsx'
import { LatestEntries } from './web/sidebar.tsx'

export const webPlugins = defineWebPlugins({
	[EXT_ID]: {
		slots: { 'home.sidebar': LatestEntries },
		pages: [guestbookPage],
	},
})
