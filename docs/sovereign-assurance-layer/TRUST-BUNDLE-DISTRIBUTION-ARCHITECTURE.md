# Hito 5 — Canal de Distribución Independiente de Trust Bundles

**Estado:** diseño de arquitectura y criterios de aceptación; no desplegado.  
**Base funcional:** PR #131 integrada en `main` (verificador de Trust Bundle y paquete AUPC offline).  
**Alcance:** distribución, importación offline, rotación de raíz y anti-rollback. No modifica el issuer, el Worker activo, el registry DO ni la custodia de claves.

## 1. Objetivo y propiedades de seguridad

Una estación regulatoria aislada debe poder recibir un paquete previamente exportado y verificarlo localmente sin internet, credenciales, endpoints ni servicios ASTON. Para que el resultado pueda ser `VALID`, la estación debe disponer previamente de:

- raíz pública y fingerprint fijados mediante ceremonia fuera de banda;
- Trust Bundle firmado y dentro de su vigencia;
- recibo/evidence package AUPC;
- prueba temporal/transparencia verificable localmente;
- verificador independiente y sus dependencias;
- reloj confiable local y estado anti-rollback durable.

La distribución no crea confianza: únicamente transporta objetos. La autoridad deriva de la raíz previamente fijada, las firmas verificadas, la evidencia temporal independiente y el estado monotónico conservado por el regulador.

### Fuera de alcance

- Publicar o desplegar mirrors reales.
- Crear repositorio externo, bucket, CDN, Worker o servicio de timestamp.
- Generar, almacenar o rotar claves privadas.
- Conectar `AUPC_TRUST_REGISTRY` al Worker de producción.
- Cambiar D1, Durable Objects, bindings, secretos, rutas o infraestructura Cloudflare.
- Publicar el repositorio ASTON, el SDK, paquetes públicos o cambiar licencias.
- Afirmar que existe aceptación regulatoria o despliegue operativo.

## 2. Arquitectura lógica

Separar cuatro dominios de autoridad:

1. **Issuer AUPC:** emite recibos firmados con su clave de recibos. No controla la raíz de Trust Bundle.
2. **Registry:** mantiene claves públicas y eventos lifecycle append-only. No almacena claves privadas ni decide la raíz que lo autentica.
3. **Root authority offline:** firma Trust Bundles y transiciones de raíz en una custodia separada, con doble control.
4. **Distribution plane:** repositorio y mirrors inmutables más exportación offline. No tiene capacidad de firmar, revocar claves ni cambiar roots.

El regulador es un quinto dominio: fija la raíz, conserva el estado anti-rollback y decide localmente si acepta la evidencia.

```text
Issuer AUPC ── signed receipt ───────────────┐
                                             │
Registry ── public lifecycle snapshot ──> Offline Root Authority
                                             │ signs bundle
                                             ▼
                                  Signed Trust Bundle
                                             │
                         ┌───────────────────┴──────────────────┐
                         ▼                                      ▼
                  Mirror A (admin A)                     Mirror B (admin B)
                         │                                      │
                         └──────────────┬───────────────────────┘
                                        ▼
                           Offline export package / media
                                        │
                                        ▼
                         Isolated Regulator Workstation
                         - pinned root fingerprint
                         - local verifier
                         - trusted local time
                         - durable anti-rollback state
                         - receipt + timestamp proof
                                        │
                                        ▼
                             VALID / INVALID / INDETERMINATE
```

Mirrors A y B deben tener identidades administrativas, credenciales, cuentas y dominios de fallo separados. Dos URLs que dependen de la misma cuenta o pipeline no cuentan como independencia.

## 3. Artefactos, manifiesto y repositorio de distribución

### 3.1 Estructura del release

Cada release lógico contiene:

| Artefacto | Función |
|---|---|
| `trust-bundle.json` | Sobre firmado existente: payload, digest y firma raíz |
| `release-manifest.json` | Manifiesto detached firmado; identifica todos los archivos del release |
| `SHA256SUMS` | Detección de corrupción accidental durante copia/transporte |
| `receipt-package.json` | Recibo AUPC y evidencia asociada |
| `timestamp-proof.bin/json` | Prueba temporal/transparencia verificable por el regulador |
| `verifier-provenance.json` | Versión del verificador, digest del build y SBOM/provenance |
| `transfer-record.json` | Datos de exportación, origen, operador, aprobador y cadena de custodia |

El manifiesto debe ser canonicalizable y firmado por una clave de publicación autorizada, cuya confianza también debe estar definida por la política del regulador. Para el diseño mínimo, la firma raíz del Trust Bundle sigue siendo la autoridad criptográfica de confianza; la firma del manifiesto aporta integridad y trazabilidad del conjunto distribuido, pero no sustituye la raíz fijada.

Campos mínimos del manifiesto:

- schema y versión del manifiesto;
- release sequence monotónica y release ID;
- registry ID e issuer scope;
- registry version, bundle digest y predecessor bundle digest;
- event-log checkpoint (head y count);
- root key ID/fingerprint;
- issue time, not-before y expiry;
- por archivo: path relativo normalizado, media type, byte length y SHA-256;
- versión del verificador compatible y digest de provenance;
- identidad de publicador, aprobación y firma detached.

No incluir rutas absolutas, symlinks, rutas con traversal, archivos duplicados, nombres ambiguos ni metadatos de archivo no necesarios. El importador rechaza rutas no normalizadas y entradas fuera del conjunto permitido.

### 3.2 Repositorio y mirrors

Crear, cuando exista aprobación operativa, un repositorio de distribución separado del repo de código ASTON y del servicio de registry. Requisitos:

- objetos bajo rutas content-addressed y versionadas;
- releases inmutables: sin overwrite ni delete por identidad publicadora;
- publicación de correcciones como release nuevo con supersession explícito;
- retención de todos los manifests, bundles y checkpoints anteriores;
- permisos mínimos, MFA y aprobación dual para publicación;
- logs de auditoría exportados a un dominio de retención separado;
- mirror A y mirror B administrados por equipos/cuentas distintos;
- comparación periódica de digest, tamaño, firma y secuencia entre mirrors;
- transporte TLS y controles CDN como defensa adicional, nunca como raíz de confianza.

El mirror no puede emitir una nueva firma raíz, resetear el número de versión ni cambiar el fingerprint fijado por el regulador.

### 3.3 Publicación idempotente

Un release con igual secuencia y mismo digest es idempotente. Igual secuencia y digest diferente es equivocation/conflicto de publicación y bloquea la aceptación automática. Una corrección debe incrementar secuencia y declarar qué release sustituye; no se reescribe el histórico.

## 4. Exportación y transferencia offline

### 4.1 Formato de exportación

Empaquetar los archivos en un contenedor determinista (por ejemplo, TAR sin compresión o ZIP con metadatos normalizados). La elección final debe considerar las herramientas disponibles en el entorno regulatorio. El formato no es parte de la autoridad criptográfica: todos los archivos se verifican por separado contra el manifiesto firmado.

Reglas:

- nombres relativos, UTF-8 normalizado, sin traversal, symlinks, hardlinks ni entradas especiales;
- límites explícitos de tamaño, cantidad de archivos y profundidad;
- incluir bytes exactos del bundle, recibo y prueba temporal;
- checksums SHA-256 para cada archivo;
- manifiesto detached firmado que vincule ruta, tipo, longitud y digest;
- conservar el digest del archivo empaquetado en el registro de transferencia;
- no incluir secretos, tokens, claves privadas ni credenciales ASTON.

### 4.2 Flujo de transferencia controlada

1. Publicador prepara el release y ejecuta validación automatizada.
2. Segundo aprobador revisa versión, scope, predecessor, checkpoint, manifiesto, firmas y provenance.
3. El release se replica a ambos mirrors y se compara byte a byte/digest.
4. Para air-gap, se exporta el mismo release aprobado a medio identificado y de solo lectura cuando sea posible.
5. Dos custodios registran origen, ID del medio, fecha, release ID, digest del contenedor, operadores y aprobadores.
6. En destino, el medio entra en cuarentena; se inspecciona y analiza con herramientas aprobadas antes de montar/importar.
7. El importador valida la firma del manifiesto contra la política de confianza local, cada longitud y digest, luego el bundle y su raíz fijada.
8. Se valida receipt y timestamp proof completamente en local.
9. Se verifica versión/predecessor/checkpoint contra estado anti-rollback durable.
10. Solo después de todas las validaciones y aprobación requerida se promueve el paquete a almacenamiento de evidencia y se actualiza el estado anti-rollback en una transacción atómica.

Un checksum sin firma no autentica. TLS no autentica el artefacto frente a un mirror comprometido. Si falta una prueba necesaria, el resultado no puede ser VALID.

## 5. Rotación de raíz: ceremonia de doble control

### 5.1 Rotación planificada

La raíz de Trust Bundle es independiente de las claves de firma de recibos. Su clave privada nunca se exporta a repositorios, mirrors, bundles, Workers, Durable Objects, variables de entorno ni logs.

Secuencia propuesta:

1. Congelar el estado de rotación y registrar fingerprint actual, key ID, scope, última versión aceptada y checkpoint.
2. Generar la raíz sucesora en un entorno offline/HSM aprobado.
3. Obtener el fingerprint de la nueva raíz por un canal fuera de banda independiente.
4. Preparar una declaración de transición canonicalizada que vincule root IDs, public-key digests, scope, secuencia, activación, retiro, política y checkpoint.
5. Firmar la transición con la raíz anterior y obtener prueba de posesión/firma de la raíz sucesora.
6. Exigir dos custodios distintos; ninguno puede aprobar su propia operación. Registrar testigo, evidencia y motivo.
7. Distribuir la transición por mirrors independientes y canal offline.
8. El regulador verifica la transición con la raíz que ya tenía fijada, valida la nueva clave y persiste la nueva raíz y su secuencia.
9. Solo entonces acepta bundles posteriores firmados por la raíz nueva.
10. Archivar transición, firmas, fingerprints, approvals, logs de ceremonia y material público histórico.

La inclusión de una clave nueva dentro de un bundle no autoriza por sí sola su confianza. El cambio de raíz requiere una transición autenticada por la raíz anterior y validación local del sucesor.

### 5.2 Compromiso de raíz y recuperación

Un compromiso de raíz no se trata como una rotación normal. Procedimiento de emergencia preaprobado:

- detener aceptación automática de nuevos bundles;
- notificar reguladores por canales independientes preacordados;
- preservar artifacts, logs, manifests y estado conocido;
- activar una raíz de recuperación/quorum previamente provisionada o una ceremonia de recuperación con verificación independiente;
- reconciliar último checkpoint confiable y documentar cualquier intervalo no verificable;
- exigir doble control y aprobación del dueño/regulador antes de reanudar.

No se permite fallback silencioso a una raíz anunciada por mirror, ni aceptar self-signed root de reemplazo.

## 6. Anti-rollback, checkpoints y estado regulatorio

### 6.1 Estado durable mínimo

El regulador conserva en almacenamiento local protegido:

- registry ID e issuer scope;
- root key ID y fingerprint aceptados;
- máximo registry version aceptado;
- release sequence aceptada;
- digest del sobre Trust Bundle completo;
- predecessor digest;
- event-log checkpoint (head y count);
- timestamp local de aceptación y fuente/confianza del reloj;
- versión/digest del verificador;
- referencia al registro de auditoría y aprobación.

La actualización debe ser atómica, durable y monotónica; backup/restore no puede reducir valores.

### 6.2 Reglas de decisión

| Condición | Resultado |
|---|---|
| versión menor a la aceptada | Rechazar: rollback |
| misma versión y mismo digest | Idempotente; no cambia estado |
| misma versión y digest diferente | Rechazar y alertar: equivocation |
| versión mayor pero predecessor inesperado | Rechazar: discontinuidad de cadena |
| checkpoint inconsistente o retrocedido | Rechazar y exigir reconciliación |
| bundle expirado o aún no vigente | Rechazar |
| root no fijada o transición inválida | Rechazar |
| timestamp ausente/no verificable | INDETERMINATE; nunca VALID |
| todo válido y continuidad confirmada | Aceptar bundle y actualizar estado atómicamente |

El SDK independiente no persiste por sí solo el estado entre sesiones. La aplicación regulatoria debe suministrarlo y conservarlo bajo sus propios controles.

### 6.3 Checkpoints externos

Cada Trust Bundle debe vincular el head y count del event log. Los checkpoints firmados se conservan fuera del dominio administrativo del registry para reducir riesgo de reescritura completa. La cadena hash interna detecta alteraciones locales, pero no impide que un operador privilegiado reescriba toda la base; se requiere retención independiente y firma/checkpoint externo.

## 7. Verificación completa en estación aislada

El verificador local debe realizar, en orden:

1. validar formato/manifest y límites del archivo;
2. verificar firma del manifest bajo la política local;
3. comparar longitud y SHA-256 de cada artefacto;
4. validar el Trust Bundle con raíz previamente fijada;
5. validar scope, vigencia, registry version, predecessor y checkpoint;
6. validar recibo AUPC y firma con clave pública resuelta del bundle;
7. verificar lifecycle de la clave según timestamp independiente;
8. verificar timestamp/transparency proof con implementación local confiable;
9. comparar y actualizar estado anti-rollback durable, con aprobación requerida;
10. emitir resultado firmado/auditado localmente con referencias a digests, root fingerprint, bundle version, timestamp proof, verifier version y decisión.

Estados de salida:
- **VALID:** toda la cadena y evidencia temporal se verificaron localmente; anti-rollback aceptado.
- **INVALID:** firma, digest, scope, vigencia, lifecycle o continuidad criptográfica inválidos.
- **INDETERMINATE:** falta una dependencia de confianza, prueba temporal, reloj confiable o estado durable requerido.

No usar conectividad de red como fallback. Deshabilitar explícitamente egress en el test de aceptación; cualquier intento de red debe fallar sin cambiar la decisión a VALID.

## 8. Threat model y controles

| Amenaza | Control principal |
|---|---|
| Mirror malicioso/sustituido | Firma raíz fijada localmente + digest + comparación cross-mirror |
| Repetición de bundle viejo | Estado monotónico durable + predecessor digest |
| Split-view/equivocation | Release sequence, manifest firmado, comparación entre mirrors y checkpoint |
| Medio corrupto o manipulado | Cuarentena, análisis, manifiesto firmado, hashes y cadena de custodia |
| Root substitution | Fingerprint out-of-band y transición dualmente autenticada |
| Root compromise | Freeze, recovery root/quorum, notificación fuera de banda |
| Signing key compromise | Separación de claves y boundaries de compromiso/revocación |
| Timestamp falso | Verificador temporal local, proof binding al envelope completo |
| Clock rollback | Reloj local confiable y política de incertidumbre |
| Estado regulatorio perdido | Backups protegidos, restore drill y reconciliación checkpoint |
| Publicador malicioso | Dual approval, least privilege, provenance y auditoría externa |
| Reescritura de registry completo | Checkpoints firmados y retención fuera del dominio registry |

## 9. Pruebas adversariales y criterios de aceptación

La implementación futura no se considera aceptada hasta demostrar:

- manipulación de bundle, manifest, recibo, timestamp proof y contenedor: rechazo;
- firma de raíz equivocada, raíz no fijada o transición inválida: rechazo;
- versión inferior, igual versión con digest distinto, predecessor roto y checkpoint retrocedido: rechazo;
- bundle expirado, scope equivocado, key ID duplicado y payload malformado: rechazo;
- archive traversal, symlink, duplicados, truncamiento, exceso de tamaño y archivo extra: rechazo;
- espejo A/B divergente: alerta de equivocation, no aceptación automática;
- rotación válida dualmente aprobada: aceptación después de transición local;
- root compromise simulado: freeze y recuperación explícita;
- timestamp faltante, inválido o no verificable: INDETERMINATE;
- offline test con red deshabilitada, sin credenciales y sin ASTON: verificación completa con inputs locales;
- persistencia/reinicio/backup/restore del estado anti-rollback sin regresión;
- publicación no autorizada y ausencia de doble aprobación: bloqueadas;
- provenance/SBOM y source-to-artifact traceability: verificables.

### Gates de salida

**Gate A — Diseño:** threat model, formato, límites de confianza, runbooks y criterios revisados.  
**Gate B — Implementación:** herramientas de empaquetado/importación, manifest schema, root-transition verifier, anti-rollback store y tests adversariales en rama/PR.  
**Gate C — Operación:** mirrors independientes, root custody/HSM, doble control, timestamp infra, backup, monitoreo y ejercicios de incidente aprobados.  
**Gate D — Regulador:** prueba witnessable de estación aislada con red/credenciales/ASTON ausentes, evidencia conservada y aceptación del regulador.

No saltar de un gate al siguiente por CI verde únicamente. CI valida código y pruebas; no acredita custodia de claves, separación organizativa, despliegue, ni aprobación regulatoria.

## 10. Riesgos residuales y decisiones pendientes

- Definir política de firma del release manifest y si se usa la misma raíz de Trust Bundle o una clave de publicación separada; preferir separación de funciones y no confundirla con trust anchor.
- Elegir formato de contenedor con el regulador y definir límites de tamaño/retención.
- Definir TTL máximo, ventana de gracia y proceso para bundle expirado cuando la estación permanece aislada.
- Definir proveedor y formato de timestamp/transparency proof verificable localmente.
- Definir reloj confiable, manejo de incertidumbre y recuperación de anti-rollback state.
- Definir custodia/HSM, quorum, recovery root y canales fuera de banda.
- Definir dominios administrativos reales para mirrors y retención externa de checkpoints.

Estas decisiones requieren revisión de seguridad, legal/IP y owner; no se presumen resueltas por este documento.

## 11. Estado de entrega

Esta PR propone diseño y documentación. No crea el repositorio independiente, mirrors, buckets, claves, HSM, timestamp services, checkpoint services, ni infraestructura de regulador. No cambia el Worker `agente-os-15-5-hector-zapata`, bindings, secretos, D1, Durable Objects, despliegues, Shopify, visibilidad del repositorio o licencias. El objetivo offline es una propiedad de aceptación futura condicionada a que todos los insumos de confianza y el estado anti-rollback estén provisionados localmente.


## 12. Hito 5 implementation slice — offline package CLI and verifier

The repository now contains a first code slice for creating and verifying a single-file JSON transfer package. This is a local toolchain implementation, not a deployed distribution service.

### 12.1 Files and interfaces

- `src/sdk/offline-evidence-package.ts`: pure package builder/verifier, canonical SHA-256 manifest checks, detached manifest-signature verification, Trust Bundle verification, receipt verification, and monotonic anti-rollback decision logic.
- `scripts/aston-offline-package.mjs`: Node CLI for `export`, `finalize`, and `verify`.
- `scripts/ts-loader.mjs`: local TypeScript loader used by the CLI; no network package resolution at runtime.
- `scripts/offline-regulator-provider.example.mjs`: regulator-owned provider template. It pins separate root and distribution public keys. Its timestamp verifier deliberately returns null until a real local timestamp/transparency proof verifier is implemented.
- `tests/offline-evidence-package.test.mts`: adversarial tests for package tampering, manifest-signature forgery, rollback, same-version equivocation, root substitution, missing timestamp validation, and no-fetch behavior.

### 12.2 Package format and signing flow

The package is one JSON file that can be copied to approved removable media. It contains the Trust Bundle, AUPC receipt, opaque timestamp proof, and a manifest binding their canonical SHA-256 digests. The manifest is detached from the Trust Bundle signature and is authenticated with a separately pinned distribution-publisher Ed25519 key. The Trust Bundle itself continues to be authenticated with the independently pinned registry root. The two authorities are deliberately separate.

1. Export creates an immutable staging JSON file with `manifest_signature: null` and prints `manifest_signing_message_b64url`.
2. An approved offline distribution signer signs the decoded message bytes using its separately governed key. The private key is never passed to this CLI or stored in the repository.
3. Save the detached signature as JSON with `key_id`, `algorithm: "Ed25519"`, `signature_encoding: "base64url"`, and `signature`.
4. Finalize attaches that signature and writes a new immutable package file. The verifier rejects staging packages without a valid manifest signature.
5. The regulator verifies the package with a local provider that pins the distribution key and Trust Bundle root independently.

Example commands:

```sh
npm run aston:offline:export -- --bundle trust-bundle.json --receipt receipt.json --timestamp-proof timestamp-proof.json --out /media/USB/aston-staging.json
npm run aston:offline:finalize -- --package /media/USB/aston-staging.json --signature manifest-signature.json --out /media/USB/aston-package.json
npm run aston:offline:verify -- --package /media/USB/aston-package.json --provider ./regulator-provider.mjs --state ./anti-rollback-state.json --expected-tenant tenant-123
```

The export path refuses to overwrite an existing output. Finalization also creates a new file rather than mutating the staging artifact.

### 12.3 Offline verifier contract

The regulator provider must implement three local cryptographic operations:

- `verifyRootSignature`: validate the Trust Bundle signature against the root public key/fingerprint pinned out-of-band.
- `verifyManifestSignature`: validate the detached package manifest using a separate regulator-pinned distribution publisher key.
- `verifyTimestampProof`: cryptographically validate the actual timestamp/transparency proof and bind it to SHA-256 of the canonical complete receipt envelope, including its signature. It must return null unless all checks pass.

The example provider intentionally fails closed for timestamp proofs. Therefore it is a template, not a production timestamp verifier; a real regulator-specific proof adapter is a release prerequisite. The verifier never accepts a caller-provided `verified: true` as proof.

Anti-rollback state stores registry/issuer scope, accepted registry version, complete Trust Bundle digest, predecessor digest, and root key ID. A valid new bundle must be strictly newer and directly reference the previously accepted bundle digest. Same version plus same digest is idempotent; same version with another digest is equivocation; lower versions and broken predecessor links fail closed. State is written atomically only after the bundle, receipt, manifest, and timestamp proof all verify. Regulators must protect and back up this state; deleting or restoring it to an older version is outside the SDK's protection boundary.

The CLI itself makes no network requests and disables global `fetch` in verify mode. This is not an OS-level air-gap guarantee: for production acceptance, run it on a host or isolated execution environment with network egress denied by the operating system/firewall. The SDK is pure and uses only caller-provided local trust/time providers.

### 12.4 Current maturity and release gate

Implemented in code (subject to CI and review): package construction, manifest digest checks, detached manifest signature verification, local root verification callback, receipt verification through the Trust Bundle, caller-owned timestamp validation, monotonic anti-rollback decisions, and atomic state update in the CLI.

Not yet implemented or proven: an actual timestamp/transparency proof format adapter, HSM/secure signing integration, hardened regulator state storage/backup, OS-enforced network isolation, USB custody/scan workflow, distribution mirrors, root-rotation ceremony tooling, and an end-to-end witnessed regulator trial. The tool does not generate or store private keys and does not publish artifacts.

No production Worker, Cloudflare resource, binding, secret, D1 database, Durable Object, Shopify theme, repository visibility, or license is changed by this code slice. A green CI run is code evidence only; it does not establish deployed infrastructure, key custody, regulator acceptance, or production air-gap assurance.
