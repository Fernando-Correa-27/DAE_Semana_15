from decimal import Decimal

from django.db import transaction
from django.db.models import F
from rest_framework.exceptions import ValidationError

from catalog.models import Product

from .exceptions import InsufficientStock
from .models import Order, OrderItem


@transaction.atomic
def create_order(*, user, items):
    """Create an order and its lines from server-side product data.

    The product is locked and its stock is decremented with a conditional
    update. The condition is what protects a database such as SQLite, where
    ``SELECT ... FOR UPDATE`` is accepted but does not lock rows; PostgreSQL
    also gets the explicit row lock.
    """
    order = Order.objects.create(user=user)
    total = Decimal("0.00")

    for line in items:
        product_id = line["product"].pk
        quantity = line["quantity"]

        try:
            product = Product.objects.select_for_update().get(pk=product_id)
        except Product.DoesNotExist as exc:
            raise ValidationError(
                {"items": f"El producto {product_id} ya no está disponible."}
            ) from exc

        if product.stock < quantity:
            raise InsufficientStock(
                detail={
                    "detail": (
                        f"No hay existencias suficientes de «{product.name}». "
                        f"Disponibles: {product.stock}."
                    ),
                    "product_id": product.pk,
                    "available": product.stock,
                }
            )

        updated = Product.objects.filter(
            pk=product.pk,
            stock__gte=quantity,
        ).update(stock=F("stock") - quantity)
        if updated != 1:
            raise InsufficientStock(
                detail={
                    "detail": (
                        f"No hay existencias suficientes de «{product.name}» "
                        "en este momento."
                    ),
                    "product_id": product.pk,
                    "available": product.stock,
                }
            )

        OrderItem.objects.create(
            order=order,
            product=product,
            quantity=quantity,
            unit_price=product.price,
        )
        total += product.price * quantity

    order.total = total
    order.save(update_fields=["total"])
    return order
