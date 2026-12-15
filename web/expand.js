'use strict';
// Public discovery and opt-in Codex search have separate network and consent boundaries.
let knownBoards=[], careerPages=[], extended=true;
function sourceControls(){
  const titles=Match.targets(prefs,profiles).slice(0,3).join(' · ');
  return '<div class="sources"><label class="tick"><input id="extend" type="checkbox" '+(extended?'checked ':'')+(scan?'disabled':'')+'>'+
    t('Discover employers & remote jobs','发现更多雇主与远程岗位')+'</label>'+
    (careerPages.length?buttons('careers',t('Career links · ','招聘页线索 · ')+careerPages.length,'','flat'):'')+
    buttons('scout',t('Search with Codex','用 Codex 搜索'),'search','flat')+'</div>'+
    (extended?help(t('Searches the HN hiring thread and sends up to three titles to Himalayas. No AI or resume text.',
    '读取 HN 招聘帖，向 Himalayas 发送最多三个职位名。不调用 AI，不发送简历原文。')+(titles?' · '+esc(titles):'')):'');
}
function outward(url,label){
  const link=new URL(url);
  if(link.protocol!=='https:'||link.username||link.password)return '';
  return '<a target="_blank" rel="noopener noreferrer" href="'+esc(link.href)+'">'+esc(label||link.host)+'</a>';
}
function panel(title,body){
  mode='leads';$('modal').classList.add('wide');
  $('form').innerHTML='<div class="row"><h2>'+title+'</h2>'+buttons('close',t('Close','关闭'))+'</div>'+body+'<div id="error" role="alert"></div>';
  $('modal').showModal();
}
function careersPanel(){
  panel(t('Employer links','雇主招聘页'),help(t('From public hiring posts. Check the domain and the original post before sharing information. Unverified links are never fetched automatically.',
    '来自公开招聘帖。请核对域名和原帖后再分享个人信息。软件不会自动访问未核实的外部网址。'))+
    '<input type="search" id="companySearch" placeholder="'+t('Filter by employer or domain','按雇主或域名筛选')+'"><div id="links" class="leadList"></div>');
  const filter=$('companySearch');
  filter.oninput=()=>{
    const found=careerPages.filter(p=>(p.company+' '+p.url).toLowerCase().includes(filter.value.toLowerCase()));
    $('links').innerHTML=found.map(p=>'<div class="lead"><div><strong>'+esc(p.company)+'</strong> · '+
      (p.checked?chip(t('Board read','已读取招聘系统'),'yes'):chip(t('Unverified','待核实'),'check'))+
      (p.relevant?chip(t('Title in post','原帖提到目标职位'),'blue'):'')+
      '<div>'+outward(p.url)+'</div></div>'+outward(p.source,t('HN post','原帖'))+'</div>').join('')||help(t('No matching links.','没有匹配链接。'));
  };
  filter.oninput();
}
function scoutPanel(){
  const role=Match.targets(prefs,profiles)[0]||'',place=prefs.locations?.[0]||'';
  panel(t('Search the public web with Codex','通过 Codex 搜索公开网页'),
    '<div class="pair">'+field('targetRole',t('Role','职位'),role)+field('targetPlace',t('Location','地点'),place)+'</div>'+
    '<label>'+t('Source','搜索范围')+'<select id="platform">'+['LinkedIn','Indeed','Handshake','Careers'].map(p=>'<option value="'+p+'">'+(p==='Careers'?t('Company career pages','公司官网招聘页'):p)+'</option>').join('')+'</select></label>'+
    help(t('Only the title, location and source above go to Codex. A search uses your account quota. Public results may be incomplete or outdated. No platform sign-in. Closing this window cannot cancel a sent request.',
      '仅向 Codex 提供上方职位、地点和来源。搜索会消耗你的账户额度。公开网页可能不全或已过期，不登录招聘平台。关闭窗口不会撤回已发送的请求。'))+
    '<div class="connection">'+buttons('connect',t('Check login','检查登录'),'','flat')+'<small id="connection" role="status"></small></div>'+
    '<div class="actions"><button type="button" id="lookup" class="primary">'+t('Search with my account','使用我的账户搜索')+'</button></div>'+
    '<p role="status" id="lookupStatus"></p><div id="leads" class="leadList"></div><div id="pick"></div>');
  const f=$('form'),btn=$('lookup'),status=$('lookupStatus'),list=$('leads'),pick=$('pick');
  const controls=[f.elements.targetRole,f.elements.targetPlace,$('platform')];
  controls.forEach(c=>{c.maxLength=100;c.oninput=()=>{list.textContent=pick.textContent=status.textContent=''}});
  btn.onclick=async()=>{
    const [role,place,platform]=controls.map(el=>el.value.trim());
    if(!role){status.textContent=t('Enter a job title.','请输入目标职位。');return}
    list.textContent=pick.textContent='';
    const locked=[...controls,btn,...f.querySelectorAll('[data-a=connect],[data-a=configure]')];
    locked.forEach(x=>x.disabled=true);
    try{
      if((await rpc('connection')).state!=='ready'){
        status.textContent=t('Set up Codex first, then search again.','请先配置 Codex，再重新搜索。');
        return;
      }
      if(!btn.isConnected)return;
      status.textContent=t('Searching public pages…','正在搜索公开页面…');
      const rows=await rpc('scout',{role,place,platform});
      if(!btn.isConnected)return;
      const jobs=[],ids=new Set(real.map(x=>x.id));
      const leads=rows.filter(r=>{
        const j=normalize({...r,listing_url:r.url,description:r.title},platform+' · Codex');
        if(ids.has(j.id))return false;
        ids.add(j.id);jobs.push({...j,alert:true});return true;
      });
      status.textContent=leads.length?t('Unverified leads. Open the links to confirm before adding.','以下线索待核实，请打开链接确认后再加入。'):
        t('No new public links. Try the platform links on the home page.','未找到新的公开链接。可从主页打开平台搜索。');
      list.innerHTML=leads.map((r,i)=>'<div class="lead"><label class="tick"><input type="checkbox" name="lead" value="'+i+'">'+
        esc(r.company+' · '+r.title)+'</label>'+outward(r.url)+'</div>').join('');
      if(!jobs.length)return;
      pick.innerHTML=buttons('pickLeads',t('Add selected headlines','加入选中标题'),'','primary');
      pick.firstChild.onclick=()=>{
        const chosen=[...list.querySelectorAll('input:checked')].map(el=>Number(el.value));
        if(!chosen.length)return;
        const boards=chosen.map(i=>leads[i].board).filter(Boolean);
        knownBoards=combineBoards(boards.map(b=>[b,b.split(':')[1]]),knownBoards);
        addItems(chosen.map(i=>jobs[i]));
      };
    }catch(e){status.textContent=errorNote(e)}
    finally{locked.forEach(x=>x.disabled=false)}
  };
  checkConnection(f.querySelector('[data-a=connect]'));
}
function combineBoards(fresh,prior){
  const ids=new Set(directory.map(([b])=>b.toLowerCase()));
  return [...fresh,...prior].filter(([b])=>{
    const id=b.toLowerCase();if(ids.has(id))return false;
    ids.add(id);return true;
  }).slice(0,40);
}
