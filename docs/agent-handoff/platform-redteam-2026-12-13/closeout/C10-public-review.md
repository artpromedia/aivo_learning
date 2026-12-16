# D15 public home design review

## Scope

I checked the approved static home sample in `design/samples/2026-12-one-product/marketing/index.html` at `0023b6ae5b0edaa4a868bc439b2193a0df6ff106`. I used the branch’s own HTML, CSS, script, Inter and Arabic fonts, embedded official logo and approved photograph. The image in the sample and `apps/web/public/gate3/elementary.webp` share the Git blob `94469296d45dcd67eab226d640ca5f6ab9bdab16`.

This review did not change product code, enable a switch, exercise signed-in routes or test a deployed site. The attached images are sample captures. They include draft wording and links to other samples. They do not establish claim clearance, production translation coverage, page speed or switch parity.

## Layout results

I ran local Chromium at 320, 390, 834, 1112 and 1440 CSS pixels in each of the ten languages. All 50 views fit the page width, loaded their images and displayed one official logo, one header, one main landmark, one page heading and one footer. Five navigation destinations were available in every view. Escape closed the compact menu and restored focus in all 30 compact views.

The language selector shrank to 30 by 44 pixels in Spanish and French at 320 pixels. The other 48 views met the 44-pixel minimum for measured links, buttons and selectors. Keep the language selector at least 44 pixels wide and allow header content to wrap. The sample body is translated in English and Arabic. The other eight languages use translated navigation over an English body.

## Before implementation

1. The owner selected “Aivo Learning” in D23 B1.13. The update at the end of `closeout/prompt-codex.md` opens the public site after Devin’s area data. The corresponding update in `closeout/prompt-devin.md` queues that work after E6 item 6, E7 and E4. The earlier B3 report covers the IEP, pictures and role admission. The public site has no named new endpoint in the original Devin handoff. Confirm area 6 readiness and which existing reads to use.
2. The lead owns the claims registry. The current `subject-count` and `tutor-count` entries in `packages/public-claims-registry/src/records.json` still mention 16 subjects and 14 tutors. The owner accepted the subject-first wording and removing the robot portraits. The registry needs the accepted wording before these claims can appear. The `pilot-summary` record has English only. Keep the approved source language and all four limitations unless a registered translation is available. Keep parent accounts behind the existing publication and withdrawal checks.
3. The approved subject browser and lesson preview are samples. I found no public `/subjects` route in the inspected marketing tree. The existing lesson dialog still presents Nova in English. The tour also includes the previous English presentation. Confirm the subject destination and a Cloud Coach preview with five help actions. Do not route to sample HTML or invent new paths.
4. The current entry points are `apps/web/src/app/(approved-marketing)/page.tsx` for the home and `apps/web/src/app/(marketing)/layout.tsx` for most pages. The separate family-experiences page renders its own shell. Read `oneProductPublicSiteEnabled()` during the server request. The root layout already reads request headers. Preserve the indexable server HTML, localized metadata and alternates, structured data, consent controls, page-view tracking, sign-in host and verified store links. Test the rebuilt and current views separately before enabling the switch.

The attached JSON records each starting layout and each available expanded menu. The two narrow language selectors remain visible in the results.
