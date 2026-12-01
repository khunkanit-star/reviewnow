# ReviewNow local prototype

ReviewNow is a customer review prototype based on the Merck QBR. Admins can create customers, assign viewer access and import monthly Merck-format invoice XLSX files. The dashboard displays invoice charges, page volume and serial-numbered fleet details. Multiple invoice files can be imported for the same customer and month. Re-importing the same filename replaces only that file; distinct filenames are combined, so avoid uploading duplicate invoice content under different names. The importer stores extracted data, not the original workbook.

Select multiple files and review the reporting month, sheet and column matches for each file in turn. The app suggests a month from filenames such as `May 2026`, `2026-05`, or `05-26`; unclear filenames require manual selection. Two-digit years are interpreted as 2000–2099. Existing databases must apply `migrations/20261124-multiple-invoices.sql` once before using this feature.

The monthly invoice upload also accepts software and other items in the same mapped model column. Map the base fee, serial and model columns; named rows without a serial are listed as additional items and their base fees remain part of the invoice totals. For a non-printer item with a serial number, map a category column with a supported value such as Software, Service, Accessory, Scanner or Other. Previously imported supplementary files remain visible and do not affect invoice totals. Apply the latest `schema.sql` to existing databases before using the feature. Older invoice imports need to be re-imported to retain their additional item details.

Admins can upload one Existing Fleet XLSX per customer and select its worksheet and header row. Columns with non-blank headings and non-empty data rows are stored for viewing in Administration. Uploads are checked by serial number; new serials are added and matching records are kept by default or replaced when explicitly selected. Formatting and the original file are not retained, and formulas use saved results. Apply `migrations/20261125-existing-fleet.sql` on an existing database. Fleet Utilization uses invoice averages and matches invoice serial numbers to SKU in Existing Fleet, then looks up that SKU in the RMPV reference.

Admins can upload one shared RMPV reference XLSX in Administration, matching a model or product number and a positive RMPV. A new reference replaces the previous one. Fleet reports match the reference by the product number or SKU obtained from Existing Fleet by serial number. Reference changes apply to existing reports. Apply the `rmpv_reference` table from the latest `schema.sql` to existing databases before using this feature.

Admins can upload customer-specific Break Fix SLA Data Extract XLSX workbooks, select a sheet and header row, and preview their stored data in Administration. The uploader lists covered Case Closed Date months and checks Case ID and SubID against all extracts for the customer. It shows duplicate and missing-identifier counts; administrators may keep existing records (default) or replace matching records with incoming values. Columns absent from the incoming file remain unchanged. Files with different names are kept separately. The original workbook is not retained, and the upload does not calculate SLA results. Apply `migrations/20261126-break-fix-extracts.sql` on an existing database.

## Local setup

Requires Node.js, npm and a MySQL-compatible database. Create a database and run `schema.sql`. Copy `.env.example` to `.env.local`, set `DATABASE_URL`, a strong random `OTP_SECRET`, and `APP_URL`. For a local development server only, `LOCAL_DEV_OTP=true` displays the code on the sign-in page. Create the first admin in the database, for example with a generated UUID and your email:

```sql
INSERT INTO users (id,email,role) VALUES (UUID(),'admin@example.com','admin');
```

Run `npm install` and `npm run dev`, then visit http://127.0.0.1:3000. Local testing on this machine uses `admin@reviewnow.local` and the XAMPP database `reviewnow_local`.

## Scope and deployment status

This is a local prototype, not production-ready. The admin reads the workbook's sheet names, selects a sheet, then reads candidate headers from its first 30 rows. The admin selects the header row and matches columns; those names are saved per customer and suggested for later imports. Base fee and mono page counts are required for invoices; color page counts are optional and unavailable when not mapped; invoice amounts, click charges and fleet details are optional. The importer sums invoice rows below the selected header; remove subtotal or total rows and check the imported results. Fleet utilization requires invoice device data and usable reference RMPV values. It does not yet import service incidents, SLA or action items, and does not preserve the original files. Period labels are selected by the administrator and should be checked against the workbook. Treat all totals as being in the source currency; do not combine currencies in a customer review.

TiDB and SMTP have not been connected or tested. Production needs a TiDB schema, verified TLS, SMTP, a strong OTP secret, an HTTPS `APP_URL`, and further security review, including rate limiting, audit logging, file handling and operational recovery. Never enable local OTP display in production. Do not commit `.env.local` or customer files.

Fleet Utilization uses the latest Device Details list in the selected period and each device’s selected-period average mono plus average color pages, divided by a matching reference RMPV. It classifies below 30% as Low utilization, 30% through 100% as Optimization, and above 100% as High utilization. An invoice serial number must match Existing Fleet, whose product number or SKU must match the reference. Devices lacking either average or a matching positive reference RMPV remain unclassified.

Admins can add, edit and delete customer-specific summaries and action items. An optional review month limits an item to selected periods containing that month; items without a month appear in all periods. Existing databases must apply `migrations/20261128-review-items.sql` before using this feature.

Customer logos are uploaded by administrators per customer (PNG, JPEG or WebP, up to 2 MB) and shown on the review and PDF cover. Existing databases must apply `migrations/20261201-customer-logos.sql`.
