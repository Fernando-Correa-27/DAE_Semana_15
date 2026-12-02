import uuid

from django.contrib.auth import get_user_model
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

User = get_user_model()


class AuthenticationApiTests(APITestCase):
    def setUp(self):
        self.username = f"tester_{uuid.uuid4().hex[:8]}"
        self.password = uuid.uuid4().hex
        self.user = User.objects.create_user(
            username=self.username,
            password=self.password,
            first_name="Test",
        )

    def test_login_returns_identity_and_token(self):
        response = self.client.post(
            "/api/auth/login/",
            {"username": self.username, "password": self.password},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["user"]["username"], self.username)
        self.assertEqual(response.data["user"]["first_name"], "Test")
        self.assertNotIn("password", response.data["user"])
        self.assertTrue(Token.objects.filter(user=self.user).exists())
        self.assertEqual(response.data["token"], Token.objects.get(user=self.user).key)

    def test_login_with_wrong_password_is_generic(self):
        response = self.client.post(
            "/api/auth/login/",
            {"username": self.username, "password": "incorrect"},
            format="json",
        )

        self.assertEqual(response.status_code, 401)
        self.assertEqual(str(response.data["detail"]), "Credenciales inválidas.")

    def test_login_with_unknown_user_is_generic(self):
        response = self.client.post(
            "/api/auth/login/",
            {"username": "does-not-exist", "password": "incorrect"},
            format="json",
        )

        self.assertEqual(response.status_code, 401)
        self.assertEqual(str(response.data["detail"]), "Credenciales inválidas.")

    def test_logout_deletes_the_token(self):
        token = Token.objects.create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")

        response = self.client.post("/api/auth/logout/")

        self.assertEqual(response.status_code, 204)
        self.assertFalse(Token.objects.filter(user=self.user).exists())
