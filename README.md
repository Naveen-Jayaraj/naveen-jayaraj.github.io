# Naveen Jayaraj — Portfolio

Naveen Jayaraj’s portfolio with project screenshots, a working analog clock, and a ten-second timing challenge. Static HTML, CSS, and JavaScript, ready for GitHub Pages.

## Start the workbench

```sh
npm ci
npm run dev
```

Open **http://127.0.0.1:4173**. The development server listens on localhost only. VS Code Live Server also works. The checked-in assets can be served directly without a build step.

After changing Tailwind utility classes, regenerate the local stylesheet:

```sh
npm run build
npm run check
```

Commit `assets/css/utilities.css` with the source when publishing to GitHub Pages.

## Things to turn, press, and try

- **The clock:** India Standard Time, driven by the browser’s system clock. The second hand ticks; the surrounding gear moves slowly.
- **Clock controls:** opt-in tick audio and an animation switch. Audio starts only after a click, pauses in background tabs, and stays silent during the timing challenge.
- **Projects:** the first three visible projects appear as selector buttons in saved order, with one project displayed at a time. “Show all projects” expands the remaining projects below. Hidden projects are excluded. Screenshots have a slight tilt and open at full size when clicked.
- **The ten-second challenge:** start, count, and stop. The display hides after three seconds. Timing uses `performance.now()`; the closest attempt is saved locally. Reset cancels an attempt. There is a 30-second limit.
- **The terminal:** press `>_` or Ctrl/Cmd + K. `help` lists commands. Tab completes input, arrows recall history, and Escape closes the dialog.
- **The drawers:** certificates and blog posts sit inside expandable sections. Project stories include actual app screenshots.

Reduced-motion preferences turn ambient motion off by default. The motion switch freezes the clock hands and decorative animation while the digital time remains current. Project content is readable with JavaScript disabled, and static fallbacks survive external-service failures.

## Project structure

```text
.
├── index.html                 Public portfolio entry point
├── admin.html                 Settings entry point
├── resume.pdf                 Stable public resume URL
├── assets/
│   ├── css/
│   │   ├── portfolio.css      Portfolio styles and responsive layouts
│   │   ├── admin.css          Plain settings styles
│   │   ├── blog-content.css   Shared article typography
│   │   └── utilities.css      Generated Tailwind output
│   ├── js/
│   │   ├── portfolio.js       Terminal, theme, navigation, contact
│   │   ├── studio.js          Clock, project selector, timing game
│   │   ├── public-cms.js      Public database content rendering
│   │   ├── admin.js           Authenticated settings and editors
│   │   └── shared/
│   │       ├── cms.js         Connection and safe DOM helpers
│   │       ├── skills.js      Skills normalization and shared state
│   │       └── blog-content.js  Article renderer
│   └── images/
│       ├── branding/          Logo and theme variants
│       └── projects/          Static project screenshots
├── styles/tailwind.css        Tailwind source
├── scripts/                   Preview server and source checks
├── tests/                     Browser and mocked CMS workflow tests
├── supabase/migrations/       Database setup SQL
├── tailwind.config.cjs        Utility scan paths and theme settings
└── package.json              Build, preview, checks, and tests
```

The HTML pages and resume stay at the root to preserve their public URLs. Browser scripts and styles are grouped under `assets/`; reusable code lives under `assets/js/shared/`. Edit `styles/tailwind.css` and rebuild instead of editing the generated utility stylesheet. Database changes belong in `supabase/migrations/`, and development utilities belong in `scripts/`.

## Existing content integrations

Supabase configuration, projects, certifications, and image storage are retained. Projects are ordered by `sort_order`, then `id` for a stable tie-break. There are no hard-coded featured project IDs. Successful empty responses display an empty state; connection failures preserve the static project fallback.

Open `admin.html`, click “Admin settings” in the footer, or enter `admin` / `su admin` in the terminal. Terminal admin commands redirect to the same settings page. Sign in with the existing administrator account (`admin@portfolio.local`). An existing authenticated session opens settings directly. The settings page has its own system font and stylesheet, with no clock, animation, portfolio effects, or external font downloads.

General settings edit the profile, about text, name, role, and email. Projects and certifications support adding, editing, hiding, deleting, and ordering with Up/Down buttons. Ordering is saved in a single batch. A failed write keeps the editor open and preserves entered content. Uploaded images are resized to at most 1600px wide and saved as WebP in the existing `portfolio_assets` bucket. Existing table and storage access policies remain responsible for authorizing changes.

### Skills

The Skills panel supports adding, renaming, removing, hiding, and reordering skills, followed by an explicit Save skills action. Public badges and the terminal command use the same saved list. Skills are stored in the existing `portfolio_config.skills_data` field under `portfolio_skills`. The shared adapter reads the legacy tree and preserves its metadata when saving the new list. An explicitly empty list hides the public Skills section. No additional SQL migration is needed.

### One-time blog setup

Run `supabase/migrations/20261214_portfolio_posts.sql` in your project's Supabase SQL Editor. The app's public key cannot create database tables, so this migration must be applied using a database administrator connection. It adds `portfolio_posts` and row-level security: visitors can read published posts; only the existing administrator account can manage posts or read drafts. The migration does not modify existing content tables. If your administrator email changes, update the policy and the account check in `assets/js/admin.js` together.

The Blog settings section provides an editor, summary, preview, draft/publish control, edit, delete, and ordering. Formatting buttons insert headings, bold text, links, and images at the cursor. Images can be uploaded to the existing asset bucket or inserted by URL, with a description/caption. The body stores a small Markdown subset: headings, bold text, inline/fenced code, bullet lists, HTTP(S) links, and embedded images. Existing plain-text posts remain compatible. No additional database migration is needed for images or links.

The first embedded image becomes the post-card cover. “Read post” opens a native dialog with a scrollable article, embedded images, captions, and external links. Escape, the Close button, or clicking outside closes it and restores keyboard focus. Admin preview and the public reader use the same DOM-based renderer; raw HTML is displayed as text, and executable URL schemes are rejected. Drafts are excluded from public queries and protected by database access policies. There are no Hashnode requests or links. Before the initial blog migration is applied, Blog settings shows a setup notice and disables writing; projects and certifications continue to work.

The contact form keeps the existing Formspree endpoint. No live database changes or messages are sent by the test suite.

## Verify

```sh
npm run check
npm test
```

The source check validates JavaScript syntax and local HTML asset paths. Browser tests also check for failed local asset requests. Skills tests cover legacy data, editing, hiding, ordering, removal, failed-save recovery, and matching public/terminal output. Test writes use a mocked database.

On Windows, tests use an installed Chrome if available. Otherwise install Playwright’s browser once with `npx playwright install chromium`. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use a different Chromium binary.

The smoke suite covers 320–1440px layouts, live time, sound and motion, the three-project limit and Show all, timing results/reset, themes, terminal navigation, certificates, no-JavaScript fallbacks, blocked external services, and reduced motion. Settings tests use a stateful mock backend to check sign-in, CRUD, ordering, visibility, uploads, draft/publish flows, failed saves, session restoration, redirect, mobile layouts, missing blog storage, and sign-out. These tests verify client behavior; they do not substitute for applying and verifying database policies. Supabase's browser library is still loaded from its CDN, so tests require internet access.

Screenshots are saved under `portfolio-clockwork-qa` in the operating system’s temporary directory.
