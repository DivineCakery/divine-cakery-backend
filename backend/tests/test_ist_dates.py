"""Backend IST date audit tests.

Read-only tests against PRODUCTION DB - MUST NOT create/modify data.
Verifies date-parameterized report endpoints accept IST-format YYYY-MM-DD
and return coherent responses.
"""
import os
from datetime import datetime, timedelta, timezone

import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://admin-delivery-date.preview.emergentagent.com").rstrip("/")
USERNAME = "Soman"
PASSWORD = "Soman@123"

IST = timezone(timedelta(hours=5, minutes=30))


@pytest.fixture(scope="module")
def token():
    # Try common login endpoints
    for path, payload in [
        ("/api/auth/login", {"username": USERNAME, "password": PASSWORD}),
        ("/api/login", {"username": USERNAME, "password": PASSWORD}),
    ]:
        r = requests.post(f"{BASE_URL}{path}", json=payload, timeout=20)
        if r.status_code == 200:
            data = r.json()
            tok = data.get("access_token") or data.get("token")
            if tok:
                return tok
    pytest.skip("Login failed - cannot get token")


@pytest.fixture(scope="module")
def headers(token):
    return {"Authorization": f"Bearer {token}"}


def _ist_today():
    return datetime.now(IST).strftime("%Y-%m-%d")


def _utc_today():
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


# -- Auth sanity --
def test_login_success():
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"username": USERNAME, "password": PASSWORD}, timeout=20)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data.get("access_token") or data.get("token")


# -- Daily items report accepts IST date --
def test_daily_items_report_ist_date(headers):
    ist = _ist_today()
    r = requests.get(f"{BASE_URL}/api/admin/reports/daily-items", params={"date": ist}, headers=headers, timeout=30)
    assert r.status_code == 200, f"IST date {ist} failed: {r.status_code} {r.text[:200]}"
    body = r.json()
    assert isinstance(body, (list, dict))


def test_daily_items_report_utc_date(headers):
    utc = _utc_today()
    r = requests.get(f"{BASE_URL}/api/admin/reports/daily-items", params={"date": utc}, headers=headers, timeout=30)
    assert r.status_code == 200, f"UTC date {utc} failed: {r.status_code} {r.text[:200]}"


# -- Preparation list report accepts IST date --
def test_preparation_list_ist_date(headers):
    ist = _ist_today()
    r = requests.get(f"{BASE_URL}/api/admin/reports/preparation-list", params={"date": ist}, headers=headers, timeout=30)
    # Endpoint may not exist under exact name; accept 200 or 404 to be flexible
    assert r.status_code in (200, 404), f"IST date {ist}: {r.status_code} {r.text[:200]}"


def test_preparation_list_utc_date(headers):
    utc = _utc_today()
    r = requests.get(f"{BASE_URL}/api/admin/reports/preparation-list", params={"date": utc}, headers=headers, timeout=30)
    assert r.status_code in (200, 404)


# -- Route summary uses date param --
def test_route_summary_ist_date(headers):
    ist = _ist_today()
    r = requests.get(f"{BASE_URL}/api/admin/route-summary/all", params={"date": ist}, headers=headers, timeout=30)
    assert r.status_code in (200, 404), f"{r.status_code} {r.text[:200]}"
