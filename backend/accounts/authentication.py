from rest_framework.authentication import TokenAuthentication as DRFTokenAuthentication


class TokenAuthentication(DRFTokenAuthentication):
    """Authentication adapter isolated for the week 15 migration to JWT.

    Views and settings only know this class, so replacing the scheme later
    means changing this module and the client interceptor, not every view.
    """

    keyword = "Token"
