# Car Maintenance Tracker - Architecture

Status: the code is built and tested locally and `cdk synth` succeeds. Nothing below is deployed yet.

## Stack

| Layer | Technology |
|---|---|
| Frontend | React + Vite + TypeScript, built with base path `/cars/` |
| Hosting | S3 (private) behind a `/cars*` path behavior on the Ledger Acuity TEST CloudFront distribution (no distribution of its own). See "Hosting options". |
| Auth | Amazon Cognito (own user pool), password only, no MFA |
| API | API Gateway (REST, regional) + Cognito authorizer |
| Backend | AWS Lambda (Python 3.12), one function for `/api/cars` and `/api/users` |
| Database | DynamoDB, on-demand, single table, point-in-time recovery, deletion-protected |
| File storage | Private S3 documents bucket for invoices, versioned, served by presigned GET links |
| Email | Amazon SES (sender in "Hosting options") |
| IaC | AWS CDK (Python), one stack: `CarMaintenanceTracker` (us-east-2) |

This is a separate project. It has its own repo (`car-maintenance-tracker`), its
own git history, Cognito pool, table, buckets, API, and code. It shares no code
with Ledger Acuity, Pool Care, or the HOA app. Commits for this project go only
in this repo, and nothing from other projects is committed here.

## Hosting options

The request is to host this the way Pool Care and the HOA app are hosted on
`test.ledgeracuity.com`, with no ties to the Ledger Acuity site itself. Those two
statements pull against each other, because `test.ledgeracuity.com` is answered
by one CloudFront distribution that belongs to the Ledger Acuity project, and a
second distribution cannot answer for the same hostname. The options:

### Option A: path behavior on the Ledger Acuity TEST distribution (assumed)

Same as Pool Care and the HOA app. The app is served at
`https://test.ledgeracuity.com/cars/`.

- The `/cars` and `/cars/*` behaviors, and the site's response-headers/CSP for
  them, are defined in the Ledger Acuity repo
  (`infrastructure/stacks/frontend.py`, a new `cars_bucket_name` parameter,
  test only), next to `pool_bucket_name` and `hoa_bucket_name`. That one change
  must be merged to Ledger Acuity `main`, or a later deploy from `main` silently
  removes `/cars`.
- The two projects share exactly two fixed plain-text strings and no
  cross-stack references: the bucket name `carmaint-site-<account>-us-east-2`
  and the distribution ID `EHNSSNX7XCXM6`.
- The ties that remain are infrastructure only: the hostname, the distribution's
  lifetime, and the CSP definition. There is no shared Cognito pool, table, API,
  or code, and no page on the Ledger Acuity site links to the app.
- Cost: nothing extra. Any CSP additions (for example S3 in `connect-src` for
  direct uploads) require a Ledger Acuity change and redeploy.

### Option B: its own CloudFront distribution and hostname

Zero dependency on the Ledger Acuity distribution. It needs a hostname the app
fully controls: either a new domain (about $12 a year plus a Route 53 hosted
zone at $0.50 a month) or a subdomain such as `cars.ledgeracuity.com`. The
subdomain still touches the Ledger Acuity Route 53 zone and the domain's
certificate arrangement, so it only removes the CloudFront coupling. This option
needs its own ACM certificate in us-east-1, its own response-headers policy and
CSP in this repo, and `base: '/'` instead of `/cars/`.

### Option C: raw CloudFront URL, no custom domain

The app's own distribution at `https://dxxxx.cloudfront.net`. No ties at all, no
cost, and the least pleasant address to type or bookmark on a phone.

Recommendation: Option A if "no ties" means "no shared code, data, or login,"
which is how Pool Care and the HOA app work today. Option B if the app must keep
working when the Ledger Acuity test environment is rebuilt or removed. This
document is written for Option A. Moving to B later means changing the hosting
section of the CDK stack and the Vite base path, and nothing else.

### Email sender

The Pool Care and HOA apps send from `no-reply@ledgeracuity.com`, an SES
identity in this AWS account. Reusing it keeps this app working with no setup,
but ties the sender to the Ledger Acuity brand domain. If that is unwanted, a
separate SES identity on another domain is required, with its own DKIM and DNS records. SES production access is
already granted for this account in us-east-2, so no sandbox step applies.
Assumed: reuse `no-reply@ledgeracuity.com`, as the other two apps do.

## AWS resources (account 911167932357, region us-east-2)

Created by the `CarMaintenanceTracker` CDK stack:

- **Cognito User Pool** with password only (`Mfa.OFF`), email as the sign-in
  alias, 12-character minimum password, invite-only
  (`self_sign_up_enabled=False`), retained and deletion-protected. One app
  client (`WebClient`, `USER_PASSWORD_AUTH`, no client secret, 1-hour access and
  ID tokens, 30-day refresh token). Same settings as Pool Care.
- **DynamoDB table** with on-demand billing, `pk`/`sk`, point-in-time recovery,
  deletion protection, AWS-managed encryption, `RemovalPolicy.RETAIN`.
- **Site S3 bucket** (`carmaint-site-<account>-us-east-2`): private, blocks all
  public access, SSL only, readable only by the fixed CloudFront distribution
  via a bucket policy conditioned on `AWS:SourceArn`. `RemovalPolicy.DESTROY`
  because it holds only rebuildable static files.
- **Documents S3 bucket** (`carmaint-documents-<account>-us-east-2`): private,
  versioned, SSL only, block public access, S3-managed encryption, noncurrent
  versions expire after 180 days. `RemovalPolicy.RETAIN`, since it holds the
  owner's invoices. The Lambda gets `s3:GetObject`, `s3:PutObject`, and
  `s3:GetObjectVersion`, and never `s3:DeleteObjectVersion`, so a removal can
  only add a delete marker. It also gets `s3:DeleteObject` on the
  `invoices/` prefix for that purpose.
- **Lambda function**: Python 3.12, one handler for both routes, 512 MB (base64
  decoding of files up to 4 MB), 30 second timeout, explicit `LogGroup` with 90
  days of retention. Granted: read and write on the table; the documents bucket
  permissions above; `cognito-idp:ListUsers`, `AdminCreateUser`,
  `AdminDeleteUser`, and `AdminSetUserPassword` scoped to this pool's ARN only;
  `ses:SendEmail` pinned by a `ses:FromAddress` condition to the sender.
- **API Gateway** (REST, regional): stage `prod`, throttled 10 requests per
  second with burst 20, CORS allowing only the configured site origin and
  `http://localhost:5173`, Cognito authorizer on every method, CORS headers
  added to the 401 and 403 gateway responses so the browser can detect an
  expired session. It does not touch the account-wide API Gateway CloudWatch
  logging role (`cloud_watch_role=False`), which another project owns. Payload
  limit is 10 MB, which is why invoices go through at 4 MB or less (base64 adds
  about a third, and Lambda's synchronous request limit is 6 MB).
- **Lambda code** is `backend/function` (tests excluded). No Lambda layer: nothing beyond boto3 is needed.
- **Tags** on every resource: `Project=car-maintenance-tracker`.

Resource names and descriptions use hyphens, not em dashes.

## Environment variables and CDK context (`infrastructure/app.py`)

| Variable | Default | Meaning |
|---|---|---|
| `CDK_DEFAULT_ACCOUNT` | from CLI credentials | AWS account to deploy into |
| `CDK_DEPLOY_REGION` | `us-east-2` | Region |
| `CARS_SITE_ORIGIN` | `https://test.ledgeracuity.com` | Where the app is served. Becomes the CORS origin and the invite link base. |
| `CARS_DISTRIBUTION_ID` | `EHNSSNX7XCXM6` | CloudFront distribution allowed to read the site bucket |
| `CARS_FROM_EMAIL` | `no-reply@ledgeracuity.com` | SES sender for temporary-password emails |

## Repository layout (planned)

```
car-maintenance-tracker/
  docs/                 specification.md, architecture.md
  frontend/             React app (src/screens, src/lib)
  backend/
    function/           handler.py, kinds.py, vehicles.py, records.py, invoices.py, users.py, mail.py, common.py
    tests/
  infrastructure/       CDK app (app.py, stacks/car_maintenance.py)
  scripts/              publish.ps1
  .kiro/steering/       project.md (short summary, like the sister apps)
```

Record kinds are defined once per side and must stay in sync: backend
`records.py` (`KINDS` with each kind's allowed fields) and frontend
`src/lib/kinds.ts`. Adding a kind means touching both, plus the labels in the
spec.

## Deploy

```powershell
$env:AWS_PROFILE = 'coplin'; $env:CDK_DEPLOY_REGION = 'us-east-2'
cd infrastructure
cdk deploy CarMaintenanceTracker
cd ..
.\scripts\publish.ps1     # lint, test, build, s3 sync, CloudFront invalidation
```

`publish.ps1` ships the frontend only. After any `backend/` change run
`cdk deploy CarMaintenanceTracker` as well. CDK uses the project virtualenv's
Python via `--app`, and only one deploy runs at a time.

Order of first deployment under Option A:

1. Deploy `CarMaintenanceTracker` (creates the buckets, pool, API).
2. In the Ledger Acuity repo, add the `/cars` behaviors with `cars_bucket_name`,
   merge to `main`, and deploy the Ledger Acuity test frontend stack.
3. Run `publish.ps1`.
4. Create the first user from the CLI (`aws cognito-idp admin-create-user`), then
   invite the rest from Settings, then Users.

Checks:

```powershell
cd backend; python -m pytest -q
cd ..\frontend; npm run lint; npm test; npm run build
cd ..\infrastructure; cdk synth
```

## Security notes

- Invite-only, no MFA by the owner's choice. Passwords need 12 or more
  characters.
- Every route requires the Cognito authorizer. The handler validates all input,
  allowlists fields per kind, and returns generic 500s while logging details to
  CloudWatch.
- Invoice files are validated by magic bytes, stored privately, and only ever
  opened through 5-minute presigned links. They may include a VIN, a license
  plate, or a home address, so the bucket is never public and the links are not
  logged.
- The S3 client for presigned links uses the bucket's region, SigV4, and
  virtual-hosted addressing, or links fail with a region error.
- Secrets: none are needed beyond AWS credentials from `aws login`.
- No WAF and no custom CloudFront headers in this repo under Option A. The CSP
  comes from the Ledger Acuity distribution configuration.

## Known limitations and deliberate non-goals

- No MFA, accepted for low-sensitivity data shared among a few trusted people.
- No per-user data separation. The shared garage is the point.
- Under Option A the app's hosting lives and dies with the Ledger Acuity TEST
  distribution. If that environment is rebuilt, the distribution ID changes, and
  this stack must be redeployed with the new `CARS_DISTRIBUTION_ID`, and
  `publish.ps1` updated.
- Invoices are limited to 4 MB per file until direct-to-S3 uploads are added.
- No reminders, fuel logging, or export in version 1.
- No native app. A home-screen web app is enough.
