# Minigym

A simple, mobile-first web app for tracking gym sessions for a small family group (Johan, Filip, Ida). Hosted at https://minigym.tid1.org (GitHub Pages). Works on mobile (Android and iPhone, add to home screen) and desktop.

- `index.html` – the entire frontend (vanilla HTML/CSS/JS, no build step, hosted on GitHub Pages)
- `backend/Code.gs` – Google Apps Script web app that reads and writes the Google Sheet

## Architecture & Security

- **Database:** A Google Sheet keeps the raw workout data easily accessible, editable, and exportable across three auto-created tabs:
  - `Sets`: individual logged sets (`id`, `date`, `exercise`, `user`, `weight_kg`, `reps`, `extra`, `created_at`).
  - `Sessions`: daily attendance (`date`, `attendees`).
  - `Exercises`: list of exercises (`name`). You can add, remove, rename, or reorder exercises directly in this tab.
- **Backend:** Google Apps Script Web App deployed with execution set to *"Me"* and access set to *"Anyone"*.
- **Client Security:** The browser never holds Google credentials.
- **Passphrase (TOKEN):** To protect the public Apps Script endpoint, a shared passphrase is stored in Apps Script **Script Properties** (key: `TOKEN`). Requests without a matching token are rejected. The passphrase is entered once per device, saved in `localStorage`, and never committed to the repository.
- **Repository Safety:** The repo is public for GitHub Pages hosting. Neither the Apps Script URL nor the passphrase should ever be committed.

## Google Apps Script Setup & Deployment

1. Create a new Google Sheet (e.g. named `Minigym`).
2. Open **Extensions > Apps Script**.
3. Replace the editor contents with `backend/Code.gs`.
4. Configure the shared passphrase:
   - Click **Project Settings** (the gear icon ⚙️ on the left).
   - Scroll to **Script Properties** and click **Edit script properties** > **Add script property**.
   - Property: `TOKEN`
   - Value: `<your-chosen-passphrase>`
   - Click **Save script properties**.
5. Deploy as a Web App:
   - Click **Deploy > New deployment**.
   - Select type: **Web app** (gear icon next to "Select type").
   - Description: `Minigym Web App`
   - Execute as: **Me** (`your-account@gmail.com`)
   - Who has access: **Anyone** *(essential: if restricted, requests redirect to a Google sign-in page and fail with CORS)*.
   - Click **Deploy**.
   - Review permissions if prompted (**Advanced > Go to Minigym (unsafe) > Allow**).
   - Copy the generated **Web app URL** (ending in `/exec`).

> [!IMPORTANT]
> **Updating Code in Apps Script:**
> When you edit `Code.gs` in the Apps Script editor, changes do **not** take effect on the existing `/exec` URL automatically. You must create a new deployment version:
> Go to **Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy**.

## Connecting the App

### Option A: One-Tap Setup Link (Recommended)
You can pair any phone in one tap by visiting your URL with `#api=...&token=...`:
```text
https://minigym.tid1.org/#api=https://script.google.com/macros/s/<YOUR_DEPLOYMENT_ID>/exec&token=<YOUR_PASSPHRASE>
```
When opened, the app automatically saves the credentials to `localStorage` and immediately clears the hash from the browser's address bar. You can bookmark or add the page to your home screen right after.

### Option B: Manual Setup
1. Open `index.html` locally or visit `https://johantiden.github.io/minigym/`.
2. Click **Connect Google Sheet** (or **Sheet settings** in the footer).
3. Paste your Apps Script `/exec` Web App URL.
4. Enter your shared passphrase (`TOKEN`).
5. Both values are saved in your device's `localStorage` (`gym-api` and `gym-token`) and will sync automatically.

## Technical & Compatibility Notes

- **CORS & Redirects:** Google Apps Script responds to requests with a `302 Moved Temporarily` redirect to `script.googleusercontent.com`. The frontend uses `redirect: "follow"` and sends POST requests with `Content-Type: text/plain;charset=utf-8` to avoid CORS preflight `OPTIONS` requests, ensuring seamless compatibility with Safari on iOS and modern desktop browsers.
- **Numbers & Dates in Sheets:** Dates are stored with text format (`@`) to avoid locale-dependent auto-formatting in Sheets. Weights and reps are stored and parsed cleanly as numbers, accommodating both period and comma decimal separators.
