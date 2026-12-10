# Cuenta Exprés

**Cuenta Lista · Cobro fácil**

Aplicación web para registrar productos con la cámara del celular y exportar el registro a Excel. Los datos se guardan en el navegador de cada dispositivo.

## Usar la aplicación

1. Abre el sitio por HTTPS en tu celular. Pulsa **Activar cámara**, permite el acceso y centra el código en el marco. También puedes escribir el código y pulsar **Buscar**.
2. La aplicación consulta el catálogo de alimentos de [Open Food Facts](https://world.openfoodfacts.org/) para mostrar nombre, marca y presentación cuando están disponibles. La consulta envía el código al catálogo y requiere Internet.
3. En la ventana **Revisar producto**, ajusta la cantidad y pulsa **Agregar** para guardarla. Si el código ya está en la lista, se suma la cantidad confirmada. Si el catálogo no encontró el producto, puedes agregar el código y completar los datos en **Productos registrados**. Pulsa **Escanear otro producto** para descartar la lectura y volver a activar la cámara.
4. Usa **Agregar manualmente** en **Productos registrados** para registrar un producto sin usar la cámara. Deja el código en blanco si el producto no tiene uno o no puedes leerlo. Al final del listado, usa **Eliminar productos** para seleccionar y confirmar cuáles quitar, o **Descargar Excel** para obtener el archivo `.xlsx`. Los códigos se exportan como texto y conservan sus ceros iniciales.

El registro queda en el navegador que usaste. Borrar los datos del sitio elimina ese registro. Descarga el Excel si necesitas conservar una copia o compartirla.

## Desarrollo local

Con Node.js 24, ejecuta desde el repositorio:

```sh
npm ci
npm run dev
```

Abre la dirección local que muestra Vite en el mismo equipo. Para probar la cámara desde otro dispositivo, usa una URL HTTPS como la de GitHub Pages.

## Publicar en GitHub Pages

1. Confirma que los archivos estén en la rama `main` del repositorio en GitHub.
2. En el repositorio, abre **Settings → Pages**. En **Build and deployment → Source**, selecciona **GitHub Actions**. Se requiere acceso de administración. Si el repositorio es privado y Pages no está disponible, consulta el plan y las políticas de GitHub de tu organización. Revisa también la visibilidad del sitio antes de activarlo.
3. Abre **Actions → Publicar en GitHub Pages → Run workflow**, selecciona `main` y ejecuta el flujo. Las próximas actualizaciones de `main` activarán el despliegue automáticamente.
4. Cuando termine, abre la URL que muestra **Settings → Pages** y comprueba el permiso de la cámara desde tu celular. Si se usa un dominio personalizado, habilita **Enforce HTTPS**.

El flujo instala con `npm ci`, compila con `npm run build` y publica el directorio `dist`.

## Generar facturas

1. En **Menú → Empresas**, usa **Nueva empresa** para registrar otra razón social. El selector **Empresas guardadas** permite editar el teléfono, medio de pago, logo, redes, eslogan y enlace HTTPS de la encuesta de cada empresa.
2. Registra los productos del pedido y pulsa **Generar factura**. Elige la **Empresa que factura** y crea o selecciona un cliente. Completa los precios unitarios en COP y, si aplica, escribe el número del descuento junto al signo `%`. Puedes añadir observaciones o recomendaciones del pedido.
3. Pulsa **Facturar**. La app guarda la factura con el siguiente consecutivo de la empresa elegida, descarga el PDF y deja vacío el listado de productos. El código QR y los enlaces de redes se pueden tocar en un lector de PDF compatible.

Pulsa **Guardar borrador** para conservar una factura incompleta. Desde **Documentos** puedes volver a abrirla o descargar una factura emitida. Al abrir otro borrador, la aplicación guarda el pedido que tenías en el listado. El historial y el consecutivo se guardan en el mismo navegador.

Las empresas, sus consecutivos y el directorio de clientes se guardan en el mismo navegador. La empresa original conserva su consecutivo y las razones sociales nuevas empiezan en `FAC-000001`.

## Consultar y exportar el historial

- En **Menú → Documentos**, marca una o varias empresas para filtrar facturas y borradores. Descarga una factura en PDF o Excel, o usa **Descargar consolidado Excel** para exportar las facturas y productos que coincidan con los filtros.
- En **Menú → Clientes**, abre **Ver historial** para consultar las compras del cliente y sus productos. El Excel individual o consolidado identifica la empresa que facturó cada compra y cada producto.
- Las fechas **Desde** y **Hasta** se aplican de forma inclusiva según la fecha de emisión en Colombia. Si dejas las dos vacías se exporta todo el historial. Los clientes sin compras se incluyen en el directorio y en el Excel completo.

## Cuentas por cobrar

En **Menú → Cuentas por cobrar**, elige un cliente o una empresa para ver lo facturado, lo cobrado y el saldo pendiente. Usa **Registrar pago** para anotar un abono o **Usar saldo completo** para llenar el valor restante. Selecciona en el desplegable el medio por el que recibiste el dinero. El historial conserva el importe, la fecha, el medio de pago y la referencia de cada movimiento.

**Descargar estado de cuenta** exporta la selección actual, con hojas de resumen, facturas y pagos. Las facturas previas con saldo aparecen pendientes hasta que registres el pago correspondiente. Los movimientos se guardan en el mismo navegador.

La tarjeta interna **Ganancia** suma lo facturado después del descuento menos el costo de compra registrado al emitir cada factura. Las facturas sin costo para alguno de sus productos quedan pendientes de cálculo.

## Inventario y ventas

En **Menú → Empresas**, puedes cargar un Excel inicial al crear la empresa o al editarla más adelante, si todavía no ha hecho esa carga. La plantilla incluye **Grupo**, **Nombre**, **Cantidad**, **Descripción**, **Fecha de vencimiento**, **Empresa** y **Código de barras**. **Nombre** y **Cantidad** son obligatorios. Usa cantidades enteras, fechas de Excel o en formato DD/MM/AAAA y, para códigos con ceros iniciales, celdas de texto. Si completas **Empresa**, usa la razón social que estás guardando.

El archivo se aplica al guardar la empresa y suma sus cantidades a las existencias ya registradas. Las facturas posteriores descuentan las unidades coincidentes. El código tiene prioridad y los nombres únicos ayudan a identificar productos cuando falta un código. Las ventas sin coincidencia aparecen aparte. Los datos quedan guardados en el mismo navegador.

Desde **Inventario**, selecciona la empresa, consulta la lista por grupos y usa el buscador o el filtro de grupo. Usa **Agregar al stock** para registrar productos nuevos o sumar las unidades recibidas en cada pedido. Para reponer un producto con código, puedes indicarlo o escanearlo. Se guarda una fecha de vencimiento por producto. Puedes actualizarla al registrar una entrada.

Registra el **Precio de compra** en pesos por unidad desde la ficha del producto, al ingresar stock o en la plantilla de stock inicial. El precio se usa en las cuentas internas y se mantiene fuera de la factura, del perfil del cliente y de los Excel de reportes.

Registra el **Origen** de las existencias en la ficha, al agregar stock o en el Excel inicial. Es un dato interno.

Al confirmar un escaneo para facturar, elige **Descontar de stock** o **Pedido para este cliente**. Los pedidos se registran para la factura y aparecen con el origen **Pedido para este cliente** en **Ventas fuera del inventario**. También puedes seleccionar existencias desde **Agregar manualmente → Buscar en inventario**. La factura combina las cantidades de un mismo código en una línea. Solo las unidades de stock reducen las existencias.

## Reportes en Excel

**Inventario → Descargar stock en Excel** exporta los productos que coinciden con la empresa, el grupo y la búsqueda. En **Menú → Reportes**, puedes elegir **Clientes**, **Documentos**, **Cuentas por cobrar** o **Inventario** y aplicar los filtros desde un solo lugar. Las fechas usan la emisión de las facturas. En **Inventario**, las fechas agregan una hoja de ventas de stock del periodo y la hoja principal muestra las existencias actuales.
