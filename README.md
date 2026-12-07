# Código de barras

Aplicación web para registrar productos con la cámara del celular y exportar el registro a Excel. Los datos se guardan en el navegador de cada dispositivo.

## Usar la aplicación

1. Abre el sitio por HTTPS en tu celular. Pulsa **Activar cámara**, permite el acceso y centra el código en el marco. También puedes escribir el código y pulsar **Buscar**.
2. La aplicación consulta el catálogo de alimentos de [Open Food Facts](https://world.openfoodfacts.org/) para rellenar nombre, marca y presentación cuando están disponibles. La consulta envía el código al catálogo y requiere Internet. Si el producto no aparece, el código queda guardado para completarlo con el botón de edición.
3. Cada lectura de un código ya registrado suma una unidad. Para escanear otra unidad del mismo producto, retira el código del marco durante al menos un segundo y vuelve a mostrarlo. Si tienes varias unidades, también puedes cambiar su cantidad en **Vista previa**.
4. Pulsa **Vista previa** para agregar, editar o eliminar productos. Selecciona **Descargar Excel** para obtener el archivo `.xlsx`. Los códigos se exportan como texto y conservan sus ceros iniciales.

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
