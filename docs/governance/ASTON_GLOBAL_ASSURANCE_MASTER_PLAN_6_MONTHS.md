# ASTON Global Assurance, Architecture & Compliance Master Plan
## Programa maestro de seis meses — Diciembre 2026 a junio 2027

- **Versión:** 1.0
- **Fecha:** 7 de diciembre de 2026
- **Clasificación:** interno confidencial
- **Estado:** propuesta para revisión y aprobación; no es una política corporativa vigente
- **Plataforma:** ASTON OS 15.5
- **Programa:** ASTON Global Assurance, Architecture & Compliance Program (AGAACP)

> **Propósito.** Organizar, priorizar y verificar los requisitos empresariales, legales, técnicos y operativos de ASTON. Este documento es la referencia de procedimiento para retomar el programa, revisar pendientes, aplicar gates y evitar que requisitos críticos queden invisibles.

> **Límite de garantía.** Ninguna norma, certificación o programa puede garantizar ausencia absoluta de vulnerabilidades, controversias, demandas o problemas de uso. El objetivo es prevenir, reducir, detectar, responder y demostrar controles eficaces. Este documento no es asesoramiento legal, fiscal ni una certificación.

## 1. Mandato y reglas no negociables

1. No declarar cumplimiento sin evidencia verificable.
2. No confundir borrador con política aprobada, código con capacidad desplegada ni prueba interna con auditoría independiente.
3. Mantener ASTON OS 15.5 en su repositorio privado actual. No migrar ni reestructurar por iniciativa propia.
4. Mantener congelados código, Cloudflare, producción y Shopify hasta autorización específica y renovada.
5. No constituir sociedades, transferir IP, abrir cuentas, contratar servicios ni firmar documentos legales sin aprobación expresa y revisión profesional.
6. Priorizar inventario, arquitectura, análisis de brechas y documentación antes de cambios irreversibles.
7. Cada requisito debe tener ID, aplicabilidad, jurisdicción, responsable, evidencia, dependencia, fecha objetivo y criterio de cierre.
8. Si un requisito no aplica, registrar la justificación y quién la aprobó.
9. Si falta evidencia crítica o un gate falla, detener el avance y mantener la fase abierta.
10. Al reanudar el proyecto, comenzar por el último estado confirmado, los bloqueos y la evidencia nueva.

## 2. Objetivo al cierre de seis meses

Disponer de un expediente coherente y revisable que incluya:
- Arquitectura documentada y revisada.
- Registro de riesgos y matriz de aplicabilidad legal/normativa.
- Chain of title y situación de IP documentadas.
- Políticas, controles y responsables definidos.
- Evidencias técnicas verificadas y hallazgos priorizados.
- Planes de incidentes, continuidad y recuperación.
- Paquete de seguridad y due diligence para clientes enterprise.
- Hoja de ruta realista para auditorías y certificaciones.

No se deben implementar o certificar indiscriminadamente todos los marcos existentes. La aplicabilidad depende del producto, la actividad, el rol contractual, los datos, el sector y los países.

## 3. Calendario y gates

| Periodo | Fase | Trabajo | Criterio de salida |
|---|---|---|---|
| Diciembre 2026 | G0 — Inventario y alcance | Inventario de repositorios, servicios, proveedores, documentos, datos, IP, personas, decisiones y congelamientos. | Inventario con propietario; alcance y supuestos aprobados; brechas clasificadas. |
| Enero 2027 | G1 — Arquitectura | 15 planos, mapa de datos, límites de confianza, amenazas, ADR, APIs y dependencias. | Diagramas versionados y revisados por ingeniería y seguridad. |
| Febrero 2027 | G2 — Legal, privacidad e IP | Matriz de jurisdicciones; estructura societaria objetivo; chain of title; empleo internacional; privacidad, transferencias y contratos. | Preguntas y decisiones remitidas a asesores; supuestos legales no presentados como hechos. |
| Marzo 2027 | G3 — Sistema integrado de gestión | Riesgos, políticas, controles, roles, proveedores, SDLC, IAM, IA, continuidad y evidencias. | Controles con propietarios y evidencias esperadas; políticas listas para aprobación. |
| Abril 2027 | G4 — Validación | Plan y ejecución autorizada de pruebas de seguridad, aislamiento, restauración, incidentes y supply chain. | Resultados reproducibles; hallazgos clasificados; plan correctivo asignado. |
| Mayo–junio 2027 | G5 — Assurance y preparación comercial | Revisión independiente, corrección de brechas, data room, paquete de seguridad y roadmap SOC 2/ISO. | Informe de preparación, limitaciones declaradas y decisión sobre auditorías/certificaciones. |

Las fechas son objetivos de planificación, no promesas. Si un gate no se supera, la fase permanece abierta.

## 4. Planos de arquitectura obligatorios

Cada plano debe tener ID, versión, fecha, autor, revisor, alcance, leyenda, supuestos, interfaces, flujos, límites de confianza, riesgos, controles asociados y enlaces al registro maestro.

| ID | Plano | Contenido mínimo |
|---|---|---|
| A01 | Contexto empresarial | ASTON, clientes, usuarios, proveedores, reguladores, integraciones y responsabilidades. |
| A02 | Arquitectura lógica | Dominios, servicios, componentes, interfaces y dependencias. |
| A03 | Despliegue físico/cloud | Cuentas, entornos, regiones, servicios cloud, redes, almacenamiento y administración. |
| A04 | Flujos y clasificación de datos | Origen, destino, finalidad, sensibilidad, residencia, retención, transferencias y eliminación. |
| A05 | Identidad y confianza | Personas, servicios, dispositivos, roles, MFA, federación y privilegios. |
| A06 | Seguridad y amenazas | Threat model, superficies de ataque, controles, secretos y criptografía. |
| A07 | Aislamiento multi-tenant | Fronteras por tenant, autorización contextual, almacenamiento y pruebas anti-cross-tenant. |
| A08 | IA y agentes | Modelos, proveedores, herramientas, permisos, autonomía, supervisión y puntos de parada. |
| A09 | Autorización y ejecución | Control Gate, SafetyInterlock, AUPC, aprobación humana, ejecución y rechazo seguro. |
| A10 | Auditoría y evidencias | Eventos, trazas, integridad, firmas, atestaciones, retención y verificación independiente. |
| A11 | Continuidad y resiliencia | Zonas de fallo, backups, redundancia, dependencias, RTO/RPO y recuperación. |
| A12 | CI/CD y supply chain | Repositorios, runners, aprobaciones, SBOM, firma, procedencia y promoción de artefactos. |
| A13 | Operaciones globales | Equipos, turnos, guardias, severidades, escalamiento y comunicaciones. |
| A14 | Privacidad | Roles, datos personales, DPIA, transferencias, derechos, subprocesadores y borrado. |
| A15 | Recuperación ante desastres | Escenarios, runbooks, restauración, pruebas, responsables y resultados. |

## 5. Marcos y normas a evaluar

La matriz de aplicabilidad debe evaluar, entre otros:

- **Seguridad y privacidad:** ISO/IEC 27001, 27002, 27005, 27017, 27018, 27701; NIST CSF 2.0; NIST SP 800-53.
- **Ingeniería y supply chain:** NIST SP 800-218 SSDF, NIST SP 800-161, SLSA, SBOM, OWASP ASVS y SAMM.
- **Continuidad y servicios:** ISO 22301, ISO/IEC 20000-1 y prácticas SRE.
- **IA:** ISO/IEC 42001, ISO/IEC 23894, NIST AI RMF y EU AI Act.
- **Auditoría de servicios:** AICPA SOC 2 Trust Services Criteria.
- **Sectoriales:** DORA, NIS2, HIPAA, PCI DSS y requisitos de contratación pública, solo cuando el alcance real lo determine.

No todas estas referencias tienen que convertirse en certificaciones independientes. Algunas se integran en un mismo sistema de gestión; otras son referencias técnicas.

## 6. Matriz regulatoria internacional

Evaluar por caso de uso, rol, cliente, dato, país y presencia operativa:

- **Estados Unidos:** normativa federal y estatal de privacidad, FTC, Delaware corporate law, IRS, SEC, empleo y exportaciones según actividad.
- **Unión Europea/EEE:** GDPR, AI Act, NIS2, DORA cuando corresponda, Cyber Resilience Act y normas de consumo/producto.
- **Reino Unido:** UK GDPR, Data Protection Act y normativa de ciberseguridad aplicable.
- **Argentina:** Ley 25.326, AAIP, transferencias internacionales, normativa laboral, societaria y tributaria.
- **Brasil:** LGPD, ANPD, transferencias internacionales, empleo y obligaciones contractuales.
- **Canadá:** PIPEDA y leyes provinciales.
- **Suiza:** Federal Act on Data Protection.
- **Japón:** APPI.
- **Singapur:** PDPA y obligaciones sectoriales.
- **Australia:** Privacy Act y Notifiable Data Breaches.
- **India:** Digital Personal Data Protection Act y normativa de implementación.
- **Otros países:** evaluación antes de contratar, vender o procesar datos.

La matriz debe registrar ley/artículo, disparador de aplicabilidad, rol de ASTON, fecha de vigencia, obligación, asesor responsable, evidencia y conclusión aplica/no aplica.

## 7. Dominios de control

1. **Gobierno corporativo:** entidad, jurisdicción, estatutos, cap table, fundadores, directorio, poderes, conflictos, libros, seguros y decisiones.
2. **Propiedad intelectual:** inventario, chain of title, cesiones, contratos, licencias OSS, marcas, secretos comerciales y patentes si proceden.
3. **Seguridad:** ISMS, inventario, riesgos, IAM, MFA, secretos, cifrado, vulnerabilidades, pentest, parches, cloud, logging e incidentes.
4. **Ingeniería:** SDLC, protección de ramas, revisiones, CI/CD, pruebas, SAST/DAST, dependencias, SBOM, firma, procedencia y rollback.
5. **IA:** inventario de modelos, clasificación, impacto, autonomía, supervisión, prompt injection, datos, sesgos y pruebas adversariales.
6. **Privacidad:** ROPA, roles, políticas, DPA, transferencias, DPIA, retención, derechos, brechas, cookies y subprocesadores.
7. **Operaciones:** catálogo, SLI/SLO, error budgets, guardias, runbooks, postmortems, continuidad, DR, RTO/RPO y restauraciones.
8. **Personas:** contratación internacional, clasificación empleado/contratista, IP, confidencialidad, onboarding/offboarding, capacitación y trabajo remoto.
9. **Clientes:** términos, EULA, MSA, SOW, SLA, DPA, soporte, uso aceptable, due diligence, reclamaciones y terminación.
10. **Finanzas e inversión:** contabilidad, impuestos, gastos, precios intercompany, banca, cap table, securities, data room y runway.
11. **Proveedores:** inventario, criticidad, due diligence, contratos, subprocesadores, continuidad, accesos, salida y portabilidad.
12. **Auditoría:** gap assessments, evidencias, hallazgos, acciones correctivas, auditoría independiente, alcance y calendario.

## 8. Gates de aceptación y regla de detención

- **G0 Inventario:** sistemas, documentos, proveedores, datos, IP, personas y riesgos inventariados.
- **G1 Arquitectura:** 15 planos versionados; flujos, límites de confianza, amenazas y ADR revisados.
- **G2 Legal/privacidad/IP:** matriz de aplicabilidad revisada; chain of title documentada; preguntas legales asignadas a asesores.
- **G3 Controles:** políticas aprobables, dueños de control y evidencias esperadas.
- **G4 Validación:** pruebas autorizadas, resultados reproducibles, hallazgos y remediación.
- **G5 Assurance:** revisión independiente; declaraciones comerciales respaldadas; roadmap de certificación.

**Regla de freno:** si falta evidencia crítica, una prueba falla, una dependencia legal no está resuelta o un cambio puede afectar producción, clientes, datos o IP, no se avanza sin resolverlo o aprobar formalmente el riesgo residual.

## 9. Registro maestro de requisitos

Campos obligatorios:
- ID y dominio.
- Requisito y fuente.
- Jurisdicción y disparador.
- Aplicabilidad: Aplica / No aplica / Por determinar.
- Estado: No iniciado / En curso / Bloqueado / Evidencia pendiente / Verificado / Aprobado / No aplica.
- Responsable y aprobador.
- Evidencia y versión.
- Riesgo y dependencia.
- Fecha objetivo y próxima revisión.
- Criterio objetivo de cierre.

## 10. Cadencia de gobierno

| Frecuencia | Revisión |
|---|---|
| Cada sesión | Estado confirmado, bloqueos, decisiones, cambios autorizados y próximo paso único. |
| Semanal | Tareas críticas, dependencias, riesgos nuevos y evidencias. |
| Mensual | Revisión de fase, brechas, calendario legal/normativo y riesgos residuales. |
| Trimestral | Dirección, cambios de alcance, proveedores críticos y objetivos de assurance. |
| Antes de cada release | Cambio, pruebas, aprobación, rollback y evidencia. |
| Después de incidente | Contención, investigación, notificación aplicable, postmortem y acciones correctivas. |

## 11. Responsabilidades

- **Executive sponsor/Board:** alcance, apetito de riesgo, presupuesto, excepciones y aprobaciones.
- **Program owner:** registro maestro, calendario, gates, actas y dependencias.
- **Engineering owner:** arquitectura, SDLC, pruebas y componentes.
- **Security owner:** amenazas, IAM, vulnerabilidades, incidentes y cloud.
- **Legal/Privacy counsel:** aplicabilidad jurídica, privacidad, contratos, empleo e IP.
- **SRE/Operations owner:** SLO, guardias, runbooks, continuidad y recuperación.
- **Assurance/Auditor:** evaluación independiente, pruebas de controles y hallazgos.

En equipos pequeños una persona puede cubrir más de una función, pero las responsabilidades deben identificarse y las operaciones sensibles deben tener compensaciones de control y revisión independiente.

## 12. Riesgos que no se deben dar por resueltos

- Constituir una C-Corp no elimina obligaciones fiscales, laborales o regulatorias en otros países.
- Una dirección de agente registrado no equivale a oficina operativa ni determina por sí sola residencia fiscal.
- Una política o contrato no demuestra que el control se ejecute.
- Un hash no equivale automáticamente a firma, timestamp confiable ni atestación independiente.
- Un pentest puntual no garantiza seguridad permanente.
- SOC 2 e ISO requieren alcance, operación, evidencia y evaluación independiente.
- AI Act, NIS2, DORA, HIPAA y PCI DSS dependen de hechos y funciones concretas.
- Usar Cloudflare, Microsoft o GitHub no transfiere toda la responsabilidad de ASTON al proveedor.

## 13. Verificaciones técnicas iniciales pendientes

El contexto previo menciona componentes y pruebas de ASTON, pero no constituye una auditoría actual. Se debe revalidar:
- Estado real del repositorio privado, ramas, workflows y suites de pruebas.
- Emisión/verificación AUPC, fuentes de prueba, trust registry y timestamp verifier.
- Gestión, rotación y exposición de API keys y secretos.
- Aislamiento multi-tenant mediante pruebas negativas.
- Diferencia entre hashes, firmas, timestamps, atestaciones y pruebas externas.
- Observabilidad, detección de anomalías y retención de eventos.
- Estado de Shopify y paneles, manteniendo el congelamiento vigente.

## 14. Expediente maestro y control de versiones

Ruta propuesta:
`docs/governance/ASTON_GLOBAL_ASSURANCE_MASTER_PLAN_6_MONTHS.md`

Mantener copia PDF de lectura y fuente Markdown editable con historial. Para cambios, crear rama y pull request; no fusionar ni declarar vigente sin aprobación explícita. Mantener copia de respaldo. No incluir secretos, datos personales innecesarios ni documentos firmados de acceso restringido.

## 15. Referencias de trabajo

Mantener versiones oficiales vigentes de:
- ISO/IEC 27001, 27002, 27005, 27017, 27018, 27701, 42001, 23894, ISO 22301 e ISO/IEC 20000-1.
- NIST CSF 2.0, SP 800-53, SP 800-218 SSDF, SP 800-161, SP 800-207 y AI RMF.
- AICPA Trust Services Criteria para SOC 2.
- GDPR, AI Act, NIS2, DORA y Cyber Resilience Act, según alcance.
- Legislación estadounidense, argentina, brasileña y de otras jurisdicciones aplicables.

## 16. Declaración de estado

- **Plan:** propuesto; pendiente de aprobación corporativa.
- **Implementación:** no acreditada por este documento.
- **Certificaciones:** ninguna declarada.
- **Auditoría independiente:** pendiente.
- **Estructura societaria:** pendiente de asesoría y decisión.
- **Producción y Shopify:** sujetos al congelamiento y a autorización específica.

**Principio rector:** ningún requisito aplicable debe quedar invisible. Debe cerrarse con evidencia, asignarse a un responsable o documentarse como riesgo residual aceptado por la autoridad competente.
