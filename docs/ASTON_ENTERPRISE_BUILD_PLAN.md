# ASTON — Enterprise Build Plan (Modo Auditor)

**Estado:** Plan maestro interno; borrador sujeto a revisión del fundador y asesores profesionales  
**Fecha:** 2026-12-07  
**Regla de lanzamiento:** NO SALES / NO PILOT SALES until legal, compliance, security and operational gates are evidenced.

## Mandato

Construir primero la entidad, el marco contractual, la privacidad, los controles operativos y la capacidad de soporte. No vender, cotizar un piloto, aceptar datos de clientes ni afirmar cumplimiento/certificaciones hasta completar las puertas de salida de este plan.

Este plan no constituye asesoramiento legal, fiscal, contable ni una declaración de cumplimiento. Los requisitos dependen de jurisdicción, rol de ASTON, clientes, datos tratados y modelo de despliegue.

## Reglas no negociables

- Mantener ASTON OS 15.5 en su repositorio privado actual; no migrar a `aston-sovereign-core`.
- No alterar código ni infraestructura como parte de este plan documental.
- No publicar el tema Shopify, habilitar el NOC público ni lanzar un portal de clientes sin aprobación y pruebas.
- Shopify es únicamente marketing, contenido comercial y demos claramente rotuladas. El Engineering NOC es privado; el Customer Portal es una superficie separada.
- No declarar “GDPR compliant”, “CCPA compliant”, “EU AI Act compliant”, “SLSA L2”, “certified”, “privacy-preserving” ni “no PII” sin análisis, evidencia y revisión legal/técnica.
- No vender ni iniciar piloto hasta que el gate de lanzamiento esté firmado por el responsable y los asesores correspondientes.

## Semáforo de madurez

- **Ahora (sin inversión):** inventario, borradores, análisis de brechas, decisiones reversibles, revisión legal inicial, políticas internas, arquitectura y pruebas en entornos no productivos.
- **Antes de operar comercialmente:** entidad y titularidad definidas, contratos revisados, políticas publicadas y aplicables, privacidad y seguridad verificadas, soporte y respuesta a incidentes ensayados, entorno segregado, onboarding y aceptación de piloto.
- **Después de inversión / según necesidad:** subsidiaria extranjera, auditoría externa, certificaciones formales, DPO externo, SOC 2/ISO 27001, portal de clientes completo, CRM de pago, cobertura 24/7, oficinas y expansión regulatoria por país.

---

## Frente 1 — Legal y corporativo: blindaje

### Ahora
- [ ] Preparar matriz de opciones: Delaware C-Corp, entidad argentina (SAS/SRL/SA) y estructura alternativa sin holding.
- [ ] Obtener opinión coordinada de abogado corporativo argentino y abogado/CPA fiscal estadounidense sobre residencia fiscal, dirección efectiva, CFC, establecimiento permanente, retenciones, precios de transferencia, tratados y sustancia económica.
- [ ] Identificar fundador(es), beneficiarios finales, contribuciones, cap table propuesto y derechos sobre el código.
- [ ] Inventariar repositorios, commits, documentación, dominios, marcas, diseños, secretos comerciales, dependencias y licencias de terceros.
- [ ] Preparar cadena de titularidad (chain of title) y borrador de IP Assignment; no firmar ni transferir hasta definir entidad receptora, contraprestación, alcance, derechos morales y tratamiento fiscal.
- [ ] Hacer búsqueda preliminar de marcas ASTON OS y “Sovereign Control Plane” en Argentina (INPI), EE. UU. (USPTO), UE/España (EUIPO/OEPM según estrategia).
- [ ] Preparar NDA, EULA/SaaS Terms, Pilot Agreement/SOW, DPA, AUP y política de soporte para revisión profesional.
- [ ] Verificar nombres societarios, disponibilidad de marca y dominios; no asumir que “ASTON” es registrable o está libre.

### Después de inversión / decisión societaria
- [ ] Constituir la entidad elegida y abrir cuentas solo tras opinión profesional y aprobación expresa.
- [ ] Designar Registered Agent si se elige Delaware; calendarizar Annual Report y Franchise Tax.
- [ ] Obtener EIN y definir calendario fiscal/contable federal, estatal e internacional.
- [ ] Si aplica, presentar Form 5472 y declaraciones asociadas; evaluar transacciones reportables con partes relacionadas. No asumir que toda C-Corp extranjera debe presentar Form 5472 sin analizar hechos.
- [ ] Registrar marcas y completar cesiones/licencias de IP con documentos ejecutados.
- [ ] Incorporar subsidiaria argentina solo si el análisis fiscal, laboral, comercial y de sustancia lo justifica.

### Gate de salida
- [ ] Opinión legal/fiscal escrita.
- [ ] Entidad, accionariado y gobierno aprobados.
- [ ] IP chain of title y licencias revisadas.
- [ ] Contratos base aprobados por counsel.
- [ ] Calendario de obligaciones y responsable asignado.

## Frente 2 — Compliance global y privacidad

### Ahora
- [ ] Crear inventario de datos y mapa de flujos: Shopify, formularios, CRM, correo, Workers, D1, R2, Vectorize, logs, NOC, portal y proveedores.
- [ ] Determinar roles: controller/business, processor/service provider, subprocessor, joint controller; no asignarlos por defecto.
- [ ] Definir categorías de datos, propósitos, base legal, retención, ubicación, transferencias y derechos.
- [ ] Validar técnicamente si el SDK recibe, genera, conserva o transmite datos personales. La afirmación “el SDK no toca PII” queda **pendiente de prueba**, no se publica como hecho.
- [ ] Diseñar privacidad por defecto: minimización, separación de tenants, pseudonimización, retención limitada, cifrado, acceso mínimo y eliminación verificable.
- [ ] Redactar Privacy Notice, Terms, Cookies Notice, Acceptable Use Policy y Abuse Policy en español e inglés.
- [ ] Preparar registro de proveedores/subprocesadores y evaluación de transferencias internacionales.
- [ ] Evaluar necesidad de DPIA/DPIA-like assessment, DPA, SCCs, representante UE/UK, DPO y procesos de derechos según alcance real.
- [ ] Mapear AI Act por rol (provider/deployer/importer/distributor), tipo de sistema, finalidad prevista, usuarios y territorio. Clasificación de riesgo pendiente; no autodeclarar “no high-risk”.
- [ ] Mapear NIST AI RMF (Govern, Map, Measure, Manage) como marco voluntario de gestión de riesgo, no certificación.

### Después de inversión / expansión
- [ ] Auditoría externa de privacidad y seguridad.
- [ ] Evaluación formal de impacto cuando corresponda y asesoría local en cada mercado.
- [ ] Herramientas de consentimiento/cookies, DSAR y gestión de retención a escala.
- [ ] Programa de compliance continuo y formación.

### Gate de salida
- [ ] Data map y registro de tratamientos aprobados.
- [ ] Roles y bases legales documentados.
- [ ] Políticas revisadas por counsel y publicadas con datos reales de la entidad.
- [ ] Controles de cookies, derechos, incidentes, retención y eliminación probados.
- [ ] Claims de privacidad y AI governance respaldados por evidencia.

## Frente 3 — Infraestructura y centros operacionales

### Ahora
- [ ] Mantener el Engineering NOC como aplicación privada detrás de Cloudflare Access/MFA; validar identidad y autorización también en backend.
- [ ] Inventariar servicios existentes y reales: Workers, D1, Durable Objects, R2, Queues y Vectorize (si está provisionado); no mostrar un servicio como conectado sin evidencia.
- [ ] Definir paneles por capa: health, Golden Signals, SLO/error budget, dependencias, incidentes, auditoría y pipeline AUPC.
- [ ] Marcar cada señal como LIVE / STALE / UNAVAILABLE / DEMO; no simular salud.
- [ ] Separar el Customer Portal del NOC: identidad externa, tenant scope, proyección de datos, descarga de Trust Bundle/recibos y verificación independiente.
- [ ] Definir modelo de amenaza, RBAC, aislamiento tenant, logging, exportaciones, retención, revocación y recuperación.
- [ ] Diseñar Customer Portal sin reutilizar directamente privilegios de operadores.
- [ ] Ensayar denegación anónima, acceso cross-tenant, pérdida de identidad, falla de evidencia y recuperación.

### Después de inversión
- [ ] Portal customer-facing completo con pentest independiente.
- [ ] Observabilidad externa, SIEM, guardias/on-call y soporte 24/7 si se financia.
- [ ] Auditoría SOC 2/ISO 27001 si el mercado y los clientes lo exigen.
- [ ] Redundancia multi-región y DR conforme a RTO/RPO medidos y contratados.

### Gate de salida
- [ ] NOC inaccesible anónimamente y con permisos de backend comprobados.
- [ ] Customer Portal aislado, tenant-safe y con evidencias verificables.
- [ ] Backup/restore, incident response y runbooks ensayados.
- [ ] No hay indicadores demo presentados como telemetría real.

## Frente 4 — Web comercial Shopify y funnel

### Ahora
- [ ] Mantener Shopify como marketing y demos etiquetadas; la página pública `aston-mod-aston-command-center` fue despublicada como medida de contención.
- [ ] Revisar cada página, plantilla, script y endpoint para asegurar que no expone NOC, datos internos, secretos ni API privilegiada.
- [ ] Preparar contenido de producto y casos de uso como hipótesis/escenarios, no clientes ni resultados existentes.
- [ ] Diseñar estructura de tiers sin precios/planes vinculantes hasta definir coste, soporte, alcance y modelo contractual.
- [ ] Preparar Trust Center solo con artefactos verificables; badges SLSA, SOC 2, ISO u otros quedan prohibidos hasta obtener evidencia/validación correspondiente.
- [ ] Definir formulario mínimo: nombre laboral, email, organización, país, mensaje y consentimiento cuando corresponda; no pedir datos sensibles.
- [ ] Elegir CRM (Notion/HubSpot/otro) tras revisar DPA, subprocesadores, región, retención y transferencias.
- [ ] Diseñar confirmación de contacto y automatizaciones con baja frecuencia y opt-out; no activar envíos masivos.

### Después de inversión
- [ ] Implementar CRM, scoring, automatización y analítica con consentimiento/base legal.
- [ ] Publicar precios y tiers tras unit economics, soporte y aprobación.
- [ ] Publicar casos de estudio únicamente con autorización y métricas auditables.
- [ ] Data Room con acceso nominal, NDA, logs y documentos versionados.

### Gate de salida
- [ ] Web pública revisada, políticas publicadas y formularios probados.
- [ ] Claims técnicos revisados y respaldados.
- [ ] Sin rutas internas ni acceso privilegiado desde Shopify.
- [ ] CRM y correos con controles de privacidad y baja.

## Frente 5 — Operaciones internas y onboarding

### Ahora
- [ ] Mantener `docs/OPERATIONS_MANUAL.md` como borrador SRE y ejecutar tabletop exercises.
- [ ] Crear inventario de servicios, contactos, severidades, escalamiento, backups y dependencias.
- [ ] Definir baseline de disponibilidad, latencia, errores, verificación y completitud de evidencias antes de comprometer SLO.
- [ ] Verificar CI en repositorio privado. El bloqueo de facturación reportado debe resolverse y los workflows re-ejecutarse con logs legibles; “sin logs” no equivale a éxito ni a fallo de código.
- [ ] Preparar onboarding de una página: contrato, tenant, responsables, datos permitidos, credenciales/keys, Trust Bundle, pruebas y cierre.
- [ ] Definir key ceremony: generación Ed25519 en entorno controlado, custodia, rotación, revocación, recuperación y nunca enviar claves privadas por email/chat.
- [ ] Crear procedimiento de soporte, incidentes, comunicación y cierre/borrado de datos.

### Después de inversión
- [ ] Equipo de SRE, seguridad, soporte y customer success.
- [ ] On-call formal y cobertura 24/7 si se contrata.
- [ ] Formación, simulacros periódicos y auditoría de terceros.

### Gate de salida
- [ ] Manual y runbooks ensayados con evidencia.
- [ ] Onboarding validado en staging.
- [ ] Key management y verificación offline probados.
- [ ] Canal de soporte y escalamiento operativos.

---

## Separación de superficies obligatoria

| Superficie | Audiencia | Permitido | Prohibido |
|---|---|---|---|
| Shopify público | Prospectos | Marketing, contenido, formularios mínimos, demos señalizadas | NOC, controles, datos de clientes, claims no verificados |
| Engineering NOC privado | Operadores ASTON | Salud interna, incidentes, auditoría y controles autorizados | Acceso público o de clientes por defecto |
| Customer Portal | Clientes autenticados | Datos propios, recibos y evidencias autorizadas | Controles internos, cross-tenant, logs sensibles |
| Verificador offline | Cliente/auditor | Validación independiente con trust material | Dependencia exclusiva de un dashboard ASTON |

## Prohibición de ventas y gate final

No se permite:
- Cotizar o vender pilotos, suscripciones ni servicios.
- Procesar datos reales de clientes.
- Afirmar cumplimiento legal, certificación, SLA, soporte 24/7 o disponibilidad medida sin pruebas.
- Publicar Trust Center con badges no obtenidos.
- Firmar acuerdos o aceptar obligaciones.

El gate se abre solo cuando todos los cinco frentes tienen evidencia suficiente, revisión legal/técnica y aprobación escrita del responsable. La inversión puede financiar fases posteriores, pero no sustituye los controles básicos previos.

## Registro de decisiones pendientes

- [ ] ¿Delaware C-Corp, entidad argentina u otra alternativa? Pendiente de opinión legal/fiscal.
- [ ] ¿Holding + subsidiaria o una sola entidad inicial? Pendiente de análisis de sustancia y costes.
- [ ] ¿Titular actual de cada componente IP y derechos de colaboradores? Pendiente de auditoría.
- [ ] ¿Qué servicios cloud están efectivamente provisionados y monitorizados? Pendiente de inventario.
- [ ] ¿Qué datos personales trata cada componente? Pendiente de data mapping.
- [ ] ¿Qué jurisdicciones/sectores se atenderán primero? Pendiente de estrategia comercial y regulatoria.
