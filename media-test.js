import {chromium} from 'playwright-core'
import express from "express"
import assert from "node:assert/strict"
const server=express().use(express.static("dist")).listen(4546,"127.0.0.1")
const b=await chromium.launch({executablePath:"/usr/bin/chromium",args:["--no-sandbox"]})
try{
 const p=await b.newPage({viewport:{width:390,height:810}})
 p.setDefaultTimeout(13000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 const visit=slug=>p.goto("http://127.0.0.1:4546/mobile/"+slug+"/index.html?install=ios")
 for(const slug of ["life","money","food","study","fit","habit","brain"]){
   await visit(slug)
   await p.getByText("Insights",{exact:true}).click()
   await p.selectOption("#period","365 days")
   await p.locator("#trend h2").waitFor()
 }
 console.log("PASS seven annual views")
 await visit("studio")
 await p.getByText(/iPhone or iPad/).waitFor()
 const file=await p.evaluate(()=>{const c=document.createElement("canvas");c.width=1600;c.height=900;const x=c.getContext("2d");x.fillStyle="#505050";x.fillRect(0,0,800,900);x.fillStyle="#b0b0b0";x.fillRect(800,0,800,900);return c.toDataURL().split(",")[1]})
 await p.setInputFiles("#photo",{name:"test.png",mimeType:"image/png",buffer:Buffer.from(file,"base64")})
 await p.waitForSelector("canvas")
 const sample=()=>p.evaluate(()=>{const c=document.querySelector("canvas"),x=c.getContext("2d");return [c.width,c.height,...[798,799,800,801].map(i=>x.getImageData(i,400,1,1).data[0])]})
 const before=await sample();assert.deepEqual(before.slice(0,2),[1600,900])
 await p.click("#improve");const after=await sample();assert.ok(after[4]-after[3]>before[4]-before[3])
 await p.click("#compare");assert.deepEqual(await sample(),before)
 console.log("PASS full resolution, edge contrast, original toggle",before,after)
 await visit("social");await p.click('[data-tab="1"]')
 await p.fill("#scenes","A new morning\nFresh coffee")
 const event=p.waitForEvent("download")
 await p.click("#reel")
 const d=await event;assert.match(d.suggestedFilename(),/^motion\.(mp4|webm)$/)
 await p.waitForFunction(()=>document.querySelector('video').videoWidth===720)
 console.log("PASS reel playback",await p.locator('video').evaluate(v=>[v.videoWidth,v.videoHeight]))
 assert.deepEqual(errors,[])
}finally{await b.close();server.close()}
