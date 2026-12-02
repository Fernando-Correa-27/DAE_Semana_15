import uuid
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

User = get_user_model()


class AuthenticationApiTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.username = f"tester_{uuid.uuid4().hex[:8]}"
        self.password = uuid.uuid4().hex
        self.user = User.objects.create_user(
            username=self.username,
            password=self.password,
            first_name="Test",
        )

    def login(self, password=None, username=None):
        return self.client.post(
            reverse("accounts:token_obtain_pair"),
            {
                "username": username or self.username,
                "password": password or self.password,
            },
            format="json",
        )

    def test_login_returns_identity_and_jwt_pair(self):
        response = self.login()

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertEqual(response.data["user"]["username"], self.username)
        self.assertEqual(response.data["user"]["first_name"], "Test")
        self.assertFalse(response.data["user"]["is_staff"])
        self.assertNotIn("password", response.data["user"])

        access = AccessToken(response.data["access"])
        self.assertEqual(str(access["user_id"]), str(self.user.pk))

    def test_login_with_wrong_password_is_generic(self):
        response = self.login(password="incorrect")

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(str(response.data["detail"]), "Credenciales inválidas.")

    def test_login_with_unknown_user_is_generic(self):
        response = self.login(username="does-not-exist", password="incorrect")

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(str(response.data["detail"]), "Credenciales inválidas.")

    def test_refresh_rotates_and_blacklists_the_previous_token(self):
        login = self.login()
        old_refresh = login.data["refresh"]

        refreshed = self.client.post(
            reverse("accounts:token_refresh"),
            {"refresh": old_refresh},
            format="json",
        )

        self.assertEqual(refreshed.status_code, status.HTTP_200_OK)
        self.assertIn("access", refreshed.data)
        self.assertIn("refresh", refreshed.data)
        self.assertNotEqual(refreshed.data["refresh"], old_refresh)

        reused = self.client.post(
            reverse("accounts:token_refresh"),
            {"refresh": old_refresh},
            format="json",
        )
        self.assertEqual(reused.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_logout_blacklists_the_refresh_token(self):
        login = self.login()
        access = login.data["access"]
        refresh = login.data["refresh"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

        response = self.client.post(
            reverse("accounts:logout"),
            {"refresh": refresh},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

        self.client.credentials()
        reused = self.client.post(
            reverse("accounts:token_refresh"),
            {"refresh": refresh},
            format="json",
        )
        self.assertEqual(reused.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_logout_requires_authentication(self):
        response = self.client.post(
            reverse("accounts:logout"),
            {"refresh": str(RefreshToken.for_user(self.user))},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_expired_access_token_is_rejected(self):
        token = AccessToken.for_user(self.user)
        token.set_exp(
            from_time=timezone.now() - timedelta(hours=1),
            lifetime=timedelta(minutes=15),
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        response = self.client.get(reverse("order-list"))

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_login_is_throttled(self):
        from rest_framework.throttling import ScopedRateThrottle

        original_rates = ScopedRateThrottle.THROTTLE_RATES
        ScopedRateThrottle.THROTTLE_RATES = {"login": "2/min"}
        self.addCleanup(
            setattr,
            ScopedRateThrottle,
            "THROTTLE_RATES",
            original_rates,
        )
        cache.clear()

        for _ in range(2):
            self.assertEqual(self.login(password="wrong").status_code, 401)

        blocked = self.login(password="wrong")

        self.assertEqual(blocked.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
