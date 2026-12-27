import {spawn,execFileSync} from 'node:child_process'
import {symlinkSync,existsSync,readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import {dirname} from 'node:path'
process.chdir('/job')
const {files,spec}=JSON.parse(readFileSync(0,'utf8'))
for(const [path,content] of Object.entries(files)){
 if(!/^(src\/)?[a-z0-9.-]+$/.test(path)||path.includes('..')) throw Error('Invalid path')
 mkdirSync(dirname(path),{recursive:true})
 writeFileSync(path,content,{flag:'wx'})
}
writeFileSync('project.json',JSON.stringify(spec))
symlinkSync('/opt/runner/node_modules','node_modules')
execFileSync(process.execPath,['build.mjs'],{timeout:25000,stdio:['ignore','pipe','pipe']})
console.log('Compilation completed')
const server=spawn(process.execPath,[existsSync('runtime.mjs')?'runtime.mjs':'serve.mjs'],{stdio:['ignore','ignore','ignore']})
try{
 for(let i=0;i<40;i++){
 let response=await fetch('http://127.0.0.1:4000/',{signal:AbortSignal.timeout(1500),redirect:'error'}).catch(()=>null)
 if(response?.ok){console.log('Runtime HTTP check returned '+response.status);process.exitCode=0;break}
 process.exitCode=1
 await wait(200)
 }
}finally{server.kill()}
