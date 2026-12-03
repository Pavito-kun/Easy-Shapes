# Easy Shapes

Plugin para Blockbench 5 que genera cajas, esferas, cilindros, conos, pirámides y anillos. Funciona en escritorio y en la versión web.

## Instalación y uso

1. Abre **Plugins / Complementos → Cargar plugin desde URL**, pega el siguiente enlace y confirma la instalación:

   `https://raw.githubusercontent.com/Pavito-kun/Easy-Shapes/main/easy_shapes.js`

   Si ya descargaste el archivo, también puedes elegir **Cargar plugin desde archivo** y seleccionar `easy_shapes.js`.
2. Abre un proyecto de modelado en modo **Edición**. Si quieres insertar la forma en un grupo, selecciónalo.
3. En **Herramientas → Easy Shapes: crear forma…**, elige la forma, sus dimensiones y la posición de su centro (X, Y, Z).
4. Ajusta el detalle y comprueba la vista previa. Pulsa **Crear**. Puedes deshacer la creación completa con **Ctrl+Z** o **Cmd+Z**.

## Compatibilidad

El plugin consulta las capacidades del formato activo. Si admite mallas, genera una malla editable con UV y permite elegir cubos cuando el proyecto también los admite. En formatos de cubos, construye una aproximación escalonada. Las piezas contiguas se combinan en prismas para reducir el número de elementos. El contador del diálogo indica cuántos se crearán.

En formatos con dimensiones enteras, la resolución también depende del tamaño de la forma. Para obtener curvas más detalladas, aumenta sus dimensiones. El anillo queda en el plano XZ y el vértice de los conos y pirámides apunta hacia +Y. Puedes girar el resultado desde el editor si el formato admite rotación.

Los proyectos de imagen y los formatos con geometría fija, como las skins sin modo Edición, no permiten añadir formas 3D. No se necesita Easy Outline.
