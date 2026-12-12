# Dependency Risk & Audit Report (`SEC-013`)

Generated on `fix/audit-2` (`2026-11-27`).

## 1. `npm audit` Summary

### Full Workspace (`npm audit --json`)

- **Critical**: `0`
- **High**: `0`
- **Moderate**: `21`
- **Low**: `0`
- **Info**: `0`
- **Total**: `21`

### Production Only (`npm audit --omit=dev --json`)

- **Critical**: `0`
- **High**: `0`
- **Moderate**: `4` (`workbox-webpack-plugin` / `workbox-build` / `glob` / `minimatch` — build-time PWA bundling, not runtime request handling)
- **Low**: `0`
- **Total**: `4`

### Direct Vulnerable Packages

| Package                               | Location                     | Severity | Root Advisory                                                             | Remediation Available                                                                                                               |
| ------------------------------------- | ---------------------------- | -------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `@opennextjs/cloudflare` (`^1.20.18`) | `apps/web` `devDependencies` | Moderate | Transitive `glob` (`GHSA-3g3m-2fjr-6pw4`)                                 | Build-time Cloudflare adapter; monitor upstream `@opennextjs/cloudflare` patch removing `glob@9-14`.                                |
| `workbox-webpack-plugin` (`^7.4.1`)   | `apps/web` `dependencies`    | Moderate | Transitive `glob` / `minimatch` via `workbox-build`                       | `npm audit fix --force` proposes `workbox-webpack-plugin@7.3.0` (semver-major/downgrade breaking). Runs only at Next.js build time. |
| `jest` (`^30.5.2`)                    | `apps/api` `devDependencies` | Moderate | Transitive `glob` / `minimatch` (`@jest/*`, `babel-jest`, `test-exclude`) | `npm audit fix --force` proposes downgrade to `jest@29.7.0` (semver-major downgrade). Test-only devDependency; no runtime exposure. |

## 2. Pre-Release (`rc` / `alpha` / `beta`) Dependencies

Scan of `package.json`, `apps/api/package.json`, and `apps/web/package.json`:

| Package                | Version        | Location                              | Imported in Code?                                                           | Risk                                                                                                                                                                                                  |
| ---------------------- | -------------- | ------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@prisma/orm-postgres` | `^8.0.0-rc.24` | Root `package.json` `dependencies`    | **No** (`grep -rn "orm-postgres" apps packages prisma` returned no matches) | Pre-release `rc` package in production `dependencies` alongside stable `@prisma/client@^7.10.1` and `@prisma/adapter-pg@^7.10.1`. Unused at runtime, but pulls RC artifacts into production installs. |
| `prisma`               | `^8.0.0-rc.34` | Root `package.json` `devDependencies` | CLI only                                                                    | Pre-release Prisma 8 RC CLI coexists with `@prisma/prisma7@^7.10.1` (which is the pinned `prisma7` binary used for migrations and schema validation).                                                 |

## 3. Upgrade Plan (No Unapproved Major Changes)

Per policy, major-version upgrades or removals of core toolchain packages are not applied without explicit approval:

1. **Remove unused `@prisma/orm-postgres` (`^8.0.0-rc.24`)** from root `package.json` `dependencies` (pending user approval) since `@prisma/client` (`^7.10.1`) + `@prisma/adapter-pg` (`^7.10.1`) handle all PostgreSQL runtime queries.
2. **Replace or remove `prisma` (`^8.0.0-rc.34`)** in root `package.json` `devDependencies` once all scripts standardize on `@prisma/prisma7` (`^7.10.1`) or upon an approved upgrade to stable Prisma 8 GA.
3. **Track `workbox-webpack-plugin` and `@opennextjs/cloudflare`** for upstream releases that bump `glob` / `minimatch` without downgrading major versions. Keep `jest@30.5.2` (dev-only) rather than downgrading to `29.7.0`.
4. **CI Gate**: Continue running `npm audit --omit=dev --audit-level=high` in CI so any `high` or `critical` production vulnerability fails the build immediately.
