# Comprobaciones automáticas

El flujo `Verificar Angular` instala las dependencias con `npm ci`, compila producción
y ejecuta las pruebas en ChromeHeadless para las propuestas dirigidas a `main`, los cambios
incorporados a `main` y las ejecuciones manuales. Un fallo detiene la comprobación.

Utiliza Ubuntu 24.04 y Node.js 24, el entorno de Node que se ha utilizado para comprobar
estas contribuciones. Angular 15 sigue siendo una versión histórica y Node 24 no forma
parte de su matriz de compatibilidad original: este flujo hace visible la compatibilidad
observada del proyecto, no sustituye la actualización de Angular. Las verificaciones locales
se han realizado en Windows; el primer resultado del servidor de GitHub debe revisarse.

Las acciones oficiales están fijadas a identificadores de versión completos. El token solo
tiene acceso de lectura al contenido y no se conserva como credencial de Git. No se utilizan
secretos ni el evento `pull_request_target`. Cada ejecución tiene un límite de 15 minutos;
las nuevas ejecuciones de la misma rama cancelan las anteriores.

GitHub puede exigir aprobación del mantenedor antes de ejecutar una propuesta de un fork.
El propietario debe habilitar Actions y, si lo desea, configurar esta comprobación como requisito
para incorporar propuestas. Este cambio no modifica las reglas de protección de `main`.

Fuentes de las acciones: https://github.com/actions/checkout y https://github.com/actions/setup-node.
