from rest_framework.exceptions import APIException


class InsufficientStock(APIException):
    status_code = 409
    default_detail = "No hay existencias suficientes para completar el pedido."
    default_code = "insufficient_stock"
