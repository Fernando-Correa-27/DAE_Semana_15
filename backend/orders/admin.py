from django.contrib import admin
from django.db.models import Count

from .models import Order, OrderItem


class OrderItemInline(admin.TabularInline):
    """Order lines shown as one block inside the order form."""

    model = OrderItem
    extra = 0
    fields = ("product", "quantity", "unit_price", "line_total")
    readonly_fields = ("line_total",)
    autocomplete_fields = ("product",)

    @admin.display(description="Subtotal")
    def line_total(self, obj):
        if not obj or not obj.pk:
            return "-"
        return f"S/ {obj.line_total:.2f}"


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "created_at", "status", "total", "items_count")
    list_filter = ("status", "created_at")
    search_fields = ("user__username", "user__email", "id")
    readonly_fields = ("created_at", "total")
    date_hierarchy = "created_at"
    list_select_related = ("user",)
    inlines = (OrderItemInline,)

    def get_queryset(self, request):
        queryset = super().get_queryset(request)
        return queryset.annotate(items_count=Count("items"))

    @admin.display(description="Líneas", ordering="items_count")
    def items_count(self, obj):
        return obj.items_count


@admin.register(OrderItem)
class OrderItemAdmin(admin.ModelAdmin):
    list_display = ("id", "order", "product", "quantity", "unit_price", "line_total")
    list_filter = ("order__status", "product__category")
    search_fields = ("order__id", "product__name", "order__user__username")
    list_select_related = ("order", "product")

    @admin.display(description="Subtotal")
    def line_total(self, obj):
        return f"S/ {obj.line_total:.2f}"
