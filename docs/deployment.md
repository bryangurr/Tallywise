# Production deployment

`.github/workflows/deploy-production.yml` deploys both production targets after every push to `main`. It can also be started manually from the repository's Actions tab.

## Cloudflare Pages

Create a Cloudflare Pages project for the `apps/join` invitation site using **Direct Upload**. Set the project's production branch to `main`. Do not connect Cloudflare's Git integration: Pages Git integration and Wrangler Direct Upload cannot be used together for the same project.

In the GitHub repository, add these Actions repository variables:

| Variable                               | Value                                                        |
| -------------------------------------- | ------------------------------------------------------------ |
| `CLOUDFLARE_ACCOUNT_ID`                | The Cloudflare account ID that owns the Pages project        |
| `CLOUDFLARE_PAGES_PROJECT_NAME`        | The exact Pages project name                                 |
| `VITE_SUPABASE_URL`                    | Supabase project URL used by browser guest sessions          |
| `VITE_SUPABASE_ANON_KEY`               | Supabase publishable/anon key used by browser guest sessions |
| `VITE_IOS_APP_URL`                     | Optional iOS App Store URL                                   |
| `VITE_ANDROID_APP_URL`                 | Optional Google Play URL                                     |
| `VITE_IOS_TEAM_ID`                     | Optional real Apple team ID for associated-domain output     |
| `VITE_ANDROID_SHA256_CERT_FINGERPRINT` | Optional real Android signing certificate fingerprint        |

Add this Actions repository secret:

| Secret                 | Value                                                       |
| ---------------------- | ----------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN` | API token with Cloudflare Pages Edit access for the account |

The build outputs to `apps/join/dist`. Set the Supabase URL and publishable/anon key so the browser can create account-free guest sessions and use the `game-api` Edge Function. The anon key is public by design; never use the service-role key here. Store URLs and app association values are optional; only provide the real production values. These values are embedded in the public static site and must not contain secrets.

## Supabase

The Supabase job applies unapplied files in `supabase/migrations/` and deploys the Edge Functions configured in `supabase/config.toml`.

Add these Actions repository variables:

| Variable              | Value                                                            |
| --------------------- | ---------------------------------------------------------------- |
| `SUPABASE_PROJECT_ID` | `tawzgksangcegvonmmjl` (the linked Tallywise production project) |

Add these Actions repository secrets:

| Secret                  | Value                                                                  |
| ----------------------- | ---------------------------------------------------------------------- |
| `SUPABASE_ACCESS_TOKEN` | A Supabase personal access token with access to the production project |
| `SUPABASE_DB_PASSWORD`  | The database password for that project                                 |

The token and password are consumed only by the Supabase deployment job. Review each database migration before merging it to `main`; successful migrations and function deployments affect the production project.
