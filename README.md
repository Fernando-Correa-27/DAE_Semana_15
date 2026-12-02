# Tienda Nova — DAE Semana 14

Aplicación de comercio electrónico construida con **Django REST Framework** y **React + Vite**. Sobre el catálogo del laboratorio anterior se incorporaron autenticación por token, carrito persistente, confirmación de pedidos y control transaccional de existencias.

> Proyecto académico. Los datos, usuarios y credenciales son ficticios y se usan únicamente con fines didácticos.

---

## 1. Alcance del laboratorio

El objetivo es completar el flujo de compra de la tienda:

- Iniciar y cerrar sesión contra la API con un token.
- Mantener el carrito entre recargas del navegador.
- Confirmar un pedido con precios y total calculados en el servidor.
- Descontar existencias de forma atómica e impedir pedidos sin stock.
- Consultar únicamente los pedidos de la cuenta autenticada.
- Proteger las pantallas privadas y las rutas de la API.

El catálogo, los exámenes y las rutas heredadas del proyecto base siguen funcionando.

## 2. Tecnologías

| Capa | Tecnología |
|---|---|
| Backend | Django 6, Django REST Framework, drf-spectacular, django-cors-headers |
| Autenticación | Token de DRF (`Authorization: Token <token>`) aislado en `accounts/authentication.py` |
| Base de datos | SQLite (desarrollo) |
| Frontend | React 19, React Router 7, Vite 8, Axios |
| Pruebas | Django `TestCase`, Vitest + Testing Library, Playwright (evidencia local) |

## 3. Funcionalidades

- **Autenticación:** `POST /api/auth/login/` devuelve el usuario público y su token; `POST /api/auth/logout/` elimina el token.
- **Sesión en el cliente:** el token y la identidad se guardan en `localStorage` y se restauran al recargar.
- **Carrito compartido:** un `CartContext` único alimenta la cabecera, el catálogo, el detalle y el carrito; el contenido sobrevive a una recarga.
- **Pedidos:** `POST /api/orders/` recibe solo `product_id` y `quantity`. El servidor toma el precio real, calcula el total y descuenta stock.
- **Control de stock:** transacción atómica, bloqueo de fila y actualización condicional; el pedido falla completo si una línea no tiene existencias.
- **Aislamiento:** `GET /api/orders/` y `GET /api/orders/{id}/` solo devuelven pedidos del usuario del token.
- **Panel de administración:** pedidos con sus líneas en línea, usuarios y productos.
- **Contrato REST:** Swagger UI en `/api/docs/` y esquema OpenAPI en `/api/schema/`.
- **CORS:** origen exacto del frontend, sin comodín, con `Authorization` permitido en el preflight.

## 4. Estructura

```text
DAE_Semana_14/
├── backend/
│   ├── accounts/        login, logout y autenticación por token
│   ├── orders/          pedidos, líneas, servicios y control de stock
│   ├── catalog/         categorías y productos
│   ├── config/          settings, urls, CORS, CSP y esquema OpenAPI
│   ├── .env.example
│   ├── manage.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── contexts/    AuthContext y CartContext
│   │   ├── hooks/       useAuth, useCart, useProduct, useProducts
│   │   ├── pages/       Login, detalle, carrito y pedidos
│   │   ├── services/    apiClient, authService, orderService
│   │   └── utils/       authStorage, cartStorage, apiError
│   ├── .env.example
│   └── package.json
├── entregable/
│   ├── capturas/        evidencia visual del laboratorio
│   └── ENTREGABLE.md
└── README.md
```

## 5. Puesta en marcha

### 5.1 Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_catalog      # carga categorías y productos de ejemplo
python manage.py createsuperuser
```

El origen del frontend debe declararse de forma explícita. Para el puerto usado en la evidencia:

```powershell
$env:CORS_ALLOWED_ORIGINS = "http://127.0.0.1:5176"
python manage.py runserver 127.0.0.1:8001
```

En Bash:

```bash
CORS_ALLOWED_ORIGINS=http://127.0.0.1:5176 python manage.py runserver 127.0.0.1:8001
```

La API queda en `http://127.0.0.1:8001/api/` y la documentación en `http://127.0.0.1:8001/api/docs/`.

### 5.2 Frontend

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev -- --host 127.0.0.1 --port 5176
```

Contenido esperado de `frontend/.env`:

```env
VITE_API_BASE_URL=http://127.0.0.1:8001/api
VITE_APP_TITLE=Tienda Nova
```

La aplicación queda en `http://127.0.0.1:5176/`.

> Los puertos `8001` y `5176` se eligieron para no chocar con otros proyectos locales. Si se usan `8000` y `5173`, basta ajustar `VITE_API_BASE_URL` y `CORS_ALLOWED_ORIGINS` en consecuencia.

## 6. Usuarios de prueba

Los usuarios y contraseñas se entregan en clase y **no se versionan** en el repositorio. Para crear cuentas equivalentes:

```powershell
python manage.py shell -c "from django.contrib.auth import get_user_model; U=get_user_model(); U.objects.create_user('usuario_a', password='...'); U.objects.create_user('usuario_b', password='...')"
```

El superusuario se crea con `createsuperuser` y se usa para el panel de administración.

## 7. API principal

| Método | Ruta | Autenticación | Descripción |
|---|---|---|---|
| `POST` | `/api/auth/login/` | No | Devuelve `{ user, token }`. |
| `POST` | `/api/auth/logout/` | Token | Invalida el token presentado. |
| `GET` | `/api/products/` | Lectura pública | Catálogo paginado; admite `?category=` y `?page=`. |
| `GET` | `/api/orders/` | Token | Pedidos del usuario autenticado. |
| `POST` | `/api/orders/` | Token | Crea un pedido con `{ "items": [{ "product_id": 1, "quantity": 2 }] }`. |
| `GET` | `/api/orders/{id}/` | Token | Detalle de un pedido propio; un pedido ajeno responde `404`. |

Las peticiones autenticadas usan la cabecera:

```http
Authorization: Token <token>
```

### Respuestas relevantes

| Código | Caso |
|---|---|
| `201` | Pedido creado y stock descontado. |
| `400` | Cuerpo inválido, producto repetido o cantidad no válida. |
| `401` | Falta el token, es inválido o las credenciales de login son incorrectas. |
| `409` | No hay existencias suficientes; no se crea el pedido ni se descuenta stock. |

## 8. Flujo de compra

1. El visitante explora el catálogo o el detalle de un producto.
2. Al agregar una unidad, el `CartContext` actualiza el contador de la cabecera y guarda el carrito en `localStorage`.
3. Si recarga la página, el carrito se restaura desde el almacenamiento local.
4. Para confirmar, inicia sesión; `/orders` está protegido por `RequireAuth` y la API exige token.
5. El cliente envía solo identificadores y cantidades. El servidor lee el precio actual, valida existencias, crea el pedido y sus líneas dentro de una transacción y descuenta el stock.
6. Si todo sale bien, el carrito se vacía y se muestra el pedido confirmado. Si falla por stock, el carrito se conserva y se muestra el mensaje del servidor.

## 9. Decisiones de diseño

- **Precio y total en el servidor:** el cuerpo del pedido no acepta precios; un precio manipulado por el cliente se ignora. La línea guarda una copia del precio del momento de la compra.
- **Stock atómico:** `transaction.atomic`, `select_for_update` y un `UPDATE ... WHERE stock >= quantity`. La condición protege también SQLite, donde el bloqueo de fila no es real. Una restricción `CHECK (stock >= 0)` actúa como última barrera.
- **Pedido completo o nada:** si una línea no tiene stock, se revierte la transacción completa y no se crea el pedido.
- **Token aislado:** toda la configuración apunta a `accounts.authentication.TokenAuthentication`, de modo que la migración a JWT del siguiente laboratorio se hace en un solo módulo.
- **Axios centralizado:** ningún componente importa Axios ni construye URLs; solo existen llamadas en `src/services/`.
- **CORS exacto:** se prohíbe el comodín y se permite `Authorization` en el preflight.

## 10. Pruebas y verificación

```powershell
# Backend
cd backend
.\.venv\Scripts\python.exe manage.py test

# Frontend
cd frontend
npm run lint
npm test
npm run build
```

Resultados de la entrega:

- Backend: **391 pruebas OK** (incluye las 11 pruebas nuevas de autenticación y pedidos).
- Frontend: **71 pruebas OK** en 14 archivos.
- Lint: sin errores ni advertencias.
- Compilación: correcta.

La evidencia visual, los casos de prueba y las conclusiones están en [`entregable/ENTREGABLE.md`](entregable/ENTREGABLE.md).

## 11. Seguridad

- `.env`, `db.sqlite3`, `backend/media/`, `.secret_key` y los registros locales están en `.gitignore`.
- No se versionan contraseñas ni tokens.
- En las capturas se enmascaran contraseñas, tokens de autenticación y tokens CSRF.
- La API no devuelve la contraseña ni campos sensibles del usuario.
- El mensaje de login incorrecto es genérico: no revela si el usuario existe.
