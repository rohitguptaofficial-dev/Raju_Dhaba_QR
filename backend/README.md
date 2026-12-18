# Raju Dhaba Backend

## Setup
1. `cd backend`
2. `npm install`
3. Copy `.env.example` to `.env` and set values
4. `npm run dev` (or `npm start`)

## Environment
- `PORT` - server port (default 5000)
- `MONGO_URI` - MongoDB connection string (required)
- `JWT_SECRET` - JWT signing secret (required)
- `JWT_EXPIRES_IN` - token expiry (default `1d`)
- `WHATSAPP_NUMBER` - digits-only WhatsApp number for order links
- `CLIENT_ORIGIN` - comma-separated allowed CORS origins (`*` if unset)

## API (base: `/api`)
- `POST /admin/login` - admin login
- `GET /admin/dashboard` - dashboard stats (auth)
- `GET /menu` - list menu items
- `GET /menu/:id` - get menu item
- `POST /menu` - create menu item (auth)
- `PUT /menu/:id` - update menu item (auth)
- `DELETE /menu/:id` - delete menu item (auth)
- `GET /tables` - list tables
- `POST /tables` - create table + QR (auth)
- `PUT /tables/:id` - update table (auth)
- `DELETE /tables/:id` - delete table (auth)
- `POST /orders` - create order (public; validates table & menu items)
- `GET /orders` - list orders (auth, supports `?status=&tableNumber=`)
- `GET /orders/:id` - get order (auth)
- `PUT /orders/:id/status` - update status (auth)

## Notes
- Admin-protected routes require `Authorization: Bearer <token>`.
- Order creation validates table exists/active and computes totals from DB menu prices.
- Centralized error handling returns `{ success: false, message }` on errors.
