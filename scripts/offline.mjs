import {openAsBlob} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import {readExport,senders,collect,summarize} from '../src/engine.js';
import {buildPage} from './build.mjs';

const [path,...args]=process.argv.slice(2);
const get=key=>args[args.indexOf(key)+1];
function option(key,fallback) {return args.includes(key)?get(key):fallback;}
try {
  if(!path || path.startsWith('--')) throw new Error('Usage: node scripts/offline.mjs export.zip --list | --sender NAME [--year 2026] [--tz Asia/Hong_Kong] [--lang zh|en] [--out report.html]');
  const threads=await readExport(await openAsBlob(path));
  if(args.includes('--list')) {
    for(const entry of senders(threads)) console.log(`${entry.name} | ${entry.count} shares | ${entry.conversations.size} conversations`);
  } else {
    const sender=option('--sender','');
    if(!sender) throw new Error('Set --sender to your display name. Use --list to see candidates.');
    const zone=option('--tz',Intl.DateTimeFormat().resolvedOptions().timeZone);
    const entries=collect(threads,sender,zone);
    const year=Number(option('--year',Math.max(...new Set(entries.map(entry=>entry.year)))));
    const model=summarize(entries,year,zone);
    const lang=option('--lang','zh');
    if(!['zh','en'].includes(lang)) throw new Error('--lang must be zh or en.');
    const out=option('--out',`${year}-share-wrapped.html`);
    await writeFile(out,await buildPage({model,lang}),{flag:'wx'});
    console.log(`Saved ${out}`);
  }
} catch(error) {console.error(error.message);process.exitCode=1;}
