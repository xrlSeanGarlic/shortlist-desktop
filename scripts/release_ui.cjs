// Exercise an extracted Windows build with Edge on a disposable CI runner.
// Run from the repository root after installing playwright-core for testing.
const {chromium} = require("playwright-core");
const {spawn} = require("node:child_process");
const {once} = require("node:events");
const {createInterface} = require("node:readline");
const {mkdtempSync, rmSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {resolve, join} = require("node:path");
const assert = require("node:assert/strict");

const root = resolve(process.argv[2]);
const dir = mkdtempSync(join(tmpdir(), "Shortlist QA - "));
const serverCode = [
  "import sys",
  "from pathlib import Path",
  "sys.path.insert(0, str(Path('desktop').resolve()))",
  "from app import App",
  "with App(Path(sys.argv[1])) as app:",
  "    print(app.url, flush=True)",
  "    app.serve_forever()"
].join("\n");

async function session(browser, run) {
  const page = await browser.newPage({locale:"en-US", viewport:{width:1366,height:820}});
  const server = spawn(join(root, "runtime/python.exe"), ["-I","-B","-c",serverCode,dir],
    {cwd:root, stdio:["ignore","pipe","inherit"]});
  const output = createInterface({input:server.stdout});
  const errors = [];
  page.on("pageerror", e => errors.push(e.name));
  page.setDefaultTimeout(12000);
  try {
    const [url] = await once(output,"line",{signal:AbortSignal.timeout(10000)});
    assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/[\w-]+$/);
    await page.goto(url);
    await page.locator("#title h1").waitFor();
    await run(page);
    assert.deepEqual(errors, []);
  } finally {
    output.close();
    await page.close();
    if (server.exitCode === null && server.signalCode === null) {
      const stopped = once(server,"exit");
      server.kill();
      await stopped;
    }
  }
}

async function save(page, selector) {
  const done = page.waitForResponse(r => r.url().endsWith("/save"));
  await page.locator(selector).click();
  assert.equal((await done).status(),200);
}

async function main() {
  const browser = await chromium.launch({channel:"msedge", headless:true});
  try {
    if(process.argv[3]==='live')return await require('./live_ui.cjs')(browser,session,save);
    if(process.argv[3]==='discovery'){
      await require('./discovery_ui.cjs')(browser,session,save);
      return;
    }
    await session(browser,async page => {
      assert.equal(await page.locator(".job").count(),0);
      await page.locator('#tools [data-a="profile"]').click();
      await page.locator('[name="resume"]').fill("SyntheticPrivateLine Python, SQL");
      await page.locator('[data-a="extract"][data-i="0"]').click();
      assert.match(await page.locator('[name="skills0"]').inputValue(),/Python/);
      await save(page,"#submit");
      await page.locator('#title [data-a="find"]').click();
      // Anthropic (default), ERG and Cohere, one per provider.
      for (const i of [3,4]) await page.locator('[name="board"][value="'+i+'"]').check();
      const counts = {};
      const responses = [];
      page.on("response",r => {
        if (!r.url().endsWith("/board")) return;
        const board = r.request().postDataJSON().board;
        responses.push(r.json().then(rows => {counts[board] = rows.length || 0}));
      });
      const imported = page.waitForResponse(r => r.url().endsWith("/save"),{timeout:42000});
      await page.locator("#submit").click();
      await page.locator(".job").first().waitFor({timeout:40000});
      assert.equal((await imported).status(),200);
      await Promise.all(responses);
      console.log("Bundled runtime, live responses (101 max per source)",counts);
      for (const board of ["greenhouse:anthropic","lever:erg","ashby:cohere"])
        assert.ok(counts[board] > 0, "Empty or failed board "+board);
      for (const name of ["Anthropic","ERG","Cohere"])
        assert.ok((await page.locator(".job .company").allTextContents()).includes(name));
      await page.locator("#q").fill("unmatched_ZZ_91831");
      await page.locator("#list .empty").waitFor();
      await page.locator("#q").fill("");
      await page.locator('#detail [data-a="review"]').click();
      const prompt = await page.locator("#preview").inputValue();
      assert.ok(prompt.includes("Python") && !prompt.includes("SyntheticPrivateLine"));
      await page.locator('#form [data-a="close"]').first().click();
      // Wait until importing has finished saving before changing the decision.
      await save(page,'#detail [data-a="save"]');
      await save(page,'#tools [data-a="lang"]');
      console.log("Profile, search, filters, review preview and bookmark passed");
    });
    await session(browser,async page => {
      assert.equal(await page.locator("#title h1").innerText(),"职位收件箱");
      await page.locator('#nav [data-i="saved"]').click();
      await page.locator(".job").first().waitFor();
      assert.equal(await page.locator(".job").count(),1);
      console.log("Restarted packaged server with new browser session. Language and saved job persisted.");
    });
  } finally {
    await browser.close();
    rmSync(dir,{recursive:true,force:true});
  }
}
main().catch(e => {
  console.error(String(e.stack).replace(/http:\/\/127\.0\.0\.1:\d+\/[\w-]+/g,"[local]"));
  process.exitCode=1;
});
