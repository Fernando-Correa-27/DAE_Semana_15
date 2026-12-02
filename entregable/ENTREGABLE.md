# Entregable — Laboratorio 15

**Seguridad en una aplicación de comercio electrónico**

| Dato | Valor |
|---|---|
| Curso | Desarrollo de Aplicaciones Empresariales (DAE) |
| Semana | 15 |
| Alumno | Fernando Correa |
| Docente | Michael Montgomery Rosell |
| Repositorio | <https://github.com/Fernando-Correa-27/DAE_Semana_15> |
| Fecha de la verificación | 2 de diciembre de 2026 |
| Proyecto base | `DAE_Semana_14`, importado sin secretos |

> Todos los usuarios, datos y credenciales usados en la demostración son ficticios y locales.
> El repositorio no contiene contraseñas, tokens, claves ni archivos `.env`. Las capturas
> muestran nombres de usuario, nunca contraseñas ni tokens.

---

## 1. Resumen

La tienda de la semana 14 autenticaba con un token opaco sin caducidad y no distinguía con
precisión entre lectura pública y escritura privilegiada. En esta entrega se sustituyó ese
esquema por **JWT con SimpleJWT**, se fijó **`IsAuthenticated` como permiso por defecto**, se
reservó la escritura del catálogo al personal (`is_staff`), se aislaron los pedidos por dueño y
se auditó la configuración contra la lista de comprobaciones del laboratorio.

El cliente React dejó de repartir el token por componentes: un único módulo (`tokenStore`)
gestiona la sesión y un único cliente Axios añade la cabecera `Bearer`. Ante un `401` se
intenta **un solo refresco compartido**; si falla, la sesión se cierra y la persona vuelve al
ingreso con un aviso.

Resultado comprobado: **409 pruebas de backend**, **83 pruebas de frontend**, `check --deploy`
sin avisos con `DEBUG=False`, `pip-audit` y `npm audit` sin vulnerabilidades conocidas, y una
verificación REST real con los códigos `200/201/204/401/403/404/429` que exige la matriz.

---

## 2. Qué se construyó

### 2.1 Backend

| Cambio | Implementación | Evidencia |
|---|---|---|
| Autenticación JWT | `rest_framework_simplejwt`; access de 15 min y refresh de 1 día | `config/settings.py`, `accounts/views.py` |
| Login | `POST /api/auth/token/` devuelve `{access, refresh, user}` | `entregable/evidencias/verificacion-api.txt` §2 |
| Refresco | `POST /api/auth/token/refresh/` con rotación y blacklist del anterior | verificación §6 |
| Logout | `POST /api/auth/logout/` pone el refresh en blacklist | verificación §7 |
| Permiso por defecto | `IsAuthenticated` global; cada vista pública declara `AllowAny` | `config/settings.py` |
| Catálogo | Lectura pública; escritura solo `is_staff` | `catalog/permissions.py` |
| Pedidos | Filtrados por `request.user`; el ajeno responde `404` | `orders/views.py` |
| Total | Se recalcula desde la base; `total`, `unit_price` y `status` son de solo lectura | `orders/serializers.py` |
| Límites | 50 unidades por línea, 100 por pedido, sin líneas duplicadas | `orders/serializers.py` |
| Throttling | 5 intentos de login por minuto y por cliente | verificación + `throttle-login.txt` |
| Configuración | Secretos, hosts, CORS y vigencias desde `backend/.env` | `config/settings.py`, `.env.example` |

### 2.2 Frontend

| Cambio | Implementación |
|---|---|
| Almacén único | `services/tokenStore.js`: access en memoria, refresh + identidad en una entrada `dae.auth` |
| Cliente único | `services/apiClient.js`: instancia Axios con interceptor `Bearer` |
| Refresco único | Promesa compartida; las peticiones concurrentes esperan la misma rotación |
| Reintento | Una sola repetición por petición; si vuelve a fallar, se cierra la sesión |
| Restauración | Al recargar, `AuthContext` canjea el refresh y espera (`isReady`) antes de decidir la ruta |
| Guardas | `RequireAuth` para sesión y `RequireStaff` para gestión |
| Logout | Navega fuera de la ruta privada y luego limpia; el refresh se envía a la blacklist |
| Caducidad | `401` no recuperable → `/login?next=...&expired=1` con aviso |

Flujo resumido:

```text
Login ──POST /api/auth/token/──> { access (15 min), refresh (1 día), user }
  │
  ├── access  → variable en memoria del módulo tokenStore (nunca localStorage)
  └── refresh → localStorage junto con la identidad pública
  │
apiClient ──Bearer access──> API
  │ 401
  ├── una sola promesa de refresco para todas las peticiones simultáneas
  ├── guarda el refresh rotado y reintenta una vez
  └── si el refresco falla: limpia la sesión y redirige al ingreso
```

---

## 3. Matriz de permisos

Códigos observados en la verificación real del 2 de diciembre de 2026. «Cliente» es una cuenta
autenticada sin `is_staff`; «Personal» es una cuenta con `is_staff=True`.

| Recurso y método | Anónimo | Cliente | Personal | Comprobación |
|---|---:|---:|---:|---|
| `GET /api/products/` | 200 | 200 | 200 | verificación §1; `test_catalog_read_is_public` |
| `GET /api/categories/` | 200 | 200 | 200 | `test_catalog_read_is_public` |
| `POST /api/products/` | 401 | **403** | **201** | verificación §3 |
| `PUT/PATCH /api/products/{id}/` | 401 | 403 | 200 | `test_customer_cannot_modify_or_delete_a_product` |
| `DELETE /api/products/{id}/` | 401 | 403 | **204** | verificación §3 |
| `GET /api/orders/` | **401** | 200 (solo propios) | 200 (solo propios) | verificación §2 y §5 |
| `GET /api/orders/{id}/` propio | 401 | 200 | 200 | `test_orders_are_scoped_to_the_authenticated_user` |
| `GET /api/orders/{id}/` ajeno | 401 | **404** | 404 | verificación §5 |
| `POST /api/orders/` | 401 | **201** (total del servidor) | 201 | verificación §4 |
| `POST /api/auth/token/` | 200 con credenciales válidas | — | — | verificación §2 |
| `POST /api/auth/token/refresh/` | 200 con refresh válido | — | — | verificación §6 |
| `POST /api/auth/logout/` | 401 | **204** + blacklist | 204 + blacklist | verificación §7 |
| API heredada de exámenes | 401 | Lectura según rol | Lectura y escritura completa | `quiz/tests/test_permissions.py` |

Lectura de la matriz:

- **Anónimo** solo alcanza el catálogo (lectura), el contrato OpenAPI, el login y el refresco.
- **Cliente** compra y consulta sus pedidos; no administra el catálogo.
- **Personal** administra el catálogo y sigue viendo únicamente sus propios pedidos: `is_staff`
  no concede lectura de pedidos ajenos.
- El `401` y el `403` no se confunden: sin identidad es `401`; con identidad pero sin rol es
  `403`.

---

## 4. Casos de prueba

### 4.1 Backend

| Área | Caso | Resultado |
|---|---|---|
| Login | Devuelve identidad pública y par JWT sin campos sensibles | `test_login_returns_identity_and_jwt_pair` |
| Login | Usuario inexistente y contraseña incorrecta dan el mismo mensaje | `test_login_with_unknown_user_is_generic`, `test_login_with_wrong_password_is_generic` |
| Refresco | Rotación válida; el refresh anterior queda en blacklist | `test_refresh_rotates_and_blacklists_the_previous_token` |
| Refresco | Un refresh ya usado responde `401` | verificación §6 |
| Logout | Exige identidad y blacklistea el refresh | `test_logout_blacklists_the_refresh_token`, `test_logout_requires_authentication` |
| Caducidad | Un access vencido se rechaza | `test_expired_access_token_is_rejected` |
| Fuerza bruta | El login se regula tras el límite | `test_login_is_throttled` + `throttle-login.txt` |
| Catálogo | Lectura pública y escritura solo de personal | `test_catalog_read_is_public`, `test_customer_cannot_create_a_product`, `test_staff_can_create_a_product` |
| Catálogo | Precio negativo, stock fuera de rango e imagen inválida se rechazan | `test_negative_price_is_rejected`, `test_stock_has_an_upper_bound`, `test_image_over_two_megabytes_is_rejected` |
| Pedidos | Precio y total salen de la base, no del cliente | `test_create_order_uses_server_price_and_decrements_stock` |
| Pedidos | `total`, `unit_price` y `status` enviados por el cliente se ignoran | `test_mass_assignment_of_total_unit_price_and_status_is_ignored` |
| Pedidos | Sin stock: `409` y ninguna escritura | `test_insufficient_stock_returns_conflict_and_changes_nothing` |
| Pedidos | Si falla la segunda línea, se revierte la primera | `test_failed_second_line_rolls_back_the_first` |
| Pedidos | Un cliente no ve pedidos de otro; el detalle ajeno es `404` | `test_orders_are_scoped_to_the_authenticated_user` |
| Pedidos | El personal tampoco ve pedidos ajenos | `test_staff_also_sees_only_own_orders` |
| Pedidos | Límites de cantidad y líneas duplicadas | `test_quantity_has_an_upper_bound_per_line`, `test_quantity_has_an_upper_bound_per_order`, `test_duplicate_product_lines_are_rejected` |

### 4.2 Frontend

| Caso | Prueba |
|---|---|
| El access se guarda solo en memoria y el refresh en almacenamiento | `tokenStore.test.js` |
| Una entrada malformada no bloquea el login | `tokenStore.test.js` |
| El refresh rotado conserva la identidad | `tokenStore.test.js` |
| Logout limpia sin notificar; la caducidad sí notifica | `tokenStore.test.js` |
| Se añade `Bearer` a las peticiones protegidas | `apiClient.test.js` |
| Login y refresco nunca llevan un token viejo | `apiClient.test.js` |
| Dos peticiones simultáneas comparten **un** refresco y ambas reintentan | `apiClient.test.js` |
| Un refresh rechazado limpia la sesión y notifica | `apiClient.test.js` |
| Solo se reintenta una vez | `apiClient.test.js` |
| El logout envía el refresh vigente en ese momento | `apiClient.test.js` |

Resultado global: **409 pruebas de backend (`OK`)** y **83 pruebas de frontend en 16 archivos**.

### 4.3 Verificación REST real

La salida completa está en `entregable/evidencias/verificacion-api.txt` y se generó contra el
servidor en `127.0.0.1:8001`:

| # | Petición | Resultado |
|---|---|---|
| 1 | `GET /api/products/` sin token | `200` |
| 2 | `GET /api/orders/` sin token | `401` |
| 3 | Login de cliente y de personal | `200`, identidad con `is_staff` correcto |
| 4 | `POST /api/products/` como cliente | `403` |
| 5 | `POST /api/products/` como personal | `201` |
| 6 | `DELETE` del producto temporal como personal | `204` |
| 7 | `POST /api/orders/` con `total: "0.01"` y `unit_price: "0.01"` | `201`; guardó `499.80` y `249.90` |
| 8 | `GET` del pedido propio con el token de otro cliente | `404` |
| 9 | Refresco válido | `200`; refresh rotado |
| 10 | Reutilización del refresh anterior | `401` |
| 11 | Logout | `204` |
| 12 | Refresco después del logout | `401` («El token está en lista negra») |
| 13 | Access aún vigente después del logout | `200` (limitación documentada) |
| 14 | Seis intentos de login inválidos | `401 ×5`, luego `429` |

---

## 5. Auditoría de seguridad

La revisión se hizo en dos momentos: **antes** de aplicar las correcciones (evidencias
`*-before.txt`) y **después** (`*-after.txt`). Cada fila indica el hallazgo, lo aplicado y su
estado.

| # | Comprobación | Hallazgo inicial | Corrección aplicada | Estado |
|---|---|---|---|---|
| 1 | Clave secreta | Podía quedar una clave de reserva en el árbol del proyecto | `DJANGO_SECRET_KEY` obligatoria con `DEBUG=False`; `.secret_key` y `.env` ignorados por Git | Corregido |
| 2 | `DEBUG` | `True` fijo; `check --deploy` avisaba `W018` | `DJANGO_DEBUG` desde entorno, `False` por defecto | Corregido |
| 3 | `ALLOWED_HOSTS` | Lista fija en el código | Lista desde entorno, sin comodines; arranque cerrado si falta con `DEBUG=False` | Corregido |
| 4 | CORS | Orígenes no separados por entorno y riesgo de `*` | `CORS_ALLOWED_ORIGINS` exactos desde `.env`; `CORS_ALLOW_CREDENTIALS=False` | Corregido |
| 5 | HTTPS y cookies | Sin redirección, HSTS ni cookies seguras (`W004`, `W008`, `W012`, `W016`) | `SECURE_SSL_REDIRECT`, HSTS de un año, subdominios y preload, cookies seguras, cabecera de proxy | Corregido |
| 6 | Cabeceras del navegador | Sin política explícita de contenido | `SECURE_CONTENT_TYPE_NOSNIFF`, `SECURE_REFERRER_POLICY`, `X_FRAME_OPTIONS=DENY`, CSP con excepción para Swagger UI | Corregido |
| 7 | Mecanismo de autenticación | Token opaco sin caducidad | JWT: access de 15 min y refresh de 1 día | Corregido |
| 8 | Permiso por defecto | Cada vista decidía sin una regla global | `IsAuthenticated` por defecto; `AllowAny` explícito solo en catálogo, login, refresco y contrato | Corregido |
| 9 | Escritura del catálogo | Un cliente autenticado podía escribir | `CatalogPermission`: solo `is_staff` | Corregido y verificado |
| 10 | Pedidos de otro usuario | Riesgo de lectura cruzada | `get_queryset` filtra por `request.user`; el detalle ajeno da `404` | Corregido y verificado |
| 11 | Total manipulado | El cliente podía intentar imponer precio o total | `total`, `unit_price` y `status` son de solo lectura; el servicio recalcula desde la base | Corregido y verificado |
| 12 | Abuso de cantidades y stock | Sin límites explícitos por línea/pedido | 50 por línea, 100 por pedido, sin duplicados; stock descontado en transacción y `409` si falta | Corregido |
| 13 | Logout | El refresh seguía sirviendo tras cerrar sesión | El refresh se envía a la blacklist; el access es stateless y caduca en 15 min | Corregido parcialmente |
| 14 | Fuerza bruta | Sin límite de intentos de login | `ScopedRateThrottle` de 5/min; evidencia `401 ×5` y `429` | Corregido |
| 15 | Enumeración de usuarios | Mensajes distintos según exista la cuenta | Mensaje genérico «Credenciales inválidas» para ambos casos | Corregido |
| 16 | Validación y exposición | Precio, stock e imagen sin todos sus topes; riesgo de mass assignment | Validadores de precio/stock, tipo y tamaño de imagen, campos de solo lectura y `user` sin datos sensibles | Corregido |
| 17 | Secretos en el repositorio | `.env`, base SQLite y clave local podían versionarse | `.gitignore` cubre `.env`, `.env.*` (salvo `.env.example`), `db.sqlite3`, `.secret_key`, `media/` y `*.log` | Verificado |
| 18 | Dependencias y despliegue | Sin auditoría de dependencias ni `check --deploy` limpio | `pip-audit` y `npm audit` sin hallazgos; `check --deploy` con 0 avisos | Verificado |
| 19 | Servidor y base de datos | `runserver` y SQLite | Adecuados para el laboratorio; no se presentan como producción | Pendiente |
| 20 | Revocación inmediata del access | Un access robado vale hasta caducar | Se mitiga con 15 min de vida; exigiría lista de revocación o sesiones de servidor | Pendiente |
| 21 | Almacenamiento del refresh | Vive en `localStorage` | Mitigado con CSP, dependencias auditadas y access corto; producción requiere cookie `HttpOnly` con BFF | Pendiente |
| 22 | Reproducibilidad de dependencias | `requirements.txt` con rangos, sin hashes | `pip-audit` no encuentra vulnerabilidades; fijar hashes queda para el despliegue | Pendiente |

### 5.1 Evidencia «antes / después»

| Comprobación | Antes | Después |
|---|---|---|
| `manage.py check --deploy` | 5 avisos (`W004`, `W008`, `W012`, `W016`, `W018`) | 0 avisos |
| `pip-audit` | Sin vulnerabilidades conocidas | Sin vulnerabilidades conocidas |
| `npm audit` | 0 vulnerabilidades | 0 vulnerabilidades |
| Pruebas de backend | Línea base de la semana 14 | 409 pruebas, `OK` |
| Pruebas de frontend | Línea base de la semana 14 | 83 pruebas, `OK` |

Archivos: `entregable/evidencias/check-deploy-before.txt`, `check-deploy-after.txt`,
`pip-audit-before.txt`, `pip-audit-after.txt`, `npm-audit-before.txt`, `npm-audit-after.txt`.

### 5.2 Lo que queda pendiente y por qué

1. **Access stateless.** El logout invalida el refresh, pero no el access ya emitido. Es una
   consecuencia del diseño JWT sin estado; la ventana real es de 15 minutos. Para revocación
   inmediata haría falta una lista de access tokens o sesiones de servidor.
2. **Refresh en `localStorage`.** El access no se persiste, pero el refresh sí, porque el
   navegador debe restaurar la sesión tras una recarga. La alternativa de producción es una
   cookie `HttpOnly` gestionada por un backend-for-frontend.
3. **Infraestructura del laboratorio.** SQLite y `runserver` no son un despliegue de
   producción: faltan un servidor WSGI/ASGI real, HTTPS, base de datos con credenciales por
   entorno y un proceso de copias que trate la base como secreto.
4. **Dependencias.** `pip-audit` no encontró vulnerabilidades en las versiones instaladas, pero
   `requirements.txt` usa rangos. Un despliegue serio debería fijar versiones y hashes.
5. **Throttling en memoria.** El límite de login es por proceso. Con varios workers hace falta
   un almacén compartido (por ejemplo, Redis) para que el límite sea global.

---

## 6. Evidencias y capturas

### 6.1 Archivos de evidencia

| Archivo | Contenido |
|---|---|
| `evidencias/verificacion-api.txt` | Salida real de la verificación REST, con tokens redactados |
| `evidencias/throttle-login.txt` | Cinco `401` y el `429` del límite de login |
| `evidencias/check-deploy-before.txt` / `-after.txt` | Avisos de despliegue antes y después |
| `evidencias/pip-audit-before.txt` / `-after.txt` | Auditoría de dependencias Python |
| `evidencias/npm-audit-before.txt` / `-after.txt` | Auditoría de dependencias Node |
| `evidencias/backend-tests-after.txt` | 409 pruebas de Django, `OK` |
| `evidencias/frontend-tests-after.txt` | 83 pruebas de Vitest |
| `evidencias/frontend-lint-after.txt` | `oxlint` sin hallazgos |
| `evidencias/frontend-build-after.txt` | Compilación de producción correcta |
| `evidencias/backend-tests-run2.txt` | Ejecución intermedia de la suite de backend |

### 6.2 Índice de capturas

| # | Archivo | Qué demuestra |
|---|---|---|
| 1 | `01-estructura-proyecto.png` | Estructura del repositorio y separación backend/frontend/entregable |
| 2 | `02-catalogo-publico.png` | Catálogo sin sesión: lectura pública y sin controles de gestión |
| 3 | `03-login.png` | Pantalla de ingreso que consume el endpoint JWT |
| 4 | `04-catalogo-cliente.png` | Sesión de cliente: puede comprar, no administrar |
| 5 | `05-cliente-prohibido.png` | Cliente que intenta `/catalog/new`: aviso de acceso reservado |
| 6 | `06-mis-pedidos.png` | Pedido propio con total `499.80` calculado por el servidor |
| 7 | `07-api-login-pedidos.png` | Login JWT, `401` sin token y `200` con token |
| 8 | `08-api-permisos.png` | Catálogo público; `403` de cliente y `201/204` de personal |
| 9 | `09-api-total-recalculado.png` | Total manipulado `0.01` ignorado; guardado `499.80` |
| 10 | `10-api-pedido-ajeno.png` | Pedido ajeno `404` y lista de `clienteB` sin pedidos |
| 11 | `11-api-refresh-rotacion.png` | Refresco `200`, rotación y reutilización `401` |
| 12 | `12-api-logout-throttle.png` | Logout `204`, blacklist `401` y límite de login `429` |
| 13 | `13-staff-gestion.png` | Personal: «Nuevo producto», «Editar», «Eliminar» y formulario habilitado |

Las capturas 7–12 renderizan la salida real guardada en `evidencias/`; no son texto inventado.
La captura 6 corresponde al pedido `#6`, creado durante la verificación y conservado en la base
local solo para la demostración.

---

## 7. Cómo reproducir

```powershell
# Backend
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
Copy-Item .env.example .env
# Generar DJANGO_SECRET_KEY y copiarla en .env (nunca al repositorio)
python -c "import secrets; print(secrets.token_urlsafe(64))"
python manage.py migrate
python manage.py runserver 127.0.0.1:8001

# Frontend, en otra terminal
cd frontend
npm install
Copy-Item .env.example .env
npm run dev -- --host 127.0.0.1 --port 5176

# Comprobaciones
cd backend
.\.venv\Scripts\python.exe manage.py test
.\.venv\Scripts\pip-audit
$env:DJANGO_DEBUG="False"
.\.venv\Scripts\python.exe manage.py check --deploy
Remove-Item Env:DJANGO_DEBUG

cd ..\frontend
npm test
npm run lint
npm run build
npm audit
```

Las cuentas de cliente y personal se crean en la base local; no se versionan contraseñas,
fixtures ni tokens.

---

## 8. Conclusiones

**1. La seguridad del token depende tanto del servidor como de dónde vive en el cliente.**
Emitir un JWT firmado no basta: si el access se guardara en `localStorage`, cualquier script
inyectado podría leerlo y reutilizarlo. La entrega separa las dos mitades de la sesión —access
solo en memoria, refresh persistido— y añade rotación con blacklist. El resultado es que un
refresh robado deja de servir tras el siguiente refresco y el access caduca en 15 minutos. La
contrapartida, documentada sin adornos, es que el access ya emitido sigue siendo válido tras el
logout hasta que caduca; cerrar esa ventana exigiría estado en el servidor.

**2. Un permiso solo está bien puesto cuando se comprueba desde fuera del cliente.**
Ocultar botones en React es una comodidad, no un control: la prueba real es que la API responda
`401` sin identidad, `403` a un cliente que intenta escribir y `404` cuando se pide el pedido de
otra persona. La matriz de permisos se verificó con peticiones reales y quedó cubierta por
pruebas automatizadas, de modo que el reparto no depende de que la interfaz se comporte bien.
Ese enfoque también evitó proteger de más: el catálogo sigue siendo público de lectura, como
pide el negocio.

**3. Auditar es comparar evidencias, no marcar una lista.**
El valor de la auditoría estuvo en el contraste «antes/después»: `check --deploy` pasó de cinco
avisos a cero, las dependencias se revisaron con dos herramientas y cada caso de la matriz se
ejecutó contra el servidor. Igual de importante fue registrar lo que **no** se resolvió
(revocación inmediata del access, refresh en `localStorage`, SQLite/`runserver`, hashes de
dependencias y throttling por proceso). Un informe que solo enumera correcciones esconde el
riesgo restante; este lo deja explícito para que la siguiente etapa —la pasarela de pago— sepa
qué hereda.
