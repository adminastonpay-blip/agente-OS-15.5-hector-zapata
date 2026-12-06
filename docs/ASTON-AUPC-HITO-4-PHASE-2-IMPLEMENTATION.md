# Hito 4 — Fase 2: Key Registry y Trust Bundle Contract

**Estado:** código propuesto para revisión; no desplegado.  
**Aislamiento:** Worker de registro separado y Durable Object SQLite propio. No D1, no cambios a AupcReceiptStore.  
**Operación:** no se crearon recursos Cloudflare, no se cambiaron bindings o secretos productivos y no hubo despliegues ni rotaciones.

## 1. Componentes

- src/do/sovereign-key-registry.ts: almacén SQLite append-only, validación de secuencia/cadena hash y proyección histórica de claves públicas.
- src/registry-worker.ts: adaptador interno del servicio. Solo reenvía POST /v1/events/append y POST /v1/keys/resolve al DO.
- wrangler.registry.toml: configuración independiente del Worker aston-aupc-key-registry con workers_dev=false y sin rutas públicas.
- src/core/aupc-verifier.ts: aplica límites independientes de revoked_at y compromise_effective_at.
- src/core/aupc-trust-bundle.ts: contrato y verificador portable de paquetes de confianza firmados por una raíz externa.

El Worker principal mantiene el binding opcional AUPC_TRUST_REGISTRY sin conectarlo todavía al nuevo servicio. La conexión se hará solo después de revisión y aprobación operativa. Mientras no exista un servicio confiable configurado, el endpoint hospedado sigue fallando cerrado.

## 2. Contrato append-only

El DO persiste eventos ordenados por version, con event_id y event_hash únicos. Triggers SQLite rechazan UPDATE y DELETE. Cada evento contiene:

- schema_version, event_id, registry_id, issuer_id, key_id y event_type;
- secuencia estricta version y previous_event_hash;
- effective_at separado de recorded_at;
- actor y approval con actor y aprobador distintos;
- referencia de aprobación, digest del comando aprobado y reason_code;
- material Ed25519 público solamente en KEY_REGISTERED.

Eventos soportados: KEY_REGISTERED, KEY_ACTIVATED, KEY_RETIRED, KEY_REVOKED y KEY_COMPROMISE_DECLARED. No hay endpoints de corrección, actualización o borrado. El DO valida el digest exacto del comando, secuencia, ámbito y transiciones. Las lecturas reproducen y verifican la cadena completa; una inconsistencia falla cerrada con 503.

**Límite de autoridad:** el DO no autentica identidades corporativas por sí solo. El servicio administrativo que invoque /v1/events/append debe autenticar actor y aprobador, comprobar evidencia de aprobación y garantizar separación de funciones. El servicio de registro no debe exponerse por una ruta pública.

## 3. Revocación normal vs. compromiso

- revoked_at es la fecha efectiva de revocación administrativa. Un recibo con timestamp independiente anterior puede verificarse históricamente; uno igual o posterior es INVALID.
- compromise_effective_at representa el límite de compromiso de la clave. Un recibo igual o posterior es INVALID.
- Si una clave está revoked y falta revoked_at, el resultado es INDETERMINATE.
- Si cualquiera de los límites está malformado, el verificador no adivina y devuelve INDETERMINATE.

El timestamp debe provenir de una autoridad independiente y cubrir el digest del envelope canónico completo, incluida la firma. signed_at no es una fuente de tiempo confiable.

## 4. Formato Trust Bundle v1

El paquete es un sobre JSON con payload, payload_digest y root_signature:

~~~json
{
  "payload": {
    "schema": "aston.aupc.trust-bundle",
    "schema_version": "1.0.0",
    "registry_id": "aston-registry-prod",
    "issuer_id": "ASTON_OS",
    "registry_version": 42,
    "issued_at": "2026-12-06T12:00:00.000Z",
    "not_before": "2026-12-06T12:00:00.000Z",
    "expires_at": "2026-12-13T12:00:00.000Z",
    "previous_bundle_digest": "sha256-hex-of-previous-complete-bundle",
    "event_log_head": "sha256-hex-of-latest-registry-event",
    "event_count": 42,
    "keys": [
      {
        "key_id": "aston-signing-2026-01",
        "algorithm": "Ed25519",
        "public_key_raw_b64url": "base64url-raw-public-key",
        "status": "retired",
        "valid_from": "2026-11-01T00:00:00.000Z",
        "valid_until": "2026-12-05T00:00:00.000Z",
        "revoked_at": null,
        "compromise_effective_at": null
      }
    ]
  },
  "payload_digest": "sha256-hex-of-canonical-payload",
  "root_signature": {
    "key_id": "aston-registry-root-2026",
    "algorithm": "Ed25519",
    "signature_encoding": "base64url",
    "signature": "base64url-ed25519-signature"
  }
}
~~~

### Canonicalización y firma

1. Serializar payload mediante canonical JSON con claves ordenadas de forma determinista.
2. Calcular payload_digest = SHA-256(UTF8(canonical(payload))).
3. Firmar con una clave raíz Ed25519 offline el mensaje exacto formado por ASTON_AUPC_TRUST_BUNDLE_V1, un salto de línea y el digest hexadecimal.
4. Insertar la firma en root_signature. La firma no forma parte del payload digest.
5. El regulador valida root_signature.key_id contra una huella fijada fuera de banda; nunca acepta una raíz incluida por el propio bundle.

previous_bundle_digest es el SHA-256 de la canonicalización del sobre completo anterior, incluida su firma. El regulador conserva el digest más reciente aceptado y exige continuidad. registry_version debe crecer monótonamente; un bundle antiguo produce detección de rollback. not_before y expires_at delimitan frescura; se propone una vigencia máxima inicial de siete días, sujeta a aprobación del regulador.

La raíz de Trust Bundle es distinta de la clave que firma recibos AUPC. Su clave privada permanece offline o en una ceremonia/HSM independiente y nunca se introduce en este Worker, el DO, variables de entorno, recibos, logs ni paquetes. La rotación de raíz requiere transición dualmente firmada o ceremonia de recuperación previamente acordada.

## 5. Verificación independiente

verifyAupcTrustBundle valida esquema, ámbito registry/issuer, versión mínima, ventana temporal, digest, duplicados de key_id, continuidad con el digest anterior y firma raíz mediante un callback. El callback debe resolver exclusivamente la raíz fijada por el regulador. El paquete no puede autoprovisionar su propia raíz.

El verificador no equivale a publicación ni certificación externa. La exportación, firma offline, publicación y retención externa de snapshots/checkpoints siguen siendo pasos operativos separados.

## 6. Límites y criterios de salida

- No se almacena material privado ni se modifica el almacén de recibos.
- No se habilita todavía el binding AUPC_TRUST_REGISTRY al nuevo servicio.
- No se crea endpoint público para escritura de lifecycle events.
- El digest de aprobación demuestra correspondencia con el comando presentado, no sustituye la autenticación/approval del servicio administrativo.
- El hash chain detecta alteración local; no evita que un operador privilegiado reescriba toda la base. Para evidencia resistente a reescritura completa hacen falta checkpoints firmados por la raíz independiente y retención externa.
- La prueba de código/CI no acredita despliegue, custodia HSM ni aceptación regulatoria.

**Criterio de salida:** revisión de código, npm run check, npm run test:aupc-registry y CI verde. La habilitación del servicio, el binding del issuer y cualquier operación de claves quedan fuera de esta PR y requieren aprobación separada.
