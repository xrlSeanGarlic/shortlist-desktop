'use strict';
// This module has no I/O. Search and the inbox share the same scoring rules.
const Match = (() => {
  const groups = [
    [['sql','tableau','power bi','looker','data analysis','data analyst','pandas','statistics','excel','python','r','数据分析'],['data analyst','analytics','business analyst','business intelligence','data scientist','data science','data engineer','product analyst']],
    [['python','javascript','typescript','java','go','c++','c#','react','fastapi','docker','kubernetes','aws','software engineer','software development','软件工程'],['software','developer','backend','back-end','frontend','front-end','full stack','fullstack','platform engineer']],
    [['machine learning','ml','llm','pytorch','tensorflow','nlp','deep learning','neural','scikit-learn','机器学习'],['machine learning','ml engineer','ai engineer','applied scientist','research engineer','research scientist','data scientist','artificial intelligence']],
    [['accounting','finance','financial modeling','forecasting','budgeting','财务'],['accountant','accounting','financial analyst','finance','investment','risk analyst']],
    [['marketing','seo','ga4','advertising','市场营销'],['marketing','growth','brand specialist','campaign']],
    [['sales','salesforce','crm','customer service','销售'],['sales','account executive','customer success','support specialist']],
    [['operations','project management','supply chain','logistics','运营'],['operations','supply chain','project coordinator','project manager','program manager']],
    [['product management','product manager','产品经理'],['product manager','product management','product operations']],
    [['design','figma','user research','ux','设计'],['designer','user research','ux research']],
    [['recruiting','recruitment','human resources','人力资源'],['recruiter','recruiting','human resources','people operations']],
    [['clinical','healthcare','nursing','护理'],['clinical','nurse','healthcare']],
    [['quality assurance','qa','testing'],['quality assurance','test engineer','qa engineer']],
    [['robotics','ros','teleoperation'],['robotics','teleoperator','robot operator']]
  ];
  const norm=s=>String(s||'').trim().toLowerCase();
  const dedup=a=>[...new Set(a.map(norm).filter(Boolean))];
  const senior=/\b(senior|sr|principal|staff|lead|director|vp|head of|manager|distinguished)\b/i;
  const early=/\b(intern(ship)?|junior|entry[- ]level|early career|new grad(uate)?|associate|apprentice)\b/i;
  const areas = {
    ca:['california','ca','san francisco','san diego','los angeles','bay area','san jose','palo alto','mountain view','irvine','sunnyvale','santa clara','oakland','sacramento','menlo park','san mateo','redwood city'],
    ny:['ny','new york','nyc','brooklyn'],wa:['wa','washington state','seattle','bellevue','redmond'],tx:['tx','texas','austin','dallas','houston'],
    az:['az','arizona','phoenix','tempe'],ma:['ma','massachusetts','boston','cambridge, ma'],
    us:['us','usa','united states','u.s.'],remote:['remote','work from home','distributed']
  };
  function places(list){
    return dedup(list.flatMap(v=>Object.values(areas).find(a=>a.slice(0,2).includes(norm(v)))||[v]));
  }
  function locationOK(place,terms){
    return !terms.length || terms.some(v=>v.length<=3?norm(place).split(/[^a-z0-9]+/).includes(norm(v)):norm(place).includes(norm(v)));
  }
  function infer(profiles){
    const input=dedup(profiles.flatMap(p=>[p.name,...p.terms]));
    const ranked=groups.map(([terms,roles])=>[terms.filter(t=>input.includes(t)).length,roles])
      .filter(([n])=>n).sort((a,b)=>b[0]-a[0]);
    return dedup(ranked.slice(0,4).flatMap(x=>x[1])).slice(0,32);
  }
  function targets(prefs, profiles){
    return prefs.roles?.length ? dedup(prefs.roles) : infer(profiles);
  }
  function score(item, prefs, profiles, roles=targets(prefs,profiles)){
    const title=norm(item.title), tokens=places(prefs.locations||[]);
    const relevant=roles.some(r=>title.includes(r));
    const place=locationOK(item.location,tokens);
    const goal=roles.length?(relevant?30:0):15;
    const region=tokens.length?(place?10:0):5;
    const level=prefs.early?(senior.test(title)?-18:early.test(title)?10:4):5;
    const risk=prefs.sponsor&&item.kind==='limit'?18:0;
    const required=dedup([...item.found,...item.other]);
    const versions=item.versions.map(v=>{
      const overlap=dedup(v.found).length;
      const skill=required.length?Math.round(50*(0.65*overlap/required.length+0.35*Math.min(overlap/4,1))):0;
      const points=Math.max(0,Math.min(100,goal+region+level+skill-risk));
      return {...v,points,skill,idx:profiles.findIndex(p=>p.name===v.name&&p.terms===v.terms)};
    }).sort((a,b)=>b.points-a.points||b.found.length-a.found.length);
    const first=versions[0], found=first?.found||[];
    const other=[...item.found,...item.other].filter(x=>!found.some(s=>norm(x)===norm(s)));
    return {...item,versions,found,other,local:first?.points??Math.max(0,goal+region+level-risk),
      parts:{goal,region,level,risk},recommend:first?.found.length?first:null};
  }
  // Accept exactly one result per previewed role. Verify every quoted snippet.
  function ratings(raw, payload){
    const answers=JSON.parse(raw).ratings, seen=new Set();
    if(!Array.isArray(answers)||answers.length!==payload.jobs.length) throw Error('count');
    const clean=s=>norm(s).replace(/\s+/g,' ');
    return answers.map(r=>{
      const job=payload.jobs[r.index];
      if(!Number.isInteger(r.index)||!job||seen.has(r.index)||!Number.isInteger(r.score)||r.score<0||r.score>100||
         !Number.isInteger(r.profile)||!payload.profiles[r.profile]||
         ['reason','gap','quote','authorization'].some(k=>typeof r[k]!=='string'||!r[k].trim()||r[k].length>1200))
        throw Error('row');
      if(!clean(job.description).includes(clean(r.quote)))throw Error('quote');
      seen.add(r.index);
      return {index:r.index,profile:r.profile,score:r.score,reason:r.reason,gap:r.gap,quote:r.quote,authorization:r.authorization};
    }).sort((a,b)=>b.score-a.score);
  }
  function links(role,place){
    const q=encodeURIComponent(role||''),l=encodeURIComponent(place||'');
    return [
      ['LinkedIn','https://www.linkedin.com/jobs/search/?keywords='+q+'&location='+l],
      ['Indeed','https://www.indeed.com/jobs?q='+q+'&l='+l],
      ['Handshake','https://app.joinhandshake.com/stu/postings?query='+q],
      ['Company sites','https://www.google.com/search?q='+encodeURIComponent([role,place,'(inurl:careers OR inurl:jobs)'].filter(Boolean).join(' '))]
    ];
  }
  return {infer,targets,places,locationOK,score,ratings,links};
})();
if(typeof module!=='undefined')module.exports=Match;
