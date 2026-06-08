# Loja Infantil - PRD

## Vision
Mobile-first management app for a children's clothing store, in Brazilian Portuguese. Soft pastel theme (pink/blue/yellow/white).

## MVP Features (Implemented)
- **Auth**: Email/Password (JWT + bcrypt). First user is admin.
- **Dashboard**: KPIs (sales today/week/month, profit, products, low stock, customers) + 7-day sales chart.
- **Products**: CRUD with category (Bebê, Menina, Menino, Calçados, Acessórios), code, size, color, photo (camera/galeria), cost, margin %, auto-calc sale price.
- **Customers**: CRUD with name, phone, WhatsApp link, address.
- **Sales (POS)**: Cart, search, qty, discount, customer select, finalize → auto stock deduction + movement log + PDF receipt share.
- **Stock**: Movement history (in/out) + low stock alerts.
- **Reports**: Top products, sales by category (with bars).
- **Financial**: Cash flow entries (receivable/payable/income/expense), toggle paid, balance summary.
- **Sample Data**: Auto-seeded on startup (10 products + 3 customers).

## Stack
- Backend: FastAPI + MongoDB (motor) + JWT + bcrypt
- Frontend: Expo SDK 54 + expo-router + react-native-chart-kit + expo-image-picker + expo-print

## Deferred
- Google OAuth login
- Bluetooth thermal printer (requires native build, not Expo Go)
- Multi-user permissions UI
- Barcode camera scanner (manual code entry works)
