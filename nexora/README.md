# Nexora Rwandafoam Shop Manager

A mobile-friendly React/Vite PWA for tracking Rwandafoam product prices, sales, income and profit. Data is stored in Supabase and shared between signed-in devices.

## 1. Create Supabase project

1. Create a project at [supabase.com](https://supabase.com/) and keep the database password private.
2. In **SQL Editor**, run the latest contents of `supabase/schema.sql`. If you already set up the database, run the updated file again to add stock and offline-sale support, including the stock and idempotent sale RPCs. It also disables image uploads while keeping previously saved images readable. Existing product and sales data is kept; older direct sale inserts are disabled in favor of the RPC.
3. In **Authentication → Providers → Email**, keep email/password sign-in enabled.
4. In **Authentication → Sign In / Providers** or **Authentication → Settings**, turn off **Allow new users to sign up**. The app intentionally has no public registration form.
5. In **Authentication → Users**, add the shop owner. Add any staff accounts there too; all authenticated users in this single-shop project can access the same shop data.
6. In **Project Settings → API** (or **Data API**), copy the Project URL and the publishable/anon key. Never put the `service_role` key in this frontend.

## 2. Configure and run locally

From the `nexora` project folder:

```powershell
Copy-Item .env.example .env
```

Edit `.env` and set the Supabase Project URL and public client key. You can use either `VITE_SUPABASE_URL` with `VITE_SUPABASE_ANON_KEY`, or `SUPABASE_URL` with `SUPABASE_ANON_KEY` / `SUPABASE_PUBLISHABLE_KEY`. Never use a secret or `service_role` key in the frontend. Then run:

```powershell
npm install
npm run dev
```

Open the local URL printed by Vite and sign in with the owner account. Restart the dev server after changing `.env`.

## 3. Build and deploy

Check a production build:

```powershell
npm run build
npm run preview
```

Deploy the contents of `dist` to Cloudflare Pages or Netlify, using the `nexora` project folder as the build root, `npm run build` as the build command, and `dist` as the output directory. Set the same two `VITE_` variables in the hosting provider's environment settings and redeploy. Use HTTPS for installability and service-worker support.

The PWA updates its cached app shell automatically. After signing in and loading the catalogue once, products and up to 5,000 recent sales are cached on that device. Sales entered offline are stored locally and sync when the app is open and the connection returns. If the device is closed while offline, they sync when the app is next opened online. Product imports, price changes and stock receipts still require an internet connection. If another device sells the last unit while this one is offline, the server rejects the conflicting sale during sync and marks it for attention instead of silently losing it. A rejected pending sale can be retried after resolving the issue or discarded from Sales history; only discard it if you are sure it was not recorded at the shop.

## 4. Feature-by-feature test checklist

Test in this order using a test shop/data set before entering live sales:

1. **Authentication:** sign in with the owner account; confirm the dashboard is hidden while signed out. Test a wrong password and confirm a clear error. Confirm public sign-up is unavailable.
2. **Price-list import:** import a small CSV with columns `category,size,density,variant,buying_price`. Include a row containing `-` and verify it is skipped. Import again with a changed buying price; verify the product updates and its selling price stays unchanged. Test a malformed CSV and verify it reports an error without importing.
3. **Selling prices:** search for a product, save a manual selling price, and reload. Apply a fixed markup to products with no selling price. Apply a percentage to a filtered set and verify the result is rounded to the nearest 100 RWF.
4. **Stock:** after running the latest `supabase/schema.sql`, open **Stock**. Add the opening count for a mattress using **Add stock**. Confirm its on-hand count and low-stock status update.
5. **In-stock gallery:** open **In-stock mattresses**. Verify only mattress products with stock above zero appear, any previously saved images load, and buying/selling prices are correct. Search for a product.
6. **Offline sales:** while online, sign in and open the catalogue once to cache products. In browser DevTools, switch Network to **Offline**, record a sale, and verify it says it is saved on the device and appears as **Waiting to sync** in Sales history. Switch online and keep the app open; verify it syncs once and the queue clears. For two-device stock conflicts, sell available stock on one device while the other is offline; verify the offline sale is marked **Needs attention** on reconnect rather than discarded.
7. **Sale entry:** record a mattress sale; verify the on-hand count decreases and the live income, cost and profit are correct. Try selling more than the available count and verify it is rejected without saving. Record a non-mattress sale and verify it does not change mattress stock. Try invalid/decimal input and a below-cost price.
8. **Historical snapshots:** change the product buying price and selling price after a test sale. Verify the old sale still shows the original buying/sold prices and profit.
9. **Dashboard and deletion:** compare today/week/month/all-time totals with the test sales. Delete a test sale and verify the dashboard/history no longer include it. Deleting a sale does not restore stock automatically.
10. **More than 1,000 products:** import a test list with over 1,000 valid products. Confirm the full catalogue loads, searching finds a product beyond row 1,000, and sale selection includes it.
11. **CSV export:** export sales history and open the downloaded CSV in Excel or another spreadsheet; check totals, labels and timestamps.
12. **PWA and responsive use:** build and deploy over HTTPS. On Android Chrome choose **Install app** / **Add to Home screen**. On desktop Chrome/Edge use the install icon. Sign in on all five devices and verify the same synced data appears.

## Data and access notes

- Each sale stores its product label, sold price and buying price at the time of sale. Reports therefore do not change when current prices change.
- Products and sales are accessible to all authenticated users in this one-shop Supabase project. Disable public sign-ups and only create trusted users.
- Product and sale reads are paginated in 1,000-row requests to avoid Supabase's default response limit.
- The Stock tab tracks mattress categories only; toppers, pillows and Other products are excluded. Low stock means three or fewer units.
- The In-stock mattresses tab is private to signed-in users and shows buying and selling prices. Previously saved product images remain readable from the private bucket, but image uploads are disabled.
- Sales decrease stock atomically. Deleting a sale does not automatically add the units back; use **Add stock** if correcting inventory.
- Offline queues are device-local until synchronization. Do not clear the browser's site data while pending sales are waiting to sync.
- Printable receipts are not included in this first version.
