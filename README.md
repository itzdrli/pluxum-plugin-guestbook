# Guestbook for Pluxum

An example [Pluxum](https://github.com/itzdrli/Pluxum) plugin: members leave a line at `/guestbook`,
and the home page shows the latest three. It is small, but uses each part a plugin can have:

| Part            | Where                                                            |
| --------------- | ---------------------------------------------------------------- |
| Table           | `src/database.ts`, `migrations/0000_baseline.sql`                |
| API             | `src/index.ts`: `list`, `sign`, `remove`                         |
| Slot            | `src/web/sidebar.tsx`, in `home.sidebar`                         |
| Page            | `src/web/page.tsx`, at `/guestbook`                              |
| Styles and text | `src/style.css` (in `@layer plugin`), `locales/`                 |

## Install

In Pluxum, open **Admin → Plugins → Install plugin** and enter `@pluxum/plugin-guestbook`.

Uninstalling removes the code and keeps the entries. When an account is removed, its entries go too.

## Develop

```sh
pnpm install
pnpm typecheck
pnpm test    # real runtime and migration, in-memory database, stand-ins for the forum's services
pnpm build   # writes dist/ and fills in the `pluxum` block of package.json
```

- Everything the plugin imports is bundled, except the modules the host shares (`@pluxum/sdk`, React,
  `@pluxum/ui`, Drizzle and a few more), so all dependencies are `devDependencies`.
- `src/host.ts` declares the parts of the `forum` and `api` services the plugin uses, because the
  published packages do not have types for them yet.
- Never change a migration that has been released; add a new file.

## Release

Set the new version in `package.json`, commit it, then push a tag of the same version:

```sh
git tag v0.1.0 && git push origin v0.1.0
```

`.github/workflows/release.yml` publishes it to npm through trusted publishing.

## License

AGPL-3.0-only
