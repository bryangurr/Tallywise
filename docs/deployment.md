# Production deployment

Pushes to `main` deploy both production targets:

- The existing `tallywise` Cloudflare Pages project builds the invitation site through its GitHub integration.
- `.github/workflows/deploy-production.yml` applies Supabase migrations and deploys Edge Functions.

## Cloudflare Pages

Use the existing Git-connected `tallywise` Pages project. In **Workers & Pages → tallywise → Settings → Builds & deployments**, configure:

| Setting                          | Value                                             |
| -------------------------------- | ------------------------------------------------- |
| Git repository                   | `bryangurr/Tallywise`                             |
| Production branch                | `main`                                            |
| Automatic production deployments | Enabled                                           |
| Root directory                   | Repository root (leave blank)                     |
| Build command                    | `npm ci --legacy-peer-deps && npm run build:join` |
| Build output directory           | `apps/join/dist`                                  |

In **Settings → Environment variables**, add these build variables for the production environment:

| Variable                  | Value                                         |
| ------------------------- | --------------------------------------------- |
| `SKIP_DEPENDENCY_INSTALL` | `1`                                           |
| `VITE_SUPABASE_URL`       | Supabase project URL                          |
| `VITE_SUPABASE_ANON_KEY`  | Supabase publishable key (`sb_publishable_…`) |

`SKIP_DEPENDENCY_INSTALL=1` prevents Pages from running its own dependency install before the build command. The build command installs the workspace dependencies with the required npm peer-dependency setting. Cloudflare's default Node.js 22 build image satisfies this repository's Node.js requirement.

Optional production build variables are `VITE_IOS_APP_URL`, `VITE_ANDROID_APP_URL`, `VITE_IOS_TEAM_ID`, and `VITE_ANDROID_SHA256_CERT_FINGERPRINT`. Only set real production values. These Vite variables are embedded in the public site and must not contain secrets.

The Cloudflare Git integration handles the Pages deployment. The GitHub Actions workflow does not use `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_PAGES_PROJECT_NAME`, or `CLOUDFLARE_API_TOKEN`; remove those unused repository settings and revoke the unused API token after confirming the Git integration deploys successfully.

## Supabase

The GitHub Actions job applies unapplied files in `supabase/migrations/` and deploys the Edge Functions configured in `supabase/config.toml` after each push to `main`. It can also be started manually from the Actions tab on `main`.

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
