# Hito 6 — Fase 2: aislamiento del verificador OpenTimestamps

**Estado:** diseño propuesto; no implementado ni ejecutado.  
**Fuente candidata:** opentimestamps-client 0.8.0, commit f3a9e92e4dcb89ed93396d71ec808b3290a438c4.  
**Licencia upstream:** LGPL-3.0-or-later. Revisión legal pendiente antes de redistribución, modificación o combinación.

## 1. Objetivo y límite de confianza

Ejecutar el parser/verificador OTS real fuera del Worker propietario y fuera del proceso ASTON principal. El proceso recibe una prueba y el digest esperado del sobre AUPC; consulta exclusivamente un Bitcoin Core local y devuelve un resultado estructurado. No recibe claves privadas, secretos ASTON, credenciales de producción, acceso al repositorio ni capacidad para modificar evidencia.

El CLI upstream no es por sí mismo una autoridad AUPC. La salida OTS solo aporta evidencia de anclaje; el adaptador ASTON debe seguir verificando de forma independiente la firma AUPC, el Trust Bundle, el ciclo de vida de claves, el digest exacto, la red Bitcoin, el checkpoint, la cadena activa y la política de confirmaciones.

## 2. Topología de proceso

1. ASTON Worker / AUPC verifier envía una solicitud IPC local tipada: digest de 32 bytes, proof handle de solo lectura, identificador de política y nonce de correlación.
2. Un supervisor OTS sin privilegios valida tamaño, formato y límites de la solicitud.
3. El supervisor inicia el cliente OTS dentro de un namespace aislado, sin interfaz externa, DNS ni ruta por defecto.
4. Bitcoin Core local se ejecuta dentro del mismo namespace con RPC ligado únicamente a 127.0.0.1.
5. El proceso OTS verifica el proof y devuelve evidencia estructurada.
6. El supervisor valida esquema, exit code, límites y procedencia; el adaptador ASTON vuelve a comprobar AUPC y Bitcoin antes de clasificar.

El estado del proveedor no puede producir directamente VALID. Solo el adaptador ASTON, después de todas las comprobaciones AUPC y Bitcoin, puede hacerlo.

## 3. Controles obligatorios del sandbox

- Usuario dedicado sin privilegios; no-new-privileges; capacidades Linux eliminadas.
- Namespace de red aislado. Sin ruta por defecto, sin DNS, sin proxy, sin interfaz externa y con egress denegado por firewall/cgroup. El único destino de red permitido es el RPC loopback del Bitcoin Core local dentro del mismo namespace.
- Bitcoin Core con RPC ligado exclusivamente a 127.0.0.1, usuario RPC dedicado y permisos de solo lectura. No se permiten calendarios OTS, exploradores, endpoints remotos ni RPC de terceros.
- Sistema de archivos raíz read-only; proof y payload montados read-only; directorio temporal tmpfs con cuota; no montar home, socket Docker, credenciales generales ni directorio del repositorio.
- Seccomp/AppArmor (o control equivalente), límite de memoria, CPU, procesos, tamaño de entrada, profundidad/tiempo de parseo y timeout total.
- Entrada validada antes del proceso: máximo 8 MiB según el contrato del adaptador; digest AUPC de exactamente 32 bytes; no aceptar rutas arbitrarias del host.
- Salida por IPC/JSON con esquema versionado, longitud acotada y campos tipados. No inferir éxito desde texto libre de stdout. Capturar stderr solo como diagnóstico sanitizado.
- Registrar hash del binario, commit upstream, hashes de dependencias, versión de Python, SBOM, configuración del sandbox, resultado de egress test y versión de Bitcoin Core.
- El proceso no puede escribir ni actualizar el proof original. Cualquier cache debe estar deshabilitada o en almacenamiento temporal aislado y no persistente.

## 4. Comportamiento de los vectores oficiales

| Vector | Resultado esperado en modo estrictamente offline | Condición |
|---|---|---|
| examples/hello-world.txt.ots + payload upstream | Evidencia OTS completa; candidato a VALID solo tras AUPC + Bitcoin Core + política ASTON | Confirmar bloque 358391 en la cadena activa local y profundidad exigida |
| examples/incomplete.txt.ots | INDETERMINATE | Requiere que un calendario proporcione la ruta al encabezado; egress denegado, no intentar upgrade |
| examples/two-calendars.txt.ots | INDETERMINATE mientras solo haya attestations pendientes | Dos calendarios pendientes no equivalen a anclaje Bitcoin |
| examples/empty.ots | Evidencia OTS histórica completa; candidato a VALID solo tras las comprobaciones independientes | El target asociado debe ser exactamente el archivo vacío esperado; confirmar bloque 129405 en la cadena activa local |

No se permite que una prueba pendiente cambie de estado mediante una llamada de red implícita. Si el operador obtiene un proof actualizado por un proceso independiente, debe tratarlo como un nuevo artefacto, registrar su hash y volver a verificarlo desde cero dentro del sandbox.

## 5. Prueba de ausencia de red no autorizada

La prueba no consiste solo en configurar un flag offline. Debe capturarse el comportamiento real del proceso:

1. Ejecutar cada vector con namespace aislado y firewall egress-deny.
2. Capturar syscalls de red (connect, sendto, recvfrom) y tráfico del namespace.
3. Afirmar cero intentos a DNS, HTTP(S), calendarios OTS, block explorers, proxies y cualquier IP fuera de loopback.
4. Afirmar que las únicas conexiones observadas, si las hay, corresponden al RPC local de Bitcoin Core y a los métodos de lectura aprobados.
5. Repetir con proxy env vars, DNS configurado en el host y URLs de calendario dentro de pruebas pendientes para confirmar que el aislamiento no depende de la buena conducta del cliente.
6. Fallar el gate si hay intento de egress, aunque la conexión sea bloqueada; la evidencia debe mostrar tanto intento como bloqueo.
7. Ejecutar el mismo test con la red desconectada y con el nodo RPC detenido; el resultado debe ser INDETERMINATE, nunca VALID.
8. Conservar logs de captura, reglas de firewall, configuración, hashes y resultados como artefactos firmados de CI.

## 6. Construcción desde fuente, hashes y SBOM

El par fuente candidato fijado es opentimestamps-client 0.8.0 (commit f3a9e92e4dcb89ed93396d71ec808b3290a438c4) y opentimestamps 0.5.0 (commit 8c3dc6fbdf6fcba054e78643e9df5eccd8c9fce4). La metadata oficial del cliente exige opentimestamps >=0.5.0,<0.6.0, y la librería 0.5.0 incorpora correcciones de seguridad en redirects de calendarios, whitelist, parsing de operaciones y límites de enteros/alturas. Ambos son LGPL-3.0-or-later y requieren Python >=3.11. PyPI no muestra provenance de build para estos artefactos: construir desde estos commits, no confiar en wheels descargados.

No se acepta un wheel de PyPI como única raíz de confianza. Procedimiento propuesto:

1. Clonar upstream y checkout detached del commit completo indicado arriba.
2. Verificar la firma del tag/commit con una clave de mantenedor obtenida por canal independiente; no confiar únicamente en el indicador visual de GitHub.
3. Resolver el paquete python-opentimestamps dentro del rango declarado por ese commit (>=0.5.0,<0.6.0), identificar su commit upstream exacto y verificar su licencia/procedencia.
4. Fijar Python, SO/base image, compilador, setuptools/wheel/build backend y todas las dependencias transitivas con hashes.
5. Construir desde source en dos entornos limpios e independientes; comparar artefactos para detectar falta de reproducibilidad.
6. Calcular SHA-256 de checkout/source archive, wheel(s), dependencias, imagen OCI, fixtures originales y artefactos finales. Guardar también Git commit y blob IDs.
7. Generar SBOM CycloneDX o SPDX para el entorno de ejecución y para la imagen; revisar licencias, vulnerabilidades y dependencias opcionales.
8. Adjuntar build provenance, comandos exactos, lockfiles, logs, SBOM y hashes al release interno.
9. No integrar ni redistribuir el binario hasta completar revisión legal LGPL y aprobación de seguridad.

## 7. Gates de aceptación

- [ ] Commit upstream exacto y firma verificada independientemente.
- [ ] Dependencia protocolaria 0.4.x fijada a commit exacto compatible.
- [ ] Dos builds limpios reproducibles.
- [ ] Hash SHA-256 real de cada artefacto y fixture, no solo Git blob SHA-1.
- [ ] SBOM completo y revisión LGPL.
- [ ] hello-world y empty validados contra Bitcoin Core local y checkpoint independiente.
- [ ] incomplete y two-calendars permanecen INDETERMINATE en modo offline.
- [ ] Pruebas de egress demuestran cero intentos no autorizados y solo RPC loopback permitido.
- [ ] Pruebas de parser malicioso, truncamiento, digest alterado, límites de recursos, red equivocada, reorg y rollback.
- [ ] Integración ASTON no acepta texto stdout como prueba y nunca omite verificación AUPC.
- [ ] Revisión independiente de seguridad y legal antes de activar VALID en un flujo regulatorio.

## 8. Estado real y limitaciones

La documentación upstream y los cuatro fixtures fueron inspeccionados mediante GitHub. El entorno de ejecución interactivo de esta sesión no pudo resolver github.com; la alternativa es ejecutar la reconstrucción reproducible en un runner efímero de GitHub Actions, desde los commits fijados. Por tanto, **no se ha clonado el repositorio en el sandbox interactivo ni se ha ejecutado todavía el nuevo workflow; por tanto aún no hay resultados de build, hashes SHA-256 de artefactos, SBOM ni resultados de inspección de vectores. El workflow ejecuta parsing/inspección offline (`ots info`), no verificación Bitcoin end-to-end. Tampoco se han ejecutado los vectores con Bitcoin Core**. Los blob IDs SHA-1 registrados en IP_STRATEGY.md identifican objetos Git, pero no sustituyen los hashes SHA-256 del contenido crudo.

Este documento es un diseño y plan verificable, no evidencia de implementación. Hito 6 Fase 2 permanece ABIERTO hasta que todos los gates anteriores tengan artefactos de prueba reproducibles.


## 9. Automatización reproducible añadida

El workflow `.github/workflows/ots-engine-repro.yml` usa un runner efímero Ubuntu 24.04 y Python 3.11. Clona y fija los commits oficiales del cliente 0.8.0 y de la biblioteca 0.5.0, construye ambos wheels desde fuente, calcula SHA-256, captura la resolución de dependencias, genera CycloneDX SBOM, ejecuta pip-audit y analiza los cuatro vectores con `ots info`. `strace` comprueba que la inspección de los archivos no invoca syscalls de red.

Este workflow es una primera automatización de cadena de suministro y parsing offline. No equivale a la verificación criptográfica de los anclajes Bitcoin: `ots info` muestra/parsea la estructura del proof pero no acredita la inclusión en la cadena activa. La verificación de los vectores completos contra Bitcoin Core local sigue siendo un gate separado. El workflow no usa credenciales ASTON ni realiza despliegues.
