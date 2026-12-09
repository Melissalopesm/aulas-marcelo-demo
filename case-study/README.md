# English and Spanish Lessons: booking, students and finances

*[Versão em português](pt-BR.md)*

![Home page with a booking filled in](prints-en/01-home-booking.png)

**A booking and management website for a private language teacher.**
Students pick a language, lesson type, day and time and confirm in a few clicks. The teacher follows the schedule, each student's profile and the month's income from a dashboard of their own.

**Live demo:** https://melissalopesm.github.io/aulas-marcelo-demo/?lang=en
(fictional data; use the bar at the top to view it as a visitor, student or teacher, in English or Portuguese)

---

## Short summary (for a card or cover)

> A complete website for an English and Spanish teacher: online booking, a student area and a teacher dashboard with schedule, students and finances. Compliant with Brazil's data protection law (LGPD) and running entirely on free services.

## Medium summary (for the project description)

> I built this for my brother, an English and Spanish teacher who managed his lessons through WhatsApp messages and scattered notes. Students now book on their own and can see their lessons and payments, while the teacher manages his schedule, students and finances from a private dashboard. The database enforces the rules by itself: no double bookings, no price changes and no access to other students' data. I included a privacy policy, mandatory consent at sign-up and self-service account deletion, as required by the LGPD. Everything runs on free plans (Supabase and Cloudflare).

---

## The problem
- Lessons were arranged one message at a time, with the risk of booking two people in the same slot.
- No single place held each student's history: level, goals, lessons taught, no-shows.
- Payments were tracked from memory or in a separate spreadsheet, with no clear view of who owed money.
- Zero budget: the solution had to be free.

## The solution

**For students**
- Booking in 4 steps: language → lesson type → day and time → confirm.
- Taken slots are crossed out, and who booked them is never shown.
- "My lessons" area: upcoming lessons, cancellation with minimum notice, history, payment status and the teacher's Pix key (Brazil's instant payment system).
- Sign-up with Privacy Policy consent, download of one's own data and account deletion.

**For the teacher**
- **Schedule:** lessons by day, confirming requests, marking "lesson taught" or "no-show" and logging the payment in the same place, plus a shortcut to the student's WhatsApp.
- **Students:** searchable list and an individual profile with level, goal, history and private notes.
- **Finances:** amount received in the month, value of lessons taught, who owes money and a backup as spreadsheets that open in Excel.
- **Settings:** prices, lesson types, weekly teaching hours and days off, without touching code.

## Decisions that made a difference
- **Rules in the database, not just in the interface.** Double bookings, prices and permissions are validated in the database (PostgreSQL with Row Level Security). Even someone tampering with the browser can't get around them.
- **Privacy from the start.** Each student only sees their own data. The public schedule only shows that a slot is taken.
- **LGPD in practice:** a plain-language policy, consent recorded with a date, and data download and deletion by the data subject.
- **Zero cost:** hosting on Cloudflare Pages, database and sign-in on Supabase, email through Gmail. A daily task keeps the free database from going to sleep.
- **Extra security:** security headers (CSP), integrity checks on code loaded from outside and a minimum password length of 8 characters.
- **Built for the people who use it:** plain-language copy, works on phones and adapts to the device's light or dark theme.

## How it was built
- **Front end:** plain HTML, CSS and JavaScript in a single page, with no build step.
- **Back end:** Supabase (PostgreSQL, authentication and row-level access rules).
- **Hosting:** Cloudflare Pages, plus a Cloudflare Worker for the daily task.
- **Process:** developed with AI assistance (Claude Code). I defined the requirements, made the product decisions, tested the student and teacher flows, and handled publishing and configuration.

## What I learned
- Starting with a simple prototype (a page that only composed a WhatsApp message) helped validate the idea before building the full system.
- Accounts and services need to be in the name of whoever owns the project. I lost the first published version when switching accounts and recovered everything because the code was documented. It now lives under version control on GitHub.
- Security and privacy are easier to build in from the start than to bolt on later.

## Next steps
- A live classroom inside the site, with recordings available to the student for 24 hours.
- A custom domain, with emails sent from the teacher's own domain.

---

## Screenshots

The screenshots use **fictional data** (made-up students, lessons and amounts), in the site's own demo mode.

| File | What it shows |
|---|---|
| [01-home-booking.png](prints-en/01-home-booking.png) | Home page with a booking filled in |
| [02-sign-up-with-privacy-consent.png](prints-en/02-sign-up-with-privacy-consent.png) | Sign-up with Privacy Policy consent |
| [03-student-area.png](prints-en/03-student-area.png) | My lessons: upcoming lessons, payments, details and privacy |
| [04-teacher-schedule.png](prints-en/04-teacher-schedule.png) | Teacher dashboard: schedule, pending items and payment logging |
| [05-teacher-students.png](prints-en/05-teacher-students.png) | Student list with level, next lesson and payment status |
| [06-teacher-student-profile.png](prints-en/06-teacher-student-profile.png) | Student profile with private notes and history |
| [07-teacher-finances.png](prints-en/07-teacher-finances.png) | Monthly finances, who owes money and backup |
| [08-teacher-settings.png](prints-en/08-teacher-settings.png) | Prices, weekly teaching hours and days off |
| [09-privacy-policy.png](prints-en/09-privacy-policy.png) | Privacy Policy (LGPD) |
| [10-home-dark-mode.png](prints-en/10-home-dark-mode.png) | Home page in dark mode |
| [11-phone-home.png](prints-en/11-phone-home.png) | Home page on a phone |
| [12-phone-booking.png](prints-en/12-phone-booking.png) | Booking on a phone |
| [13-phone-teacher-schedule.png](prints-en/13-phone-teacher-schedule.png) | Teacher schedule on a phone |

**Suggested order in the portfolio:** 01 (cover) → 12 (phone) → 03 → 04 → 07 → 08 → 02 → 10.

The same screenshots in Portuguese are in [`prints/`](prints/).

## Tags
`UX` · `Product` · `Front end` · `Supabase` · `PostgreSQL` · `Cloudflare` · `LGPD` · `Responsive` · `AI-assisted development`
