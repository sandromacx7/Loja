"""Loja Infantil backend test suite (pytest)."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://kids-store-admin.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

# Shared state for cross-test ordering
state = {}


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def auth(session):
    """Register or login admin user, return headers."""
    email = "admin@lojainfantil.com"
    password = "admin123"
    name = "Admin Loja"
    r = session.post(f"{API}/auth/register", json={"email": email, "password": password, "name": name})
    if r.status_code == 400:
        r = session.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, f"auth failed: {r.status_code} {r.text}"
    token = r.json()["access_token"]
    state["user"] = r.json()["user"]
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


# ---------------- HEALTH ----------------
def test_health(session):
    r = session.get(f"{API}/")
    assert r.status_code == 200
    assert r.json().get("status") == "ok"


# ---------------- AUTH ----------------
class TestAuth:
    def test_me_requires_auth(self, session):
        r = session.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_me_with_token(self, session, auth):
        r = session.get(f"{API}/auth/me", headers=auth)
        assert r.status_code == 200
        data = r.json()
        assert data["email"] == "admin@lojainfantil.com"
        assert "id" in data and "role" in data

    def test_login_invalid(self, session):
        r = session.post(f"{API}/auth/login", json={"email": "admin@lojainfantil.com", "password": "wrong"})
        assert r.status_code == 401

    def test_duplicate_register(self, session):
        r = session.post(f"{API}/auth/register", json={
            "email": "admin@lojainfantil.com", "password": "admin123", "name": "Admin"
        })
        assert r.status_code == 400

    def test_bcrypt_hashing(self, session):
        # Register a new user to verify bcrypt by re-logging in
        email = f"test_{uuid.uuid4().hex[:8]}@test.com"
        r = session.post(f"{API}/auth/register", json={"email": email, "password": "pass123", "name": "T"})
        assert r.status_code == 200
        r2 = session.post(f"{API}/auth/login", json={"email": email, "password": "pass123"})
        assert r2.status_code == 200


# ---------------- AUTH GUARDS ----------------
@pytest.mark.parametrize("path", [
    "/products", "/customers", "/sales", "/dashboard",
    "/products/low-stock", "/reports/top-products", "/reports/sales-by-category",
    "/financial", "/stock/movements",
])
def test_protected_endpoints_require_auth(session, path):
    r = session.get(f"{API}{path}")
    assert r.status_code == 401, f"{path} returned {r.status_code}"


# ---------------- PRODUCTS ----------------
class TestProducts:
    def test_list_products_seeded(self, session, auth):
        r = session.get(f"{API}/products", headers=auth)
        assert r.status_code == 200
        items = r.json()
        assert isinstance(items, list)
        assert len(items) >= 10, f"expected seeded >=10, got {len(items)}"
        state["seed_products"] = items

    def test_price_formula_seed_check(self):
        # cost=12, margin=100 -> 24 ; cost=30, margin=150 -> 75
        prods = {p["code"]: p for p in state.get("seed_products", [])}
        if "BB001" in prods:
            assert prods["BB001"]["sale_price"] == 24.0
        if "MN001" in prods:
            assert prods["MN001"]["sale_price"] == 75.0

    def test_create_product_price_formula(self, session, auth):
        payload = {
            "name": "TEST_Camisa", "category": "Menino", "code": f"TST{uuid.uuid4().hex[:5]}",
            "size": "4", "color": "Azul", "stock": 10, "min_stock": 5,
            "cost_price": 20.0, "margin": 100.0,
        }
        r = session.post(f"{API}/products", json=payload, headers=auth)
        assert r.status_code == 200, r.text
        prod = r.json()
        assert prod["sale_price"] == 40.0, f"expected 40, got {prod['sale_price']}"
        state["created_product"] = prod

    def test_create_product_margin_150(self, session, auth):
        payload = {
            "name": "TEST_Vestido", "category": "Menina", "code": f"TST{uuid.uuid4().hex[:5]}",
            "stock": 5, "min_stock": 2, "cost_price": 30.0, "margin": 150.0,
        }
        r = session.post(f"{API}/products", json=payload, headers=auth)
        assert r.status_code == 200
        assert r.json()["sale_price"] == 75.0
        state["created_product_2"] = r.json()

    def test_get_by_category(self, session, auth):
        r = session.get(f"{API}/products?category=Bebê", headers=auth)
        assert r.status_code == 200
        assert all(p["category"] == "Bebê" for p in r.json())

    def test_update_product_recalc(self, session, auth):
        p = state["created_product"]
        payload = {
            "name": p["name"], "category": p["category"], "code": p["code"],
            "stock": p["stock"], "min_stock": p["min_stock"],
            "cost_price": 50.0, "margin": 80.0,
        }
        r = session.put(f"{API}/products/{p['id']}", json=payload, headers=auth)
        assert r.status_code == 200
        assert r.json()["sale_price"] == 90.0  # 50 + 50*0.8

    def test_low_stock(self, session, auth):
        r = session.get(f"{API}/products/low-stock", headers=auth)
        assert r.status_code == 200
        for p in r.json():
            assert p["stock"] <= p["min_stock"]


# ---------------- CUSTOMERS ----------------
class TestCustomers:
    def test_list_customers_seeded(self, session, auth):
        r = session.get(f"{API}/customers", headers=auth)
        assert r.status_code == 200
        assert len(r.json()) >= 3

    def test_create_update_delete_customer(self, session, auth):
        r = session.post(f"{API}/customers", json={
            "name": "TEST_Cliente", "phone": "11999999999", "whatsapp": "5511999999999"
        }, headers=auth)
        assert r.status_code == 200
        cid = r.json()["id"]
        # update
        r2 = session.put(f"{API}/customers/{cid}", json={"name": "TEST_Cliente_Upd"}, headers=auth)
        assert r2.status_code == 200 and r2.json()["name"] == "TEST_Cliente_Upd"
        # delete
        r3 = session.delete(f"{API}/customers/{cid}", headers=auth)
        assert r3.status_code == 200


# ---------------- SALES ----------------
class TestSales:
    def test_create_sale_decrements_stock(self, session, auth):
        prod = state["created_product_2"]  # cost 30, sale 75, stock 5
        before_stock = prod["stock"]
        payload = {
            "items": [{
                "product_id": prod["id"], "name": prod["name"],
                "quantity": 2, "unit_price": prod["sale_price"],
                "subtotal": 2 * prod["sale_price"],
            }],
            "discount": 0,
            "payment_method": "dinheiro",
        }
        r = session.post(f"{API}/sales", json=payload, headers=auth)
        assert r.status_code == 200, r.text
        sale = r.json()
        assert sale["total"] == 2 * prod["sale_price"]
        # profit = (75-30)*2 = 90
        assert sale["profit"] == 90.0
        # verify stock decremented
        r2 = session.get(f"{API}/products?category=Menina", headers=auth)
        after = next(p for p in r2.json() if p["id"] == prod["id"])
        assert after["stock"] == before_stock - 2
        state["sale_id"] = sale["id"]

    def test_sale_logs_movement(self, session, auth):
        r = session.get(f"{API}/stock/movements", headers=auth)
        assert r.status_code == 200
        out_for_sale = [m for m in r.json() if m["type"] == "out" and state["sale_id"][:8] in m["reason"]]
        assert len(out_for_sale) >= 1

    def test_sale_insufficient_stock(self, session, auth):
        prod = state["created_product_2"]
        payload = {
            "items": [{
                "product_id": prod["id"], "name": prod["name"],
                "quantity": 9999, "unit_price": prod["sale_price"],
                "subtotal": 9999 * prod["sale_price"],
            }],
        }
        r = session.post(f"{API}/sales", json=payload, headers=auth)
        assert r.status_code == 400

    def test_empty_cart(self, session, auth):
        r = session.post(f"{API}/sales", json={"items": []}, headers=auth)
        assert r.status_code == 400


# ---------------- STOCK ----------------
class TestStock:
    def test_stock_in_movement(self, session, auth):
        prod = state["created_product"]
        r = session.post(f"{API}/stock/movements", json={
            "product_id": prod["id"], "type": "in", "quantity": 5, "reason": "TEST_reposicao"
        }, headers=auth)
        assert r.status_code == 200

    def test_stock_out_negative_blocked(self, session, auth):
        prod = state["created_product"]
        r = session.post(f"{API}/stock/movements", json={
            "product_id": prod["id"], "type": "out", "quantity": 99999, "reason": "TEST"
        }, headers=auth)
        assert r.status_code == 400


# ---------------- DASHBOARD ----------------
class TestDashboard:
    def test_dashboard_kpis(self, session, auth):
        r = session.get(f"{API}/dashboard", headers=auth)
        assert r.status_code == 200
        d = r.json()
        for k in ["sales_today", "sales_week", "sales_month", "total_products",
                  "low_stock_count", "total_customers", "chart"]:
            assert k in d
        assert len(d["chart"]["labels"]) == 7
        assert len(d["chart"]["values"]) == 7
        assert d["total_products"] >= 10
        assert d["total_customers"] >= 3


# ---------------- REPORTS ----------------
class TestReports:
    def test_top_products(self, session, auth):
        r = session.get(f"{API}/reports/top-products", headers=auth)
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        if data:
            assert "product_id" in data[0] and "quantity" in data[0] and "revenue" in data[0]

    def test_sales_by_category(self, session, auth):
        r = session.get(f"{API}/reports/sales-by-category", headers=auth)
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        if data:
            assert "category" in data[0] and "revenue" in data[0]


# ---------------- FINANCIAL ----------------
class TestFinancial:
    def test_financial_flow(self, session, auth):
        r = session.post(f"{API}/financial", json={
            "type": "payable", "description": "TEST_Aluguel", "amount": 1500.0, "paid": False
        }, headers=auth)
        assert r.status_code == 200
        eid = r.json()["id"]
        # toggle
        r2 = session.put(f"{API}/financial/{eid}/toggle", headers=auth)
        assert r2.status_code == 200
        assert r2.json()["paid"] is True
        # list
        r3 = session.get(f"{API}/financial", headers=auth)
        assert r3.status_code == 200
        assert any(e["id"] == eid for e in r3.json())
        # delete
        r4 = session.delete(f"{API}/financial/{eid}", headers=auth)
        assert r4.status_code == 200


# ---------------- CLEANUP ----------------
def test_zz_cleanup(session, auth):
    """Best-effort cleanup of TEST_ entities."""
    for p in [state.get("created_product"), state.get("created_product_2")]:
        if p:
            session.delete(f"{API}/products/{p['id']}", headers=auth)
