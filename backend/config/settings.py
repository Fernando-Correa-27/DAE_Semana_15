"""Settings for the e-commerce API. All local values come from backend/.env."""
import os
from datetime import timedelta
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent

# The file is ignored by git. It is the only place where local values live.
load_dotenv(BASE_DIR / ".env")


def _env_bool(name, default=False):
    raw = os.environ.get(name)
    if raw is None or not raw.strip():
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _positive_int(name, default):
    raw = os.environ.get(name, "").strip()
    if not raw:
        return default
    try:
        value = int(raw)
    except ValueError as exc:
        raise ImproperlyConfigured(f"{name} must be a whole number.") from exc
    if value <= 0:
        raise ImproperlyConfigured(f"{name} must be greater than zero.")
    return value


# Debug is off unless the environment explicitly turns it on.
DEBUG = _env_bool("DJANGO_DEBUG", False)


def _secret_key():
    """The key never lives in the repository: it must come from the environment."""
    value = os.environ.get("DJANGO_SECRET_KEY", "").strip()
    if not value:
        raise ImproperlyConfigured(
            "DJANGO_SECRET_KEY is required. Copy backend/.env.example to backend/.env "
            "and set a long random key; the server refuses to start without it."
        )
    return value


def _cors_allowed_origins():
    """Exact browser origins allowed to call the API (SUI-04).

    The wildcard is forbidden on purpose: the React app runs on a known dev
    origin, so anything else must be listed explicitly in the environment.
    """
    raw = os.environ.get("CORS_ALLOWED_ORIGINS", "")
    origins = [origin.strip() for origin in raw.split(",") if origin.strip()]
    if not origins:
        raise ImproperlyConfigured(
            "CORS_ALLOWED_ORIGINS must list at least one exact origin, comma separated."
        )
    if "*" in origins:
        raise ImproperlyConfigured(
            "CORS_ALLOWED_ORIGINS cannot contain '*': list the exact frontend origins."
        )
    return origins


def _allowed_hosts():
    """Loopback by default while developing, the environment everywhere else (SUI-02)."""
    from_environment = [
        host.strip()
        for host in os.environ.get("DJANGO_ALLOWED_HOSTS", "").split(",")
        if host.strip()
    ]
    if from_environment:
        return from_environment
    if not DEBUG:
        raise ImproperlyConfigured(
            "DJANGO_ALLOWED_HOSTS must list, comma separated, the hosts allowed to serve "
            "this site when DJANGO_DEBUG is off."
        )
    return ["localhost", "127.0.0.1", "testserver"]


SECRET_KEY = _secret_key()
ALLOWED_HOSTS = _allowed_hosts()
# Token authentication travels in the Authorization header, not in a cookie,
# so credentials are not shared across origins.
CORS_ALLOWED_ORIGINS = _cors_allowed_origins()
CORS_ALLOW_CREDENTIALS = False
# The token travels in this exact header, so the preflight must allow it.
CORS_ALLOW_HEADERS = [
    "accept",
    "authorization",
    "content-type",
    "origin",
    "user-agent",
    "x-csrftoken",
    "x-requested-with",
]

# Security headers that do not depend on the environment (GLAB-S15, step 12).
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
X_FRAME_OPTIONS = "DENY"

# HTTPS-only controls are enabled when DEBUG is off. The local .env sets
# DJANGO_DEBUG=True, so the dev server keeps working over plain HTTP.
if not DEBUG:
    SECURE_SSL_REDIRECT = _env_bool("DJANGO_SECURE_SSL_REDIRECT", True)
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = _positive_int("DJANGO_HSTS_SECONDS", 31536000)
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

# The interface is never meant to be embedded in another site (SUI-05). The CSP
# below is the modern half of the same control.
CONTENT_SECURITY_POLICY = "default-src 'self'; frame-ancestors 'none'"
# The contract viewer ships Swagger UI from a CDN, so it needs its own policy:
# it keeps frame-ancestors 'none' but allows the CDN drf-spectacular uses.
CONTENT_SECURITY_POLICY_DOCS = (
    "default-src 'self'; frame-ancestors 'none'; "
    "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
    "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
    "img-src 'self' data: https://cdn.jsdelivr.net; "
    "font-src 'self' https://cdn.jsdelivr.net"
)
CSP_EXEMPT_PREFIXES = ("/api/docs/",)

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    # Web interface (ADR-0001): session cookie for the browser, flash messages
    # after the POST/redirect pattern and static files served from the app.
    "django.contrib.sessions",
    "django.contrib.contenttypes",
    "django.contrib.messages",
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "drf_spectacular",
    "corsheaders",
    "django.contrib.staticfiles",
    "quiz",
    "catalog",
    "orders",
    "accounts",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    # CORS must answer before any middleware that could reject the preflight.
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "config.middleware.ContentSecurityPolicyMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

# The browser talks to the UI with a session cookie; the API keeps its own token
# authentication (rest_framework below). The two are never mixed.
MESSAGE_STORAGE = "django.contrib.messages.storage.session.SessionStorage"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": BASE_DIR / "db.sqlite3",
    }
}

LANGUAGE_CODE = "es"
TIME_ZONE = "America/Lima"
USE_I18N = True
USE_TZ = True
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
STATIC_URL = "static/"  # without it, the test server (LiveServerTestCase) answers 500 to every request
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

# One page size for every listing of the project: the API (below) and the web
# interface use this same number, so «Anterior/Siguiente» means the same thing in
# both presentations (R-UI-03). Change it here and both move together.
PAGE_SIZE = 5

REST_FRAMEWORK = {
    # Identity travels as a short-lived JWT access token in the Authorization header.
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ],
    # Secure by default: every view must declare AllowAny explicitly to be public.
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_PAGINATION_CLASS": "config.pagination.DefaultPagination",
    "PAGE_SIZE": PAGE_SIZE,
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_THROTTLE_RATES": {
        "login": os.environ.get("LOGIN_THROTTLE_RATE", "5/min"),
    },
}

if not DEBUG:
    # The browsable API is a development tool: production answers JSON only.
    REST_FRAMEWORK["DEFAULT_RENDERER_CLASSES"] = [
        "rest_framework.renderers.JSONRenderer",
    ]

# Access tokens are short lived; refresh tokens rotate and the retired one is
# blacklisted, so a stolen refresh token stops working after the next refresh.
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(
        minutes=_positive_int("JWT_ACCESS_MINUTES", 15)
    ),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=_positive_int("JWT_REFRESH_DAYS", 1)),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": True,
    "AUTH_HEADER_TYPES": ("Bearer",),
}

SPECTACULAR_SETTINGS = {
    "TITLE": "API de Tienda Nova",
    "DESCRIPTION": "Contrato de la API del catálogo, la autenticación y los pedidos.",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
}

# The UI lives at the root of the site and names its routes "quiz_ui:...".
# Without these three, LoginRequiredMixin would send the user to a URL that
# does not exist in this project.
LOGIN_URL = "quiz_ui:login"
LOGIN_REDIRECT_URL = "quiz_ui:dashboard"
LOGOUT_REDIRECT_URL = "quiz_ui:login"
