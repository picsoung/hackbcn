# December 2026 community update

Status: three editable Resend drafts. Not sent or scheduled.

[Review the web newsletter](https://newsletter-december-2026--hackbarna.netlify.app/newsletter/community-december-2026/en.html). English, Castellano and Català links appear above the wordmark in each version. The “December in Barcelona” label and its translations were removed.

The current Resend drafts use a separate Netlify newsletter preview for the image and language-page URLs. Production was not deployed. The canonical website assets and pages are prepared under `public/email/community-december-2026/` and `public/newsletter/community-december-2026/`. Before sending, publish those files through the website’s preview-to-production workflow, replace the preview origin in the drafts with `https://www.hackbarna.com`, and check the production URLs. Draft deployments should not be used as permanent email archives.

| Language   | Draft                                                                            | Audience               |
| ---------- | -------------------------------------------------------------------------------- | ---------------------- |
| English    | [Open draft](https://resend.com/broadcasts/a6aaff30-07e3-481b-81d7-53923d4f416f) | General Community · EN |
| Castellano | [Open draft](https://resend.com/broadcasts/34727228-842d-4ec5-bd44-a4c3e5544951) | General Community · ES |
| Català     | [Open draft](https://resend.com/broadcasts/a44be09c-fd2a-4a1e-83f4-a25ffbd8288d) | General Community · CA |

Open a draft in Resend to render its composed content before sending. Resend MCP saves editable TipTap documents; it does not render their final HTML until the dashboard editor is opened. Local HTML is a design preview, not a received-email test.

## Audience decision

The General Community segment contains 413 contacts: 403 subscribed and 10 unsubscribed. All 403 subscribed contacts are opted in to Hackbarna Events. None has a saved `communication_language` or `preferred_language` value as of 9 December 2026. The organiser chose English as the fallback. The EN segment therefore targets 403 contacts; ES and CA are empty until contacts have saved those preferences.

Only existing General Community contacts are included. Original subscriptions, contact properties, other audiences and topic preferences were not changed. Before any later send, refresh audience membership and preferences so new opt-outs or language changes are respected. Segment membership is a snapshot, not an automatically maintained language rule.

## Content sources

- [Hack Your Gift registration](https://luma.com/yhqk9e81): 14 December 2026, 17:30–22:00 at Itnig. Co-organised with Happy Operators; supported by Lovable and Hanse.
- [Christmas party](https://stripe-lolabuilds.happyoperators.com/): 15 December 2026, 18:30–21:00 at Cloudworks Rambla. Registration requires approval.
- [Talent Arena](https://talentarena.tech/): 1–3 March 2027 at Fira Montjuïc. The community offer of 200 free XPRO passes and code `TA27_HACKBARNA` were confirmed in the organiser’s email. Registration before 31 December is recommended, not a confirmed code-expiry date. Do not describe 200 as the number remaining.
- [Talent Arena 2027 programme announcement](https://talentarena.tech/talent-arena-2027-expands-its-offering-with-new-content-for-the-developer-community/): technical content, dedicated XPRO workshops, developer community activities and 10 hackathons.
- [Current XPRO registration](https://event.talentarena.tech/TalentArena27XPRO/en/registration): attendees can request a pass for MWC Barcelona on Thursday 4 March 2027. It is issued only after attending Talent Arena in person; the MWC registration process must also be completed. This is not a full-week MWC or 4YFN pass. The older XPRO marketing page still shows 2026 dates, so use the 2027 registration page as the source for this condition.

Organiser-supplied updates: Hack Your Gift is the last HackNight of the year; party admission requires approval with priority for HackBarna hackers. A dedicated HackBarna meetup at Talent Arena is a possibility, not a confirmed event.

The MWC paragraph leads with the included Thursday access benefit. The attendance and MWC registration requirements appear immediately below as a smaller note. A compact signature footer links to the localised HackBarna Digest and the official LinkedIn and Instagram profiles for event recaps. No particular recap post or video has been selected yet.

## Reuse and verification

The reusable document builder lives in `lib/email/community-update.mjs`; translated campaign content is in `docs/campaigns/2026-12-community-update.mjs`. Generate local previews without credentials or email sending:

```sh
node docs/campaigns/2026-12-community-update.mjs
```

Brand adaptations: existing pixel wordmark, night surfaces, compact official artwork in each event block, pink buttons with dark labels for contrast, and a cyan signature band. The artwork is displayed at 240px wide in its native ratio. Copy uses Nico’s voice and the requested “Fem communitat, hackejem” sign-off.

Official artwork sources (resized and compressed for email; no cropping):

- `public/email/community-december-2026/gift.jpg`: the existing [Hack Your Gift poster](https://www.hackbarna.com/events/hack-your-gift-2026/poster.jpg), displayed at 240 × 240.
- `public/email/community-december-2026/party.jpg`: the party’s [official sharing image](https://stripe-lolabuilds.happyoperators.com/assets/share-image-cloudworks-v2.png), displayed at 240 × 126.
- `public/email/community-december-2026/talent.jpg`: the artwork on the [official Talent Arena 2027 registration page](https://event.talentarena.tech/TalentArena27XPRO/en/registration), displayed at 240 × 150.

Generated illustration alternatives were superseded by the organiser’s preference for official event artwork and are not used in the campaign.

Local previews were checked at 720px, 375px and 320px in all three languages with no horizontal overflow. All campaign actions use confirmed destinations; every draft includes an unsubscribe link and replies go to `nico@hackbarna.com`. Provider render and inbox rendering still need review after opening the drafts.
