# Blogger MCP

Connect your Google account to read and edit your Blogger content from your MCP client. Blogger MCP is free to use and has no in-plugin purchases.

## What you can do

- List the blogs linked to your Google account.
- List the pages and posts of a blog.
- Read the title and HTML content of a page or post.
- Save a new post as a draft.
- Create a page.
- Edit an existing page or post, appending text or replacing the content.
- Disconnect the account and revoke the stored token.

## Connect your account

1. Add the MCP server `https://mcp.tecnobyte.es/mcp` as a connector in your MCP client.
2. Your client opens the Blogger MCP consent page. Review it and select **Continue with Google**.
3. Choose the Google account you use for Blogger and approve the Blogger permission.
4. Return to the client and ask “List my Blogger blogs” or “Save this text as a draft in my blog.”

The plugin asks for confirmation before creating or editing content, because a new page can be public immediately.

Blogger MCP is currently in private testing. Walter Cervini Colli develops and maintains the plugin.

---

# Support

## I cannot connect my Google account

Start the connection from your MCP client: add the server `https://mcp.tecnobyte.es/mcp` and approve the consent page that the client opens. Opening the server address directly in a browser does not connect an account. During private testing, the Google account must be registered as a test user.

## I cannot save a draft

Check that the selected account has permission to write to the blog. If a request times out, check your Blogger drafts before trying again to avoid creating a duplicate.

## What changes can the plugin make?

It can create a page, save a draft and edit a page or post by appending text or replacing its content. It asks for confirmation first, and a new page can be public immediately. Review the blog after every change.

## Disconnect or change accounts

Ask your assistant to disconnect the account; the disconnect tool revokes the token at Google and removes the stored connection. You can also revoke the app's access from [Google Account connections](https://myaccount.google.com/connections). To use another Google account, disconnect and connect again, then choose the other account.

## Report a problem

Use the [Blogger MCP GitHub repository](https://github.com/wcervini/blogger-mcp) to report a general issue. Include the action you tried and the error message. Keep passwords, OAuth credentials, tokens and private blog content out of public issues.

---

# Privacy Policy

Walter Cervini Colli operates Blogger MCP. This policy describes how the plugin handles data when you connect a Blogger account and use its tools.

## Account connection

Google asks you to grant Blogger access. The plugin uses Google's authorization code to obtain an access token and a refresh token. It stores the refresh token encrypted, associates it with your Google account identifier, and records the account email so you can tell which account is connected. The plugin uses the token to obtain access tokens for requests to Blogger.

## Blog information and content

When you ask for a list of blogs, pages or posts, the plugin retrieves their identifiers, names or titles, links and status from Blogger and returns them to your client. When you read a page or post, it returns the stored title and HTML content. When you create or edit content, it sends the blog identifier, the title and the content you approved to Blogger. Blogger stores the result in the selected blog. Your MCP client and Google handle data through their respective services.

## Disconnecting and revoking access

The plugin keeps the encrypted refresh token while your account is linked. Using the disconnect tool removes the stored connection and any pending authorization requests for your account, and revokes the token at Google. You can separately revoke the permission through [Google Account connections](https://myaccount.google.com/connections). Drafts and pages already created remain in your Blogger account and can be managed there.


---

# Terms of Service

Blogger MCP is a free plugin maintained by Walter Cervini Colli. It helps you list, read, create and edit Blogger pages and posts through your MCP client.

## Using the plugin

Use Blogger MCP only with accounts and blogs you are authorized to access. You are responsible for the content you ask the plugin to save or change and for complying with the rules that apply to it. Google and OpenAI provide their services under their own terms.

## Changes to your blog

The plugin can create pages and drafts and edit existing pages and posts. Creating a page can publish it immediately. The plugin asks for confirmation before creating or editing content; review the result in Blogger after every change. If your client does not confirm a write, check Blogger before repeating the request.

## Disconnecting

You can stop using Blogger MCP at any time. Use the disconnect tool in your MCP client to disconnect the account, or revoke the permission in Google Account settings.

---

## Español

### Blogger MCP

Conecta tu cuenta de Google para leer y editar tu contenido de Blogger desde tu cliente MCP: listar blogs, páginas y entradas; leer contenido; crear páginas; guardar borradores y editar páginas y entradas existentes. El complemento es gratuito y está en pruebas privadas. Lo mantiene Walter Cervini Colli.

### Soporte

Añade el servidor MCP `https://mcp.tecnobyte.es/mcp` como conector en tu cliente MCP y aprueba la página de consentimiento que abre el cliente. Durante las pruebas, la cuenta de Google debe estar registrada como usuaria de prueba. Para crear o editar contenido necesita permiso de escritura en ese blog. Puede crear una página, guardar un borrador y editar una página o entrada; pide confirmación antes y una página nueva puede quedar pública de inmediato. Si una solicitud agota el tiempo de espera, comprueba tus borradores antes de reintentar. Puedes comunicar incidencias generales en [GitHub](https://github.com/wcervini/blogger-mcp/issues) sin compartir credenciales ni contenido privado.

### Privacidad

El complemento almacena el token de renovación cifrado y asociado al identificador de tu cuenta de Google, junto con el correo de esa cuenta para indicar cuál está conectada. Usa ese token para obtener acceso a Blogger. Las consultas devuelven a tu cliente los identificadores, nombres o títulos, enlaces y estado. Al leer una página o entrada devuelve el título y el contenido HTML guardados. Al crear o editar contenido, envía a Blogger el identificador del blog, el título y el contenido aprobado. Al desvincular la cuenta se elimina la conexión almacenada, se revoca el token en Google y se descartan las solicitudes de autorización pendientes. También puedes revocar el permiso en tu [cuenta de Google](https://myaccount.google.com/connections). Los borradores y las páginas ya creados permanecen en Blogger.

### Términos de uso

Usa el complemento únicamente con cuentas y blogs a los que tengas acceso autorizado. Eres responsable del contenido que solicites guardar o modificar. Crear una página puede publicarla de inmediato; revisa el resultado en Blogger después de cada cambio. Google y OpenAI prestan sus servicios conforme a sus propias condiciones. Puedes dejar de utilizar el complemento y desvincular tu cuenta en cualquier momento.
