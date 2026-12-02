import io
import uuid
from decimal import Decimal
from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import AccessToken

from catalog.models import Category, Product
from catalog.serializers import MAX_IMAGE_BYTES, ProductSerializer

User = get_user_model()


class CatalogApiTests(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user(
            username=f"staff_{uuid.uuid4().hex[:8]}",
            password=uuid.uuid4().hex,
            is_staff=True,
        )
        self.technology = Category.objects.create(
            name="Tecnología",
            description="Dispositivos y accesorios.",
        )
        self.home = Category.objects.create(
            name="Hogar",
            description="Objetos para la casa.",
        )
        self.headphones = Product.objects.create(
            category=self.technology,
            name="Auriculares Nova",
            description="Auriculares inalámbricos.",
            price=Decimal("249.90"),
            stock=18,
        )
        self.lamp = Product.objects.create(
            category=self.home,
            name="Lámpara Lumen",
            description="Lámpara de mesa.",
            price=Decimal("89.90"),
            stock=30,
        )

    def authenticate(self, user):
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {AccessToken.for_user(user)}"
        )

    def test_product_list_embeds_the_category(self):
        response = self.client.get(reverse("product-list"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        first = response.data["results"][0]
        self.assertEqual(
            first["category"],
            {
                "id": self.technology.id,
                "name": "Tecnología",
                "description": "Dispositivos y accesorios.",
            },
        )
        self.assertNotIn("category_id", first)

    def test_category_list_is_not_paginated(self):
        response = self.client.get(reverse("category-list"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsInstance(response.data, list)
        self.assertEqual(len(response.data), 2)

    def test_products_can_be_filtered_by_category(self):
        response = self.client.get(reverse("product-list"), {"category": self.home.id})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["name"], "Lámpara Lumen")

    def test_invalid_category_filter_returns_400(self):
        response = self.client.get(reverse("product-list"), {"category": "abc"})

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("category", response.data)

    def test_staff_can_create_a_product_with_category_id(self):
        self.authenticate(self.staff)

        response = self.client.post(
            reverse("product-list"),
            {
                "name": "Teclado Pulse",
                "description": "Teclado compacto.",
                "price": "329.00",
                "stock": 12,
                "category_id": self.technology.id,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["category"]["name"], "Tecnología")
        self.assertTrue(Product.objects.filter(name="Teclado Pulse").exists())

    def test_staff_can_update_a_product(self):
        self.authenticate(self.staff)

        response = self.client.patch(
            reverse("product-detail", args=[self.headphones.id]),
            {"price": "199.90", "category_id": self.home.id},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.headphones.refresh_from_db()
        self.assertEqual(self.headphones.price, Decimal("199.90"))
        self.assertEqual(self.headphones.category, self.home)

    def test_staff_can_delete_a_product(self):
        self.authenticate(self.staff)

        response = self.client.delete(
            reverse("product-detail", args=[self.headphones.id])
        )

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Product.objects.filter(id=self.headphones.id).exists())

    def test_negative_price_is_rejected(self):
        self.authenticate(self.staff)

        response = self.client.post(
            reverse("product-list"),
            {
                "name": "Producto inválido",
                "price": "-1.00",
                "stock": 1,
                "category_id": self.technology.id,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("price", response.data)

    def test_stock_has_an_upper_bound(self):
        self.authenticate(self.staff)

        response = self.client.post(
            reverse("product-list"),
            {
                "name": "Producto enorme",
                "price": "10.00",
                "stock": 10_000_000,
                "category_id": self.technology.id,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("stock", response.data)

    def test_valid_image_is_accepted(self):
        self.authenticate(self.staff)
        buffer = io.BytesIO()
        Image.new("RGB", (10, 10), "white").save(buffer, format="PNG")
        upload = SimpleUploadedFile(
            "product.png",
            buffer.getvalue(),
            content_type="image/png",
        )

        response = self.client.post(
            reverse("product-list"),
            {
                "name": "Producto con imagen",
                "price": "10.00",
                "stock": 3,
                "category_id": self.technology.id,
                "image": upload,
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_image_over_two_megabytes_is_rejected(self):
        serializer = ProductSerializer()
        oversized = SimpleNamespace(size=MAX_IMAGE_BYTES + 1, content_type="image/png")

        with self.assertRaisesMessage(Exception, "2 MB"):
            serializer.validate_image(oversized)

    def test_non_image_content_type_is_rejected(self):
        serializer = ProductSerializer()
        fake = SimpleNamespace(size=1024, content_type="application/pdf")

        with self.assertRaisesMessage(Exception, "JPEG, PNG or WebP"):
            serializer.validate_image(fake)


class CatalogPermissionMatrixTests(APITestCase):
    def setUp(self):
        self.category = Category.objects.create(name=f"Cat {uuid.uuid4().hex[:6]}")
        self.product = Product.objects.create(
            category=self.category,
            name="Product",
            description="",
            price=Decimal("10.00"),
            stock=10,
        )
        self.customer = User.objects.create_user(
            username=f"client_{uuid.uuid4().hex[:8]}",
            password=uuid.uuid4().hex,
        )
        self.staff = User.objects.create_user(
            username=f"staff_{uuid.uuid4().hex[:8]}",
            password=uuid.uuid4().hex,
            is_staff=True,
        )
        self.payload = {
            "name": "New product",
            "price": "12.00",
            "stock": 4,
            "category_id": self.category.id,
        }

    def authenticate(self, user):
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {AccessToken.for_user(user)}"
        )

    def test_catalog_read_is_public(self):
        self.assertEqual(
            self.client.get(reverse("product-list")).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.get(reverse("category-list")).status_code,
            status.HTTP_200_OK,
        )

    def test_anonymous_cannot_create_a_product(self):
        response = self.client.post(reverse("product-list"), self.payload, format="json")

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_customer_cannot_create_a_product(self):
        self.authenticate(self.customer)

        response = self.client.post(reverse("product-list"), self.payload, format="json")

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_staff_can_create_a_product(self):
        self.authenticate(self.staff)

        response = self.client.post(reverse("product-list"), self.payload, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_customer_cannot_modify_or_delete_a_product(self):
        self.authenticate(self.customer)
        detail = reverse("product-detail", args=[self.product.id])

        self.assertEqual(
            self.client.patch(detail, {"price": "1.00"}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.delete(detail).status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_staff_can_modify_and_delete_a_product(self):
        self.authenticate(self.staff)
        detail = reverse("product-detail", args=[self.product.id])

        self.assertEqual(
            self.client.patch(detail, {"price": "1.00"}, format="json").status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.delete(detail).status_code,
            status.HTTP_204_NO_CONTENT,
        )
