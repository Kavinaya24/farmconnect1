# FarmConnect — Agricultural Marketplace Platform

A local-first React/Vite, Express and MySQL agricultural marketplace. Farmers manage listings and fulfill orders; buyers browse, save, cart and order; administrators approve listings and manage accounts. This is a development starter, not a production deployment.

## Start on Windows

See `documentation/LOCAL_SETUP_AND_EXECUTION_GUIDE.pdf` for the full guide and troubleshooting. Install Node.js 22 LTS and MySQL Server 8 first. Extract the ZIP and open the FarmConnect folder in VS Code. Use CMD terminals.

From the project root, in terminal 1:

```cmd
cd backend
npm install
copy .env.example .env
notepad .env
```

Edit `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`, `DB_NAME` for your local MySQL. Replace `JWT_SECRET` with a random secret (at least 32 characters). Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Save and close Notepad. Do not share .env.

```cmd
npm run db:init
npm run dev
```

The first command creates the database, tables and development seed accounts. The second starts the API on port 5000. Check http://localhost:5000/api/health for database connectivity. Keep this terminal open.

In terminal 2, from the project root:

```cmd
cd frontend
npm install
copy .env.example .env
npm run dev
```

Open http://localhost:5173. If .env already exists, do not copy over it. Frontend .env contains only `VITE_API_URL=http://localhost:5000/api`.

## Development demo accounts

All three use password `FarmDemo123!` (local development only):

- farmer@farmconnect.test
- buyer@farmconnect.test
- admin@farmconnect.test

`db:init` creates the schema and seeds missing demo accounts, six categories and four approved products. It does not drop tables. Never use demo accounts or run this seed in production. Use a fresh database name if an unrelated database already exists.

## Try the workflow

1. Sign in as buyer; browse Marketplace, add a product to cart, save a wishlist item. Dashboard → Cart → enter delivery address → place COD order.
2. Sign out; sign in as farmer. Dashboard → Orders → accept, dispatch, deliver. Add or edit a listing; new/edited listings require admin approval.
3. Sign in as admin; Dashboard → Products to approve listings, Users to activate/deactivate non-admin accounts.
4. Sign back in as buyer to see order status. Refresh to verify persistence.

## Structure

- `frontend/`: React pages, shared API client, responsive styles and local SVG landscape.
- `backend/`: Express API, JWT login, MySQL pool and initialization script.
- `database/schema.sql`: tables and relationships; initialization runs it automatically.
- `documentation/`: local guide and test checklist.

## API quick reference

Base: `http://localhost:5000/api`. JSON requests. Protected routes require `Authorization: Bearer <token>`.

- GET `/health`, `/categories`, `/products?q=&category=&sort=low`
- POST `/auth/register` (name, email, password, role, district), `/auth/login` (email, password)
- GET `/auth/me`; PUT `/profile` (name, district)
- Farmer: GET `/farmer/products`; POST `/products`; PUT or DELETE `/products/:id` (DELETE archives). Product fields: name, description, category_id, price, stock, unit.
- Buyer: GET or POST `/cart` (POST product_id, quantity); DELETE `/cart/:id` (product ID); GET or POST `/wishlist` (POST product_id); DELETE `/wishlist/:id`.
- GET `/orders` scoped to role; buyer POST `/orders` (address); PATCH `/orders/:id` (status). Farmers advance their own orders; buyers cancel pending orders.
- Admin: GET `/admin/users`, `/admin/products`; PATCH `/admin/users/:id` (active boolean), `/admin/products/:id` (approved boolean).

## Scope and limitations

This is a local development version. It includes role dashboards, listing management, search/category sorting, persistent cart/wishlist, transactional stock checkout, order tracking and admin approvals. It does not yet include image uploads, full analytics charts, pagination, category editing, order status history, automated integration tests or production deployment. Demo products use a decorative placeholder rather than product photos. Add these before treating it as the complete production specification. No real payments are processed. JWT is stored in localStorage for this local demo; review session security, rate limiting, HTTPS and deployment configuration before public use.

## Troubleshooting

- `ECONNREFUSED`: check MySQL service (`sc query MySQL80` in CMD) or API terminal, depending on the port in the error.
- `ER_ACCESS_DENIED_ERROR`: correct credentials in backend/.env; MySQL user needs database creation privileges for initialization.
- `JWT_SECRET`: replace the example with a random string of at least 32 characters.
- `EADDRINUSE`: stop the old process with Ctrl+C; ports 5000 and 5173 must be free.
- Login network error: check `/api/health`, frontend `.env`, and `FRONTEND_URL` in backend `.env`. Restart both servers after changes. Wrong credentials return a separate error.
- `Unknown database`: run `npm run db:init` in backend and check its output.
- npm errors: check Node version and internet connection; do not blindly run `npm audit fix --force`.

## Future deployment

No GitHub or AWS resources are created. Before deployment, replace demo accounts, add rate limiting and secure session handling, configure HTTPS, review dependencies, and verify current AWS costs and eligibility. The local database is not included in the ZIP.
