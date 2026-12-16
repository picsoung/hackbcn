# Running an event on HackBarna

Use the public event page as the one entry point. For [Hack Your Gift](https://www.hackbarna.com/en/events/hack-your-gift-2026#participate), share the link or its QR at the door. My projects shows upcoming events with their opening times. Once submissions open, verified builders can start a new project for each active event or continue a saved draft. The Account page also links to active events. The site supports en, es, ca and fr.

## Before the doors open

1. Open [Admin → Events](https://www.hackbarna.com/en/account/admin/events?event=hack-your-gift-2026) on the production site. Expand **Attendee resources · Room code**. Each database generates its own code. Only show the room code at the venue. Keep the settings screen off the projector.
2. Check the submission switch and hours. Enter any optional Hanse or Wi-Fi details. For Hack Your Gift, a blank Lovable field marked **✓ Netlify** uses the server's production offer. A nonempty organiser value overrides it. Leave secrets out of the repo, screenshots, QR and public event copy.
3. For Hack Your Gift, anyone signed in with a verified email sees the Lovable coupon in **Tools & credits** immediately, including before doors open. It expires at 22:00 Barcelona time. Only optional on-site resources such as Wi-Fi require a separate check-in code from an organiser. Six wrong attempts trigger a five-minute wait for that account.

## During and after the event

- Every account with a verified email can save and submit a project from **14 Dec 2026 at 17:30** until **15 Dec at 22:00**, Barcelona time. Start with a project name. Drafts autosave, are private and do not count towards totals. Resume them from My projects. After closing, saved drafts are read-only and can be discarded. Owners can still edit submitted projects.
- For Hack Your Gift, builders with a verified account email can request a demo with their submission before **20:15**. A demo never implies permission to publish. Refresh Admin → Events for the demo queue in submission order, and mark demos as presented. The organiser screen includes private details.
- Attendee offers expire at **22:00 on 14 Dec**. The submission switch and closing override govern submissions, demo requests and immediate edits. Refresh open pages after changing settings. The server checks every save.
- [Review](https://www.hackbarna.com/en/account/review) includes each new submission. While submissions are open, verified teammates can edit the project as often as needed. Before first approval their saves update the same review. After approval their changes take effect immediately, even after the event ends, until submissions close. Pausing submissions or reaching the deadline sends subsequent edits to review and keeps the last approved version in place.
- Public listing requires both first approval and the builder choosing public visibility. Saving edits never changes visibility. Private projects count without exposing their details. New submissions never opt into social export automatically.
- The submitter can manage their project immediately. Other credited builders need verified ownership to edit. Add teammates only with permission. The archive and public project pages only include approved public work.

## Adding another event

Add the public event content and a matching entry in `lib/live/config.ts`. Set `open: false` for the legacy anonymous wall and configure `hub` with offset-bearing start, end and demo times, IANA timezone and localised idea IDs from `data/event-hub.ts`. Add one migration inserting the slug in `event_settings`. The default deadline is exactly 24 elapsed hours after the end. Hours are editable per event. Check sponsor copy and links for that event before enabling offers.

Use the [preview and release workflow](deployment-flow.md). Configure private values independently in each database. Never copy production codes into preview.

## Sponsor questions

The submission form asks “Did you use …?” once per name in the event’s `sponsors` list. Keep the sponsor name stable during the event. Set `askUsage: false` on a sponsor to keep its logo and skip its question. Partners, venues and community sponsors have separate lists. An empty list hides the section.

Builders can select Yes, No or leave a question unanswered. Selecting the same answer again clears it. Drafts remember the choices. After submission, **Admin → Events → Sponsor tools** shows how many projects answered Yes and how many answered at all. Skipped questions and older submissions with no responses stay out of both counts. Individual responses are visible to organisers alongside the entries. They stay separate from public project details, tags and social exports.

## Automatic project covers

When a published project has no picture or video, the site shows a pixel character based on the project name. If the builder provided a public HTTPS demo, a background job can replace that artwork with a screenshot. Only the first public listing of a new submission triggers a capture. The event hub waits for approval. Legacy wall submissions publish on creation. Drafts, private listings, later edits, visibility changes and historical projects do not trigger captures. Repository links, credentials, query strings, fragments, explicit IP addresses and nonstandard ports are excluded. The app sends the eligible URL to [Cloudflare Browser Run](https://developers.cloudflare.com/browser-run/quick-actions/screenshot-endpoint/) for rendering. The submission flow never waits for the renderer.

To enable captures, apply the database migrations and set two Netlify environment variables for production Functions only.

- `HACKBARNA_BROWSER_ACCOUNT_ID` is the Cloudflare account ID.
- `HACKBARNA_BROWSER_TOKEN` is an API token with **Browser Run – Edit** scoped to that account.

After the database commit, the publishing request uses Netlify’s `context.waitUntil` to capture just that project in the background. The worker checks the approved public URL and media before rendering and again before saving. It only tries HTTPS and makes one attempt. On failure, the project keeps its default cover. There is no scheduled scan or retry queue. The worker stores a compressed WebP in the private `project-previews` Netlify Blobs store. The key combines the project and its secure URL. Previously saved covers work without Cloudflare credentials. The image route checks the current public listing and website on each request. Hiding the project or link, changing the website, or adding media stops the old screenshot from being served. When no screenshot is available, the pixel cover stays in place.

## Verification

Run the CI checks against the disposable localhost `hackbarna_test` database with all migrations applied. The ownership integration suite runs `tests/event-participation.cjs`. After a production build, `node --conditions=react-server tests/organiser-routes.integration.cjs --event` runs the signed-in mobile flow in Chromium. It shifts time only in the local test process and its Next server, uses fixture accounts and a test offer, blocks third-party browser requests and disables notifications. Check signed-out event, submission and admin routes on the fixed preview before release.
