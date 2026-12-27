// Operator-only CLI on a dedicated build machine. Never attach Docker to the API.
import {spawnSync,execFileSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {validate} from '../core/pipeline.js'
const system=JSON.parse(execFileSync('docker',['info','--format','{{json .}}'],{timeout:8000}))
if(!system.MemoryLimit||!system.CpuCfsQuota||!system.PidsLimit||system.CgroupDriver==='none'){
 console.error('Blocked: resource controls unavailable. No customer code executed.');process.exit(2)
}
const doc=JSON.parse(readFileSync(0,'utf8'))
validate(doc)
const name='factory-'+randomUUID()
try{
 const result=spawnSync('docker',['run','--name',name,'--rm','--pull=never','--interactive','--network=none','--memory=640m','--memory-swap=640m','--cpus=1','--pids-limit=80','--read-only','--tmpfs','/job:rw,noexec,nosuid,nodev,size=64m,uid=1000,gid=1000','--tmpfs','/tmp:rw,noexec,nosuid,nodev,size=16m','--log-driver=none','--cap-drop=ALL','--security-opt=no-new-privileges','--user=1000:1000','factory-runner:local'],{timeout:45000,maxBuffer:65536,input:JSON.stringify(doc),encoding:'utf8'})
 console.log(JSON.stringify({status:result.status,log:result.stdout,error:result.error?.message||result.stderr}))
 if(result.status!==0)process.exitCode=1
}finally{spawnSync('docker',['rm','-f',name],{timeout:8000,stdio:'ignore'})}
