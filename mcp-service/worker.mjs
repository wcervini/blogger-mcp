import { OAuthProvider, authorizationErrorRedirect, AuthorizationError, CimdFetchError } from "@cloudflare/workers-oauth-provider";
import { configured, googleToken, handleMcp, seal } from "./blogger.mjs";

// Canonical origin. RFC 9728 metadata is static, so this constant and the
// BLOGGER_ORIGIN variable must match; readiness stays off until they do.
const origin = "https://mcp.tecnobyte.es";
const callback = env => env.BLOGGER_ORIGIN + "/oauth/google/callback";
const enabled = env => configured(env) && env.ENABLE_GOOGLE_OAUTH === "true" && env.BLOGGER_ORIGIN === origin;
const bloggerScope = "https://www.googleapis.com/auth/blogger";
const accessScope = "blogger:manage";
const escape = value => String(value).replace(/[&<>"']/g, char => "&#" + char.charCodeAt(0) + ";");

function redirect(headers, location, status = 302) {
  headers.set("Location", location);
  headers.set("Cache-Control", "no-store");
  headers.set("Referrer-Policy", "no-referrer");
  return new Response(null, {status, headers});
}

const defaultHandler = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const ready = enabled(env);
    if (url.pathname === "/healthz" && request.method === "GET") {
      return Response.json({
        status: "ok",
        googleOAuth: ready ? "enabled" : "pending",
        origin: env.BLOGGER_ORIGIN === origin ? "ok" : "mismatch"
      });
    }
    if (url.pathname === "/" && request.method === "GET") {
      return new Response("Blogger MCP · " + (ready ? "Connect from your MCP client." : "Google OAuth setup pending."), {
        headers: {"Content-Type": "text/plain; charset=utf-8"}
      });
    }
    if (!["/authorize", "/oauth/google/callback"].includes(url.pathname)) return new Response(null, {status: 404});
    if (!ready) return new Response("Google OAuth setup pending.", {status: 503});
    const oauth = env.OAUTH_PROVIDER;
    try {
      if (url.pathname === "/authorize" && request.method === "GET") {
        const pending = await oauth.parseAuthRequest(request);
        const client = await oauth.describeConsent(pending);
        const consent = await oauth.beginConsent(pending);
        consent.headers.set("Content-Type", "text/html; charset=utf-8");
        consent.headers.set("Vary", "Accept-Language");
        const nonce = crypto.randomUUID();
        consent.headers.set("Content-Security-Policy", `default-src 'none'; style-src 'nonce-${nonce}'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'; base-uri 'none'`);
        const es = /^es(?:[-;,]|$)/i.test(request.headers.get("Accept-Language") ?? "");
        const t = (en, spanish) => es ? spanish : en;
        const issuer = client.clientDomain
          ? `${t("Verified client domain", "Dominio verificado del cliente")} <strong>${escape(client.clientDomain)}</strong>`
          : t("The client supplied its own name.", "El nombre lo proporciona el propio cliente.");
        return new Response(`<!doctype html>
<html lang="${es ? "es" : "en"}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t("Connect Blogger", "Conectar Blogger")}</title>
<style nonce="${nonce}">
:root{color-scheme:light dark;--bg:#f8f5f0;--card:#fff;--text:#241d19;--muted:#64564e;--line:#e5dcd4;--accent:#a6380b}
@media(prefers-color-scheme:dark){:root{--bg:#181410;--card:#241e19;--text:#fff6ee;--muted:#d7c6b9;--line:#514239;--accent:#ff9e65}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:var(--bg);color:var(--text);font:16px/1.55 system-ui,sans-serif}
main{width:min(100%,530px);padding:clamp(24px,6vw,44px);background:var(--card);border:1px solid var(--line);border-radius:24px;box-shadow:0 20px 60px #2c180d18;overflow-wrap:anywhere}
.brand{color:var(--accent);font-weight:750}h1{font-size:clamp(28px,6vw,40px);line-height:1.12;letter-spacing:-.035em;margin:.4em 0}
p,li{color:var(--muted)}ul{padding-inline-start:1.25em}li+li{margin-top:6px}
.identity{border-block:1px solid var(--line);padding:14px 0;font-size:.9em}
form{display:flex;flex-wrap:wrap;gap:10px;margin-top:24px}
button{font:inherit;font-weight:650;border:1px solid var(--line);border-radius:12px;padding:11px 16px;cursor:pointer;background:var(--card);color:var(--text)}
.primary{background:#a6380b;color:white;border-color:#a6380b}
button:focus-visible,a:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
footer{margin-top:18px;font-size:.875em}a{color:var(--accent)}
</style>
<main>
<div class="brand">Blogger MCP · TecnoByte</div>
<h1>${t("Connect Blogger", "Conecta Blogger")}</h1>
<p><strong>${escape(client.clientName)}</strong> ${t("is requesting access to your Blogger account.", "solicita acceso a tu cuenta de Blogger.")}</p>
<ul>
<li>${t("List your blogs and read their pages and posts.", "Listar tus blogs y leer sus páginas y entradas.")}</li>
<li>${t("Create and edit pages, edit posts, and save new posts as drafts.", "Crear y editar páginas, editar entradas y guardar entradas nuevas como borradores.")}</li>
</ul>
<p>${t("Next, choose the Google account you use for Blogger and review the permissions Google requests.", "A continuación, elige la cuenta de Google que usas en Blogger y revisa los permisos que solicita Google.")}</p>
<div class="identity">${issuer}<br>${t("Authorization returns to", "La autorización vuelve a")} <strong>${escape(client.redirectHost)}</strong>.
${client.redirectIsLoopback ? `<p>${t("Only continue if you started this connection in a local app.", "Continúa solo si iniciaste esta conexión en una aplicación local.")}</p>` : ""}</div>
<form method="post" action="/authorize"><input type="hidden" name="handle" value="${escape(consent.handle)}">
<button class="primary" name="decision" value="approve">${t("Continue with Google", "Continuar con Google")}</button>
<button name="decision" value="deny">${t("Deny", "Rechazar")}</button></form>
<footer><a href="https://blogger.tecnobyte.es/p/privacy-policy.html" target="_blank" rel="noopener noreferrer">${t("Privacy policy", "Política de privacidad")}</a></footer>
</main>
</html>`, {headers: consent.headers});
      }
      if (url.pathname === "/authorize" && request.method === "POST") {
        const form = await request.formData();
        const handle = String(form.get("handle") ?? "");
        if (form.get("decision") !== "approve") {
          const denied = await oauth.denyConsent(request, handle);
          return new Response(null, {status: 302, headers: denied.headers});
        }
        const approved = await oauth.approveConsent(request, handle, {scope: [accessScope]});
        const verifier = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
        const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
        const challenge = btoa(String.fromCharCode(...hash)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
        const pending = await oauth.beginUpstream(approved.request, {data: {verifier}, headers: approved.headers});
        const google = new URL("https://accounts.google.com/o/oauth2/v2/auth");
        google.search = new URLSearchParams({
          client_id: env.GOOGLE_CLIENT_ID, redirect_uri: callback(env), response_type: "code",
          scope: "openid email " + bloggerScope, access_type: "offline", prompt: "consent select_account",
          state: pending.state, code_challenge: challenge, code_challenge_method: "S256"
        });
        return redirect(pending.headers, google, 303);
      }
      if (url.pathname === "/oauth/google/callback" && request.method === "GET") {
        const pending = await oauth.finishUpstream(request);
        const code = url.searchParams.get("code");
        if (!code || url.searchParams.has("error")) {
          return redirect(pending.headers, authorizationErrorRedirect(pending.request, "access_denied"));
        }
        const token = await googleToken(env, {code, code_verifier: pending.data.verifier, redirect_uri: callback(env), grant_type: "authorization_code"});
        if (!token.refresh_token || !token.scope?.split(/\s+/).includes(bloggerScope)) {
          return redirect(pending.headers, authorizationErrorRedirect(pending.request, "access_denied"));
        }
        const profile = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
          headers: {Authorization: "Bearer " + token.access_token}, signal: AbortSignal.timeout(10000)
        });
        if (!profile.ok) throw new Error("Google identity lookup failed.");
        const {sub, email, email_verified} = await profile.json();
        if (typeof sub !== "string" || !sub || !email_verified || typeof email !== "string") throw new Error("Invalid Google identity.");
        const encrypted = await seal(env, sub, token.refresh_token);
        const saved = await env.DB.prepare(
          "INSERT INTO blogger_connections (user_id, encrypted_token, email, scope) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET encrypted_token = excluded.encrypted_token, email = excluded.email, scope = excluded.scope WHERE blogger_connections.revocation_pending = 0"
        ).bind(sub, encrypted, email, token.scope).run();
        if (saved.meta.changes === 0) {
          return redirect(pending.headers, authorizationErrorRedirect(pending.request, "temporarily_unavailable"));
        }
        const result = await oauth.completeAuthorization({request: pending.request, userId: sub, metadata: {}, scope: pending.request.scope, props: {userId: sub}});
        return redirect(pending.headers, result.redirectTo);
      }
      return new Response(null, {status: 405});
    } catch (error) {
      if (error instanceof AuthorizationError && error.redirectTo) return Response.redirect(error.redirectTo, 302);
      if (error instanceof AuthorizationError || error instanceof CimdFetchError) return new Response("Start the authorization again from your MCP client.", {status: 400});
      console.error("Authorization failed", {type: error?.name});
      return new Response("Authorization could not be completed.", {status: 502});
    }
  }
};

export default new OAuthProvider({
  apiRoute: "/mcp",
  apiHandler: {
    async fetch(request, env, ctx) {
      if (!ctx.props?.userId || !ctx.auth?.scope?.includes(accessScope)) return new Response(null, {status: 403});
      if (!enabled(env)) return new Response(null, {status: 503});
      return handleMcp(request, env, ctx.props.userId);
    }
  },
  defaultHandler,
  authorizeEndpoint: "/authorize",
  tokenEndpoint: "/oauth/token",
  scopesSupported: [accessScope],
  resourceMetadata: {resource: origin + "/mcp", authorization_servers: [origin]},
  requiredScopes: [accessScope],
  clientIdMetadataDocumentEnabled: true
});
