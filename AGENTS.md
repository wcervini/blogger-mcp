# AGENTS.md — Blogger MCP

## Qué es este repositorio

Servidor MCP (Model Context Protocol) para leer y editar contenido de Blogger desde un cliente MCP. Escrito en JavaScript puro para Cloudflare Workers (Node.js 22+). Cada usuario vincula su cuenta de Google con OAuth 2.0 + PKCE; el servidor guarda el token de renovación cifrado (AES-GCM).

Hay dos implementaciones:

- **`mcp-service/` — la desplegada.** Usa `@cloudflare/workers-oauth-provider` (OAuth del MCP con CIMD), guarda refresh tokens en D1 y expone `/mcp` en `https://mcp.tecnobyte.es/mcp`. Es la fuente de verdad.
- **`worker.mjs` (raíz) — heredada.** Pensada para un alojamiento que autentica al usuario e inyecta `oai-authenticated-user-id`. No se despliega; se conserva para ese escenario y para el historial.

Distribuido bajo licencia MIT. Autor: Walter Cervini Colli. Versión del servicio desplegado: 1.0.0 (`mcp-service/package.json`).

## Alcance funcional

Herramientas expuestas por el servicio desplegado (10):

- `listar_blogs` — blogs de la cuenta conectada.
- `listar_paginas`, `listar_entradas` — títulos, enlaces y estado; paginación con `token_pagina`.
- `leer_pagina`, `leer_entrada` — título y contenido HTML guardado.
- `crear_borrador` — entrada nueva como borrador.
- `crear_pagina` — página nueva; **puede quedar pública de inmediato**.
- `editar_pagina`, `editar_entrada` — añadir texto (`agregar`) o sustituir el contenido (`reemplazar`).
- `desconectar_cuenta` — revoca el token en Google y borra la conexión.

Toda mutación exige `confirmar: true` en la llamada. Publicar entradas y cambiar el tema siguen fuera de alcance.

Estado actual: desplegado en `https://mcp.tecnobyte.es` con OAuth de Google y consentimiento bilingüe. El cliente OAuth alojado en ChatGPT fue retirado; su URL y su secreto ya no existen. La portada y las páginas públicas del blog documentan el flujo de conector MCP.

## Estructura del proyecto

- `mcp-service/worker.mjs` — Worker desplegado: `OAuthProvider`, consentimiento, callback de Google y API handler.
- `mcp-service/blogger.mjs` — herramientas MCP, cifrado del token, llamadas a Blogger, límite de peticiones y JSON-RPC.
- `mcp-service/migrations/` — SQL de la base D1 del servicio (`blogger_connections`, `blogger_rate_limits`, `revocation_pending`).
- `mcp-service/package.json` — build con esbuild a `worker.bundle.mjs`.
- `worker.mjs` (raíz) — implementación heredada de 3 herramientas.
- `drizzle/0000_blogger_oauth.sql` — esquema de la implementación heredada (`oauth_attempts`, `blogger_connections`).
- `blogger-mcp-theme-installed.xml` — export del tema del blog; `pages/*.html` y `blogger-mcp-public-pages.md` — copia inglesa para la ficha de la app.
- `Makefile` — objetivos `all`, `check`, `clean` para la implementación heredada.
- `INSTALL`, `README.md`, `NEWS`, `AUTHORS`, `COPYING`, `LICENSE`.

No hay tests automatizados. `mcp-service` sí tiene dependencias npm; la raíz no.

## Cómo ejecutar / validar

- Sintaxis: `node --check mcp-service/worker.mjs && node --check mcp-service/blogger.mjs`.
- Build del servicio: `cd mcp-service && npm ci && npm run build` (genera `worker.bundle.mjs`).
- Heredada: `make check` y `make` (copia `worker.mjs` a `dist/server/index.js`).
- Despliegue: `worker.bundle.mjs` como módulo ES con el flag `global_fetch_strictly_public`; binding `OAUTH_KV` y base D1 `DB`.
- Verificación funcional sin navegador: importar `blogger.mjs` con un `fetch` simulado y comprobar rutas, validaciones y formas de respuesta.

## Entorno requerido

- `BLOGGER_ORIGIN` — origen HTTPS sin barra final; debe coincidir con el origen canónico de `mcp-service/worker.mjs` (los metadatos RFC 9728 son estáticos). `/healthz` expone `origin: ok|mismatch`.
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` — cliente OAuth web.
- `BLOGGER_TOKEN_KEY` — 32 bytes en hexadecimal (`/^[a-f0-9]{64}$/`).
- `ENABLE_GOOGLE_OAUTH=true` para activar el flujo.
- Bindings: `DB` (D1) y `OAUTH_KV` (KV).

Registrar `https://mcp.tecnobyte.es/oauth/google/callback` en Google Cloud y habilitar la Blogger API. Scope `https://www.googleapis.com/auth/blogger`.

## Arquitectura (mcp-service)

- `configured(env)` — valida la configuración; `enabled(env)` en `worker.mjs` añade `ENABLE_GOOGLE_OAUTH` y la coincidencia de origen.
- `encryptionKey` / `seal` / `unseal` — AES-GCM con el `sub` de Google como additionalData.
- `googleToken` — intercambio y renovación contra `oauth2.googleapis.com`.
- `callTool(params, env, user)` — validación, renovación del token y llamadas a la API de Blogger.
- `handleMcp(request, env, user)` — JSON-RPC 2.0 (`initialize`, `tools/list`, `tools/call`, `ping`, `server/discover`), límite de 20 llamadas/minuto por usuario.
- `disconnect` — marca `revocation_pending`, revoca en Google y borra la fila; si falla, la conexión queda pausada y reintentable.

Rutas: `/mcp` (API), `/authorize` (consentimiento), `/oauth/google/callback`, `/healthz`, `/`.

## Convenciones

- Código en español (mensajes y nombres de herramientas).
- Validación estricta de IDs numéricos (`/^\d{1,30}$/`).
- Límites: título ≤ 200, contenido ≤ 30000.
- Timeouts de red: 10 s.
- El contenido se escapa HTML y los saltos de línea se convierten a `<br>`.
- Toda mutación exige `confirmar: true`; `crear_borrador` incluido.
- Las tres listas aceptan y devuelven `token_pagina` cuando hay más resultados.
- `estado` se normaliza a `publicado`, `borrador` o `programado` en crear y editar.
- Un 401 de Blogger se traduce a un mensaje de reconexión.

## Notas para agentes

- No hay suite de tests; valida con `node --check` y, si tocas `callTool`, con un `fetch` simulado.
- La implementación desplegada es `mcp-service/`; no dupliques lógica nueva en `worker.mjs` raíz.
- Antes de modificar, revisa el esquema D1 en `mcp-service/migrations/` (servicio) o `drizzle/` (heredada).
- El tema del blog y las páginas públicas deben mantener el mismo texto; el tema añade las versiones en español.