# Resumen de importación de copias grandes

La vista previa admite hasta 10000 personajes. El resumen de duplicados recorre
el archivo completo y el equipo actual, aunque solo se muestren 20 registros.
Ahora ese resultado se reutiliza mientras no cambien el archivo, la opción de
omitir duplicados o el equipo de la sesión. Navegar por las páginas y actualizar
la pantalla no vuelve a recorrer todos los registros para calcular el resumen.

El equipo mantiene una revisión en memoria que cambia al agregar, editar,
eliminar, deshacer eliminaciones o cargar una versión guardada. También cambia
si una operación modifica la sesión aunque el navegador no permita guardarla.
Las operaciones rechazadas y los reintentos de guardado no cambian esa revisión.
No se añade ningún dato a localStorage ni al formato de las copias.

Al confirmar una importación siempre se calcula de nuevo el plan contra el equipo
actual. La protección frente a conflictos de otra pestaña se conserva. El resultado
reutilizado se libera al cancelar, abrir otro archivo o destruir el componente.

La prueba con 10000 registros verifica que navegar a la última página no ejecuta
otra comparación de duplicados. Otras pruebas comprueban las actualizaciones del
resumen y del botón de importar tras modificar el equipo, cambiar opciones y cargar
otra versión. La optimización no implica un tiempo de respuesta garantizado y no
cambia el coste inicial de leer el archivo ni el de confirmar la importación.
