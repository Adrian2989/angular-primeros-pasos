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
  El formulario comprueba también el texto escrito para rechazar fracciones que el modelo
  numérico redondearía, como `1.00000000000000001` o `1e-324`. Conserva los enteros exactos,
  incluidos `1.000` y `100e-2`. Esta comprobación del texto se aplica al formulario;
  no cambia el analizador de copias JSON. Consulta [la validación de precisión](docs/precision-poder-formulario.md).
- Al intentar guardar datos inválidos, el formulario señala el error de cada campo y enfoca
  el primero que necesita corrección. Los mensajes se actualizan mientras corriges los valores,
  sin borrar el borrador. Los lectores de pantalla pueden asociar cada error con su campo.
  Los mismos criterios se aplican al formulario, al almacenamiento y a las importaciones.
- Buscar no distingue mayúsculas ni tildes y admite varias palabras en cualquier orden:
  `rio jose` encuentra `José del Río`. Cada palabra debe aparecer en el nombre y puede
  coincidir con una parte de él. Los espacios repetidos se ignoran; la búsqueda vacía no limita
  por nombre. La letra `ñ` sigue siendo distinta de `n`. Los nombres guardados no se modifican.
  Estas reglas se aplican también al volver a un personaje después de editarlo o recuperarlo.
- **Filtrar por poder** permite aplicar límites mínimo y máximo incluidos. Puedes dejar uno
  vacío o usar ambos iguales para un poder exacto. Solo admite enteros de 0 a 9007199254740991.
  **Aplicar rango** combina el rango con la búsqueda y la ordenación sobre todo el equipo y vuelve
  a la primera página. Escribir en los campos no cambia el rango aplicado; si hay un error, se
  conserva el filtro anterior y se enfoca el límite que necesita corrección.
  **Quitar filtro de poder** limpia solo el rango y sus campos, conservando la búsqueda, el orden
  y el borrador del personaje. El rango no se guarda al recargar ni limita la copia JSON del equipo.
- El listado muestra hasta 20 personajes por página. **Anterior** y **Siguiente** permiten
  recorrer todos los resultados. **Primera**, **Última** e **Ir a página** permiten saltar
  directamente sin recorrer páginas intermedias, con un contador de rango y página.
  Estos controles aparecen cuando hay varias páginas y el foco pasa al resumen tras navegar.
  Conservan la búsqueda, el orden y el borrador del formulario. Buscar u ordenar vuelve
  a la primera página y se aplica al equipo completo. Al editar o recuperar un personaje se
  muestra su página si coincide con la búsqueda y el rango de poder. Eliminar el último personaje de una página
  vacía vuelve a la página anterior. La página seleccionada no se guarda al recargar.
  La opción **Descargar copia JSON** incluye todo el equipo, no solo la página visible.
- **Ordenar por** permite ver el listado por nombre (A a Z o Z a A), por poder
  (mayor a menor o menor a mayor) o en su orden original. Se combina con la búsqueda.
  Los nombres siguen la ordenación del español y los números del nombre se ordenan naturalmente
  (por ejemplo, Android 2 antes que Android 10). Los empates conservan el orden original.
  La selección cambia solo la vista: no modifica el orden guardado ni las copias de seguridad,
  y vuelve a **Orden original** al recargar la página.
- Cancelar una edición conserva los datos originales.
- **Descartar borrador** restablece el formulario sin modificar el equipo. Pide confirmación
  si hay cambios: rechazarla conserva lo escrito; aceptarla devuelve el foco al nombre.
  Al agregar vuelve al nombre vacío y poder 0; al editar recupera los valores del personaje
  seleccionado y mantiene el modo de edición. Conserva filtros, orden e historial.
  Los cambios del equipo pendientes de guardado se mantienen y siguen protegidos al salir.
  También permite limpiar errores de un formulario inicial sin cambios, sin pedir confirmación.
  Consulta [el flujo de descarte](docs/descartar-borrador.md).
- Tras agregar o editar un personaje, **Mostrar a…** permite localizar el último personaje
  guardado, aunque esté oculto por los filtros o en otra página. Quita la búsqueda y el rango
  de poder (también sus campos pendientes), conserva la ordenación y enfoca el botón **Editar**
  de ese personaje. No cambia los datos del equipo ni descarta el borrador de otro personaje.
  El acceso se actualiza solo tras un guardado aceptado y se retira al eliminar ese personaje
  o cargar otra versión del equipo. No se conserva al recargar la página.
- Si el navegador no permite guardar cambios del equipo, aparece **Reintentar guardado**.
  El botón guarda el equipo completo de la sesión cuando el almacenamiento vuelve a estar disponible,
  sin modificar el formulario ni el historial de eliminaciones. No incluye los borradores del formulario.
  Si otra pestaña cambió los datos guardados, se bloquea el reintento para evitar sobrescribirlos.
  Puedes descargar una copia JSON antes de cargar la versión guardada o cerrar la página.
  También se solicita el aviso nativo de salida mientras haya cambios del equipo pendientes de guardar.
- Si hay cambios en el formulario, se pide confirmar antes de descartarlos al cambiar de
  personaje, cancelar, eliminar el personaje en edición o cargar la versión guardada.
  Rechazar mantiene el borrador, incluso si todavía contiene errores. Pulsar **Editar** otra vez
  en el mismo personaje solo enfoca el formulario y no lo reinicia. Buscar, ordenar o cambiar
  de página conserva el borrador y no pide confirmación. Guardar correctamente o volver a los
  valores originales deja el formulario sin cambios pendientes.
  Al cerrar o recargar se solicita el aviso nativo del navegador si hay un borrador. Su aparición
  depende del navegador y de la interacción previa: no guarda el borrador ni garantiza su recuperación.
  Las copias de seguridad contienen el equipo de la aplicación, no el borrador del formulario.
- Al pulsar **Editar**, el foco pasa al nombre del personaje en el formulario.
  Al guardar o cancelar, vuelve al botón **Editar** de ese personaje, aunque el listado
  haya cambiado de orden. Si el personaje queda fuera de la búsqueda, vuelve al buscador.
  Cargar la versión guardada después de un conflicto también lleva el foco al buscador.
  El foco no cambia durante la escritura ni cuando se rechaza un guardado.
- Si el almacenamiento está bloqueado o lleno, se avisa y los cambios se conservan solo durante la sesión.
- Si al iniciar el contenido guardado está dañado, se muestran ejemplos y se bloquean las
  operaciones que modificarían el equipo. **Descargar contenido original** conserva el texto
  leído al iniciar esta sesión en `dbz-contenido-original.txt`; no garantiza un JSON importable.
  Comprueba la descarga antes de reemplazarlo. Puedes reparar los datos y usar **Cargar versión
  guardada**, o elegir **Reemplazar contenido por ejemplos** con confirmación. Este reemplazo
  sobrescribe el original y no tiene deshacer; se rechaza si otra pestaña cambió el contenido.
  Una colección vacía válida (`[]`) sigue vacía. Consulta [la recuperación de datos ilegibles](docs/recuperacion-almacenamiento.md).
- Eliminar es inmediato. **Deshacer última eliminación** recupera hasta las últimas 20
  eliminaciones de esta sesión, de la más reciente a la más antigua, con su identificador,
  nombre, poder y posición. Los personajes recuperados se guardan en el navegador.
  El historial de recuperación se pierde al recargar o cerrar la página. No existe papelera permanente.
  **Recuperar todas** restaura de una vez las eliminaciones todavía disponibles (hasta 20),
  en el mismo orden que deshacerlas una a una. Conserva los identificadores, las ediciones y
  altas posteriores, y guarda el resultado una sola vez. No descarta el borrador del formulario.
  Mantiene los filtros y muestra la página de un personaje recuperado que coincida con ellos;
  si alguno queda oculto, lo indica. Si otra pestaña cambió la versión guardada, rechaza toda
  la recuperación sin consumir el historial. Si falla el almacenamiento, el equipo restaurado
  permanece en la sesión y puede guardarse con **Reintentar guardado** o descargarse como copia.
- Bootstrap 5.3.9 se instala con npm y sus estilos se incluyen en la compilación de la aplicación.
  La aplicación y las pruebas usan los mismos estilos, sin pedir una hoja de estilos a un CDN.
  `npm ci` necesita acceso al registro al preparar las dependencias; después, los estilos se sirven
  desde el mismo origen que la aplicación. Esto no añade instalación sin conexión ni recuperación
  de la aplicación si el servidor no está disponible.

## Cambios en varias pestañas

Si otra pestaña cambia el equipo guardado, la aplicación avisa y pausa las altas,
ediciones, eliminaciones, importaciones y recuperaciones. Comprueba la versión almacenada
antes de cada modificación, incluso si todavía no llegó el aviso del navegador.
El formulario conserva lo escrito cuando un guardado se rechaza.

Puedes descargar una copia del equipo de esta pestaña antes de pulsar **Cargar versión guardada**.
Ese botón reemplaza la vista por la versión guardada, borra el formulario y reinicia el historial
de eliminaciones. Si el equipo tiene cambios que solo están en la sesión, pide confirmación
antes de descartarlos, incluso con el formulario vacío. Si también hay un borrador, un solo aviso
explica ambas pérdidas. Cancelar conserva el equipo, el borrador y el historial para poder descargar
una copia del equipo. La copia JSON no incluye el borrador. Confirmar solo los descarta si la carga
se completa correctamente. No mezcla automáticamente cambios. Si otra pestaña borró el almacenamiento,
se carga un equipo vacío. Si los datos nuevos están dañados, se conserva esta vista y aparece un aviso.
Si no se puede leer el almacenamiento, se permite seguir trabajando solo en memoria y no se escribe en él.

Esta comprobación detecta versiones desactualizadas; localStorage no ofrece una transacción
entre pestañas. Dos escrituras exactamente simultáneas aún pueden entrar en conflicto.

## Copias de seguridad

Pulsa **Descargar copia JSON** para guardar el equipo en un archivo. Si el equipo supera
los límites de un archivo, se prepara una copia en varias partes con
botones para descargarlas una a una. Cada parte contiene hasta 10000 personajes y ocupa como
máximo 1 MiB, en el mismo formato importable. Conserva todas las partes y abre cada una para
restaurar el equipo completo. Desactiva **Omitir duplicados por nombre y poder** en cada archivo
si quieres conservar los personajes repetidos. Las partes son una copia del momento en que
se prepararon; si el equipo cambia, prepara otra copia completa. «Descarga solicitada» indica
que se pidió la descarga, no que el navegador haya guardado el archivo.
Para recuperar una copia,
elige el archivo en **Abrir una copia**, revisa la vista previa y confirma **Agregar personajes**.
Cancelar no modifica tu equipo. El archivo se lee localmente y no se envía a un servidor.
La vista previa permite revisar todos los registros del archivo en páginas de 20, con **Primera**,
**Anterior**, **Ir a página de la copia**, **Siguiente** y **Última**. Al navegar se enfoca el resumen
de la página; abrir otro archivo o cancelar reinicia la vista. Esta paginación solo sirve para revisar:
**Agregar** procesa el archivo completo, respetando la opción de omitir duplicados, no solo la página visible.
Durante una lectura pendiente puedes pulsar **Cancelar lectura**: se ignora su resultado aunque
termine más tarde. Al cancelar, el foco vuelve a **Abrir una copia**. Al confirmar una importación,
el foco pasa al mensaje de resultado; si falla, pasa al error y la vista previa se conserva.
Tras leer el archivo, el foco va al encabezado de vista previa o al error solo si sigues en el
selector de archivo. Si te desplazaste a otro control durante la lectura, no interrumpe ese trabajo.

La importación agrega personajes con identificadores nuevos y conserva los existentes.
Por defecto, **Omitir duplicados por nombre y poder** evita agregar registros ya presentes en el
equipo y repeticiones dentro del archivo. Compara el nombre exacto sin espacios iniciales o finales
y el poder; distingue mayúsculas y acentos. Un nombre igual con otro poder se agrega como otro personaje,
sin actualizar el existente. La vista previa muestra cuántos se agregarán y se omitirán, y se recalcula
si cambia el equipo antes de confirmar. Si todos existen, no se permite importar. Puedes desactivar
la opción para agregar copias repetidas; se vuelve a activar al abrir otro archivo.
Se rechaza el archivo completo si algún
personaje es inválido, si supera 1 MiB o si contiene más de 10000 personajes. Las copias
vacías se pueden descargar y previsualizar, pero no modifican el equipo. Los mismos límites
se aplican a cada archivo exportado. Solo se admite el formato `dbz-characters`, versión `1`.
Conserva tus archivos descargados: borrar los datos del navegador también elimina el equipo local.

## Verificar
- Compilación: `npm run build`.
- Pruebas: `npm test -- --watch=false --browsers=ChromeHeadless`.

Las pruebas cubren almacenamiento, recuperación ante errores, validación, búsqueda,
alta, edición, cancelación y eliminación desde los controles de la aplicación.
GitHub ejecuta instalación, compilación y pruebas en las propuestas hacia `main` y al
incorporarlas. Consulta [la verificación automática](docs/verificacion-automatica.md) para
el entorno utilizado y su alcance respecto a Angular 15.

## Colaborar
Consulta [CONTRIBUTING.md](CONTRIBUTING.md).
Esta copia prepara mejoras para que el mantenedor original las revise: no implica que las haya aceptado.

## Licencia
No se encontró un archivo de licencia en el repositorio original al preparar esta copia.
El propietario debe elegir y aprobar una licencia antes de presentar el proyecto como software de código abierto con permisos de reutilización explícitos.
