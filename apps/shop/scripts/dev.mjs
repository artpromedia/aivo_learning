import {spawn} from 'node:child_process';
const args=process.argv.slice(2).filter(x=>x!=='--strictPort').map(x=>x==='--host'?'--hostname':x);
if(!args.includes('--hostname'))args.push('--hostname','0.0.0.0');
const p=spawn(process.execPath,['node_modules/next/dist/bin/next','dev',...args],{stdio:'inherit',env:{...process.env,AIVO_DEV_SERVER:'1',NEXT_TELEMETRY_DISABLED:'1'}});
for(const s of ['SIGTERM','SIGINT'])process.on(s,()=>p.kill(s));
p.on('exit',code=>process.exit(code||0));
