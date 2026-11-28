# Blogger MCP

Connect your Google account to manage Blogger drafts from ChatGPT. Blogger MCP is free to use and has no in-plugin purchases.

## What you can do

- List the blogs linked to your Google account.
- List the pages of a Blogger blog.
- Save a new post as a draft in a blog where you have write access.

## Connect your account

1. Open [Blogger MCP](https://tecnobyte-conector-blogger.alpinemotor17.chatgpt.site/).
2. Select **Connect with Google** and choose the account you use for Blogger.
3. Review Google's requested Blogger permission and authorize it.
4. Return to ChatGPT and ask “List my Blogger blogs” or “Save this text as a draft in my blog.”

Blogger MCP is currently in private testing. Walter Cervini Colli develops and maintains the plugin.

---

# Support

## I cannot connect my Google account

Open the [Blogger MCP connection page](https://tecnobyte-conector-blogger.alpinemotor17.chatgpt.site/) and select the Google account that has access to your blog. During private testing, the Google account must be registered as a test user.

## I cannot save a draft

Check that the selected account has permission to write to the blog. If a request times out, check your Blogger drafts before trying again to avoid creating a duplicate.

## Disconnect or change accounts

Open the connection page and select **Disconnect account** or **Change Google account**. You can also revoke the app's access from [Google Account connections](https://myaccount.google.com/connections).

## Report a problem

Use the [Blogger MCP GitHub repository](https://github.com/wcervini/blogger-mcp) to report a general issue. Include the action you tried and the error message. Keep passwords, OAuth credentials, tokens and private blog content out of public issues.

---

# Privacy Policy

Walter Cervini Colli operates Blogger MCP. This policy describes how the plugin handles data when you connect a Blogger account and use its tools.

## Account connection

Google asks you to grant Blogger access. The plugin uses Google's authorization code to obtain an access token and a refresh token. It stores the refresh token encrypted and associates it with your account identifier from the hosting platform. The plugin uses it to obtain access tokens for requests to Blogger.

## Blog information and drafts

When you request a list of blogs or pages, the plugin retrieves the relevant identifiers, names or titles, and links from Blogger and returns them to ChatGPT. When you request a draft, the plugin sends the chosen blog identifier, title and draft content to Blogger. Blogger stores the draft in the selected blog. ChatGPT and Google handle data through their respective services.

## Disconnecting and revoking access

The plugin keeps the encrypted refresh token while your account is linked. Selecting **Disconnect account** removes the stored connection and any pending authorization requests for your account. You can separately revoke the permission through [Google Account connections](https://myaccount.google.com/connections). Drafts already saved remain in your Blogger account and can be managed in Blogger.


---

# Terms of Service

Blogger MCP is a free plugin maintained by Walter Cervini Colli. It helps you list Blogger blogs and pages and create draft posts through ChatGPT.

## Using the plugin

Use Blogger MCP only with accounts and blogs you are authorized to access. You are responsible for the content you ask the plugin to save and for complying with the rules that apply to it. Google and OpenAI provide their services under their own terms.

## Drafts

The plugin saves new posts as drafts. Review the destination blog and the draft in Blogger before publishing it. If ChatGPT does not confirm a write, check Blogger before submitting the same request again.

## Disconnecting

You can stop using Blogger MCP at any time. Use the connection page to disconnect the account and Google Account settings to revoke the permission.

---

## Español

### Blogger MCP

Conecta tu cuenta de Google para consultar tus blogs y páginas de Blogger y guardar entradas como borradores desde ChatGPT. El complemento es gratuito y está en pruebas privadas. Lo mantiene Walter Cervini Colli.

### Soporte

Abre la [página de conexión](https://tecnobyte-conector-blogger.alpinemotor17.chatgpt.site/), pulsa **Conectar con Google** y elige la cuenta que tiene acceso a tu blog. Durante las pruebas, la cuenta debe estar registrada como usuaria de prueba. Para crear borradores necesita permiso de escritura en ese blog. Si una solicitud agota el tiempo de espera, comprueba tus borradores antes de reintentar. Puedes comunicar incidencias generales en [GitHub](https://github.com/wcervini/blogger-mcp/issues) sin compartir credenciales ni contenido privado.

### Privacidad

El complemento almacena el token de renovación cifrado y asociado al identificador de tu cuenta en el alojamiento. Usa ese token para obtener acceso a Blogger. Las consultas devuelven a ChatGPT los identificadores, nombres o títulos y enlaces. Al crear un borrador, el complemento envía a Blogger el identificador del blog, el título y el contenido. Al desvincular la cuenta se elimina la conexión almacenada y las solicitudes de autorización pendientes. También puedes revocar el permiso en tu [cuenta de Google](https://myaccount.google.com/connections). Los borradores ya creados permanecen en Blogger.

### Términos de uso

Usa el complemento únicamente con cuentas y blogs a los que tengas acceso autorizado. Eres responsable del contenido que solicites guardar. Revisa el blog de destino y el borrador antes de publicarlo. Google y OpenAI prestan sus servicios conforme a sus propias condiciones. Puedes dejar de utilizar el complemento y desvincular tu cuenta en cualquier momento.
