import os
from pathlib import Path
import subprocess
import sys
from unittest.mock import patch

from django.test import SimpleTestCase

from config.env import DEV_SECRET_KEY, env_bool, env_list, get_database_config, get_secret_key


class EnvironmentSettingsTests(SimpleTestCase):
    def run_isolated_settings(self, secret_key, assertions):
        child_env = os.environ.copy()
        child_env.update({
            "DJANGO_DEBUG": "False",
            "DJANGO_SECRET_KEY": secret_key,
            "DJANGO_ALLOWED_HOSTS": "api.example.com, api-alt.example.com",
            "CORS_ALLOWED_ORIGINS": " https://app.example.com, https://admin.example.com ",
            "CSRF_TRUSTED_ORIGINS": "https://app.example.com, https://admin.example.com",
            "DATABASE_URL": "",
            "VERCEL_URL": "trucksafe-backend-feature.vercel.app",
            "VERCEL_BRANCH_URL": "trucksafe-backend-git-feature.vercel.app",
            "VERCEL_PROJECT_PRODUCTION_URL": "trucksafe-backend.vercel.app",
        })
        result = subprocess.run(
            [sys.executable, "-c", assertions],
            cwd=Path(__file__).resolve().parents[1],
            env=child_env,
            capture_output=True,
            text=True,
            check=False,
        )
        return result

    def test_production_settings_require_secure_postgres_and_vercel_hosts(self):
        result = self.run_isolated_settings(
            "isolated-production-test-key",
            """
try:
    import config.settings
except RuntimeError as exc:
    assert 'DATABASE_URL must be set' in str(exc)
else:
    raise AssertionError('production settings accepted missing DATABASE_URL')
""",
        )
        self.assertEqual(result.returncode, 0, "production settings did not require DATABASE_URL")

        child_env = os.environ.copy()
        child_env.update({
            "DJANGO_DEBUG": "False",
            "DJANGO_SECRET_KEY": "isolated-production-test-key",
            "DJANGO_ALLOWED_HOSTS": "api.example.com, api-alt.example.com",
            "CORS_ALLOWED_ORIGINS": " https://app.example.com, https://admin.example.com ",
            "CSRF_TRUSTED_ORIGINS": "https://app.example.com, https://admin.example.com",
            "DATABASE_URL": "postgres://user:password@db.example:5432/trucksafe",
            "VERCEL_URL": "trucksafe-backend-feature.vercel.app",
            "VERCEL_BRANCH_URL": "trucksafe-backend-git-feature.vercel.app",
            "VERCEL_PROJECT_PRODUCTION_URL": "trucksafe-backend.vercel.app",
        })
        result = subprocess.run(
            [sys.executable, "-c", """
import config.settings as settings
assert settings.DEBUG is False
assert settings.ALLOWED_HOSTS == [
    'api.example.com', 'api-alt.example.com',
    'trucksafe-backend-feature.vercel.app',
    'trucksafe-backend-git-feature.vercel.app',
    'trucksafe-backend.vercel.app',
]
assert settings.CORS_ALLOWED_ORIGINS == ['https://app.example.com', 'https://admin.example.com']
assert settings.CSRF_TRUSTED_ORIGINS == ['https://app.example.com', 'https://admin.example.com']
assert settings.SECURE_PROXY_SSL_HEADER == ('HTTP_X_FORWARDED_PROTO', 'https')
assert settings.SECURE_SSL_REDIRECT is True
assert settings.SESSION_COOKIE_SECURE is True
assert settings.CSRF_COOKIE_SECURE is True
assert settings.DATABASES['default']['ENGINE'] == 'django.db.backends.postgresql'
assert settings.DATABASES['default']['OPTIONS']['sslmode'] == 'require'
"""],
            cwd=Path(__file__).resolve().parents[1],
            env=child_env,
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, "production settings assertions failed")

        child_env.update({
            "VERCEL": "1",
            "DJANGO_DEBUG": "True",
        })
        result = subprocess.run(
            [sys.executable, "-c", """
try:
    import config.settings
except RuntimeError as exc:
    assert 'DJANGO_DEBUG must be False on Vercel' in str(exc)
else:
    raise AssertionError('Vercel settings accepted DEBUG=True')
"""],
            cwd=Path(__file__).resolve().parents[1],
            env=child_env,
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, "Vercel settings accepted DEBUG=True")

    def test_production_settings_import_rejects_missing_secret(self):
        result = self.run_isolated_settings(
            "",
            """
try:
    import config.settings
except RuntimeError as exc:
    assert 'DJANGO_SECRET_KEY must be set' in str(exc)
else:
    raise AssertionError('production settings accepted a missing secret')
""",
        )
        self.assertEqual(result.returncode, 0, "production settings did not reject a missing secret")

    def test_production_settings_import_rejects_development_secret(self):
        result = self.run_isolated_settings(
            DEV_SECRET_KEY,
            """
try:
    import config.settings
except RuntimeError as exc:
    assert 'development fallback' in str(exc)
else:
    raise AssertionError('production settings accepted the development secret')
""",
        )
        self.assertEqual(result.returncode, 0, "production settings did not reject the development secret")

    def test_environment_values_are_parsed(self):
        with patch.dict(os.environ, {
            "TEST_ORIGINS": " https://one.example, ,https://two.example ",
            "TEST_DEBUG": "yes",
        }):
            self.assertEqual(env_list("TEST_ORIGINS"), ["https://one.example", "https://two.example"])
            self.assertTrue(env_bool("TEST_DEBUG"))
        self.assertFalse(env_bool("TEST_MISSING_DEBUG", default=False))

    def test_secret_key_fallback_is_local_only(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(get_secret_key(debug=True), DEV_SECRET_KEY)
            with self.assertRaisesMessage(RuntimeError, "DJANGO_SECRET_KEY must be set"):
                get_secret_key(debug=False)

    def test_production_rejects_development_fallback(self):
        with patch.dict(os.environ, {"DJANGO_SECRET_KEY": DEV_SECRET_KEY}):
            with self.assertRaisesMessage(RuntimeError, "must not use the development fallback"):
                get_secret_key(debug=False)

    def test_configured_secret_is_used(self):
        with patch.dict(os.environ, {"DJANGO_SECRET_KEY": "configured-test-secret"}):
            self.assertEqual(get_secret_key(debug=False), "configured-test-secret")

    def test_sqlite_is_used_without_database_url(self):
        config = get_database_config(None, debug=True, base_dir=Path("/tmp/trucksafe"))
        self.assertEqual(config["ENGINE"], "django.db.backends.sqlite3")
        self.assertEqual(config["NAME"], Path("/tmp/trucksafe/db.sqlite3"))

    def test_postgres_database_url_enables_production_ssl(self):
        config = get_database_config(
            "postgres://user:password@db.example:5432/trucksafe", debug=False
        )
        self.assertEqual(config["ENGINE"], "django.db.backends.postgresql")
        self.assertEqual(config["OPTIONS"]["sslmode"], "require")
        with self.assertRaisesMessage(RuntimeError, "DATABASE_URL must use PostgreSQL"):
            get_database_config("sqlite:///tmp/trucksafe.db", debug=False)

    def test_postgres_database_url_keeps_local_ssl_optional(self):
        config = get_database_config(
            "postgres://user:password@db.example:5432/trucksafe", debug=True
        )
        self.assertNotEqual(config.get("OPTIONS", {}).get("sslmode"), "require")
