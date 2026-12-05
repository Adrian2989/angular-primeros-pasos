# Listado de equipos grandes

El listado principal reutiliza los resultados filtrados y ordenados mientras no
cambien el equipo, la búsqueda, el orden o los límites de poder aplicados. Así,
escribir un borrador en el formulario y cambiar de página no vuelven a copiar,
filtrar y ordenar todos los personajes. Cada página sigue mostrando hasta 20.

Se utiliza la revisión del equipo introducida para el resumen de importación.
Agregar, editar, eliminar, importar, deshacer y recargar una versión guardada
actualizan la vista. Los cambios que solo quedan en memoria por un fallo de
almacenamiento también aparecen. Un reintento de guardado sin cambios del equipo
no obliga a recalcular el listado.

Escribir límites de poder sin aplicarlos, o enviar un rango inválido, conserva
los resultados del último rango válido. La búsqueda por palabras, la distinción
entre ñ y n, el orden español, los empates y la navegación conservan sus reglas.

La vista paginada y los resultados filtrados públicos devuelven copias de los
personajes para proteger tanto el resultado reutilizado como el equipo original.
Los filtros y el resultado de esta optimización permanecen en memoria; no se
modifica localStorage ni el formato de las copias JSON.

La prueba con 10000 personajes comprueba que escribir un borrador y navegar hasta
la página 500 no vuelvan a leer toda la colección. Las pruebas adicionales cubren
la actualización de los resultados, los contadores, las copias defensivas y los
fallos de guardado. No se garantiza una duración concreta: buscar o cambiar el
orden por primera vez sigue requiriendo recorrer el equipo.
