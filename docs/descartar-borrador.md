# Descartar un borrador del formulario

El botón **Descartar borrador** permite restablecer el formulario sin borrar
manualmente cada campo ni modificar el equipo. Pide confirmación si hay cambios.
Cancelar la confirmación conserva el texto; aceptarla devuelve el foco al nombre.

- Al agregar un personaje, se restablecen el nombre vacío y el poder 0.
- Al editar, se restauran los valores del personaje seleccionado y se mantiene
  el modo de edición. El botón Cancelar conserva su función de salir de la edición.
- Si solo hay errores de validación en el formulario inicial, se pueden limpiar
  sin confirmar el descarte de datos que no han cambiado.

La acción conserva la búsqueda, la ordenación, los filtros, el historial de
eliminaciones y los cambios del equipo que aún no se han podido guardar. En ese
último caso, la protección al salir sigue activa. También se puede descartar un
borrador durante un conflicto de almacenamiento sin escribir sobre la otra versión.

Los decimales que se redondean a cero o al poder original siguen contando como
borradores pendientes y requieren confirmación. El botón está deshabilitado cuando
no hay nada que descartar ni errores que limpiar.
