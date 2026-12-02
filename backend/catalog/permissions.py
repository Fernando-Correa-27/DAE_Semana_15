from rest_framework.permissions import SAFE_METHODS, BasePermission


class CatalogPermission(BasePermission):
    """The catalog is public to read and staff-only to change.

    Anonymous writes receive 401 (the client is not identified); an identified
    customer who is not staff receives 403. The server is the only authority:
    hiding the buttons in React is a convenience, not the control.
    """

    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_staff
        )
