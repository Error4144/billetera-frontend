# Integración del MVP

El navegador usa `/graphql` del mismo origen, la cookie HttpOnly y el cliente Apollo de `IntegrationRoot`. Nginx envía esa ruta al BFF en el modo `integration`.

Mi cuenta y Notificaciones consumen operaciones existentes. Dashboard, Movimientos y Asistente financiero tienen interfaz y quedan en estado **Integración pendiente**. En `integration`, la lista de [secciones permitidas](../src/app/integration-navigation.ts) se aplica al menú lateral, al móvil y al acceso por URL. La raíz abre Mi cuenta tras autenticar. El modo `demo` conserva sus rutas y registros locales.

## Operaciones GraphQL existentes

| Documento | Tipo | Campos consultados o modificados |
| --- | --- | --- |
| `Identity` | Consulta | `viewer`, `userPreferences` |
| `Register` | Mutación | `registerUser(email, password, displayName)` |
| `Login` | Mutación | `login(email, password)` |
| `Logout` | Mutación | `logout` |
| `Profile` | Mutación | `updateUserProfile(displayName, expectedVersion)` |
| `Preferences` | Mutación | `updateUserPreferences(currency, timeZone, microExpenseMaximumAmount, microExpenseMinimumCount, expectedVersion)` |
| `Notifications` | Consulta | `notifications(pageSize: 10, cursor, unreadOnly)`, `unreadNotificationCount` |
| `NotificationRules` | Consulta | `notificationRules` |
| `ReadNotification` | Mutación | `markNotificationRead(id)` |
| `NotificationRule` | Mutación | `updateNotificationRule(input)` con `UpdateNotificationRuleInput` |

Los documentos y tipos vigentes están en [auth-api.ts](../src/app/auth-api.ts) y [notifications-api.ts](../src/app/notifications-api.ts). La bandeja requiere avisos generados o cargados en Notificaciones. La entrega inicial documenta el entorno compartido y la dependencia de eventos automáticos. [ENTREGA_EQUIPO.md](ENTREGA_EQUIPO.md)

## Finanzas · Propuesta pendiente de aprobación

**BFF y Transacciones** deben acordar los nombres, el esquema, los límites y los códigos de error antes de que el frontend escriba documentos GraphQL.

| Capacidad | Entrada mínima propuesta | Salida mínima propuesta |
| --- | --- | --- |
| Resumen y saldo | Inicio y fin inclusivos en `YYYY-MM-DD`, con zona IANA de la sesión | Saldo disponible al corte, total de ingresos y total de gastos del período, moneda `CLP`, fecha de corte y período efectivo |
| Cuentas y categorías para alta | Identidad resuelta por el BFF desde su sesión | IDs, nombres y disponibilidad de cuentas, fecha de apertura si se valida al registrar y catálogo de categorías con ID, nombre, tipo y disponibilidad. Acordar cómo se obtiene la primera cuenta activa tras el registro. |
| Historial paginado | Tamaño de página, cursor opaco opcional, rango de fechas opcional | Movimientos en orden estable, cursor siguiente o `null` y los nombres de cuenta y categoría por referencia, incluso si se archivan |
| Registrar ingreso o gasto | Tipo, ID de cuenta, ID de categoría, monto CLP entero positivo, fecha local, descripción opcional y clave de idempotencia | Movimiento persistido con su ID. Acordar la invalidación o reconsulta de resumen e historial tras el alta. |

Los movimientos necesitan ID, tipo, monto exacto, moneda, fecha, cuenta, categoría y descripción. Se propone transmitir los importes y versiones como cadenas decimales para preservar precisión. Las tarjetas pueden usar `bigint` en el navegador. El adaptador del historial y alta debe respetar el rango exacto de los componentes existentes, que representan montos de movimientos acotados como `number`.

El saldo y los totales provienen de Transacciones. Se consultan independientemente del cursor del historial. Una página vacía válida muestra «Aún no tienes movimientos» y el estado pendiente muestra que falta la conexión. Está previsto mostrar carga, fallo de consulta, servicio temporalmente no disponible y reintento cuando exista un adaptador.

### Errores propuestos

- Sesión ausente o caducada y acceso denegado a recursos de otra cuenta.
- Fechas, montos, cuentas o categorías inválidos.
- Conflicto de idempotencia o validación de dominio, por ejemplo si la cuenta se archivó o el saldo es insuficiente.
- Fallo temporal de Transacciones o del BFF.

## Asistente · Propuesta pendiente de aprobación

**BFF y MCP** deben acordar una operación GraphQL autenticada para los dos tipos de pregunta predefinidos. El cliente propone enviar una selección cerrada y, para el resumen, fechas inclusivas válidas `YYYY-MM-DD` con inicio anterior o igual al fin y sin fechas futuras. El BFF vuelve a validar los datos y forma la cadena `question` para el contrato REST de MCP `POST /agent/query`. La primera opción consulta saldo disponible. La segunda solicita resumen entre las dos fechas.

| Campo de respuesta | Tipo propuesto | Uso |
| --- | --- | --- |
| `answer` | Texto | Mostrar la respuesta como texto plano. |
| `source` | String o enum por acordar | Identificar la procedencia de los datos sintéticos. |
| `llmSource` | String o enum por acordar | Identificar el proveedor que realmente respondió y distinguir una eventual respuesta alternativa. |
| `toolsUsed` | Lista de cadenas | Indicar las herramientas usadas según el contrato REST. |
| `currency` | String o enum por acordar | Indicar la moneda reportada por el agente. |

El BFF invoca el servicio MCP tras validar sesión, consentimiento y parámetros. La instancia del agente para Gemini Free tier debe operar con datos exclusivamente sintéticos. Las credenciales se configuran en los servicios. La interfaz muestra «Datos simulados» y el proveedor confirmado, con estados de carga, respuesta y error.

Queda por acordar la respuesta del BFF ante sesión caducada, autorización ausente o revocada, período inválido, cuota agotada, tiempo de espera o indisponibilidad del agente o proveedor. El BFF debe confirmar un tiempo de espera compatible con su proxy.

## Consentimiento de IA · Propuesta pendiente de aprobación

**BFF y Usuarios** deben acordar una lectura y una actualización autenticadas. La lectura propone devolver estado (`unset`, `allowed`, `declined` o `revoked`), alcance de datos sintéticos, versión y fecha de cambio. La actualización propone recibir la decisión explícita, el alcance y la versión esperada, y devolver el estado guardado con versión y fecha. La identidad se obtiene de la sesión. El estado inicial es desactivado.

El BFF verifica el estado persistido antes de cada consulta. La interfaz solo habilita Consultar cuando recibe una conexión para el asistente, autorización confirmada y parámetros válidos. Una revocación bloquea consultas nuevas. Acordar cómo tratar solicitudes en curso y cómo actualizar la interfaz ante cambio de versión, indisponibilidad o caducidad de sesión.

## Puntos de conexión

| Archivo | Punto de conexión |
| --- | --- |
| [integration-root.tsx](../src/app/integration-root.tsx), [bff-client.ts](../src/app/bff-client.ts) | Sesión, transporte y limpieza de Apollo existentes. |
| [integration-navigation.ts](../src/app/integration-navigation.ts), [integration-shell.tsx](../src/app/integration-shell.tsx) | Disponibilidad por sección y montaje de las vistas dentro de la sesión. |
| [integration-finance.tsx](../src/app/integration-finance.tsx), [summary-card.tsx](../src/features/dashboard/summary-card.tsx) | Estado y valores del resumen provenientes del futuro adaptador. |
| [transaction-history.tsx](../src/features/movements/transaction-history.tsx), [movement-dialog.tsx](../src/features/dashboard/movement-dialog.tsx) | Historial y formulario reutilizables. El formulario de alta básica recibe cuentas y validación sin calcular saldo localmente. |
| [integration-assistant.tsx](../src/app/integration-assistant.tsx), [integration-assistant-model.ts](../src/app/integration-assistant-model.ts), [assistant-consent.tsx](../src/features/assistant/assistant-consent.tsx) | Selección, fechas, diálogo de consentimiento y presentación del estado. El futuro adaptador aporta consentimiento y resultado. |
| [notifications-panel.tsx](../src/app/notifications-panel.tsx) | Bandeja y reglas existentes, dentro de su propia sección. |

## Validación conjunta pendiente

Con los contratos aprobados, probar registro, login, alta de ingreso y gasto, saldo actualizado, historial tras recargar, lectura de un aviso, consulta con datos sintéticos, revocación y logout. [integration-mvp.spec.ts](../tests/integration-mvp.spec.ts) prueba el frontend integrado con respuestas controladas de las operaciones existentes.
