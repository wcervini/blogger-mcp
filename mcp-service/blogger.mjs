const scope = "https://www.googleapis.com/auth/blogger";
const encoder = new TextEncoder();
const blogId = { type: "string", pattern: "^[0-9]{1,30}$" };

const titleField = { type: "string", minLength: 1, maxLength: 200 };
const contentField = { type: "string", minLength: 1, maxLength: 30000 };
const confirmation = { type: "boolean", const: true };

function contentTool(name, description, properties, required, readOnly = false) {
  return {
    name, description,
    inputSchema: { type: "object", properties: { blog_id: blogId, ...properties }, required: ["blog_id", ...required], additionalProperties: false },
    annotations: { readOnlyHint: readOnly, destructiveHint: !readOnly && name.startsWith("editar_"), openWorldHint: true }
  };
}

const tools = [
  {
    name: "listar_blogs",
    description: "Lista los blogs de la cuenta de Google que tú has conectado.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true }
  },
  {
    name: "listar_paginas",
    description: "Lista títulos y enlaces de páginas de uno de tus blogs.",
    inputSchema: {
      type: "object",
      properties: { blog_id: blogId, token_pagina: { type: "string", maxLength: 2048 } },
      required: ["blog_id"], additionalProperties: false
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true }
  },
  {
    name: "crear_borrador",
    description: "Guarda una entrada como borrador en el blog indicado. Pide autorización explícita para el título y el contenido, y envía confirmar: true.",
    inputSchema: {
      type: "object",
      properties: { blog_id: blogId, titulo: titleField, contenido: contentField, confirmar: confirmation },
      required: ["blog_id", "titulo", "contenido", "confirmar"], additionalProperties: false
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }
  },
  contentTool("listar_entradas", "Lista títulos, enlaces y estados de las entradas de un blog.", {
    token_pagina: { type: "string", maxLength: 2048 }
  }, [], true),
  contentTool("leer_pagina", "Lee el título y contenido HTML de una página existente.", { pagina_id: blogId }, ["pagina_id"], true),
  contentTool("leer_entrada", "Lee el título y contenido HTML de una entrada existente.", { entrada_id: blogId }, ["entrada_id"], true),
  contentTool("crear_pagina", "Crea una página en Blogger. Puede quedar pública inmediatamente. Pide confirmación explícita para el título, contenido y blog antes de llamar.", {
    titulo: titleField, contenido: contentField, confirmar: confirmation
  }, ["titulo", "contenido", "confirmar"]),
  ...[["pagina", "página"], ["entrada", "entrada"]].map(([kind, label]) =>
    contentTool("editar_" + kind, "Edita una " + label + " existente. Usa agregar para conservar el HTML original y añadir texto al final. Usa reemplazar solo si el usuario quiere sustituir todo el contenido. Pide confirmación explícita del cambio antes de llamar.", {
      [kind + "_id"]: blogId, titulo: titleField, contenido: contentField,
      modo: { type: "string", enum: ["agregar", "reemplazar"], default: "agregar" }, confirmar: confirmation
    }, [kind + "_id", "confirmar"])
  ),
  {
    name: "desconectar_cuenta",
    description: "Revoca el acceso del proyecto a la cuenta de Google conectada y elimina el token guardado. Solicita confirmación explícita antes de llamar.",
    inputSchema: {
      type: "object", properties: { confirmar: { type: "boolean", const: true } },
      required: ["confirmar"], additionalProperties: false
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true }
  }
];

export function configured(env) {
  return Boolean(/^https:\/\/[^/]+$/.test(env.BLOGGER_ORIGIN ?? "") && env.DB && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && /^[a-f0-9]{64}$/.test(env.BLOGGER_TOKEN_KEY ?? ""));
}

async function encryptionKey(env) {
  const bytes = Uint8Array.from(env.BLOGGER_TOKEN_KEY.match(/../g), hex => parseInt(hex, 16));
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function seal(env, user, token) {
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

export async function googleToken(env, fields) {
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

function escaped(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

async function disconnect(env, user, confirmed) {
  if (confirmed !== true) throw new Error("Confirma explícitamente que quieres desconectar la cuenta de Google.");
  const connection = await env.DB.prepare(
    "UPDATE blogger_connections SET revocation_pending = 1 WHERE user_id = ? RETURNING encrypted_token"
  ).bind(user).first();
  if (!connection) return { estado: "desconectada" };

  try {
    const result = await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      body: new URLSearchParams({ token: await unseal(env, user, connection.encrypted_token) }),
      signal: AbortSignal.timeout(10000)
    });
    const alreadyRevoked = result.status === 400 && (await result.json().catch(() => null))?.error === "invalid_token";
    if (!result.ok && !alreadyRevoked) throw new Error("Google did not confirm revocation.");
    await env.DB.prepare(
      "DELETE FROM blogger_connections WHERE user_id = ? AND encrypted_token = ? AND revocation_pending = 1"
    ).bind(user, connection.encrypted_token).run();
  } catch {
    throw new Error("No se completó la desconexión. El acceso a Blogger está pausado. Vuelve a solicitar la desconexión para reintentar.");
  }
  return { estado: "desconectada" };
}

async function bloggerRequest(accessToken, path, method = "GET", body) {
  const headers = { Authorization: `Bearer ${accessToken}` };
  const options = { method, headers, signal: AbortSignal.timeout(10000) };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  const result = await fetch("https://www.googleapis.com/blogger/v3/" + path, options);
  if (result.status === 401) throw new Error("Google rechazó el token de acceso. Vuelve a conectar tu cuenta.");
  if (result.status === 403) throw new Error("Google o Blogger denegó la operación. Revisa tu rol en ese blog y los permisos de la aplicación.");
  if (!result.ok) {
    const detail = await result.json().catch(() => null);
    const apiMessage = typeof detail?.error?.message === "string"
      ? detail.error.message.replace(/\s+/g, " ").slice(0, 200) : "";
    throw new Error(`Blogger devolvió HTTP ${result.status}${apiMessage ? ": " + apiMessage : "."}`);
  }
  return result.json();
}

function validText(value, max) {
  return typeof value === "string" && value.trim() && value.length <= max;
}

const statusLabels = { LIVE: "publicado", DRAFT: "borrador", SCHEDULED: "programado" };
function statusLabel(status) {
  return statusLabels[status] ?? status;
}

async function callTool(params, env, user) {
  const { name, arguments: args = {} } = params ?? {};
  if (!tools.some(tool => tool.name === name)) throw new Error("Herramienta desconocida.");
  if (name === "desconectar_cuenta") return disconnect(env, user, args?.confirmar);
  const blog = args.blog_id;
  if (name !== "listar_blogs" && (typeof blog !== "string" || !/^\d{1,30}$/.test(blog))) {
    throw new Error("Introduce un ID de blog válido.");
  }
  const isDraft = name === "crear_borrador";
  const createPage = name === "crear_pagina";
  const edit = name.startsWith("editar_");
  const read = name.startsWith("leer_");
  const page = name.endsWith("_pagina");
  const id = page ? args.pagina_id : args.entrada_id;
  if ((edit || read) && (typeof id !== "string" || !/^\d{1,30}$/.test(id))) throw new Error("Introduce un ID de página o entrada válido.");
  if ((createPage || edit || isDraft) && args.confirmar !== true) throw new Error("Confirma explícitamente el cambio en Blogger.");
  if (isDraft || createPage || edit) {
    const titleRequired = !edit || args.titulo !== undefined;
    const contentRequired = !edit || args.contenido !== undefined;
    if ((!titleRequired && !contentRequired) ||
        (titleRequired && !validText(args.titulo, 200)) ||
        (contentRequired && !validText(args.contenido, 30000))) {
      throw new Error("Indica un título o contenido válido dentro de los límites indicados.");
    }
  }
  if (edit && args.modo !== undefined && !["agregar", "reemplazar"].includes(args.modo)) throw new Error("Modo de edición inválido.");
  if (["listar_paginas", "listar_entradas"].includes(name) && args.token_pagina !== undefined &&
      (typeof args.token_pagina !== "string" || args.token_pagina.length > 2048)) throw new Error("Token de paginación inválido.");
  if (!configured(env)) throw new Error("Falta configurar el cliente OAuth de Google para el complemento.");
  const connection = await env.DB.prepare("SELECT encrypted_token, revocation_pending FROM blogger_connections WHERE user_id = ?").bind(user).first();
  if (!connection) throw new Error("Conecta tu cuenta de Google y concede permiso de escritura en " + env.BLOGGER_ORIGIN);
  if (connection.revocation_pending) throw new Error("Hay una desconexión pendiente. Vuelve a solicitarla para completar la revocación.");
  const token = await googleToken(env, {
    refresh_token: await unseal(env, user, connection.encrypted_token), grant_type: "refresh_token"
  });
  if (token.scope && !token.scope.split(/\s+/).includes(scope)) throw new Error("Google retiró el permiso de escritura. Vuelve a conectar la cuenta.");

  const api = (path, method, body) => bloggerRequest(token.access_token, path, method, body);
  const resource = `blogs/${blog}/${page ? "pages" : "posts"}`;
  const target = `${resource}/${id}`;
  const fields = "id,title,url,status,updated";
  if (read) return api(`${target}?view=ADMIN&fields=${fields},content`);
  if (isDraft || createPage || edit) {
    const body = {};
    if (args.titulo !== undefined) body.title = args.titulo.trim();
    if (args.contenido !== undefined) {
      const html = "<p>" + escaped(args.contenido).replace(/\r?\n/g, "<br>") + "</p>";
      if (edit && args.modo !== "reemplazar") {
        const existing = await api(`${target}?view=ADMIN&fields=content`);
        body.content = (existing.content ?? "") + "\n" + html;
      } else {
        body.content = html;
      }
    }
    const data = edit
      ? await api(`${target}?fields=${fields}`, "PATCH", body)
      : await api(isDraft ? `${resource}?isDraft=true&fields=${fields}` : `blogs/${blog}/pages?fields=${fields}`, "POST", body);
    return { id: data.id, titulo: data.title, url: data.url, estado: isDraft ? "borrador" : statusLabel(data.status) };
  }
  const listFields = {
    listar_blogs: "items(id,name,url)",
    listar_paginas: "items(id,title,url)",
    listar_entradas: "items(id,title,url,status)"
  };
  // blogs.listByUser no admite maxResults ni pageToken y BlogList no tiene nextPageToken.
  const paginated = name !== "listar_blogs";
  const listQuery = new URLSearchParams({ fields: listFields[name] + (paginated ? ",nextPageToken" : "") });
  if (paginated) listQuery.set("maxResults", "25");
  if (name === "listar_entradas") listQuery.set("view", "ADMIN");
  if (name === "listar_paginas" || name === "listar_entradas") listQuery.set("fetchBodies", "false");
  if (paginated && args.token_pagina) listQuery.set("pageToken", args.token_pagina);
  const paths = {
    listar_blogs: "users/self/blogs",
    listar_paginas: `blogs/${blog}/pages`,
    listar_entradas: `blogs/${blog}/posts`
  };
  const data = await api(`${paths[name]}?${listQuery}`);
  return {
    items: data.items ?? [], hay_mas: Boolean(data.nextPageToken),
    ...(data.nextPageToken ? { token_pagina: data.nextPageToken } : {})
  };
}

export async function handleMcp(request, env, user) {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  const message = await request.json().catch(() => null);
  const reply = body => Response.json({ jsonrpc: "2.0", id: message?.id ?? null, ...body }, {
    headers: { "Cache-Control": "no-store" }
  });
  if (!message || message.jsonrpc !== "2.0") return reply({ error: { code: -32600, message: "Solicitud inválida" } });
  switch (message.method) {
    case "initialize":
      return reply({ result: {
        protocolVersion: ["2024-11-05", "2025-03-26", "2025-06-18", "2025-11-25"].includes(message.params?.protocolVersion)
          ? message.params.protocolVersion : "2025-11-25",
        capabilities: { tools: {} },
        serverInfo: { name: "blogger-mcp", version: "0.2.0" }
      } });
    case "notifications/initialized":
      return new Response(null, { status: 202 });
    case "ping":
      return reply({ result: {} });
    case "server/discover":
      return reply({ result: { supportedVersions: ["2026-07-28"], capabilities: { tools: {} } } });
    case "tools/list":
      return reply({ result: { tools } });
    case "tools/call":
      if (!user) return new Response(null, { status: 401 });
      const minute = Math.floor(Date.now() / 60000);
      let bucket;
      try {
        bucket = await env.DB.prepare(
          "INSERT INTO blogger_rate_limits (user_id, minute, calls) VALUES (?, ?, 1) ON CONFLICT(user_id) DO UPDATE SET minute = excluded.minute, calls = CASE WHEN minute = excluded.minute THEN calls + 1 ELSE 1 END RETURNING calls"
        ).bind(user, minute).first();
      } catch {
        return reply({ error: { code: -32603, message: "No se pudo comprobar el límite de peticiones." } });
      }
      if ((bucket?.calls ?? 0) > 20) {
        return Response.json({jsonrpc: "2.0", id: message.id ?? null, error: {code: -32000, message: "Too many requests."}}, {
          status: 429, headers: {"Retry-After": String(60 - Math.floor(Date.now() / 1000) % 60), "Cache-Control": "no-store"}
        });
      }
      try {
        const result = await callTool(message.params, env, user);
        return reply({ result: { content: [{ type: "text", text: JSON.stringify(result) }] } });
      } catch (error) {
        const text = error instanceof TypeError || error.name === "TimeoutError"
          ? "No se confirmó la respuesta. Si pediste un cambio, revisa Blogger antes de intentarlo de nuevo."
          : error.message;
        return reply({ result: { isError: true, content: [{ type: "text", text }] } });
      }
    default:
      return reply({ error: { code: -32601, message: "Método desconocido" } });
  }
}
