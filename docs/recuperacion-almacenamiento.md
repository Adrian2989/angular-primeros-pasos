# Equipo guardado ilegible

Si al iniciar la aplicación el contenido de `dbz.characters.v1` no es JSON válido
o no cumple el esquema del equipo, se muestran personajes de ejemplo y se bloquean
las operaciones que modificarían el equipo. El contenido original se conserva.

La sección de recuperación permite:

- Descargar el texto original en `dbz-contenido-original.txt` para revisarlo. Este
  archivo conserva el texto almacenado; no es una copia JSON importable garantizada.
  Comprueba que se haya guardado antes de reemplazar los datos.
- Cargar la versión guardada después de repararla. Si sigue siendo inválida,
  la aplicación mantiene la protección.
- Reemplazar el contenido por los ejemplos mostrados, únicamente después de una
  confirmación. Esta acción sobrescribe el original y no tiene deshacer.

Antes de reemplazar se comprueba que otra pestaña no haya cambiado el contenido.
Si cambió, se rechaza el reemplazo y se solicita cargar la versión guardada.
Si el navegador no permite leer o escribir, el original sigue protegido y se
puede volver a intentar. Un equipo vacío válido (`[]`) se mantiene vacío.

La descarga corresponde al contenido leído al iniciar esta sesión, no a cambios
posteriores de otra pestaña. Los datos se procesan en el dispositivo.
