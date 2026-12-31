# MonthBasket

A family's monthly grocery list, in Marathi and English. Pick items from a catalog, tick them off in the shop, and keep every phone in step.

Built with Next.js 14, TypeScript, Tailwind CSS, Supabase and Gemini.

## Run it

```bash
npm install
cp .env.local.example .env.local   # every value is optional
npm run dev
```

## Set up the cloud

1. Run the files in `supabase/migrations` on the Supabase project, in order. Do this before deploying new code.
2. Set the variables from `.env.local.example` in Vercel.

Without Supabase the app still works, and keeps its data on the device.

## Test

```bash
npm run typecheck
npx playwright install chromium    # once
npm test
```

The tests use a stand-in for Supabase and never touch real data. Set `CHROMIUM_PATH` to use a browser you already have.

## Where things are

| Path | What it does |
| --- | --- |
| `app/page.tsx` | The main screen |
| `components/ShopperView.tsx` | The Shopper's screen: to buy, cart and bills |
| `components/RoleScreen.tsx` | Choosing List Maker or Shopper after login |
| `hooks/useRole.ts` | The role remembered on this device |
| `app/api/ai` | AI requests, so the keys stay on the server |
| `lib/server/ai.ts` | Asks Gemini, then FastRouter if Gemini fails |
| `components/GroceryCatalog.tsx` | Choosing items |
| `hooks/useCloudSync.ts` | Merges this device with the cloud |
| `lib/sync-merge.ts` | The merge rules |
| `lib/base-items.ts` | Built-in items |
| `app/api/bill-scan` | Reads a bill photo or PDF with AI |
| `components/billing` | Adding bills, past bills and monthly spending |
| `lib/pricing/price-book.ts` | Starting prices; update these when they get old |
| `app/api/price-check` | Looks up today's prices online with AI |
| `components/PriceUpdateSheet.tsx` | Approving the prices AI found |
| `lib/pricing/market.ts` | Approved online prices, used instead of the starting ones |
| `lib/pricing/bills.ts` | Estimates, prices learned from bills, month totals |
| `lib/pricing/quantity.ts` | Reads quantities such as "500 gm" and "अर्धा" |
| `app/globals.css` | Theme colours for light and dark |
