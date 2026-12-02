from django.contrib.auth import get_user_model
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    """Public identity of the authenticated user, with no sensitive fields."""

    class Meta:
        model = User
        fields = ["id", "username", "first_name", "last_name", "is_staff"]
        read_only_fields = fields


class LoginSerializer(TokenObtainPairSerializer):
    """Credentials in, access and refresh tokens plus the public identity out.

    The error message is deliberately generic: the same answer is returned for
    an unknown username and for a wrong password, so the endpoint never reveals
    whether an account exists.
    """

    def validate(self, attrs):
        try:
            data = super().validate(attrs)
        except AuthenticationFailed as exc:
            raise AuthenticationFailed("Credenciales inválidas.") from exc

        data["user"] = UserSerializer(self.user).data
        return data


class LoginResponseSerializer(serializers.Serializer):
    access = serializers.CharField()
    refresh = serializers.CharField()
    user = UserSerializer()


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()
