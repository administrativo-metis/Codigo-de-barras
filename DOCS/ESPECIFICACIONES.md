# Especificaciones de Cuenta Exprés

El lema de la aplicación es **Cuenta Lista · Cobro fácil**.

## 7 de diciembre de 2026

### Objetivo

Crear una aplicación web para registrar productos desde el celular y publicarla en GitHub Pages para poder abrirla desde ese dispositivo. Contar con una guía para crear y publicar la aplicación.

### Requisitos funcionales

1. **Escanear.** Leer códigos de barras con la cámara del celular.
2. **Identificar.** Mostrar la información del producto correspondiente al código escaneado.
3. **Consolidar.** Reunir la información de los productos en un registro a medida que se escanean.
4. **Revisar y corregir.** Agregar y editar en **Productos registrados**. Al final del listado, permitir seleccionar uno o varios productos y confirmar su eliminación.
5. **Exportar.** Incluir al final de **Productos registrados** la descarga de un archivo Excel con toda la información registrada.

### Repositorio de publicación

Guardar la aplicación en el repositorio público `administrativo-metis/Codigo-de-barras` y usarlo para publicar el sitio en GitHub Pages.

### Confirmación antes de registrar un producto

1. Después de leer el código, pausar el escaneo y mostrar una ventana con la información del producto antes de incorporarlo a la lista.
2. En esta ventana solo se puede editar la cantidad a agregar. **Agregar** registra el producto con esa cantidad. Si el código ya existe, se suma la cantidad confirmada al registro existente.
3. **Escanear otro producto** cierra la ventana, descarta la lectura pendiente y vuelve a activar la cámara.

### Facturas y configuración de empresa

1. Generar una factura PDF con los productos registrados. Mostrar el nombre, la cantidad y el precio total de cada producto en una tabla. Permitir ingresar el precio unitario en pesos colombianos y un descuento porcentual opcional, con el signo `%` fuera de la casilla. Mostrar el subtotal, el descuento aplicado en pesos y el total final calculado al actualizar el porcentaje.
2. Incluir el logo, nombre, teléfono y medio de pago de la empresa, además del nombre, teléfono, dirección y observaciones del cliente.
3. Incluir un campo separado de observaciones y recomendaciones para el pedido.
4. Mostrar al final los logotipos enlazados de las redes sociales configuradas y el mensaje comercial o eslogan de la empresa. Incluir un código QR que se pueda tocar o escanear para abrir la encuesta de satisfacción o calificación del servicio.
   En el PDF, situar los medios de pago debajo de las observaciones del pedido. En el pie, colocar los logotipos a la izquierda y el QR debajo, con **Cuenta Exprés** y **Cuenta Lista · Cobro fácil** en la columna derecha.
5. Ofrecer una configuración de empresa para cargar el logo y editar los datos, redes, eslogan y enlace de la encuesta. En GitHub Pages la configuración se guarda en el navegador del dispositivo que la administra.
6. Ubicar **Generar factura** debajo de los totales de productos, antes del listado. En la factura debe ser posible crear y guardar un cliente o buscar uno existente por nombre, teléfono o dirección. Reutilizar la empresa guardada en **Empresa** y usar el cliente seleccionado para el PDF. El directorio de clientes se guarda en el mismo navegador.

### Consecutivos, borradores e historial

1. Al generar y guardar una factura, asignar el siguiente consecutivo `FAC-000001`, mostrarlo en el PDF y vaciar el listado de productos para iniciar otra factura.
2. Permitir guardar una factura incompleta en borrador, incluidos los productos, el cliente seleccionado, los precios ingresados, el descuento y las observaciones. El borrador se conserva sin tomar un consecutivo.
3. Mostrar las facturas emitidas y los borradores en el menú **Documentos**. Desde allí se pueden volver a descargar los PDF y retomar borradores. Si se abre otro borrador mientras hay un pedido en el listado, guardar el pedido actual antes de cambiarlo.
4. Guardar el historial y el consecutivo en el navegador que emite la factura. El historial se empieza a registrar con esta función.

### Menú lateral e informes en Excel

1. Mover **Documentos** y **Empresa** a un menú lateral que se abre al tocar el ícono del menú y se desliza hacia la izquierda desde el borde derecho.
2. Añadir **Clientes** al menú. Mostrar el directorio, el historial de compras de cada cliente, los importes y los productos por factura.
3. Permitir descargar Excel por factura y por cliente. También ofrecer un consolidado de todas las facturas emitidas o de todos los clientes, con opción de limitarlo a un rango de fechas inclusivo en la zona horaria de Colombia.

### Finalización de facturas y registro manual

1. Mostrar el botón **Facturar** al final del formulario. Al pulsarlo, emitir y guardar la factura, descargar el PDF y dejar el listado listo para el siguiente pedido.
2. Permitir **Agregar manualmente** productos con o sin código de barras. Si el producto no tiene código o la cámara no puede leerlo, guardar el nombre y la cantidad dejando el código en blanco. Mantener separados los productos sin código, incluidos sus precios en los borradores.

### Varias razones sociales

1. Permitir crear y editar varias empresas desde **Menú → Empresas**. Cada una tiene su propia configuración y su propio consecutivo. Mantener la numeración y el historial de la empresa original.
2. Seleccionar la empresa al generar la factura y conservar esa selección al guardar y retomar un borrador.
3. Filtrar **Documentos** por una o varias empresas en simultáneo. Aplicar el filtro al listado de facturas, al de borradores y al Excel consolidado.
4. Identificar la razón social de cada compra en el historial de clientes y en las hojas de facturas y productos de sus Excel individuales y consolidados.

### Indicador del escáner

Mientras el escáner busca un código, mostrar el estado «Buscando código de barras…» y hacer que la barra verde recorra el marco de arriba abajo. Detener el movimiento cuando se detecte un código o se apague la cámara. Mantener la barra fija cuando el dispositivo tenga activada la reducción de movimiento.

### Cuentas por cobrar

1. En **Menú → Cuentas por cobrar**, mostrar el estado de las facturas emitidas con filtros de cliente y empresa. Mostrar cuánto se facturó, cuánto se cobró y el saldo pendiente de la selección.
2. Permitir registrar abonos o el pago total de cada factura, con fecha, medio de pago seleccionado en una lista desplegable y referencia opcional. Actualizar el estado a **Pendiente**, **Pago parcial** o **Pagada** según el saldo. Mostrar el medio de pago en el historial y en el Excel. Para los pagos guardados antes de este cambio, mostrar **Sin registrar** como medio de pago.
3. Exportar en Excel el estado de cuenta de la selección, con resumen por cliente y empresa, detalle de facturas y movimientos de pago. Los pagos se guardan en el navegador junto con las facturas.
4. Ordenar las opciones del menú lateral como **Empresas**, **Clientes**, **Documentos** y **Cuentas por cobrar**.
5. Mostrar en **Clientes → Ver historial** las tarjetas de **Facturado**, **Cobrado** y **Saldo pendiente**, calculadas para las facturas incluidas en el periodo seleccionado.
6. Mostrar **Ganancia** en **Cuentas por cobrar** con los mismos filtros. Calcular el importe facturado después de descuentos menos el costo de compra por todas las unidades. Guardar el costo vigente al emitir la factura, mostrar por separado las facturas sin un costo completo y mantener los costos fuera del PDF, del perfil de cliente y de los archivos de exportación.

### Inventario y ventas por empresa

1. Permitir una carga inicial opcional de existencias en **Menú → Empresas**, al crear la empresa o al editarla mientras no haya cargado un Excel antes. Validar el archivo antes de guardar y sumar sus cantidades al inventario registrado, conservando las ventas previas. Ofrecer una plantilla con **Grupo**, **Nombre**, **Cantidad**, **Descripción**, **Fecha de vencimiento**, **Empresa** y **Código de barras**. Aceptar plantillas anteriores de **Producto** y **Stock**.
2. Mostrar por producto el stock cargado, las unidades vendidas desde la carga y el stock disponible. Descontar ventas a partir de las facturas emitidas para esa empresa. Hacer coincidir primero por código. Si falta el código de una de las partes, usar un nombre coincidente y único en el inventario.
3. Informar aparte las ventas sin una coincidencia en inventario. Mostrar una lista de productos por grupos con su empresa, descripción, vencimiento y cantidades. Permitir filtrar por empresa y grupo y buscar por nombre o código. Mantener las entradas, el stock y las ventas por empresa en el navegador.
4. En **Inventario → Agregar al stock**, permitir crear productos o sumar unidades a productos existentes de la empresa seleccionada. Conservar los descuentos de las ventas previas y evitar que las ventas anteriores a la entrada de un producto nuevo le descuenten unidades.
5. Junto al campo **Código de barras**, mostrar un botón de cámara. Al leer un código, apagar la cámara y completar el campo para que la persona confirme la entrada con **Guardar entrada**.
6. En **Revisar producto**, ofrecer **Crear producto** cuando el código sea nuevo para alguna empresa. Desplegar los campos de empresa, nombre, código leído, grupo, cantidad inicial, descripción y vencimiento. Guardar en inventario y mantener la revisión disponible para decidir si se agrega a la venta. Incluir una **X** para volver a la pantalla principal.
7. Permitir un **Precio de compra** interno por unidad, en pesos colombianos, al crear o reponer un producto, al editar el precio desde su ficha y al usar la plantilla de Excel.
8. Agregar **Origen** como dato interno al crear productos, ingresar stock, editar la ficha o importar el Excel inicial. Mantenerlo fuera de la factura, el perfil del cliente y los reportes para compartir.

### Ventas por catálogo

1. Permitir escoger productos con existencias desde **Productos registrados → Agregar manualmente → Buscar en inventario**. Buscar por nombre o código, mostrar la cantidad disponible y usar la empresa del inventario para facturar.
2. En la confirmación de un código escaneado, ofrecer **Descontar de stock** y **Pedido para este cliente**. Verificar el stock de la empresa al facturar las unidades marcadas para descuento. En el editor manual, permitir ajustar cuántas unidades del producto corresponden a un encargo.
3. Combinar en una factura las unidades del inventario y las unidades compradas por encargo. Para un mismo código, facturar la cantidad total en una línea y descontar solo las unidades que salen del inventario. Conservar esta distribución en borradores y mostrarla en el control interno. La factura del cliente muestra el producto y la cantidad total.
4. Al seleccionar **Pedido para este cliente**, habilitar solo el registro para la venta y ocultar **Crear producto**. Mostrar esas unidades con origen **Pedido para este cliente** en **Ventas fuera del inventario**, aun si la empresa todavía no tiene stock.

### Reportes en Excel

1. En **Inventario**, permitir descargar el stock actual con el detalle de los productos que coincidan con la empresa, el grupo y la búsqueda. Incluir código, nombre, descripción, vencimiento, unidades ingresadas, vendidas de stock y disponibles.
2. Agregar **Reportes** al menú principal para descargar **Clientes**, **Documentos**, **Cuentas por cobrar** e **Inventario** con fechas Desde y Hasta opcionales y filtro de empresa. Para los primeros tres reportes, filtrar por fecha de emisión de las facturas. Conservar todos los pagos de cada factura incluida al calcular su saldo en cuentas por cobrar.
3. Para **Inventario**, ofrecer filtro por grupo. Incluir siempre el stock actual de la selección y, si se indican fechas, una hoja con las unidades vendidas de stock en ese periodo. Mantener los precios de compra, la ganancia y el origen interno fuera de los archivos descargables.
