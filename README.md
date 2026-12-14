# St. Anthony Shrine, Guntur — Bilingual Mobile App & Auto-Sync Scraper

Official bilingual (**తెలుగు** + **English**) Android & iOS mobile app for **St. Anthony Shrine, Nagarampalem, Guntur** (`https://www.stanthonyshrineguntur.com`), powered by an automated headless Playwright crawler and GitHub Actions static JSON + asset pipeline.

- **App Display Name:** `St. Anthony Shrine, Guntur`
- **Android Package / iOS Bundle ID:** `com.stanthonyshrine.guntur`
- **Stack:** 100% free & open-source — Python (`playwright`, `beautifulsoup4`, `Pillow`) + GitHub Actions + Expo SDK 58 (`expo-router`, `expo-glass-effect`, `react-native-reanimated`, `Noto Sans Telugu`)

---

## Repository Structure

```text
/
├── .agents/rules/project-standards.md     # Bilingual typography, logo & OS-motion standards
├── .github/workflows/sync-content.yml     # Runs every 4 hours + manual dispatch to sync data/
├── scraper/
│   ├── requirements.txt
│   └── scrape_site.py                     # Playwright crawler, accordion expander, logo & image archiver
├── data/
│   ├── assets/                            # Official scraped shrine-logo.png + all archived site images
│   ├── manifest.json                      # Sync hash, logo path, Annadanam/timings, & te <-> en paired_slugs
│   ├── content_te.json                    # Scraped Telugu pages (16 sections)
│   └── content_en.json                    # Scraped English pages (16 sections)
├── mobile/                                # Expo Router TypeScript app (iOS Liquid Glass + Android Material 3)
├── .gitignore
└── README.md
```

---

## 1. Upload This Project to GitHub

1. Extract `github-ready-project.zip` into a clean folder on your computer.
2. Create a new repository on [GitHub](https://github.com/new) (e.g., `st-anthony-shrine-app`). Do **not** initialize it with an extra README or license if pushing existing files.
3. Open a terminal inside the extracted root folder and push:

```bash
git init
git add .
git commit -m "feat: initial St. Anthony Shrine bilingual mobile app and scraper"
git branch -M main
git remote add origin https://github.com/<YOUR_USERNAME>/<YOUR_REPO>.git
git push -u origin main
```

---

## 2. Enable GitHub Actions Auto-Sync Permissions

The workflow in `.github/workflows/sync-content.yml` checks `https://www.stanthonyshrineguntur.com` every **4 hours** (and on manual run) and commits updated JSON and images to `data/` **only when the site actually changes**.

To allow the workflow to commit updates back to your repository:
1. Open your GitHub repository -> **Settings** -> **Actions** -> **General**.
2. Scroll down to **Workflow permissions**.
3. Select **Read and write permissions** and click **Save**.
4. Go to the **Actions** tab -> **Sync Shrine Website Content** -> click **Run workflow** to test an immediate sync.

---

## 3. Enable Live Over-the-Air (OTA) Content Updates in the App

The app bundles `data/*.json` and `data/assets/*` so it works **100% offline**. To make installed phones automatically pull new prayers, Mass timings, announcements, or Gallery photos in the background whenever GitHub Actions updates `data/`, set `EXPO_PUBLIC_DATA_BASE_URL` before building your `.apk`:

```bash
# Windows PowerShell
$env:EXPO_PUBLIC_DATA_BASE_URL="https://raw.githubusercontent.com/<YOUR_USERNAME>/<YOUR_REPO>/main/data"
```
Or add it inside `mobile/eas.json` under `build.preview.env`:
```json
"env": {
  "EXPO_PUBLIC_DATA_BASE_URL": "https://raw.githubusercontent.com/<YOUR_USERNAME>/<YOUR_REPO>/main/data"
}
```

---

## 4. Build an Installable Android `.apk`

### Option A: Build Automatically on GitHub Actions (Easiest — No Local Tools or Expo Account)
1. Upload this project to your GitHub repository (see Section 1).
2. Open **Actions -> Build Android APK -> Run workflow** (it also runs automatically when you push changes to `mobile/` or `data/`, and automatically wires `EXPO_PUBLIC_DATA_BASE_URL` to your repository's `data/` folder).
3. Once finished, scroll to **Artifacts** on the workflow run page and download **`St-Anthony-Shrine-Guntur-APK`** (`app-release.apk`) to install on any Android phone!

### Option B: Build via Expo EAS Cloud (Play Store / Internal `.apk`)
1. Install Node.js 20+ and the EAS CLI:
   ```bash
   npm install -g eas-cli
   eas login
   ```
2. Install dependencies inside `mobile/`:
   ```bash
   cd mobile
   npm install
   ```
3. Build the Android `.apk` using the `preview` profile (already configured with `"buildType": "apk"` in `mobile/eas.json`):
   ```bash
   eas build -p android --profile preview
   ```
4. Once EAS finishes building in the cloud, download the `.apk` link directly to any Android phone and install it.

### iOS Production Build
```bash
cd mobile
eas build -p ios --profile production
```

---

## 5. Local Development

### Run the Scraper Locally
```bash
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r scraper/requirements.txt
playwright install chromium
python scraper/scrape_site.py
```

### Run the Mobile App Locally
```bash
cd mobile
npm install
npx expo start
```
Press `w` for Web preview, `a` for Android emulator, or scan the QR code with Expo Go.
