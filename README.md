# CloudLedger

CloudLedger is a React and Vite dashboard for viewing cloud infrastructure and estimated monthly spend. It includes a Recharts cost trend and spend breakdown, a searchable resource inventory, and CSV exports.

## Run locally

Use Node.js 24 LTS or Node.js 22.13 and later in the 22.x line.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite and choose **Continue with Google**. CloudLedger uses the configured Supabase project by default.

Run `npm run build` to type-check and build the app. The production output is in `dist/`.

Use `npm run lint` for JavaScript, TypeScript, and React Hooks checks. `npm run format` formats source files and sorts Tailwind classes, and `npm run format:check` checks formatting without modifying files.

The build uses TypeScript 7 through the `typescript-native` package alias. ESLint uses the TypeScript 6 compatibility package for its parser.

## Connect Supabase and Google sign-in

1. In **Supabase → Authentication → URL Configuration**, add the exact app URL to **Redirect URLs**, including its trailing slash (for example, `http://localhost:5173/`). Set **Site URL** to the deployed app URL when applicable. In Google Cloud, the OAuth client's authorized redirect URI is the Supabase callback shown in the Google provider settings, typically `https://<project-ref>.supabase.co/auth/v1/callback`. [Supabase Google sign-in setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Redirect URL setup](https://supabase.com/docs/guides/auth/redirect-urls).
2. In the Supabase project, enable Row Level Security for `public.cloud_sample_resources`. Give the `authenticated` role SELECT privileges and set a SELECT policy for the specific Google-authenticated users who should see the inventory. For example, once an admin has signed in, use their UUID from **Authentication → Users** in a policy targeting `authenticated` with `using ((select auth.uid()) = 'ADMIN_UUID'::uuid)`. Review existing policies because permissive policies combine with OR. [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security).
3. Start and finish sign-in on the same browser and app origin. Use **Sign out** in the dashboard header to end your session in that browser.

The committed `.env` contains the Supabase project URL and browser publishable key. To use another project locally, copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` together. To use a legacy anon key instead, leave `VITE_SUPABASE_PUBLISHABLE_KEY` empty in `.env.local` and set `VITE_SUPABASE_ANON_KEY`. Keep service-role and secret keys out of the frontend. Restart Vite after editing environment files. For production, supply any overrides at build time.

To view sample data, leave both variables in `.env.local` empty, restart Vite, and choose **Explore demo**.

The app reads `resource_key`, `resource_type`, `service_name`, `region`, `monthly_cost`, `status`, and optional `created_at` from `public.cloud_sample_resources`. Use a unique `resource_key` for each resource so paginated reads have a stable order. No database changes are run by this app.

Database setup and change scripts live in [`supabase/sql`](supabase/sql). Optional sample data lives in [`supabase/seeds`](supabase/seeds). These are standalone SQL scripts for manual use.

## Reading the charts

After sign-in, **Workspace home** at `/` links to **CloudLedger** at `/cloudledger` and **CustomerPulse** at `/customer_pulse`. CustomerPulse opens **Psychographics** at `/customer_pulse/psychographics` by default; **Widget Studio** has its own route at `/customer_pulse/widget-studio`. Both sections can be opened directly. The previous `/psychographics` and `/widget-studio` routes redirect to their respective CustomerPulse routes. Keep the app root in the Supabase redirect allowlist. For production hosting, configure the web server to serve `index.html` for application routes such as `/cloudledger`, `/customer_pulse`, `/customer_pulse/psychographics`, and `/customer_pulse/widget-studio`.

Psychographics reads `segment_id`, `category_id`, `snapshot_date`, `trait_name`, `index_pct`, and `overlap_pct` from `public.psychographic_breakdown`, joining the segment and category names from their lookup tables. Use one row per segment, snapshot date, and trait. Store percentages as numbers on the same scale shown in the app, so `30` displays as `30%`. An index of zero matches the network baseline. To load live rows, give authorized accounts a SELECT policy on this table, following the same policy pattern above.

The lookup changes are recorded in [the lookup setup script](supabase/sql/psychographic_lookup_changes.sql) and [the ID reference script](supabase/sql/psychographic_id_changes.sql). Manage names in `public.psychographic_segments` and `public.psychographic_categories` through Supabase, then use their IDs in breakdown rows. Renaming a segment or category does not change its ID. The dashboard filters show names that have matching measurements.

The dashboard displays costs in USD. The trend sums the current monthly cost of resources created by the end of each month, up to today for the current month. Resources with missing creation dates are excluded from the trend. If there are no usable creation dates, the dashboard charts current monthly costs by service instead. Monthly cost changes and deleted resources require a historical billing dataset.

## Widget Studio

Open **CustomerPulse**, then select **Widget Studio** in its sidebar to create a page, add text or chart widgets, and arrange or resize them on the four-column canvas. Resize from any corner; neighboring widgets move into available space. **Reset positions** restores the last saved positions and sizes while keeping content edits and new widgets; save the draft to keep the restored layout. On small screens, widgets stack in one column; use a wider screen to arrange the layout. Drafts are saved to Supabase for the signed-in owner. Demo drafts are stored in the current browser and cannot be published.

Charts can use accessible public-schema tables and either table columns or a JSON/JSONB column containing objects or arrays of objects. Choose the label and numeric value fields, then load a preview. The editor reads up to 200 source rows under the current user's permissions. Pie charts require non-negative values.

Text widgets support headings, bold, italic, lists, and text color. Use **Insert image** or drop a JPG, PNG, or SVG into the editor. Select an image to drag its resize handle or press **Backspace** to remove it. Images preview locally, and **Save draft** or **Publish page** uploads the images still in the widget. Each widget supports up to five images of up to 5 MB each. SVGs are stored as PNGs. The [image storage](supabase/sql/widget_studio_images.sql) and [image access](supabase/sql/widget_studio_image_reads.sql) scripts configure the private Storage bucket. The owner can preview saved draft images, and published pages can display their referenced images.

The connected project includes a private **Sample audience dashboard** draft and four sample rows in `widget_studio_sample_metrics`. The draft demonstrates both table-column and JSON chart sources. The sample table is readable to signed-in users and is not writable through client roles.

Publishing saves a snapshot of the chart values and makes the page available to anyone with its link at `/p/<page-id>`. Source tables are not made public, and source changes do not update a published chart until the page is published again. A working public link requires this app to be hosted at the link's origin and the host to route application paths to `index.html`. Use **Unpublish** to take down a page.
