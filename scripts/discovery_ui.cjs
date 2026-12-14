// Run against the extracted ZIP with synthetic data. Keep CI independent of model accounts.
const assert=require("node:assert/strict");
module.exports=async(browser,session,save)=>{
  let count=0, reviewCount=0;
  await session(browser,async page=>{
    const by=a=>page.locator('[data-a="'+a+'"]').first();
    await page.route("**/connection",r=>r.fulfill({json:{state:"ready",version:"fixture"}}));
    await page.route("**/board",r=>{
      count++;
      const input=r.request().postDataJSON();
      assert.ok(input.titles.includes('data analyst'));
      assert.ok(!JSON.stringify(input).includes('PrivateLine'));
      if(input.board==='greenhouse:figma')return r.fulfill({status:502,body:'{}'});
      const row={title:"Data Analyst",listing_url:"https://example.org/jobs/"+count,
        description:"Analyze trends. Python SQL required.",location:"San Diego, CA"};
      return r.fulfill({json:count<6?[row]:[]});
    });
    await page.route("**/review",r=>{
      reviewCount++;
      const {prompt,batch}=r.request().postDataJSON();
      if(!batch){
        assert.ok(prompt.includes("PrivateLine"));
        return r.fulfill({json:{answer:'Analyst\nPython and SQL'}});
      }
      assert.ok(!prompt.includes("PrivateLine"));
      const {jobs}=JSON.parse(prompt.slice(prompt.indexOf('\n')+1));
      const ratings=jobs.map((job,index)=>({index,profile:0,score:index+70,reason:'Skills',quote:'Python SQL',gap:'None',authorization:'Unclear'}));
      return r.fulfill({json:{answer:JSON.stringify({ratings})}});
    });
    await by('discover').click();
    await page.locator('[data-doc="0"]').setInputFiles('test.pdf');
    await page.waitForFunction(()=>document.querySelector('[name=skills0]').value.includes('SQL'));
    await page.locator('[name=text0]').fill("PrivateLine Python SQL");
    await page.locator('[name=keep0]').check();
    await page.locator('[name=places]').fill('California');
    await page.locator('[name=name0]').fill('Data Analyst');
    await page.locator('[name=roles]').fill('Data Analyst');
    console.log('PDF loaded into profile');
    await save(page,'[data-a=saveSearch]');
    await page.locator('.summary').waitFor({timeout:40000});
    assert.equal(count,100);assert.equal(reviewCount,0);
    assert.equal(await page.locator('.job').count(),4);
    assert.ok((await page.locator('.summary').innerText()).includes('99/100'));
    await page.locator('#discovery .outside summary').click();
    assert.equal(await page.locator('#portals a').count(),4);
    await by('batch').click();
    await save(page,'#sendAI');
    await page.locator('#answer').getByText(/73\/100/).waitFor();
    await page.locator('#form [data-a=close]').first().click();
    await page.locator('#detail').getByText(/Codex · 73/).waitFor();
    console.log("One-click search, partial failure, batch scoring and ranking passed");
    await by('tailor').click();
    await page.locator('#sendAI').click();
    await page.locator('#draft').waitFor();
    const [download]=await Promise.all([page.waitForEvent('download'),by('downloadDoc').click()]);
    assert.equal(download.suggestedFilename(),'Tailored-resume.docx');
    await page.locator('#form [data-a=close]').first().click();
    await page.locator('#tools [data-a=profile]').click();
    await page.locator('.resume').nth(1).locator('summary').click();
    await page.locator('[data-doc="1"]').setInputFiles({name:"saved.docx",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",buffer:require('node:fs').readFileSync(await download.path())});
    await page.waitForFunction(()=>document.querySelector('[name=text1]').value.includes('Python and SQL'));
    await page.locator('#form [data-a=close]').first().click();
    assert.equal(reviewCount,2);
    await save(page,'#detail [data-a=save]');
    await save(page,'#tools [data-a=lang]');
    await page.setViewportSize({width:390,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    console.log("Tailored draft, DOCX reimport, bookmark and narrow viewport passed");
  });
  await session(browser,async page=>{
    assert.equal(await page.locator("#title h1").innerText(),"职位收件箱");
    await page.locator('#nav [data-i=saved]').click();
    await page.locator('#detail').getByText(/Codex · 73/).waitFor();
    assert.equal(await page.locator('.job').count(),1);
    console.log("Restored AI results, profile, language and decision");
    await page.locator('#discovery .outside summary').click();
    await page.locator('[data-a=alerts]').click();
    const msg='Content-Type: text/html\r\n\r\n<a href="https://www.linkedin.com/jobs/view/1234567?src=tracking">Designer</a>';
    await page.locator('#alerts').setInputFiles({name:'test.eml',mimeType:'message/rfc822',buffer:Buffer.from(msg)});
    await save(page,'[data-a=importAlerts]');
    await page.locator('[data-a=complete]').waitFor();
    assert.ok(!(await page.locator('#detail a').first().getAttribute('href')).includes('tracking'));
    console.log("Alert import and URL cleanup passed");
  });
};
