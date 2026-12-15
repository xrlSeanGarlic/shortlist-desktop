'use strict';
let prefs={}, recentOnly=false, scan=null, minScore=0;
const settings=()=>({real,profiles,zh,demo,savedSearch,prefs,knownBoards,careerPages,extended});
function restoreSettings(data){
  ({real,profiles,zh,demo,savedSearch,prefs={},knownBoards=[],careerPages=[],extended=true}=data);
  recentOnly=!!(savedSearch?.auto&&!demo);
}
function evaluate(j, versions, roles){
  return Match.score(compare(j,versions),prefs,versions,roles);
}
function badge(j){
  if(j.alert)return chip(t('Headline only','仅有标题'),'check');
  if(!j.versions.length)return '';
  const tag=j.recommend?' · '+(j.recommend.name):'';
  return chip(t('Fit ','匹配 ')+j.local+tag,'blue')+(j.ai?chip('Codex '+j.ai.score,'yes'):'');
}
function explanation(j){
  if(!j.versions.length)return '';
  const p=j.parts,v=j.versions[0];
  return '<div class="breakdown"><strong>'+esc(j.recommend?t('Suggested resume · ','推荐简历 · ')+v.name:
      t('No shared skills yet','未发现重合技能'))+'</strong><b>'+j.local+'/100</b></div>'+
    '<div class="meter"><span style="width:'+j.local+'%"></span></div>'+
    help(t('Skills '+v.skill+' · Role '+p.goal+' · Location '+p.region+' · Level '+p.level+' · Sponsorship −'+p.risk,
           '技能 '+v.skill+' · 职位 '+p.goal+' · 地点 '+p.region+' · 级别 '+p.level+' · 赞助风险 −'+p.risk))+
    help(t('Local estimate, not interview odds. Unspecified preferences receive neutral points.',
           '本地规则估分，不代表面试概率。未填写的偏好按中性分计算。'));
}
function profileBody(){
  const fields=[0,1,2].map(i=>{
    const p=profiles[i]||{};
    return '<details class="resume" '+(i===0?'open':'')+'><summary>'+('ABC'[i])+' · '+
      esc(p.name||t('Add a resume','添加简历'))+'</summary>'+
      (localApp?'<label>'+t('Import PDF or Word (.docx)','导入 PDF 或 Word (.docx)')+
        '<input type="file" accept=".pdf,.docx" data-doc="'+i+'"></label>':'')+
      area('text'+i,t('Resume text · edit or remove personal details','简历文字 · 可编辑或删除个人信息'),p.text||'')+
      '<div class="actions">'+buttons('extract',t('Extract skills','提取技能'),'','',i)+buttons('clearResume',t('Clear this resume','清除此简历'),'','flat',i)+'</div>'+
      field('name'+i,t('Resume name','简历名称'),p.name||'',false,['Data Analyst','Engineering','Operations'][i])+
      field('skills'+i,t('Skills · comma separated','技能 · 用逗号分隔'),p.terms?.join(', ')||'',false,'SQL, Python')+
      '<label class="tick"><input type="checkbox" name="keep'+i+'" '+(p.text?'checked':'')+'>'+
      t('Save this text on this device for tailoring','在本机保存此简历原文，供后续定制')+'</label></details>';
  }).join('');
  return help(t('Import a text-based PDF or DOCX up to 6 MB. Check the extracted text and keywords. Scans and older .doc files need pasted text.',
    '支持 6 MB 以内的文字 PDF 或 DOCX。请核对提取结果。扫描件和旧版 .doc 请粘贴文字。'))+fields+
    '<div class="section"><h3>'+t('Search preferences','求职偏好')+'</h3>'+
    field('roles',t('Target roles · blank to suggest from skills','目标职位 · 留空则根据技能推断'),(prefs.roles||[]).join(', '),false,'Data Analyst, Data Scientist')+
    '<p class="help" id="inferred"></p>'+
    field('places',t('Locations · blank for worldwide','地点 · 留空代表全球'),(prefs.locations||[]).join(', '),false,'California, Seattle, Remote')+
    '<label class="tick"><input type="checkbox" name="early" '+(prefs.early?'checked':'')+'>'+t('Prioritize early-career jobs','优先考虑初级岗位')+'</label>'+
    '<label class="tick"><input type="checkbox" name="sponsor" '+(prefs.sponsor?'checked':'')+'>'+t('Lower priority for explicit sponsorship restrictions','降低明确限制签证赞助的岗位优先级')+'</label></div>'+
    help(t('Saved data is unencrypted on this computer. Searching sends no resume to employers. Skills and preferences are kept even if you discard the text.',
    '数据以明文保存在本机。搜索不会把简历发给公司。即使不保留原文，也会保存技能和偏好。'))+
    (localApp?setupButtons()+buttons('connect',t('Check login','检查登录'),'','flat')+'<div id="connection" role="status"></div>':'')+
    '<details><summary>'+t('Local data & privacy','本地数据与隐私')+'</summary>'+help(t('Export excludes profiles, AI scores and Himalayas listings. Clearing removes local job and profile data. Codex stays installed and signed in.','导出不含简历、AI 评分及 Himalayas 岗位。清空将移除职位与个人资料，保留 Codex 安装和登录。'))+
    buttons('export',t('Export jobs','导出职位'))+' '+buttons('erase',t('Clear all data','清空本地数据'),'','danger')+'</details>';
}
function readProfiles(){
  const f=$('form').elements;
  return [0,1,2].map(i=>{
    const text=f['text'+i].value.trim();
    const terms=split(f['skills'+i].value).filter(x=>x.length<=70).slice(0,80);
    return {name:clean(f['name'+i].value).slice(0,55)||'ABC'[i], terms, text:f['keep'+i].checked?text:''};
  }).filter(p=>p.terms.length||p.text);
}
function suggest(){
  const hint=$('inferred');
  if(!hint)return;
  const terms=Match.infer(readProfiles());
  hint.textContent=terms.length?t('Suggestions · ','推断职位 · ')+terms.join(', '):t('Add skills or specify roles, e.g. data analyst.','可填写英文目标岗位，如 data analyst，或先导入简历。');
}
function extractSkills(i,replace=false){
  const f=$('form').elements;
  const found=skills.filter(k=>hasTerm(f['text'+i].value,k));
  f['skills'+i].value=split([replace?'':f['skills'+i].value,...found].join(',')).join(', ');
  $('error').textContent=found.length?'':t('No common skills found. Add your own terms.','未提取到常用技能，请手动添加。');
  suggest();
}
async function loadDocument(input){
  const file=input.files[0],i=input.dataset.doc;
  if(!file)return;
  const form=$('form'), label=input.closest('label');
  const note=document.createElement('p'); note.className='help';label.after(note);
  note.textContent=t('Reading locally…','正在本机读取…');
  for(const el of form.querySelectorAll('input[type=file],#submit,[data-a="saveSearch"]'))el.disabled=true;
  try{
    if(file.size>6291456||!/\.(docx|pdf)$/i.test(file.name))throw Error();
    const content=await new Promise((yes,no)=>{
      const reader=new FileReader();
      reader.onload=()=>yes(reader.result.split(',')[1]);reader.onerror=no;reader.readAsDataURL(file);
    });
    const result=await rpc('extract',{kind:file.name.split('.').pop().toLowerCase(),content});
    if(!input.isConnected)return;
    form.elements['text'+i].value=result.text;
    extractSkills(i,true);
    note.textContent=t('Text loaded. Verify the reading order and skills below.','已读取，请核对文字顺序和技能。');
  }catch{
    note.className='danger';note.textContent=t('Use an unlocked text PDF (up to 15 pages) or DOCX under 6 MB and 30,000 characters. You can also paste text.','请使用未加密文字 PDF（最多 15 页）或 DOCX，限 6 MB、3 万字符。也可以粘贴原文。');
  }finally{
    if(input.isConnected)for(const el of form.querySelectorAll('input[type=file],#submit,[data-a="saveSearch"]'))el.disabled=false;
    input.value='';
  }
}
function commitProfile(searchNow){
  const f=$('form').elements;
  if($('submit').disabled)return;
  for(const i of [0,1,2])if(f['text'+i].value.trim()&&!f['skills'+i].value.trim())extractSkills(i);
  const next=readProfiles(), goals={roles:split(f.roles.value),locations:split(f.places.value),early:f.early.checked,sponsor:f.sponsor.checked};
  if([goals.roles,goals.locations].some(a=>a.length>30||a.some(x=>x.length>100))||next.some(p=>p.text.length>30000)){
    $('error').textContent=t('Limit each list to 30 terms of 100 characters, and each resume to 30,000 characters.','每栏最多 30 个关键词，每个词 100 字，每份简历最多 3 万字符。');return;
  }
  if(searchNow&&!Match.targets(goals,next).length){
    $('error').textContent=t('Please add a target title or skills for discovery.','请添加目标岗位或技能后再搜索。');return;
  }
  if(JSON.stringify(next)!==JSON.stringify(profiles)||JSON.stringify(prefs)!==JSON.stringify(goals)){
    for(const j of real)delete j.ai;
    recentOnly=false;
  }
  profiles=next;prefs=goals;current='';finish();
  if(searchNow)discover();
}
function portalLinks(){
  const roles=Match.targets(prefs,profiles);
  const role=roles[0]||'',place=prefs.locations?.[0]||'';
  return '<details class="outside"><summary>'+t('Search LinkedIn, Indeed, Handshake & company sites','扩展到 LinkedIn、Indeed、Handshake 和公司官网')+'</summary>'+
    '<div class="pair">'+field('outsideRole',t('Role','职位'),role)+field('outsidePlace',t('Location','地点'),place)+'</div>'+
    '<div class="actions" id="portals"></div>'+buttons('alerts',t('Import job alert emails','批量导入职位提醒邮件'),'inbox')+help(t('These links open separate searches. Handshake may require sign-in and a location filter. Use Add job to include a posting here.','在外部页面搜索。Handshake 可能要求登录及另选地点。用「添加职位」将找到的岗位加入清单。'))+'</details>';
}
function refreshLinks(){
  const x=$('portals');if(!x)return;
  x.innerHTML=Match.links(document.querySelector('[name=outsideRole]').value,document.querySelector('[name=outsidePlace]').value)
    .map(([name,url])=>'<a class="btn" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(name)+'</a>').join('');
}
function drawDiscovery(){
  const top=$('discovery');if(!localApp){top.hidden=true;return}
  top.hidden=false;
  const roles=Match.targets(prefs,profiles), places=prefs.locations||[];
  const auto=savedSearch?.auto;
  top.innerHTML='<section class="searchCard"><div class="row"><div class="searchText"><strong>'+
    esc(roles.length?roles.slice(0,3).join(' · ')+(roles.length>3?' +'+(roles.length-3):''):t('Find jobs from your resume','根据简历找工作'))+'</strong>'+
    '<div class="help">'+esc(places.join(', ')||t('Worldwide','全球'))+' · '+directory.length+t(' built-in employers',' 家内置公司')+
    (prefs.early?t(' · Early career',' · 初级优先'):'')+'</div></div><div class="actions">'+
    buttons('profile',t('Edit preferences','编辑偏好'),'','flat')+
    buttons('discover',scan?t('Stop & keep results','停止并保留结果'):t('Find my matches','一键找岗'),scan?'close':'search','primary')+'</div></div>'+
    '<div id="progress" role="status"></div>'+
    (!scan&&auto?'<div class="summary"><span>'+esc(searchSummary(savedSearch))+'</span>'+
      buttons('scope',recentOnly?t('Show all jobs','显示全部职位'):t('Latest search only','仅看上次结果'),'','flat')+'</div>'+
      (savedSearch.failed?.length?'<details><summary>'+t('Unavailable sources','未能读取的来源')+'</summary>'+esc(savedSearch.failed.join(', '))+'</details>':''):'')+
    sourceControls()+portalLinks()+'</section>';
  $('extend').onchange=e=>{extended=e.target.checked;save();drawDiscovery()};
  refreshLinks();top.oninput=refreshLinks;
  if(scan)report(scan);
}
function searchSummary(s){
  const total=s.total??directory.length;
  return t('Last search · '+s.success+'/'+total+' employers read · '+(s.matches??s.ids.length)+' matches · '+s.ids.length+' shortlisted'+(s.stopped?' · stopped':''),
    '上次搜索 · 成功读取 '+s.success+'/'+total+' 家 · 匹配 '+(s.matches??s.ids.length)+' 条 · 入选 '+s.ids.length+' 条'+(s.stopped?' · 已停止':''))+
    (s.extended?t(' · '+s.extra+' beyond directory · '+s.remote+' from Himalayas',' · 目录外读取 '+s.extra+' 家 · Himalayas 匹配 '+s.remote+' 条'):'');
}
function report(s){
  const box=$('progress');if(!box)return;
  box.innerHTML='<progress max="'+s.total+'" value="'+s.done+'"></progress><span class="help">'+
    esc(t('Checked '+s.done+'/'+s.total+' · '+s.matches+' matches · '+s.failed.length+' unavailable',
      '已检查 '+s.done+'/'+s.total+' 家 · 匹配 '+s.matches+' 条 · 失败 '+s.failed.length+' 个来源'))+'</span>';
}
async function discover(){
  if(scan){scan.controller.abort();return}
  const roles=Match.targets(prefs,profiles);
  if(!roles.length)return dialog('profile');
  const versions=profiles, goals=prefs, places=Match.places(goals.locations||[]);
  const s=scan={controller:new AbortController(),done:0,matches:0,failed:[],success:0,total:directory.length,extra:0,remote:0};
  drawDiscovery();
  const pending=directory.slice(), top=new Map(), seen=new Set(),checked=new Set();
  const tracked=new Set(real.filter(j=>j.status!=='inbox').map(j=>j.id));
  function consider(row,company,board){
    if(!Match.locationOK(row.location,places))return;
    const j=normalize({...row,company},board);
    if(tracked.has(j.id)||seen.has(j.id))return;
    seen.add(j.id);
    if(board==='Himalayas'){j.expires=row.expires;s.remote++}
    const rated=evaluate(j,versions,roles);
    top.set(j.id,{j,points:rated.local,tie:rated.found.length});
    s.matches++;
    if(top.size>150)for(const item of [...top.values()].sort(best).slice(120))top.delete(item.j.id);
  }
  const signal=s.controller.signal;
  async function worker(){
    while(pending.length&&!signal.aborted){
      const [board,company,extra]=pending.shift();
      const controller=new AbortController(),stop=()=>controller.abort();
      const timer=setTimeout(stop,45000);
      signal.addEventListener('abort',stop,{once:true});
      try{
        const data=await rpc('board',{board,titles:roles,locations:places.length<=40?places:[]},controller.signal);
        for(const row of data)consider(row,company,board);
        checked.add(board.toLowerCase());s.success++;
        if(extra)s.extra++;
      }catch{if(!signal.aborted)s.failed.push(company)}
      finally{
        clearTimeout(timer);signal.removeEventListener('abort',stop);
        if(!signal.aborted)s.done++;
        report(s);
      }
    }
  }
  async function expand(){
    if(!extended)return;
    try{
      const {leads}=await rpc('discovery',{roles},signal);
      careerPages=leads;
      knownBoards=combineBoards(leads.filter(p=>p.board).map(p=>[p.board,p.company]),knownBoards);
    }catch{if(!signal.aborted)s.failed.push('HN')}
    if(signal.aborted)return;
    pending.push(...knownBoards.map(([b,c])=>[b,c,true]));
    s.total+=knownBoards.length;report(s);
  }
  async function remote(){
    if(!extended)return;
    for(const role of roles.slice(0,3)){
      if(signal.aborted)return;
      try{
        const data=await rpc('remote',{role},signal);
        for(const row of data){
          if(roles.some(r=>row.title.toLowerCase().includes(r.toLowerCase())))consider(row,row.company,'Himalayas');
        }
        report(s);
      }catch{if(!signal.aborted)s.failed.push('Himalayas · '+role)}
    }
  }
  function best(a,b){return b.points-a.points||b.tie-a.tie||a.j.company.localeCompare(b.j.company)||a.j.id.localeCompare(b.j.id)}
  await Promise.all([expand(),remote(),...Array.from({length:4},worker)]);
  // A slow hiring feed can finish after every worker has returned.
  if(pending.length&&!signal.aborted)await Promise.all(Array.from({length:4},worker));
  scan=null;
  if(extended)careerPages.forEach(p=>p.checked=checked.has(p.board.toLowerCase()));
  if(versions!==profiles||goals!==prefs){render();return toast(t('Preferences changed. Run a new search.','偏好已变，请重新搜索。'))}
  if(!s.success&&!s.remote){drawDiscovery();return toast(signal.aborted?t('Search stopped.','已停止搜索。'):t('Nothing read. Your inbox is unchanged. Check the connection.','没有成功读取，原清单已保留，请检查网络。'))}
  const ranked=[...top.values()].sort(best).map(x=>x.j);
  const jobs=ranked.filter(j=>!real.some(old=>old.id===j.id&&old.status!=='inbox')).slice(0,100);
  real=merge(real,jobs);
  savedSearch={auto:true,extended,total:s.total,extra:s.extra,remote:s.remote,matches:s.matches,ids:jobs.map(j=>j.id),time:Date.now(),failed:s.failed,success:s.success,stopped:signal.aborted};
  demo=false;tab='inbox';recentOnly=true;order='match';reset();save();render();
  if(!jobs.length)toast(t('No new inbox matches. Try broader roles or locations.','没有可加入收件箱的匹配岗位，请放宽地点或职位关键词。'));
}

function alertDialog(){
  mode='alerts';$('modal').classList.add('wide');
  $('form').innerHTML='<div class="row"><h2>'+t('Import job alerts','导入职位提醒邮件')+'</h2>'+buttons('close',t('Close','关闭'))+'</div>'+
    help(t('Choose up to 20 HTML emails saved as .eml, 2 MB each. Only recognized LinkedIn, Indeed and Handshake posting links and their labels are kept. No inbox access. Tracking redirects and plain text are skipped.',
      '选择最多 20 封导出的 HTML 格式 .eml 邮件，每封不超过 2 MB。仅提取 LinkedIn、Indeed、Handshake 的可识别职位链接与标题。不访问邮箱，跳过中转链接和纯文本邮件。'))+
    '<input type="file" id="alerts" multiple accept=".eml"><p role="status" id="alertInfo"></p><div class="companies" id="alertList"></div><div id="error" role="alert"></div><div class="actions">'+buttons('importAlerts',t('Add selected jobs','加入选中职位'),'','primary')+'</div>';
  const input=$('alerts'),submit=$('form').querySelector('[data-a=importAlerts]');
  let rows=[];
  submit.disabled=true;
  input.onchange=async()=>{
    input.disabled=true;submit.disabled=true;rows=[];$('alertList').textContent='';
    const files=[...input.files],unique=new Map();
    if(files.length>20){$('alertInfo').textContent=t('Choose at most 20 emails.','请最多选择 20 封。');input.disabled=false;return}
    let skipped=0;
    for(const file of files){
      if(!input.isConnected)return;
      try{
        if(file.size>2097152)throw Error();
        const content=await new Promise((yes,no)=>{const r=new FileReader();r.onload=()=>yes(r.result.split(',')[1]);r.onerror=no;r.readAsDataURL(file)});
        const data=await rpc('alerts',{content});
        if(!data.length)skipped++;
        for(const r of data){
          const j=normalize(r,r.source);
          if(!real.some(x=>x.id===j.id))unique.set(j.id,{...j,alert:true});
        }
      }catch{skipped++}
    }
    if(!input.isConnected)return;
    rows=[...unique.values()].slice(0,100);
    $('alertInfo').textContent=t(rows.length+' new links (max 100) · '+skipped+' unreadable or empty. Add the full posting later for AI review.',rows.length+' 个新链接（最多 100） · '+skipped+' 封无法解析或无结果。添加完整描述后可进行 AI 分析。');
    $('alertList').innerHTML=rows.map((j,i)=>'<label class="tick"><input name="alertPick" value="'+i+'" type="checkbox" checked>'+esc(j.company+' · '+j.title)+'</label>').join('');
    input.disabled=false;submit.disabled=!rows.length;
  };
  submit.onclick=()=>{
    const jobs=[...$('form').querySelectorAll('[name=alertPick]:checked')].map(el=>rows[Number(el.value)]);
    if(jobs.length)addItems(jobs);
  };
  $('modal').showModal()
}
function completeAlert(j){
  dialog('add');
  const f=$('form').elements;
  f.title.value=j.title;f.listing_url.value=j.listing_url;f.listing_url.readOnly=true;
  $('form').querySelector('details').hidden=true;
  f.company.focus()
}
