# Descargar resultados filtrados

La sección de copias ofrece **Descargar N resultados** además de **Descargar copia
JSON**. La primera opción exporta todos los personajes que coinciden con la
búsqueda y el rango de poder aplicados, en el orden actual y de todas las páginas.
La segunda conserva su comportamiento de copiar el equipo completo.

Los resultados usan el mismo formato JSON importable y los límites de 1 MiB y
10000 personajes por archivo. Si hacen falta varias partes, debes descargar cada
una. Los nombres `dbz-resultados.json` y `dbz-resultados-parte-N-de-M.json`
distinguen esta selección de una copia de todo el equipo. El aviso de selección
explica que no sustituye una copia completa.

Las partes pertenecen a la selección del momento de prepararlas. Cambiar el equipo,
los filtros o el orden no altera los archivos pendientes: prepara otra descarga
si necesitas la selección actualizada. No se inicia una descarga de selección vacía.
Los borradores del formulario no se incluyen.

Exportar no modifica el equipo, su orden guardado, el historial ni los filtros.
La selección se obtiene solo al pulsar el botón; actualizar la pantalla no crea
una copia completa de los resultados. Las partes pueden restaurarse con el flujo
de importación habitual, incluyendo su opción de omitir duplicados.
