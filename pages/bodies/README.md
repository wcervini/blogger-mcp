# Cuerpos de las páginas de Blogger

Estos archivos son el contenido de las cuatro páginas estáticas del blog. Desde
este cambio, el tema **no** incrusta las páginas: el texto vive aquí y se pega en
Blogger → Páginas.

Cada archivo contiene dos bloques, uno por idioma:

```html
<div data-en> … inglés … </div>
<div data-es> … español … </div>
```

El CSS del tema oculta el que no toca según `html[lang]`, así que el selector de
idioma sigue funcionando.

| Archivo | Página de Blogger |
|---|---|
| `blogger-mcp.html` | Blogger MCP |
| `support.html` | Support |
| `privacy-policy.html` | Privacy Policy |
| `terms-of-service.html` | Terms of Service |

## Cómo aplicarlo (en este orden)

1. En Blogger, abre **Páginas** y edita cada una.
2. Cambia a la vista **HTML** (no Compose) y selecciona todo el contenido.
3. Pega el archivo correspondiente y pulsa **Actualizar**.
4. Cuando las cuatro estén guardadas, importa el tema:
   **Tema → ⋮ → Restaurar → `blogger-mcp-theme-installed.xml`**.

Pegar primero es seguro: el tema actual sigue tapando el cuerpo de la página, así
que no hay un estado intermedio roto. Al importar el tema, los cuerpos pasan a
verse.

Cada cuerpo incluye su propio `<h1>` traducido. El tema oculta el título que
Blogger añade en las páginas (`.static-page > h1`) para no duplicarlo.

`pages/*.html` sigue siendo la copia en inglés para la ficha de la app; no la
uses para pegar en Blogger.

## Revertir

El contenido anterior está en el historial de git:

```bash
git log --oneline -- blogger-mcp-theme-installed.xml
git show <commit>:blogger-mcp-theme-installed.xml > /tmp/theme-anterior.xml
```

E importar ese XML restaura los artículos incrustados.