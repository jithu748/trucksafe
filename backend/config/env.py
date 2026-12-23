"""Environment parsing helpers for deployment settings."""

import os

import dj_database_url


DEV_SECRET_KEY = "dev-only-change-me"


def env_bool(name, default=False):
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def env_list(name, default=""):
    return [item.strip() for item in os.getenv(name, default).split(",") if item.strip()]


def get_secret_key(debug):
    secret_key = os.getenv("DJANGO_SECRET_KEY", "").strip()
    if not secret_key:
        if debug:
            return DEV_SECRET_KEY
        raise RuntimeError("DJANGO_SECRET_KEY must be set when DJANGO_DEBUG is False.")
    if not debug and secret_key == DEV_SECRET_KEY:
        raise RuntimeError("DJANGO_SECRET_KEY must not use the development fallback in production.")
    return secret_key


def get_database_config(database_url=None, debug=False, base_dir=None):
    if database_url:
        config = dj_database_url.parse(
            database_url,
            conn_max_age=600,
            ssl_require=not debug,
        )
        if not debug and config["ENGINE"] != "django.db.backends.postgresql":
            raise RuntimeError("DATABASE_URL must use PostgreSQL when DJANGO_DEBUG is False.")
        return config
    if not debug:
        raise RuntimeError("DATABASE_URL must be set when DJANGO_DEBUG is False.")
    if base_dir is None:
        raise ValueError("base_dir is required when DATABASE_URL is not set.")
    from pathlib import Path

    return {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": Path(base_dir) / "db.sqlite3",
    }
