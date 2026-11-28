const fs = require('fs');
const path = require('path');
const dist=path.join(__dirname,'dist'), index=path.join(dist,'index.html');
let html=fs.readFileSync(index,'utf8');
// Preserve the legacy form and localStorage keys; run only after all existing patches.
if (!html.includes('<div class="paper return-paper">'))throw new Error('Missing expected return receipt layout');
html=html.replace('<div class="paper return-paper">','<div class="paper return-paper">${printHeader()}');
const css=`
html.embedded-doc .site-header{display:none!important}
html.embedded-doc .topbar{top:0!important}
html.embedded-doc .content{padding:14px 18px;max-width:none}
html.embedded-doc .grid-2{grid-template-columns:minmax(330px,.9fr) minmax(0,1.1fr)}
html.embedded-doc .preview-wrap{overflow:auto}
html.embedded-doc .paper{width:210mm;min-height:297mm;padding:10mm 11mm}
html.embedded-doc .preview-panel{min-width:0}
@media(max-width:1050px){html.embedded-doc .grid-2{grid-template-columns:1fr}}
@media print{html.embedded-doc .content{padding:0!important}html.embedded-doc .grid-2{display:block!important}html.embedded-doc .paper{margin:0!important;padding:10mm 11mm!important}}
`;
html=html.replace('</style>',css+'\n</style>');
const router=`
function workspaceRoute(){
 const [view,q='']=location.hash.slice(1).split('?');
 if(!['seal','return','escape','history'].includes(view))return;
 const key=new URLSearchParams(q).get('record');
 state.view=view;state.editingId=null;
 if(key){
  const r=getRecords().find(x=>x.id===key&&x.type===view);
  if(r){state.editingId=r.id;if(view==='return'){state.returnDoc=deep(r.data);if(!state.returnDoc.layout)state.returnDoc.layout=returnTypeDef(state.returnDoc.type).layout||'labor'}else if(view==='escape')state.escape=deep(r.data);else if(view==='seal')state.seal=deep(r.data)}
 }
 app();
}
if(new URLSearchParams(location.search).get('embedded')==='1')document.documentElement.classList.add('embedded-doc');
window.addEventListener('hashchange',workspaceRoute);
app();workspaceRoute();
`;
const finalApp=html.lastIndexOf('\napp();');
if(finalApp<0)throw new Error('Legacy app entry not found');
html=html.slice(0,finalApp)+'\n'+router+html.slice(finalApp+'\napp();'.length);
html=html.replace('<nav class="top-nav">','<nav class="top-nav"><a class="nav-btn" href="/">工作台首頁</a>');
fs.writeFileSync(path.join(dist,'documents.html'),html);
const chunks=['0a','0b','1','2','3','4'].map(n=>fs.readFileSync(path.join(__dirname,'header-b64-'+n+'.txt'),'utf8').replace(/\s+/g,'')).join('');
fs.writeFileSync(path.join(dist,'workspace-group-header.jpg'),Buffer.from(chunks,'base64'));
fs.copyFileSync(path.join(dist,'workspace.html'),index);
console.log('FOR-e V2 workbench built; original documents and envelope retained.');
