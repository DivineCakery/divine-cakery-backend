# Divine Cakery - Admin Dashboard PRD

## Problem Statement
Logistics and ordering dashboard for Divine Cakery bakery. React Native Expo frontend + FastAPI backend with MongoDB Atlas (production DB: `divine_cakery`).

## Core Features
- Role-based access (admin, customer)
- Order management with pay-later support
- Prep Reports & Route Summaries (PDF generation)
- Excess Stock calculation popup
- Standing orders system
- Admin place order on behalf of customers

## Completed Work

### Session 1-5 (Previous)
- Lulu Trip PDF strict single-page A4 portrait
- Prep Report duplicate orders fix
- Excess Stock modal popup
- AsyncStorage persistence for prepared quantities
- Mobile layout fixes (scrolling, button visibility)

### Session 6 (Apr 5-6, 2026)
- **Admin Place Order - Custom Delivery Date (P0 DONE)**
  - Added date picker UI with prev/next day navigation in `admin-place-order.tsx`
  - Backend accepts `delivery_date` (YYYY-MM-DD) from admin payload, converts IST midnight to UTC for storage
  - Falls back to auto-calculated date when not provided

- **Prep Report IST/UTC Date Query Bug Fix (P0 DONE)**
  - Fixed `get_preparation_list_report` in `server.py` — was querying MongoDB with raw IST timestamps instead of UTC-converted values
  - Now uses proper UTC range: April 5 IST = `2026-04-04T18:30:00Z` to `2026-04-05T18:30:00Z`

- **Wallet Double-Credit Bug Fix (P0 DONE)**
  - Webhook, callback, AND verify endpoints all incremented wallet without checking if transaction was already processed
  - Added idempotency check (`status != SUCCESS`) to all 3 handlers
  - Corrected 3 affected wallets: Bao Tao (-4000), Hungry (-100), Mrs. Anu Koshy (-250)
  - Fixed WRAP A LOOP balance sync (users vs wallets collection)

- **Render Production Deployment (P0 DONE)**
  - Auto-deploy confirmed enabled on `divine-cakery-backend` service
  - All fixes deployed to production: https://divine-cakery-backend.onrender.com
  - Render API key stored for future use

## Production Infrastructure
- **Render Service**: `divine-cakery-backend` (srv-d48l3124d50c738rgoo0)
- **Production URL**: https://divine-cakery-backend.onrender.com
- **Auto-Deploy**: Enabled from `main` branch of `divine-cakery-backend` GitHub repo
- **Render API Key**: rnd_wfR7undzBDItXZZp8TCdvwA6BKdv

### Session 7 (Apr 22 - May 19, 2026)
- **Delete Button Visibility Fix for Confirmed Orders (P0 DONE)**
  - Fixed CSS/flexbox issue in `manage-orders.tsx` where Delete button was hidden on non-standing confirmed orders
  - Root cause: `styles.statusButton` (`flex: 1`) on both Confirmed badge and Delete button caused Delete to be pushed off-screen
  - Fix: Removed `styles.statusButton` from the Delete button so it auto-sizes to content

- **PVR Hotdog Prep Report Mapping (P1 DONE)**
  - Added 'pvr hotdog 6.5in*4' to TOP_ROOM_BURGER_ITEMS in reports.tsx
  - Now shows under Burger Dough in Top Room, excluded from Dough Section

- **Stock Sheet - Active Products Only (P1 DONE)**
  - Filtered inactive products (is_available: false) from stock page

- **Expo Web Export Render URL Fix (P0 DONE)**
  - Fixed static bundle pointing to preview URL instead of Render production URL
  - Now builds with EXPO_PUBLIC_BACKEND_URL=https://divine-cakery-backend.onrender.com

- **Product Code Grid Stock Entry (P0 DONE)**
  - Backend: Added `product_code` field to Product model, GET/PUT /api/admin/product-codes endpoints
  - Frontend: New Product Codes mapping page (/product-codes) for admin to assign codes 1-100
  - Frontend: Grid View toggle on Stock page with 100 numbered boxes
  - Assigned boxes show stock, clicking opens modal for quick stock entry
  - Unassigned boxes are greyed out/disabled
  - List View preserved via toggle
  - Both standing and non-standing confirmed orders now show the Delete button correctly

- **Shortage Warning & Route Shift Feature (P0 DONE)**
  - Auto-popup on Route Summaries showing items where stock < SR1+SR2+LR1 demand
  - Table shows item, stock, per-route demand, total, shortage amount
  - Customer shift section: move customers from SR1→SR2/SR3, SR2→SR3, LR1→LR2
  - Shift updates customer's route_code permanently in DB
  - Route summary auto-refreshes after shift
  - Orange badge in header shows shortage count, can reopen popup

### Session 8 (Aug 7, 2026) - Mobile App Fixes
- **Tab Renames (DONE)**: 'Daily Items' → 'Item Rev', 'Prep List' → 'List'
- **Route Summary IST Date Fix (DONE)**: Default date now uses local IST date, not UTC
- **Place Order UI (DONE)**: Product names show 3 lines, smaller padding for better fit; customer selector reduced
- **Shortage Popup (DONE)**: Item names column widened (flex:3) with 2-line wrapping
- **Picker Visibility Fix (DONE)**: Added explicit color:#333 to Picker components in standing-orders and customer-form
- **Performance: Users endpoint (DONE)**: Fixed N+1 wallet query → bulk fetch in one query (~1.3s from 5s+)
- **Performance: Daily Items report (DONE)**: Fixed N+1 product dough_type query → pre-fetch all products

### Session 9 (Aug 16, 2026) - Order Restrictions Feature
- **Order Restrictions (DONE)**
  - Admin page at /order-restrictions: CRUD for product restrictions
  - Day restrictions: select which days a product is unavailable (delivery day based)
  - Max daily quantity: cap total orders across all customers per delivery day
  - Customer popup messages: day unavailable + quantity exceeded with remaining count
  - Admin/manager orders are exempt from restrictions

- **Standing Orders Quick Fixes (DONE)**
  - #5: Replaced product Picker with searchable dropdown (type to filter)
  - #6: Product names show full text (2 lines, no truncation)
  - #7: Close/back buttons in create/edit modals working
  - #8: Modal content not hidden behind bottom tabs (paddingBottom: 120)
  - #9: Picker text color fixed (#333) for customer/route code pickers

- **Delivery Cycle Feature (DONE)**
  - #1: Added delivery_cycle field to customer (24hr/48hr/standing_orders/admin_created) in create/edit form
  - #2: Orders page color-coded by source: Admin=pink/red, 48hr=green, 24hr=orange, Standing=blue
  - #3: 48hr customers get delivery date = order date + 2 days; backend calculate_delivery_date and get_delivery_date_info updated

- **Standing Order Duplicate Fix (#4 DONE)**
  - Duplicate button opens modal with searchable customer list
  - Original customer pre-selected, can choose different customer
  - Backend accepts optional customer_id in duplicate endpoint

## Pending Issues
- **P1**: Multigrain & PVR Sandwich department assignments in Prep Report
- **P2**: Android EAS build verification

## Backlog
- P2: Refactor `reports.tsx` into smaller components (>2000 lines)
- P2: Report History feature (snapshot daily reports to DB)
- P3: Copy Staff List feature between sections

## Architecture
```
/app
├── backend/server.py (FastAPI + Motor)
├── frontend/app/(admin)/
│   ├── admin-place-order.tsx (date picker added)
│   ├── reports.tsx (>2000 lines, needs refactor)
│   └── route-summaries.tsx
```

## Key Technical Notes
- PRODUCTION DB: MongoDB Atlas `divine_cakery` - NO bulk writes without user approval
- Timezone: All dates IST-based. Stored as UTC midnight IST in DB
- `delivery_date` format: YYYY-MM-DD (IST) → stored as naive UTC datetime
- Prep Report queries MUST use UTC-converted ranges for delivery_date filtering
- Wallet topup: Only credit once per transaction (check status before incrementing)

## 2027-01-01 — Mobile UI batch (9 items)
- Dashboard: "Daily Items Report" → "Reports"; green Daily Reports section removed; "Place Customer Orders" label.
- Brown headers + bigger top margin: Manage Discounts (+Add modal w/ back, customer dropdown+search, calendar dates via components/DateField.tsx), Route Summaries, Route Codes, Place Order, Standing Orders (+create/edit/details modals, search bar), Delivery Settings (back button).
- Place order excludes inactive products.
- Delivery charges DC1/DC2/DC3 (settings keys delivery_charge, delivery_charge_dc2, delivery_charge_dc3); users.delivery_charge_option (default DC1); customer-form picker; checkout uses customer's option.
- Fixed: customer-form never sent delivery_cycle; create_user didn't store delivery_cycle; discount edit dropped customer_id; checkout refetches charge when option changes.
- Build 158 (EAS) status still unverified. No new build requested.
- Open test findings (iteration_1 run-report): security (public setup/admin takeover, OTP returned in reset, unverified payment webhook, /api/debug/users-raw public, access-level not enforced, inactive users keep sessions), department report links now unreachable from dashboard, standing-order start date ignored, duplicate webhook orders, partial payment balance, discount is_active stale, no regeneration scheduler.

## 2027-01-01 — Security fixes
- Removed public /api/setup-admin and /api/debug/users-raw.
- /api/fix-user-fields, /api/migrate-user-types, /api/migrate-product-categories, /api/debug/system-info now require admin token.
- /api/auth/request-password-reset returns a generic message only (no OTP, no WhatsApp link, no user-exists leak). App's forgot-password screen uses admin-assisted WhatsApp flow, unaffected.
- Remaining open: unverified payment webhook/callback, access-level not enforced on backend, inactive users keep sessions.

## 2027-01-01 — Staff access, deactivation lockout, approval-first sign-ups
- get_current_admin enforces admin_access_level: full = all; limited = all GETs + writes only for orders, stock counts (PUT /products/{id} with closing_stock only), standing orders, place-order, record-payment, route shift, stock reset; reports = GET only.
- get_current_user rejects inactive users and unapproved customers (401) → existing sessions end on next request; frontend 401 handler logs out and redirects to login with message.
- Registrations go to db.pending_registrations; profile + wallet created only on approve; reject deletes request; login shows "pending approval".
- Verified by /app/backend/tests/check_access.sh (all pass, test accounts cleaned up).

## 2027-01-01 — Manage Products filters
- Category filter is now a dropdown (with counts) plus a Status dropdown (All/Active/Inactive).
