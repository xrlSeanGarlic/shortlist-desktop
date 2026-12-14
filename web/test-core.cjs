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