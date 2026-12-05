# Poder sin redondeos al validar el formulario

El formulario admite poderes enteros entre 0 y 9007199254740991. Algunos textos
decimales se convierten en enteros por el redondeo de los números de JavaScript:
`1.00000000000000001` se convierte en 1 y `1e-324` se convierte en 0. Comprobar
únicamente el número convertido permitía guardar un valor distinto al escrito.

Además de las comprobaciones existentes, ahora se revisa el texto original del
campo numérico para detectar una fracción real antes de agregar o editar. Se
cuentan los dígitos decimales y los ceros finales teniendo en cuenta el exponente;
no se redondea la mantisa para decidir si representa un entero.

Los formatos que representan exactamente enteros siguen permitidos: `1.000`,
`100e-2` y `0e-999` equivalen a 1, 1 y 0. El límite máximo y las reglas de poderes
negativos, vacíos o no válidos se conservan. Los datos guardados siguen siendo
números y el formato JSON no cambia.

Si hay una fracción, el formulario conserva lo escrito, muestra el error de
decimales y enfoca el campo. También considera pendiente un borrador cuya fracción
se haya redondeado al valor inicial, para conservar la protección al cambiar de
personaje o salir de la página. Corregirlo a un entero permite guardar normalmente.

Esta comprobación del texto se aplica al formulario de agregar y editar. Los
servicios continúan validando los valores numéricos que reciben, y no se modifica
el analizador de archivos JSON ni el filtro por rango de poder.
