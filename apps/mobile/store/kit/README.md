# AIVO Learning store screenshot kit

Turns real screen captures from the submitted build into store screenshots at
the exact sizes App Store Connect and Google Play require. Captions are set in
`shots.json`; the frame design is `frame.html`.

## Why real captures

Both stores reject listings whose images do not match the app. The previous
screenshots were drawn mock-ups of screens. Every screenshot here wraps a real
capture, so what the reviewer sees in the listing is what the build shows.

## Steps

1. Install the build you are submitting on:
   - an iPhone (or Simulator) with a Dynamic Island, such as iPhone 17 or 17 Pro
   - an iPad (or Simulator), any recent model
   - an Android phone and an Android tablet (or emulators)
2. Sign in with the review accounts and set up each screen as described in the
   `how` field of `shots.json`. Use only the review family's fictional data.
3. Take full-screen captures (no device frame) and save them as:
   - `captures/phone/01-lesson.png` ... `08-calm.png` (iPhone)
   - `captures/tablet/01-lesson.png` ... `08-calm.png` (iPad)
   - `captures/android-phone/...` and `captures/android-tablet/...` (Android, tablet in portrait)

   `capture/capture.sh` scripts the shots that work from the review family's
   standing data (06 Care team, 08 My Learning Setup) with Maestro, including
   the clean status bar. Other shots still need the screen set up by hand.
   iPhone and Android phone captures can share `captures/phone/` if the screens
   look the same. Keep the important content in the top 80% of each capture;
   the frame may crop the very bottom.
4. Run:

   ```
   pip install playwright pillow
   python -m playwright install chromium
   python compose.py --feature
   ```

5. Upload from `out/`:

   | Folder | Store slot | Size |
   | --- | --- | --- |
   | `ios-iphone-6_3/` | App Store, iPhone with Dynamic Island (medium display), required | 1206 x 2622 |
   | `ios-iphone-6_9/` | App Store, iPhone with Dynamic Island (large display), optional | 1320 x 2868 |
   | `ios-ipad-13/` | App Store, iPad 13-inch, required because the app supports iPad | 2064 x 2752 |
   | `play-phone/` | Google Play, phone screenshots | 1080 x 1920 |
   | `play-tablet-10/` | Google Play, 10-inch tablet screenshots | 1440 x 2560 |
   | `play-feature-graphic-1024x500.png` | Google Play, feature graphic | 1024 x 500 |

`python compose.py --previews` also renders red-labelled PREVIEW frames for any
missing capture into `out/_preview/`. Never upload those.

## Rules for the captures

- Show the app in use, not the sign-in screen or a splash screen.
- Show only features the reviewer can reach with the review accounts.
- Do not capture the homework "Show the full solution" view; the listing says
  the helper guides step by step.
- Delete shot 07 (holiday plan) from `shots.json` if the review family cannot
  show a holiday plan during review.
- No real children's names, faces or data.
