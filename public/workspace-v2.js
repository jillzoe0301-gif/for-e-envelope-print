'use strict';
(() => {
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const escape = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today = () => {const d = new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const format = v => String(v||'').replaceAll('-','/');
const DB = 'for-e-workspace-v2-records';
const legacyKeys = ['for-e-doc-system-v1','for-e-doc-v133'];
const groups = [
 ['工作台',[['home','工作台首頁','所有日常作業與快速入口']]],
 ['文件與簽收',[['receipt','文件簽收單','一般文件交付、清點與簽收'],['return','客戶還函簽收單','勞動部、工人與雇主還函文件'],['termination','解約簽收單','解約文件移交、點收與簽名'],['escape','逃跑簽收單','保留既有多語文件選項'],['seal','用印申請明細','既有用印、速別與回收方式']]],
 ['列印與標籤',[['envelope','信封列印','地址範本與三處通報'],['workerLabel','工人資料本標籤貼','工人姓名、雇主及資料編號'],['employerLabel','雇主資料本標籤貼','公司名稱及客戶資料編號'],['customerLabel','新客戶標籤','新客戶基本資料及承辦資訊'],['archive','歸檔裝箱封面','箱號、歸檔期間與文件種類']]],
 ['行政小工具',[['days','天數計算','日期差、含首尾及日期加減']]],
 ['資料管理',[['history','歷史紀錄與備份','查詢文件、標籤與歸檔紀錄']]]
];
const modules = Object.fromEntries(groups.flatMap(([g,items])=>items.map(([id,name,desc])=>[id,{id,name,desc,group:g}])));
const legacy = ['return','escape','seal'];
const labelTypes = ['workerLabel','employerLabel','customerLabel'];
const printables = ['receipt','termination','archive',...labelTypes];
const defaults = id => {
 if(id==='receipt'||id==='termination')return {company:'',worker:'',date:today(),handler:'',receiver:'',items:'',reason:'',title:modules[id].name};
 if(id==='archive')return {company:'',department:'',boxNo:'',category:'',dateFrom:'',dateTo:'',archiveDate:today(),handler:'',location:'',remarks:''};
 if(labelTypes.includes(id))return {company:'',name:'',code:'',country:'',department:'',handler:'',date:'',notes:'',width:90,height:45,font:13,copies:1,template:'original',batch:'',startSlot:1,business:'',period:'',agency:'',fontPt:id==='workerLabel'?16:id==='customerLabel'?12:24};
 if(id==='days')return {start:today(),end:today(),offset:30,include:'yes',unit:'calendar'};
 return {};
};
function readArray(key){try{const v=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(v)?v:[]}catch{return []}}
const records = ()=>readArray(DB);
function legacyRecords(){const a=readArray(legacyKeys[0]);return (a.length?a:readArray(legacyKeys[1])).filter(r=>legacy.includes(r.type));}
function saveRecords(value){localStorage.setItem(DB,JSON.stringify(value))}
let active='home', drafts={}, editIds={}, toastTimer;
const getDraft = id => drafts[id] ||= defaults(id);
function toast(v){const t=$('#toast');t.textContent=v;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,2500)}
function field(key,label,value,opts={}){
 const attr=' id="f-'+key+'" data-field="'+key+'"';
 let input;
 if(opts.options)input='<select'+attr+'>'+opts.options.map(([v,l])=>'<option value="'+escape(v)+'" '+(String(value)===String(v)?'selected':'')+'>'+escape(l)+'</option>').join('')+'</select>';
 else if(opts.type==='textarea')input='<textarea'+attr+' rows="'+(opts.rows||3)+'" placeholder="'+escape(opts.placeholder||'')+'">'+escape(value)+'</textarea>';
 else input='<input'+attr+' type="'+(opts.type||'text')+'" value="'+escape(value)+'" placeholder="'+escape(opts.placeholder||'')+'" '+(opts.min!==undefined?'min="'+opts.min+'" max="'+opts.max+'" step="'+(opts.step||1)+'"':'')+'>';
 return '<div class="field '+(opts.full?'full':'')+'"><label for="f-'+key+'">'+escape(label)+'</label>'+input+(opts.hint?'<small>'+escape(opts.hint)+'</small>':'')+'</div>';
}
const f=(d,k,l,o={})=>field(k,l,d[k],o);
const header=()=>'<img class="print-header" src="/workspace-group-header.jpg" alt="灃禾集團表頭">';
const tr=(k,v)=>'<tr><th>'+escape(k)+'</th><td>'+escape(v)+'</td></tr>';
function nav(){
 $('#nav').innerHTML=groups.map(([g,items])=>'<div class="nav-group"><div class="nav-label">'+g+'</div>'+items.map(([id,name])=>'<button class="nav-item '+(active===id?'active':'')+'" data-go="'+id+'">'+escape(name)+'</button>').join('')+'</div>').join('');
}
function go(id, record){
 if(!modules[id])id='home';
 const h='#'+id+(record?'?record='+encodeURIComponent(record):'');
 if(location.hash===h)render();else location.hash=h;
}
function parseRoute(){const [id,q='']=location.hash.slice(1).split('?');return {id:modules[id]?id:'home',record:new URLSearchParams(q).get('record')}}
function card(id){const m=modules[id];return '<button class="tool-card" data-go="'+id+'"><span class="mini">'+escape(m.group)+'</span><strong>'+escape(m.name)+'</strong><p>'+escape(m.desc)+'</p></button>'}
function home(){
 const count=records().length+legacyRecords().length;
 return '<div class="hero"><div><div class="kicker">FOR-e ADMIN WORKSPACE</div><h2>行政日常，一站完成。</h2><p>製作簽收單、信封、資料本標籤與歸檔封面。<br>選擇下方功能，即可開始作業。</p></div><div class="hero-number"><b>11</b><small>日常作業工具</small></div></div>'+groups.filter(([g])=>!['工作台','資料管理'].includes(g)).map(([g,items])=>'<div class="section-heading"><h2>'+g+'</h2><small>'+items.length+' 項功能</small></div><div class="cards">'+items.map(([id])=>card(id)).join('')+'</div>').join('')+'<div class="section-heading"><h2>資料管理</h2><small>本機已儲存 '+count+' 筆文件／標籤</small></div><div class="cards">'+card('history')+'</div>';
}
function receiptEditor(d,id){
 const termination=id==='termination';
 return '<div class="subsection">基本資料</div><div class="form-grid">'+f(d,'title','表單名稱',{full:true})+f(d,'company','公司／雇主名稱',{full:true})+f(d,'worker','工人姓名（選填）')+f(d,'date',termination?'解約／交付日期':'交付日期',{type:'date'})+f(d,'handler','承辦人')+f(d,'receiver','點收人')+'</div><div class="subsection">文件明細</div><div class="form-grid">'+f(d,'items','文件項目與份數',{type:'textarea',full:true,rows:6,placeholder:'每行一項，例如：護照正本 1 份\n居留證影本 1 份',hint:'只列印實際輸入的項目，每行成為一筆明細。'})+f(d,'reason',termination?'解約／移交說明':'備註／交付說明',{type:'textarea',full:true})+'</div>';
}
function receiptPreview(d,id){
 const rows=String(d.items||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 return '<article class="sheet">'+header()+'<h1>'+escape(d.title||modules[id].name)+'</h1><table class="doc-table">'+tr('公司／雇主',d.company)+tr('工人姓名',d.worker)+tr(id==='termination'?'解約／交付日期':'交付日期',format(d.date))+tr('承辦人',d.handler)+'</table><div style="margin:14px 0 8px;font-weight:bold">文件點收明細</div><table class="doc-table"><thead><tr><th style="width:12%">序號</th><th>文件項目／份數</th><th style="width:17%">點收</th></tr></thead><tbody>'+(rows.length?rows.map((r,i)=>'<tr><td>'+String(i+1).padStart(2,'0')+'</td><td>'+escape(r)+'</td><td>□</td></tr>').join(''):'<tr><td colspan="3" style="height:48px;color:#777">（尚未填寫文件項目）</td></tr>')+'</tbody></table><table class="doc-table" style="margin-top:12px">'+tr(id==='termination'?'解約／移交說明':'備註／交付說明',d.reason)+'</table><div class="signatures"><div>交付人：</div><div>點收人：'+escape(d.receiver)+'</div><div>主管簽名：</div><div>點收日期：</div></div><p class="note">請核對上述文件及份數，確認無誤後簽名。</p></article>';
}
function labelEditor(d,id){
 const worker=id==='workerLabel',customer=id==='customerLabel'&&d.template!=='short',original=d.template!=='custom';
 const headerText=worker?'工人紅本本範本｜每頁 16 格（2 欄 × 8 列）':customer?'新客戶貼紙範本｜每頁 10 格（2 欄 × 5 列）':'公司簡稱範本｜每頁 10 格（2 欄 × 5 列）';
 const fields=original?(worker?f(d,'code','日期／資料編號',{placeholder:'例如：1151001'})+f(d,'company','雇主簡稱')+f(d,'name','工人姓名',{full:true}):customer?f(d,'company','公司名稱',{full:true})+f(d,'business','業務')+f(d,'agency','仲介別')+f(d,'period','合約起訖日',{full:true,placeholder:'115.10.01~118.09.30'}):f(d,'company','公司／雇主簡稱',{full:true})):(f(d,'company',worker?'雇主名稱':'公司／客戶名稱',{full:true})+(worker?f(d,'name','工人姓名',{full:true})+f(d,'country','國籍'):f(d,'name','負責人／聯絡人'))+f(d,'code','資料編號')+f(d,'department','服務組／部門')+f(d,'handler','承辦人')+f(d,'date','日期',{type:'date'})+f(d,'notes','其他資料',{full:true,type:'textarea'}));
 return '<div class="form-grid">'+f(d,'template','列印範本',{options:[['original',id==='customerLabel'?'新客戶貼紙（完整欄位）':'依現有 Word 貼紙範本'],...(id==='customerLabel'?[['short','新客戶標籤貼紙（公司簡稱）']]:[]),['custom','自訂尺寸與欄位']],full:true})+'</div><div class="notice">'+(original?headerText+'，依照原始貼紙欄位與格數。':'自訂模式：A4 四邊 10 mm，標籤間距 2 mm。')+'</div><div class="subsection">單筆標籤內容</div><div class="form-grid">'+fields+'</div>'+(original?'<div class="subsection">批次貼上（選填）</div><div class="form-grid">'+f(d,'batch','每行一張，不同欄以 Tab 或 | 分隔',{type:'textarea',full:true,rows:5,placeholder:worker?'1151001 | 雇主簡稱 | 工人姓名':customer?'公司名稱 | 業務 | 合約起訖日 | 仲介別':'公司簡稱一\n公司簡稱二',hint:'填寫批次資料時優先使用批次內容；可從 Excel 直接複製貼上。'})+'</div>':'')+'<div class="subsection">列印設定</div><div class="form-grid">'+(original?f(d,'startSlot','由第幾格開始印',{type:'number',min:1,max:worker?16:10})+f(d,'fontPt','字級（pt）',{type:'number',min:8,max:32}):f(d,'width','寬度（mm）',{type:'number',min:30,max:190})+f(d,'height','高度（mm）',{type:'number',min:18,max:277})+f(d,'font','字級（px）',{type:'number',min:9,max:28}))+f(d,'copies','每筆列印份數',{type:'number',min:1,max:100})+'</div><div class="notice">列印時請選擇實際大小／100%，並關閉頁首頁尾。原有貼紙範本使用無邊界 A4；請依印表機與貼紙實際位置試印。</div>';
}
function labelConfig(d,id){
 const n=Number(d.copies);
 if(!Number.isInteger(n)||n<1||n>100)return null;
 if(d.template!=='custom'){
  const worker=id==='workerLabel',per=worker?16:10,start=Number(d.startSlot),w=worker?105:104.49,h=worker?36.99:59.39;
  const pt=Number(d.fontPt);if(!Number.isInteger(start)||start<1||start>per||!Number.isFinite(pt)||pt<8||pt>32)return null;
  const lines=String(d.batch||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean),data=lines.length?lines.map(line=>{const parts=line.split(/\t|\|/).map(x=>x.trim());return worker?{code:parts[0],company:parts[1],name:parts[2]}:id==='customerLabel'&&d.template!=='short'?{company:parts[0],business:parts[1],period:parts[2],agency:parts[3]}:{company:line}}):[d];
  if(data.length*n>500)return null;
  return {w,h,n,cols:2,rows:per/2,per,start,original:true,data,pt};
 }
 const w=Number(d.width),h=Number(d.height),font=Number(d.font);
 if(!Number.isFinite(w)||w<30||w>190||!Number.isFinite(h)||h<18||h>277||!Number.isFinite(font)||font<9||font>28)return null;
 const cols=Math.floor(192/(w+2)),rows=Math.floor(279/(h+2));
 return {w,h,n,font,cols,rows,per:cols*rows,start:1,original:false,data:[d]};
}
function labelPreview(d,id){
 const c=labelConfig(d,id);if(!c)return '<div class="error">請輸入有效尺寸、份數及起印格數（單次最多 500 張）。</div>';
 const worker=id==='workerLabel',customer=id==='customerLabel'&&d.template!=='short';
 const line=(l,v)=>v?'<span>'+l+'：'+escape(v)+'</span>':'';
 const makeLabel=x=>{
  const content=c.original?(worker?'<strong>'+escape([x.code,x.company,x.name].filter(Boolean).join(' '))+'</strong>':customer?'<b>公司名稱：'+escape(x.company)+'</b><b>業務：'+escape(x.business)+'</b><b>合約起訖日：'+escape(x.period)+'</b><b>仲介別：'+escape(x.agency)+'</b>':'<strong>'+escape(x.company)+'</strong>'):'<div class="label-top">'+escape(modules[id].name.replace('標籤貼','').replace('標籤',''))+'</div><strong>'+escape(worker?x.name||'工人姓名':x.company||'公司名稱')+'</strong>'+line(worker?'雇主':'聯絡人',worker?x.company:x.name)+(worker?line('國籍',x.country):'')+line('編號',x.code)+line('部門',x.department)+line('承辦',x.handler)+line('日期',format(x.date))+(x.notes?'<span>'+escape(x.notes)+'</span>':'');
  return '<div class="label-item '+(c.original?(worker?'worker-original':customer?'customer-original':'employer-original'):'')+'" style="width:'+c.w+'mm;height:'+c.h+'mm;--label-font:'+(c.font||21)+'px;--template-font:'+(c.pt||16)+'pt">'+content+'</div>';
 };
 const slots=Array(c.start-1).fill('<div class="label-item blank-label" style="width:'+c.w+'mm;height:'+c.h+'mm"></div>');
 c.data.forEach(x=>{for(let j=0;j<c.n;j++)slots.push(makeLabel(x))});
 let out='<div class="notice no-print">A4 每頁最多 '+c.per+' 張 · 共 '+Math.ceil(slots.length/c.per)+' 頁；起印位置：第 '+c.start+' 格。</div>';
 for(let i=0;i<slots.length;i+=c.per){out+='<article class="label-page '+(c.original?'original-page':'')+'" style="grid-template-columns:repeat('+c.cols+','+c.w+'mm)">'+slots.slice(i,i+c.per).join('')+'</article>'}
 return out;
}
function archiveEditor(d){
 return '<div class="subsection">箱件基本資訊</div><div class="form-grid">'+f(d,'company','公司／單位名稱',{full:true})+f(d,'department','部門')+f(d,'boxNo','箱號',{placeholder:'例：2026-001'})+f(d,'category','文件類別',{full:true,placeholder:'例：工人資料、雇主資料、簽收單'})+f(d,'dateFrom','資料起始日',{type:'date'})+f(d,'dateTo','資料截止日',{type:'date'})+f(d,'archiveDate','裝箱日期',{type:'date'})+f(d,'handler','歸檔承辦')+f(d,'location','存放位置',{full:true})+f(d,'remarks','箱內內容／備註',{full:true,type:'textarea'})+'</div>';
}
function archivePreview(d){
 return '<article class="sheet">'+header()+'<div class="archive-heading">歸檔裝箱封面</div><div class="archive-box"><div>箱　號 / BOX NO.</div><strong>'+escape(d.boxNo||'＿＿＿＿')+'</strong></div><table class="doc-table">'+tr('公司／單位',d.company)+tr('部門',d.department)+tr('文件類別',d.category)+tr('資料期間',[format(d.dateFrom),format(d.dateTo)].join(' ～ '))+tr('裝箱日期',format(d.archiveDate))+tr('歸檔承辦',d.handler)+tr('存放位置',d.location)+tr('箱內內容／備註',d.remarks)+'</table></article>';
}
function preview(id,d){return labelTypes.includes(id)?labelPreview(d,id):id==='archive'?archivePreview(d):receiptPreview(d,id)}
function printable(id){
 const d=getDraft(id);
 const body=labelTypes.includes(id)?labelEditor(d,id):id==='archive'?archiveEditor(d):receiptEditor(d,id);
 return '<div class="editor-grid"><section class="panel editor"><div class="panel-title"><h2>填寫資料</h2><small>即時預覽</small></div><div class="panel-body">'+body+'</div></section><section class="panel"><div class="panel-title"><h2>列印預覽</h2><small>A4 / PDF</small></div><div class="preview" id="preview">'+preview(id,d)+'</div></section></div>';
}
const dayMs=86400000;
function dayValue(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s||''))return NaN;const n=Date.parse(s+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s?n:NaN}
function weekdays(a,b,include){let first=include?a:a+dayMs;if(first>b)return 0;let n=Math.round((b-first)/dayMs)+1;let sum=Math.floor(n/7)*5;for(let i=0;i<n%7;i++){const wd=new Date(first+i*dayMs).getUTCDay();if(wd>=1&&wd<=5)sum++}return sum}
function dayResult(d){
 const start=dayValue(d.start),end=dayValue(d.end),raw=String(d.offset).trim(),offset=Number(raw);
 let details='';
 if(Number.isFinite(start)&&Number.isFinite(end)&&end>=start){const diff=Math.round((end-start)/dayMs),incl=d.include==='yes';details='<div class="metric"><small>日曆天（'+(incl?'含起訖日':'不含起日')+'）</small><strong>'+(diff+(incl?1:0))+' 天</strong></div><div class="metric"><small>週一至週五（'+(incl?'含起訖日':'不含起日')+'）</small><strong>'+weekdays(start,end,incl)+' 天</strong></div>'}
 else details='<div class="notice">請輸入有效日期，截止日不可早於起始日。</div>';
 let out='<div class="day-results">'+details+'</div>';
 if(Number.isFinite(start)&&raw!==''&&Number.isInteger(offset)&&Math.abs(offset)<=36500){let target=start+offset*dayMs;const date=new Date(target);out+='<div class="metric" style="margin-top:14px"><small>起始日 '+(offset<0?'減去':'加上')+' '+Math.abs(offset)+' 天（起日為第 0 天）</small><strong class="result-date">'+escape(date.toISOString().slice(0,10).replaceAll('-','/'))+'</strong></div>'}
 else out+='<div class="notice">日期加減請輸入 -36500 至 36500 的整數天數。</div>';
 return out;
}
function dayEditor(){
 const d=getDraft('days');
 return '<div class="card"><div class="panel-title"><h2>日期區間與日期推算</h2><small>日曆天 / 平日</small></div><div class="panel-body"><div class="form-grid">'+f(d,'start','起始日',{type:'date'})+f(d,'end','截止日',{type:'date'})+f(d,'include','天數計算方式',{options:[['yes','含起日與截止日'],['no','不含起日、含截止日']]})+f(d,'offset','日期加減天數',{type:'number',min:-36500,max:36500,hint:'負數代表往前推算'})+'</div><div id="day-result">'+dayResult(d)+'</div><div class="notice">平日僅排除週六及週日，未自動扣除國定假日或特殊休假日；如涉及法定期限，仍須依實際規定確認。</div></div></div>';
}
function recordTitle(id,d){if(labelTypes.includes(id)&&d.batch?.trim()){const lines=d.batch.trim().split(/\r?\n/).filter(x=>x.trim());return lines[0].split(/\t|\|/).map(x=>x.trim()).join(' · ')+(lines.length>1?' 等 '+lines.length+' 筆':'')}return id==='archive'?d.boxNo||d.category||'未填箱號':id==='workerLabel'?d.name||d.company||'未填工人':d.company||d.name||'未填公司'}
function history(){
 const list=[...records().map(r=>({...r,source:'new'})),...legacyRecords().map(r=>({...r,source:'legacy'}))];
 list.sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));
 return '<div class="card"><div class="panel-title"><h2>文件與列印紀錄</h2><small>共 '+list.length+' 筆</small></div><div class="panel-body"><div class="field"><label for="history-search">搜尋名稱、類型或備註</label><input id="history-search" placeholder="輸入關鍵字"></div></div><div class="history-scroll">'+(list.length?'<table class="history-table"><thead><tr><th>類型</th><th>名稱／箱號</th><th>更新時間</th><th>操作</th></tr></thead><tbody>'+list.map(r=>'<tr data-search="'+escape([modules[r.type]?.name,r.title,r.subtitle,r.updatedAt].join(' '))+'"><td>'+escape(modules[r.type]?.name||r.type)+'</td><td>'+escape(r.title||'')+'</td><td>'+escape(r.updatedAt||'')+'</td><td><div class="row-controls"><button class="btn small" data-open="'+escape(r.id)+'" data-type="'+escape(r.type)+'" data-source="'+r.source+'">開啟</button><button class="btn small danger" data-delete="'+escape(r.id)+'" data-source="'+r.source+'">刪除</button></div></td></tr>').join('')+'</tbody></table>':'<div class="empty">尚未儲存任何紀錄。</div>')+'</div></div><div class="notice">儲存資料僅保留於目前瀏覽器，非雲端多人共用。可匯出備份；舊版信封範本仍在信封列印工具內。</div>';
}
function actions(id){
 if(printables.includes(id))return '<button class="btn" data-action="reset">清空</button><button class="btn" data-action="save">儲存紀錄</button><button class="btn primary" data-action="print">列印 / PDF</button>';
 if(id==='history')return '<button class="btn" data-action="export">匯出備份</button><button class="btn primary" data-action="import">匯入備份</button><input id="backup-file" type="file" accept=".json,application/json" hidden>';
 if(legacy.includes(id))return '<a class="btn" href="/documents.html#'+id+'" target="_blank" rel="noopener">獨立視窗</a>';
 if(id==='envelope')return '<a class="btn" href="/for-e-envelope-print-system.html" target="_blank" rel="noopener">獨立視窗</a>';
 return '';
}
function render(){
 const route=parseRoute();active=route.id;const m=modules[active];
 if(route.record&&printables.includes(active)&&editIds[active]!==route.record){const r=records().find(r=>r.id===route.record&&r.type===active);if(r){drafts[active]={...defaults(active),...r.data};editIds[active]=r.id}}
 nav();$('#breadcrumb').textContent=m.name;$('#title').textContent=m.name;$('#description').textContent=m.desc;$('#eyebrow').textContent=active==='home'?'ADMIN WORKSPACE':m.group;$('#actions').innerHTML=actions(active);
 const docs=$('#docs'),env=$('#envelope'),screen=$('#screen');
 docs.hidden=!legacy.includes(active);env.hidden=active!=='envelope';screen.hidden=!docs.hidden||!env.hidden;
 if(!docs.hidden){const hash='#'+active+(route.record?'?record='+encodeURIComponent(route.record):'');const framePath='/documents.html?embedded=1';try{if(docs.contentWindow.location.pathname==='/documents.html'){if(docs.contentWindow.location.hash!==hash)docs.contentWindow.location.hash=hash;}else if(docs.getAttribute('src')!==framePath+hash)docs.src=framePath+hash;}catch{docs.src=framePath+hash;}}
 else if(!env.hidden){if(!env.getAttribute('src'))env.src='/for-e-envelope-print-system.html';}
 else screen.innerHTML=active==='home'?home():active==='history'?history():active==='days'?dayEditor():printable(active);
 $('.sidebar').classList.remove('open');window.scrollTo(0,0);
}
function save(){
 const d=getDraft(active);
 if(labelTypes.includes(active)&&!labelConfig(d,active)){toast('請先確認標籤規格');return}
 const list=records(),id=editIds[active]||crypto.randomUUID(),r={id,type:active,title:recordTitle(active,d),updatedAt:new Date().toLocaleString('sv-SE'),data:{...d}},i=list.findIndex(x=>x.id===id);
 if(i>=0)list[i]=r;else list.unshift(r);
 try{saveRecords(list);editIds[active]=id;toast('已儲存紀錄')}catch{toast('儲存失敗，請檢查瀏覽器空間')}
}
function exportBackup(){
 const legacyData={};for(const key of legacyKeys.concat(['for-e-seal-templates-v1','for-e-return-types-v1','for-e-field-options-v1'])){const val=localStorage.getItem(key);if(val!==null)legacyData[key]=val}
 const b=new Blob([JSON.stringify({format:'FOR-e-workspace-v2',records:records(),legacy:legacyData},null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='FOR-e_V2_Backup_'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function validRecord(r){return r&&typeof r.id==='string'&&printables.includes(r.type)&&r.data&&typeof r.data==='object'&&!Array.isArray(r.data)}
async function importBackup(file){
 try{
  const b=JSON.parse(await file.text());if(b.format!=='FOR-e-workspace-v2'||!Array.isArray(b.records)||!b.records.every(validRecord))throw Error('bad');
  const map=new Map(records().map(r=>[r.id,r]));b.records.forEach(r=>map.set(r.id,r));
  if(!confirm('匯入備份會合併新紀錄；相同編號將以匯入內容覆蓋。既有文件案件也會合併。確定匯入？'))return;
  const old=legacyRecords(),oldMap=new Map(old.map(r=>[r.id,r]));
  for(const key of [...legacyKeys].reverse())if(typeof b.legacy?.[key]==='string'){const a=JSON.parse(b.legacy[key]);if(Array.isArray(a))a.filter(x=>x&&legacy.includes(x.type)&&typeof x.id==='string'&&x.data&&typeof x.data==='object').forEach(r=>oldMap.set(r.id,r))}
  saveRecords([...map.values()]);if(oldMap.size)localStorage.setItem(legacyKeys[0],JSON.stringify([...oldMap.values()]));
  for(const k of ['for-e-seal-templates-v1','for-e-return-types-v1','for-e-field-options-v1'])if(typeof b.legacy?.[k]==='string'){try{const x=JSON.parse(b.legacy[k]);if(x&&typeof x==='object'&&!Array.isArray(x)&&!localStorage.getItem(k))localStorage.setItem(k,b.legacy[k])}catch{}}
  if($('#docs').getAttribute('src'))$('#docs').removeAttribute('src');render();toast('備份已匯入');
 }catch{toast('匯入失敗：備份格式不正確或空間不足')}
}
document.addEventListener('input',e=>{
 const k=e.target.dataset.field;if(k){const d=getDraft(active);d[k]=e.target.value;if(k==='template'){d.fontPt=active==='customerLabel'&&d.template==='short'?24:active==='workerLabel'?16:active==='customerLabel'?12:24;render();return}if(active==='days')$('#day-result').innerHTML=dayResult(d);else if(printables.includes(active))$('#preview').innerHTML=preview(active,d)}
 if(e.target.id==='history-search'){$$('[data-search]').forEach(r=>r.hidden=!r.dataset.search.toLowerCase().includes(e.target.value.toLowerCase()))}
});
document.addEventListener('change',e=>{if(e.target.id==='backup-file'&&e.target.files[0])importBackup(e.target.files[0])});
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.id==='menu'){$('.sidebar').classList.toggle('open');return}
 if(b.dataset.go){go(b.dataset.go);return}
 if(b.dataset.open){go(b.dataset.type,b.dataset.open);return}
 if(b.dataset.delete){if(!confirm('確定刪除此筆儲存紀錄？'))return;try{if(b.dataset.source==='new'){saveRecords(records().filter(r=>r.id!==b.dataset.delete));for(const id of Object.keys(editIds))if(editIds[id]===b.dataset.delete)delete editIds[id]}else{const a=legacyRecords().filter(r=>r.id!==b.dataset.delete);localStorage.setItem(legacyKeys[0],JSON.stringify(a));if(!a.length)localStorage.setItem(legacyKeys[1],'[]')}render();toast('紀錄已刪除')}catch{toast('刪除失敗')}return}
 switch(b.dataset.action){
 case 'reset':if(confirm('確定清空目前表單？已儲存的紀錄不受影響。')){drafts[active]=defaults(active);delete editIds[active];if(parseRoute().record)go(active);else render()}break;
 case 'save':save();break;
 case 'print':if(labelTypes.includes(active)){if(!labelConfig(getDraft(active),active)){toast('請先確認標籤規格');break}const oversize=$$('.label-item').some(n=>n.scrollHeight>n.clientHeight+1||n.scrollWidth>n.clientWidth+1);if(oversize){toast('文字超出標籤範圍，請調整字級或尺寸');break}}window.print();break;
 case 'export':exportBackup();break;
 case 'import':$('#backup-file').click();break;
 }
});
window.addEventListener('hashchange',render);
window.addEventListener('storage',()=>{if(active==='history'||active==='home')render()});
document.addEventListener('click',e=>{if($('.sidebar').classList.contains('open')&&!e.target.closest('.sidebar')&&!e.target.closest('#menu'))$('.sidebar').classList.remove('open')});
$('#today').textContent=new Intl.DateTimeFormat('zh-TW',{dateStyle:'medium',timeZone:'Asia/Taipei'}).format(new Date());
render();
})();
