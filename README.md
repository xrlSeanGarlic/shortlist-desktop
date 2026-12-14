# Shortlist Desktop

[Windows downloads](https://github.com/xrlSeanGarlic/shortlist-desktop/releases) · [中文说明](#中文说明) · [Privacy](#privacy) · [Build from source](#build-from-source)

A local job inbox for Windows. Read public employer postings, compare up to three skill profiles, check the exact language around work authorization and keep track of your applications. Search and tracking work without an AI account. The app never applies for you.

## Get started

1. In [Releases](https://github.com/xrlSeanGarlic/shortlist-desktop/releases), download **Shortlist-Windows-x64.zip**. Extract the entire archive. Open **Shortlist.exe** inside the Shortlist folder. Keep its sibling folders together.
2. Choose **My profile**. Type your skills or paste resume text, extract keywords and correct the list before saving. Shortlist saves the profile names and terms. It discards the raw resume text when you close the dialog.
3. Choose **Find jobs**. Select employers or add a board such as `greenhouse:figma`. Try `analyst, data` in the title field and `Remote, Seattle` in the location field. Clear the filters to broaden a search. A location is matched as written, without geocoding.
4. Read the description and open the original posting before applying. Save, hide or mark it applied yourself. Selecting **Run search** brings back the last successful query for you to confirm.

**Try it offline** with **Explore samples** or **Add job**. The seven sample jobs are fictional. Samples stay separate from your inbox. The **Add job** dialog also imports a JSON array of postings. Export your own list under **My profile → Local data & privacy**.

### What gets searched

- The app reads [Greenhouse](https://developers.greenhouse.io/job-board.html), [Lever](https://github.com/lever/postings-api) and [Ashby](https://developers.ashbyhq.com/docs/public-job-posting-api) public job boards for the employers you select. Custom sources use `greenhouse:slug`, `lever:slug` or `ashby:slug`. Use an employer's actual board identifier.
- Each run accepts up to eight boards and imports up to 100 matches, alternating between sources. Repeated links retain the user's decision. A failed refresh leaves earlier records in place. Postings can expire independently, so an item in the inbox is no guarantee of availability.
- Search runs on demand. The app has no hosted crawler or background schedule. It does not sign in to LinkedIn, Indeed or email.
- Skill comparison counts matching words and phrases. It does not estimate interview probability. Work authorization flags are keyword hints for you to review. Missing wording stays unknown. Confirm requirements with the employer.

### Optional AI review

Choose **AI review** to inspect the job and the skill lists before sending anything. A long description is limited to its first 14,000 characters in this preview. Always check the original listing.

- **Copy prompt** works with your preferred AI assistant, including Claude or ChatGPT. Paste it yourself. No Claude credentials are requested.
- **Send to Codex** is available when a recent official [Codex CLI](https://developers.openai.com/codex/cli/) is on PATH. Sign in through the CLI with `codex login` and restart Shortlist. One click starts one read-only, ephemeral `codex exec` review in a temporary directory. The command receives the preview via standard input. It uses your existing CLI authentication and can consume your plan allowance or incur charges. Closing the review dialog does not cancel a request already sent.
- AI feedback is optional, may be wrong and never changes application status. A missing CLI, unsupported flags, login errors or network limits can prevent it from working. Use the copy option in that case.

## Privacy

The desktop service listens on the local loopback address with a random port and launch token. Keep the local window URL private. It stops after five minutes without a heartbeat. Relaunch the executable if a suspended tab loses its connection.

The Windows workspace is a local, unencrypted SQLite file under `%LOCALAPPDATA%\ShortlistDesktop\shortlist.sqlite3`. No developer account, analytics or developer-hosted database is used. Public board requests go to the selected board services. AI reviews use your chosen provider. Do not share private jobs, local URLs, keys or personal data in issues. Exported JSON contains job text, links and decisions. It excludes skill profiles. Use one window for edits. If another window saves first, export your changes before reloading.

## Build from source

Use a current standard CPython 3.12–3.14 installation and Node.js 22+ for the JavaScript tests. No pip or npm packages are needed. Run from the repository root.

```sh
python web/build.py
python -m unittest discover -s tests -v
python -m unittest discover -s web -v
node --test web/test-core.cjs
python desktop/app.py
```

To build the portable distribution on Windows x64, use a clean python.org installation with the .NET Framework 4 compiler and run `python scripts/windows.py`. The build runs a local HTTP and SQLite smoke test with the packaged interpreter. It writes the archive and its SHA-256 checksum in `dist/`. On Windows use `Get-FileHash .\Shortlist-Windows-x64.zip` to compare with the release checksum. Preview builds are unsigned.

If a packaged launch fails, run `runtime\python.exe -I -B desktop\app.py` from the extracted folder to see diagnostics. The UI uses Microsoft Edge or Chrome in an app window, otherwise the default browser. Opening web/Shortlist.html separately uses a different browser-only workspace without the desktop service.

## 中文说明

**Windows 64 位便携版**。在 [Releases](https://github.com/xrlSeanGarlic/shortlist-desktop/releases) 下载 Shortlist-Windows-x64.zip，完整解压后双击 Shortlist.exe。无需单独安装 Python。右上角可切换中英文。

- **个人资料** 支持最多三组技能。粘贴简历后提取关键词并核对。只保存名称和技能词，关闭窗口后不保存简历原文。
- **查找职位** 读取所选公司的公开招聘平台。可输入多个职位和地点关键词，用逗号分隔。点击「重新查找」可重复上次搜索。不会自动投递，也不会在后台定时搜索。
- **收藏、隐藏、标记已投递** 的结果保存在本机。再次导入同一链接不会覆盖之前的决定。历史岗位可能已下架，请以招聘方页面为准。
- **AI 分析** 可以复制任务给 Claude 或 ChatGPT。也可安装并登录官方 Codex CLI，重启软件后查看发送预览，再决定是否使用个人账户额度。普通搜索无需模型。技能匹配数及签证关键词仅供核对。
- **查看示例** 展示虚构数据，和个人清单分开。真实岗位也可手动粘贴或通过 JSON 导入。请勿公开自己的数据库和导出文件。

## Contributing

Use a small, fictional job and the relevant source name in a bug report. Include the app version, operating system and steps to reproduce. Run the offline suites before opening a pull request. See [NOTICE.md](NOTICE.md) for upstream credits and [LICENSE](LICENSE) for MIT terms.
