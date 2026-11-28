const scope = "https://www.googleapis.com/auth/blogger";
const encoder = new TextEncoder();
const blogId = { type: "string", pattern: "^[0-9]{1,30}$" };

const tools = [
  {
    name: "listar_blogs",
    description: "Lista los blogs de la cuenta de Google que tú has conectado.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true }
  },
  {
    name: "listar_paginas",
    description: "Lista títulos y enlaces de páginas de uno de tus blogs.",
    inputSchema: { type: "object", properties: { blog_id: blogId }, required: ["blog_id"], additionalProperties: false },
    annotations: { readOnlyHint: true }
  },
  {
    name: "crear_borrador",
    description: "Guarda una entrada como borrador en el blog indicado. Pide autorización explícita para crear el borrador.",
    inputSchema: {
      type: "object",
      properties: { blog_id: blogId, titulo: { type: "string", maxLength: 200 }, contenido: { type: "string", maxLength: 30000 } },
      required: ["blog_id", "titulo", "contenido"], additionalProperties: false
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }
  }
];

function missingConfiguration(env) {
  return [
    ["BLOGGER_ORIGIN", /^https:\/\/[^/]+$/.test(env.BLOGGER_ORIGIN ?? "")],
    ["DB", env.DB],
    ["GOOGLE_CLIENT_ID", env.GOOGLE_CLIENT_ID],
    ["GOOGLE_CLIENT_SECRET", env.GOOGLE_CLIENT_SECRET],
    ["BLOGGER_TOKEN_KEY", /^[a-f0-9]{64}$/i.test(env.BLOGGER_TOKEN_KEY?.trim() ?? "")]
  ].filter(([, valid]) => !valid).map(([key]) => key);
}

function configured(env) {
  return missingConfiguration(env).length === 0;
}

function randomHex(size) {
  return [...crypto.getRandomValues(new Uint8Array(size))].map(n => n.toString(16).padStart(2, "0")).join("");
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

async function encryptionKey(env) {
  const bytes = Uint8Array.from(env.BLOGGER_TOKEN_KEY.trim().match(/../g), hex => parseInt(hex, 16));
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function seal(env, user, token) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(user) },
    await encryptionKey(env), encoder.encode(token));
  return JSON.stringify([btoa(String.fromCharCode(...iv)), btoa(String.fromCharCode(...new Uint8Array(encrypted)))]);
}

async function unseal(env, user, stored) {
  const [iv, encrypted] = JSON.parse(stored).map(s => Uint8Array.from(atob(s), c => c.charCodeAt(0)));
  const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(user) },
    await encryptionKey(env), encrypted);
  return new TextDecoder().decode(plaintext);
}

async function googleToken(env, fields) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...fields }),
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error("Google rechazó la autorización. Vuelve a conectar tu cuenta.");
  const result = await response.json();
  if (typeof result.access_token !== "string") throw new Error("Google no devolvió un token de acceso.");
  return result;
}

function redirect(location) {
  return new Response(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}

async function beginConnection(env, user) {
  const state = randomHex(32);
  const verifier = randomHex(32);
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(verifier))));
  await env.DB.batch([
    env.DB.prepare("DELETE FROM oauth_attempts WHERE expires_at < ? OR user_id = ?").bind(Date.now(), user),
    env.DB.prepare("INSERT INTO oauth_attempts VALUES (?, ?, ?, ?)").bind(state, user, verifier, Date.now() + 600000)
  ]);
  const query = new URLSearchParams({
    response_type: "code", client_id: env.GOOGLE_CLIENT_ID, redirect_uri: env.BLOGGER_ORIGIN + "/google-callback",
    scope, access_type: "offline", prompt: "consent select_account", state,
    code_challenge: challenge, code_challenge_method: "S256"
  });
  return redirect("https://accounts.google.com/o/oauth2/v2/auth?" + query);
}

async function finishConnection(env, user, query) {
  const pending = await env.DB.prepare(
    "DELETE FROM oauth_attempts WHERE state = ? AND user_id = ? AND expires_at >= ? RETURNING verifier"
  ).bind(query.get("state") ?? "", user, Date.now()).first();
  if (!pending || !query.get("code")) return redirect("/?estado=error");
  const token = await googleToken(env, {
    code: query.get("code"), redirect_uri: env.BLOGGER_ORIGIN + "/google-callback", code_verifier: pending.verifier, grant_type: "authorization_code"
  });
  if (!token.scope?.split(/\s+/).includes(scope) || !token.refresh_token) return redirect("/?estado=permiso");
  const encrypted = await seal(env, user, token.refresh_token);
  await env.DB.prepare(
    "INSERT INTO blogger_connections VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET encrypted_token = excluded.encrypted_token"
  ).bind(user, encrypted).run();
  return redirect("/");
}

function escaped(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

async function callTool(params, env, user) {
  const { name, arguments: args = {} } = params ?? {};
  if (!tools.some(tool => tool.name === name)) throw new Error("Herramienta desconocida.");
  const blog = args.blog_id;
  if (name !== "listar_blogs" && (typeof blog !== "string" || !/^\d{1,30}$/.test(blog))) {
    throw new Error("Introduce un ID de blog válido.");
  }
  const write = name === "crear_borrador";
  if (write && (typeof args.titulo !== "string" || !args.titulo.trim() || args.titulo.length > 200 ||
      typeof args.contenido !== "string" || !args.contenido.trim() || args.contenido.length > 30000)) {
    throw new Error("Indica un título y el contenido del borrador dentro de los límites indicados.");
  }
  const missing = missingConfiguration(env);
  if (missing.length) throw new Error("Configuración incompleta: " + missing.join(", "));
  const connection = await env.DB.prepare("SELECT encrypted_token FROM blogger_connections WHERE user_id = ?").bind(user).first();
  if (!connection) throw new Error("Conecta tu cuenta de Google y concede permiso de escritura en " + env.BLOGGER_ORIGIN);
  const token = await googleToken(env, {
    refresh_token: await unseal(env, user, connection.encrypted_token), grant_type: "refresh_token"
  });
  if (token.scope && !token.scope.split(/\s+/).includes(scope)) throw new Error("Google retiró el permiso de escritura. Vuelve a conectar la cuenta.");

  const paths = {
    listar_blogs: "users/self/blogs?fields=items(id,name,url)",
    listar_paginas: `blogs/${blog}/pages?maxResults=25&fetchBodies=false&fields=items(id,title,url),nextPageToken`,
    crear_borrador: `blogs/${blog}/posts?isDraft=true&fields=id,title,url,status`
  };
  const headers = { Authorization: `Bearer ${token.access_token}` };
  const options = { headers, signal: AbortSignal.timeout(10000) };
  if (write) {
    options.method = "POST";
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify({ title: args.titulo.trim(), content: escaped(args.contenido).replace(/\r?\n/g, "<br>") });
  }
  const result = await fetch("https://www.googleapis.com/blogger/v3/" + paths[name], options);
  if (result.status === 403) throw new Error("Google o Blogger denegó la operación. Revisa tu rol en ese blog y los permisos de la aplicación.");
  if (!result.ok) throw new Error(`Blogger devolvió HTTP ${result.status}.`);
  const data = await result.json();
  return write ? { id: data.id, titulo: data.title, estado: "borrador" } : { items: data.items ?? [], hay_mas: Boolean(data.nextPageToken) };
}

async function page(env, user, status) {
  const enabled = configured(env);
  const connected = enabled && await env.DB.prepare("SELECT 1 FROM blogger_connections WHERE user_id = ?").bind(user).first();
  const notice = status === "permiso" ? "<p>Google no concedió el permiso de escritura. Intenta conectar de nuevo.</p>" :
    status === "error" ? "<p>No se completó la autorización. Intenta conectar de nuevo.</p>" : "";
  const form = enabled ? `<form action="/connect" method="post"><button>${connected ? "Cambiar cuenta de Google" : "Conectar con Google"}</button></form>` : "";
  const disconnect = connected ? '<form action="/disconnect" method="post"><button>Desvincular cuenta</button></form>' : "";
  return new Response(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Blogger para TecnoByte</title><style>body{font:1.1rem system-ui,sans-serif;max-width:40rem;margin:12vh auto;padding:0 1.5rem;color:#17223b;background:#f5f8fd}button{font:inherit;padding:.6rem;margin:.25rem 0}</style><main><h1>Blogger para TecnoByte</h1><p>Consulta tus blogs y guarda entradas como borradores desde ChatGPT.</p><p>${enabled ? (connected ? "Permiso de escritura concedido por Google." : "Conecta tu cuenta de Google para continuar.") : "El administrador debe configurar el cliente OAuth de Google."}</p>${notice}${form}${disconnect}</main></html>`, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'", "Referrer-Policy": "same-origin" }
  });
}

async function handleMcp(request, env, user) {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  const message = await request.json().catch(() => null);
  const reply = body => Response.json({ jsonrpc: "2.0", id: message?.id ?? null, ...body }, {
    headers: { "Cache-Control": "no-store" }
  });
  if (!message || message.jsonrpc !== "2.0") return reply({ error: { code: -32600, message: "Solicitud inválida" } });
  switch (message.method) {
    case "server/discover":
      return reply({ result: { supportedVersions: ["2026-07-28"], capabilities: { tools: {} } } });
    case "tools/list":
      return reply({ result: { tools } });
    case "tools/call":
      if (!user) return new Response(null, { status: 401 });
      try {
        const result = await callTool(message.params, env, user);
        return reply({ result: { content: [{ type: "text", text: JSON.stringify(result) }] } });
      } catch (error) {
        const text = error instanceof TypeError || error.name === "TimeoutError"
          ? "No se confirmó la respuesta. Si pediste guardar un borrador, revisa Blogger antes de intentarlo de nuevo."
          : error.message;
        return reply({ result: { isError: true, content: [{ type: "text", text }] } });
      }
    default:
      return reply({ error: { code: -32601, message: "Método desconocido" } });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const user = request.headers.get("oai-authenticated-user-id");
    if (url.pathname === "/mcp") return handleMcp(request, env, user);
    if (!user) {
      return url.pathname === "/" ? redirect("/signin-with-chatgpt?returnTo=%2F") : new Response(null, { status: 401 });
    }
    if (url.pathname === "/" && request.method === "GET") return page(env, user, url.searchParams.get("estado"));
    if (configured(env)) {
      try {
        if (url.pathname === "/google-callback" && request.method === "GET") return await finishConnection(env, user, url.searchParams);
        if (request.method === "POST" && request.headers.get("Origin") === env.BLOGGER_ORIGIN) {
          if (url.pathname === "/connect") return await beginConnection(env, user);
          if (url.pathname === "/disconnect") {
            await env.DB.batch([
              env.DB.prepare("DELETE FROM blogger_connections WHERE user_id = ?").bind(user),
              env.DB.prepare("DELETE FROM oauth_attempts WHERE user_id = ?").bind(user)
            ]);
            return redirect("/");
          }
        }
      } catch {
        return redirect("/?estado=error");
      }
    }
    return new Response(null, { status: 404 });
  }
};
const scope = "https://www.googleapis.com/auth/blogger";
const encoder = new TextEncoder();
const blogId = { type: "string", pattern: "^[0-9]{1,30}$" };

const tools = [
  {
    name: "listar_blogs",
    description: "Lista los blogs de la cuenta de Google que tú has conectado.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true }
  },
  {
    name: "listar_paginas",
    description: "Lista títulos y enlaces de páginas de uno de tus blogs.",
    inputSchema: { type: "object", properties: { blog_id: blogId }, required: ["blog_id"], additionalProperties: false },
    annotations: { readOnlyHint: true }
  },
  {
    name: "crear_borrador",
    description: "Guarda una entrada como borrador en el blog indicado. Pide autorización explícita para crear el borrador.",
    inputSchema: {
      type: "object",
      properties: { blog_id: blogId, titulo: { type: "string", maxLength: 200 }, contenido: { type: "string", maxLength: 30000 } },
      required: ["blog_id", "titulo", "contenido"], additionalProperties: false
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }
  }
];

function configured(env) {
  return Boolean(/^https:\/\/[^/]+$/.test(env.BLOGGER_ORIGIN ?? "") && env.DB && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && /^[a-f0-9]{64}$/.test(env.BLOGGER_TOKEN_KEY ?? ""));
}

function randomHex(size) {
  return [...crypto.getRandomValues(new Uint8Array(size))].map(n => n.toString(16).padStart(2, "0")).join("");
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

async function encryptionKey(env) {
  const bytes = Uint8Array.from(env.BLOGGER_TOKEN_KEY.match(/../g), hex => parseInt(hex, 16));
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function seal(env, user, token) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(user) },
    await encryptionKey(env), encoder.encode(token));
  return JSON.stringify([btoa(String.fromCharCode(...iv)), btoa(String.fromCharCode(...new Uint8Array(encrypted)))]);
}

async function unseal(env, user, stored) {
  const [iv, encrypted] = JSON.parse(stored).map(s => Uint8Array.from(atob(s), c => c.charCodeAt(0)));
  const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(user) },
    await encryptionKey(env), encrypted);
  return new TextDecoder().decode(plaintext);
}

async function googleToken(env, fields) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...fields }),
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error("Google rechazó la autorización. Vuelve a conectar tu cuenta.");
  const result = await response.json();
  if (typeof result.access_token !== "string") throw new Error("Google no devolvió un token de acceso.");
  return result;
}

function redirect(location) {
  return new Response(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}

async function beginConnection(env, user) {
  const state = randomHex(32);
  const verifier = randomHex(32);
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(verifier))));
  await env.DB.batch([
    env.DB.prepare("DELETE FROM oauth_attempts WHERE expires_at < ? OR user_id = ?").bind(Date.now(), user),
    env.DB.prepare("INSERT INTO oauth_attempts VALUES (?, ?, ?, ?)").bind(state, user, verifier, Date.now() + 600000)
  ]);
  const query = new URLSearchParams({
    response_type: "code", client_id: env.GOOGLE_CLIENT_ID, redirect_uri: env.BLOGGER_ORIGIN + "/google-callback",
    scope, access_type: "offline", prompt: "consent select_account", state,
    code_challenge: challenge, code_challenge_method: "S256"
  });
  return redirect("https://accounts.google.com/o/oauth2/v2/auth?" + query);
}

async function finishConnection(env, user, query) {
  const pending = await env.DB.prepare(
    "DELETE FROM oauth_attempts WHERE state = ? AND user_id = ? AND expires_at >= ? RETURNING verifier"
  ).bind(query.get("state") ?? "", user, Date.now()).first();
  if (!pending || !query.get("code")) return redirect("/?estado=error");
  const token = await googleToken(env, {
    code: query.get("code"), redirect_uri: env.BLOGGER_ORIGIN + "/google-callback", code_verifier: pending.verifier, grant_type: "authorization_code"
  });
  if (!token.scope?.split(/\s+/).includes(scope) || !token.refresh_token) return redirect("/?estado=permiso");
  const encrypted = await seal(env, user, token.refresh_token);
  await env.DB.prepare(
    "INSERT INTO blogger_connections VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET encrypted_token = excluded.encrypted_token"
  ).bind(user, encrypted).run();
  return redirect("/");
}

function escaped(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

async function callTool(params, env, user) {
  const { name, arguments: args = {} } = params ?? {};
  if (!tools.some(tool => tool.name === name)) throw new Error("Herramienta desconocida.");
  const blog = args.blog_id;
  if (name !== "listar_blogs" && (typeof blog !== "string" || !/^\d{1,30}$/.test(blog))) {
    throw new Error("Introduce un ID de blog válido.");
  }
  const write = name === "crear_borrador";
  if (write && (typeof args.titulo !== "string" || !args.titulo.trim() || args.titulo.length > 200 ||
      typeof args.contenido !== "string" || !args.contenido.trim() || args.contenido.length > 30000)) {
    throw new Error("Indica un título y el contenido del borrador dentro de los límites indicados.");
  }
  if (!configured(env)) throw new Error("Falta configurar el cliente OAuth de Google para el complemento.");
  const connection = await env.DB.prepare("SELECT encrypted_token FROM blogger_connections WHERE user_id = ?").bind(user).first();
  if (!connection) throw new Error("Conecta tu cuenta de Google y concede permiso de escritura en " + env.BLOGGER_ORIGIN);
  const token = await googleToken(env, {
    refresh_token: await unseal(env, user, connection.encrypted_token), grant_type: "refresh_token"
  });
  if (token.scope && !token.scope.split(/\s+/).includes(scope)) throw new Error("Google retiró el permiso de escritura. Vuelve a conectar la cuenta.");

  const paths = {
    listar_blogs: "users/self/blogs?fields=items(id,name,url),nextPageToken",
    listar_paginas: `blogs/${blog}/pages?maxResults=25&fetchBodies=false&fields=items(id,title,url),nextPageToken`,
    crear_borrador: `blogs/${blog}/posts?isDraft=true&fields=id,title,url,status`
  };
  const headers = { Authorization: `Bearer ${token.access_token}` };
  const options = { headers, signal: AbortSignal.timeout(10000) };
  if (write) {
    options.method = "POST";
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify({ title: args.titulo.trim(), content: escaped(args.contenido).replace(/\r?\n/g, "<br>") });
  }
  const result = await fetch("https://www.googleapis.com/blogger/v3/" + paths[name], options);
  if (result.status === 403) throw new Error("Google o Blogger denegó la operación. Revisa tu rol en ese blog y los permisos de la aplicación.");
  if (!result.ok) throw new Error(`Blogger devolvió HTTP ${result.status}.`);
  const data = await result.json();
  return write ? { id: data.id, titulo: data.title, estado: "borrador" } : { items: data.items ?? [], hay_mas: Boolean(data.nextPageToken) };
}

async function page(env, user, status) {
  const enabled = configured(env);
  const connected = enabled && await env.DB.prepare("SELECT 1 FROM blogger_connections WHERE user_id = ?").bind(user).first();
  const notice = status === "permiso" ? "<p>Google no concedió el permiso de escritura. Intenta conectar de nuevo.</p>" :
    status === "error" ? "<p>No se completó la autorización. Intenta conectar de nuevo.</p>" : "";
  const form = enabled ? `<form action="/connect" method="post"><button>${connected ? "Cambiar cuenta de Google" : "Conectar con Google"}</button></form>` : "";
  const disconnect = connected ? '<form action="/disconnect" method="post"><button>Desvincular cuenta</button></form>' : "";
  return new Response(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Blogger para TecnoByte</title><style>body{font:1.1rem system-ui,sans-serif;max-width:40rem;margin:12vh auto;padding:0 1.5rem;color:#17223b;background:#f5f8fd}button{font:inherit;padding:.6rem;margin:.25rem 0}</style><main><h1>Blogger para TecnoByte</h1><p>Consulta tus blogs y guarda entradas como borradores desde ChatGPT.</p><p>${enabled ? (connected ? "Permiso de escritura concedido por Google." : "Conecta tu cuenta de Google para continuar.") : "El administrador debe configurar el cliente OAuth de Google."}</p>${notice}${form}${disconnect}</main></html>`, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'", "Referrer-Policy": "no-referrer" }
  });
}

async function handleMcp(request, env, user) {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  const message = await request.json().catch(() => null);
  const reply = body => Response.json({ jsonrpc: "2.0", id: message?.id ?? null, ...body }, {
    headers: { "Cache-Control": "no-store" }
  });
  if (!message || message.jsonrpc !== "2.0") return reply({ error: { code: -32600, message: "Solicitud inválida" } });
  switch (message.method) {
    case "server/discover":
      return reply({ result: { supportedVersions: ["2026-07-28"], capabilities: { tools: {} } } });
    case "tools/list":
      return reply({ result: { tools } });
    case "tools/call":
      if (!user) return new Response(null, { status: 401 });
      try {
        const result = await callTool(message.params, env, user);
        return reply({ result: { content: [{ type: "text", text: JSON.stringify(result) }] } });
      } catch (error) {
        const text = error instanceof TypeError || error.name === "TimeoutError"
          ? "No se confirmó la respuesta. Si pediste guardar un borrador, revisa Blogger antes de intentarlo de nuevo."
          : error.message;
        return reply({ result: { isError: true, content: [{ type: "text", text }] } });
      }
    default:
      return reply({ error: { code: -32601, message: "Método desconocido" } });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const user = request.headers.get("oai-authenticated-user-id");
    if (url.pathname === "/mcp") return handleMcp(request, env, user);
    if (!user) {
      return url.pathname === "/" ? redirect("/signin-with-chatgpt?returnTo=%2F") : new Response(null, { status: 401 });
    }
    if (url.pathname === "/" && request.method === "GET") return page(env, user, url.searchParams.get("estado"));
    if (configured(env)) {
      try {
        if (url.pathname === "/google-callback" && request.method === "GET") return await finishConnection(env, user, url.searchParams);
        if (request.method === "POST" && request.headers.get("Origin") === env.BLOGGER_ORIGIN) {
          if (url.pathname === "/connect") return await beginConnection(env, user);
          if (url.pathname === "/disconnect") {
            await env.DB.batch([
              env.DB.prepare("DELETE FROM blogger_connections WHERE user_id = ?").bind(user),
              env.DB.prepare("DELETE FROM oauth_attempts WHERE user_id = ?").bind(user)
            ]);
            return redirect("/");
          }
        }
      } catch {
        return redirect("/?estado=error");
      }
    }
    return new Response(null, { status: 404 });
  }
};
