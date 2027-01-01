import {chromium} from 'playwright-core'
import {collection} from './core/pocket/list.js'
import assert from 'node:assert/strict'
import {spawn} from "node:child_process"
import {mkdtempSync,rmSync} from "node:fs"
import {setTimeout as sleep} from "node:timers/promises"
const dir=mkdtempSync("./test-collection-")
const port=4687
const local=spawn(process.execPath,["server.js"],{env:{PATH:process.env.PATH,DATA_DIR:dir+"/db",PORT:port},stdio:"inherit"})
const url="http://127.0.0.1:"+port
const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']})
try{
const ctx=await b.newContext({viewport:{width:1400,height:900}})
const p=await ctx.newPage()
p.setDefaultTimeout(14000)
p.on("pageerror",e=>console.log("error",e.message.slice(0,100)))
p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,95))})
for(let i=0;i<80;i++){try{await fetch(url+"/api/state");break}catch{await sleep(200)}}
await p.goto(url+'/?collection=2027')
await p.getByText('No matching projects').waitFor()
p.on("dialog",d=>d.accept())
await p.getByText("Replace workspace with 10 mobile apps").click()
await p.locator(".saved-apps").waitFor()
await p.reload()
await p.locator(".saved-apps").waitFor()
assert.equal(await p.locator(".saved-apps button").count(),10)
for (const [slug,title,brand] of collection) {
 await p.locator('.saved-apps button').filter({hasText:title}).click()
 const f=p.frameLocator('iframe')
 await f.locator('nav button').first().waitFor()
 assert.equal(await f.locator('body').getAttribute('data-app'),slug)
 if(slug==='life'){
 await f.locator('#text').fill('Read tonight')
 await f.locator('#save').click()
 await f.getByText('Read tonight').waitFor()
 }
 console.log("PASS Studio",brand)
 await p.getByRole('button',{name:'Projects',exact:true}).first().click()
}
}finally{await b.close();local.kill();rmSync(dir,{force:true,recursive:true})}
