# Indexingo — Fresh Rebuild Plan

## Rebuild strategy

- Build on the existing GitHub repository `Grey-zen/Indexing` using the isolated branch `rebuild/fresh-foundation`.
- Keep `main` unchanged until the rebuild is reviewed and accepted.
- Reuse the existing Vercel project `indexingo` and Supabase project `mjijecwltjbyjlgjradt`.
- Preserve all existing Supabase records and migrations. No destructive database reset or table drop is part of this rebuild.
- Use preview deployments for validation; production promotion is a separate, deliberate step.

## Product scope

### Public website
- Premium, responsive product website with accessible light and dark themes.
- Product overview, features, pricing information, public backlink directory, documentation, FAQ, contact, privacy and terms pages.
- Public backlink directory must show only approved, published, non-deleted submissions.

### User workspace
- Supabase Auth sign-up, sign-in, sign-out, password recovery and profile management.
- Submit backlink listing requests with source URL, destination URL, anchor text, category and optional description.
- View submission status, publication status and moderation history.
- Edit eligible submissions, withdraw submissions and view own audit history.
- Technical URL audits, backlink checks, saved audit history and Google Search Console workflows.
- IndexNow submission with per-host validation, quota enforcement and a transparent response history.

### Separate admin area
- Dedicated admin sign-in route and isolated admin layout/navigation.
- Admin authorization must be enforced on the server for every privileged action; hiding links in the UI is not authorization.
- Admin tools: submissions queue, publish/unpublish, approve/reject, soft-delete to bin, restore, permanent delete, user management, platform settings, audit log and billing operations.
- Record who performed each moderation or administrative action and when.

## Backlink submission lifecycle

1. User submits a source URL and target URL.
2. Submission is stored as pending and is never publicly visible by default.
3. Admin reviews the submission and approves or rejects it.
4. Approved entries can be published or unpublished independently.
5. Removing an entry moves it to a soft-delete bin; restore is possible.
6. Permanent deletion is a separate, strongly confirmed operation.
7. Every state transition is written to an append-only audit log.

Public directory query invariant:
`moderation_status = 'approved' AND publication_status = 'published' AND deleted_at IS NULL`.

## Data model direction

Existing application tables discovered in Supabase include:
- `profiles`, `user_sites`
- `audit_runs`, `audit_results`
- `gsc_inspections`, `backlink_monitors`
- `indexnow_submission_batches`
- `contact_inquiries`, `service_catalog`, `faq_items`, `site_settings`

Planned additions, subject to migration review:
- `backlink_submissions`: user-owned submissions, moderation state, publication state and soft-delete metadata.
- `admin_memberships`: explicit administrator identity, role and active status.
- `platform_audit_logs`: append-only records for privileged and sensitive actions.
- `notifications`: user-facing moderation and account notifications.
- Billing tables only after the payment provider, plans and webhook lifecycle are selected.

## Security requirements

- Enable and review RLS for every exposed table.
- User data access is scoped to `auth.uid()`; admin privileges are checked server-side.
- Never trust user-editable `user_metadata` for authorization.
- Keep Supabase service-role/secret keys and OAuth secrets server-only; never prefix them with `NEXT_PUBLIC_`.
- Validate and normalize URLs server-side; block private, loopback, link-local and otherwise restricted IP destinations to prevent SSRF.
- Apply rate limits, payload limits, CSRF/state validation where applicable, and safe redirect handling.
- Admin actions require authorization, input validation and audit logging.
- Permanent deletion requires an explicit confirmation flow and must not be exposed as an ordinary user action.
- Do not claim that IndexNow or any third-party API guarantees search-engine indexing.

## Delivery phases

1. **Foundation:** isolate rebuild branch, establish app structure, design tokens, shared layouts, route boundaries, typed Supabase clients and environment validation.
2. **Authentication:** user auth, profile bootstrap, protected user workspace and dedicated admin sign-in/authorization.
3. **Backlink directory:** submissions, moderation workflow, public listing, recycle bin and audit trail.
4. **SEO tools:** URL audits, backlink monitoring, saved history, Google Search Console and IndexNow.
5. **Operations:** user management, settings, notifications, billing integration and reporting.
6. **Hardening:** RLS review, Supabase advisors, abuse controls, accessibility, responsive QA, build and preview deployment checks.
7. **Release:** review preview, backup and migration verification, then explicitly approve production promotion.

## Current environment notes

- GitHub default branch: `main`; rebuild branch: `rebuild/fresh-foundation`.
- Vercel project: `indexingo`; production domain: `https://indexingo.vercel.app`.
- Supabase project ref: `mjijecwltjbyjlgjradt`; region: `ap-northeast-1`.
- Existing database currently reports healthy status and contains application data.
- Existing environment variables include Supabase public client configuration, Google OAuth configuration, session/cron secrets, admin email configuration and GTM. Secret values must not be copied into source control or chat.

## Non-goals for the first foundation commit

- Do not reset or replace the production database.
- Do not overwrite the production branch.
- Do not claim live indexing guarantees.
- Do not add a payment provider or charge users before plan and provider decisions are confirmed.
