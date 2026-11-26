#!/usr/bin/env node
// Offline, dependency-free baseline evaluation; never prints environment secrets.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const checks = [];
const record = (id, ok, detail) => checks.push({id, status: ok ? 'PASS':'FAIL', detail});
const exists = p => fs.existsSync(path.join(root,p));
for(const p of ['package.json','back_end/package.json','back_end/src/server.js','back_end/.env.ollama.example','HEALORA_SETUP.md']) record('file:'+p,exists(p),exists(p)?'Present':'Missing');
const envPath = path.join(root,'back_end/.env.ollama.example');
if(fs.existsSync(envPath)) {
 const env = fs.readFileSync(envPath,'utf8');
 record('ollama-config', /OLLAMA/i.test(env), 'An Ollama config key must exist');
}
const jsFiles=[];
for(const rel of ['back_end/src','scripts']){
 const walk = dir=> {if(!fs.existsSync(dir))return;for(const ent of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,ent.name);if(ent.isDirectory())walk(p);else if(ent.name.endsWith('.js')||ent.name.endsWith('.mjs'))jsFiles.push(p);}};walk(path.join(root,rel));
}
let bad=[];
for(const p of jsFiles){const r=spawnSync(process.execPath,['--check',p],{encoding:'utf8',timeout:10000});if(r.status!==0)bad.push(path.relative(root,p));}
record('backend-js-syntax',bad.length===0,`${jsFiles.length} JS/MJS files checked; failures: ${bad.join(', ')||'none'}`);
const full=process.argv.includes('--full');
if(full){for(const [id,dir,command] of [['frontend-tests',root,'test'],['backend-tests',path.join(root,'back_end'),'test'],['frontend-build',root,'build']]){
 if(!fs.existsSync(path.join(dir,'node_modules'))){checks.push({id,status:'NOT_RUN',detail:'Install npm dependencies first (npm ci)'});continue;}
 const r=spawnSync('npm',['run',command],{cwd:dir,encoding:'utf8',timeout:180000,shell:process.platform==='win32'});
 record(id,r.status===0,`Exit=${r.status}; ${String(r.stderr||r.stdout||'').slice(-400)}`);
 }} else for(const id of ['frontend-tests','backend-tests','frontend-build'])checks.push({id,status:'NOT_RUN',detail:'Run node scripts/eval-lifecycle.mjs --full after npm ci'});
for(const id of ['ollama-live-chat','ollama-live-embedding','mongodb-persistence','rag-citation-quality','medical-safety','paypal-sandbox'])checks.push({id,status:'NOT_RUN',detail:'Requires live integration/manual evaluation; do not infer from static checks'});
const report={project:'HEALORA AI',evaluated_at:new Date().toISOString(),mode:full?'full':'static',checks,summary:Object.fromEntries(['PASS','FAIL','NOT_RUN'].map(x=>[x,checks.filter(c=>c.status===x).length]))};
const out=path.join(root,'eval-report.json');fs.writeFileSync(out,JSON.stringify(report,null,2));
console.log(JSON.stringify(report.summary));console.log(`Report: ${out}`);
if(checks.some(c=>c.status==='FAIL'))process.exitCode=1;
