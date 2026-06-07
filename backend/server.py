"""Loja Infantil - Backend API (FastAPI + MongoDB)."""
from fastapi import FastAPI, APIRouter, HTTPException, Depends, status, Header
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Annotated
import uuid
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

JWT_SECRET = os.environ.get("JWT_SECRET", "loja-infantil-dev-secret-change-me")
JWT_ALGO = "HS256"
JWT_EXPIRE_MINUTES = 60 * 24 * 7  # 7 days

app = FastAPI(title="Loja Infantil API")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)


# -------------------- MODELS --------------------
class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserPublic(BaseModel):
    id: str
    email: str
    name: str
    role: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic

class Product(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    category: str  # Bebê, Menina, Menino, Calçados, Acessórios
    code: str
    size: Optional[str] = None
    color: Optional[str] = None
    stock: int = 0
    min_stock: int = 5
    photo: Optional[str] = None  # base64 data url
    cost_price: float
    margin: float  # percent
    sale_price: float
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ProductCreate(BaseModel):
    name: str
    category: str
    code: str
    size: Optional[str] = None
    color: Optional[str] = None
    stock: int = 0
    min_stock: int = 5
    photo: Optional[str] = None
    cost_price: float
    margin: float

class Customer(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    phone: Optional[str] = None
    whatsapp: Optional[str] = None
    address: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class CustomerCreate(BaseModel):
    name: str
    phone: Optional[str] = None
    whatsapp: Optional[str] = None
    address: Optional[str] = None

class SaleItem(BaseModel):
    product_id: str
    name: str
    quantity: int
    unit_price: float
    subtotal: float

class Sale(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    items: List[SaleItem]
    customer_id: Optional[str] = None
    customer_name: Optional[str] = None
    subtotal: float
    discount: float = 0
    total: float
    profit: float = 0
    payment_method: str = "dinheiro"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class SaleCreate(BaseModel):
    items: List[SaleItem]
    customer_id: Optional[str] = None
    customer_name: Optional[str] = None
    discount: float = 0
    payment_method: str = "dinheiro"

class StockMovement(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    product_id: str
    product_name: str
    type: str  # "in" or "out"
    quantity: int
    reason: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class StockMovementCreate(BaseModel):
    product_id: str
    type: str
    quantity: int
    reason: str

class FinancialEntry(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    type: str  # "receivable" | "payable" | "expense" | "income"
    description: str
    amount: float
    due_date: Optional[str] = None
    paid: bool = False
    category: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class FinancialEntryCreate(BaseModel):
    type: str
    description: str
    amount: float
    due_date: Optional[str] = None
    paid: bool = False
    category: Optional[str] = None


# -------------------- HELPERS --------------------
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()

def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False

def make_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "iat": int(datetime.now(timezone.utc).timestamp()),
        "exp": int((datetime.now(timezone.utc) + timedelta(minutes=JWT_EXPIRE_MINUTES)).timestamp()),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)

async def get_current_user(authorization: Annotated[Optional[str], Header()] = None) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Não autenticado")
    token = authorization.split(" ", 1)[1]
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
        user_id = payload.get("sub")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Token inválido")
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=401, detail="Usuário não encontrado")
    return user

def calc_sale_price(cost: float, margin: float) -> float:
    return round(cost + (cost * margin / 100), 2)


# -------------------- AUTH ROUTES --------------------
@api.post("/auth/register", response_model=TokenResponse)
async def register(payload: UserCreate):
    existing = await db.users.find_one({"email": payload.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Email já cadastrado")
    user_id = str(uuid.uuid4())
    user_count = await db.users.count_documents({})
    role = "admin" if user_count == 0 else "user"
    user_doc = {
        "id": user_id,
        "email": payload.email.lower(),
        "name": payload.name,
        "password_hash": hash_password(payload.password),
        "role": role,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(user_doc)
    token = make_token(user_id)
    return TokenResponse(
        access_token=token,
        user=UserPublic(id=user_id, email=payload.email.lower(), name=payload.name, role=role),
    )

@api.post("/auth/login", response_model=TokenResponse)
async def login(payload: UserLogin):
    user = await db.users.find_one({"email": payload.email.lower()})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Credenciais inválidas")
    token = make_token(user["id"])
    return TokenResponse(
        access_token=token,
        user=UserPublic(id=user["id"], email=user["email"], name=user["name"], role=user.get("role", "user")),
    )

@api.get("/auth/me", response_model=UserPublic)
async def me(current: dict = Depends(get_current_user)):
    return UserPublic(id=current["id"], email=current["email"], name=current["name"], role=current.get("role", "user"))


# -------------------- PRODUCTS --------------------
@api.get("/products", response_model=List[Product])
async def list_products(category: Optional[str] = None, current=Depends(get_current_user)):
    q = {}
    if category and category != "Todos":
        q["category"] = category
    items = await db.products.find(q, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return [Product(**i) for i in items]

@api.post("/products", response_model=Product)
async def create_product(payload: ProductCreate, current=Depends(get_current_user)):
    sale_price = calc_sale_price(payload.cost_price, payload.margin)
    product = Product(**payload.model_dump(), sale_price=sale_price)
    doc = product.model_dump()
    await db.products.insert_one(doc)
    # initial stock movement
    if product.stock > 0:
        mv = StockMovement(product_id=product.id, product_name=product.name, type="in", quantity=product.stock, reason="Cadastro inicial")
        await db.stock_movements.insert_one(mv.model_dump())
    return product

@api.put("/products/{product_id}", response_model=Product)
async def update_product(product_id: str, payload: ProductCreate, current=Depends(get_current_user)):
    sale_price = calc_sale_price(payload.cost_price, payload.margin)
    update = payload.model_dump()
    update["sale_price"] = sale_price
    res = await db.products.update_one({"id": product_id}, {"$set": update})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Produto não encontrado")
    doc = await db.products.find_one({"id": product_id}, {"_id": 0})
    return Product(**doc)

@api.delete("/products/{product_id}")
async def delete_product(product_id: str, current=Depends(get_current_user)):
    await db.products.delete_one({"id": product_id})
    return {"ok": True}

@api.get("/products/low-stock", response_model=List[Product])
async def low_stock(current=Depends(get_current_user)):
    items = await db.products.find({"$expr": {"$lte": ["$stock", "$min_stock"]}}, {"_id": 0}).to_list(1000)
    return [Product(**i) for i in items]


# -------------------- CUSTOMERS --------------------
@api.get("/customers", response_model=List[Customer])
async def list_customers(current=Depends(get_current_user)):
    items = await db.customers.find({}, {"_id": 0}).sort("name", 1).to_list(1000)
    return [Customer(**i) for i in items]

@api.post("/customers", response_model=Customer)
async def create_customer(payload: CustomerCreate, current=Depends(get_current_user)):
    c = Customer(**payload.model_dump())
    await db.customers.insert_one(c.model_dump())
    return c

@api.put("/customers/{customer_id}", response_model=Customer)
async def update_customer(customer_id: str, payload: CustomerCreate, current=Depends(get_current_user)):
    res = await db.customers.update_one({"id": customer_id}, {"$set": payload.model_dump()})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Cliente não encontrado")
    doc = await db.customers.find_one({"id": customer_id}, {"_id": 0})
    return Customer(**doc)

@api.delete("/customers/{customer_id}")
async def delete_customer(customer_id: str, current=Depends(get_current_user)):
    await db.customers.delete_one({"id": customer_id})
    return {"ok": True}

@api.get("/customers/{customer_id}/sales", response_model=List[Sale])
async def customer_sales(customer_id: str, current=Depends(get_current_user)):
    items = await db.sales.find({"customer_id": customer_id}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return [Sale(**i) for i in items]


# -------------------- SALES --------------------
@api.post("/sales", response_model=Sale)
async def create_sale(payload: SaleCreate, current=Depends(get_current_user)):
    if not payload.items:
        raise HTTPException(status_code=400, detail="Carrinho vazio")
    subtotal = 0.0
    profit = 0.0
    # Validate stock and compute totals
    for item in payload.items:
        prod = await db.products.find_one({"id": item.product_id}, {"_id": 0})
        if not prod:
            raise HTTPException(status_code=404, detail=f"Produto não encontrado: {item.name}")
        if prod["stock"] < item.quantity:
            raise HTTPException(status_code=400, detail=f"Estoque insuficiente para {prod['name']}")
        subtotal += item.subtotal
        profit += (item.unit_price - prod["cost_price"]) * item.quantity
    total = max(0.0, subtotal - payload.discount)
    # Adjust profit by discount (subtract from profit)
    profit_after = profit - payload.discount
    sale = Sale(
        items=payload.items,
        customer_id=payload.customer_id,
        customer_name=payload.customer_name,
        subtotal=round(subtotal, 2),
        discount=round(payload.discount, 2),
        total=round(total, 2),
        profit=round(profit_after, 2),
        payment_method=payload.payment_method,
    )
    await db.sales.insert_one(sale.model_dump())
    # Decrement stock + log movements
    for item in payload.items:
        await db.products.update_one({"id": item.product_id}, {"$inc": {"stock": -item.quantity}})
        mv = StockMovement(
            product_id=item.product_id,
            product_name=item.name,
            type="out",
            quantity=item.quantity,
            reason=f"Venda #{sale.id[:8]}",
        )
        await db.stock_movements.insert_one(mv.model_dump())
    return sale

@api.get("/sales", response_model=List[Sale])
async def list_sales(limit: int = 100, current=Depends(get_current_user)):
    items = await db.sales.find({}, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return [Sale(**i) for i in items]

@api.get("/sales/{sale_id}", response_model=Sale)
async def get_sale(sale_id: str, current=Depends(get_current_user)):
    doc = await db.sales.find_one({"id": sale_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Venda não encontrada")
    return Sale(**doc)


# -------------------- STOCK --------------------
@api.post("/stock/movements", response_model=StockMovement)
async def create_stock_movement(payload: StockMovementCreate, current=Depends(get_current_user)):
    prod = await db.products.find_one({"id": payload.product_id}, {"_id": 0})
    if not prod:
        raise HTTPException(status_code=404, detail="Produto não encontrado")
    delta = payload.quantity if payload.type == "in" else -payload.quantity
    if prod["stock"] + delta < 0:
        raise HTTPException(status_code=400, detail="Estoque ficaria negativo")
    await db.products.update_one({"id": payload.product_id}, {"$inc": {"stock": delta}})
    mv = StockMovement(product_id=payload.product_id, product_name=prod["name"], type=payload.type, quantity=payload.quantity, reason=payload.reason)
    await db.stock_movements.insert_one(mv.model_dump())
    return mv

@api.get("/stock/movements", response_model=List[StockMovement])
async def list_movements(limit: int = 200, current=Depends(get_current_user)):
    items = await db.stock_movements.find({}, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return [StockMovement(**i) for i in items]


# -------------------- DASHBOARD --------------------
@api.get("/dashboard")
async def dashboard(current=Depends(get_current_user)):
    now = datetime.now(timezone.utc)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = today_start - timedelta(days=now.weekday())
    month_start = today_start.replace(day=1)

    async def sum_sales(since: datetime):
        cursor = db.sales.find({"created_at": {"$gte": since.isoformat()}}, {"_id": 0, "total": 1, "profit": 1})
        total = 0.0
        profit = 0.0
        count = 0
        async for s in cursor:
            total += s.get("total", 0)
            profit += s.get("profit", 0)
            count += 1
        return {"total": round(total, 2), "profit": round(profit, 2), "count": count}

    sales_today = await sum_sales(today_start)
    sales_week = await sum_sales(week_start)
    sales_month = await sum_sales(month_start)

    total_products = await db.products.count_documents({})
    low_stock_count = await db.products.count_documents({"$expr": {"$lte": ["$stock", "$min_stock"]}})
    total_customers = await db.customers.count_documents({})

    # Last 7 days chart
    chart_labels = []
    chart_values = []
    for i in range(6, -1, -1):
        day = today_start - timedelta(days=i)
        next_day = day + timedelta(days=1)
        cursor = db.sales.find(
            {"created_at": {"$gte": day.isoformat(), "$lt": next_day.isoformat()}},
            {"_id": 0, "total": 1},
        )
        day_total = 0.0
        async for s in cursor:
            day_total += s.get("total", 0)
        chart_labels.append(day.strftime("%d/%m"))
        chart_values.append(round(day_total, 2))

    return {
        "sales_today": sales_today,
        "sales_week": sales_week,
        "sales_month": sales_month,
        "total_products": total_products,
        "low_stock_count": low_stock_count,
        "total_customers": total_customers,
        "chart": {"labels": chart_labels, "values": chart_values},
    }


# -------------------- REPORTS --------------------
@api.get("/reports/top-products")
async def top_products(current=Depends(get_current_user)):
    pipeline = [
        {"$unwind": "$items"},
        {"$group": {"_id": "$items.product_id", "name": {"$first": "$items.name"}, "quantity": {"$sum": "$items.quantity"}, "revenue": {"$sum": "$items.subtotal"}}},
        {"$sort": {"quantity": -1}},
        {"$limit": 10},
    ]
    res = await db.sales.aggregate(pipeline).to_list(10)
    return [{"product_id": r["_id"], "name": r["name"], "quantity": r["quantity"], "revenue": round(r["revenue"], 2)} for r in res]

@api.get("/reports/sales-by-category")
async def sales_by_category(current=Depends(get_current_user)):
    # Need to look up product category
    pipeline = [
        {"$unwind": "$items"},
        {"$lookup": {"from": "products", "localField": "items.product_id", "foreignField": "id", "as": "prod"}},
        {"$unwind": "$prod"},
        {"$group": {"_id": "$prod.category", "revenue": {"$sum": "$items.subtotal"}, "quantity": {"$sum": "$items.quantity"}}},
    ]
    res = await db.sales.aggregate(pipeline).to_list(20)
    return [{"category": r["_id"], "revenue": round(r["revenue"], 2), "quantity": r["quantity"]} for r in res]


# -------------------- FINANCIAL --------------------
@api.get("/financial", response_model=List[FinancialEntry])
async def list_financial(current=Depends(get_current_user)):
    items = await db.financial.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return [FinancialEntry(**i) for i in items]

@api.post("/financial", response_model=FinancialEntry)
async def create_financial(payload: FinancialEntryCreate, current=Depends(get_current_user)):
    entry = FinancialEntry(**payload.model_dump())
    await db.financial.insert_one(entry.model_dump())
    return entry

@api.delete("/financial/{entry_id}")
async def delete_financial(entry_id: str, current=Depends(get_current_user)):
    await db.financial.delete_one({"id": entry_id})
    return {"ok": True}

@api.put("/financial/{entry_id}/toggle", response_model=FinancialEntry)
async def toggle_paid(entry_id: str, current=Depends(get_current_user)):
    doc = await db.financial.find_one({"id": entry_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Lançamento não encontrado")
    await db.financial.update_one({"id": entry_id}, {"$set": {"paid": not doc.get("paid", False)}})
    doc["paid"] = not doc.get("paid", False)
    return FinancialEntry(**doc)


# -------------------- SEED --------------------
@api.post("/seed")
async def seed_data():
    """Populate sample data. Safe to call multiple times - skips if data exists."""
    if await db.products.count_documents({}) > 0:
        return {"seeded": False, "reason": "already seeded"}

    samples = [
        {"name": "Body Manga Curta Rosa", "category": "Bebê", "code": "BB001", "size": "RN", "color": "Rosa", "stock": 25, "min_stock": 5, "cost_price": 12.0, "margin": 100},
        {"name": "Macacão Urso", "category": "Bebê", "code": "BB002", "size": "P", "color": "Bege", "stock": 18, "min_stock": 5, "cost_price": 25.0, "margin": 120},
        {"name": "Vestido Floral", "category": "Menina", "code": "MN001", "size": "4", "color": "Rosa", "stock": 12, "min_stock": 5, "cost_price": 30.0, "margin": 150},
        {"name": "Conjunto Princesa", "category": "Menina", "code": "MN002", "size": "6", "color": "Lilás", "stock": 8, "min_stock": 5, "cost_price": 35.0, "margin": 130},
        {"name": "Camiseta Dinossauro", "category": "Menino", "code": "MO001", "size": "4", "color": "Azul", "stock": 20, "min_stock": 5, "cost_price": 20.0, "margin": 100},
        {"name": "Bermuda Jeans", "category": "Menino", "code": "MO002", "size": "6", "color": "Azul", "stock": 3, "min_stock": 5, "cost_price": 28.0, "margin": 120},
        {"name": "Tênis Infantil Estrela", "category": "Calçados", "code": "CA001", "size": "26", "color": "Branco", "stock": 10, "min_stock": 3, "cost_price": 45.0, "margin": 100},
        {"name": "Sandália Princesa", "category": "Calçados", "code": "CA002", "size": "24", "color": "Rosa", "stock": 6, "min_stock": 3, "cost_price": 38.0, "margin": 110},
        {"name": "Tiara Laço", "category": "Acessórios", "code": "AC001", "size": "Único", "color": "Vermelho", "stock": 30, "min_stock": 10, "cost_price": 5.0, "margin": 200},
        {"name": "Meia Kit 3 Pares", "category": "Acessórios", "code": "AC002", "size": "P", "color": "Sortido", "stock": 40, "min_stock": 10, "cost_price": 8.0, "margin": 150},
    ]
    for s in samples:
        s["sale_price"] = calc_sale_price(s["cost_price"], s["margin"])
        p = Product(**s)
        await db.products.insert_one(p.model_dump())

    customers = [
        {"name": "Maria Silva", "phone": "(11) 91234-5678", "whatsapp": "5511912345678", "address": "Rua das Flores, 100"},
        {"name": "Ana Pereira", "phone": "(11) 99876-5432", "whatsapp": "5511998765432", "address": "Av. Brasil, 250"},
        {"name": "Carla Souza", "phone": "(11) 95555-1111", "whatsapp": "5511955551111", "address": "Rua Verde, 45"},
    ]
    for c in customers:
        cust = Customer(**c)
        await db.customers.insert_one(cust.model_dump())

    return {"seeded": True, "products": len(samples), "customers": len(customers)}


@api.get("/")
async def root():
    return {"message": "Loja Infantil API", "status": "ok"}


app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def on_startup():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.products.create_index("id", unique=True)
    await db.customers.create_index("id", unique=True)
    await db.sales.create_index("id", unique=True)
    # Auto-seed
    if await db.products.count_documents({}) == 0:
        logger.info("Auto-seeding sample data...")
        from fastapi import Request
        try:
            samples = [
                {"name": "Body Manga Curta Rosa", "category": "Bebê", "code": "BB001", "size": "RN", "color": "Rosa", "stock": 25, "min_stock": 5, "cost_price": 12.0, "margin": 100},
                {"name": "Macacão Urso", "category": "Bebê", "code": "BB002", "size": "P", "color": "Bege", "stock": 18, "min_stock": 5, "cost_price": 25.0, "margin": 120},
                {"name": "Vestido Floral", "category": "Menina", "code": "MN001", "size": "4", "color": "Rosa", "stock": 12, "min_stock": 5, "cost_price": 30.0, "margin": 150},
                {"name": "Conjunto Princesa", "category": "Menina", "code": "MN002", "size": "6", "color": "Lilás", "stock": 8, "min_stock": 5, "cost_price": 35.0, "margin": 130},
                {"name": "Camiseta Dinossauro", "category": "Menino", "code": "MO001", "size": "4", "color": "Azul", "stock": 20, "min_stock": 5, "cost_price": 20.0, "margin": 100},
                {"name": "Bermuda Jeans", "category": "Menino", "code": "MO002", "size": "6", "color": "Azul", "stock": 3, "min_stock": 5, "cost_price": 28.0, "margin": 120},
                {"name": "Tênis Infantil Estrela", "category": "Calçados", "code": "CA001", "size": "26", "color": "Branco", "stock": 10, "min_stock": 3, "cost_price": 45.0, "margin": 100},
                {"name": "Sandália Princesa", "category": "Calçados", "code": "CA002", "size": "24", "color": "Rosa", "stock": 6, "min_stock": 3, "cost_price": 38.0, "margin": 110},
                {"name": "Tiara Laço", "category": "Acessórios", "code": "AC001", "size": "Único", "color": "Vermelho", "stock": 30, "min_stock": 10, "cost_price": 5.0, "margin": 200},
                {"name": "Meia Kit 3 Pares", "category": "Acessórios", "code": "AC002", "size": "P", "color": "Sortido", "stock": 40, "min_stock": 10, "cost_price": 8.0, "margin": 150},
            ]
            for s in samples:
                s["sale_price"] = calc_sale_price(s["cost_price"], s["margin"])
                p = Product(**s)
                await db.products.insert_one(p.model_dump())
            customers = [
                {"name": "Maria Silva", "phone": "(11) 91234-5678", "whatsapp": "5511912345678", "address": "Rua das Flores, 100"},
                {"name": "Ana Pereira", "phone": "(11) 99876-5432", "whatsapp": "5511998765432", "address": "Av. Brasil, 250"},
                {"name": "Carla Souza", "phone": "(11) 95555-1111", "whatsapp": "5511955551111", "address": "Rua Verde, 45"},
            ]
            for c in customers:
                cust = Customer(**c)
                await db.customers.insert_one(cust.model_dump())
            logger.info("Auto-seed complete")
        except Exception as e:
            logger.warning(f"Auto-seed failed: {e}")


@app.on_event("shutdown")
async def shutdown():
    client.close()
