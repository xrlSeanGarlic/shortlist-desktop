'use strict';
const skills = ['Python','SQL','Excel','Tableau','Power BI','Looker','Pandas','NumPy','PyTorch','TensorFlow','scikit-learn','Spark','dbt','Snowflake','BigQuery','Airflow','R','A/B testing','Statistics','Machine learning','NLP','LLM','FastAPI','Docker','AWS','GCP','Azure','Kubernetes','Java','JavaScript','TypeScript','React','Node.js','C++','C#','Go','Git','Linux','Figma','Salesforce','CRM','SAP','Financial modeling','Forecasting','Accounting','GA4','SEO','Project management','Jira','Robotics','ROS','QA','Data visualization','Data analysis','Data collection','Data labeling','Communication','Research','Budgeting','Marketing','Customer service','Mandarin','Spanish','Deep learning','Supply chain','Operations','Recruiting','Human resources','Clinical','Healthcare','Nursing','Logistics','User research','Quality assurance','Sales','Finance','Product management','Advertising','Design','UX','Software development','SQL Server','PostgreSQL','MySQL','PowerPoint','Google Analytics','Power Query','ETL','Excel VBA','GitHub Actions'];
const clean = x => String(x ?? '').trim();
const lower = x => clean(x).toLowerCase();
function hasTerm(text,word){
  const pattern = word.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,'\\$&');
  return new RegExp('(^|[^a-z0-9+#])'+pattern+'(?=$|[^a-z0-9+#])',word==='Go'||word==='R'?'':'i').test(text);
}
function evidence(jd){
  const sentences=jd.split(/(?<=[.!?])\s+(?=[A-Z])|\n+/).map(clean).filter(Boolean);
  const hits=[];
  for(const s of sentences){
    const visa=/sponsor(?:ship|ing|ed|s)?\b|visa\b|work auth|employment auth|E-?Verify|\b(?:OPT|CPT|F-?1)\b|citizenship|U\.?S\.? citizens?\b|security clearance/i;
    if(!visa.test(s)) continue;
    const negative=/\b(no|not|unable|cannot|won't|without|can't|ineligible)\b.{0,64}\b(sponsor\w*|visas?|OPT|CPT|F-?1)\b|\b(sponsorship|OPT|CPT)\b.{0,32}\b(not (available|offered|provided|eligible|accepted)|unavailable)\b/i;
    const positive=/\b(offer|offers|provide|provides|can provide|will provide)\s+(?:\w+ ){0,3}(visa |immigration )?sponsorship\b|visa sponsorship (?:is )?available\b/i;
    let kind=negative.test(s)?'limit':positive.test(s)?'offer':'check';
    if(/regardless of|without regard to|equal opportunity|not discriminate|event sponsorship|corporate sponsorship|sponsorship sales/i.test(s))kind='check';
    hits.push({s,kind});
  }
  const kinds=new Set(hits.map(x=>x.kind));
  return {hits,kind:kinds.has('limit')&&kinds.has('offer')?'check':kinds.has('limit')?'limit':kinds.has('offer')?'offer':hits.length?'check':'unknown'};
}
function compare(job,profiles){
  const jd=job.description, terms=[...new Set([...skills,...profiles.flatMap(p=>p.terms)])].filter(t=>hasTerm(jd,t));
  const versions=profiles.map(p=>({...p,found:p.terms.filter(t=>hasTerm(jd,t))})).sort((a,b)=>b.found.length-a.found.length);
  const best=versions[0];
  return {...job,...evidence(jd),versions,found:best?.found||[],other:terms.filter(t=>!best?.found.some(k=>lower(k)===lower(t)))};
}
function urlOf(x){
  if(!clean(x))return '';
  const u=new URL(x);
  if(u.protocol!=='https:'||u.username||u.password)throw Error('HTTPS');
  return u.href;
}
function identity(j){
  const url=j.listing_url||j.apply_url;
  if(!url)return 'manual:'+JSON.stringify([j.company,j.title,j.location,j.description].map(lower));
  const u=new URL(url);
  for(const name of [...u.searchParams.keys()])if(/^(utm_|source$|ref$|gh_src$)/i.test(name))u.searchParams.delete(name);
  u.searchParams.sort();
  u.pathname=u.pathname.replace(/\/(?:apply|application)\/?$/i,'').replace(/\/+$/,'');
  if(!u.hash.startsWith('#/'))u.hash='';
  if(u.hostname==='boards.greenhouse.io')u.hostname='job-boards.greenhouse.io';
  return u.href;
}
function normalize(j,source='Import'){
  if(!j||typeof j.title!=='string'||typeof j.company!=='string'||!clean(j.title)||!clean(j.company)||typeof j.description!=='string'||!clean(j.description))throw Error('JD');
  const item={title:clean(j.title).slice(0,180),company:clean(j.company).slice(0,100),location:clean(j.location).slice(0,200),description:clean(j.description).slice(0,60000),listing_url:urlOf(j.listing_url||j.url),apply_url:urlOf(j.apply_url),source,when:Date.now(),truncated:j.description.length>60000};
  return {...item,id:identity(item)};
}
function merge(old,fresh){
  const map=new Map(old.map(j=>[j.id,j]));
  for(const j of fresh){
    const prev=map.get(j.id);
    const retain=prev?.ai&&prev.description===j.description&&prev.title===j.title&&prev.location===j.location;
    map.set(j.id,{...j,...(retain?{ai:prev.ai}:{}),when:prev?.when||j.when,status:prev?.status||j.status||'inbox',checkedAt:Date.now()});
  }
  return [...map.values()];
}
function boardURL(board){
  const [p,s,...more]=board.split(':');
  if(more.length||!s||!/^[\w-]{1,70}$/.test(s))throw Error('Board');
  switch(p){
    case 'greenhouse':return 'https://boards-api.greenhouse.io/v1/boards/'+s+'/jobs?content=true';
    case 'lever':return 'https://api.lever.co/v0/postings/'+s+'?mode=json';
    case 'ashby':return 'https://api.ashbyhq.com/posting-api/job-board/'+s;
    default:throw Error('Board');
  }
}
function plain(raw){
  return clean(raw).replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/<(br|\/li|\/p|\/div|\/h\d)\b[^>]*>/gi,'\n').replace(/<[^>]+>/g,' ').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#(?:39|x27);/gi,"'").replace(/[ \t]+/g,' ').replace(/\n\s*\n/g,'\n').trim();
}
function postings(board,company,data){
  const type=board.split(':')[0],rows=type==='lever'?data:data.jobs;
  if(!Array.isArray(rows))throw Error('Format');
  const out=[];
  for(const x of rows){
    if(x.isListed===false)continue;
    const j=type==='lever'?{title:x.text,location:x.categories?.location,listing_url:x.hostedUrl,apply_url:x.applyUrl,
      description:[x.descriptionPlain||plain(x.description),...(x.lists||[]).map(group=>clean(group.text)+'\n'+plain(group.content)),x.additionalPlain||plain(x.additional)].join('\n')}:
      type==='ashby'?{title:x.title,location:clean(x.location)+(x.isRemote?' · Remote':''),listing_url:x.jobUrl,apply_url:x.applyUrl,description:x.descriptionPlain||plain(x.descriptionHtml)}:
      {title:x.title,location:x.location?.name,listing_url:x.absolute_url,description:plain(x.content)};
    if(!clean(j.description)||!j.listing_url)continue;
    try{out.push(normalize({...j,company},board))}catch{}
  }
  if(rows.length&&!out.length)throw Error('No usable postings');
  return out;
}
if(typeof module!=='undefined')module.exports={normalize,merge,postings,boardURL,evidence,compare,hasTerm};