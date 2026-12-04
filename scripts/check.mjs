import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {identifyLink,readExport,senders,collect,summarize} from '../src/engine.js';
import {buildPage} from './build.mjs';

const zip=await readFile(new URL('../docs/demo.zip',import.meta.url));
const threads=await readExport(new Blob([zip]));
test('the public demo is reproducible, counts outgoing shares, and ranks distinct conversations',()=>{
  const author=senders(threads)[0];
  assert.equal(author.name,'Riley Example');
  assert.equal(author.conversations.size,5);
  const entries=collect(threads,author.name,'UTC');
  const model=summarize(entries,2026,'UTC',true);
  assert.equal(model.total,300);
  assert.equal(model.chats[0].label,'Mika Nova');
  assert.equal(model.chats[0].count,108);
  assert.equal(model.chats.find(chat=>chat.kind==='group').count,75);
  assert.equal(model.types.reduce((n,entry)=>n+entry[1],0),300);
  assert.equal(new Set(model.quiz.map(entry=>entry.url)).size,40);
  assert.deepEqual(summarize(entries,2026,'UTC',true),model);
});
test('only canonical Instagram and Threads posts are eligible',()=>{
  assert.equal(identifyLink('https://instagram.com.evil.invalid/reel/abc/'),undefined);
  assert.equal(identifyLink('javascript:alert(1)'),undefined);
  assert.equal(identifyLink('https://instagram.com/stories/a/b/'),undefined);
  assert.deepEqual(identifyLink('https://www.instagram.com/reels/Ab-1/?igsh=secret'),{type:'Reels',url:'https://www.instagram.com/reel/Ab-1/'});
});
test('malformed archives fail and embedded report data cannot introduce tags',async()=>{
  await assert.rejects(readExport(new Blob(['not a ZIP'])),/badZip/);
  const html=await buildPage({lang:'en',model:{clue:'$& </script><img src=x>'}});
  assert.match(html,/connect-src 'none'/);
  assert.ok(html.includes('$& \\u003c/script>\\u003cimg src=x>'));
});
