# AGENTS.md — Blogger MCP

## Qué es este repositorio

Servidor MCP (Model Context Protocol) para consultar blogs y páginas de Blogger y guardar entradas como borradores desde ChatGPT. Escrito en JavaScript puro para Cloudflare Workers (Node.js 22+). Cada usuario vincula su cuenta de Google con OAuth 2.0 + PKCE; el servidor guarda el token de renovación cifrado (AES-GCM) asociado a la identidad que proporciona el alojamiento (`oai-authenticated-user-id`).

Distribuido bajo licencia MIT. Autor: Walter Cervini Colli. Versión actual: 0.1.0.

## Alcance funcional

Plugin para ChatGPT (web o desktop) que permite a ChatGPT conectarse a una cuenta de Blogger para:

- Listar los blogs de la cuenta conectada.
- Listar las páginas de un blog.
- Guardar una entrada como borrador (si el usuario concedió permiso de escritura y su rol en el blog lo permite).

La escritura se limita a crear borradores. Publicar entradas, editar páginas existentes y cambiar el tema quedan fuera de esta versión.

Estado actual: el complemento está desplegado en privado. La escritura se probó con datos simulados. Falta configurar el cliente OAuth de Google y verificar desde ChatGPT que el borrador aparece en un blog real.

## Estructura del proyecto

- `worker.mjs` — único archivo de código fuente (220 líneas). Exporta un objeto con `fetch(request, env)`.
- `drizzle/0000_blogger_oauth.sql` — migración SQL para la base D1 (`oauth_attempts`, `blogger_connections`).
- `drizzle/meta/_journal.json` — journal de Drizzle (dialecto SQLite).
- `Makefile` — objetivos `all`, `check`, `clean`. `all` copia `worker.mjs` a `dist/server/index.js`.
- `INSTALL`, `README.md`, `NEWS`, `AUTHORS`, `COPYING`, `LICENSE`.

No hay tests automatizados ni dependencias npm.

## Cómo ejecutar / validar

- Comprobación de sintaxis: `make check` (equivale a `node --check worker.mjs`).
- Generar artefacto: `make` (crea `dist/server/index.js`).
- Limpiar: `make clean`.

El servidor se despliega sirviendo `dist/server/index.js` y registrando `/mcp` como endpoint en el cliente compatible.

## Entorno requerido

Variables de entorno de producción:

- `BLOGGER_ORIGIN` — origen HTTPS del servidor, sin barra final (validado por `configured`).
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` — cliente OAuth web.
- `BLOGGER_TOKEN_KEY` — clave aleatoria de 32 bytes en hexadecimal (`/^[a-f0-9]{64}$/`).
- Binding D1: `env.DB`.

Habilitar Blogger API en Google Cloud y registrar `BLOGGER_ORIGIN/google-callback` como URI de redirección. Consentimiento para `https://www.googleapis.com/auth/blogger`.

## Arquitectura (worker.mjs)

Funciones principales:

- `configured(env)` — valida que la configuración esté completa.
- `encryptionKey` / `seal` / `unseal` — cifrado AES-GCM del refresh token, con `user` como additionalData.
- `beginConnection` / `finishConnection` — flujo OAuth 2.0 con PKCE (state + verifier, expiración 10 min).
- `googleToken` — intercambio/refresh de tokens contra `oauth2.googleapis.com`.
- `callTool(params, env, user)` — ejecuta las herramientas MCP: `listar_blogs`, `listar_paginas`, `crear_borrador`.
- `handleMcp(request, env, user)` — endpoint JSON-RPC 2.0 (`server/discover`, `tools/list`, `tools/call`).
- `page(env, user, status)` — página HTML de conexión/desconexión.

Rutas HTTP: `/mcp` (POST), `/`, `/connect`, `/disconnect`, `/google-callback`.

## Convenciones

- Código en español (mensajes y nombres de herramientas).
- Sin dependencias externas; solo APIs de Web Platform (Fetch, Crypto, D1).
- Validación estricta de `blog_id` (`/^\d{1,30}$/`).
- Límites de borrador: título ≤ 200, contenido ≤ 30000.
- Timeouts de red: 10 s.
- El contenido del borrador se escapa HTML y los saltos de línea se convierten a `<br>`.

## Notas para agentes

- No hay suite de tests; validar con `make check`.
- El código se copia literalmente a `dist/`, no hay bundling.
- Mantener la única fuente en `worker.mjs`; no duplicar lógica.
- Antes de modificar, revisar el esquema D1 en `drizzle/` y aplicar la migración si cambian tablas.
