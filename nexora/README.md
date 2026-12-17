# Nexora Rwandafoam Shop Manager

A mobile-friendly React/Vite PWA for tracking Rwandafoam product prices, sales, income and profit. Data is stored in Supabase and shared between signed-in devices.

## 1. Create Supabase project

1. Create a project at [supabase.com](https://supabase.com/) and keep the database password private.
2. In **SQL Editor**, run the contents of `supabase/schema.sql`. If you already set up the database, run the updated file again to add the stock and image columns, stock functions, private image bucket, and its access policies; its table and policy setup is safe to rerun.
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

The PWA updates its cached app shell automatically. Supabase still requires an internet connection for sign-in and data changes.

## 4. Feature-by-feature test checklist

Test in this order using a test shop/data set before entering live sales:

1. **Authentication:** sign in with the owner account; confirm the dashboard is hidden while signed out. Test a wrong password and confirm a clear error. Confirm public sign-up is unavailable.
2. **Price-list import:** import a small CSV with columns `category,size,density,variant,buying_price`. Include a row containing `-` and verify it is skipped. Import again with a changed buying price; verify the product updates and its selling price stays unchanged. Test a malformed CSV and verify it reports an error without importing.
3. **Selling prices:** search for a product, save a manual selling price, and reload. Apply a fixed markup to products with no selling price. Apply a percentage to a filtered set and verify the result is rounded to the nearest 100 RWF.
4. **Stock:** after running the latest `supabase/schema.sql`, open **Stock**. Add the opening count for a mattress using **Add stock**. Confirm its on-hand count and low-stock status update. Upload a JPG, PNG, or WebP under 5 MB to a mattress.
5. **In-stock gallery:** open **In-stock mattresses**. Verify only mattress products with stock above zero appear, their uploaded images load, and buying/selling prices are correct. Search for a product and replace its image from **Stock**.
6. **Sale entry:** record a mattress sale; verify the on-hand count decreases and the live income, cost and profit are correct. Try selling more than the available count and verify it is rejected without saving. Record a non-mattress sale and verify it does not change mattress stock. Try invalid/decimal input and a below-cost price.
7. **Historical snapshots:** change the product buying price and selling price after a test sale. Verify the old sale still shows the original buying/sold prices and profit.
8. **Dashboard and deletion:** compare today/week/month/all-time totals with the test sales. Delete a test sale and verify the dashboard/history no longer include it. Deleting a sale does not restore stock automatically.
9. **More than 1,000 products:** import a test list with over 1,000 valid products. Confirm the full catalogue loads, searching finds a product beyond row 1,000, and sale selection includes it.
10. **CSV export:** export sales history and open the downloaded CSV in Excel or another spreadsheet; check totals, labels and timestamps.
11. **PWA and responsive use:** build and deploy over HTTPS. On Android Chrome choose **Install app** / **Add to Home screen**. On desktop Chrome/Edge use the install icon. Sign in on both devices and verify the same data appears.

## Data and access notes

- Each sale stores its product label, sold price and buying price at the time of sale. Reports therefore do not change when current prices change.
- Products and sales are accessible to all authenticated users in this one-shop Supabase project. Disable public sign-ups and only create trusted users.
- Product and sale reads are paginated in 1,000-row requests to avoid Supabase's default response limit.
- The Stock tab tracks mattress categories only; toppers, pillows and Other products are excluded. Low stock means three or fewer units.
- The In-stock mattresses tab is private to signed-in users and shows buying and selling prices; product images are stored in the private `product-images` bucket.
- Sales decrease stock atomically. Deleting a sale does not automatically add the units back; use **Add stock** if correcting inventory.
- Printable receipts are not included in this first version.
