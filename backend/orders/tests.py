import uuid
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import AccessToken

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
        self.staff = User.objects.create_user(
            username=f"staff_{uuid.uuid4().hex[:8]}",
            password=uuid.uuid4().hex,
            is_staff=True,
        )
        self.category = Category.objects.create(name=f"Cat {uuid.uuid4().hex[:6]}")
        self.product = Product.objects.create(
            category=self.category,
            name="Test product",
            description="For tests",
            price=Decimal("25.50"),
            stock=5,
        )
        self.authenticate(self.user)

    def authenticate(self, user):
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {AccessToken.for_user(user)}"
        )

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

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["status"], "pending")
        self.assertEqual(response.data["status_display"], "Pendiente")
        self.assertEqual(Decimal(response.data["total"]), Decimal("51.00"))
        self.assertEqual(
            Decimal(response.data["items"][0]["unit_price"]), Decimal("25.50")
        )
        self.assertEqual(response.data["items"][0]["quantity"], 2)

        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 3)
        self.assertEqual(Order.objects.get().user, self.user)

    def test_mass_assignment_of_total_unit_price_and_status_is_ignored(self):
        response = self.client.post(
            "/api/orders/",
            {
                "total": "0.01",
                "status": "paid",
                "items": [
                    {
                        "product_id": self.product.pk,
                        "quantity": 2,
                        "unit_price": "0.01",
                        "line_total": "0.02",
                    }
                ],
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        order = Order.objects.get()
        self.assertEqual(order.total, Decimal("51.00"))
        self.assertEqual(order.status, Order.Status.PENDING)
        self.assertEqual(order.items.get().unit_price, Decimal("25.50"))
        self.assertEqual(
            Decimal(response.data["total"]),
            Decimal("51.00"),
        )
        self.assertEqual(response.data["status"], "pending")

    def test_insufficient_stock_returns_conflict_and_changes_nothing(self):
        response = self.client.post(
            "/api/orders/", self.payload(quantity=6), format="json"
        )

        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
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

        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.product.refresh_from_db()
        second.refresh_from_db()
        self.assertEqual(self.product.stock, 5)
        self.assertEqual(second.stock, 1)
        self.assertEqual(Order.objects.count(), 0)

    def test_orders_are_scoped_to_the_authenticated_user(self):
        own_order = Order.objects.create(user=self.user)
        other_order = Order.objects.create(user=self.other)

        response = self.client.get("/api/orders/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = [item["id"] for item in response.data["results"]]
        self.assertIn(own_order.pk, ids)
        self.assertNotIn(other_order.pk, ids)

        detail = self.client.get(f"/api/orders/{other_order.pk}/")
        self.assertEqual(detail.status_code, status.HTTP_404_NOT_FOUND)

    def test_staff_also_sees_only_own_orders(self):
        own_order = Order.objects.create(user=self.staff)
        other_order = Order.objects.create(user=self.user)
        self.authenticate(self.staff)

        response = self.client.get("/api/orders/")

        ids = [item["id"] for item in response.data["results"]]
        self.assertEqual(ids, [own_order.pk])
        self.assertNotIn(other_order.pk, ids)

    def test_orders_require_authentication(self):
        self.client.credentials()

        response = self.client.get("/api/orders/")

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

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

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 5)

    def test_quantity_has_an_upper_bound_per_line(self):
        response = self.client.post(
            "/api/orders/", self.payload(quantity=51), format="json"
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("quantity", response.data["items"][0])

    def test_quantity_has_an_upper_bound_per_order(self):
        second = Product.objects.create(
            category=self.category,
            name="Second product",
            description="For tests",
            price=Decimal("1.00"),
            stock=100,
        )
        response = self.client.post(
            "/api/orders/",
            {
                "items": [
                    {"product_id": self.product.pk, "quantity": 50},
                    {"product_id": second.pk, "quantity": 51},
                ]
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_database_rejects_negative_stock(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Product.objects.filter(pk=self.product.pk).update(stock=-1)
