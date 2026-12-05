# Formato del poder en el listado

El módulo de personajes utiliza los datos regionales de español de Angular.
El listado muestra los separadores de agrupación de esa configuración: por ejemplo,
9500 se presenta como 9.500 y 1234567 como 1.234.567.

Es un cambio de presentación. El poder sigue siendo un número entero en los formularios,
en el almacenamiento y en las copias JSON. No se introducen separadores dentro de los datos.

La prueba del listado comprueba el formato español, el valor cero y la conservación
de los valores numéricos originales. El módulo registra los datos regionales para que
la configuración funcione tanto al cargar la aplicación como al importar el módulo en pruebas.
