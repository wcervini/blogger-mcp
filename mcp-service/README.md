# Cloudflare MCP service

The deployed MCP endpoint is https://mcp.tecnobyte.es/mcp. This Worker handles MCP OAuth with CIMD, connects individual Google accounts, and stores encrypted Google refresh tokens in D1. It can list blogs, read and edit pages and posts, create pages, save draft posts, and disconnect a Google account.

Run `npm ci` from this directory and deploy with `wrangler deploy`. Wrangler bundles and minifies `worker.mjs` using `wrangler.jsonc`; `npm run build` still produces `worker.bundle.mjs` for hosts that upload a single file. Deploy `worker.bundle.mjs` as an ES module with the `global_fetch_strictly_public` compatibility flag when using that path. Bind the OAuth KV namespace as `OAUTH_KV` and the database as `DB`. Apply the SQL migrations in order, once per database. Use a separate database for this Worker.

Enable Blogger API in Google Cloud and register `https://mcp.tecnobyte.es/oauth/google/callback` on the Google web OAuth client. Set `BLOGGER_ORIGIN` to `https://mcp.tecnobyte.es` and configure `GOOGLE_CLIENT_ID`. Store `GOOGLE_CLIENT_SECRET` and a stable 32-byte hexadecimal `BLOGGER_TOKEN_KEY` as Worker secrets. Set `ENABLE_GOOGLE_OAUTH=true` when the configuration is ready. `/healthz` reports whether Google OAuth is enabled and whether `BLOGGER_ORIGIN` matches the canonical origin compiled into `worker.mjs`; a mismatch keeps the service at `pending` instead of sending users to the wrong redirect URI.

## Español

El Worker de Cloudflare permite conectar cuentas de Google, crear y editar páginas, consultar y editar entradas, guardar borradores y revocar la conexión. Ejecuta `npm ci` desde esta carpeta y despliega con `wrangler deploy`, que empaqueta y minifica `worker.mjs` según `wrangler.jsonc`. Usa las vinculaciones, variables y URI de retorno indicadas arriba. `BLOGGER_ORIGIN` debe coincidir exactamente con el origen canónico de `worker.mjs`; si no coincide, `/healthz` responde `origin: "mismatch"` y el servicio queda en `pending`.
