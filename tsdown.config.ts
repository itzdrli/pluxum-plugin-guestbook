import { createPluginPackageConfig } from '@pluxum/sdk/build'
import { defineConfig } from 'tsdown'

export default defineConfig(
	createPluginPackageConfig({
		web: 'src/web.tsx',
		style: 'src/style.css',
		locales: 'locales',
	}),
)
