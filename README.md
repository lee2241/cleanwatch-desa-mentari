# CleanWatch Desa Mentari

A static field dashboard for the CleanWatch Desa Mentari community litter monitoring project. It helps a team log weekly observations at communal bin points and pedestrian areas, review litter severity and bin fill, record issue reports, and export data for a community cleanliness report.

## Run it

Open `index.html` in a browser, or serve this folder with any static web server. No build step or external JavaScript package is required.

## What it does

- Logs observations by site and date, including severity (0–4), bin fill, waste types, and notes.
- Records litter reports and lets the team mark them resolved.
- Shows site status, recent activity, and a six-week severity chart.
- Exports observations and reports as CSV. JSON backups can be imported and merged across devices by record ID.
- Starts with three clearly labeled placeholder sites; add the real sites after the team's initial assessment.

## Data and deployment limits

**This is a browser-local prototype.** Data is stored in `localStorage` on each device. There is no shared database, login, server, or photo storage. Community reports submitted on different devices do not automatically reach the team. Export a backup before clearing browser data. Do not post a QR code for community reporting until a shared backend is connected and tested.

The site can be hosted as static files, including on GitHub Pages if the repository's visibility and account plan support it. Hosting the static files does not add shared data storage.

## Files

- `index.html` — page structure and forms
- `styles.css` — responsive layout and visual design
- `app.js` — browser-local records, dashboard, import, and export
- `favicon.svg` — project icon
