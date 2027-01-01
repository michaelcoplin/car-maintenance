# Car Maintenance Tracker - Specification

A personal, mobile-first web app for keeping the maintenance and repair history
of the household's vehicles. Each vehicle has a log of service records (oil
changes, tires, fluids, filters, battery, wipers, brakes, repairs) with date,
mileage, work completed, price, and uploaded invoices. One shared set of
vehicles used by a small group of invited users (no public sign-up).

Status: built and tested locally (backend, frontend, CDK synth). Not deployed yet. Planned address:
`https://test.ledgeracuity.com/cars/` (see `docs/architecture.md`). Not linked
from any page of that site and not indexed.

## What it does

- Registers vehicles with their identifying information. Vehicles can be added,
  edited, and removed.
- Logs service records for each vehicle, in the categories listed under
  "Record types".
- Every record captures date, mileage, work completed, and price, and can have
  one or more invoice files attached.
- Shows each vehicle's history as a timeline, filterable by record type, with
  a running total of money spent.
- Lets any signed-in user invite, reset, or remove other users (same model as
  Pool Care).

Not in version 1 (listed so they are a conscious choice): service reminders and
push notifications, a native app, fuel logging, per-user data separation, OCR of
invoices, exporting to a spreadsheet. A CSV export is the most likely first
follow-up.

## Who uses it and how they sign in

- Invite-only. There is no self-service sign-up.
- Its own Cognito user pool, separate from every other app, password only
  (`Mfa.OFF`). This is a deliberate choice by the owner; it is low-sensitivity
  data shared with a few trusted people.
- All signed-in users share the same vehicles and records. Any user can manage
  any other user's account, except: you cannot remove yourself, remove the last
  remaining user, or reset your own password (do that from Settings, then
  Account, so a reset never locks you out).

## Vehicles

Fields (only year, make, and model are required):

| Field | Notes |
|---|---|
| `nickname` | Optional short name shown in lists, e.g. "Wife's Highlander". Falls back to "year make model". |
| `year` | 1900 to next calendar year |
| `make`, `model` | Text |
| `trim` | Optional |
| `vin` | Optional. If present, 17 characters, letters and digits except I, O, Q, stored uppercase. Not checksum-validated (older vehicles and some imports fail the check). |
| `license_plate`, `plate_state` | Optional |
| `color` | Optional |
| `engine` | Optional free text, e.g. "3.5L V6" |
| `transmission` | Optional: `automatic`, `manual`, `cvt`, `other` |
| `drivetrain` | Optional: `fwd`, `rwd`, `awd`, `4wd` (tells the UI whether a rear differential record makes sense) |
| `tire_size` | Optional, e.g. "235/65R17" |
| `purchase_date`, `purchase_mileage` | Optional |
| `current_mileage` | Latest known odometer reading. Set by hand, and raised automatically when a saved record has a higher mileage. |
| `status` | `active` (default) or `sold` (kept in history, hidden from the default list) |
| `notes` | Optional free text |

Rules:

- Edit changes any field. Changing `current_mileage` downward is allowed (typo
  correction) but asks for confirmation.
- Remove deletes the vehicle and all of its records, and detaches its invoice
  files. It is always preceded by an in-page confirmation dialog that states how
  many records and invoices will be removed. Because most users will want to keep
  history, the dialog offers "Mark as sold" as the alternative. Browser popups
  (`window.confirm`) are never used.
- Invoice files are not erased from S3 when a vehicle or record is removed. The
  bucket is versioned, so a removal adds a delete marker and is recoverable.

## Record types

Every record belongs to one vehicle and has a `kind`. All kinds share the common
fields, then add their own optional detail fields.

### Common fields

| Field | Required | Notes |
|---|---|---|
| `kind` | yes | One of the kinds below |
| `date` | yes | `YYYY-MM-DD`, not in the future beyond a day of slack for time zones |
| `mileage` | yes | Odometer reading, whole number, 0 to 2,000,000 |
| `work_completed` | yes, except Tire tread | Free text describing what was done, up to 2,000 characters |
| `cost_cents` | no | Total price paid as integer cents, 0 to 100,000,000 ($1,000,000.00). The screens take dollars and cents and convert. Blank means unknown, not zero. |
| `parts_cost_cents`, `labor_cost_cents`, `tax_cents` | no | Optional breakdown. If given, they are informational and do not have to add up to `cost`. |
| `performed_by` | no | Shop name, or "DIY" |
| `notes` | no | Free text |
| `invoices` | no | Up to 5 attached files (see "Invoices") |

### Kinds and their detail fields

| Kind (`kind` value) | Label | Extra fields |
|---|---|---|
| `oil_change` | Oil change | `oil_type` (`conventional`, `synthetic_blend`, `full_synthetic`), `oil_weight` (e.g. 0W-20), `quarts`, `filter_brand_part`, `next_due_mileage`, `next_due_date` |
| `tire_rotation` | Tire rotation | `pattern` (`front_to_back`, `x_pattern`, `rearward_cross`, `side_to_side`, `other`), `balanced` (yes/no), `next_due_mileage`, `next_due_date` |
| `tire_tread` | Tire tread measurement | `lf`, `rf`, `lr`, `rr` depths in 32nds of an inch (0 to 20, may be half steps), optional `spare`. At least one tire is required. A measurement only: no price or work description required. |
| `atf` | Automatic transmission fluid | `fluid_type` (e.g. Toyota WS, Dexron VI), `method` (`drain_and_fill`, `flush`, `pan_drop_and_filter`), `quarts`, `next_due_mileage`, `next_due_date` |
| `rear_diff` | Rear differential fluid | `fluid_type` (e.g. 75W-90, with or without friction modifier), `amount` with `unit` (`quarts` or `ounces`), `next_due_mileage`, `next_due_date` |
| `air_filter` | Engine air filter | `brand_part`, `next_due_mileage`, `next_due_date` |
| `cabin_air_filter` | Cabin air filter | `brand_part`, `next_due_mileage`, `next_due_date` |
| `battery` | Battery | `brand`, `group_size`, `cca`, `position` (`main`, `auxiliary`, `other`), `warranty_months`, `purchase_source` |
| `wipers` | Wiper blades | `positions` (any of `driver`, `passenger`, `rear`), `brand`, `size_driver_in`, `size_passenger_in`, `size_rear_in` |
| `brakes` | Brake pads and rotors | `axle` (`front`, `rear`, `both`), `pads` (`replaced`, `inspected`, `none`), `rotors` (`replaced`, `resurfaced`, `inspected`, `none`), `pad_thickness_mm` (before and after, optional), `brake_fluid_flushed` (yes/no), `parts_brand` |
| `repair` | Repair | `title` (required, e.g. "Replaced alternator"), `category` (`engine`, `transmission`, `brakes`, `suspension`, `electrical`, `cooling`, `exhaust`, `body`, `other`), `warranty_months`, `covered_by_warranty` (yes/no) |

Notes:

- `next_due_*` fields are stored and shown on the record and in the vehicle's
  "Last done" summary, but version 1 does not send reminders or compute overdue
  status. This is the groundwork for reminders without committing to them.
- Tire tread uses 32nds because that is how a tread gauge reads in the US.
  The UI colors a depth: 6/32 and above fine, 4/32 to 5/32 watch, 3/32 and
  below replace soon (2/32 is the legal minimum in most states). These bands
  are editable constants in the frontend, not stored data.
- Validation catches typos (a mileage of 1,200,000 on a 2020 car), not
  implausible-but-possible values. A mileage lower than the previous record for
  the same vehicle gets a warning, not a block.
- Records are never required to have invoices or prices. Many are DIY or free.

## Managing maintenance types

Settings, then Maintenance types, lets any user change the list of record types.

- **Rename** any type, built-in or custom, up to 40 characters, unique ignoring case. The new name shows on every
  existing record, in the history filter, and in costs. Typing the original name back clears the rename.
- **Add** a custom type (up to 30). It has the common fields plus optional next-due mileage and date, and no
  other detail fields. Its key is generated (`custom_<id>`) and never changes.
- **Remove** asks first. A custom type that no record uses is deleted. Any other type (a built-in, or a custom
  type with records) is hidden from the "Add record" list and keeps its records, which can still be viewed and
  edited. Hidden types are listed under "Removed types" with a Restore button, and show as "(removed)" in the
  history filter. A hidden type cannot be used for new records until restored.
- **Pictures.** Every type has an icon in a colored tile, shown next to it in the history, "Last done", costs,
  record detail, the record form and Settings. Adding or editing a type offers a picker with: tire, spark plug,
  electricity (lightning bolt), oil can, tire rotation, tire tread, gear and fluid, axle, air filter, cabin filter,
  battery, wiper, brake disc, wrench, thermometer, light bulb, car, and clipboard. A built-in type starts with its own
  picture and a custom type with the clipboard; the choice is saved per type and survives renames. The picture ids are
  listed in `backend/function/types_cfg.py` (`ICONS`) and mirrored in `frontend/src/lib/icons.ts`.
- Built-in types keep their special fields (tread depths, wiper positions, and so on) no matter what they are
  renamed, and can never be deleted, so saved records never lose their meaning.

## Invoices

- Any record can have up to 5 files. Allowed types: PDF, PNG, JPEG, WebP. The
  type is decided from the file's magic bytes, never its name or the browser's
  MIME type. HTML, SVG, and everything else is refused.
- iPhone photos in HEIC are converted by Safari to JPEG when the file picker
  is limited to images, and the picker is limited that way. If a HEIC file
  arrives anyway it is refused with a plain message.
- Size: 4 MB per file as sent to the API (see the open decision below). The
  browser shrinks large photos before sending (longest side 2,400 px,
  re-encoded JPEG) so a typical phone photo fits. PDFs larger than 4 MB are
  refused with a message.
- Files are stored in a private documents bucket under
  `invoices/<vehicle_id>/<record_id>/<invoice_id>-<sanitized filename>`. The
  record stores a list of `{id, name, content_type, size, key, uploaded_at}`.
- Viewing: the app asks the API for a short-lived (5 minutes) presigned GET link.
  PDFs and images open inline. The bucket is never public.
- Removing an invoice from a record removes the link in the record, and adds an
  S3 delete marker (recoverable, as the bucket is versioned). It asks for
  confirmation first.
- Uploads never overwrite another file: each gets its own `invoice_id`.

## Screens

Built with React in `frontend/src/screens/`. Navigation has two tabs, Garage and Settings, as a bottom tab bar on a phone and along the top on a desktop. A vehicle opens from the Garage.

| Screen | Purpose |
|---|---|
| Sign in | Email and password form that calls Cognito directly. Includes the forced "choose a new password" step for users with a temporary password. |
| Garage | List of active vehicles as cards: name, year/make/model, current mileage, date and mileage of the last record, total spent. "Show sold vehicles" toggle. "Add vehicle" button. |
| Vehicle | One vehicle. Header with details and an Edit button. "Last done" table: for each kind, the date and mileage of the most recent record and miles since then. Then the timeline of records, newest first, with a filter by kind. "Add record" button. |
| Add / edit record | Pick the kind (changing it swaps the detail fields). Common fields, then kind-specific fields, then the invoice attachments. Saves with a single action. |
| Record detail | Read-only view of a record with a thumbnail list of invoices, Edit and Delete. |
| Costs | A second view on the Vehicle screen (History / Costs): total spent, spent per year, and spent per kind, for a chosen date range. Records with no cost are counted separately as "no price recorded". |
| Settings | Maintenance types (edit name and picture, add, remove, restore), Account (change password, sign out), Users (invite, reset password, remove). |

Add/edit/delete confirmations use the in-page dialog pattern.

## Data model (DynamoDB, single table)

One table, partition key `pk` and sort key `sk`. Everything the household owns
sits in one shared "fleet".

| pk | sk | Holds |
|---|---|---|
| `FLEET` | `V#<vehicle_id>` | One vehicle (fields above, plus `created_at`, `updated_at`) |
| `CONFIG` | `TYPES` | The type settings: `renamed` (key to label), `retired` (list of keys), `custom` (list of `{key, label}`), `icons` (key to picture id) |
| `V#<vehicle_id>` | `R#<date>#<record_id>` | One record: common fields, detail fields, `invoices` list, `created_by`, `created_at`, `updated_at` |

- `vehicle_id` and `record_id` are UUIDs. Putting `date` in the record's sort
  key makes a vehicle's history come back already ordered (`YYYY-MM-DD` sorts
  correctly as text). Changing a record's date therefore writes the new item first and then deletes the old one, so a failure can never lose the record.
- Money is stored as integer cents (`cost_cents`, `parts_cost_cents`,
  `labor_cost_cents`, `tax_cents`), never as floating point.
- Fields not entered are omitted from the item, not stored as null.
- Items store only the allowlisted fields for their kind. The server ignores
  anything else in the request body (no mass assignment).
- Users are not stored in this table. The user list is Cognito itself.
- Sanity caps: 50 vehicles, 5,000 records per vehicle.
- Removing a vehicle queries `V#<vehicle_id>`, deletes its records in batches,
  then deletes the vehicle item. The vehicle item is deleted last so a failed
  run can be retried.

## API

Both routes require a valid Cognito access token (authorizer on every method).
Actions go in the POST body, never the URL, so no id ever needs URL-encoding.

### `GET /api/cars`

Returns `{"vehicles": [...], "types": [...], "me": "<email>"}`. Each type is `{key, label, default_label, builtin, retired, icon}`, built-ins first, then custom types. Each vehicle includes summary
fields computed on the server: `record_count`, `total_cost_cents`,
`last_record_date`, `last_record_mileage`.

### `POST /api/cars`

Body always has an `action`:

| action | required fields | does |
|---|---|---|
| `list_records` | `vehicle_id`, optional `kind` | returns that vehicle's records, newest first, plus its "last done" summary |
| `get_record` | `vehicle_id`, `record_id` | returns one record |
| `add_vehicle` | `year`, `make`, `model`, other optional fields | creates a vehicle |
| `update_vehicle` | `vehicle_id` and fields to replace | edits a vehicle |
| `delete_vehicle` | `vehicle_id`, `confirm_record_count` | deletes the vehicle and its records. The count must equal the current number of records, so a stale screen cannot delete records it has not shown. |
| `add_record` | `vehicle_id`, `kind`, `date`, `mileage`, `work_completed`, kind detail fields | creates a record and, if its mileage is higher, raises the vehicle's `current_mileage`. Returns `record`, `vehicle`, and a `warning` when the mileage is lower than an earlier record's. |
| `update_record` | `vehicle_id`, `record_id`, same fields as add | replaces a record. Fields left out are cleared. Invoices are kept and managed with the actions below. |
| `delete_record` | `vehicle_id`, `record_id` | deletes a record |
| `upload_invoice` | `vehicle_id`, `record_id`, `filename`, `data_base64` | validates the file and attaches it (max 5 per record) |
| `get_invoice_url` | `vehicle_id`, `record_id`, `invoice_id` | returns `{"url": <5-minute presigned GET>}` |
| `remove_invoice` | `vehicle_id`, `record_id`, `invoice_id` | removes the invoice from the record |
| `costs` | `vehicle_id`, optional `from`, `to` | totals by year and by kind |
| `add_type` | `label`, optional `icon` | adds a custom type. Returns the full `types` list. |
| `rename_type` | `key`, `label`, optional `icon` | renames a type (name must be unique ignoring case) and, when `icon` is given, changes its picture |
| `remove_type` | `key` | deletes an unused custom type, otherwise hides the type. Returns `removed`: `deleted` or `hidden`. |
| `restore_type` | `key` | shows a hidden type again |

A new record is saved first and invoices are attached afterward by the browser
(`upload_invoice` needs a `record_id`). A record whose invoice upload failed
stays saved, and the form shows which file failed so it can be retried.

Errors: 400 for bad input with a specific message safe to show, 404 for an
unknown vehicle, record, or invoice, 413 for an oversized invoice, and a generic
500 otherwise (details go to CloudWatch only, never to the client).

### `GET /api/users` and `POST /api/users`

Same shape and behavior as Pool Care.

- `GET` returns `{"users": [{"email", "status", "created"}, ...], "me": "<email>"}`.
- `POST` actions: `create` (invite by email, Cognito emails a temporary
  password), `delete` (not yourself, not the last user), `reset_password`
  (not your own account).

## Frontend behavior

- React + Vite + TypeScript, base path `/cars/`.
- Signs in with its own form against Cognito (`USER_PASSWORD_AUTH`), no hosted
  UI redirect, so the installed iPhone home-screen app keeps working. Tokens
  live in `localStorage` under `cars.tokens` (a distinct key, because
  `pool.tokens` and `hoa.tokens` share this origin).
- Installable to the iPhone home screen (manifest and icons), mobile-first, and
  usable on a desktop.
- Dates are plain `YYYY-MM-DD` strings with no time zone conversion.
- Page `noindex`, plus the `X-Robots-Tag` header on the CloudFront behavior.

## Email

Cognito sends the invite and the temporary password. The app sends one email of
its own: a temporary password on "Reset password", from the SES sender chosen in
`docs/architecture.md`. Non-production style prefix rules from other projects
do not apply here, since this app has only this one environment.

## Testing

- Backend: pytest, run without boto3 installed (stubbed), covering validation
  for every kind, mass-assignment, cents conversion, invoice magic-byte checks,
  the 5-file cap, the delete-vehicle count guard, and the user-management
  guards (self, last user).
- Frontend: vitest for the pure helpers (tread bands, money formatting, "last
  done" summary, mileage warnings) and the main forms.
- Verification gate before calling a change done: frontend `npm run lint`,
  `npm test`, `npm run build`; backend `python -m pytest -q`; `cdk synth`
  succeeds; an unauthenticated call to `/api/cars` returns 401, not 500.

## Open decisions

1. Hosting and the Ledger Acuity link. See "Hosting options" in
   `docs/architecture.md`. This spec assumes the Pool Care pattern.
2. Invoice upload path. This spec assumes base64 through the API with a 4 MB
   cap and client-side photo shrinking, as the HOA app does. Direct-to-S3
   presigned uploads would lift the cap (the limit would be about 25 MB) but
   need S3 added to the `connect-src` of the CSP, which is defined on the
   Ledger Acuity side, plus bucket CORS.
3. Whether to add reminders (next due by mileage or date) in version 1. The
   data to support them is already captured in `next_due_*`.
4. Whether all users should see all vehicles (assumed yes) or each vehicle
   should be limited to chosen users.
