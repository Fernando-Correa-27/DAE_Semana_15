from rest_framework import serializers

from catalog.models import Product

from .models import Order, OrderItem

MAX_QUANTITY_PER_LINE = 50
MAX_TOTAL_UNITS = 100


class OrderItemInputSerializer(serializers.Serializer):
    """A line as the client sends it: only product and quantity.

    ``unit_price`` and ``line_total`` are declared read-only so a manipulated
    value is accepted syntactically but ignored: the server copies the price
    from the database when the order is created.
    """

    product_id = serializers.PrimaryKeyRelatedField(
        queryset=Product.objects.all(),
        source="product",
    )
    quantity = serializers.IntegerField(
        min_value=1,
        max_value=MAX_QUANTITY_PER_LINE,
    )
    unit_price = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        read_only=True,
    )
    line_total = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        read_only=True,
    )


class OrderCreateSerializer(serializers.Serializer):
    items = OrderItemInputSerializer(many=True, allow_empty=False)

    # Mass-assignment guard: even if the client sends these fields, DRF drops
    # them and the service recalculates the total from the database.
    total = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        read_only=True,
    )
    status = serializers.ChoiceField(choices=Order.Status.choices, read_only=True)

    def validate_items(self, items):
        product_ids = [item["product"].pk for item in items]
        if len(product_ids) != len(set(product_ids)):
            raise serializers.ValidationError(
                "Cada producto puede aparecer una sola vez en el pedido."
            )
        if sum(item["quantity"] for item in items) > MAX_TOTAL_UNITS:
            raise serializers.ValidationError(
                f"El pedido no puede superar {MAX_TOTAL_UNITS} unidades en total."
            )
        return items


class OrderItemSerializer(serializers.ModelSerializer):
    product_id = serializers.IntegerField(read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    line_total = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        read_only=True,
    )

    class Meta:
        model = OrderItem
        fields = ["id", "product_id", "product_name", "quantity", "unit_price", "line_total"]
        read_only_fields = fields


class OrderSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    items = OrderItemSerializer(many=True, read_only=True)

    class Meta:
        model = Order
        fields = ["id", "created_at", "status", "status_display", "total", "items"]
        read_only_fields = fields
