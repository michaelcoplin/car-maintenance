# Project: Car Maintenance Tracker

A small private web app for the household's vehicle maintenance: register vehicles, then log
oil changes, tire rotations, tire tread, transmission fluid, rear differential fluid, air and
cabin filters, batteries, wiper blades, brake pads and rotors, and repairs, each with date,
mileage, work completed, price, and uploaded invoices. Planned at
`https://test.ledgeracuity.com/cars/` (not linked from that site, `noindex`).

Detail: `docs/specification.md` (fields, API, data model) and `docs/architecture.md` (stack,
deploy, link to Ledger Acuity). Keep both in sync with behavior changes; this file is the short version.

## Separate from Ledger Acuity, Pool Care and the HOA app

Own repo (`C:\Users\micha\.kiro\car-maintenance-tracker`), own Cognito pool, table, buckets, API,
code. Never commit this project's changes to the other repos, or theirs here. The only coupling is
two fixed strings: bucket `carmaint-site-<account>-us-east-2` and the Ledger Acuity TEST
distribution `EHNSSNX7XCXM6`. The `/cars` CloudFront behaviors live in the Ledger Acuity repo
(`infrastructure/stacks/frontend.py`, parameter `cars_bucket_name`, test only) and must be on
Ledger Acuity `main`, or a later deploy from `main` silently removes `/cars`.

Do not load Ledger Acuity steering (brand/CPA rules, prod safety) for work here.

## Stack

React + Vite + TypeScript (base `/cars/`), private S3 behind the TEST CloudFront distribution,
Cognito (password only, **no MFA** by request, invite-only), API Gateway + one Python 3.12 Lambda,
DynamoDB (single table, RETAIN), private versioned invoices bucket, SES from
`no-reply@ledgeracuity.com`, CDK stack `CarMaintenanceTracker` (us-east-2).

## Rules worth remembering

- Record kinds and their fields live in `backend/function/kinds.py` and are mirrored in
  `frontend/src/lib/kinds.ts`. A backend test fails if they drift. The record form is generated from the list.
- Types are managed in Settings: config item `CONFIG/TYPES` (renamed, retired, custom). Built-in keys never change or get deleted; `types_cfg.py` holds the rules, `lib/typesContext.ts` feeds labels and definitions to the screens. Custom types are generic (common fields plus next due). Each type has a picture id (`icons` in that config, default = its own key, or `clipboard` for custom); ids live in `types_cfg.py` `ICONS` and `frontend/src/lib/icons.ts`, and a test fails if they drift.
- Money is integer cents everywhere (`cost_cents`). Blank price means unknown, not zero.
- Dates are `YYYY-MM-DD` strings; never convert them through a time zone.
- Invoices go base64 through the API, 4 MB max, validated by magic bytes (PDF, PNG, JPEG, WebP).
  The browser shrinks big photos first. Direct-to-S3 uploads would need a CSP change in the Ledger Acuity repo.
- Removing an invoice only adds an S3 delete marker. The Lambda never gets `DeleteObjectVersion`.
- Deleting a vehicle needs `confirm_record_count` to equal its current record count.
- Token key in localStorage is `cars.tokens` (same origin as Pool Care `pool.tokens` and HOA `hoa.tokens`).
- `publish.ps1` ships the frontend only. After a `backend/` change run `cdk deploy CarMaintenanceTracker`.
- `aws-cdk-lib` is pinned `<2.280` to match the installed CDK CLI.
- Never use browser popups; use `ConfirmDialog`.
- AWS: profile `coplin`, region `us-east-2`. Commit only when asked. Remote `origin` is `https://github.com/michaelcoplin/car-maintenance.git`; work is committed and pushed straight to `main`.

## Commands

```powershell
$env:AWS_PROFILE = 'coplin'; $env:CDK_DEPLOY_REGION = 'us-east-2'
cd infrastructure; cdk deploy CarMaintenanceTracker --require-approval never
cd ..; .\scripts\publish.ps1
cd backend; python -m pytest -q
cd ..\frontend; npm run lint; npm test
```
