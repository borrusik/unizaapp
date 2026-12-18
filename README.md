# 🎓 UNIZA Student

**Modern, fast, and secure web application for students of the University of Žilina (UNIZA).**

This project was born out of the need to unify the most important student systems into a single, clean, and modern interface. The application combines **Vzdelávanie** (schedule, grades, subjects), **WebKredit** (daily menu and ISIC card balance), and **UNIZA Student Mail**.

---

## 🌟 Main Features

*   **📅 Schedule** — A clear list of lectures, practicals, and labs divided by day. No complex tables, just what's ahead of you today.
*   **🎓 Grades and Subjects** — Quick overview of evaluations, earned credits (ECTS), and grade point average, including previous academic years exposed by Vzdelávanie.
*   **📝 Exam and exercise sign-up** — All terms from enrolled subjects, split into exams and exercises (cvičenia), with your own terms, full and closed ones marked. Signing up inside the app stays off until `ENABLE_AIVS_EXAM_ACTIONS=true`; meanwhile each open term links to Vzdelávanie.
*   **🏠 Dormitory** — Block, room, charged and paid amounts and the ROZDIEL balance from Vzdelávanie, the official payment details for UZ Veľký Diel and UZ Hliny with copy buttons, the appliance price list and the eMANY wallet where appliance fees are paid.
*   **🍔 Canteen (Strava)** — Public menus for multiple days and every WebKredit canteen/serving point, plus authenticated ISIC balance and transaction history.
*   **✉️ Student Mail** — Integrated IMAP inbox and folders, search, safe message rendering, attachments, flags, and SMTP composition without opening Roundcube. *Temporarily disabled (`INTERNAL_MAIL_ENABLED` in `src/lib/features.ts`) while it is being optimized; students use the official webmail meanwhile.*
*   **📱 PWA (Progressive Web App)** — Add the app to your phone's home screen (iOS and Android) and use it like a native application.
*   **🌍 Multilingual** — Slovak, English, Ukrainian, and Russian interfaces.
*   **🌙 Dark Mode** — The interface automatically adapts to your device's system appearance settings.

## 👀 Demo Mode

The **Try the demo** button on the sign-in page opens the app with invented data (timetable, grades, exams, canteen menu and balance). Demo mode never contacts Vzdelávanie or WebKredit, and changes such as exam registration or meal orders are not sent. It is also how the PWA store screenshots in `public/screenshot-*.png` are produced.

## 🔐 Privacy and Security

The security of your sensitive data is the top priority. The application is designed to protect your information:

1.  **Encrypted sign-in:** Credentials are never stored in a database or in plaintext. When `UNIZA_SESSION_SECRET` is configured, the email and password are encrypted with authenticated AES-256-GCM in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie. The cookie lasts only for the browser session unless the user keeps automatic sign-in on (the default), which keeps it for 30 days after the last visit. Without this secret, IMAP/SMTP mail is disabled and only current upstream sessions are retained.
2.  **Direct connection:** The server connects only to allow-listed official UNIZA hosts. Subject and Moodle links are validated before they can be fetched or opened.
3.  **Private student data:** The last loaded pages are kept in the browser so a reopened app shows them at once: in `localStorage` with automatic sign-in, otherwise in `sessionStorage`, which the browser drops with the tab. Sign-out, a new sign-in and an expired session wipe them.
4.  **Modern protection:** The codebase includes a nonce-based CSP, HSTS, strict cookie settings, request timeouts, response-size limits, and login rate limiting.
5.  **Google Analytics:** The project uses anonymized traffic analytics without intentionally sending student records or login fields.

## Configuration

Create `.env.local` for local development and configure the same variable in the production hosting environment:

```dotenv
UNIZA_SESSION_SECRET=replace-with-at-least-32-random-characters
```

Optionally set `CRON_SECRET` to allow the scheduled forced refresh of Instagram menus (`GET /api/instagram/refresh`); without it that endpoint only answers the read-only `?status=1` check and signed POST ingests.

Use a cryptographically random value and do not commit it. Rotating the value safely invalidates all saved automatic-login cookies. The repository includes `.env.example` as a template.

The app integrates with these official systems and public resources:

* **Vzdelávanie** (UNIZA's study information system) for subjects, grades, profile data, schedules, and the official list of available academic years.
* **Moodle** through the per-subject links issued by Vzdelávanie; direct Moodle login is intentionally not attempted.
* **WebKredit** for the authenticated balance and transaction history, and its public menu API for canteen menus, allergens, closures, and serving-point selection.
* **UNIZA Student Mail** through TLS-secured IMAP (`mail.stud.uniza.sk:993`) and authenticated SMTP (`mail.stud.uniza.sk:465`); credentials and message bodies remain server-side except for the messages explicitly shown to the signed-in user.
* **Menza UNIZA** as the human-readable official menu fallback when WebKredit is unavailable.
* **UNIZA academic calendar, campus map, and Helpdesk** through verified official links in the profile.

## 🛠 Built With

This application is built using a modern technology stack:
*   **Next.js** (App Router & Server Actions)
*   **React**
*   **TypeScript**
*   **Cheerio, ImapFlow, Nodemailer & MailParser** (for UNIZA integrations)
*   **Vercel** (hosting platform)

---
*Developed with ❤️ for UNIZA students.*
