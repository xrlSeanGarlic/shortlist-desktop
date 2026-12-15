'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
const paths={inbox:'M3 13 6 4h12l3 9v6H3z M3 13h5l2 3h4l2-3h5',saved:'M6 4h12v17l-6-4-6 4z',applied:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M8 12l3 3 5-6',hidden:'M3 3l18 18 M10 5c4-1 8 1 12 7l-3 4 M6 6l-4 6q6 10 14 6 M10 10a3 3 0 0 0 4 4',profile:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-2a8 5 0 0 1 16 0v2',plus:'M12 5v14 M5 12h14',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',pin:'M12 22s8-8 8-13A8 8 0 1 0 4 9q0 5 8 13 M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',filter:'M3 7h6m4 0h8M3 17h10m4 0h4 M9 4v6h4V4z M13 14v6h4v-6z',check:'M4 12l5 5L20 6',close:'M5 5l14 14M5 19 19 5',brief:'M3 7h18v13H3z M8 7V4h8v3M3 12q9 4 18 0 M12 12v3',bars:'M5 18v-4m6 4v-9m6 9V4',refresh:'M4 12a8 8 0 1 1 2 6M4 4v8h7',book:'M5 3h14v18H5z M9 8h6 M9 12h6 M9 16h3'};
function icon(id,n=18,fill=false){return '<svg aria-hidden="true" width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="'+(fill?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[id]+'"/></svg>'}
const templates=[
['Orbit Labs','Data Analyst','San Francisco, CA · Hybrid','Help our product team understand how people use our collaboration tools. Build dashboards in Tableau and investigate changes in activation and retention.\n\nWhat you’ll do\n• Write SQL to combine event and subscription data.\n• Use Python to analyze A/B testing results.\n• Present findings to product managers and designers.\n\nWhat we look for\nExperience working with customer data. Familiarity with dbt is a plus.\n\nWe offer visa sponsorship for eligible candidates.'],
['Fern Health','Product Analyst','Remote · United States','Work with care teams to improve the patient onboarding journey. Use SQL, Python and Excel to identify drop-off points. Build reports in Looker and share recommendations with operations.\n\nYou will work with sensitive health data. Experience with statistics is helpful.'],
['Forma','Analytics Engineer','Seattle, WA · Hybrid','Build a trusted reporting layer for our marketplace. Transform raw events with dbt, Python and SQL, then publish dashboards in Tableau.\n\nWe cannot provide visa sponsorship for this position.'],
['Mosaic Finance','Business Intelligence Analyst','Austin, TX · On-site','Partner with finance to reconcile revenue and expenses. Use Excel, SQL and Power BI to build monthly reports. Forecasting experience is a plus.\n\nApplicants must have work authorization in the United States.'],
['Tideworks Studio','Junior Data Scientist','Remote · United States','Build customer segmentation models with Python, SQL and scikit-learn. Work with a mentor to develop reliable machine learning experiments.'],
['Peak Robotics','Robotics Data Associate','San Diego, CA · On-site','Operate a mobile robot in a test lab. Perform data collection, data labeling and QA on recorded sessions. Analyze log files in Python.'],
['Luma Systems','Software Engineer, Platform','New York, NY · Hybrid','Maintain backend services with Java, Docker and AWS. Build new API endpoints, write tests and take part in code reviews.']
];
const example=templates.map(([company,title,location,description],i)=>({...normalize({company,title,location,description},'Example'),status:'inbox',logo:i,when:1}));
const exampleProfile=[{name:'Data analyst',terms:['SQL','Python','Tableau','Excel']}];
let db,real=[],profiles=[],demo=true,zh=false,tab='inbox',current='',q='',loc='',filter='',order='match',shown=30,all=[],view=[],timer,mode='',savedSearch=null,persisted=true;
const t=(en,cn)=>zh?cn:en;
const names=()=>({inbox:t('Inbox','收件箱'),saved:t('Saved','收藏'),applied:t('Applied','已投递'),hidden:t('Hidden','隐藏')});
const labels=()=>({offer:t('Sponsorship mentioned','提及可赞助'),limit:t('Possible restriction','可能有限制'),check:t('Check wording','需核对原文'),unknown:t('Not stated','未说明')});
const buttons=(a,label,ic='',cls='',i='')=>'<button type="button" data-a="'+a+'" class="'+cls+'" data-i="'+i+'">'+(ic?icon(ic):'')+label+'</button>';
function toast(s){clearTimeout(timer);$('toast').textContent=s;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,4200)}
function storageWarning(){persisted=false;$('notice').textContent=t('Storage unavailable. Changes may be lost when you close this page.','无法保存到浏览器，关闭页面可能丢失更改。')}
function save(){
  if(localApp)return persist();
  if(!db){storageWarning();return}
  try{
    const tr=db.transaction('state','readwrite');tr.onabort=storageWarning;
    tr.objectStore('state').put(settings(),'v1');
  }catch{storageWarning()}
}
function start(){
  if(localApp)return desktopStart();
  try{
    const r=indexedDB.open('shortlist-job-desk',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');
    r.onerror=()=>{storageWarning();render()};
    r.onsuccess=()=>{
      db=r.result;
      const read=db.transaction('state').objectStore('state').get('v1');
      read.onsuccess=()=>{if(read.result)restoreSettings(read.result);render()};
      read.onerror=()=>{storageWarning();render()};
    }
  }catch{storageWarning();render()}
}
function logo(j){
  const colors=['#e8eeff','#d9f4e9','#ffeadd','#eee8ff','#daf4f8','#ffe9ee','#edeef3'];
  const marks=['<g stroke="#3459db" fill="none" stroke-width="3"><ellipse cx="16" cy="16" rx="14" ry="7" transform="rotate(-45 16 16)"/><ellipse cx="16" cy="16" rx="9" ry="13" transform="rotate(-45 16 16)"/></g>','<path fill="#12845c" d="M15 28Q-3 23 4 7q12 1 11 21M17 25Q14 5 29 3q4 16-12 22"/>','<path fill="#e46b2c" d="M3 27 13 5h7L10 27zm10 0 9-20 7 20z"/>','<path fill="#815bd2" d="M2 3h13v13A13 13 0 0 1 2 3m28 0H17v13A13 13 0 0 0 30 3M2 29h13V17A13 13 0 0 0 2 29m28 0H17V17a13 13 0 0 1 13 12"/>','<path stroke="#078da1" stroke-width="4" fill="none" d="M3 12q6-9 13 0t13 0M3 21q6-9 13 0t13 0"/>','<path fill="#d7466a" d="M2 26 16 3l14 23-14-7z"/>','<circle fill="#162854" cx="16" cy="16" r="12"/>'];
  return '<div class="logo" style="background:'+colors[j.logo??(j.company.length%7)]+'">'+(j.logo==null?esc(j.company.slice(0,2).toUpperCase()):'<svg width="31" height="31" viewBox="0 0 32 32">'+marks[j.logo]+'</svg>')+'</div>'
}
function chip(s,k='',i=''){return '<span class="chip '+k+'">'+(i?icon(i,15):'')+esc(s)+'</span>'}
function render(){
  real=real.filter(j=>!j.expires||j.expires>Date.now());
  document.documentElement.lang=zh?'zh-CN':'en';
  const versions=profiles.length?profiles:demo?exampleProfile:[],roles=Match.targets(prefs,versions);
  all=(demo?example:real).map(j=>evaluate(j,versions,roles));
  drawDiscovery();
  $('nav').innerHTML=Object.entries(names()).map(([key,val])=>buttons('tab',val+'<span class="count">'+all.filter(j=>j.status===key).length+'</span>',key,'flat '+(key===tab?'active':''),key)).join('');
  $('tools').innerHTML=buttons('lang',zh?'EN':'中文','','flat')+buttons('profile',t('My profile','个人资料'),'profile');
  $('title').innerHTML='<div><div class="ident"><h1>'+(tab==='inbox'?t('Job inbox','职位收件箱'):names()[tab])+'</h1>'+(demo?'<span class="demo">'+t('Sample jobs','示例职位')+'</span>':'')+'</div><div class="sub"><span id="amount"></span> · '+buttons('switch',demo?t('My jobs','我的职位'):t('View samples','查看示例'),'','flat active')+'</div></div><div class="row">'+buttons('add',t('Add job','添加职位'),'plus')+buttons('find',t('Select companies','选择公司'),'brief')+'</div>';
  $('bar').innerHTML='<label class="in">'+icon('search',20)+'<input id="q" type="search" aria-label="Search" value="'+esc(q)+'" placeholder="'+t('Search by title, company or skill','搜索职位、公司或技能')+'"></label><label class="in">'+icon('pin',20)+'<input id="loc" type="search" aria-label="Location" value="'+esc(loc)+'" placeholder="'+t('City, state or remote','城市、州或远程')+'"></label>'+buttons('filter',t('Filters','筛选')+((filter||minScore)?' · 1':''),'filter',(filter||minScore)?'active':'')+'<select id="order" aria-label="Sort"><option value="match">'+t('Best fit','推荐顺序')+'</option><option value="ai">Codex</option><option value="new">'+t('Recently added','最近添加')+'</option><option value="company">'+t('Company A–Z','公司名称')+'</option></select>';
  $('order').value=order;
  for(const id of ['q','loc'])$(id).oninput=()=>{q=$('q').value;loc=$('loc').value;shown=30;draw()};
  $('order').onchange=()=>{order=$('order').value;draw()};
  draw()
}
function welcome(){
  return '<section class="welcome"><div><span class="eyebrow">'+t('GET STARTED','开始使用')+'</span><h2>'+
    t('Build your first shortlist','建立你的第一份求职清单')+'</h2><p>'+
    t('Add a resume or type your goals. Search across employers in one click, then review your shortlist before using any AI.',
      '导入简历或填写求职方向，一键搜索公司招聘页。先查看本地推荐，再决定是否使用 AI。')+'</p><div class="actions">'+
    buttons('profile',t('Add a resume','导入简历'),'profile','primary')+buttons('switch',t('Explore samples','试用虚构示例'),'book')+
    '</div></div><div class="steps">'+
    [['profile',t('Add your skills','填写个人技能'),t('Compare up to three skill profiles.','最多对比三组技能。')],
     ['filter',t('Review the evidence','核对职位要求'),t('Read authorization wording in context.','查看工作授权与赞助相关原文。')],
     ['saved',t('Keep track','跟进投递进度'),t('Save a job or mark it applied yourself.','收藏岗位，投递后手动更新状态。')]].map(([ic,title,desc])=>
     '<div class="step"><span>'+icon(ic,21)+'</span><div><h3>'+title+'</h3><p>'+desc+'</p></div></div>').join('')+
     '</div></section>';
}
function draw(){
  const recent=recentOnly&&savedSearch?.auto&&!demo&&tab==='inbox'?new Set(savedSearch.ids):null;
  view=all.filter(j=>(!recent||recent.has(j.id))&&j.local>=minScore&&j.status===tab&&(!filter||filter===j.kind)&&lower(j.location).includes(lower(loc))&&lower([j.title,j.company,j.description].join(' ')).includes(lower(q)));
  view.sort((a,b)=>order==='company'?a.company.localeCompare(b.company):order==='new'?b.when-a.when:(order==='ai'?((b.ai?.score??-1)-(a.ai?.score??-1)):0)||b.local-a.local||b.found.length-a.found.length||b.when-a.when);
  if(!view.slice(0,shown).some(j=>j.id===current))current=view[0]?.id||'';
  $('amount').textContent=t(view.length+' job'+(view.length===1?'':'s'),view.length+' 个职位')+(demo?t(' · Fictional',' · 虚构数据'):savedSearch?t(' · Last search ',' · 上次查找 ')+new Date(savedSearch.time).toLocaleDateString():'');
  $('list').innerHTML=view.slice(0,shown).map((j,i)=>'<div class="job '+(j.id===current?'selected':'')+'" data-a="select" data-i="'+i+'" tabindex="0" role="group"><div class="who">'+logo(j)+'<div><h3>'+esc(j.title)+'</h3><div class="company">'+esc(j.company)+'</div></div></div>'+(tab==='saved'||tab==='inbox'?'<button class="flat save '+(tab==='saved'?'active':'')+'" type="button" data-i="'+i+'" data-a="save" aria-label="'+t(tab==='saved'?'Unsave':'Save',tab==='saved'?'取消收藏':'收藏')+'">'+icon('saved',21,tab==='saved')+'</button>':'')+'<div class="meta">'+icon('pin',16)+esc(j.location||t('Unspecified','地点未说明'))+'</div><div class="tags">'+badge(j)+chip(j.kind==='unknown'?t('Sponsorship unclear','赞助未说明'):labels()[j.kind],j.kind)+'</div></div>').join('')+(view.length>shown?buttons('more',t('Show more','显示更多')):'');
  if(!view.length)$('list').innerHTML='<div class="empty"><h3>'+t('No jobs here','没有符合条件的职位')+'</h3><p class="muted">'+t('Try another filter or add a listing.','请调整筛选条件或添加职位。')+'</p>'+((q||loc||filter||minScore)?buttons('reset',t('Clear filters','清除筛选')):buttons(savedSearch?.auto?'discover':'find',savedSearch?t('Run search','重新查找'):t('Find jobs','查找职位'),savedSearch?'refresh':'search','primary'))+'</div>';
  const first=!demo&&!real.length&&tab==='inbox'&&!q&&!loc&&!filter&&!minScore&&!savedSearch;
  $('list').classList.toggle('first',first);
  if(first)$('list').innerHTML=welcome();
  const old=$('batchBar');if(old)old.remove();
  if(localApp&&view.some(j=>!j.alert)&&!demo){
    const bar=document.createElement('div');bar.id='batchBar';bar.className='row';
    bar.innerHTML='<span class="help">'+t('Sorted by ','当前排序 · ')+esc($('order').selectedOptions[0].textContent)+'</span>'+
      buttons('batch',t('Rank with Codex','Codex 批量评分'),'bars');
    $('bar').after(bar);
  }
  detail(view.find(j=>j.id===current));
}
function detail(j){
  const el=$('detail');el.scrollTop=0;
  if(!j){el.innerHTML='';document.body.classList.remove('open');return}
  let url=j.listing_url||j.apply_url;
  const profileTitle=profiles.length?t('Your skills','个人技能'):demo?t('Sample skills','示例技能'):t('Add skills','添加技能');
  el.innerHTML=buttons('back',t('Back to jobs','返回职位列表'),'inbox','flat back')+'<div class="who">'+logo(j)+'<div><h2>'+esc(j.title)+'</h2><div class="company">'+esc(j.company)+'</div></div></div><div class="meta">'+icon('pin',16)+esc(j.location||t('Unspecified','地点未说明'))+'</div>'+
  '<div class="actions">'+(j.source==='Himalayas'?outward(url,'Himalayas')+' <a class="btn primary" target="_blank" rel="noopener noreferrer" href="'+esc(j.apply_url)+'">'+t('Apply on Himalayas','通过 Himalayas 申请')+'</a>':url?'<a class="btn primary" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+t('Open posting','打开招聘页')+'</a>':'')+
  (tab==='inbox'?buttons('save',t('Save job','收藏职位'),'saved',url?'':'primary'):buttons('restore',t('Move to inbox','移回收件箱'),'inbox'))+
  (j.alert?buttons('complete',t('Add full description','补充职位详情'),'plus'):buttons('review',t('AI review','AI 分析'),'book')+(localApp&&!demo?buttons('tailor',t('Tailor resume','定制简历'),'profile'):''))+(tab!=='applied'?buttons('apply',t('Mark applied','标记已投递'),'applied'):'')+(tab!=='hidden'?buttons('hide',t('Hide','隐藏'),'hidden','flat'):'')+'</div>'+
  (j.alert?help(t('Unverified headline only. Complete the posting before comparing resumes or sending it to AI.','目前只有待核实的职位标题。请补全职位内容再匹配简历或调用 AI。')):aiEvidence(j)+explanation(j))+
  '<div class="section"><div class="row"><h3>'+t('Skill comparison','技能对照')+'</h3>'+buttons('profile',profileTitle,'profile','flat active')+'</div>'+
  (j.versions.length?'<p class="help">'+esc(j.versions.map(v=>v.name+' · '+v.points+'/100 ('+v.found.length+'/'+v.terms.length+')').join('   /   '))+'</p><div class="tags">'+j.found.map(s=>chip(s,'yes','check')).join('')+j.other.map(s=>chip(s)).join('')+'</div><p class="help">'+t('Green terms overlap with the first skill set shown. Gray terms are other keywords in the listing.','绿色表示与上方第一组技能重合，灰色是职位中的其他关键词。')+'</p>':'<p class="help">'+t('Add your skills to compare this description with your experience.','添加技能后即可与岗位描述对照。')+'</p>')+'</div>'+
  '<div class="section"><div class="row"><h3>'+t('Work authorization','工作授权')+'</h3>'+chip(labels()[j.kind],j.kind)+'</div>'+(j.hits.map(h=>'<blockquote class="quote">'+esc(h.s)+'</blockquote>').join('')||'<p class="help">'+t('No clear wording found. Confirm with the employer.','未识别到相关表述，请与雇主确认。')+'</p>')+'<p class="help">'+t('Keyword hints only. Check the full text before deciding.','仅为关键词提示，请结合原文判断。')+'</p></div>'+
  '<div class="section"><h3>'+t('Job description','职位描述')+'</h3><p class="help">'+(demo?t('Fictional example','虚构示例'):esc(j.source)+' · '+t('Added ','添加于 ')+new Date(j.when).toLocaleDateString()+(url?' · '+esc(new URL(url).hostname):'')+' · '+t('Verify availability','请核实是否仍在招'))+'</p><p class="jd">'+esc(j.description)+'</p>'+(j.truncated?'<p>'+t('Text shortened. Read the full posting.','内容已截短，请阅读招聘页全文。')+'</p>':'')+'</div>';
}