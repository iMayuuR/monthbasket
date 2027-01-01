# Database and server code

`migrations/` is the database. `functions/app/` is the one function the Android app calls for what must not
happen on a phone: starting or joining a family without an account, keeping a family's API key, AI, and market prices.

Everything can run on your own computer, with Docker and the [Supabase CLI](https://supabase.com/docs/guides/local-development):

```sh
supabase start
supabase functions serve --env-file supabase/tests/stand-ins.env
node --test --test-concurrency=1 supabase/tests/app.test.mjs
```

The tests never call a real AI or price service. `tests/stand-ins.mjs` answers in their place.

## Secrets of the function

| Name | Needed | For |
| --- | --- | --- |
| `PLATFORM_AI_KEY`, `PLATFORM_AI_PROVIDER`, `PLATFORM_AI_MODEL` | no | MonthBasket's own AI for families without a key. It also needs `app_config.platform_ai.enabled`. |
| `PLATFORM_PRICES_KEY` | no | Market prices for families without a key. |

Families' own keys are not secrets of the function. They are encrypted in the database vault.
