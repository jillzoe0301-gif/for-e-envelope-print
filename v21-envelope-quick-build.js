const fs=require('fs');
const path=require('path');
const target=path.join(__dirname,'dist','for-e-envelope-print-system.html');
let html=fs.readFileSync(target,'utf8');
for(const id of ['size','fontSize','templateSelect','loadTemplateBtn','printBtn','printMode','multiSection','envelope','printArea']) {
 if(!new RegExp('id=["\']'+id+'["\']').test(html))throw new Error('Envelope quick-print anchor missing: '+id);
}
if(!html.includes('</head>')||!html.includes('</body>'))throw new Error('Envelope HTML incomplete');
html=html.replace('</head>','<link rel="stylesheet" href="/envelope-quick-v21.css?v=2.1.1">\n</head>');
html=html.replace('</body>','<script defer src="/envelope-quick-v21.js?v=2.1.1"></script>\n</body>');
fs.writeFileSync(target,html);
console.log('V2.1 envelope quick-print interface: existing template/render/print engine retained');
