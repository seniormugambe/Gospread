from datetime import timedelta
from pathlib import Path
import os

import dj_database_url
from dotenv import load_dotenv
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "dev-only-change-me-before-production")
DEBUG = os.getenv("DJANGO_DEBUG", "true").lower() == "true"
render_hostname = os.getenv("RENDER_EXTERNAL_HOSTNAME")
ALLOWED_HOSTS = [
    host.strip()
    for host in os.getenv(
        "DJANGO_ALLOWED_HOSTS",
        "localhost,127.0.0.1,.onrender.com",
    ).split(",")
    if host.strip()
]
if render_hostname:
    ALLOWED_HOSTS.append(render_hostname)

if os.getenv("RENDER"):
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_SSL_REDIRECT = True
    SECURE_HSTS_SECONDS = 31536000
    SECURE_HSTS_PRELOAD = True

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "corsheaders",
    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",
    "api",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
TEMPLATES = [{
    "BACKEND": "django.template.backends.django.DjangoTemplates",
    "DIRS": [],
    "APP_DIRS": True,
    "OPTIONS": {"context_processors": [
        "django.template.context_processors.request",
        "django.contrib.auth.context_processors.auth",
        "django.contrib.messages.context_processors.messages",
    ]},
}]
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

DATABASES = {
    "default": dj_database_url.config(
        default=f"sqlite:///{BASE_DIR / 'db.sqlite3'}",
        conn_max_age=600,
    )
}
LIVEKIT_URL = os.getenv("LIVEKIT_URL", "").strip().rstrip("/")
LIVEKIT_API_KEY = os.getenv("LIVEKIT_API_KEY", "").strip()
LIVEKIT_API_SECRET = os.getenv("LIVEKIT_API_SECRET", "").strip()
AWS_IVS_REGION = os.getenv("AWS_IVS_REGION", os.getenv("AWS_REGION", "us-east-1")).strip()
DISCOVERY_ALGORITHM_ENABLED = os.getenv("DISCOVERY_ALGORITHM_ENABLED", "false").strip().lower() == "true"
DISCOVERY_EVENTS_ENABLED = os.getenv("DISCOVERY_EVENTS_ENABLED", "false").strip().lower() == "true"
PLAYBACK_ANALYTICS_ENABLED = os.getenv("PLAYBACK_ANALYTICS_ENABLED", "false").strip().lower() == "true"
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]
LANGUAGE_CODE = "en-us"
TIME_ZONE = "Africa/Nairobi"
USE_I18N = True
USE_TZ = True
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STATICFILES_STORAGE = "whitenoise.storage.CompressedManifestStaticFilesStorage"
MEDIA_URL = "/media/"
MEDIA_ROOT = Path(os.getenv("MEDIA_ROOT") or BASE_DIR / "media")
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
AUTH_USER_MODEL = "api.User"
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3000").rstrip("/")
EMAIL_BACKEND = os.getenv(
    "EMAIL_BACKEND",
    "django.core.mail.backends.console.EmailBackend" if DEBUG else "django.core.mail.backends.smtp.EmailBackend",
)
EMAIL_HOST = os.getenv("EMAIL_HOST", "")
EMAIL_PORT = int(os.getenv("EMAIL_PORT", "587"))
EMAIL_USE_TLS = os.getenv("EMAIL_USE_TLS", "true").lower() == "true"
EMAIL_HOST_USER = os.getenv("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.getenv("EMAIL_HOST_PASSWORD", "")
DEFAULT_FROM_EMAIL = os.getenv("DEFAULT_FROM_EMAIL", "Gospread <no-reply@gospread.org>")
VERIFICATION_EVIDENCE_RETENTION_DAYS = int(os.getenv("VERIFICATION_EVIDENCE_RETENTION_DAYS", "5"))

# Use email-based authentication instead of Django's default username lookup.
# SimpleJWT's TokenObtainPairSerializer calls django.contrib.auth.authenticate()
# which forwards credentials as username= — EmailBackend resolves that to the
# email field so login works correctly.
AUTHENTICATION_BACKENDS = [
    "api.backends.EmailBackend",
]

CORS_ALLOW_HEADERS = [
    "accept",
    "accept-encoding",
    "authorization",
    "content-type",
    "dnt",
    "origin",
    "user-agent",
    "x-csrftoken",
    "x-requested-with",
    "upload-offset",
]
CORS_EXPOSE_HEADERS = ["upload-offset"]
DATA_UPLOAD_MAX_MEMORY_SIZE = 8 * 1024 * 1024 + 1024
CORS_ALLOW_CREDENTIALS = True

CORS_ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8080,http://127.0.0.1:8080,http://192.168.100.60:8080,http://192.168.100.60:8081",
    ).split(",")
    if origin.strip()
]
CSRF_TRUSTED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CSRF_TRUSTED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8080,http://127.0.0.1:8080,http://192.168.100.60:8080,http://192.168.100.60:8081",
    ).split(",")
    if origin.strip()
]

if os.getenv("RENDER"):
    CORS_ALLOWED_ORIGIN_REGEXES = [
        r"^https://.*\.onrender\.com$",
        r"^http://.*\.onrender\.com$",
    ]
    CSRF_TRUSTED_ORIGINS = [
        *CSRF_TRUSTED_ORIGINS,
        "https://*.onrender.com",
        "http://*.onrender.com",
    ]

# During development allow all origins when DEBUG is true so local dev servers
# on different ports or network addresses can access the API without extra
# configuration. In production, DEBUG should be false and this will be disabled.
CORS_ALLOW_ALL_ORIGINS = DEBUG
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ("rest_framework_simplejwt.authentication.JWTAuthentication",),
    "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.IsAuthenticatedOrReadOnly",),
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 20,
    "DEFAULT_FILTER_BACKENDS": ("rest_framework.filters.SearchFilter", "rest_framework.filters.OrderingFilter"),
    "DEFAULT_THROTTLE_RATES": {"feedback": "5/hour"},
}
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(hours=24),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=30),
    "AUTH_HEADER_TYPES": ("Bearer",),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": True,
}
# Optional Cloudflare R2 storage. When all five R2 variables are configured,
# Django's default storage (including profile-image uploads) uses the bucket.
# MEDIA_ROOT remains the local staging location for resumable upload chunks.
R2_BUCKET_NAME = os.environ.get("R2_BUCKET_NAME")
r2_account = os.environ.get("R2_ACCOUNT_ID")
r2_key = os.environ.get("R2_ACCESS_KEY_ID")
r2_secret = os.environ.get("R2_SECRET_ACCESS_KEY")
r2_domain = os.environ.get("R2_PUBLIC_DOMAIN")
r2_missing = [
    name for name, value in (
        ("R2_BUCKET_NAME", R2_BUCKET_NAME),
        ("R2_ACCOUNT_ID", r2_account),
        ("R2_ACCESS_KEY_ID", r2_key),
        ("R2_SECRET_ACCESS_KEY", r2_secret),
        ("R2_PUBLIC_DOMAIN", r2_domain),
    ) if not value
]

if os.getenv("RENDER") and r2_missing:
    raise ImproperlyConfigured(
        "Cloudflare R2 must be fully configured for hosted media uploads. "
        f"Missing: {', '.join(r2_missing)}."
    )

if R2_BUCKET_NAME:
    if all([r2_account, r2_key, r2_secret, r2_domain]):
        AWS_ACCESS_KEY_ID = r2_key
        AWS_SECRET_ACCESS_KEY = r2_secret
        AWS_STORAGE_BUCKET_NAME = R2_BUCKET_NAME
        AWS_S3_ENDPOINT_URL = f"https://{r2_account}.r2.cloudflarestorage.com"
        AWS_S3_REGION_NAME = "auto"
        AWS_S3_SIGNATURE_VERSION = "s3v4"

        AWS_S3_CUSTOM_DOMAIN = r2_domain
        AWS_QUERYSTRING_AUTH = False
        AWS_DEFAULT_ACL = None
        AWS_S3_FILE_OVERWRITE = False
        AWS_S3_OBJECT_PARAMETERS = {"CacheControl": "public, max-age=31536000, immutable"}

        STORAGES = {
            "default": {"BACKEND": "storages.backends.s3.S3Storage"},
            "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
        }
    else:
        # R2 is partially configured - log warning and fall back to local storage
        import sys
        missing = []
        if not r2_account: missing.append("R2_ACCOUNT_ID")
        if not r2_key: missing.append("R2_ACCESS_KEY_ID")
        if not r2_secret: missing.append("R2_SECRET_ACCESS_KEY")
        if not r2_domain: missing.append("R2_PUBLIC_DOMAIN")
        print(
            f"⚠️  WARNING: R2_BUCKET_NAME is set but missing: {', '.join(missing)}. "
            f"Using local storage instead. Set all R2 variables or unset R2_BUCKET_NAME.",
            file=sys.stderr
        )