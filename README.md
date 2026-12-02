# Tienda Nova — DAE Semana 15

Aplicación de comercio electrónico con **Django REST Framework** y **React + Vite**. La semana 15 incorpora autenticación **JWT**, permisos por recurso, aislamiento de pedidos, auditoría de seguridad y un cliente que refresca el token sin exponerlo.

> Proyecto académico. Los datos, usuarios y credenciales son ficticios y se usan únicamente con fines didácticos. Ningún secreto ni contraseña se versiona en este repositorio.

---

## 1. Qué cambió respecto de la semana 14

| Área | Semana 14 | Semana 15 |
|---|---|---|
| Autenticación | Token opaco de DRF | JWT con `Authorization: Bearer <access>` |
| Token de acceso | Guardado en `localStorage` | Solo en memoria del módulo `tokenStore` |
| Caducidad | Sin refresco automático | `access` de 15 min; refresco silencioso y reintento único |
| Logout | Borraba el token local | Blacklist del refresh en el servidor |
| Permisos | Sesión para pedidos | `IsAuthenticated` por defecto; catálogo público de lectura |
| Escritura de catálogo | Cualquier usuario autenticado | Solo `is_staff` |
| Pedidos | Filtrados por dueño | Se mantiene y se cubre con pruebas de 404 cruzado |
| Total del pedido | Calculado por el servidor | Se ignora cualquier total o precio enviado por el cliente |
| Configuración | Valores locales en ajustes | Secretos y hosts desde `backend/.env` |

El detalle de la auditoría, la matriz de permisos y los casos de prueba está en [`entregable/ENTREGABLE.md`](entregable/ENTREGABLE.md).

---

## 2. Arquitectura de la sesión

```text
Login (React) ──POST /api/auth/token/──> SimpleJWT
       │                                   │
       │                       access (15 min) + refresh (1 día)
       ▼
  tokenStore
  ├── access ............ variable en memoria (se pierde al recargar)
  └── localStorage ...... { refresh, user } en una sola entrada
       │
       ▼
  apiClient (Axios)
  ├── añade Authorization: Bearer en cada petición protegida
  ├── ante 401, llama una sola vez a /api/auth/token/refresh/
  ├── comparte la misma promesa entre peticiones concurrentes
  └── si el refresco falla, limpia la sesión y lleva a /login?next=...
```

Decisiones deliberadas:

- **El access token no se escribe en `localStorage`.** Un script inyectado no puede leerlo de allí; además el servidor lo emite con vida corta.
- **El refresh token y la identidad comparten una única entrada** para poder restaurar la sesión tras una recarga sin guardar el access.
- **El refresco es único y compartido.** Varias peticiones que reciben 401 al mismo tiempo provocan una sola rotación; las demás esperan la misma promesa y reintentan una vez.
- **La rotación está activada en el servidor.** Cada refresco invalida el refresh anterior; el cliente guarda el nuevo.
- **El logout envía el refresh vigente a la blacklist.** Si el access ya no sirve, el cliente limpia la sesión local igualmente.
- **Las guardas de ruta son comodidad, no seguridad.** La API vuelve a comprobar identidad y rol en cada petición.

---

## 3. Permisos por recurso

| Recurso | Anónimo | Cliente autenticado | Personal (`is_staff`) |
|---|---|---|---|
| `GET /api/products/`, `/api/categories/` | 200 | 200 | 200 |
| `POST/PUT/PATCH/DELETE /api/products/` | 401 | 403 | 200 / 201 / 204 |
| `GET /api/orders/`, `/api/orders/{id}/` | 401 | Solo los propios | Solo los propios |
| `POST /api/orders/` | 401 | 201, total calculado | 201, total calculado |
| `POST /api/auth/token/` | 200 con credenciales válidas | — | — |
| `POST /api/auth/token/refresh/` | 200 con refresh válido | — | — |
| `POST /api/auth/logout/` | 401 | 204 y blacklist | 204 y blacklist |
| API heredada de exámenes | 401 | Lectura según rol | Lectura y escritura completa |

La regla por defecto de DRF es `IsAuthenticated`. Cada vista pública debe declarar `AllowAny` de forma explícita.

---

## 4. Endpoints principales

| Método | Ruta | Cuerpo / cabecera | Respuesta |
|---|---|---|---|
| `POST` | `/api/auth/token/` | `{ "username", "password" }` | `{ access, refresh, user }` |
| `POST` | `/api/auth/token/refresh/` | `{ "refresh" }` | `{ access, refresh }` (rotado) |
| `POST` | `/api/auth/logout/` | `Authorization: Bearer` + `{ "refresh" }` | `204` y refresh en blacklist |
| `GET` | `/api/products/` | — | Listado paginado |
| `POST` | `/api/products/` | `multipart/form-data` | Solo `is_staff` |
| `GET` | `/api/orders/` | `Authorization: Bearer` | Solo pedidos propios |
| `POST` | `/api/orders/` | `{ "items": [{ "product_id", "quantity" }] }` | Total y stock calculados en el servidor |
| `GET` | `/api/docs/` | — | Swagger UI del contrato |

`user` solo expone `id`, `username`, `first_name`, `last_name` e `is_staff`. Nunca incluye contraseña, permisos internos ni tokens.

---

## 5. Variables de entorno

### Backend (`backend/.env`, ignorado por Git)

| Variable | Uso |
|---|---|
| `DJANGO_DEBUG` | `True` solo en local; el valor por defecto es `False` |
| `DJANGO_SECRET_KEY` | Obligatoria; se genera fuera del repositorio |
| `DJANGO_ALLOWED_HOSTS` | Hosts reales, separados por coma; sin comodines |
| `CORS_ALLOWED_ORIGINS` | Orígenes exactos del frontend; `*` se rechaza |
| `JWT_ACCESS_MINUTES` | Vida del access token (15 por defecto) |
| `JWT_REFRESH_DAYS` | Vida del refresh token (1 por defecto) |
| `LOGIN_THROTTLE_RATE` | Límite de intentos de ingreso (`5/min` por defecto) |
| `DJANGO_SECURE_SSL_REDIRECT` | Redirección HTTPS cuando `DEBUG=False` |
| `DJANGO_HSTS_SECONDS` | HSTS cuando `DEBUG=False` |

### Frontend (`frontend/.env`, ignorado por Git)

| Variable | Uso |
|---|---|
| `VITE_API_BASE_URL` | URL base de la API, sin barra final |
| `VITE_APP_TITLE` | Título visible de la tienda |

En React, todo lo que empieza por `VITE_` se empaqueta en el navegador: ahí solo va la dirección de la API, **nunca un secreto**.

---

## 6. Puesta en marcha

### 6.1 Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt

Copy-Item .env.example .env
python -c "import secrets; print(secrets.token_urlsafe(64))"
# Copia el valor generado en DJANGO_SECRET_KEY dentro de .env

python manage.py migrate
python manage.py createsuperuser
python manage.py runserver 127.0.0.1:8001
```

Las cuentas de cliente y personal usadas en la demostración se crean en la base local (por ejemplo, desde `createsuperuser` y el admin de Django). No se incluyen contraseñas, fixtures ni tokens en el repositorio.

### 6.2 Frontend

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev -- --host 127.0.0.1 --port 5176
```

Abre `http://127.0.0.1:5176/catalog`.

### 6.3 Orden recomendado de la demostración

1. Catálogo sin sesión: lectura pública y sin botones de gestión.
2. Ingreso con una cuenta de cliente: aparecen carrito y pedidos, pero no las acciones de catálogo.
3. Intento directo a `/catalog/new`: aviso de acceso reservado al personal.
4. Ingreso con una cuenta `is_staff`: aparecen «Nuevo producto», «Editar» y «Eliminar».
5. Confirmación de un pedido y revisión del total calculado por el servidor.
6. Cierre de sesión: el refresh deja de servir para renovar el access.

---

## 7. Pruebas y auditoría

```powershell
# Backend
cd backend
.\.venv\Scripts\python.exe manage.py test

# Frontend
cd frontend
npm test
npm run lint
npm run build

# Auditorías
.\.venv\Scripts\pip-audit
npm audit
$env:DJANGO_DEBUG="False"
.\.venv\Scripts\python.exe manage.py check --deploy
Remove-Item Env:DJANGO_DEBUG
```

Resultados de la entrega:

| Comprobación | Resultado | Evidencia |
|---|---|---|
| `manage.py test` | 409 pruebas, `OK` | `entregable/evidencias/backend-tests-after.txt` |
| `npm test` | 83 pruebas, 16 archivos | `entregable/evidencias/frontend-tests-after.txt` |
| `npm run lint` | Sin errores ni advertencias | `entregable/evidencias/frontend-lint-after.txt` |
| `npm run build` | Compila correctamente | `entregable/evidencias/frontend-build-after.txt` |
| `check --deploy` con `DEBUG=False` | 0 avisos | `entregable/evidencias/check-deploy-after.txt` |
| `pip-audit` | Sin vulnerabilidades conocidas | `entregable/evidencias/pip-audit-after.txt` |
| `npm audit` | 0 vulnerabilidades | `entregable/evidencias/npm-audit-after.txt` |
| Pruebas REST reales | 200/201/204/401/403/404/429 según la matriz | `entregable/evidencias/verificacion-api.txt` |

Las pruebas del cliente cubren el almacén de tokens, el encabezado Bearer, el refresco compartido, el reintento único y la limpieza de la sesión cuando el refresh es rechazado.

---

## 8. Estructura

```text
DAE_Semana_15/
├── backend/
│   ├── config/            settings, URLs, CSP, CORS y esquema OpenAPI
│   ├── accounts/          login, refresh y logout JWT
│   ├── catalog/           productos y permiso de escritura para staff
│   ├── orders/            pedidos, total en servidor y filtro por dueño
│   ├── quiz/              API heredada, ahora con Bearer JWT
│   ├── agent/             cliente de la API
│   ├── .env.example
│   ├── manage.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/    RequireAuth, RequireStaff, ProductCard...
│   │   ├── contexts/      AuthContext y CartContext
│   │   ├── pages/         Login, catálogo, alta/edición y pedidos
│   │   ├── services/      apiClient, tokenStore, authService...
│   │   ├── styles/
│   │   └── utils/
│   ├── .env.example
│   └── package.json
├── entregable/
│   ├── capturas/          evidencias 01 a 13
│   ├── evidencias/        salidas de pruebas y auditorías
│   └── ENTREGABLE.md
└── README.md
```

---

## 9. Límites conocidos

- El `access` es *stateless*: tras el logout sigue siendo válido hasta que caduca (15 minutos). El refresh sí queda en blacklist. Para revocación inmediata haría falta una lista de access tokens o sesiones de servidor.
- El refresh token vive en `localStorage`. Se mitiga con CSP, dependencias auditadas y un access de vida corta; la alternativa de producción es una cookie `HttpOnly` con un backend-for-frontend.
- SQLite y `runserver` son adecuados para el laboratorio, no para producción. La lista de pendientes de despliegue está en el informe.
- `requirements.txt` usa rangos de versión, no hashes. `pip-audit` no encontró vulnerabilidades conocidas en las versiones instaladas.
- El catálogo es público de lectura por diseño; los datos personales solo aparecen en pedidos autenticados.

---

## 10. Entregable

- Informe, matriz de permisos, auditoría y casos de prueba: [`entregable/ENTREGABLE.md`](entregable/ENTREGABLE.md)
- Capturas: [`entregable/capturas/`](entregable/capturas/)
- Salidas de auditoría y pruebas: [`entregable/evidencias/`](entregable/evidencias/)
- Repositorio: <https://github.com/Fernando-Correa-27/DAE_Semana_15>
