<div align="center">

# LiteTube

**Cliente web ligero, rápido y en modo oscuro para YouTube, diseñado sin claves de API y optimizado para funcionar sin bloqueos dentro de cualquier `<iframe>`.**

![License: MIT](https://img.shields.io/badge/License-MIT-ef4444?style=flat-square)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-Vanilla-F7DF1E?style=flat-square&logo=javascript&logoColor=111111)
![Vercel Ready](https://img.shields.io/badge/Vercel-Ready-000000?style=flat-square&logo=vercel&logoColor=white)
![Zero API Keys](https://img.shields.io/badge/API_Keys-Zero-22c55e?style=flat-square)

</div>

---

## ¿Por qué existe LiteTube?

Incrustar contenido de YouTube dentro de portales web, paneles internos, entornos educativos o aplicaciones embebidas suele provocar bloqueos por políticas `X-Frame-Options`, scripts pesados de terceros o exposición accidental de claves de la API oficial de Google.

**LiteTube** resuelve este problema ofreciendo una interfaz minimalista en **HTML, CSS y JavaScript puro (vanilla)**:

- Reproduce todos los videos exclusivamente a través de `https://www.youtube-nocookie.com/embed/...` para evitar cookies de seguimiento y maximizar la compatibilidad dentro de iframes anidados.
- Elimina por completo los diálogos bloqueantes (`alert`, `confirm`) y las redirecciones externas forzadas (`window.open`, `_top`), permitiendo navegar fluidamente dentro del propio contenedor incrustado.
- No requiere servidor backend ni claves privadas, lo que permite alojarlo gratis en Vercel o GitHub Pages en menos de un minuto.

---

## Características principales

- **Cero API Keys y conmutación automática**: Se conecta a una red de respaldo de instancias públicas CORS-friendly de **Piped** e **Invidious** (`kavin.rocks`, `adminforge.de`, `nadeko.net`, `yewtu.be`, entre otras) mediante peticiones paralelas por lotes para obtener tendencias, búsquedas en tiempo real, miniaturas, canales y videos sugeridos.
- **Catálogo de respaldo garantizado (4 segundos)**: Si todas las instancias públicas fallan o superan el límite estricto de 4 segundos, la aplicación carga automáticamente una selección curada de videos reales y populares con miniaturas directas de `i.ytimg.com`, evitando pantallas vacías o errores de carga.
- **Búsqueda en tiempo real y detección de enlaces**: Permite buscar por texto mientras escribes o pegar directamente cualquier URL de YouTube (`youtube.com/watch?v=...`, `youtu.be/...`, `/shorts/...`) o su ID de 11 caracteres para abrir el reproductor al instante.
- **Modo Teatro**: Interruptor rápido junto al reproductor (y atajo de teclado `T`) para expandir el video a ancho completo en escritorio sobre un escenario oscuro, recordando tu preferencia entre sesiones.
- **Historial local privado**: Almacena automáticamente los últimos videos vistos en el `localStorage` del navegador, accesibles desde la pestaña **Historial** en la página principal con opción de limpieza en un clic.
- **URLs limpias (`/video?v=ID`)**: Enrutamiento limpio sin extensión `.html` en enlaces internos ni en la barra de direcciones gracias a `vercel.json`, acompañado de un botón para copiar el enlace limpio del video al portapapeles.
- **Identidad lista para compartir**: Incluye favicon SVG integrado y etiquetas Open Graph / Twitter Cards para previsualizaciones elegantes en Discord, WhatsApp y redes sociales.

---

## Cómo incrustar LiteTube en un `<iframe>`

Copia y pega este bloque HTML en cualquier sitio web, aplicación o dashboard (reemplaza `https://tu-dominio.vercel.app` por la URL de tu despliegue):

```html
<!-- Incrustar la portada completa de LiteTube -->
<iframe
  src="https://tu-dominio.vercel.app/"
  title="LiteTube — Cliente ligero de YouTube"
  width="100%"
  height="720"
  style="border: 0; border-radius: 12px; background-color: #0b0d10;"
  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
  allowfullscreen
  referrerpolicy="strict-origin-when-cross-origin"
  loading="lazy"
></iframe>

<!-- O incrustar directamente un video específico usando la ruta limpia /video?v=ID -->
<iframe
  src="https://tu-dominio.vercel.app/video?v=aqz-KE-bpKQ"
  title="LiteTube — Reproductor"
  width="100%"
  height="600"
  style="border: 0; border-radius: 12px; background-color: #0b0d10;"
  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
  allowfullscreen
  referrerpolicy="strict-origin-when-cross-origin"
  loading="lazy"
></iframe>
```

> **Nota sobre portapapeles en iframes**: Si deseas habilitar el botón **Copiar enlace** dentro de un iframe de origen cruzado, puedes añadir `clipboard-write` al atributo `allow` tal como aparece en el ejemplo superior (además, LiteTube incluye un método de respaldo automático).

---

## Estructura de archivos

| Archivo / Ruta | Propósito |
| :--- | :--- |
| `index.html` | Página principal en modo oscuro con barra de búsqueda fija, selector de región, filtros de categoría, pestaña de historial local, conmutación Piped/Invidious y catálogo de respaldo automático. |
| `video.html` | Página del reproductor limpio (`/video?v=ID`) con iframe `youtube-nocookie.com`, soporte para pantalla completa, botón de copiar enlace, modo teatro, descripción desplegable y columna de videos sugeridos. |
| `vercel.json` | Configuración para Vercel con `"cleanUrls": true`, reescritura de `/video` hacia `/video.html` y cabecera `Referrer-Policy`. |
| `src/assets/images/` | Contiene el banner de marca utilizado en las etiquetas `og:image` y `twitter:image`. |
| `README.md` | Documentación completa del proyecto, ejemplos de integración y guías de despliegue. |
| `LICENSE` | Texto íntegro de la Licencia MIT del proyecto. |

---

## Despliegue

### Opción 1: Vercel (Recomendado para URLs limpias)

1. Sube este proyecto a un repositorio en **GitHub**, **GitLab** o **Bitbucket**.
2. Inicia sesión en [Vercel](https://vercel.com/) y haz clic en **Add New → Project**.
3. Selecciona tu repositorio de LiteTube.
4. En **Build and Output Settings**, deja la configuración como sitio estático (o mantén `npm run build` con directorio de salida `dist` si usas el flujo de Vite incluido).
5. Haz clic en **Deploy**. Vercel leerá automáticamente `vercel.json` y habilitará `/video?v=ID` sin extensión `.html`.

### Opción 2: GitHub Pages

1. Sube todos los archivos del repositorio a GitHub.
2. En tu repositorio, abre **Settings → Pages**.
3. En **Build and deployment → Source**, elige **Deploy from a branch**.
4. Selecciona la rama `main` y la carpeta `/ (root)`, luego haz clic en **Save**.
5. En unos segundos el sitio quedará publicado; cuando se aloja en la raíz de un dominio personalizado o `<usuario>.github.io`, GitHub Pages resuelve automáticamente `/video?v=ID` hacia `video.html`.

---

## Licencia

Este proyecto se distribuye bajo la **Licencia MIT**. Consulta el archivo [LICENSE](./LICENSE) para más detalles.
