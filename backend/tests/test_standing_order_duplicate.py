"""
Tests for POST /api/admin/standing-orders/{id}/duplicate
- backward-compat (no body -> same customer)
- with body {customer_id: X} -> duplicates to another customer
Cleans up all created standing orders + their generated orders after run.
"""
import os
import pytest
import requests
from datetime import datetime, timedelta

BASE_URL = "https://admin-delivery-date.preview.emergentagent.com".rstrip("/")
ADMIN_USER = "Soman"
ADMIN_PASS = "Soman@123"

TEST_NOTE_TAG = "TEST_DUP_AUTOMATION_DO_NOT_KEEP"


@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{BASE_URL}/api/auth/login",
                      json={"username": ADMIN_USER, "password": ADMIN_PASS},
                      timeout=30)
    assert r.status_code == 200, f"Login failed: {r.status_code} {r.text}"
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}",
            "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def customers(headers):
    """Return at least 2 customer users."""
    r = requests.get(f"{BASE_URL}/api/admin/users", headers=headers, timeout=30)
    assert r.status_code == 200, f"users fetch failed: {r.text}"
    users = r.json()
    customer_users = [u for u in users if u.get("role") == "customer" and u.get("is_approved", True)]
    assert len(customer_users) >= 2, f"Need >=2 customers, got {len(customer_users)}"
    return customer_users


@pytest.fixture(scope="module")
def products(headers):
    r = requests.get(f"{BASE_URL}/api/products", headers=headers, timeout=30)
    assert r.status_code == 200
    prods = [p for p in r.json() if p.get("is_available", True)]
    assert len(prods) >= 1
    return prods


@pytest.fixture(scope="module")
def created_ids():
    return {"ids": []}


@pytest.fixture(scope="module", autouse=True)
def cleanup(headers, created_ids):
    yield
    # Cleanup all standing orders created during test run
    for so_id in created_ids["ids"]:
        try:
            requests.delete(f"{BASE_URL}/api/admin/standing-orders/{so_id}",
                            headers=headers, timeout=30)
        except Exception as e:
            print(f"cleanup error for {so_id}: {e}")


def _create_standing_order(headers, customer_id, product):
    payload = {
        "customer_id": customer_id,
        "items": [{
            "product_id": product["id"],
            "product_name": product["name"],
            "quantity": 1,
            "price": float(product.get("price", 1.0)),
        }],
        "recurrence_type": "interval",
        "recurrence_config": {"days": 7},
        "duration_type": "end_date",
        "end_date": (datetime.utcnow() + timedelta(days=2)).isoformat(),
        "notes": TEST_NOTE_TAG,
    }
    r = requests.post(f"{BASE_URL}/api/admin/standing-orders",
                      headers=headers, json=payload, timeout=30)
    assert r.status_code in (200, 201), f"create SO failed: {r.status_code} {r.text}"
    return r.json()


def test_duplicate_without_body_same_customer(headers, customers, products, created_ids):
    original = _create_standing_order(headers, customers[0]["id"], products[0])
    original_id = original["id"]
    created_ids["ids"].append(original_id)

    # duplicate with NO body (backward compatible)
    r = requests.post(
        f"{BASE_URL}/api/admin/standing-orders/{original_id}/duplicate",
        headers=headers, timeout=30
    )
    assert r.status_code == 200, f"duplicate no-body failed: {r.status_code} {r.text}"
    data = r.json()
    assert "new_standing_order_id" in data
    new_id = data["new_standing_order_id"]
    created_ids["ids"].append(new_id)

    # verify persisted with same customer
    g = requests.get(f"{BASE_URL}/api/admin/standing-orders/{new_id}",
                     headers=headers, timeout=30)
    assert g.status_code == 200, f"get duplicated SO failed: {g.text}"
    got = g.json()
    assert got["customer_id"] == customers[0]["id"], \
        f"expected same customer_id {customers[0]['id']}, got {got['customer_id']}"
    assert "[Copy]" in (got.get("notes") or ""), "expected [Copy] prefix in notes"


def test_duplicate_with_new_customer_id(headers, customers, products, created_ids):
    original = _create_standing_order(headers, customers[0]["id"], products[0])
    original_id = original["id"]
    created_ids["ids"].append(original_id)

    new_customer = customers[1]
    r = requests.post(
        f"{BASE_URL}/api/admin/standing-orders/{original_id}/duplicate",
        headers=headers, json={"customer_id": new_customer["id"]}, timeout=30
    )
    assert r.status_code == 200, f"duplicate w/ customer_id failed: {r.status_code} {r.text}"
    data = r.json()
    new_id = data["new_standing_order_id"]
    created_ids["ids"].append(new_id)

    g = requests.get(f"{BASE_URL}/api/admin/standing-orders/{new_id}",
                     headers=headers, timeout=30)
    assert g.status_code == 200
    got = g.json()
    assert got["customer_id"] == new_customer["id"], \
        f"expected new customer_id {new_customer['id']}, got {got['customer_id']}"
    expected_name = new_customer.get("business_name") or new_customer.get("username")
    assert got.get("customer_name") == expected_name, \
        f"expected customer_name={expected_name}, got {got.get('customer_name')}"


def test_duplicate_with_invalid_customer_id_returns_404(headers, customers, products, created_ids):
    original = _create_standing_order(headers, customers[0]["id"], products[0])
    original_id = original["id"]
    created_ids["ids"].append(original_id)

    r = requests.post(
        f"{BASE_URL}/api/admin/standing-orders/{original_id}/duplicate",
        headers=headers, json={"customer_id": "non-existent-id-xyz"}, timeout=30
    )
    assert r.status_code == 404, f"expected 404, got {r.status_code}: {r.text}"


def test_duplicate_nonexistent_standing_order_returns_404(headers):
    r = requests.post(
        f"{BASE_URL}/api/admin/standing-orders/non-existent-so-id/duplicate",
        headers=headers, timeout=30
    )
    assert r.status_code == 404
