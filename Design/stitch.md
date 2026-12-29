# Hujii: screen prompts for Google Stitch

## How to use this file

1. Choose **Web** mode for every screen.
2. Create one Stitch project. Paste **Prompt 0** first.
3. Then paste one screen prompt at a time, in order. Each builds on the same design system.
4. Refine with short follow-ups that change one or two things, for example: "Make the table rows more compact" or "Show the empty state".
5. If a screen drifts in style, send: "Apply the Hujii design system from the first screen exactly: same colours, fonts, sidebar and spacing."

## What changed from the first version of this file

This is the v2 design, matching the [multi-tenant rewrite plan](../../../../C:/Users/yamla/.claude/plans/fancy-napping-harbor-of-9b812fdb-a4de-410c-8b19-ac7da3e68e20.md):

- **The employee never sees a Hujii window.** The agent has no UI at all — no first-run notice, no status window, no block toast. All 5 "desktop agent" screens from the first version of this file are removed. Legal disclosure now happens once, at the company level, through the public Terms/Privacy/EULA pages below, not inside the agent.
- **Screenshots and a productivity score are now real features**, not deferred. Person detail and reports show them.
- **Hujii is multi-tenant**: any company signs up, so there are new public marketing/legal pages, a signup flow, and a **super-admin** area above the company console for the platform owner.
- **Billing** (Chapa / SantimPay) is part of the company console.
- Priority marks below mean: **[Phase 1]** core console and agent data (companies, people, devices, activity, block rules). **[Phase 2]** screenshots, productivity, billing, super-admin. Design all of them now; build in that order.

---

## Prompt 0: design system and app shell

```text
Design a desktop web app called "Hujii", a manager console for company computers. Managers use it to see which applications employees have in front, review screenshots as proof of activity, and block distracting or unsafe applications. The tone is calm, factual and respectful. It is a work tool, not a surveillance thriller: no eye icons, spy imagery, hacker aesthetics, neon glows or gradients.

Design system:
- Light theme by default, called "Petrol and Marigold". Page background #F6F8F7, panels #FFFFFF, raised and table header areas #EBF0EF, hairline borders #D7DFDD, input and button borders #768783.
- Text #13201F, secondary text #4E605D.
- Primary petrol #0E6070 (white text on it, hover #0A4A57), used for primary buttons, links, focus and the selected navigation item (petrol text on a #E0EEF0 background).
- Brand marigold #F2B441, used only for the Hujii logo mark. Never for text, buttons or status.
- Status colours, always paired with a text label or icon: online/success green #2A7338 on #E6F2E8, warning amber #8A5700 on #FCF0D8, blocked/destructive red #B3261E on #FBEAE9, offline/neutral grey #4E605D on #EBF0EF.
- Chart series in this order: #0E6070, #B7791F, #6B4E9B, #3F7D4A, #A84B6F, #768783. Always with a legend or labels.
- Dark mode uses the same roles: background #0F1414, panels #161D1D, raised #1F2828, borders #2C3737, text #E8EFEE, secondary #9BADAA, primary #62C3D3 (with #06272D text), success #7BC886, warning #E9B657, danger #F28D85.
- Font Inter for the interface; JetBrains Mono only for device IDs, app file names, block patterns and enrolment codes.
- 8px spacing grid, 14px body text, 10px radius on panels, 8px on inputs and buttons. Flat surfaces separated by borders, not shadows.
- Line icons, one consistent weight. Text contrast at least 4.5:1. Visible focus rings.

App shell: fixed 240px left sidebar with the Hujii wordmark and navigation items Overview, People, Activity, Screenshots, Block rules, Reports, Billing, Settings. The signed-in manager's name and company name sit at the bottom. A slim top bar holds the page title on the left and a server connection status ("Connected", green dot) on the right. Content is max 1200px wide.

First screen: the empty app shell with the Overview page title.
```

---

## Public pages (no login)

### 1. Landing page [Phase 2]

```text
Hujii design system, public marketing page, no sidebar — a simple top bar with the Hujii wordmark, nav links Pricing, Log in, and a primary button "Start free trial".
Hero: headline "Know how your team spends its time at work", subheading "Hujii gives owners activity records, screenshots and a productivity score for every company computer — set up once, no IT babysitting." Primary button "Start free trial", secondary link "See pricing".
Below: three feature cards with icons — "Activity tracking", "Screenshot proof", "App blocking". A closing band with a link "Terms of Service · Privacy Policy · EULA" and a short line: "Hujii is for employers monitoring company-owned equipment. Employee monitoring must be disclosed in your employment agreement; see our EULA."
```

### 2. Pricing [Phase 2]

```text
Hujii design system, public page. Title "Simple per-seat pricing". Three plan cards (Starter, Business, Enterprise) each with a monthly price, a seat range, a feature checklist (activity tracking, screenshots, block rules, productivity reports, priority support), and a primary button "Choose plan" on the middle card marked "Most popular". Footer note: "Billed monthly via Chapa or SantimPay. Prices in ETB and USD."
```

### 3. Terms of Service / Privacy Policy / EULA [Phase 1]

```text
Hujii design system, public legal page, three tabs at the top: "Terms of Service", "Privacy Policy", "End User License Agreement". Plain long-form text layout, max 760px wide, generous line height, a sticky mini table-of-contents on the right. The EULA tab must include a clearly headed section titled "Employee monitoring" stating in plain language: Hujii is installed on company-owned computers at the direction of the employer; it records the active application and window title, periodic screenshots, idle/active time and keystroke/click counts (never keystroke content); it does not display any interface to the person using the computer; the employer is solely responsible for disclosing this monitoring to its employees, including in the employment contract. Include a last-updated date.
```

### 4. Sign up (new company) [Phase 1]

```text
Hujii design system, public page, centred card 420px wide. Title "Create your Hujii account". Fields: Company name, Your name, Work email, Password. A required checkbox: "I confirm I am authorised to deploy employee monitoring at this company and have read the EULA." Primary button "Create account". Small text below: "Already have an account? Log in."
```

### 5. Sign in [Phase 1]

```text
Hujii design system. Sign-in page, no sidebar. A centred card 380px wide with the Hujii wordmark, heading "Sign in to your console", email field, password field with show/hide, primary button "Sign in", and a "Forgot password?" link. Show an inline error under the password field: "Email or password is incorrect." Below the card, small secondary text: "For authorised managers only."
```

---

## Company console

### 6. Overview [Phase 1]

```text
Hujii design system and app shell, "Overview" selected.
Top: four stat tiles in one row: "Online now 18 of 24", "Blocked attempts today 7", "Offline more than 24h 2", "Active block rules 12".
Middle, two columns: left (wider) a bar chart "Active computers by hour, today" from 08:00 to 18:00; right a ranked list "Most used apps today" with horizontal bars: Microsoft Word, Google Chrome, Microsoft Excel, Slack, Visual Studio Code, with hours and minutes.
Bottom: "Needs attention" list with three rows, each with a status label and an action link: a computer offline for 2 days, a computer whose agent is out of date, a block rule that closed apps 5 times today.
```

### 7. People [Phase 1]

```text
Hujii design system and app shell, "People" selected.
Header: title, search field "Search by name or computer", filter chips All / Online / Offline, primary button "Add person".
A table with columns: Person, Computer (monospace device ID, or "Not enrolled yet"), Status (Online green, Idle amber, Offline grey, each with a dot and label), Current app, Last seen, and a row menu.
Eight realistic rows, two of them "Not enrolled yet" with a muted "Generate code" link instead of a status.
```

### 8. Add person / generate enrolment code [Phase 1]

```text
Hujii design system. A modal "Add person" over the People page. Step 1: fields "Full name" and "Work email", primary button "Create and generate code". Step 2 (shown after): a one-time enrolment code in large monospace, "K7F2-9QXM", a copy button, "Expires in 15 minutes", and plain instructions: "Give this code to whoever sets up the computer. Install the Hujii agent, then enter this code once — nothing further is needed on that computer." Footer status: "Waiting for this computer to connect…" with a spinner.
```

### 9. Person detail [Phase 2]

```text
Hujii design system and app shell, "People" selected. Detail page for one person with a breadcrumb "People / Amara Tesfaye".
Header: name, computer ID, status "Online", last seen, secondary buttons "Rename" and "Revoke device".
Tabs: Activity, Screenshots, Productivity.
Activity tab: a date picker defaulting to today, a horizontal day timeline from 08:00 to 18:00 showing coloured segments per application, with gaps labelled "No data", and below it a table of records with Time, App, Window title.
```

### 10. Person detail — Screenshots tab [Phase 2]

```text
Hujii design system and app shell, "People" selected, on the Screenshots tab of a person detail page. Header row: date picker, filter chips All / Interval / On demand / Block event, button "Capture now" with a small camera icon. A responsive grid of screenshot thumbnails, each with a timestamp, a small coloured tag (grey "Interval", petrol "On demand", red "Block event"), and on hover an expand icon. Clicking implied to open a large lightbox view (describe the lightbox as a second screen: full-size screenshot, timestamp, app name, and left/right arrows to step through the day).
```

### 11. Person detail — Productivity tab [Phase 2]

```text
Hujii design system and app shell, "People" selected, on the Productivity tab. A large "Productivity score" ring/gauge for today (e.g. 72%) with "Active 5h 10m of 8h" underneath. A stacked horizontal bar "Productive / Neutral / Unproductive" by category. A small-multiples row of 7 daily gauges for the past week. A note: "Based on active vs. idle time and app category. Keystrokes and clicks are counted, never recorded."
```

### 12. Activity [Phase 1]

```text
Hujii design system and app shell, "Activity" selected.
Header: title "Activity", subtitle "Latest 200 records, newest first", search field "Filter by window title, app or device", button "Refresh".
Three small stat tiles: Records 200, Computers 6, Different apps 14.
A dense table: Time, Person, Device (monospace), Window title (truncated with ellipsis), App (monospace tag). Realistic office window titles.
```

### 13. Block rules [Phase 1]

```text
Hujii design system and app shell, "Block rules" selected.
Header: title "Block rules", subtitle "Matching apps are force-closed on every computer in this company. Unsaved work in them is lost."
An add-rule panel: one text field with placeholder "e.g. steam, discord", primary button "Add rule", helper text "Matches any window title or app name containing this text."
A table: Pattern (monospace tag), Status (Active toggle), Date added, and an always-visible "Delete" button per row.
Seven rows.
```

### 14. Confirm a new rule [Phase 1]

```text
Hujii design system. A modal dialog over the dimmed Block rules page. Title: "Block apps matching "chrome"?". Body: "Any window whose title or app name contains "chrome" will be force-closed on every computer in this company. Unsaved work is lost." An amber warning box: "This is a broad pattern. It may close apps people need for work." Buttons: "Cancel" (secondary) and "Block on all computers" (red).
```

### 15. Reports [Phase 2]

```text
Hujii design system and app shell, "Reports" selected.
Controls: date range picker (default last 7 days), person or team selector, button "Export CSV".
A stacked bar chart of hours per day by application category (Work tools, Communication, Browsing, Other) with a legend. Below it a leaderboard-style table: Person, Active time, Productivity score, Screenshots captured, Block events — sortable by any column.
```

### 16. Billing [Phase 2]

```text
Hujii design system and app shell, "Billing" selected. Current plan card: plan name, seat count, price, "Renews on" date, status badge ("Active" green or "Payment due" amber). A payment method section with provider logos Chapa and SantimPay and a button "Update payment method". An invoice history table: Date, Amount, Status, download link. If payment is overdue, show a red banner at the top: "Payment failed — screenshots and new enrolments are paused until this is resolved."
```

### 17. Settings [Phase 1]

```text
Hujii design system and app shell, "Settings" selected.
Sections as stacked panels: "Data retention" (dropdown: keep activity for 30 / 60 / 90 days, with text explaining older records are deleted); "Productivity categories" (table mapping app names to Productive / Neutral / Unproductive, editable); "Managers" (list with roles and an invite button); "Company" (company name, slug, support contact).
A sticky "Save changes" bar at the bottom.
```

### 18. Empty, loading and error states [Phase 1]

```text
Hujii design system and app shell. Show three states of the Activity table side by side as separate panels: (a) loading with skeleton rows; (b) empty: "No activity yet" with "Records appear here about a minute after a computer connects."; (c) error: "Can't reach the server" with "Check your connection, then try again." and a "Try again" button. The top bar status reads "Disconnected" in red.
```

---

## Super-admin console (platform owner only)

A separate role, same visual system, a differently-labelled shell: sidebar items Companies, Usage, Billing overview, Settings; no "company name" at the bottom, instead "Platform admin".

### 19. Companies list [Phase 2]

```text
Hujii design system. Super-admin shell, "Companies" selected, sidebar reads "Platform admin" at the bottom instead of a company name.
Header: search field "Search companies", filter chips All / Trial / Active / Suspended, stat tiles "Total companies 42", "Active subscriptions 31", "Trialing 8", "Suspended 3".
A table: Company, Plan, Seats used, Status (Active green, Trial amber, Suspended red), Signed up, Last activity, row menu with "Suspend" / "Reactivate".
```

### 20. Company detail (super-admin) [Phase 2]

```text
Hujii design system. Super-admin shell, breadcrumb "Companies / Acme Logistics".
Header: company name, status badge, buttons "Suspend company" (red, secondary) and "Impersonate support view" (secondary).
Panels: "Usage" (seats used of seats purchased, devices enrolled, screenshots this month, storage used), "Subscription" (plan, provider — Chapa or SantimPay — status, next renewal), "Admins" (list of that company's manager accounts with email and last login).
```
