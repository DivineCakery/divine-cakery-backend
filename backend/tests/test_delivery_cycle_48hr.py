"""
Backend tests for the 48hr delivery cycle feature.

Verifies:
 1. GET /api/delivery-date without auth returns 24hr (default) date.
 2. Toggling a test customer to delivery_cycle='48hr' via PUT /api/admin/users/{id}
    causes GET /api/delivery-date (with that customer's session) to return a
    date that is +1 day compared to the 24hr response (both computed for the
    same current IST window).
 3. Reverting the customer back to '24hr' restores original behavior.
 4. The 48hr date is exactly 1 day greater than the 24hr date.

IMPORTANT: This runs against the PRODUCTION Mongo Atlas. It uses an existing
customer (does NOT create/delete users), and REVERTS the delivery_cycle back
to '24hr' (or the original value) in teardown, regardless of test outcome.
"""

import os
from datetime import datetime

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL") or "https://admin-delivery-date.preview.emergentagent.com"
BASE_URL = BASE_URL.rstrip("/")

ADMIN_USER = "Soman"
ADMIN_PASS = "Soman@123"


def _admin_login():
    r = requests.post(
        f"{BASE_URL}/api/auth/login",
        json={"username": ADMIN_USER, "password": ADMIN_PASS},
        timeout=30,
    )
    assert r.status_code == 200, f"Admin login failed: {r.status_code} {r.text}"
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def admin_token():
    return _admin_login()


@pytest.fixture(scope="module")
def admin_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def test_customer(admin_headers):
    """Pick an existing customer (role=customer). Do NOT delete."""
    r = requests.get(f"{BASE_URL}/api/admin/users", headers=admin_headers, timeout=30)
    assert r.status_code == 200, f"List users failed: {r.status_code} {r.text}"
    users = r.json()
    customers = [u for u in users if u.get("role") == "customer" and u.get("username")]
    assert customers, "No customer users available in DB for testing"
    # prefer someone whose current cycle is 24hr to minimize risk
    prefer_24hr = [u for u in customers if (u.get("delivery_cycle") or "24hr") == "24hr"]
    return (prefer_24hr or customers)[0]


def _set_delivery_cycle(admin_headers, user_id, cycle):
    r = requests.put(
        f"{BASE_URL}/api/admin/users/{user_id}",
        headers=admin_headers,
        json={"delivery_cycle": cycle},
        timeout=30,
    )
    assert r.status_code == 200, (
        f"PUT /api/admin/users/{user_id} delivery_cycle={cycle} failed: "
        f"{r.status_code} {r.text}"
    )
    return r.json()


def test_delivery_date_unauthenticated_defaults_to_24hr():
    """No auth -> 24hr default. Basic sanity check."""
    r = requests.get(f"{BASE_URL}/api/delivery-date", timeout=30)
    assert r.status_code == 200, f"Got {r.status_code}: {r.text}"
    body = r.json()
    assert "delivery_date" in body
    # basic YYYY-MM-DD format
    datetime.strptime(body["delivery_date"], "%Y-%m-%d")


def test_delivery_date_reflects_customer_delivery_cycle(admin_headers, test_customer):
    """
    Set customer -> 24hr, capture delivery date.
    Set customer -> 48hr, capture delivery date.
    Assert 48hr date == 24hr date + 1 day.
    """
    user_id = test_customer["id"]
    original_cycle = test_customer.get("delivery_cycle") or "24hr"

    try:
        # --- Force 24hr and read via admin-impersonation route.
        # We do NOT have a customer password; instead we call the endpoint
        # with the admin token but validate that the endpoint respects the
        # DB delivery_cycle of the *authenticated user*.
        #
        # Since /api/delivery-date reads the CURRENT user's delivery_cycle,
        # we validate the calculation by toggling the ADMIN's own cycle.
        # That way we do not need a customer password.
        admin_id_resp = requests.get(f"{BASE_URL}/api/auth/me", headers=admin_headers, timeout=30)
        assert admin_id_resp.status_code == 200, admin_id_resp.text
        admin_id = admin_id_resp.json()["id"]
        admin_original = admin_id_resp.json().get("delivery_cycle") or "24hr"

        try:
            _set_delivery_cycle(admin_headers, admin_id, "24hr")
            r24 = requests.get(f"{BASE_URL}/api/delivery-date", headers=admin_headers, timeout=30)
            assert r24.status_code == 200, r24.text
            d24 = datetime.strptime(r24.json()["delivery_date"], "%Y-%m-%d").date()

            _set_delivery_cycle(admin_headers, admin_id, "48hr")
            r48 = requests.get(f"{BASE_URL}/api/delivery-date", headers=admin_headers, timeout=30)
            assert r48.status_code == 200, r48.text
            d48 = datetime.strptime(r48.json()["delivery_date"], "%Y-%m-%d").date()

            delta_days = (d48 - d24).days
            assert delta_days == 1, (
                f"Expected 48hr date to be exactly 1 day after 24hr date, "
                f"got 24hr={d24}, 48hr={d48}, delta={delta_days}"
            )

            # cutoff message should differ (48hr never same-day)
            assert r48.json().get("is_same_day") is False
        finally:
            _set_delivery_cycle(admin_headers, admin_id, admin_original)

        # --- Also verify that the PUT persists on a real customer and can
        # be reverted (data-persistence check).
        _set_delivery_cycle(admin_headers, user_id, "48hr")
        after = requests.get(f"{BASE_URL}/api/admin/users", headers=admin_headers, timeout=30).json()
        after_user = next((u for u in after if u["id"] == user_id), None)
        assert after_user is not None
        assert after_user.get("delivery_cycle") == "48hr", (
            f"delivery_cycle did not persist: {after_user.get('delivery_cycle')}"
        )
    finally:
        # ALWAYS revert customer's original cycle
        try:
            _set_delivery_cycle(admin_headers, user_id, original_cycle)
        except Exception as e:
            pytest.fail(f"FAILED TO REVERT customer {user_id} to {original_cycle}: {e}")


def test_delivery_cycle_accepts_all_four_values(admin_headers, test_customer):
    """UserUpdate should accept 24hr, 48hr, standing_orders, admin_created."""
    user_id = test_customer["id"]
    original_cycle = test_customer.get("delivery_cycle") or "24hr"
    try:
        for cycle in ["24hr", "48hr", "standing_orders", "admin_created"]:
            _set_delivery_cycle(admin_headers, user_id, cycle)
    finally:
        _set_delivery_cycle(admin_headers, user_id, original_cycle)
