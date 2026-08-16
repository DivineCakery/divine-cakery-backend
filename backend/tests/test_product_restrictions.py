"""Backend tests for Product Restrictions feature.
Tests CRUD endpoints and check endpoint logic including day-of-week and daily capacity.
Cleans up all TEST-created restrictions.
"""
import os
import pytest
import requests
from datetime import datetime, timedelta

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://admin-delivery-date.preview.emergentagent.com").rstrip("/")
ADMIN_USER = "Soman"
ADMIN_PASS = "Soman@123"


@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"username": ADMIN_USER, "password": ADMIN_PASS})
    assert r.status_code == 200, f"Login failed: {r.status_code} {r.text}"
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def sample_product_ids(headers):
    """Get two product IDs (one to use, another for negative)"""
    r = requests.get(f"{BASE_URL}/api/products", headers=headers)
    assert r.status_code == 200, f"products fetch: {r.status_code} {r.text}"
    prods = r.json()
    assert len(prods) >= 2, "Need at least 2 products in DB for tests"
    return [prods[0]["id"], prods[1]["id"]]


@pytest.fixture(scope="module", autouse=True)
def cleanup(headers, sample_product_ids):
    """Cleanup any test restrictions after all tests"""
    yield
    r = requests.get(f"{BASE_URL}/api/admin/product-restrictions", headers=headers)
    if r.status_code == 200:
        for restr in r.json():
            if restr.get("product_id") in sample_product_ids:
                requests.delete(f"{BASE_URL}/api/admin/product-restrictions/{restr['id']}", headers=headers)


# ---------- CRUD Tests ----------

class TestProductRestrictionsCRUD:
    created_ids = []

    def test_get_restrictions_list(self, headers):
        r = requests.get(f"{BASE_URL}/api/admin/product-restrictions", headers=headers)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_create_restriction(self, headers, sample_product_ids):
        # Delete any prior restriction on this product
        r0 = requests.get(f"{BASE_URL}/api/admin/product-restrictions", headers=headers)
        for restr in r0.json():
            if restr["product_id"] == sample_product_ids[0]:
                requests.delete(f"{BASE_URL}/api/admin/product-restrictions/{restr['id']}", headers=headers)

        payload = {
            "product_id": sample_product_ids[0],
            "unavailable_days": [0, 6],  # Sun & Sat
            "max_daily_quantity": 50,
        }
        r = requests.post(f"{BASE_URL}/api/admin/product-restrictions", json=payload, headers=headers)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["product_id"] == sample_product_ids[0]
        assert data["unavailable_days"] == [0, 6]
        assert data["max_daily_quantity"] == 50
        assert "id" in data
        TestProductRestrictionsCRUD.created_ids.append(data["id"])

        # Verify persisted via GET
        r2 = requests.get(f"{BASE_URL}/api/admin/product-restrictions", headers=headers)
        assert any(x["id"] == data["id"] for x in r2.json())

    def test_duplicate_restriction_returns_400(self, headers, sample_product_ids):
        payload = {
            "product_id": sample_product_ids[0],
            "unavailable_days": [1],
            "max_daily_quantity": 10,
        }
        r = requests.post(f"{BASE_URL}/api/admin/product-restrictions", json=payload, headers=headers)
        assert r.status_code == 400, f"Expected 400, got {r.status_code}: {r.text}"

    def test_update_restriction(self, headers):
        assert TestProductRestrictionsCRUD.created_ids
        rid = TestProductRestrictionsCRUD.created_ids[0]
        r = requests.put(
            f"{BASE_URL}/api/admin/product-restrictions/{rid}",
            json={"unavailable_days": [1, 2], "max_daily_quantity": 25},
            headers=headers,
        )
        assert r.status_code == 200, r.text
        # Verify
        r2 = requests.get(f"{BASE_URL}/api/admin/product-restrictions", headers=headers)
        updated = next(x for x in r2.json() if x["id"] == rid)
        assert updated["unavailable_days"] == [1, 2]
        assert updated["max_daily_quantity"] == 25

    def test_delete_restriction(self, headers):
        assert TestProductRestrictionsCRUD.created_ids
        rid = TestProductRestrictionsCRUD.created_ids.pop(0)
        r = requests.delete(f"{BASE_URL}/api/admin/product-restrictions/{rid}", headers=headers)
        assert r.status_code == 200
        # Verify gone
        r2 = requests.get(f"{BASE_URL}/api/admin/product-restrictions", headers=headers)
        assert not any(x["id"] == rid for x in r2.json())

    def test_delete_nonexistent_returns_404(self, headers):
        r = requests.delete(f"{BASE_URL}/api/admin/product-restrictions/nonexistent-id-xyz", headers=headers)
        assert r.status_code == 404


# ---------- Check Endpoint Tests ----------

def _next_dow(target_js_dow):
    """Return YYYY-MM-DD for next date matching given JS DOW (0=Sun..6=Sat)"""
    today = datetime.now()
    # python weekday: 0=Mon .. 6=Sun. JS: 0=Sun..6=Sat
    for i in range(1, 15):
        d = today + timedelta(days=i)
        js_dow = (d.weekday() + 1) % 7
        if js_dow == target_js_dow:
            return d.strftime("%Y-%m-%d")
    return None


class TestProductRestrictionCheck:
    def test_check_no_restriction_returns_allowed(self, headers, sample_product_ids):
        # Ensure no restriction exists on product 1 (second product)
        r0 = requests.get(f"{BASE_URL}/api/admin/product-restrictions", headers=headers)
        for restr in r0.json():
            if restr["product_id"] == sample_product_ids[1]:
                requests.delete(f"{BASE_URL}/api/admin/product-restrictions/{restr['id']}", headers=headers)

        del_date = (datetime.now() + timedelta(days=2)).strftime("%Y-%m-%d")
        r = requests.get(
            f"{BASE_URL}/api/product-restrictions/check",
            params={"product_id": sample_product_ids[1], "quantity": 1, "delivery_date": del_date},
            headers=headers,
        )
        assert r.status_code == 200, r.text
        assert r.json()["allowed"] is True

    def test_check_day_unavailable(self, headers, sample_product_ids):
        # Restrict product on next Wednesday (JS DOW = 3)
        pid = sample_product_ids[0]
        # cleanup prior
        r0 = requests.get(f"{BASE_URL}/api/admin/product-restrictions", headers=headers)
        for restr in r0.json():
            if restr["product_id"] == pid:
                requests.delete(f"{BASE_URL}/api/admin/product-restrictions/{restr['id']}", headers=headers)

        target_dow = 3  # Wednesday
        del_date = _next_dow(target_dow)
        assert del_date

        r = requests.post(
            f"{BASE_URL}/api/admin/product-restrictions",
            json={"product_id": pid, "unavailable_days": [target_dow], "max_daily_quantity": 0},
            headers=headers,
        )
        assert r.status_code == 200

        check = requests.get(
            f"{BASE_URL}/api/product-restrictions/check",
            params={"product_id": pid, "quantity": 1, "delivery_date": del_date},
            headers=headers,
        )
        assert check.status_code == 200, check.text
        data = check.json()
        assert data["allowed"] is False
        assert data["reason"] == "day_unavailable"
        assert data["delivery_day"] == "Wednesday"

        # Check that a non-restricted day works
        other_dow = (target_dow + 1) % 7
        other_date = _next_dow(other_dow)
        check2 = requests.get(
            f"{BASE_URL}/api/product-restrictions/check",
            params={"product_id": pid, "quantity": 1, "delivery_date": other_date},
            headers=headers,
        )
        assert check2.status_code == 200
        assert check2.json()["allowed"] is True

    def test_check_max_capacity_and_partial(self, headers, sample_product_ids):
        pid = sample_product_ids[0]
        # cleanup and create fresh restriction with max quantity but no day restriction
        r0 = requests.get(f"{BASE_URL}/api/admin/product-restrictions", headers=headers)
        for restr in r0.json():
            if restr["product_id"] == pid:
                requests.delete(f"{BASE_URL}/api/admin/product-restrictions/{restr['id']}", headers=headers)

        r = requests.post(
            f"{BASE_URL}/api/admin/product-restrictions",
            json={"product_id": pid, "unavailable_days": [], "max_daily_quantity": 10},
            headers=headers,
        )
        assert r.status_code == 200

        # Use a date well in future to avoid existing orders
        del_date = (datetime.now() + timedelta(days=30)).strftime("%Y-%m-%d")

        # Under capacity => allowed
        r1 = requests.get(
            f"{BASE_URL}/api/product-restrictions/check",
            params={"product_id": pid, "quantity": 5, "delivery_date": del_date},
            headers=headers,
        )
        assert r1.status_code == 200
        assert r1.json()["allowed"] is True

        # Quantity larger than max => partial_capacity
        r2 = requests.get(
            f"{BASE_URL}/api/product-restrictions/check",
            params={"product_id": pid, "quantity": 100, "delivery_date": del_date},
            headers=headers,
        )
        assert r2.status_code == 200
        d = r2.json()
        assert d["allowed"] is False
        assert d["reason"] in ("partial_capacity", "max_capacity")

    def test_check_invalid_date_returns_400(self, headers, sample_product_ids):
        r = requests.get(
            f"{BASE_URL}/api/product-restrictions/check",
            params={"product_id": sample_product_ids[0], "quantity": 1, "delivery_date": "bad-date"},
            headers=headers,
        )
        assert r.status_code == 400
