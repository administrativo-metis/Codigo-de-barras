# Especificaciones de la aplicación de códigos de barras

## 7 de diciembre de 2026

### Objetivo

Crear una aplicación web para registrar productos desde el celular y publicarla en GitHub Pages para poder abrirla desde ese dispositivo. Contar con una guía para crear y publicar la aplicación.

### Requisitos funcionales

1. **Escanear.** Leer códigos de barras con la cámara del celular.
2. **Identificar.** Mostrar la información del producto correspondiente al código escaneado.
3. **Consolidar.** Reunir la información de los productos en un registro a medida que se escanean.
4. **Revisar y corregir.** Incluir un botón **Vista previa** desde el cual se pueda agregar, editar y eliminar información del registro.
5. **Exportar.** Después de revisar el registro, generar un archivo Excel con toda la información registrada.

### Repositorio de publicación

Guardar la aplicación en el repositorio público `administrativo-metis/Codigo-de-barras` y usarlo para publicar el sitio en GitHub Pages.

### Confirmación antes de registrar un producto

1. Después de leer el código, pausar el escaneo y mostrar una ventana con la información del producto antes de incorporarlo a la lista.
2. En esta ventana solo se puede editar la cantidad a agregar. **Agregar** registra el producto con esa cantidad. Si el código ya existe, se suma la cantidad confirmada al registro existente.
3. **Escanear otro producto** cierra la ventana, descarta la lectura pendiente y vuelve a activar la cámara.
