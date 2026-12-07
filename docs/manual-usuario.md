# Markbook: guía de uso

Markbook sirve para planificar dónde está cada persona en cada momento de una coreografía. Una **canción** es una secuencia de **páginas**: cada página es una posición en el escenario, con su letra o sus notas al lado. Cada persona aparece como un círculo de color con sus iniciales, y al pasar de una página a otra se ve quién se desplaza y hacia dónde.

## Instalación

Descarga `Markbook-Setup-x.y.z.exe` de la página **Releases** del repositorio y ábrelo. El instalador deja elegir si instalar solo para ti o para todos los usuarios, la carpeta y qué accesos directos crear (escritorio y menú Inicio). Al terminar puede abrir Markbook directamente. Como el instalador no está firmado, Windows puede mostrar «Windows protegió su PC»: pulsa **Más información** y luego **Ejecutar de todas formas**.

Para actualizar, instala la versión nueva encima; las canciones y la biblioteca de personas se conservan. Se desinstala desde **Configuración → Aplicaciones**; las canciones y los ajustes no se borran.

Una vez instalado, un doble clic en cualquier archivo `.markbook` lo abre en Markbook (o en la ventana que ya esté abierta).

## 1. Canciones

Al abrir Markbook aparece la pantalla de inicio.

![Pantalla de inicio con la tarjeta Continuar donde lo dejaste, los botones para crear y abrir y la lista de canciones recientes](images/welcome.png)

- **Continuar donde lo dejaste**: abre la última canción con la que trabajaste.
- **Nueva canción** (Ctrl+N): escribe el título, elige el fondo del escenario y marca qué personas quieres traer de la canción actual o de la biblioteca. Pulsa **Crear canción** y se abre el editor con la primera página.
- **Abrir canción** (Ctrl+O): elige un archivo `.markbook`. También puedes arrastrarlo a la ventana.
- **Canción de ejemplo**: una canción ya hecha para ver cómo funciona todo.
- **Recientes** (a la derecha): las últimas canciones abiertas o guardadas, con su número de páginas y personas. Las que ya no existen aparecen como **no encontrado**. La × las quita de la lista sin borrar el archivo. Con muchas canciones aparece un cuadro para filtrar.

Con una canción abierta, el botón con su título (arriba a la izquierda) abre el **menú de la canción**: nueva, abrir, recientes, guardar, renombrar, exportar, presentar, este manual y **Cerrar canción**, que vuelve a la pantalla de inicio.

Este manual se abre con F1 en una ventana aparte, que puedes mover, cambiar de tamaño o llevar a otra pantalla mientras sigues trabajando en la canción. Si ya está abierto, F1 lo trae al frente.

La ventana tiene tres vistas, arriba: **Editor**, **Reparto** y **Ajustes**.

## 2. El editor

![Editor con las miniaturas de las páginas a la izquierda, el escenario con quince personas en el centro y la letra y las notas de la página a la derecha](images/editor.png)

- **Páginas** (columna izquierda): miniaturas de todas las páginas. Haz clic para ir a una; arrástralas para reordenarlas. Con Ctrl o Mayús puedes seleccionar varias. El clic derecho abre el menú de la página: insertar, duplicar, renombrar, fondo propio, flechas de recorrido y borrar.
- **Nueva página** (Ctrl+Enter): crea una página después de la actual con las personas en el mismo sitio, para mover solo a quien cambia.
- **Escenario** (centro): la página actual, siempre entera y en formato 16:9. El borde de abajo es el del público.
- **Barra lateral** (derecha, Ctrl+B): pestaña **Notas** para la letra o las indicaciones de la página y pestaña **Reparto** para añadir personas al escenario.
- **Barra de estado** (abajo): número de página, personas en escena y selección.

Cambia de página con Re Pág / Av Pág.

**Zoom.** Para trabajar con detalle, acerca el escenario con las lupas de la barra de herramientas, con Ctrl++ / Ctrl+- o con Ctrl+rueda del ratón (acerca hacia donde está el puntero), hasta ×3. Con zoom, desplázate con las barras, la rueda (Mayús+rueda en horizontal) o arrastrando con el botón central del ratón. Ctrl+0 o un clic en el porcentaje vuelve a ajustar el escenario a la ventana.

## 3. Personas en el escenario

- **Añadir:** en la pestaña Reparto de la barra lateral, arrastra a una persona al escenario o haz clic en ella.
- **Mover:** arrástrala. Con varias seleccionadas se mueven juntas. Las flechas del teclado mueven 1 unidad (con Mayús, 10).
- **Seleccionar:** clic, Mayús+clic para añadir, o arrastra un recuadro sobre el escenario. Ctrl+A selecciona todo.
- **Quitar de la página:** Supr o Retroceso. La persona sigue en el reparto de la canción.
- **Guías:** al arrastrar aparecen líneas cuando alguien queda alineado con otra persona. Si activas **Ajustar a la rejilla al mover** en Ajustes, las personas se colocan en la rejilla.

**Herramientas de formación.** Con varias personas seleccionadas aparece una barra encima del escenario. Los tres primeros botones son iconos; pasa el ratón por encima para ver su nombre:

![Siete personas seleccionadas con un recuadro y la barra de formación encima del escenario](images/formation.png)

| Botón                        | Qué hace                                                                         |
| ---------------------------- | -------------------------------------------------------------------------------- |
| **Alinear en fila**          | Pone a todas a la misma altura                                                   |
| **Alinear en columna**       | Pone a todas en la misma vertical                                                |
| **Distribuir uniformemente** | Misma distancia entre todas, manteniendo las de los extremos                     |
| **Figuras**                  | Coloca a las seleccionadas en círculo, arco, diagonal, uve, bloque o tresbolillo |
| **Quitar de la página**      | Saca a las seleccionadas de esta página                                          |

**Figuras.** La figura se coloca donde está la selección y su tamaño depende de cuántas personas hay, con espacio entre ellas. Cada persona conserva su orden (de izquierda a derecha o alrededor del círculo), así que nadie cruza el escenario para llegar a su sitio. Si no cabe, se reduce hasta caber.

- **Círculo**: empieza por el fondo.
- **Arco**: el centro al fondo y los extremos hacia el público.
- **Diagonal**: sigue la inclinación que ya tenía la selección.
- **Uve**: la punta hacia el público.
- **Bloque**: filas de frente al público; quien estaba delante sigue delante.
- **Tresbolillo**: como el bloque, pero cada fila se desplaza medio hueco y tiene una persona menos que la anterior, para que nadie quede justo detrás de otra y todo el mundo se vea desde el público.

Como todo, se deshace con Ctrl+Z.

## 4. Anotaciones

Las herramientas de la izquierda de la barra superior dibujan sobre el escenario:

| Herramienta | Tecla | Uso                                                |
| ----------- | ----- | -------------------------------------------------- |
| Seleccionar | V     | Seleccionar y mover                                |
| Texto       | T     | Haz clic y escribe; Esc o Ctrl+Enter para terminar |
| Flecha      | A     | Arrastra (Mayús: ángulos de 45°)                   |
| Línea       | L     | Arrastra (Mayús: ángulos de 45°)                   |
| Forma       | R     | Rectángulo o elipse (Mayús: proporcional)          |

Al seleccionar una anotación aparece una barra para cambiar color, grosor, discontinua, curva, relleno, tamaño de letra y orden. Ctrl+C y Ctrl+V copian personas y anotaciones a otra página.

## 5. Transiciones: página anterior, recorridos y animación

Tres botones de la barra superior ayudan a ver cómo se pasa de una página a la siguiente:

![Página 3 con la página anterior en círculos discontinuos y los recorridos; el de N está curvado y seleccionado, con su punto central](images/paths.png)

- **Ver página anterior** (O): muestra en círculos discontinuos dónde estaba cada persona en la página anterior.
- **Recorridos**: dibuja una línea discontinua desde la posición anterior de cada persona hasta la actual.
- **Animar** (activado por defecto): al cambiar de página, cada persona se desplaza desde donde estaba hasta su nueva posición; quien entra aparece poco a poco y quien sale se desvanece. También funciona en el modo presentación. Si el sistema tiene activado «reducir movimiento», no se anima.

**Curvar un recorrido.** Haz clic en un recorrido para seleccionarlo: se pinta en ámbar y aparece un punto en el centro. Arrástralo para curvar el recorrido, por ejemplo para rodear a otra persona. Para dejarlo recto, haz doble clic en él o pulsa Supr. La curva se guarda con la canción y sigue a la persona si la mueves.

**Recorridos en el PDF y las imágenes.** Hay dos formas de que salgan al exportar:

- Deja marcado **Recorridos** en el diálogo de exportación (lo está por defecto): cada página lleva las flechas desde la página anterior, en el color de cada persona y con sus curvas. No cambia la canción.
- Clic derecho en la página → **Crear flechas de recorrido**: los convierte en flechas de colores que se quedan en la página y se pueden editar como cualquier anotación (por ejemplo, para borrar alguna).

## 6. Reparto y biblioteca

En la vista **Reparto** gestionas las personas de la canción.

![Vista Reparto con la lista de personas, sus colores, si están por defecto y en cuántas páginas aparecen, los avisos de colores parecidos y la biblioteca a la derecha](images/cast.png)

- **+ Nueva persona**: nombre, iniciales (1–3 letras) y color. El lápiz edita y la papelera la quita de la canción.
- **Por defecto**: las personas marcadas aparecen en las páginas nuevas.
- **En pág. N** y **Aparece en**: si la persona está en escena en la página actual y en cuántas páginas sale.
- **Avisos**: Markbook avisa si dos personas tienen colores muy parecidos o las mismas iniciales. **Cambiar color** lo arregla en un clic.

La **biblioteca de personas** (panel derecho) guarda personas para usarlas en otras canciones:

- **Añadir**: trae a la canción a alguien de la biblioteca.
- **Guardar este reparto en la biblioteca**: guarda a todas las personas de la canción.
- **Importar personas desde CSV…**: añade personas desde un archivo con columnas `nombre,iniciales,color` (iniciales y color opcionales; se aceptan `,`, `;` o tabuladores y una fila de cabecera).
- **Copiar reparto de otra canción…**: elige un archivo `.markbook` y trae a sus personas.

Las personas que ya están en la canción (mismo nombre) no se duplican.

## 7. Ajustes de la canción

La vista **Ajustes** se aplica a todas las páginas, con una vista previa a la derecha.

![Vista Ajustes con el fondo del escenario, la rejilla, el texto del público y el tamaño y estilo de las personas](images/settings.png)

- **Fondo del escenario**: negro, una plantilla (**Escenario con marcas** o **Cuadrícula**), un color personalizado o una imagen PNG, JPG o SVG, que se guarda dentro de la canción. Cada página puede tener su propio fondo: clic derecho en la página → **Fondo de la página…**.
- **Escenario**: mostrar la rejilla (también con Ctrl+'), su tamaño, ajustar a la rejilla al mover y el texto del borde del público.
- **Personas**: tamaño de los círculos y estilo (círculo con iniciales o solo iniciales en color).

## 8. Exportar

### PDF (Ctrl+P)

El botón **Exportar PDF** abre las opciones, con una vista previa de la página actual.

![Diálogo Exportar a PDF con las opciones a la izquierda y la vista previa de la página 3](images/export-pdf.png)

| Opción                    | Valores                                                               |
| ------------------------- | --------------------------------------------------------------------- |
| **Páginas**               | Todas, la actual o un rango                                           |
| **Tamaño**                | 16:9 o A4 apaisado                                                    |
| **Letra y notas**         | Al lado del escenario, debajo o sin notas                             |
| **Leyenda del reparto**   | En cada página, solo en la primera o ninguna                          |
| **Calidad**               | Normal o alta (más nítida al ampliar, archivo más grande)             |
| **Recorridos**            | Flechas desde la página anterior, como en el editor                   |
| **Posiciones anteriores** | Círculos discontinuos donde estaba cada persona en la página anterior |
| **Modo ahorro de tinta**  | Fondo blanco y personas con borde, para imprimir                      |
| **Cabecera**              | Título de la canción y número de página                               |

El escenario ocupa todo el espacio posible: las notas usan solo el ancho que sobra, y si son largas, o si el reparto tiene más de 25 personas, la letra se hace más pequeña en lugar de reducir la imagen.

### Imágenes PNG

Menú de la canción → **Exportar imágenes PNG…**. Crea una carpeta con una imagen por página (`01 Entrada.png`, `02 …`), útil para compartir por móvil.

## 9. Modo presentación (F5)

El botón **Presentar** muestra las páginas a pantalla completa, para ensayar con un proyector o una tablet.

![Modo presentación: la página 1 a pantalla completa con su número y título](images/presentation.png)

| Tecla                      | Acción           |
| -------------------------- | ---------------- |
| → , Av Pág, espacio o clic | Página siguiente |
| ← , Re Pág o clic derecho  | Página anterior  |
| Inicio / Fin               | Primera / última |
| Esc                        | Salir            |

Al salir, el editor queda en la última página mostrada. Con **Animar** activado, las personas se desplazan a su nueva posición al cambiar de página.

## 10. Guardar e incidencias

- **Guardar** (Ctrl+S) y **Guardar como…** (Ctrl+Shift+S). Las canciones se guardan como archivos `.markbook`, uno por canción, con las imágenes de fondo dentro: basta con copiar ese archivo para llevar la canción a otro ordenador.
- Junto a los botones de arriba a la derecha se ve el estado: **Cambios sin guardar** o **Guardado hace…**.
- Mientras trabajas, Markbook guarda cada 30 s una copia de seguridad de los cambios sin guardar.
- Todo se puede deshacer con Ctrl+Z y rehacer con Ctrl+Shift+Z.
- Si cierras la ventana, cierras la canción o abres otra con cambios sin guardar, Markbook pregunta antes.

| Si…                                                 | Haz esto                                                                                           |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Markbook se cierra de golpe                         | Ábrelo de nuevo: ofrece **Recuperar** los cambios sin guardar                                      |
| Una canción reciente aparece como **no encontrado** | Se ha movido o borrado: ábrela desde su nueva carpeta con **Abrir canción**                        |
| «Se creó con una versión más nueva de Markbook»     | Instala la última versión desde **Releases**                                                       |
| Aparece **Canción reparada** al abrir               | Markbook corrigió datos incoherentes: revisa la canción y guárdala                                 |
| Dos personas se confunden en el escenario           | En **Reparto**, pulsa **Cambiar color** en el aviso                                                |
| El PDF sale con la letra muy pequeña                | Elige **Debajo** en **Letra y notas**, o **Solo la primera** en **Leyenda del reparto**            |
| No se puede guardar                                 | Comprueba que la carpeta existe y que tienes permiso; prueba con **Guardar como…** en otra carpeta |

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
| Ver página anterior                          | O                              |
| Exportar PDF                                 | Ctrl+P                         |
| Modo presentación                            | F5                             |
| Este manual                                  | F1                             |

## Checklist antes del ensayo

- [ ] Cada persona tiene un color fácil de distinguir (sin avisos en **Reparto**)
- [ ] Las páginas siguen el orden de la canción y tienen su título
- [ ] Los recorridos que se cruzan están curvados o explicados en las notas
- [ ] La canción está guardada (**Guardado** arriba a la derecha)
- [ ] El PDF se ha revisado en la vista previa y se ha enviado a la compañía
- [ ] El modo presentación se ha probado en el proyector o la tablet
