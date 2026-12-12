# ASTON — Company Readiness & Commercial Plan v1

**Fecha de corte:** 2026-12-05  
**Repositorio principal:** `adminastonpay-blip/agente-OS-15.5-hector-zapata`  
**Base revisada:** `main` en `5b95978f735073caed58afe0484ae5eeb8f0c144`  
**Estado:** evaluación preliminar basada en evidencia disponible; no es auditoría independiente, asesoramiento legal, valoración financiera ni certificación.

## 1. Decisión ejecutiva

**Sí: ASTON ya tiene suficiente base técnica e intelectual para iniciar la preparación de una empresa tecnológica y salir a validar clientes.** No está demostrado todavía que exista un producto empresarial listo para desplegarse en clientes, una operación productiva con SLA, una certificación independiente, ingresos recurrentes ni una valoración de mercado.

La recomendación es constituir la empresa y comercializar primero servicios de evaluación y pilotos controlados, mientras se termina de endurecer el producto. No vender todavía una promesa de plataforma plenamente productiva.

### Tesis de empresa

ASTON puede posicionarse como infraestructura neutral de **gobernanza y aseguramiento de autoridad y consecuencias para sistemas autónomos**: comprobar quién delegó qué autoridad a un agente, qué límites aplican, quién aprobó una acción concreta, qué ocurrió realmente y cómo un tercero puede verificar la evidencia.

Nombre de trabajo del producto: **ASTON GLOBAL TRUST FABRIC (AGTF)**. Es una hipótesis de categoría y marca, no una afirmación de singularidad, patente o estándar ratificado.

## 2. Alcance y método de inspección

Se revisaron mediante GitHub:
- Repositorio principal privado, visibilidad, rama por defecto, archivos de configuración, scripts, README, LICENSE y SECURITY.md.
- Pull requests recientes y estado de fusión.
- Ejecuciones y trabajos de CI del commit actual de main.
- Documentos de AUPC, readiness, estrategia, ARP-1 y licencias.
- Repositorios relacionados visibles en la cuenta: ARP-1, ASTON Trust Infrastructure, OTS verifier, Attestation SDK y aston-sovereign-core.

No se ejecutó un checkout local en este pase. No se realizaron cambios en runtime, secretos, bindings, D1/DO, infraestructura Cloudflare ni producción. La auditoría de código fuente fue selectiva, no un análisis exhaustivo línea por línea. No se ejecutó un escáner independiente adicional desde este informe.

## 3. Inventario y evidencia técnica

### 3.1 Repositorio principal

- `agente-OS-15.5-hector-zapata` está privado y usa `main` como rama por defecto.
- Último commit observado al corte: `5b95978f735073caed58afe0484ae5eeb8f0c144`, merge de PR #117.
- El paquete principal declara `UNLICENSED`; el archivo LICENSE declara software propietario/confidencial.
- TypeScript estricto está habilitado.
- `package.json` contiene scripts diferenciados para seguridad, Control Gate, tokens, recuperación, RAG/tenant isolation, AUPC, observabilidad y ensayos D1 locales.
- `SECURITY.md` define reporte privado, pruebas no destructivas, datos sintéticos, fail-closed y aprobación explícita para operaciones productivas.

### 3.2 CI verificado en el commit actual

En el commit `5b95978f735073caed58afe0484ae5eeb8f0c144` se observaron cinco workflows completados con conclusión `success`:
1. Cloudflare CI.
2. Dependency Vulnerability Audit.
3. ASTON Supply Chain Assurance.
4. Secret Leak Scan.
5. Scorecard supply-chain security.

El trabajo de Cloudflare CI reportó éxito en:
- TypeScript check y Wrangler dry-run.
- Ensayos D1 locales de compatibilidad, rollback, snapshot de esquema y contratos de consumidores.
- Regresiones de seguridad, PII/HMAC, observabilidad, Control Gate, tokens, recuperación y aislamiento RAG multi-tenant.
- Pruebas adversariales de emisión AUPC y verificador independiente.
- Miniflare: SQLite AUPC Durable Object con idempotencia, aislamiento de tenant y persistencia tras reinicio.
- Miniflare: Worker local + SAFETY Durable Object y pruebas de ventanas de rate limit SQLite.
- Dry-run de configuraciones de producción y staging.

**Interpretación:** evidencia fuerte de CI para el código revisado y sus fixtures locales. No equivale a una auditoría externa, a una prueba en Cloudflare productivo ni a un SLA de servicio.

### 3.3 Capacidades y madurez

| Capacidad | Evidencia encontrada | Estado comercial honesto |
|---|---|---|
| Control Gate / políticas | Código y suites de seguridad/ red-team en CI | Implementado y CI-tested; falta evaluación externa |
| SafetyInterlock | Durable Object y pruebas Miniflare | Implementado y CI-tested localmente |
| AUPC emisión | Ruta, firma y fuente autoritativa requerida | Código integrado; precondiciones productivas pendientes |
| AUPC receipts | SQLite DO, idempotencia, tenant partitioning, reinicio Miniflare | CI-tested localmente; producción no verificada |
| Verificador AUPC | Estados VALID / INVALID / INDETERMINATE y evidencia temporal requerida | Implementado como núcleo; confianza/registro de claves y adaptadores aún pendientes |
| D1 | Esquema canónico y ensayos locales | Contratos locales probados; drift e historial productivo no resueltos |
| Observabilidad/Health | Health privado D1-only y tests | Parcial; no es health integral de plataforma |
| Multi-tenant | Pruebas de aislamiento en varios dominios | Evidencia de pruebas; requiere evaluación independiente |
| Recuperación | Tokens, gates y flujos de recuperación con pruebas | Implementado/CI-tested en los caminos cubiertos |
| Operación productiva AUPC | La observación previa del Worker no mostró AUPC_RECEIPTS ni AUPC_PROOF_SOURCE | No verificada; no comercializar como activa |

### 3.4 Límite crítico de producción

La readiness baseline fusionada en PR #117 registra que la última versión del Worker inspeccionada era anterior a PR #114/#115 y no exponía los bindings `AUPC_RECEIPTS` ni `AUPC_PROOF_SOURCE`. El endpoint de ingeniería requiere identidad privilegiada y solo consulta D1; el intento más reciente del usuario devolvió `authentication_required`.

Cloudflare ha aplicado límites a la cuenta del propietario. Por tanto, no se debe insistir con requests, despliegues ni pruebas remotas hasta resolver el acceso y la facturación. Esto no demuestra que D1 esté caído: significa que el chequeo no llegó a ejecutar su probe autenticado.

## 4. Portafolio de propiedad intelectual y licencias

La cuenta contiene activos diferenciados que deben inventariarse como un solo portafolio económico, sin mover ni migrar repositorios:

| Activo | Hallazgo | Acción necesaria |
|---|---|---|
| ASTON OS 15.5 | Repositorio privado; LICENSE propietario; paquete UNLICENSED | Preservar historial, accesos y titularidad; revisar contribuciones |
| ARP-1 | Especificación pública draft bajo CC BY 4.0 según LICENSING.md | Mantener claro que la licencia cubre el texto de especificación, no código, marca o patentes |
| ASTON Attestation SDK | Repositorio público con Apache-2.0 y release v1.0.0 | Tratar esa versión como open source; no asumir que puede relicenciarse unilateralmente |
| ASTON Trust Infrastructure | Repositorio público; código descrito como propietario, documentación de licencias aún draft | Resolver aviso/licencia visible, copyright, contribuciones y política de distribución antes de comercializar |
| OTS verifier | Repositorio privado visible; README no recuperado en esta inspección | Inspección específica pendiente |
| aston-sovereign-core | Repositorio privado, sin contenido útil confirmado en esta revisión | No migrar ni depender de él; queda fuera del camino operativo actual |

**Riesgos prioritarios de IP:**
1. Obtener cesiones/contratos de todos los colaboradores, contratistas y autores que hayan contribuido al software, documentación, marca y diseños.
2. Crear inventario de dependencias y licencias de terceros (SBOM ya se genera en CI; revisar su artefacto y avisos).
3. Resolver explícitamente el régimen de ASTON Trust Infrastructure: repo público no equivale a licencia open source, pero una licencia ausente o ambigua crea incertidumbre para clientes.
4. Registrar titularidad y cadena de custodia de marcas, dominios, claves de firma, documentación y releases.
5. Encargar búsqueda de anterioridades, análisis claim-by-claim y freedom-to-operate antes de patentar o afirmar exclusividad. El propio estudio estratégico preliminar ya identifica patentes y soluciones cercanas; no es dictamen legal.

No publicar detalles técnicos adicionales que puedan ser sensibles hasta que counsel revise estrategia de patentes y secretos comerciales.

## 5. Mercado, compradores y posicionamiento

El mercado de gobernanza y seguridad de agentes está activo y competido. Microsoft Entra Agent ID cubre identidad, lifecycle y acceso de agentes; AWS Bedrock AgentCore aporta runtime, gateway y políticas; Credo AI trabaja en inventario, gobernanza y riesgo; Palo Alto Prisma AIRS se posiciona en seguridad de agentes. OWASP publicó riesgos específicos de aplicaciones agentic, y existen estándares y protocolos relevantes como W3C Verifiable Credentials y RFC 9943/SCITT.

**No competir de inicio** como:
- Un nuevo proveedor generalista de identidad.
- Un firewall o escáner de prompt injection.
- Un dashboard genérico de observabilidad.
- Una consultora que promete “cumplimiento automático” de normas.

**Diferenciación a probar**:
- Autoridad delegada limitada y atenuada a través de organizaciones.
- Enforcement en el sistema receptor, no confianza automática en la decisión del emisor.
- Aprobación humana vinculada criptográficamente al digest exacto de la acción.
- Separación entre acción solicitada, acción autorizada y resultado observado.
- Receipt verificable de forma independiente y offline.
- Revocación, incertidumbre explícita y fail-closed en acciones de alto impacto.

La diferenciación no está probada como única. Debe compararse con plataformas comerciales, IAM, policy engines, VC, SCITT y proyectos emergentes.

### Segmentos iniciales recomendados

1. Fintech, pagos y bancos: agentes que operan con dinero, datos o cambios de cuenta.
2. Seguros: autorización y evidencia de decisiones automatizadas.
3. SaaS B2B y plataformas con MCP/tools: control de agentes que invocan APIs y conectores.
4. Proveedores de infraestructura/cloud y consultoras de ciberseguridad: integración y assurance independiente.

Empezar con un único flujo de trabajo de alto valor, no con “todos los sectores críticos”.

## 6. Oferta comercial inicial

### Producto A — ASTON Agent Governance Assessment

Servicio de 2–3 semanas:
- Inventario acotado de agentes, herramientas, identidades y permisos.
- Mapa de riesgos y límites de autoridad.
- Evaluación frente a controles relevantes de OWASP/NIST y políticas del cliente.
- Plan de remediación priorizado.
- Informe ejecutivo y paquete de evidencias.

**Precio de prueba sugerido:** USD 4.000–10.000 por evaluación. Es una hipótesis de pricing para entrevistas, no un precio de mercado validado.

### Producto B — ASTON Authority Assurance Pilot

Piloto de 6–8 semanas, un flujo y un cliente:
- Un agente y un conjunto limitado de herramientas.
- Delegación acotada y policy gate.
- Aprobación humana ligada a la acción.
- Registro de resultado y receipt.
- Verificación independiente sobre datos sintéticos o entorno del cliente.
- Informe de aceptación y brechas.

**Precio de prueba sugerido:** USD 15.000–35.000. No ofrecer garantías de producción ni certificación durante esta fase.

### Producto C — ASTON Enterprise Assurance Platform

Solo después de superar gates técnicos y comerciales:
- Suscripción anual por entorno/volumen/identidades o acciones.
- Control plane, policy integrations, receipts, verifier, audit export y soporte.
- Despliegue SaaS privado o customer-managed, según madurez y demanda demostrada.

**Hipótesis inicial de precio:** USD 30.000–120.000 anuales por cliente enterprise, a validar con disposición real a pagar, costo de servicio, soporte y competencia.

No hay clientes, ARR, churn, CAC, margen ni pipeline verificados en esta inspección. No presentar estas cifras como ingresos o valoración.

## 7. Modelo de negocio y ruta de ingresos

**Fase 1 — Servicios de alto valor:** assessment, arquitectura, pruebas de seguridad y piloto acotado. Esto permite vender conocimiento y evidencia sin fingir que toda la plataforma está lista.

**Fase 2 — Pilotos repetibles:** empaquetar un único flujo de cross-organization assurance y un verificador reproducible. Medir tiempo de integración, tasa de bloqueos correctos, falsos positivos, latencia, costo por acción y calidad de evidencia.

**Fase 3 — Licencia enterprise:** convertir los componentes repetidos en producto, con soporte, actualizaciones, auditoría, aislamiento, observabilidad y SLA medibles.

**Fase 4 — Ecosistema:** integradores, proveedores de identidad, cloud, auditoría y aseguradoras; no asumir que una red o marketplace aparece sin adopción.

## 8. Plan de 90 días

### Días 1–30: preparación empresarial y producto demostrable
- Cerrar inventario de repositorios, licencias, autores y dependencias.
- Reproducir localmente todos los tests y conservar logs/versiones.
- Construir demo sintética: dos organizaciones, tres agentes, una delegación, una aprobación, un bloqueo fuera de alcance, un receipt y verificación offline.
- Preparar threat model, arquitectura de referencia, demo script y ficha de seguridad.
- Entrevistar 15 compradores potenciales; no vender antes de entender el dolor.

### Días 31–60: validación comercial
- Realizar 5 talleres de discovery con equipos de seguridad, riesgo o arquitectura.
- Presentar 3 propuestas de piloto con alcance fijo.
- Medir willingness-to-pay, requisitos de procurement, integración y objeciones.
- Obtener revisión externa de seguridad del flujo principal.
- Resolver la licencia del ATI y la cadena de titularidad de IP.

### Días 61–90: primer piloto
- Elegir un design partner con entorno aislado y datos sintéticos.
- Ejecutar piloto con criterios de aceptación escritos.
- Documentar resultados, límites y brechas.
- Convertir solo las capacidades validadas en oferta anual.
- Decidir si se necesita inversión, socio técnico o alianza comercial.

## 9. Gates antes de afirmar “enterprise-ready”

- AUPC end-to-end desplegado y probado con claves y trust registry gestionados correctamente.
- Verificador independiente que valide firma, clave, tiempo, revocación y evidencia.
- Pruebas de aislamiento multi-tenant y adversariales revisadas por tercero.
- Threat model y secure SDLC completos; contacto de seguridad y safe-harbor publicados.
- Observabilidad, alertas, backups, recuperación, incident response y rollback probados.
- SLA, soporte, privacidad, retención, DPA y contratos revisados.
- Pruebas de carga, límites, latencia y costo con perfil de uso real.
- Despliegue reproducible y cadena de suministro de software verificable.
- Evidencia de piloto y referencias de clientes.

## 10. Constitución de la empresa en Argentina

Una SAS puede ser una alternativa a evaluar para una startup tecnológica, incluida la posibilidad de una persona socia, pero la vía y requisitos dependen del registro y jurisdicción aplicable. En CABA interviene IGJ; en otras jurisdicciones puede intervenir el registro público local. Debe revisarlo un contador y abogado local antes de elegir estructura.

Antes de presentar trámites:
- Confirmar jurisdicción, domicilio y residencia fiscal.
- Elegir denominación y revisar marcas/nombres similares.
- Definir accionistas, administradores, capital, objeto y reglas de gobierno.
- Documentar cesión/licencia de IP a la sociedad.
- Inscribir la sociedad y obtener CUIT/alta fiscal según corresponda.
- Abrir cuenta bancaria y organizar contabilidad, facturación, impuestos, contratos y privacidad.
- Revisar exportación de software/servicios, IVA, Ingresos Brutos y obligaciones laborales con profesionales.

No se inició ninguna constitución ni trámite oficial.

## 11. Riesgos principales y mitigación

| Riesgo | Nivel preliminar | Mitigación |
|---|---|---|
| Diferencia entre main y Worker productivo | Crítico | No prometer producción; reconciliar solo con acceso autorizado |
| AUPC key authority y proof source incompletos en runtime | Crítico | Completar y probar en entorno controlado antes de vender |
| Límites/deuda Cloudflare | Alto | Trabajo local/CI; no desplegar ni generar consumo remoto |
| Licencias/IP en varios repos | Alto | Auditoría legal de titularidad y avisos antes de licencia comercial |
| Competidores fuertes y estándares adyacentes | Alto | Enfocar en workflow cross-org medible y demostrar ventaja |
| Sin clientes/ingresos verificados | Alto | Discovery y pilotos pagados |
| Patentabilidad/FTO inciertos | Alto | Counsel y búsqueda por reivindicaciones; no divulgar claims sensibles |
| Capacidad operativa de soporte/SLA no probada | Alto | Empezar con piloto limitado y contratos con alcance claro |

## 12. Conclusión

ASTON está en una etapa de **startup tecnológica pre-comercial con activos de ingeniería reales, CI madura para varias rutas y una tesis diferenciadora plausible**. Tiene base suficiente para organizar una empresa, proteger su IP, entrevistar compradores y ofrecer un assessment/piloto acotado.

Todavía no hay evidencia suficiente para afirmar que ASTON es una infraestructura crítica certificada, un producto SaaS listo para producción, una compañía con tracción, una patente concedida o una empresa valorada en USD 100M.

La prioridad no es agregar más módulos. Es convertir las capacidades ya construidas en una demostración independiente, un piloto pagado, titularidad de IP clara y un producto repetible.

## Fuentes de referencia

- OWASP Top 10 for Agentic Applications 2026: https://genai.owasp.org/top-10-for-agentic-applications-2026/
- Microsoft Entra Agent ID: https://learn.microsoft.com/en-us/entra/agent-id
- W3C Verifiable Credentials Data Model 2.0: https://www.w3.org/TR/vc-data-model/
- IETF RFC 9943 / SCITT: https://datatracker.ietf.org/doc/rfc9943/
- NIST AI RMF: https://www.nist.gov/itl/ai-risk-management-framework
- Argentina — SAS (IGJ): https://www.argentina.gob.ar/justicia/igj/lo-que-tenes-que-tener-en-cuenta-antes-de-crear-una-sas
- Argentina — Ley 27.349, SAS: https://www.argentina.gob.ar/justicia/derechofacil/leysimple/sociedad-por-acciones-simplificada-sas

---
*Documento de estrategia y preparación comercial. No constituye asesoramiento legal, contable, tributario, de inversión, una auditoría independiente, una certificación ni una valoración financiera.*
