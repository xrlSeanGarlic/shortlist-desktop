// On-demand live run with a fresh profile, no user material and no AI credentials.
const assert=require('node:assert/strict');
module.exports=async(browser,session,save)=>{
  let attempted=0,good=0,model=0;
  await session(browser,async page=>{
    page.on("request",r=>{
      if(r.url().endsWith('/board'))attempted++;
      if(/\/(review|scout|configure)$/.test(r.url()))model++;
    });
    page.on('response',r=>{if(r.url().endsWith('/board')&&r.ok())good++});
    await page.locator('#discovery [data-a=discover]').click();
    await page.locator('[name=name0]').fill('Data analyst');
    await page.locator('[name=skills0]').fill('SQL, Python, Tableau');
    await page.locator('[name=roles]').fill('Data Analyst, Analytics, Data Scientist');
    await page.locator('[name=early]').check();
    await save(page,'[data-a=saveSearch]');
    await page.locator('.summary').waitFor({timeout:270000});
    console.log(await page.locator('.summary').innerText());
    console.log('Live discovery:',attempted,'boards attempted,',good,'responses,',model,'AI requests');
    assert.ok(attempted>=100&&attempted<=140);assert.equal(model,0);
    assert.ok(good>0);
    const cards=page.locator('.job');
    assert.ok(await cards.count()>0);
    const scores=await cards.locator('.blue').allTextContents();
    assert.ok(scores.length>0);
    const values=scores.map(t=>Number(t.match(/\d+/)[0]));
    assert.deepEqual([...values].sort((a,b)=>b-a),values);
    const href=await page.locator('#detail a').first().getAttribute('href');
    assert.ok(href.startsWith('https://'));
    console.log("Live shortlist sorted; visible rows:",scores.length);
    await save(page,'#detail [data-a=save]');
  });
  await session(browser,async page=>{
    await page.locator('#nav [data-i=saved]').click();
    await page.locator('.job').first().waitFor();
    assert.equal(await page.locator('.job').count(),1);
    console.log("Real bookmark survived restart.");
  });
};
