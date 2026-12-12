# MD TUSHER CHICKEN FARM — GitHub Pages + Drive

This package contains:
- `index.html`, `style.css`, `app.js`, `config.js`: GitHub Pages UI.
- `apps-script/Code.gs`: API backend. Add it to the SAME Apps Script project as your existing `DriveSetup.gs`.
- `cloudflare-worker/worker.js`: CORS bridge between GitHub Pages and Apps Script.

## Important architecture
GitHub Pages is static hosting. It must not contain Drive credentials or the admin password.
The Apps Script backend runs as the Google account owner and writes to the existing Google Drive root and Spreadsheet.
The Cloudflare Worker adds CORS headers so the GitHub Pages site can call the Apps Script web app.

## Existing Drive IDs
Root folder ID: `1i9LUot07DbHW3WNDan1vorPhDWp52ytO`
Spreadsheet ID is read from Script Properties (`FARM_SPREADSHEET_ID`) created by `CREATE_FARM_STORAGE()`.

## Setup

### A. Apps Script backend
1. Open the Apps Script project where `DriveSetup.gs` was installed.
2. Add a new file named `Code.gs`, paste `apps-script/Code.gs`.
3. In `Code.gs`, replace `ADMIN_PASSWORD = "CHANGE_ME_AFTER_SETUP"` with a strong unique password (12+ characters).
4. Save, select `ONE_TIME_SET_ADMIN`, click Run, and authorize.
5. After successful run, change the source constant back to `"CHANGE_ME_AFTER_SETUP"` and Save. The hash stays in Script Properties.
6. Run `UPGRADE_CHICKEN_PUBLIC_FIELDS` once.
7. Deploy > New deployment > Web app. Execute as: Me. Access: choose the narrowest option that still allows your Worker/site to call it. Copy the `/exec` URL.
8. After every backend change, create a new deployment version or edit the deployment to use the latest version.

### B. Cloudflare Worker
1. Create a Worker named `md-tusher-farm-api`.
2. Paste `cloudflare-worker/worker.js`.
3. In Worker Settings > Variables and Secrets, add secret `GAS_URL` = Apps Script `/exec` URL.
4. Add variable `ALLOWED_ORIGIN` = your exact GitHub Pages origin, e.g. `https://YOUR-USERNAME.github.io` (or `*` only while testing).
5. Deploy and copy the Worker URL.

### C. GitHub Pages
1. Upload `index.html`, `style.css`, `app.js`, `config.js` to the root of your repository.
2. Open `config.js` and set `API_URL` to your Worker URL.
3. Commit changes. Enable GitHub Pages from repository Settings > Pages if not already enabled.
4. Open the Pages URL and test API status, Admin Login, then create a chicken record.

## Public chicken profiles
The admin can set `Public_Profile` to `YES` and add `Public_Description` in the Chicken Registry. Only those selected records are returned by the public profile endpoint. Do not put private health, finance, or personal details in the public description.

## Upload limits and privacy
- Images are resized in the browser (max dimension 1800px, JPEG quality 82) before upload.
- Backend rejects files larger than 8 MB.
- Accepted MIME types: JPG, PNG, WEBP, MP4, PDF.
- Files are private in Drive by default. A private Drive URL is not automatically viewable by public website visitors. To display a public profile image publicly, implement an explicit publication step that shares only that chosen image or serves a safe thumbnail endpoint. Do not make the whole farm folder public.
- Very large videos are not suitable for Apps Script request payloads. Use a separate resumable upload service for large video files.

## Database compatibility note
The code uses your existing sheet names and IDs. It does not delete existing records. New records are appended or updated by ID.
The profile's public fields are added by `UPGRADE_CHICKEN_PUBLIC_FIELDS`.
The existing DriveSetup sheets do not yet include dedicated weight-history or per-chicken feed-consumption tabs; those can be added as a safe schema migration in a later release.

## Security note
The current login is a single-admin password session stored in Apps Script Cache (6 hours). Cache can expire earlier. For multi-admin access, Google identity-based access and role permissions should be added. Protect the Apps Script project and Cloudflare Worker settings. Never commit passwords, tokens, or service credentials to GitHub.
