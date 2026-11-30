# Blogger MCP

A Model Context Protocol (MCP) server for reading and editing Blogger content from an MCP client. Each user connects their Google account with OAuth 2.0 and PKCE; the server stores the refresh token encrypted (AES-GCM).

The implementation lives in [mcp-service](mcp-service/README.md) and deploys to Cloudflare Workers. It lists blogs, pages and posts, reads content, saves drafts, creates pages, edits pages and posts, and disconnects the account.

See [INSTALL](INSTALL) for deployment, [NEWS](NEWS) for release notes, and [Public pages](blogger-mcp-public-pages.md) for the website, support, privacy policy, and terms. The project is licensed under [MIT](LICENSE).

## Español

Servidor MCP para leer y editar contenido de Blogger desde un cliente MCP. Cada
usuario vincula su cuenta de Google con OAuth 2.0 y PKCE; el servidor guarda el
token de renovación cifrado (AES-GCM).

La implementación está en [mcp-service](mcp-service/README.md) y se despliega en
Cloudflare Workers. Lista blogs, páginas y entradas, lee contenido, guarda
borradores, crea páginas, edita páginas y entradas y desconecta la cuenta.

Lee [INSTALL](INSTALL) para desplegar y [NEWS](NEWS) para conocer el estado de
la versión. El código se distribuye bajo la licencia MIT. Consulta [COPYING](COPYING).