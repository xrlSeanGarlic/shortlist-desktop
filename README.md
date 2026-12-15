# Shortlist Desktop

[Download for Windows x64](https://github.com/xrlSeanGarlic/shortlist-desktop/releases) · [Build checks](https://github.com/xrlSeanGarlic/shortlist-desktop/actions/workflows/check.yml) · [Employer directory](desktop/companies.json) · [Privacy](#privacy)

Search 100 built-in employers plus newly discovered boards and remote roles, see which of your resumes fits each post and keep track of applications on your PC. The app runs in English and Simplified Chinese. Job search, local matching and tracking work without an AI account.

## Start here

1. Download **Shortlist-Windows-x64.zip** from [Releases](https://github.com/xrlSeanGarlic/shortlist-desktop/releases). Extract the entire ZIP into a new folder. Open **Shortlist.exe** inside the Shortlist folder. Keep its sibling folders together. Python is included. This preview is unsigned.
2. Open **My profile**. Import up to three text PDFs or Word documents (.docx), paste text or enter skills manually. Name each version and check the extracted terms. Leave **Save this text** off to keep just the name and skills. Existing users can reopen their saved profiles.
3. Set target titles and locations, separated by commas. For example, try `data analyst, analytics, data scientist` and `California, Seattle, Remote`. Leave titles empty to try suggestions based on your skills. Use the employer's language for titles. Clear locations for worldwide results.
4. Choose **Save & search**. Next time, click **Find my matches**. Progress shows how many companies returned data. Stop at any time to keep completed results. Search runs on demand, with no background schedule.
5. Review your ranked inbox, check work authorization quotes and open the original posting to verify availability. **Save**, **Hide** and **Mark applied** are local decisions. Shortlist never applies for you.

Try **Explore samples** without an internet connection. The seven fictional examples stay separate from your jobs.

### What gets searched

| Source | How it works |
| --- | --- |
| [Greenhouse](https://developers.greenhouse.io/job-board.html), [Lever](https://github.com/lever/postings-api), [Ashby](https://developers.ashbyhq.com/docs/public-job-posting-api) | Search employer boards, keeping up to 101 matches per board before ranking. Lever scans at most 2,000 postings. |
| [SmartRecruiters](https://developers.smartrecruiters.com/docs/posting-api) and selected company Workday sites | Read public listings, then request details for up to four matches per employer. Windows of 300 and 100 listings respectively keep network use bounded. |
| [HN hiring posts](https://news.ycombinator.com/submitted?id=whoishiring) via [Algolia](https://hn.algolia.com/api) | Read up to 1,000 comments from the latest hiring thread. Identify additional Greenhouse, Lever, Ashby and SmartRecruiters boards and query them directly. Inspect other career links and original posts in **Career links**. |
| [Himalayas](https://himalayas.app/api) | Query the first page of remote jobs for each of up to three target titles. Match locally by title and location, show the source link and preserve the supplied application link. Confirm country and time zone restrictions. |
| LinkedIn, Indeed, Handshake, other company sites | **Search with Codex** searches public web results for one source at a time. Review the returned links and select headlines to add. These are unverified leads. You can also open platform searches directly without AI. Handshake may require sign-in. Shortlist has no privileged platform API or access to logged-in sessions. |
| Job alerts | Import up to 20 HTML .eml files at a time, up to 2 MB each. Preview up to 100 recognized posting links and labels before adding. Shortlist ignores tracking redirects, unsupported link formats and plain-text alerts. Add the full description before AI review. |
| Manual | Paste a job or import a JSON array in **Add job**. Use the keys company, title, location, description and listing_url. Use HTTPS for links. |

**Find my matches** checks four boards at a time and keeps up to 100 ranked matches in the current inbox. Previous decisions survive repeated searches. Results from earlier searches are available under **Show all jobs**. Source failures and no matches are reported separately. Public sites can rate-limit, change or close posts. Results are a sample of public vacancies.

**Select companies** lets you choose up to eight boards or enter additional IDs such as `greenhouse:figma`, `ashby:cohere` and `lever:erg`. **Discover employers & remote jobs** is on by default. Turn it off for directory-only searches. With it on, Shortlist checks up to 40 extra boards per search, favoring new leads whose original posts mention your roles. It remembers board IDs locally for future searches. A successful board read confirms that a public feed responded. Always verify the employer, job status and domain before sharing information. Arbitrary career links are for manual review only. Locations match text with a small set of US aliases. Confirm geography and remote eligibility in the original posting.

### How scores work

The [local ranking rules](web/match.js) assign up to 50 points for shared keywords, 30 for a title match, 10 for location and 10 for level. An unspecified preference receives neutral points. Early-career mode penalizes senior titles. If requested, a possible sponsorship restriction subtracts 18 points. Missing authorization wording is neutral. The score is clamped to 0–100. No resume recommendation is made without a shared term.

The score is a prioritization aid. It does not estimate interview probability, immigration eligibility or ATS acceptance. The app shows the posting language so you can check the context yourself.

## Optional Codex integration

In **My profile**, click **Set up Codex**. Shortlist looks for an existing [official Codex CLI](https://developers.openai.com/codex/cli/). If missing or incompatible, it downloads the pinned Windows x64 package from the npm registry (0.177.4), verifies its SHA-512 digest and installs it under `%LOCALAPPDATA%\ShortlistDesktop\tools` without changing PATH. The private installation takes precedence. Remove its version folder while Shortlist is closed to return to your system CLI. No automatic updates.

Finish sign-in in the browser if prompted. Shortlist checks for two minutes. Use **Check login** to retry. If the browser does not open, run `codex login` with your CLI or follow the manual setup link. Setup makes no model request. **Test model** sends one short synthetic prompt using your account without any resume data.

| Action | Information included |
| --- | --- |
| AI review | One role, the first 14,000 characters of the description and your profile names and skills |
| Rank with Codex | Choose 1–8 from the first 50 filtered, complete jobs. One prompt includes search preferences, profile names and skills, and up to 4,000 characters per job. The app checks result IDs, score ranges and evidence quotes before saving. |
| Tailor resume | Your selected, editable resume text and up to 14,000 characters of one posting. Remove private details before sending. Review the output for invented claims, then export an editable DOCX. Formatting is rebuilt from plain text. The original file is unchanged. |

For reviews and drafts, expand **Exact text to share** before sending. Web search is disabled for those tasks. Only **Search with Codex** requests live web access. It supplies the selected source, role and location with a fixed search instruction. It can return up to 12 links, including stale or incorrect results. Some accounts or policies may restrict web search. Each send starts a read-only, ephemeral Codex CLI run with personal configuration ignored. Your CLI authentication still applies. Usage can consume credits or incur charges. Closing the dialog does not cancel a sent request. Use **Copy prompt** for a manual alternative.

## Privacy

- The interface runs in Edge or Chrome, with the default browser as a fallback. A local service on a random loopback port uses a launch token. Keep the window URL private. The service stops after five minutes without a heartbeat.
- Jobs, decisions, preferences, skills, saved batch scores and any resume text you opt to retain are stored in **unencrypted** SQLite at `%LOCALAPPDATA%\ShortlistDesktop\shortlist.sqlite3`. Resume files are parsed locally. Import supports up to 6 MB, 30,000 characters and 15 PDF pages. Scanned PDFs, encrypted files and legacy .doc need pasted text.
- The app never signs in to your email. Opening an external search shares the search terms with the selected site. Ordinary discovery contacts public boards without sending your resume. Expanded search also reads a public HN thread and sends up to three job titles to Himalayas. Those titles can be inferred from your skills. No resume text or skills list is sent to either service. There is no developer-hosted database, telemetry or shared model key.
- Exported JSON contains jobs and decisions, excluding profiles, AI evaluations and Himalayas listings. Expired Himalayas listings are dropped on refresh. Clearing workspace data leaves the optional CLI installation and its sign-in intact. Use **My profile → Local data & privacy** to export or clear saved data. Use one window for edits. If another window saves first, export changes before reloading. Do not share private data in bug reports.

## Development

In a [Windows smoke test](https://github.com/xrlSeanGarlic/shortlist-desktop/actions/runs/49498357643/job/152382140397), an unrestricted location search for Data Analyst, Analytics and Data Scientist read 126 boards (26 discovered beyond the directory). It found 374 keyword matches including 45 from Himalayas, ranked the top 100 locally and made zero AI requests. The test also checked that a saved job survived restart. These counts describe one run and do not measure relevance.

Use a standard CPython 3.12–3.14 installation and Node.js 22 or newer. From the project root:

```sh
python -m pip install -r requirements.txt
python web/build.py
python -m unittest discover -s tests -v
python -m unittest discover -s web -v
node --test web/test-core.cjs
python desktop/app.py
```

Build on Windows x64 with python.org CPython 3.14 and .NET Framework 4 using `python scripts/windows.py`. The build tests the bundled interpreter, document import and SQLite, then writes the archive and SHA-256 checksum to dist. Compare the published checksum with `Get-FileHash .\Shortlist-Windows-x64.zip`. To diagnose startup, run `runtime\python.exe -I -B desktop\app.py` from the extracted folder.

The [build workflow](.github/workflows/check.yml) exercises the extracted app in Edge with synthetic inputs. A separate Windows job runs the official Codex CLI against a local fixture, without production credentials. The live discovery test uses public sites and no model calls. See the [extended discovery and installation check](https://github.com/xrlSeanGarlic/shortlist-desktop/actions/runs/49488237852), [directory check](https://github.com/xrlSeanGarlic/shortlist-desktop/actions/runs/49389025720) and [integration run](https://github.com/xrlSeanGarlic/shortlist-desktop/actions/runs/49393601325) for reproducible examples. Counts vary over time.

See [NOTICE.md](NOTICE.md) for third-party credits and [LICENSE](LICENSE) for MIT terms.
