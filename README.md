# 🗺️ Leonida Recon HD — Mapa Personal de GTA VI (Sin Spoilers)

Mapa interactivo en alta resolución de **Leonida (GTA VI)** diseñado para llevar tu propia exploración sin spoilers, con **niebla difuminada interactiva**, **marcadores organizados por grupos/rutas** y **salas cooperativas en tiempo real**.

Funciona directamente abriendo `index.html` en tu navegador (o desplegado en GitHub Pages) sin necesidad de compilación ni servidor propio: tu progreso local se guarda en `localStorage` y puedes exportarlo o compartirlo en `.json`.

---

## ✨ Características principales

- **🔍 Zoom HD sin pérdida de nitidez:** Carga teselas limpias de Leonida (sin iconos ni spoilers) con soporte para **Modo Día** (`day-v2`) y **Modo Noche** (`night-v3`).
- **🏠 Resaltar Interiores:** Botón rápido que ajusta el contraste y la saturación del mapa para distinguir fácilmente los edificios en tono azul oscuro con interior accesible.
- **🌫️ Niebla de Guerra Difuminada (Sin Spoilers):** Desenfoque gaussiano (`backdrop-filter`) con máscara Canvas que oculta detalles y nombres pero deja entrever la silueta de islas, costas y autopistas para guiarte.
  - Tres modos: **Difuminado Suave**, **Difuminado Intenso** y **Sin Difuminado**.
  - Pinceles **Descubrir** y **Cubrir** de tamaño ajustable (`16px` – `220px`) para ir revelando tu mapa conforme exploras.
- **📍 Marcadores, Grupos y Rutas:**
  - **Interior Pendiente (Volver):** Pin ámbar con pulso visual para marcar edificios donde quedó un puzle, caja fuerte o tarea pendiente.
  - **Interior Completado:** Pin verde esmeralda con cambio de estado en un solo clic tanto desde el mapa como desde el panel lateral.
  - Categorías adicionales: *Puzle / Código*, *Botín / Coleccionable*, *Misterio / Easter Egg*, *Vehículo / Garaje*, *Peligro / Banda* y *Punto de Interés*.
  - **Grupos / Ramas:** Agrupa marcadores relacionados y dibuja líneas de ruta conectando los puntos del grupo sobre el mapa.
  - Buscador por texto, filtros por categoría y eliminación directa desde la barra lateral.
- **🌐 Salas Online Cooperativas (Firebase Realtime Database):**
  - Crea o únete a una sala compartida con enlace directo (`?room=...` o `#/room/...`) para sincronizar marcadores y niebla en tiempo real.
  - **Presencia en vivo**, **feed de actividad**, **pings tácticos** con señal sonora y **modo solo lectura** (`view=1`) para compartir tu progreso sin que otros lo editen.
- **📱 Modo Móvil / Segunda Pantalla:** Gestos táctiles diferenciados (1 dedo para pintar niebla o poner pines, 2 dedos para mover y hacer zoom) y barra de herramientas colapsable.
- **💾 Guardado local y copias de seguridad:** Persistencia automática en `localStorage` + botones para **Exportar / Importar `.json`**.

---

## ⌨️ Controles y atajos rápidos

| Atajo | Acción |
| :--- | :--- |
| `1` | Herramienta **Navegar** (mover y hacer zoom) |
| `2` | Herramienta **Nuevo Pin** |
| `3` | Pincel **Descubrir** (borrar difuminado) |
| `4` | Pincel **Cubrir** (volver a difuminar) |
| `5` | Herramienta **Ping Táctico** (señal en vivo en salas coop) |
| `[` / `]` | Disminuir / aumentar el tamaño del pincel |
| `Shift + Clic` | Crear un pin rápido en cualquier punto |
| `Clic derecho` *(en modo pintura)* | Arrastrar y mover el mapa sin cambiar de herramienta |
| `Esc` | Cerrar ventanas modales |
