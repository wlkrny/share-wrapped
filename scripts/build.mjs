import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {readExport,collect,summarize} from '../src/engine.js';
const file=(rel)=>new URL(`../${rel}`,import.meta.url);
const source=(rel)=>readFile(file(rel),'utf8');
export const safeJSON=value=>JSON.stringify(value).replaceAll('<','\\u003c');

export async function buildPage(saved=null) {
  const [template,style,engine,i18n,guide,app,demoZip]=await Promise.all([
    source('src/index.html'),source('src/style.css'),source('src/engine.js'),source('src/i18n.js'),source('src/export-guide.js'),source('src/app.js'),readFile(file('docs/demo.zip')),
  ]);
  const demo=summarize(collect(await readExport(new Blob([demoZip])),'Riley Example','UTC'),2026,'UTC',true);
  const script=engine.replace(/^export /gm,'')+'\n'+i18n+'\n'+guide+'\n'+app;
  const hash=createHash('sha256').update(script).digest('base64');
  return template.replace('script-src \'unsafe-inline\'',`script-src 'sha256-${hash}'`)
    .replace('/*__STYLE__*/',()=>style)
    .replace('/*__DEMO__*/',()=>safeJSON(demo))
    .replace('id="report-data" type="application/json">null',()=>`id="report-data" type="application/json">${safeJSON(saved)}`)
    .replace('/*__SCRIPT__*/',()=>script);
}
if (process.argv[1]===fileURLToPath(import.meta.url)) {
  await mkdir(file('docs/prompt'),{recursive:true});
  const guide=await source('src/export-guide.js');
  const prompt=(await source('src/prompt.html')).replace('/*__EXPORT_GUIDE__*/',()=>guide);
  const script=prompt.match(/<script>([\s\S]*?)<\/script>/)[1];
  const hash=createHash('sha256').update(script).digest('base64');
  await Promise.all([writeFile(file('docs/index.html'),await buildPage()),writeFile(file('docs/prompt/index.html'),prompt.replace('script-src \'unsafe-inline\'',`script-src 'sha256-${hash}'`)),writeFile(file('docs/.nojekyll'),'')]);
}
