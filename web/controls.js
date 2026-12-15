const boards=localApp?directory:directory.slice(0,5);
function field(name,label,value='',required=false,placeholder=''){
  return '<label>'+label+'<input name="'+name+'" value="'+esc(value)+'" placeholder="'+esc(placeholder)+'" '+(required?'required':'')+'></label>'
}
function area(name,label,value='',required=false){
  return '<label>'+label+'<textarea rows="3" name="'+name+'" '+(required?'required':'')+'>'+esc(value)+'</textarea></label>'
}
const help=s=>'<p class="help">'+s+'</p>';
function dialog(kind){
  mode=kind;
  let title='',body='',submit=t('Save','保存');
  if(kind==='profile'){
    title=t('My profile','个人资料');
    body=profileBody();
  }else if(kind==='find'){
    title=t('Find jobs','查找职位');
    body=help(t('Read public company boards directly. Select sources and narrow the titles before importing. Locations may include other countries.','直接从公司公开招聘平台读取。选择来源，并按职位名筛选。结果可能包含其他国家。'))+
    '<input type="search" id="companySearch" aria-label="Company" placeholder="'+t('Filter companies','搜索公司')+'"><div class="companies">'+boards.map(([id,name],i)=>'<label class="tick"><input type="checkbox" name="board" value="'+i+'" '+((savedSearch?.chosen?savedSearch.chosen.includes(id):savedSearch?.board?savedSearch.board.includes(String(i)):i===0)?'checked':'')+'>'+name+' · '+id.split(':')[0]+'</label>').join('')+'</div>'+
    field('custom',t('Another board · optional','其他招聘来源 · 选填'),savedSearch?.custom||'',false,'greenhouse:company, lever:company')+
    field('title',t('Title contains any of · optional','职位名包含任意词 · 选填'),savedSearch?.title||'',false,'analyst, engineer, design')+
    field('locations',t('Location contains any of · optional','地点包含任意词 · 选填'),savedSearch?.locations||'',false,'Remote, Seattle, San Diego')+
    help(t('Imports up to 100 matches per search. Repeat to refresh matching jobs. Older listings remain until you hide them.','每次最多导入 100 条。重新查找可刷新匹配项，历史岗位会保留到你手动隐藏。'));
    submit=t('Import matches','导入匹配职位');
  }else if(kind==='add'){
    title=t('Add job','添加职位');
    body='<div class="pair">'+field('company',t('Company','公司'),'',true)+field('title',t('Job title','职位名称'),'',true)+'</div>'+field('location',t('Location','地点'))+field('listing_url',t('Posting link · HTTPS','招聘链接 · HTTPS'),'',false,'https://…')+area('description',t('Job description','职位描述'),'',true)+
    '<details><summary>'+t('Import a JSON file instead','也可以导入 JSON 文件')+'</summary>'+help(t('Choose an exported list or a JSON array with company, title, location, listing_url and description.','选择导出的列表或包含 company、title、location、listing_url 和 description 的 JSON 数组。'))+'<input type="file" id="file" accept=".json,application/json"></details>';
    submit=t('Add to inbox','加入收件箱');
  }else if(kind==='filter'){
    title=t('Filter jobs','筛选职位');
    body='<label>'+t('Work authorization wording','工作授权相关措辞')+'<select name="filter"><option value="">'+t('Show all','全部显示')+'</option>'+Object.entries(labels()).map(([k,v])=>'<option value="'+k+'" '+(filter===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'+help(t('These hints come from the job text. No roles are excluded by default.','这些提示来自职位原文，默认不会排除任何岗位。'));
    body+=field('minimum',t('Minimum local fit · 0–100','最低本地估分 · 0–100'),String(minScore));
    submit=t('Apply filter','应用筛选');
  }else if(kind==='erase'){
    title=t('Clear all local data?','清空所有本地数据？');body=help(t('This removes all imported jobs, decisions and skill sets from this workspace. This cannot be undone.','这将永久删除当前工作区中的职位、投递记录和技能组。'));submit=t('Delete all','确认清空');
  }
  $('form').innerHTML='<div class="row"><h2>'+title+'</h2><button type="button" data-a="close" class="flat" aria-label="Close">'+icon('close')+'</button></div>'+body+'<div id="error" role="alert"></div><div class="actions">'+buttons('close',t('Cancel','取消'),'','flat')+(kind==='profile'&&localApp?buttons('saveSearch',t('Save & search','保存并找岗'),'search','primary'):'')+'<button class="'+(kind==='profile'?'':'primary')+'" id="submit">'+submit+'</button></div>';
  if(!$('modal').open)$('modal').showModal();
  $('modal').classList.toggle('wide',kind==='profile'||kind==='find');
  if(kind==='profile'){
    for(const input of $('form').querySelectorAll('[data-doc]'))input.onchange=()=>loadDocument(input);
    $('form').oninput=suggest;suggest();
  }else $('form').oninput=null;
  if(kind==='find')$('companySearch').oninput=e=>{
    for(const label of $('form').querySelectorAll('.companies label'))
      label.style.display=lower(label.textContent).includes(lower(e.target.value))?'':'none';
  };
  if(kind==='add')$('file').onchange=importFile;
}
function reset(){minScore=0;q=loc=filter=current='';shown=30;document.body.classList.remove('open')}
function finish(){save();$('modal').close();render()}
function addItems(jobs){
  recentOnly=false;const before=real.length;real=merge(real,jobs);demo=false;tab='inbox';reset();
  current=jobs.find(j=>real.find(x=>j.id===x.id)?.status==='inbox')?.id||'';
  finish();toast(t('New jobs added: ','新增职位 ')+(real.length-before)+t(' · Overview updated',' · 清单已更新'));
}
async function importFile(){
  const f=$('file').files[0];if(!f)return;
  try{
    if(f.size>20000000)throw Error();
    const data=JSON.parse(await f.text());
    if(!Array.isArray(data)||!data.length||data.length>2000)throw Error();
    const jobs=data.filter(x=>x.status!=='closed').map(x=>{
      const j=normalize(x);if(x.alert===true)j.alert=true;
      if(['inbox','saved','applied','hidden'].includes(x.status))j.status=x.status;
      if(Number.isSafeInteger(x.when)&&x.when>0)j.when=x.when;
      return j;
    });if(!jobs.length)throw Error();addItems(jobs)
  }catch{$('error').textContent=t('Invalid file. Check required fields, HTTPS links and limits of 2,000 jobs and 20 MB.','导入失败。检查必填项、HTTPS 链接及 2,000 条和 20 MB 限制。')}
}
const split=v=>[...new Map(clean(v).split(/[,，;；\n]/).map(clean).filter(Boolean).map(x=>[lower(x),x])).values()];
let request=0;
async function find(data){
  if(['title','locations'].some(key=>split(data.get(key)).length>40||split(data.get(key)).some(s=>s.length>160))){
    $('error').textContent=t('Use at most 40 terms per field, up to 160 characters each.','每栏最多 40 个关键词，每项最多 160 字。');return
  }
  const selected=data.getAll('board').map(i=>boards[i]);
  for(const b of split(data.get('custom'))){boardURL(b);if(!selected.some(([id])=>id===b))selected.push([b,b.split(':')[1]])}
  if(!selected.length||selected.length>8)throw Error('Select');
  const n=++request, keys=split(data.get('title')).map(lower);
  $('submit').disabled=true;$('submit').textContent=t('Reading boards…','读取中…');
  const results=await Promise.allSettled(selected.map(async([id,company])=>{
    const c=new AbortController(),timeout=setTimeout(()=>c.abort(),30000);
    try{
      if(localApp){
        const rows=await rpc('board',{board:id,titles:keys,locations:split(data.get('locations'))},c.signal);
        return rows.map(j=>normalize({...j,company},id));
      }
      const res=await fetch(boardURL(id),{credentials:'omit',referrerPolicy:'no-referrer',signal:c.signal});
      if(!res.ok)throw Error();
      const jobs=postings(id,company,await res.json());
      const places=split(data.get('locations')).map(lower);
      return jobs.filter(j=>(!keys.length||keys.some(k=>lower(j.title).includes(k)))&&(!places.length||places.some(k=>lower(j.location).includes(k))));
    }finally{clearTimeout(timeout)}
  }));
  if(n!==request||!$('modal').open)return;
  const failed=results.flatMap((r,i)=>r.status==='rejected'?[selected[i][1]]:[]),jobs=[];
  const queues=results.map(r=>r.value||[]);
  const count=queues.reduce((a,b)=>a+b.length,0);
  for(let i=0;jobs.length<Math.min(100,count);i++)for(const list of queues)if(list[i]&&jobs.length<100)jobs.push(list[i]);
  const msg=failed.length?t('Could not read ','无法读取 ')+failed.join(', ')+t('. Try another board, paste a description or import JSON.','。可换来源、粘贴职位描述或导入 JSON。'):'';
  if(!jobs.length){
    $('submit').disabled=false;$('submit').textContent=t('Try again','重试');
    $('error').textContent=msg||t('No matches. Try broader title keywords.','没有匹配项，请放宽职位关键词。');return
  }
  if(persisted)$('notice').textContent=(count>100?t('Imported the first 100 matches. Narrow your search. ','已导入前 100 条，建议缩小范围。 '):'')+msg;
  savedSearch={chosen:data.getAll('board').map(i=>boards[i][0]),locations:clean(data.get('locations')),board:data.getAll('board'),title:clean(data.get('title')),custom:clean(data.get('custom')),time:Date.now()};
  addItems(jobs)
}
$('modal').onclose=()=>{reviewRequest++;preview='';batch=null;request++;$('form').innerHTML=''};
$('form').onsubmit=async e=>{
  e.preventDefault();
  if(mode==='leads'||mode==='review'||mode==='alerts')return;
  const data=new FormData(e.target),obj=Object.fromEntries(data);
  try{
    if(mode==='find')return await find(data);
    if(mode==='profile')return commitProfile(false);
    if(mode==='add')return addItems([normalize(obj,'Manual')]);
    if(mode==='filter'){filter=obj.filter;minScore=Math.min(100,Math.max(0,Number(obj.minimum)||0))}
    if(mode==='erase'){scan?.controller.abort();prefs={};knownBoards=[];careerPages=[];extended=true;recentOnly=false;example.forEach(j=>j.status='inbox');profiles=[];real=[];demo=false;savedSearch=null;tab='inbox';reset();if(persisted)$('notice').textContent=''}
    finish()
  }catch{$('error').textContent=mode==='find'?t('Choose 1–8 boards. Use greenhouse:slug, lever:slug or ashby:slug.','请选择 1–8 个来源，格式为 greenhouse:slug、lever:slug 或 ashby:slug。'):t('Check required fields and use an HTTPS link.','请检查必填项并使用 HTTPS 链接。')}
};
document.addEventListener('keydown',e=>{
  if(e.target.classList?.contains('job')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.target.click()}
  if(e.key==='Escape'&&!$('modal').open)document.body.classList.remove('open')
});
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');if(!b)return;
  const a=b.dataset.a,i=b.dataset.i;
  if(scan&&['profile','find','erase','add','batch','tailor','review','complete','scout'].includes(a))return toast(t('Stop discovery first to edit or review.','请先停止搜索再编辑或分析。'));
  if(['profile','add','find','filter','erase'].includes(a))return dialog(a);
  if(a==='alerts'&&!scan)return alertDialog();
  if(a==='alerts'&&scan)return toast(t('Stop discovery before importing.','请先停止搜索再导入。'));
  if(a==='complete')return completeAlert(view.find(j=>j.id===current));
  if(a==='discover')return discover();
  if(a==='saveSearch')return commitProfile(true);
  if(a==='scope'){recentOnly=!recentOnly;tab='inbox';demo=false;reset();return render()}
  if(a==='careers')return careersPanel();
  if(a==='scout')return scoutPanel();
  if(a==='configure')return checkConnection(b,true);
  if(a==='connect')return checkConnection(b);
  if(a==='batch')return batchView();
  if(a==='tailor')return tailorView(view.find(j=>j.id===current));
  if(a==='downloadDoc')return downloadDraft(b);
  if(a==='clearResume'){
    for(const key of ['skills','name','text'])$('form').elements[key+i].value='';
    $('form').elements['keep'+i].checked=false;suggest();return
  }
  if(a==='review')return reviewJob(view.find(j=>j.id===current));
  if(a==='run')return runReview(b);
  if(a==='copy'){
    $('preview').parentElement.open=true;
    $('preview').select();
    navigator.clipboard.writeText(preview).then(()=>b.textContent=t('Copied','已复制')).catch(()=>$('error').textContent=t('Press Ctrl+C to copy.','请按 Ctrl+C 复制。'));
    return
  }
  if(a==='close')return $('modal').close();
  if(a==='back')return document.body.classList.remove('open');
  if(a==='extract')return extractSkills(i);
  if(a==='export'){
    const x=document.createElement('a');x.download='shortlist-jobs.json';x.href=URL.createObjectURL(new Blob([JSON.stringify(real.filter(j=>j.source!=='Himalayas').map(({ai,...item})=>item),null,2)],{type:'application/json'}));x.click();setTimeout(()=>URL.revokeObjectURL(x.href),1000);return
  }
  if(a==='select'){current=view[i].id;document.body.classList.add('open');draw();if(matchMedia('(max-width:810px)').matches)scrollTo(0,0);return}
  if(a==='more'){shown+=30;return draw()}
  if(a==='tab'){tab=i;recentOnly=false;reset()}
  if(a==='reset')reset();
  if(a==='switch'){recentOnly=false;demo=!demo;tab='inbox';reset();if(persisted)$('notice').textContent=''}
  if(a==='lang')zh=!zh;
  if(['apply','save','hide','restore'].includes(a)){
    const id=i!==''&&i!==undefined?view[i].id:current;
    const j=(demo?example:real).find(x=>x.id===id);
    j.status=a==='save'?(j.status==='saved'?'inbox':'saved'):a==='hide'?'hidden':a==='apply'?'applied':'inbox';
    toast((demo?t('Sample · ','示例 · '):'')+j.title+' · '+names()[j.status]);
    document.body.classList.remove('open')
  }
  save();render()
});
start();