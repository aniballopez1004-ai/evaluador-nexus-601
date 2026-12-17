# Evaluador Conceptual QFD — Nexus 601 (UAO Ingeniería Biomédica)

Aplicación web HTML tipo *app* para la evaluación multi-usuario de los **4 conceptos de diseño** del analizador de seguridad eléctrica formativo (**Nexus 601**, referencia IEC 60601-1 / IEC 62353), con matriz QFD ponderada de **0 a 5**, explicaciones semánticas por criterio, simulaciones interactivas de uso y **motor automático de análisis e hibridación** para construir el boceto final.

## Cómo abrir la aplicación

Haz doble clic en [`index.html`](index.html) (abre directamente en Chrome, Edge o Firefox sin instalar servidores ni bases de datos).

## Credenciales de Acceso Exclusivo Administrador

En la pantalla inicial selecciona la pestaña **Acceso Exclusivo Administrador (Resultados)** o el botón **Acceso Admin** en la barra superior:

- **Usuario:** `admin`
- **Contraseña:** `nexus601`

*(Puedes cambiarlas en cualquier momento editando `ADMIN_CREDENTIALS` al inicio de [`data.js`](data.js)).*

## Cómo actualizar las fotos de Uso e Interacción (cuando las entregue tu compañero)

Solo reemplaza los archivos en la carpeta `assets/` conservando exactamente estos nombres:

| Concepto | Lámina de Uso e Interacción | Render(s) 3D | Boceto a Mano | Video MP4 opcional |
|---|---|---|---|---|
| **Diseño 1** | `assets/uso_diseno1.png` | `assets/render_diseno1.png` | `assets/boceto_diseno1.png` | `assets/video_diseno1.mp4` |
| **Diseño 2** | `assets/uso_diseno2.png` | `assets/render_diseno2_base.png` + `render_diseno2_modulo_ecg.png` | `assets/boceto_diseno2.png` | `assets/video_diseno2.mp4` |
| **Diseño 3** | `assets/uso_diseno3.png` | `assets/render_diseno3.png` | `assets/boceto_diseno3.png` | `assets/video_diseno3.mp4` |
| **Diseño 4** | `assets/uso_diseno4.png` | `assets/render_diseno4_frontal.png` + `render_diseno4_trasera.png` | `assets/boceto_diseno4.png` | `assets/video_diseno4.mp4` |

Al recargar `index.html`, las nuevas imágenes aparecerán automáticamente en cada pestaña.

## Flujo de uso con varios profesores y estudiantes

1. **Modo Kiosko (mismo PC / Tablet):** Cada evaluador entra con su nombre y rol (`Docente` o `Estudiante`), califica las 4 pestañas y al guardar **el formulario se reinicia automáticamente a 0** protegiendo el registro anterior.
2. **Varios computadores:** En el Panel Admin puedes usar **Respaldo JSON** y **Fusionar JSON** para combinar registros recolectados en varios equipos sin duplicar usuarios.
3. **Remoto por enlace (opcional):** Si subes esta carpeta a GitHub Pages, puedes pegar el código de [`google_apps_script.gs`](google_apps_script.gs) en tu Google Sheet y guardar la URL `/exec` en el Panel Admin para recibir cada evaluación automáticamente en la nube.
