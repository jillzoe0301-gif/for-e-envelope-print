'use strict';
(() => {
 const BASE='http://127.0.0.1:17831', KEY='for-e-local-print-link-v1', DPI=300;
 const SIZES={small:[246,120],medium:[237,172],large:[359,248]}, names={small:'小信封',medium:'中信封',large:'大信封'};
 const by=id=>document.getElementById(id), print=by('printBtn'), size=by('size'), mode=by('printMode'), preview=by('envelope');
 const options=document.querySelector('.qe-options'), command=document.querySelector('.qe-command-caption');
 if(!print||!size||!mode||!preview||!options||!command)return;
 const mk=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
 const button=(txt,cls='lp-button')=>{const b=mk('button',cls,txt);b.type='button';return b};
 const read=()=>{try{let a=JSON.parse(localStorage.getItem(KEY)||'{}');return {token:typeof a.token==='string'?a.token:'',enabled:a.enabled===true}}catch{return {token:'',enabled:false}}};
 let setting=read(),busy=false,bypass=false;
 function store(s){try{localStorage.setItem(KEY,JSON.stringify(s));setting=s;return true}catch{return false}}
 const card=mk('details','qe-details lp-settings'), title=mk('summary','','本機直接列印（印表機／紙匣）');
 const body=mk('div','qe-detail-body');card.append(title,body);options.prepend(card);
 const expl=mk('p','lp-help','安裝本機列印助手，設定各尺寸的印表機與紙匣；啟用後點一下列印即可送出。原有瀏覽器列印不受影響。');body.append(expl);
 const links=mk('div','lp-actions');
 const download=mk('a','lp-link','下載列印助手 ZIP');download.href='/downloads/FOR-e_Local_Print_Helper_v1.zip';download.download='FOR-e_Local_Print_Helper_v1.zip';
 const local=mk('a','lp-link','開啟本機設定');local.href=BASE+'/';local.target='_blank';local.rel='noopener noreferrer';links.append(download,local);body.append(links);
 const lab=mk('label','','本機連線碼');lab.htmlFor='local-print-token';
 const input=mk('input');input.type='password';input.id='local-print-token';input.autocomplete='off';input.value=setting.token;input.placeholder='貼上本機助手提供的連線碼';body.append(lab,input);
 const row=mk('div','lp-actions'), connect=button('儲存並啟用','lp-button lp-primary'), test=button('測試連線'), off=button('停用直接列印');
 row.append(connect,test,off);body.append(row);
 const tools=mk('div','lp-actions'), normal=button('使用瀏覽器列印'), check=button('檢查列印圖樣');tools.append(normal,check);body.append(tools);
 const status=mk('div','lp-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');body.append(status);
 const note=mk('p','lp-help','此功能限本機已啟動助手的電腦。Chrome 首次可能詢問本機網路存取權限；請允許此 FOR-e 網站。');body.append(note);
 const badge=button('設定本機列印','lp-badge');command.append(badge);badge.onclick=()=>{card.open=true;card.scrollIntoView({behavior:'smooth',block:'nearest'})};
 const announce=mk('div','lp-toast');announce.setAttribute('role','status');announce.hidden=true;document.body.append(announce);
 let toastTimer;
 function message(msg,error=false,show=false){status.textContent=msg;status.classList.toggle('error',error);if(show){announce.textContent=msg;announce.classList.toggle('error',error);announce.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>announce.hidden=true,error?10000:4500)}}
 function refresh(){
  badge.textContent=setting.enabled?'本機直接列印已啟用':'設定本機列印';
  badge.classList.toggle('enabled',setting.enabled);
  title.textContent=setting.enabled?'本機直接列印（已啟用）':'本機直接列印（印表機／紙匣）';
  off.disabled=!setting.enabled;
  if(!busy){const text=(setting.enabled?'直接列印 ':'列印 ')+(mode.value==='single'?1:3)+' 張信封';if(print.textContent!==text)print.textContent=text}
 }
 new MutationObserver(refresh).observe(print,{childList:true,characterData:true,subtree:true});mode.addEventListener('change',()=>queueMicrotask(refresh));
 async function request(path,token,data,timeout=12000){
  const ctrl=new AbortController(), timer=setTimeout(()=>ctrl.abort(),timeout);
  try{
   const opts={headers:{'X-Fore-Token':token},mode:'cors',cache:'no-store',credentials:'omit',signal:ctrl.signal};
   if(data!==undefined){opts.method='POST';opts.headers['Content-Type']='application/json';opts.body=JSON.stringify(data)}
   const r=await fetch(BASE+path,opts);let j;try{j=await r.json()}catch{throw Error('本機列印助手回應格式不正確。')}
   if(!r.ok)throw Error(j.error||'本機列印助手作業失敗。');return j;
  }catch(e){if(e.name==='AbortError'||e instanceof TypeError)throw Error('無法連線或等待逾時。請確認本機助手、瀏覽器權限及列印佇列。');throw e}
  finally{clearTimeout(timer)}
 }
 function tokenValue(){const t=input.value.trim();if(!/^[A-Za-z0-9_-]{32,128}$/.test(t))throw Error('請先從本機助手設定頁複製有效連線碼。');return t}
 function profileStatus(r){return Object.keys(SIZES).map(k=>names[k]+'：'+(r.profiles?.[k]?.configured?'已設定':'未設定')).join(' ／ ')}
 async function connectAction(enable){
  connect.disabled=test.disabled=true;
  try{
   const token=tokenValue();message('正在測試本機連線…');
   const r=await request('/api/status',token);if(!r.ready)throw Error('本機助手已連線，但此作業系統不支援實體列印。');
   if(enable){if(!Object.values(r.profiles||{}).some(p=>p.configured))throw Error('請先在本機助手設定至少一個信封尺寸。');if(!store({token,enabled:true}))throw Error('無法儲存本機連線設定。');refresh()}
   message((enable?'已啟用本機直接列印。':'本機連線正常。')+' '+profileStatus(r));
  }catch(e){message(e.message,true)}finally{connect.disabled=test.disabled=false}
 }
 connect.onclick=()=>connectAction(true);test.onclick=()=>connectAction(false);
 off.onclick=()=>{if(store({...setting,enabled:false})){refresh();message('已改回原有瀏覽器列印。')}else message('無法儲存設定。',true)};
 normal.onclick=()=>{if(busy)return;bypass=true;try{print.click()}finally{bypass=false}};
 const get=id=>by(id)?.value||'';
 function destinations(){
  if(mode.value==='single'){if(![get('company'),get('address'),get('recipient')].some(x=>x.trim()))throw Error('請先填寫收件資料。');return [null]}
  const list=[1,2,3].map(i=>({zipcode:get('d'+i+'_zipcode'),address:get('d'+i+'_address'),company:get('d'+i+'_company'),recipient:get('d'+i+'_recipient')}));
  if(list.some(d=>![d.address,d.company,d.recipient].some(x=>x.trim())))throw Error('三處通報尚有空白收件資料，請確認三個地點。');
  return list;
 }
 const textClasses=['zip-to-line','line-address','line-company','memo'];
 function updateClone(clone,data){
  if(!data)return;
  const inner=clone.querySelector('.address-inner');if(!inner)throw Error('找不到信封文字版型。');
  const memo=inner.querySelector('.memo')?.textContent||'';
  const vals=['TO：'+data.zipcode,data.address,[data.company,data.recipient].filter(x=>x.trim()).join('　'),memo];
  inner.replaceChildren();
  textClasses.forEach((cls,i)=>{if(i===0||vals[i].trim()){const line=mk('div',cls,vals[i]);inner.append(line)}});
 }
 function graphemes(s){if(typeof Intl.Segmenter==='function')return [...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(s)].map(g=>[g.index,g.segment]);let i=0;return Array.from(s,x=>{const pos=i;i+=x.length;return[pos,x]})}
 function paintLine(ctx,node,base){
  const cs=getComputedStyle(node);if(cs.display==='none'||!node.textContent.trim())return;
  const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);const lines=[];
  for(let text=walker.nextNode();text;text=walker.nextNode()){
   for(const [i,g] of graphemes(text.data)){
    if(g==='\n'||g==='\r')continue;
    const range=document.createRange();range.setStart(text,i);range.setEnd(text,i+g.length);
    const box=range.getBoundingClientRect();if(!box.height||!box.width)continue;
    let line=lines.find(l=>Math.abs(l.top-box.top)<1);
    if(!line){line={top:box.top,left:box.left,height:box.height,text:''};lines.push(line)}
    line.left=Math.min(line.left,box.left);line.height=Math.max(line.height,box.height);line.text+=g;
   }
  }
  ctx.font=cs.fontStyle+' '+cs.fontWeight+' '+cs.fontSize+' '+cs.fontFamily;
  ctx.fillStyle=cs.color;ctx.textAlign='left';ctx.textBaseline='alphabetic';
  for(const line of lines){
   const metrics=ctx.measureText(line.text),ascent=metrics.fontBoundingBoxAscent||Number.parseFloat(cs.fontSize)*.82,descent=metrics.fontBoundingBoxDescent||Number.parseFloat(cs.fontSize)*.18;
   const baseline=line.top-base.top+(line.height-ascent-descent)/2+ascent;
   ctx.fillText(line.text,line.left-base.left,baseline);
  }
 }
 async function buildPages(){
  const dims=SIZES[size.value];if(!dims)throw Error('找不到信封尺寸。');
  const data=destinations(),[w,h]=dims;
  if(data.length===3&&size.value!=='large')throw Error('三處通報須使用大信封。');
  if(document.fonts?.ready)await document.fonts.ready;
  const pages=[];
  const holder=mk('div');holder.setAttribute('aria-hidden','true');
  Object.assign(holder.style,{position:'fixed',left:'-20000px',top:'0',width:w+'mm',height:h+'mm',visibility:'hidden',pointerEvents:'none',overflow:'visible'});
  preview.parentElement.append(holder);
  try{
   for(const d of data){
    const clone=preview.cloneNode(true);Object.assign(clone.style,{width:w+'mm',height:h+'mm',maxWidth:'none',maxHeight:'none',margin:'0',transform:'none',position:'relative',visibility:'hidden'});
    holder.append(clone);updateClone(clone,d);
    const bounds=clone.getBoundingClientRect();if(Math.abs(bounds.width-w*96/25.4)>3||Math.abs(bounds.height-h*96/25.4)>3)throw Error('列印版型尺寸與信封不符，請使用原有瀏覽器列印。');
    const canvas=document.createElement('canvas');canvas.width=Math.round(w*DPI/25.4);canvas.height=Math.round(h*DPI/25.4);
    const ctx=canvas.getContext('2d');if(!ctx)throw Error('無法產生列印圖樣。');
    ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.scale(canvas.width/bounds.width,canvas.height/bounds.height);
    const lines=clone.querySelectorAll('.address-inner .zip-to-line,.address-inner .line-address,.address-inner .line-company,.address-inner .memo');
    if(!lines.length)throw Error('找不到可列印的信封文字。');
    for(const line of lines)paintLine(ctx,line,bounds);
    pages.push(canvas.toDataURL('image/jpeg',.95).split(',')[1]);clone.remove();
   }
  }finally{holder.remove()}
  return pages;
 }
 check.onclick=async()=>{
  check.disabled=true;
  try{
   const pages=await buildPages(),d=mk('dialog','lp-preview-dialog'),bar=mk('div','lp-dialog-title'),close=button('關閉');
   bar.append(mk('strong','','本機列印實際圖樣（白底，不含信封底圖）'),close);d.append(bar);
   pages.forEach((p,i)=>{const img=mk('img');img.alt='信封第 '+(i+1)+' 張';img.src='data:image/jpeg;base64,'+p;d.append(img)});
   close.onclick=()=>d.close();d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
  }catch(e){message(e.message,true,true)}finally{check.disabled=false}
 };
 print.addEventListener('click',async e=>{
  if(bypass||!setting.enabled)return;
  e.preventDefault();e.stopImmediatePropagation();if(busy)return;
  busy=true;const disabled=[...document.querySelectorAll('main .panel input, main .panel select, main .panel textarea, main .panel button')].map(n=>[n,n.disabled]);disabled.forEach(([n])=>n.disabled=true);print.textContent='處理列印中…';
  try{
   const chosenSize=size.value,token=setting.token;
   const s=await request('/api/status',token);if(!s.ready)throw Error('本機列印助手尚未就緒。');
   if(!s.profiles?.[chosenSize]?.configured)throw Error('尚未設定'+names[chosenSize]+'的印表機／紙匣，請開啟本機設定。');
   const pages=await buildPages();if(size.value!==chosenSize)throw Error('列印尺寸已變更，請重新確認後列印。');
   const job={jobId:crypto.randomUUID(),size:chosenSize,pages};
   message('正在送出 '+pages.length+' 張信封…',false,true);
   const r=await request('/api/print',token,job,125000);
   if(!r.submitted)throw Error('無法確認送出結果，請先查看印表機佇列。');
   message('已將 '+r.pages+' 張信封送入印表機佇列。',false,true);
  }catch(e){card.open=true;message(e.message+' 若已送出工作，請先確認印表機佇列再重印。',true,true)}
  finally{busy=false;disabled.forEach(([n,v])=>n.disabled=v);refresh()}
 },true);
 refresh();message(setting.enabled?'已記住配對設定。請保持本機助手運作。':'尚未啟用。可繼續使用原有瀏覽器列印。');
})();
