const {test}=require('node:test');
const assert=require('node:assert/strict');
const {normalize,merge,postings,boardURL,evidence,compare,hasTerm}=require('./core.js');
const job={title:'QA Specialist',company:'Test Company',location:'Austin',description:'Python. SQL and C++ required.',listing_url:'https://example.test/careers/1?utm_source=x'};
test('URL tracking variants preserve application state and refresh the JD',()=>{
  const old={...normalize(job),status:'applied'};
  const fresh=normalize({...job,listing_url:'https://example.test/careers/1/apply',description:'Changed JD'});
  const out=merge([old],[fresh]);
  assert.equal(out.length,1);assert.equal(out[0].status,'applied');assert.equal(out[0].description,'Changed JD');
});
test('URLs reject executable content, insecure links and user info',()=>{
  for(const listing_url of ['javascript:alert(1)','http://example.test','https://user@example.test/'])assert.throws(()=>normalize({...job,listing_url}));
});
test('Different job IDs in URLs are kept',()=>{
  const a=normalize({...job,listing_url:'https://example.test/careers?id=1'});
  const b=normalize({...job,listing_url:'https://example.test/careers?id=2'});
  assert.equal(merge([a],[b]).length,2);
});
test('Skill punctuation and whole terms',()=>{
  assert.equal(hasTerm('JavaScript','Java'),false);assert.ok(hasTerm('C++ experience','C++'));assert.ok(hasTerm('C#','C#'));
  assert.deepEqual(compare(job,[{name:'A',terms:['Java']},{name:'B',terms:['Python','SQL']}]).found,['Python','SQL']);
});
test('No visa wording stays unknown',()=>assert.equal(evidence(job.description).kind,'unknown'));
test('Limits are visible, with source text, and never remove jobs',()=>{
  const s='We do not provide visa sponsorship.';
  assert.deepEqual(evidence(s),{kind:'limit',hits:[{kind:'limit',s}]});
  assert.equal(evidence('Visa sponsorship available. '+s).kind,'check');
});
test('Reader accepts only board identifiers',()=>{
  for(const x of ['https://example.org/','lever:../abc','ashby:','other:x'])assert.throws(()=>boardURL(x));
});
test('Greenhouse reader decodes text',()=>{
  const [j]=postings('greenhouse:test','Example',{jobs:[{title:'One',content:'&lt;p&gt;SQL&lt;/p&gt;',absolute_url:'https://test.example/1'}]});
  assert.equal(j.description,'SQL');
});
test('Ashby reader omits unlisted jobs',()=>{
  const row={title:'One',jobUrl:'https://test.example/1',descriptionPlain:'SQL'};
  assert.equal(postings('ashby:test','Example',{jobs:[row,{...row,isListed:false}]}).length,1);
});
test('Lever reader includes list requirements',()=>{
  const [j]=postings('lever:test','Example',[{text:'One',hostedUrl:'https://test.example/1',lists:[{text:'Requirements',content:'<li>Python</li>'}]}]);
  assert.match(j.description,/Python/);
});
const M=require('./match.js');
const candidates=[{name:'A',terms:['SQL','Tableau','Python']},{name:'B',terms:['Java','AWS']}];
const pref={early:true,sponsor:true,locations:['California'],roles:['data analyst']};
function exampleFit(title,description){
  return M.score(compare({title,description,location:'San Diego, CA'},candidates),pref,candidates);
}
test('Skills suggest titles; explicit titles override suggestions',()=>{
  assert.ok(M.infer(candidates).includes('data analyst'));
  assert.deepEqual(M.targets(pref,candidates),['data analyst']);
});
test('Short state names do not match other countries',()=>{
  assert.ok(!M.locationOK('Canada',M.places(['CA'])));
  assert.ok(M.locationOK('San Diego',M.places(['California'])));
});
test('Recommendation uses the strongest version and records its original index',()=>{
  assert.equal(exampleFit('Data Analyst','Java AWS').recommend.idx,1);
  assert.equal(exampleFit('Data Analyst','No relevant skills').recommend,null);
});
test('Preference penalties are bounded and explicit',()=>{
  const junior=exampleFit('Junior Data Analyst','SQL Tableau Python');
  const other=exampleFit('Senior Data Analyst','SQL Tableau Python. No visa sponsorship.');
  assert.ok(junior.local<=100&&other.local>=0&&junior.local>other.local);
  assert.equal(other.parts.risk,18);
  assert.equal(junior.parts.risk,0);
});
test('AI must return each index once and ground quotes in the posting',()=>{
  const payload={jobs:[{description:'Python SQL'},{description:'Python Excel'}],profiles:candidates};
  const row={index:0,profile:1,score:76,reason:'terms',quote:'Python',gap:'SQL',authorization:'unknown'};
  const other={...row,index:1,score:90};
  const parse=ratings=>M.ratings(JSON.stringify({ratings}),payload);
  assert.equal(parse([row,other])[0].score,90);
  for(const bad of [{score:110},{index:1},{quote:'Fabrication'},{profile:-1},{score:'50'}])
    assert.throws(()=>parse([{...row,...bad},other]));
  assert.throws(()=>parse([row]));
});
test('New descriptions invalidate old AI scores while retaining decisions',()=>{
  const item=normalize(job),prev={...item,status:'applied',ai:{score:75}};
  assert.equal(merge([prev],[item])[0].ai.score,75);
  const changed=merge([prev],[{...item,description:'Changed'}])[0];
  assert.equal(changed.ai,undefined);assert.equal(changed.status,'applied');
});
test('External search uses encoded role text, never an arbitrary URL',()=>{
  const links=M.links('C++ & UX','United States');
  assert.equal(links.length,4);assert.match(links[0][1],/C%2B%2B%20%26%20UX/);
});
