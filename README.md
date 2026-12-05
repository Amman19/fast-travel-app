# FAST TRAVEL – Smart University Bus Route and Schedule Information System

CS3014 Applied Human Computer Interaction · Project Phase 4 · Fall 2026 · Group 5F

The working app for the FAST TRAVEL hi-fi design: a mobile web app built to the 360 × 800
Android frame of the Figma file, and the API server and database behind it.

- **Front end:** React 18, Vite 5, React Router 6. Same colours, type, spacing and components as the Figma "Design System" page.
- **Back end:** Node.js with Express 5.
- **Database:** SQLite through Node's built-in `node:sqlite`, so there is nothing native to compile.

## Install and run

You need Node.js 22.13 or newer (Node 24 LTS recommended).

```bash
npm install
```

Then run the server and the app in two terminals:

```bash
npm run server     # API on http://localhost:3001/api
```

```bash
npm run dev        # app on http://localhost:5173, forwards /api to the server
```

On the first start the server creates `server/data/fast-travel.db` and fills it from
`server/seed.json`. To start from a clean database, delete that folder. A database made by an
older version gets the new evening trips added when the server starts.

To run everything as one process, as it would be hosted:

```bash
npm start          # builds the app into dist/ and serves app + API on http://localhost:3001
```

To test on a phone, open the "Network" address Vite prints while the phone is on the same
Wi-Fi. You can also use your browser's device toolbar at 360 × 800.

## Hosting

- **One host (simplest):** put the whole folder on Render, Railway or a VPS and run `npm start`.
  Set `DEMO=0` to turn off the demo switches and the reset endpoint.
- **Split hosting:** host the server as above, then build the app with
  `VITE_API_URL=https://your-server npm run build`. Put `dist/` on GitHub Pages or Netlify.
  Set `CORS_ORIGIN=https://your-pages-address` on the server.

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | 3001 | Server port |
| `DB_FILE` | `server/data/fast-travel.db` | SQLite file (`:memory:` for a throwaway database) |
| `DEMO` | on | `0` turns off demo switches and `POST /api/demo/reset` |
| `CORS_ORIGIN` | `*` | Address allowed to call the API |
| `VITE_API_URL` | same address | Where the built app sends API calls |
| `ANTHROPIC_API_KEY` | not set | Turns on Claude answers in the chatbot. Without it the chatbot uses its rules |
| `CHAT_MODEL` | `claude-opus-5-5` | Claude model for the chatbot |
| `CHAT_TIMEOUT_MS` | 2500 | How long to wait for Claude before using the rule answer (FR-07 asks for 3 seconds) |
| `CHAT_AI` | on | `0` keeps the chatbot on rules even when a key is set |
| `DEMO_STUDENT_PASSWORD` | random | Password of the test student 24F-0001 |
| `DEMO_ADMIN_PASSWORD` | random | Password of the test admin 00T-0001 |

## Test logins

These accounts, and the bus drivers and their numbers, are test data in `server/seed.json`. They are not real people. Passwords are
stored as salted scrypt hashes.

| Role | Roll number | Password comes from |
|---|---|---|
| Hostel student | 24F-0001 | `DEMO_STUDENT_PASSWORD` |
| Transport office admin | 00T-0001 | `DEMO_ADMIN_PASSWORD` |

No password is written in the code. Set both variables before the first start (see `.env.example`), for example
`DEMO_STUDENT_PASSWORD=... DEMO_ADMIN_PASSWORD=... npm start`. If one is not set, the server makes a random
password for that account and prints it once in its log. The accounts are made only when the database is new, so delete
`server/data/` (or use `POST /api/demo/reset`) after changing them.

Searching for buses and the chatbot need no sign-in. New student accounts made on the
Create Account screen are saved in the database.

## API

All routes are under `/api` and send and receive JSON. Routes marked 🔒 need
`Authorization: Bearer <token>` from sign-in. Sessions end after 30 minutes without a request.

| Method and path | Who | What it does |
|---|---|---|
| `GET /health` | anyone | Server is up |
| `GET /stops?q=` | anyone | Stop suggestions while typing (S-03) |
| `GET /stops/suggested?q=` | anyone | Closest stops and famous places for a misspelt search (S-09) |
| `GET /search?q=&mode=stop\|destination` | anyone | Buses for a stop, sorted by the next bus (S-04) |
| `GET /buses/:number` | anyone | Route, stops, offsets and timings (S-05 to S-07) |
| `GET /announcements` | anyone | Announcements, newest first (S-02, S-10) |
| `POST /admin/announcements` | 🔒 admin | Posts an announcement `{ title, body }` (S-27) |
| `DELETE /admin/announcements/:id` | 🔒 admin | Deletes an announcement (S-27, after a confirmation dialog) |
| `POST /chat` | anyone | Chatbot answer `{ text, bus?, link?, source, ms }`; `source` is `claude` or `rules` (S-08) |
| `POST /auth/signin` | anyone | Returns `{ token, user }` (S-21) |
| `POST /auth/signup` | anyone | Creates a hostel-student account (S-22) |
| `POST /auth/signout` | 🔒 | Ends the session |
| `GET /me` | 🔒 | The signed-in user |
| `GET /shuttle` | anyone | Whether registration is open, and for which Friday |
| `POST /shuttle` | 🔒 student | Registers yourself for this Friday (S-12) |
| `POST /tickets` | 🔒 hostel student | Pays for a ticket; creates it as pending (S-15) |
| `GET /tickets` | 🔒 | Your tickets (S-17) |
| `GET /tickets/:id` | 🔒 owner or admin | One ticket (S-18, S-20) |
| `GET /admin/tickets` | 🔒 admin | All ticket requests (S-19) |
| `POST /admin/tickets/:id/decision` | 🔒 admin | `{ status: "confirmed" }` or `{ status: "rejected", reason }` (S-20) |
| `POST /reports` | anyone | Report wrong information about a bus (S-23) |
| `GET /admin/reports` | 🔒 admin | All problem reports (S-26) |
| `POST /admin/reports/:id/resolve` | 🔒 admin | Marks a report resolved (S-26) |
| `GET /buses`, `GET /stops/all` | anyone | All buses with drivers and morning and evening trips; every stop (S-02, S-24, S-25) |
| `POST /admin/buses` | 🔒 admin | Adds a bus route (S-25) |
| `PUT /admin/buses/:number` | 🔒 admin | Replaces a bus's stops, minutes, morning `departures`, evening `returns` and driver (S-25) |
| `DELETE /admin/buses/:number` | 🔒 admin | Deletes a bus route (S-25, after a confirmation dialog) |
| `POST /demo/reset` | anyone, demo mode only | Puts the seed data back |

Errors come back as `{ error, message, fields? }`:

| Status | `error` values |
|---|---|
| 400 | `validation` |
| 401 | `auth`, `session` |
| 402 | `payment` |
| 403 | `forbidden` |
| 404 | `not_found` |
| 409 | `exists`, `duplicate`, `closed`, `decided` |
| 500 | `server` |

### Rules the server enforces

- Roll number `24F-0001` format, 11-digit `03…` mobile numbers, names with letters only, and passwords of at least 8 characters.
- Tickets:
  - Only hostel students can buy them.
  - Only for the next 7 days, never Friday.
  - One ticket per day; a rejected ticket can be bought again.
- Friday shuttle:
  - Open from Saturday until Thursday 6 PM.
  - A student can register only themselves; registering again updates the entry.
- Admin decisions:
  - Only a pending ticket can be decided, so two admins cannot overwrite each other.
  - A rejection needs a reason of at most 120 characters.
- Students can see only their own tickets.
- Routes:
  - A route needs 2 to 20 different stops, with minutes starting at 0 and going up (at most 240).
  - Morning and evening times are written as HH:MM and must not repeat.
  - The driver needs a name and an 11-digit number.
- Reports need a type; "Something else" also needs a comment of at most 300 characters.
- Announcements need a title of at most 60 characters and text of at most 300.

### What is still simulated

- **Payment gateway:** the server waits like a gateway and always accepts, except the test
  wallet number `03000000000`, which is declined. No JazzCash, Easypaisa or card merchant
  account is connected, and no money moves.
- **Chatbot:** without an API key it answers from rules built on the route data in the database
  (bus times, evening trips, which bus goes where, stops, journey length, drivers, tickets, shuttle).
  With `ANTHROPIC_API_KEY` set on the server, Claude answers from the same timetable; if Claude
  takes longer than `CHAT_TIMEOUT_MS`, refuses or fails, the rule answer is sent instead, so a
  reply always comes within 3 seconds. The key stays on the server and is never sent to the phone.
- **Ticket alerts:** the student sees the new ticket status in the app. No SMS or push message is sent.
- **Live bus positions:** not built. Timings come from the timetable.

## Checking the chatbot (FR-07)

With the server running on fresh seed data, run:

```bash
npm run check:chat
```

It asks 14 questions about the seed timetable, then prints each answer, whether it is right, and how long it took. It passes when every answer is right and none takes more than 3 seconds. Today, on rules, all 14 are right in under 40 ms. Run it again after setting an API key to check Claude's answers.

## Showing the error and empty states (demo switches)

Profile → Settings has switches. "Simulate no internet" and "Simulate server error" stop
requests in the app before they are sent. The others ask the server to behave in a set way,
and only work while the server is in demo mode.

| Switch or input | What it shows |
|---|---|
| Simulate no internet (or turn off Wi-Fi, or stop the server) | The offline states: <br>• toast on Home and Search <br>• error blocks on S-04 to S-07 and S-19 <br>• "You're offline" (AW-02) <br>• chatbot error reply |
| Simulate server error | "Something went wrong on our side" (AW-03) |
| Decline every payment, or wallet number 03000000000 | "Payment failed" (S-16) |
| Keep shuttle registration open | Lets you register outside Saturday to Thursday 6 PM |
| Hide announcements | Empty Announcements screen (S-10) |
| End my session now | "Your session has ended" (AW-04). The server also ends sessions after 30 minutes. |
| Search "Peoples Colny" | Empty results, then Suggested Stops (S-09) |
| Bus 4 | No timings today (S-05 empty state) |
| Buy a second ticket for the same day | "You already have a ticket for this day" on S-16 |
| Reset demo data | Puts the seed tickets back on the server, and signs you out |

## Where things are

| Path | What it holds |
|---|---|
| `server/index.js` | Express API: routes, sessions, role checks, validation |
| `server/db.js` | SQLite schema, seeding, password hashing |
| `server/seed.json` | Stops, buses, timings, announcements and test accounts |
| `shared/rules.js` | Validation rules and dates, used by both app and server |
| `shared/transit.js` | Next-bus times, search, suggestions and the chatbot, run by the server |
| `src/api.js` | The app's API client |
| `src/store.js` | What the app keeps on the phone: sign-in token, settings, ticket cache |
| `src/styles.css` | Design tokens (colours, spacing, radii) copied from the Figma Design System page |
| `src/components.jsx` | One component per Figma component set |
| `src/screens/` | One file per area; screen IDs (S-01 to S-27, AW-01 to AW-05) are in comments |
| `src/screens/Manage.jsx` | Admin screens Manage Routes (S-24), Edit Route (S-25), Problem Reports (S-26) and Post Announcements (S-27) |
| `server/ai.js` | Claude answers for the chatbot, with the 3-second fallback to rules |
| `scripts/check-chat.js` | The FR-07 accuracy and speed check |
| `src/i18n.js` | Urdu labels for navigation, Home and Profile |

## Database tables

| Table | Holds |
|---|---|
| `stops` | Stops on the bus network |
| `buses` | Bus routes, with the driver's name and number |
| `reports` | Wrong timings, stops or driver details reported by students, and whether they are resolved |
| `bus_stops` | Each bus's stops in order, with minutes from its first stop |
| `departures` | Each bus's morning departure times from its first stop |
| `returns` | Each bus's evening departure times from FAST Campus; the bus runs its stops backwards |
| `famous_places` | Famous places and their nearest stop |
| `announcements` | Transport office announcements, posted by the admin |
| `users` | Accounts, with role and hostel flag |
| `sessions` | Sign-in tokens, with last-seen time |
| `tickets` | Bought tickets, with status, admin reason and decision time |
| `shuttle_registrations` | Friday shuttle registrations, one per student per Friday |

## Who built what

| Member | Roll number | Part of the app |
|---|---|---|
| Mohammad Amman | 24F-0510 | Design tokens and shared components (`styles.css`, `components.jsx`), Home and Announcements |
| Mohsin Ashfaq | 24F-0629 | Search, results, bus details, route map, stop list, suggested stops, chatbot |
| Muaaz Saleemi | 24F-0582 | Accounts, tickets, payment, admin portal, app-wide states, API server and database, README |

The group should edit this table so it matches who actually built each part.

## Credits

- Icons: Material Icons by Google, Apache License 2.0
- Fonts: Inter by Rasmus Andersson and Noto Nastaliq Urdu, SIL Open Font Licence, loaded from the `@fontsource` packages
- Libraries: React 18, React Router 6, Vite 5, Express 5, qrcode, Anthropic SDK (`@anthropic-ai/sdk`)
- AI declaration: the app and server code were written with Claude (Anthropic) from the group's Figma design and Section 4 screen specifications, and then reviewed and tested by the group.
