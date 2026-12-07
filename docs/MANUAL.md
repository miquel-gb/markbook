# Manual de uso de Markbook

Markbook sirve para planificar dónde está cada persona en cada momento de una coreografía. Una **canción** es una secuencia de **páginas**; cada página es una posición en el escenario, con su letra o sus notas.

## Pantalla de inicio

Al abrir Markbook aparece la pantalla de inicio:

- **Continuar donde lo dejaste**: abre la última canción con la que trabajaste.
- **Nueva canción** (Ctrl+N), **Abrir canción** (Ctrl+O) o **Canción de ejemplo**, para ver cómo funciona.
- **Recientes** (a la derecha): las últimas canciones abiertas o guardadas, con su número de páginas y personas. La × las quita de la lista sin borrar el archivo. Con muchas canciones aparece un cuadro para filtrar.

Para volver aquí, usa **Cerrar canción** en el menú de la canción (si hay cambios sin guardar, Markbook pregunta antes). Si abres Markbook con doble clic en un archivo `.markbook`, va directamente a esa canción.

## Primeros pasos

1. En la pantalla de inicio pulsa **Nueva canción** (o, con una canción abierta, menú de la canción → **Nueva canción…**, Ctrl+N).
2. Escribe el título, elige el fondo del escenario y marca qué personas quieres traer de la canción actual o de la biblioteca.
3. Pulsa **Crear canción**. Se abre el editor con la primera página.
4. Coloca a las personas, escribe las notas y crea más páginas con **Nueva página** (Ctrl+Enter).
5. Guarda con Ctrl+S. Las canciones se guardan como archivos `.markbook`.

La ventana tiene tres vistas, arriba: **Editor**, **Reparto** y **Ajustes**.

## El editor

- **Páginas** (columna izquierda): miniaturas de todas las páginas. Haz clic para ir a una; arrástralas para reordenarlas. Con Ctrl o Mayús puedes seleccionar varias. El clic derecho abre el menú de la página: insertar, duplicar, renombrar, fondo propio, flechas de recorrido y borrar.
- **Escenario** (centro): la página actual. Se ve siempre entera, en formato 16:9.
- **Barra lateral** (derecha, Ctrl+B): pestaña **Notas** para la letra o las indicaciones de la página y pestaña **Reparto** para añadir personas al escenario.
- **Barra de estado** (abajo): número de página, personas en escena y selección.

Cambia de página con Re Pág / Av Pág.

### Zoom

Para trabajar con detalle, acerca el escenario con las lupas de la barra de herramientas, con Ctrl++ / Ctrl+- o con Ctrl+rueda del ratón (acerca hacia donde está el puntero), hasta ×3. Con zoom, desplázate con las barras, la rueda (Mayús+rueda en horizontal) o arrastrando con el botón central del ratón. Ctrl+0 o un clic en el porcentaje vuelve a ajustar el escenario a la ventana.

## Personas en el escenario

- **Añadir:** en la pestaña Reparto de la barra lateral, arrastra a una persona al escenario o haz clic en ella.
- **Mover:** arrástrala. Con varias seleccionadas se mueven juntas. Las flechas del teclado mueven 1 unidad (con Mayús, 10).
- **Seleccionar:** clic, Mayús+clic para añadir, o arrastra un recuadro sobre el escenario. Ctrl+A selecciona todo.
- **Quitar de la página:** Supr o Retroceso. La persona sigue en el reparto de la canción.
- **Guías:** al arrastrar aparecen líneas cuando alguien queda alineado con otra persona. Si activas _Ajustar a la rejilla_ en Ajustes, las personas se colocan en la rejilla.

### Herramientas de formación

Con varias personas seleccionadas aparece una barra con:

- **Alinear en fila** y **Alinear en columna**.
- **Distribuir uniformemente**: misma distancia entre todas, manteniendo los extremos.
- **Reflejar horizontalmente**: intercambia izquierda y derecha.

## Anotaciones

Herramientas de la barra superior del escenario:

| Herramienta | Tecla | Uso                                                |
| ----------- | ----- | -------------------------------------------------- |
| Seleccionar | V     | Seleccionar y mover                                |
| Texto       | T     | Haz clic y escribe; Esc o Ctrl+Enter para terminar |
| Flecha      | A     | Arrastra (Mayús: ángulos de 45°)                   |
| Línea       | L     | Arrastra (Mayús: ángulos de 45°)                   |
| Forma       | R     | Rectángulo o elipse (Mayús: proporcional)          |

Al seleccionar una anotación aparece una barra para cambiar color, grosor, discontinua, curva, relleno, tamaño de letra y orden. Ctrl+C y Ctrl+V copian personas y anotaciones a otra página.

## Página anterior, recorridos y animación

- **Animar** (activado por defecto): al cambiar de página, cada persona se desplaza desde donde estaba hasta su nueva posición; quien entra aparece poco a poco y quien sale se desvanece. También funciona en el modo presentación. Si el sistema tiene activado «reducir movimiento», no se anima.
- **Ver página anterior** (O): muestra en discontinuo dónde estaba cada persona en la página anterior.
- **Recorridos**: dibuja una línea discontinua desde la posición anterior de cada persona hasta la actual.
  Haz clic en un recorrido para seleccionarlo: aparece un punto en el centro. Arrástralo para curvar el recorrido (por ejemplo, para rodear a otra persona). Para dejarlo recto, haz doble clic en él o pulsa Supr. La curva se guarda con la canción y sigue a la persona si la mueves.
- **Crear flechas de recorrido** (clic derecho en una página): convierte esos recorridos (con sus curvas) en flechas de colores que se pueden editar y que salen en el PDF.

## Reparto y biblioteca

En la vista **Reparto** gestionas las personas de la canción: nombre, iniciales (1–3 letras), color y si aparecen **por defecto** en las páginas nuevas. Markbook avisa si dos personas tienen colores muy parecidos o las mismas iniciales.

La **biblioteca de personas** (panel derecho de Reparto) guarda personas para usarlas en otras canciones:

- **Añadir**: trae a la canción a alguien de la biblioteca.
- **Guardar este reparto en la biblioteca**: guarda a todas las personas de la canción.
- **Importar personas desde CSV…**: añade personas desde un archivo con columnas `nombre,iniciales,color` (iniciales y color opcionales; se aceptan `,`, `;` o tabuladores y una fila de cabecera).
- **Copiar reparto de otra canción…**: elige un archivo `.markbook` y trae a sus personas.

Las personas que ya están en la canción (mismo nombre) no se duplican.

## Ajustes de la canción

En **Ajustes** eliges el fondo del escenario (color, plantilla o imagen PNG/JPG/SVG, que se guarda dentro de la canción), la rejilla, el texto del borde del público y el tamaño y estilo de las personas. Cada página puede tener su propio fondo: clic derecho en la página → **Fondo de la página…**.

## Exportar

### PDF (Ctrl+P)

El botón **Exportar PDF** abre las opciones, con vista previa:

- **Páginas**: todas, la actual o un rango.
- **Tamaño**: 16:9 o A4 apaisado.
- **Letra y notas**: al lado del escenario, debajo o sin notas.
- **Leyenda del reparto**: en cada página, solo en la primera o ninguna.
- **Calidad**: normal o alta (más nítida al ampliar).
- **Modo ahorro de tinta**: fondo blanco y personas con borde, para imprimir.
- **Cabecera** con el título de la canción y el número de página.

El escenario ocupa todo el espacio posible: las notas usan solo el ancho que sobra, y si son largas, o si el reparto tiene más de 25 personas, la letra se hace más pequeña en lugar de reducir la imagen.

### Imágenes PNG

Menú de la canción → **Exportar imágenes PNG…**. Crea una carpeta con una imagen por página (`01 Entrada.png`, `02 …`), útil para compartir por móvil.

## Modo presentación (F5)

El botón **Presentar** muestra las páginas a pantalla completa, para ensayar con un proyector o una tablet.

- Siguiente: → , Av Pág, espacio o clic.
- Anterior: ← , Re Pág o clic derecho.
- Primera / última: Inicio / Fin.
- Salir: Esc. El editor queda en la última página mostrada.
- Con **Animar** activado, las personas se desplazan a su nueva posición al cambiar de página.

## Guardar y abrir

- **Guardar** (Ctrl+S) y **Guardar como…** (Ctrl+Shift+S).
- **Abrir…** (Ctrl+O), la lista de **recientes** de la pantalla de inicio o del menú de la canción, o arrastra un archivo `.markbook` a la ventana.
- Markbook guarda una copia de seguridad mientras trabajas. Si la aplicación se cierra sin guardar, al volver a abrirla te ofrece recuperar los cambios.
- Todo se puede deshacer con Ctrl+Z y rehacer con Ctrl+Shift+Z.

## Atajos de teclado

En macOS, Ctrl equivale a Cmd.

| Acción                                       | Atajo                          |
| -------------------------------------------- | ------------------------------ |
| Nueva canción                                | Ctrl+N                         |
| Abrir / Guardar / Guardar como               | Ctrl+O / Ctrl+S / Ctrl+Shift+S |
| Nueva página (duplicando la actual)          | Ctrl+Enter                     |
| Duplicar página                              | Ctrl+D                         |
| Página anterior / siguiente                  | Re Pág / Av Pág                |
| Deshacer / Rehacer                           | Ctrl+Z / Ctrl+Shift+Z          |
| Copiar / Pegar                               | Ctrl+C / Ctrl+V                |
| Seleccionar todo                             | Ctrl+A                         |
| Seleccionar / Texto / Flecha / Línea / Forma | V / T / A / L / R              |
| Mover selección                              | Flechas (Mayús = ×10)          |
| Quitar de la página                          | Supr / Retroceso               |
| Barra lateral                                | Ctrl+B                         |
| Rejilla                                      | Ctrl+'                         |
| Acercar / Alejar / Ajustar a la ventana      | Ctrl++ / Ctrl+- / Ctrl+0       |
| Página anterior (fantasma)                   | O                              |
| Exportar PDF                                 | Ctrl+P                         |
| Modo presentación                            | F5                             |
| Este manual                                  | F1                             |
