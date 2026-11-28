'use strict';
(() => {
 // Retain references while moving existing form controls into detached layout fragments.
 const nodes=new Map([...document.querySelectorAll('[id]')].map(n=>[n.id,n]));
 const by = id => document.getElementById(id)||nodes.get(id);
 const el = (tag, cls, text) => {const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
 const ev = (n,type) => n.dispatchEvent(new Event(type,{bubbles:true}));
 const panel=document.querySelector('main .panel'), preview=document.querySelector('main .preview-wrap');
 const ids=['size','fontSize','xOffsetCm','yOffsetCm','templateSearch','templateSelect','loadTemplateBtn','deleteTemplateBtn','resetBuiltinTemplates','printMode','company','address','zipcode','recipient','memo','templateName','saveTemplate','printBtn','resetBtn','exportTemplates','importTemplates','multiSection'];
 if(!panel||!preview||ids.some(id=>!by(id)))return;
 const mode=by('printMode'), size=by('size'), select=by('templateSelect'), search=by('templateSearch');
 const templateSection=select.closest('.section'), sizeSection=size.closest('.section'), dataSection=mode.closest('.section'), bottomSection=by('printBtn').closest('.section');
 const sizeRow=size.parentElement, modeRow=mode.parentElement, templateRow=select.closest('.row');
 if(!templateSection||!sizeSection||!dataSection||!bottomSection||!templateRow)return;
 const root=document.documentElement;
 root.classList.add('envelope-quick-v21');
 if(window.self!==window.top)root.classList.add('envelope-in-workspace');
 const header=document.querySelector('body > header');
 if(header){const p=header.querySelector('p');if(p)p.textContent='選擇範本、自動帶入地址，確認後即可列印。'}
 const label=(node,text)=>{const l=node.labels?.[0];if(l)l.textContent=text};
 const sectionTitle=(number,text)=>{const h=el('div','qe-section-title');h.append(el('span','qe-step',number),el('strong','',text));return h};
 const details=(title,bodyClass='')=>{const n=el('details','qe-details');n.append(el('summary','',title),el('div','qe-detail-body '+bodyClass));return n};
 const section=(cls)=>el('div','section '+cls);
 const makeButton=(label,cls='qe-choice')=>{const b=el('button',cls,label);b.type='button';return b};
 const modeNames={single:'一般寄送',escape:'逃逸三處',transfer:'轉出三處'};
 const sizeNames={small:'小信封',medium:'中信封',large:'大信封'};
 const modeGroup=el('div','qe-choices qe-mode-choices');modeGroup.setAttribute('role','group');modeGroup.setAttribute('aria-label','寄送方式');
 const sizeGroup=el('div','qe-choices qe-size-choices');sizeGroup.setAttribute('role','group');sizeGroup.setAttribute('aria-label','信封尺寸');
 const modeButtons=new Map(),sizeButtons=new Map();
 const makeChoices=(control,container,buttons,names,change)=>{
  for(const option of control.options){if(!option.value)continue;const b=makeButton(names[option.value]||option.textContent.trim());b.dataset.value=option.value;
   if(control===size){const m=option.textContent.match(/\d+(?:\.\d+)?\s*[×x]\s*\d+(?:\.\d+)?\s*cm/i);if(m)b.append(el('small','',m[0]));}
   b.addEventListener('click',()=>{if(b.disabled)return;control.value=option.value;ev(control,'change');change();});
   buttons.set(option.value,b);container.append(b);
  }
 };
 const modeChanged=()=>{applyCalibration();sync(true)};
 const sizeChanged=()=>{applyCalibration();sync()};
 makeChoices(mode,modeGroup,modeButtons,modeNames,modeChanged);
 makeChoices(size,sizeGroup,sizeButtons,sizeNames,sizeChanged);
 mode.hidden=true;size.hidden=true;modeRow.classList.add('qe-mode-row');sizeRow.classList.add('qe-size-row');
 modeRow.querySelectorAll('.hint').forEach(n=>n.hidden=true);label(mode,'寄送方式');label(size,'信封尺寸（範本自動帶入）');
 modeRow.append(modeGroup);sizeRow.append(sizeGroup);
 const quick=section('qe-quick');quick.append(sectionTitle('1','選擇寄送方式與範本'),modeRow);
 // Keep the original template selector, search and event listeners; remove only the extra apply step.
 label(select,'地址範本（選取後自動套用）');
 search.placeholder='搜尋公司、機關或地址';
 search.setAttribute('aria-label','搜尋地址範本');
 by('loadTemplateBtn').hidden=true;
 const manage=details('範本管理（儲存、刪除、匯入／匯出）');
 const manageBody=manage.lastElementChild;
 const manageActions=el('div','qe-manage-actions');
 manageActions.append(by('deleteTemplateBtn'),by('resetBuiltinTemplates'),by('exportTemplates'),by('importTemplates').closest('label'));
 manageBody.append(by('templateName').closest('.row'),manageActions);
 by('saveTemplate').textContent='儲存範本';
 by('deleteTemplateBtn').textContent='刪除選取範本';
 const hints=templateRow.querySelectorAll(':scope > .hint');hints.forEach(n=>n.hidden=true);
 const suggestions=el('div','qe-suggestions');suggestions.hidden=true;select.closest('.template-select-row').after(suggestions);
 const templateStatus=el('div','qe-template-status','可選擇既有地址，或直接手動填寫。');templateStatus.setAttribute('role','status');templateStatus.setAttribute('aria-live','polite');
 templateRow.append(templateStatus);
 quick.append(templateRow,sizeRow);
 const sizeHelp=el('div','qe-size-hint','一般寄送採用範本尺寸；三處通報自動使用大信封。');quick.append(sizeHelp);
 // Preserve all original settings in a collapsed, optional area.
 const advanced=details('進階列印設定（字級、位置）');
 const advancedBody=advanced.lastElementChild, calibrationGrid=el('div','qe-cal-grid');
 for(const id of ['fontSize','xOffsetCm','yOffsetCm'])calibrationGrid.append(by(id).parentElement);
 advancedBody.append(calibrationGrid,el('p','qe-muted','只有印表機需要校正時才調整。可記住每種尺寸的設定，下次選擇或套用範本時自動使用。'));
 const calActions=el('div','qe-manage-actions');
 const remember=makeButton('記住此尺寸設定','qe-minor'),restore=makeButton('恢復預設','qe-minor');
 const calStatus=el('div','qe-cal-status');calStatus.setAttribute('role','status');
 calActions.append(remember,restore);advancedBody.append(calActions,calStatus);
 const optionsSection=section('qe-options');optionsSection.append(advanced,manage);
 // Keep live form nodes intact so the original preview, ZIP lookup and print flow continue to work.
 dataSection.classList.add('qe-data');
 dataSection.prepend(sectionTitle('2','確認收件資料'));
 label(by('memo'),'內容及備註（選填）');
 const zipRow=by('zipcode').closest('.row');zipRow?.classList.add('qe-zip-row');
 by('lookupZip').textContent='查詢';
 by('clearZip').textContent='清空郵遞區號';
 const multi=by('multiSection'),cards=[...multi.querySelectorAll('.destination-card')],destDetails=[];
 cards.forEach((card,i)=>{
  const d=el('details','qe-destination');d.open=true;
  const summary=el('summary','qe-destination-summary');const text=el('div','qe-destination-text');const name=el('strong','');const addr=el('small','');text.append(name,addr);summary.append(text,el('span','qe-edit','編輯'));
  card.before(d);d.append(summary,card);destDetails.push({detail:d,name,addr,index:i+1});
 });
 const oldStatus=bottomSection.querySelector('.status');if(oldStatus)oldStatus.hidden=true;
 const command=el('div','qe-command');const commandText=el('div','qe-command-caption');const count=el('strong','','預覽後直接列印'),sub=el('small','','列印僅輸出收件文字');commandText.append(count,sub);
 const commandActions=el('div','qe-command-actions');const print=by('printBtn'),reset=by('resetBtn');
 print.classList.add('qe-print');reset.classList.add('qe-reset');reset.textContent='清空';
 commandActions.append(reset,print);command.append(commandText,commandActions);
 panel.insertBefore(command,panel.firstChild);panel.insertBefore(quick,dataSection);dataSection.after(optionsSection);templateSection.remove();sizeSection.remove();bottomSection.remove();
 const previewToolbar=preview.querySelector('.toolbar');if(previewToolbar){const h=previewToolbar.querySelector('strong');if(h)h.textContent='即時列印預覽';}
 const CAL='for-e-envelope-quick-calibration-v1';
 function readCalibration(){try{const a=JSON.parse(localStorage.getItem(CAL)||'{}');return a&&typeof a==='object'&&!Array.isArray(a)?a:{}}catch{return {}}}
 function writeCalibration(v){try{localStorage.setItem(CAL,JSON.stringify(v));return true}catch{return false}}
 function setCalibration(v){for(const id of ['fontSize','xOffsetCm','yOffsetCm']){if(v[id]===undefined)continue;const n=by(id);n.value=String(v[id]);ev(n,'input');ev(n,'change');}}
 function applyCalibration(){const v=readCalibration()[size.value];if(v&&typeof v==='object')setCalibration(v);}
 function calibrationLabel(){calStatus.textContent=readCalibration()[size.value]?'此尺寸已有記住的印表機設定。':'目前使用原始範本／預設設定。';}
 function syncDestinations(collapse=false){for(const d of destDetails){const n=by('d'+d.index+'_company'),a=by('d'+d.index+'_address'),z=by('d'+d.index+'_zipcode');if(!n||!a)continue;
  d.name.textContent='地點 '+d.index+'｜'+(n.value.trim()||'尚未填寫');
  d.addr.textContent=[z?.value.trim(),a.value.trim()].filter(Boolean).join(' ')||'點此填寫地址';
  if(collapse)d.detail.open=!(n.value.trim()&&a.value.trim());
 }}
 function sync(collapse=false){
  const isMulti=mode.value!=='single', num=isMulti?3:1;
  for(const [key,b] of modeButtons){const on=key===mode.value;b.classList.toggle('selected',on);b.setAttribute('aria-pressed',String(on))}
  for(const [key,b] of sizeButtons){const on=key===size.value;b.classList.toggle('selected',on);b.setAttribute('aria-pressed',String(on));b.disabled=isMulti||size.disabled;}
  print.textContent='列印 '+num+' 張信封';
  count.textContent=(sizeNames[size.value]||'信封')+' · '+num+' 張';
  sub.textContent='確認預覽，即可列印';
  sizeHelp.textContent=isMulti?'三處通報固定使用大信封。':'範本已帶入尺寸，可一鍵切換。';
  calibrationLabel();syncDestinations(collapse);
 }
 function applyTemplate(){
  if(!select.value)return;
  const option=select.selectedOptions[0];if(!option)return;
  // Original template action sets all fields, including the correct multi-place mode.
  by('loadTemplateBtn').click();
  applyCalibration();sync(true);
  templateStatus.textContent='已帶入 '+option.textContent.replace(/^★/,'')+'，確認後即可列印。';
  templateStatus.classList.add('applied');suggestions.hidden=true;
 }
 function refreshSuggestions(){
  const q=search.value.trim(), opts=[...select.options].filter(o=>o.value!=='');
  suggestions.replaceChildren();
  if(!q||!opts.length){suggestions.hidden=true;return;}
  suggestions.hidden=false;
  for(const option of opts.slice(0,5)){
   const b=makeButton(option.textContent.replace(/^★/,''),'qe-suggestion');b.addEventListener('click',()=>{select.value=option.value;applyTemplate()});suggestions.append(b);
  }
  if(opts.length>5)suggestions.append(el('span','qe-muted','另有 '+(opts.length-5)+' 筆，請使用完整下拉選單。'));
 }
 select.addEventListener('change',applyTemplate);
 search.addEventListener('input',()=>{templateStatus.classList.remove('applied');templateStatus.textContent='選擇搜尋結果即自動帶入。';queueMicrotask(refreshSuggestions);});
 search.addEventListener('keydown',e=>{if(e.key!=='Enter')return;e.preventDefault();const opts=[...select.options].filter(o=>o.value!=='');if(opts.length===1){select.value=opts[0].value;applyTemplate()}else select.focus();});
 mode.addEventListener('change',()=>queueMicrotask(()=>sync()));
 size.addEventListener('change',()=>queueMicrotask(()=>sync()));
 multi.addEventListener('input',()=>syncDestinations());
 multi.addEventListener('change',()=>syncDestinations());
 reset.addEventListener('click',()=>queueMicrotask(()=>{select.value='';search.value='';ev(search,'input');templateStatus.classList.remove('applied');templateStatus.textContent='可選擇既有地址，或直接手動填寫。';applyCalibration();sync(true);}));
 const templateObserver=new MutationObserver(()=>{if(!suggestions.hidden)refreshSuggestions()});
 templateObserver.observe(select,{childList:true});
 remember.addEventListener('click',()=>{
  const v={};for(const id of ['fontSize','xOffsetCm','yOffsetCm']){const n=by(id);if(n.value===''||!Number.isFinite(Number(n.value))||!n.checkValidity()){calStatus.textContent='請先確認字級和位置設定有效。';return}v[id]=n.value}
  const all=readCalibration();all[size.value]=v;calStatus.textContent=writeCalibration(all)?'已記住 '+(sizeNames[size.value]||'此尺寸')+' 的印表機設定。':'無法儲存，請檢查瀏覽器儲存空間。';
 });
 restore.addEventListener('click',()=>{const all=readCalibration();delete all[size.value];if(!writeCalibration(all)){calStatus.textContent='無法儲存設定。';return}setCalibration({fontSize:20,xOffsetCm:0,yOffsetCm:0});calibrationLabel();});
 applyCalibration();sync(true);
})();
