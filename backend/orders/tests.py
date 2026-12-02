import uuid
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from catalog.models import Category, Product

from .models import Order

User = get_user_model()


class OrderApiTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username=f"buyer_{uuid.uuid4().hex[:8]}",
            password=uuid.uuid4().hex,
        )
        self.other = User.objects.create_user(
            username=f"other_{uuid.uuid4().hex[:8]}",
            password=uuid.uuid4().hex,
        )
        self.category = Category.objects.create(name=f"Cat {uuid.uuid4().hex[:6]}")
        self.product = Product.objects.create(
            category=self.category,
            name="Test product",
            description="For tests",
            price=Decimal("25.50"),
            stock=5,
        )
        self.token = Token.objects.create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.token.key}")

    def payload(self, quantity=2, **extra):
        line = {"product_id": self.product.pk, "quantity": quantity}
        line.update(extra)
        return {"items": [line]}

    def test_create_order_uses_server_price_and_decrements_stock(self):
        response = self.client.post(
            "/api/orders/",
            self.payload(unit_price="0.01"),
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["status"], "pending")
        self.assertEqual(response.data["status_display"], "Pendiente")
        self.assertEqual(Decimal(response.data["total"]), Decimal("51.00"))
        self.assertEqual(Decimal(response.data["items"][0]["unit_price"]), Decimal("25.50"))
        self.assertEqual(response.data["items"][0]["quantity"], 2)

        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 3)
        self.assertEqual(Order.objects.get().user, self.user)

    def test_insufficient_stock_returns_conflict_and_changes_nothing(self):
        response = self.client.post("/api/orders/", self.payload(quantity=6), format="json")

        self.assertEqual(response.status_code, 409)
        self.assertIn("Test product", str(response.data["detail"]))
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 5)
        self.assertEqual(Order.objects.count(), 0)

    def test_failed_second_line_rolls_back_the_first(self):
        second = Product.objects.create(
            category=self.category,
            name="Scarce product",
            description="For tests",
            price=Decimal("10.00"),
            stock=1,
        )
        response = self.client.post(
            "/api/orders/",
            {
                "items": [
                    {"product_id": self.product.pk, "quantity": 2},
                    {"product_id": second.pk, "quantity": 2},
                ]
            },
            format="json",
        )

        self.assertEqual(response.status_code, 409)
        self.product.refresh_from_db()
        second.refresh_from_db()
        self.assertEqual(self.product.stock, 5)
        self.assertEqual(second.stock, 1)
        self.assertEqual(Order.objects.count(), 0)

    def test_orders_are_scoped_to_the_authenticated_user(self):
        own_order = Order.objects.create(user=self.user)
        other_order = Order.objects.create(user=self.other)

        response = self.client.get("/api/orders/")

        self.assertEqual(response.status_code, 200)
        ids = [item["id"] for item in response.data["results"]]
        self.assertIn(own_order.pk, ids)
        self.assertNotIn(other_order.pk, ids)

        detail = self.client.get(f"/api/orders/{other_order.pk}/")
        self.assertEqual(detail.status_code, 404)

    def test_orders_require_authentication(self):
        self.client.credentials()

        response = self.client.get("/api/orders/")

        self.assertEqual(response.status_code, 401)

    def test_duplicate_product_lines_are_rejected(self):
        response = self.client.post(
            "/api/orders/",
            {
                "items": [
                    {"product_id": self.product.pk, "quantity": 1},
                    {"product_id": self.product.pk, "quantity": 1},
                ]
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 5)

    def test_database_rejects_negative_stock(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Product.objects.filter(pk=self.product.pk).update(stock=-1)
