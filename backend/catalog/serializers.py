from rest_framework import serializers

from .models import Category, Product

MAX_STOCK = 999_999
MAX_IMAGE_BYTES = 2 * 1024 * 1024
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name", "description"]


class ProductSerializer(serializers.ModelSerializer):
    """Product with its category nested in the same response.

    The listing therefore carries everything the catalog card needs in one
    request. Writes keep using a plain ``category_id`` so the client does not
    have to build a nested object just to move a product between categories.
    """

    category = CategorySerializer(read_only=True)
    category_id = serializers.PrimaryKeyRelatedField(
        queryset=Category.objects.all(),
        source="category",
        write_only=True,
    )

    class Meta:
        model = Product
        fields = [
            "id",
            "name",
            "description",
            "price",
            "stock",
            "image",
            "category",
            "category_id",
        ]

    def validate_price(self, value):
        if value < 0:
            raise serializers.ValidationError("The price cannot be negative.")
        return value

    def validate_stock(self, value):
        if value < 0:
            raise serializers.ValidationError("Stock cannot be negative.")
        if value > MAX_STOCK:
            raise serializers.ValidationError(
                f"Stock cannot exceed {MAX_STOCK} units."
            )
        return value

    def validate_image(self, image):
        if not image:
            return image
        if image.size > MAX_IMAGE_BYTES:
            raise serializers.ValidationError(
                "The image must weigh 2 MB or less."
            )
        content_type = getattr(image, "content_type", "")
        if content_type and content_type not in ALLOWED_IMAGE_TYPES:
            raise serializers.ValidationError(
                "Only JPEG, PNG or WebP images are accepted."
            )
        return image
