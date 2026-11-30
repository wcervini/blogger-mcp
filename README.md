# Blogger MCP

A Model Context Protocol (MCP) server for listing Blogger blogs and pages and saving posts as drafts from ChatGPT. Each user connects their Google account and grants Blogger access. The server encrypts refresh tokens and associates them with the user's hosting identity.

See [INSTALL](INSTALL) for deployment, [NEWS](NEWS) for release notes, and [Public pages](blogger-mcp-public-pages.md) for the website, support, privacy policy, and terms. The project is licensed under [MIT](LICENSE).

The current Cloudflare deployment is in [mcp-service](mcp-service/README.md). It includes page and post editing, account disconnection, and the bilingual OAuth consent screen.

## Español

Servidor MCP para consultar blogs y páginas de Blogger y guardar entradas como
borradores desde ChatGPT. Cada usuario vincula su cuenta de Google y concede el
permiso de escritura de Blogger. El servidor guarda el token de renovación
cifrado y asociado a la identidad que proporciona el alojamiento.

Lee [INSTALL](INSTALL) para desplegar una instancia y [NEWS](NEWS) para conocer
el estado de la versión. El código se distribuye bajo la licencia MIT. Consulta
[COPYING](COPYING).

El despliegue actual de Cloudflare está en [mcp-service](mcp-service/README.md) e incluye edición de contenido, desconexión de cuenta y consentimiento OAuth bilingüe.
