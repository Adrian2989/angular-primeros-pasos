# DBZ · Gestor de personajes

Proyecto educativo de Angular basado en el repositorio de Adrian2989.
Permite crear, editar, buscar y eliminar personajes con nombre y nivel de poder.

## Ejecutar
1. Instala las dependencias con `npm ci`.
2. Inicia la aplicación con `npm start`.
3. Abre la dirección que indique Angular, normalmente http://localhost:4200.

El proyecto conserva Angular 15 del repositorio original. Para contribuciones se recomienda
Node.js 18 y npm 9, compatibles con esa versión. Node.js 18 es una versión histórica:
antes de un despliegue público, planifica la actualización de Angular y Node a versiones mantenidas.

## Comportamiento
- Los cambios se guardan en localStorage en este navegador y origen; no hay servidor ni sincronización.
- El nombre debe contener de 1 a 80 caracteres después de quitar espacios al principio y al final.
- El poder debe ser un entero entre 0 y 9007199254740991.
- Buscar no distingue mayúsculas de minúsculas.
- Cancelar una edición conserva los datos originales.
- Si el almacenamiento está bloqueado o lleno, se avisa y los cambios se conservan solo durante la sesión.
- Si el contenido guardado está dañado, se muestran los ejemplos y un aviso. Un cambio posterior reemplaza ese contenido.
- Eliminar es inmediato. No existe papelera.
- Bootstrap se carga desde un CDN y requiere conexión para mostrar sus estilos.

## Verificar
- Compilación: `npm run build`.
- Pruebas: `npm test -- --watch=false --browsers=ChromeHeadless`.

Las pruebas cubren almacenamiento, recuperación ante errores, validación, búsqueda,
alta, edición, cancelación y eliminación desde los controles de la aplicación.

## Colaborar
Consulta [CONTRIBUTING.md](CONTRIBUTING.md).
Esta copia prepara mejoras para que el mantenedor original las revise: no implica que las haya aceptado.

## Licencia
No se encontró un archivo de licencia en el repositorio original al preparar esta copia.
El propietario debe elegir y aprobar una licencia antes de presentar el proyecto como software de código abierto con permisos de reutilización explícitos.
