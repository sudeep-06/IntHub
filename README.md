# IntHub

**A free internship and job finder that pulls live listings, ranks them by your skills, and lets you save jobs and track applications, all in your browser.**

🔗 **Live site:** `https://YOUR-USERNAME.github.io/YOUR-REPO/`

---

## Screenshots

<table>
  <tr>
    <td align="center"><b>Jobs</b><br><img src="jobs.jpg" width="220" alt="Jobs tab with search and job cards"></td>
    <td align="center"><b>Saved</b><br><img src="saved.jpg" width="220" alt="Saved jobs tab"></td>
  </tr>
  <tr>
    <td align="center"><b>Applications</b><br><img src="applications.jpg" width="220" alt="Application tracker with status counts"></td>
    <td align="center"><b>Profile</b><br><img src="profile.jpg" width="220" alt="Profile page with name, skills and resume link"></td>
  </tr>
</table>

---

## Features

- **Live job search:** current openings from Remotive and Arbeitnow, with keyword and remote-only filters.
- **Clean job cards:** title, company, location, tags (New Job, Remote, source), job type and a green **Apply Now** button. Tap the arrow to read a short description.
- **Skill matching:** add your skills once and every listing shows a match percentage. Best matches appear first.
- **Saved jobs:** bookmark listings to review later.
- **Application tracker:** mark each application as `applied`, `interviewing`, `accepted` or `rejected`, with a count per status.
- **Profile:** store your name, skills and resume link.
- **Private by design:** no sign-up, no server and no tracking. Your data stays in your browser.
- **Mobile friendly:** built for phones first, with automatic light and dark mode.

---

## Deploy your own copy (about 2 minutes)

No coding or installs needed. You can do all of this from a phone or a computer.

1. On GitHub, tap **New repository**. Name it (for example `inthub`) and set it to **Public**.
2. Tap **Add file → Upload files** and add these files:
   - `index.html`
   - `README.md`
   - `jobs.jpg`, `saved.jpg`, `applications.jpg`, `profile.jpg`
3. Tap **Commit changes**.
4. Go to **Settings → Pages**.
5. Under **Source**, choose **Deploy from a branch**. Select branch **main** and folder **/ (root)**, then tap **Save**.
6. Wait about a minute. Your site will be live at `https://YOUR-USERNAME.github.io/YOUR-REPO/`.

To update the site later, upload a new `index.html` with the same name. Pages redeploys automatically.

## Run it locally

Download `index.html` and open it in your browser. An internet connection is needed to load job listings.

---

## How it works

| Part | Details |
|------|---------|
| Job sources | [Remotive](https://remotive.com/api/remote-jobs) and [Arbeitnow](https://www.arbeitnow.com/api/job-board-api) public APIs, called directly from the browser |
| Matching | Each listing is checked for your skills in its title, tags and description. The match is the share of your skills found |
| Storage | Browser `localStorage` (profile, saved jobs, applications) |
| Stack | One HTML file: plain HTML, CSS and JavaScript. No frameworks, no build step |

## Privacy and security

- Your data never leaves your device. There is no account system and no database.
- The page's Content Security Policy only allows network requests to `remotive.com` and `www.arbeitnow.com`.
- All job text is inserted as plain text, so a malicious listing can't run code on the page.
- Links only open if they start with `http://` or `https://`, and they open with `noopener noreferrer`.
- Use **Profile → Clear my data** to erase everything stored in your browser.

## Limitations

- Data is stored per browser. It doesn't sync between devices, and clearing browser data removes it.
- Listings come only from the two sources above, so results depend on what they publish.
- Some listings don't include a salary or job type. Those show as "Type not listed".
- If a job source blocks browser requests or is down, the Jobs tab shows an error.

## Roadmap ideas

- More job sources
- Export and import your data as a file
- Filters for location and posting date
- Reminders for follow-ups

## Contributing

Issues and pull requests are welcome. The whole app is in `index.html`, so changes are easy to review.

## Disclaimer

Job listings belong to their original sources. IntHub only displays them and links back to the original posting. Always verify an employer before sharing personal information.

## License

MIT. Add a `LICENSE` file to the repo if you want to publish it under this license.
