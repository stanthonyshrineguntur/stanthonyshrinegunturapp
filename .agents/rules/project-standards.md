# St. Anthony Shrine, Guntur — Project Standards

## 1. Bilingual Typography & Website-Aligned Design
- **Primary language:** Telugu (`te`), paired with English (`en`) via `data/manifest.json` (`paired_slugs`).
- **Website-exact fonts:** Use `Lora` (`Lora_600SemiBold`, `Lora_700Bold`) for English headings, `GentiumPlus` (`GentiumPlus_400Regular`, `GentiumPlus_700Bold`) for English body text, `Ramaraja_400Regular` for Telugu display headings, and `Mandali_400Regular` + `NotoSansTelugu` (`600SemiBold`, `700Bold`) for Telugu prayers and UI labels.
- **Website-exact colors:** Restrict UI surfaces and accents to the live site's palette (`#000000`, `#FFFFFF`, `#212121`, `#98681C` antique gold, and `#980000` maroon) across both **Light Mode** and **Dark Mode** (with an in-app Sun/Moon toggle + System/Light/Dark selector).
- **Line-height rule:** Every text style rendering Telugu script MUST set `lineHeight` to at least `1.6 * fontSize` (and avoid restrictive fixed heights or `overflow: hidden` vertically) so Telugu vowel marks (*ottulu* / *gunintalu*) never clip on Android or iOS.
- **Language switch:** Keep the persistent `తెలుగు | EN` pill visible in the header and preserve page context by navigating directly to `paired_slugs[currentId]` when switching languages inside a reader screen.

## 2. Official Scraped Shrine Logo & Image Archiving
- **Logo source of truth:** Never replace `data/assets/shrine-logo.png` with synthetic placeholder icons. Always generate it dynamically from the live website header logo (`a.GAuSPc img.lzy1Td` / `img[role="img"][aria-label="Site home"]`, falling back to `link[rel*="icon"]`) and sync copies into `mobile/assets/images/`.
- **All site images archived:** Every `<img>`, CSS hero/section `background-image`, and site icon discovered during crawling must be downloaded to `data/assets/` using deterministic content-byte hashes (`sha256[:16]`) so rotated Google Sites image tokens do not cause duplicate downloads or spurious diffs.
- **OTA + Offline parity:** Bundle `data/*.json` and `data/assets/*` for offline use, and resolve newly added remote images dynamically from `EXPO_PUBLIC_DATA_BASE_URL` when a remote sync brings new assets.

## 3. OS-Adaptive UI & Motion
- **iOS (`Platform.OS === 'ios'`):**
  - Use `NativeTabs` (`expo-router/native-tabs`) with `minimizeBehavior="onScrollDown"`.
  - Wrap floating headers, search bars, and language switchers in `<GlassView glassEffectStyle="regular" isInteractive>` from `expo-glass-effect` guarded by `isLiquidGlassAvailable()`, falling back to `BlurView`.
  - Use smooth native iOS deceleration curves, interactive edge-swipe back gestures (`gestureEnabled: true`, `fullScreenGestureEnabled: true`), and light `expo-haptics` feedback.
- **Android (`Platform.OS === 'android'`):**
  - Render Material 3 Expressive tonal elevated cards (`borderRadius: 24`), `android_ripple` press feedback, warm shrine maroon (`#980000`) & gold (`#7f6000`) accents, and a floating Material 3 bottom pill navigation bar.
  - Use `react-native-reanimated` spring physics (`withSpring`) for card entrances and shared-axis transitions.
- **Accessibility:** Respect `AccessibilityInfo.isReduceMotionEnabled()` and provide adjustable reader font sizes (`A- / A+`).

## 4. Content Sync & Change Detection
- `scraper/scrape_site.py` must run headlessly against `https://www.stanthonyshrineguntur.com`, expand every collapsed `[role="button"][aria-expanded="false"]` accordion before extraction, and only mutate `data/manifest.json` timestamps when `content_hash` changes.
- `.github/workflows/sync-content.yml` runs on schedule and `workflow_dispatch` to auto-commit changes in `data/` whenever the site updates.
