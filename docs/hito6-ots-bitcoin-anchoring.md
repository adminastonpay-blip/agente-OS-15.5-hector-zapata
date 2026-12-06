# Hito 6 — OpenTimestamps + Bitcoin anchoring

**Estado:** diseño técnico; no implementado  
**Alcance:** anclaje temporal verificable e independiente para recibos AUPC  
**Principio de aceptación:** `VALID` exige firma AUPC válida y anclaje Bitcoin confirmado conforme a una política local. Toda incertidumbre operativa o de confianza produce `INDETERMINATE`, nunca un `VALID` optimista.

## 1. Objetivo y límites de la afirmación

Vincular criptográficamente un recibo AUPC firmado con un compromiso OpenTimestamps (OTS) que termine anclado en Bitcoin. Un regulador debe poder verificar el paquete en un entorno aislado, sin consultar ASTON, calendarios OTS, exploradores públicos ni servicios de terceros durante la verificación.

El anclaje acredita que los bytes comprometidos existían **no más tarde que** la inclusión del compromiso en un bloque Bitcoin aceptado por la política local. No acredita:
- que el contenido del recibo sea verdadero o que la operación descrita haya ocurrido;
- la identidad civil del autor, más allá de lo que establezca la firma y su cadena de confianza;
- el instante exacto de creación del documento;
- finalidad matemática absoluta de una transacción Bitcoin.

La firma AUPC y el anclaje temporal son controles distintos y ambos son obligatorios para el resultado final `VALID`.

## 2. Bytes comprometidos y digest

### 2.1 Objeto exacto

El objeto anclado es el **sobre AUPC completo y firmado** (`AttestationEnvelope`), no solo el payload de negocio. Incluye como mínimo:
- encabezado y versión de esquema;
- identificador del recibo, emisor y tenant;
- contenido completo de la atestación;
- identificadores y metadatos de clave;
- algoritmo, codificación y bytes de la firma.

La serialización debe usar la función de canonicalización JSON ya establecida por ASTON (`canonicalizeJson`). Los bytes de entrada son UTF-8 de esa representación canónica. No se permite volver a serializar con reglas distintas ni excluir la firma.

### 2.2 Digest normativo

\`\`\`text
canonical_receipt_bytes = UTF8(canonicalizeJson(complete_signed_receipt_envelope))
receipt_digest          = SHA256(canonical_receipt_bytes)
\`\`\`

El digest se representa como 32 bytes; su representación hexadecimal minúscula se usa solo para logs/manifiestos. El cálculo debe coincidir con el contrato actual del verificador AUPC (`envelope_digest`). No se aceptan digest suministrados por el emisor sin recalcularlos localmente.

El verificador debe comprobar:
1. que el recibo del paquete se canonicaliza;
2. que el digest local coincide con el digest al que se refiere el proof OTS;
3. que la firma Ed25519 del recibo es válida bajo una clave confiable del Trust Bundle;
4. que el Trust Bundle y su firma raíz también son válidos.

Cualquier diferencia de bytes, digest, versión o firma es `INVALID`.

## 3. Ciclo de vida del anclaje

Separar explícitamente la preparación en línea de la verificación offline:

1. **Prepare:** producir el recibo AUPC firmado y canonicalizado; calcular su SHA-256.
2. **Stamp:** enviar únicamente el digest a los calendarios OTS aprobados. El documento y el contenido del recibo nunca se envían a calendarios.
3. **Pending:** preservar cada respuesta OTS válida y el proof parcial. Un recibo de calendario o proof pendiente no es un anclaje Bitcoin confirmado.
4. **Upgrade:** fuera del entorno aislado, obtener las actualizaciones necesarias hasta que el proof contenga una atestación Bitcoin verificable. La actualización no debe cambiar el digest original.
5. **Package:** incluir el proof OTS final, recibo firmado, Trust Bundle, manifiesto y firmas de distribución en el paquete offline.
6. **Verify:** el regulador valida localmente el proof, el bloque y la profundidad de confirmaciones contra su nodo Bitcoin Core local y su política de confianza.

Una vez que el proof esté completo, la verificación no debe necesitar calendarios ni conexión a Internet. No se confunde la disponibilidad de un calendario con la validez criptográfica del proof.

## 4. Arquitectura de verificación offline

### 4.1 Componentes

- **AUPC verifier:** valida el sobre firmado, tenant, emisor, clave, Trust Bundle, vigencia y anti-rollback.
- **OTS proof verifier:** decodifica el formato OTS, valida el digest de entrada y recorre las operaciones criptográficas hasta la atestación Bitcoin.
- **Bitcoin chain adapter:** obtiene del nodo local los encabezados y metadatos del bloque; comprueba que el bloque pertenece a la cadena activa validada.
- **Confirmation policy engine:** calcula la profundidad de confirmación y aplica la política aprobada.
- **Evidence reporter:** emite resultado, razones, digest, identificador de bloque, altura, profundidad observada, umbral requerido y estado del nodo.
- **Anti-rollback store:** persiste de forma atómica el estado de confianza y el último checkpoint aceptado. Debe detectar restauraciones o retrocesos del estado local.

### 4.2 Nodo Bitcoin local

La verificación regulatoria usa un nodo Bitcoin Core administrado por el regulador, sincronizado y con validación completa. El nodo debe estar configurado para la red explícita esperada (por defecto, Bitcoin mainnet). No se acepta una red inferida ni una respuesta de explorador público como sustituto.

Como mínimo, el adaptador debe comprobar y registrar los campos equivalentes a:
- `chain`: red esperada;
- `blocks` y `headers`: progreso de sincronización;
- `bestblockhash`: punta de la cadena activa;
- `verificationprogress`: progreso de validación;
- `initialblockdownload`: debe ser falso;
- `warnings`: no debe haber advertencias que invaliden la confianza operativa.

La altura y el hash del bloque del proof deben resolverse contra la cadena activa del nodo. El proof debe vincular el digest al compromiso/raíz Merkle del bloque según el formato OTS; no basta con que el proof declare una altura o un hash. La política debe detectar una reorganización si el bloque deja de pertenecer a la cadena activa.

El nodo y el adaptador se comunican solo por RPC local restringido (loopback o socket local protegido), con autenticación y permisos mínimos. El proceso verificador no dispone de rutas de red externas. El nodo es una fuente local de validación de consenso, pero no reemplaza el pinning de red ni el control de checkpoint descritos abajo.

### 4.3 Ancla de confianza independiente

El entorno regulador debe recibir fuera de banda:
- red Bitcoin permitida y hash génesis esperado;
- versión aprobada de Bitcoin Core y hashes/firma de sus binarios;
- checkpoint de cadena aprobado (altura, hash y chainwork, con procedencia y fecha);
- política de confirmaciones versionada;
- hashes de dependencias y versión del verificador OTS;
- claves públicas reguladoras para validar manifiestos y Trust Bundles.

El checkpoint no debe derivarse únicamente del mismo paquete que se está verificando. Si el nodo está en otra red, detrás del checkpoint, presenta chainwork inconsistente o no puede demostrar continuidad hasta la punta activa, el resultado es `INDETERMINATE`. Un checkpoint contradictorio o una prueba criptográfica rota es `INVALID`.

## 5. Política de confirmaciones

La profundidad se calcula sobre la cadena activa local:

\`\`\`text
confirmations = active_tip_height - anchor_block_height + 1
\`\`\`

La altura del bloque se considera confirmación número uno. La política se configura fuera del proof OTS, se versiona y se firma por el regulador. No se codifica como una propiedad declarada por el emisor.

### Perfil inicial propuesto

- Red: `main` (Bitcoin mainnet).
- Umbral inicial sugerido: **6 confirmaciones**.
- Umbral configurable por política institucional; cualquier cambio requiere revisión y aprobación explícitas.
- `VALID` solo cuando el bloque está en la cadena activa local y la profundidad observada alcanza el umbral.
- Menos confirmaciones: `INDETERMINATE` (`bitcoin_confirmations_insufficient`).
- La política debe permitir elevar el umbral para usos de mayor criticidad; seis confirmaciones no constituyen finalidad absoluta ni garantía contra todo escenario de reorganización.

El valor seis es una propuesta de perfil inicial, no una constante universal ni una propiedad del estándar OTS. Antes de producción, el responsable de riesgo debe aprobar formalmente el umbral y sus supuestos.

## 6. Semántica de resultados

| Resultado | Condición |
|---|---|
| `VALID` | Firma AUPC válida; Trust Bundle y manifiesto confiables; digest exacto; proof OTS completo; atestación Bitcoin vinculada al bloque; bloque en la cadena activa local; nodo sano y sincronizado; checkpoint/red válidos; confirmaciones iguales o superiores al umbral; anti-rollback satisfecho. |
| `INVALID` | Bytes/digest no coinciden; firma inválida; proof malformado o criptográficamente inválido; operaciones OTS no producen la atestación esperada; inclusión Merkle inconsistente; bloque/proof de otra red; manifiesto o Trust Bundle manipulado. |
| `INDETERMINATE` | Proof pendiente o ausente; calendario aún no actualizado; nodo ausente, no sincronizado o inaccesible; RPC falla; nodo en IBD; checkpoint no disponible o no suficientemente fresco; cadena activa incierta; reorganización en curso; confirmaciones insuficientes; dependencia o verificador no disponible; estado anti-rollback no confiable. |

Reglas obligatorias:
- Nunca aceptar `verified: true`, `timestamp: ...`, altura o hash proporcionados por el emisor como evidencia suficiente.
- Nunca convertir una excepción, timeout, dependencia ausente o resultado ambiguo en `VALID`.
- No clasificar como `INVALID` una indisponibilidad temporal: usar `INDETERMINATE`.
- No clasificar como `VALID` un proof pendiente ni una mera respuesta de calendario.
- Un fallo criptográfico demostrado es `INVALID`; falta de evidencia suficiente es `INDETERMINATE`.

## 7. Contrato de salida y evidencia auditable

El resultado de verificación debe ser determinista y contener al menos:
- `verification`: `VALID | INVALID | INDETERMINATE`;
- `reason`: código estable y no ambiguo;
- `receipt_digest_sha256`;
- `ots_proof_sha256`;
- `bitcoin_network`;
- `anchor_block_height` y `anchor_block_hash`;
- `active_tip_height` y `active_tip_hash`;
- `confirmations_observed` y `confirmations_required`;
- `policy_id` y `policy_version`;
- `node_software_version`, estado de sincronización y checkpoint utilizado;
- versión y hash del verificador OTS;
- timestamp local de la verificación, identificado como hora de auditoría y no como tiempo probado por Bitcoin.

Los registros deben ser append-only o protegidos contra modificación, incluir correlación con el recibo AUPC y evitar secretos o datos personales innecesarios. La evidencia exportada debe permitir reproducir la decisión sin confiar en ASTON.

## 8. Requisitos de air-gap

El verificador offline no debe hacer solicitudes DNS, HTTP, HTTPS, RPC remoto ni llamadas a calendarios. La ausencia de red debe ser una propiedad técnica, no solo una promesa de configuración.

Controles mínimos:
1. ejecutar el verificador en una estación aislada, con egress bloqueado por firewall/OS;
2. permitir RPC únicamente al nodo local por interfaz local protegida;
3. inspeccionar dependencias y binarios con manifiestos firmados y hashes fijados;
4. recibir el paquete, Trust Bundle, checkpoint y política por canal físico/controlado independiente;
5. validar hashes antes de procesar el paquete;
6. registrar versión de software, política, checkpoint y resultado;
7. probar con captura/contadores de red que el verificador no realiza llamadas externas;
8. mantener separada la estación que obtiene actualizaciones OTS de la estación reguladora air-gapped.

La sincronización y mantenimiento del nodo se realizan mediante un procedimiento controlado de provisión de datos y checkpoints. No se habilita conectividad externa en la estación de verificación para resolver una prueba.

## 9. Amenazas y mitigaciones

| Amenaza | Mitigación / respuesta |
|---|---|
| Sustitución del recibo o del proof | Digest recalculado sobre bytes canónicos; firma AUPC; manifiesto firmado; `INVALID`. |
| Proof pendiente presentado como final | Exigir atestación Bitcoin completa y confirmaciones; `INDETERMINATE`. |
| Calendario malicioso o no disponible | Calendarios solo en fase de estampado/upgrade; verificación offline e independiente; nunca confiar en su declaración como veredicto final. |
| Reorganización Bitcoin | Reconsultar cadena activa local y profundidad; `INDETERMINATE` mientras no se resuelva o hasta alcanzar política. |
| Nodo local atrasado o equivocado | Verificar red, sincronización, punta y checkpoint; `INDETERMINATE`. |
| Nodo o checkpoint comprometido | Provisionamiento independiente, binarios verificados, checkpoint firmado, auditoría y controles organizativos; no afirmar independencia absoluta de un único nodo. |
| Rollback del estado del regulador | Estado anti-rollback persistente, protegido y respaldado; si no puede confiarse en él, `INDETERMINATE`. |
| Dependencia OTS alterada | Versiones fijadas, hashes/SBOM, revisión de código y vectores de prueba; dependencia no confiable implica `INDETERMINATE` o rechazo de release. |
| Reloj local incorrecto | El reloj local solo fecha el acto de verificación; nunca se usa como prueba del tiempo de creación. |

## 10. Plan de implementación por etapas

1. **ADR y contrato:** fijar formato de bytes canónicos, versión OTS, política de red/checkpoint, modelo de confirmaciones y códigos de razón.
2. **Vectores criptográficos:** generar fixtures reproducibles de recibo, digest, proof pendiente, proof Bitcoin completo y proofs manipulados.
3. **Adaptador OTS local:** integrar una implementación revisada y fijada; sin acceso de red desde el proceso verificador.
4. **Adaptador Bitcoin Core:** validar red, bloque, cadena activa, checkpoint y profundidad con RPC local.
5. **Política fail-closed:** implementar la máquina de estados y mantener `INDETERMINATE` ante cualquier incertidumbre.
6. **Paquete offline:** extender el paquete AUPC para transportar el proof OTS, metadatos mínimos y política referenciada sin confiar en ellos como autoridad.
7. **Pruebas adversariales:** digest distinto, firma cambiada, proof parcial, proof de otra red, Merkle path alterado, bloque inexistente, nodo atrasado, IBD, RPC caído, reorganización, profundidad insuficiente, checkpoint alterado, rollback del estado y red externa bloqueada.
8. **Validación independiente:** repetir la verificación en una estación limpia sin ASTON, sin calendarios y sin salida de red; comparar evidencia y resultado.
9. **Release gate:** no habilitar `VALID` en producción hasta completar revisión de seguridad, pruebas adversariales, reproducibilidad y aprobación de la política institucional.

## 11. Criterios de aceptación

- El digest se calcula sobre el sobre firmado completo y coincide byte por byte entre emisor y regulador.
- La firma AUPC y la cadena de confianza se verifican independientemente del proof OTS.
- Un proof OTS completo se verifica sin calendarios ni acceso a Internet.
- La inclusión Bitcoin se comprueba contra el nodo local y su cadena activa, no contra una altura declarada.
- El umbral de confirmaciones proviene de política local firmada/versionada.
- Todos los casos ambiguos o de infraestructura no disponible producen `INDETERMINATE`.
- Las pruebas adversariales demuestran que no existe ruta hacia `VALID` con firma o anclaje sin comprobar.
- No hay cambios de infraestructura de producción como parte de este hito de diseño.

## 12. Dependencias y referencias técnicas

- OpenTimestamps — estándar y descripción del flujo de timestamping: https://opentimestamps.org/
- OpenTimestamps — repositorios oficiales: https://github.com/opentimestamps
- Bitcoin Core RPC `getblockchaininfo` — red, bloques, headers, punta y estado de sincronización: https://bitcoincore.org/en/doc/28.0.0/rpc/blockchain/getblockchaininfo/
- Bitcoin Core — modelo de validación completa: https://bitcoin.org/en/bitcoin-core/features/validation

## 13. Estado y exclusiones

Este documento define diseño, requisitos y criterios de aceptación. **No implementa** estampado OTS, integración con Bitcoin Core, RPC, calendario, nodo, cambios de esquema ni despliegue.

La fusión de PR #134 no debe confundirse con aprobación de todos los controles del Hito 5: el último Cloudflare CI observado terminó fallando en seis aserciones de `tests/offline-evidence-package.test.mts`. El Hito 5 requiere corregir y volver a ejecutar esa suite antes de declararlo validado. El fallo externo de Workers Builds no forma parte de este diagnóstico y no se modifica en este trabajo.
