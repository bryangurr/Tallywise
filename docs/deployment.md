# Production deployment

Pushes to `main` deploy both production targets:

- The existing `tallywise` Cloudflare Pages project builds the invitation site through its GitHub integration.
- `.github/workflows/deploy-production.yml` applies Supabase migrations and deploys Edge Functions.

## Cloudflare Pages

Use the existing Git-connected `tallywise` Pages project. In **Workers & Pages → tallywise → Settings → Builds & deployments**, configure:

| Setting                          | Value                         |
| -------------------------------- | ----------------------------- |
| Git repository                   | `bryangurr/Tallywise`         |
| Production branch                | `main`                        |
| Automatic production deployments | Enabled                       |
| Root directory                   | Repository root (leave blank) |
| Build command                    | `npm run build:join`          |
| Build output directory           | `apps/join/dist`              |

In **Settings → Environment variables**, add these build variables for the production environment:

| Variable                 | Value                                         |
| ------------------------ | --------------------------------------------- |
| `VITE_SUPABASE_URL`      | Supabase project URL                          |
| `VITE_SUPABASE_ANON_KEY` | Supabase publishable key (`sb_publishable_…`) |

Keep the existing build command and dependency installation. Cloudflare's default Node.js 22 build image satisfies this repository's Node.js requirement.

Optional production build variables are `VITE_IOS_APP_URL`, `VITE_ANDROID_APP_URL`, `VITE_IOS_TEAM_ID`, and `VITE_ANDROID_SHA256_CERT_FINGERPRINT`. Only set real production values. These Vite variables are embedded in the public site and must not contain secrets.

The Cloudflare Git integration handles the Pages deployment. GitHub Actions no longer uses the repository variables `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_PAGES_PROJECT_NAME`, `VITE_SUPABASE_URL`, or `VITE_SUPABASE_ANON_KEY`, nor the `CLOUDFLARE_API_TOKEN` secret. Remove those unused GitHub settings and revoke the Cloudflare API token. Keep the `VITE_` variables in Cloudflare Pages.

## Supabase

The GitHub Actions job applies unapplied files in `supabase/migrations/` and deploys the Edge Functions configured in `supabase/config.toml` after each push to `main`. It can also be started manually from the Actions tab on `main`.

GitHub's runner cannot reach this project's IPv6-only direct database address. The migration step uses the project's IPv4 session pooler at `aws-0-us-west-2.pooler.supabase.com:5432`, as recorded by the linked Supabase project, and percent-encodes the database password before connecting. If Supabase changes the pooler address, update it from the project's **Connect → Session pooler** dialog.

Add this Actions **repository variable**:

| Variable              | Value                                                            |
| --------------------- | ---------------------------------------------------------------- |
| `SUPABASE_PROJECT_ID` | `tawzgksangcegvonmmjl` (the linked Tallywise production project) |

Add these Actions **repository secrets**:

| Secret                  | Value                                                                                                                                    |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `SUPABASE_ACCESS_TOKEN` | A personal access token scoped to this project, with Project Settings, API Keys, and API Key Secrets Read plus Edge Functions Read-write |
| `SUPABASE_DB_PASSWORD`  | The database password for that project                                                                                                   |

Review each database migration before merging it to `main`; successful migrations and function deployments affect the production project.

### Hosted email-code sign-in acceptance

Before release, a human operator must verify both email delivery criteria in the hosted Supabase project and its SMTP provider:

- Set Supabase Auth's email OTP send frequency to **60 seconds per destination address** (`auth.email.max_frequency`) to match the app's resend cooldown. Apply this in the hosted project's Auth rate-limit settings. The `max_frequency = "60s"` value in `supabase/config.toml` applies to local Supabase only; hosted project settings are configured separately and are not changed by this repository.
- Confirm that the hosted Auth SMTP sender is configured and verified, and that the sender and provider have enough delivery capacity for expected product volume. Provider throttles or quotas may be stricter than Auth's per-address cooldown.

Record acceptance of both checks during deployment. Repository configuration is not evidence that the hosted Auth setting or sender capacity has been applied or verified; those states require human confirmation in the hosted services.
