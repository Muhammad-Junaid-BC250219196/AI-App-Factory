export async function request(origin,path,token,data){
 if(!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin))throw Error("Set EXPO_PUBLIC_API_ORIGIN to your HTTPS backend origin without a trailing slash.")
 const r=await fetch(origin+"/api/"+path,{method:data?"POST":"GET",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:data?JSON.stringify(data):undefined,redirect:"error"})
 const result=await r.json()
 if(!r.ok)throw Error(result.error||"Service unavailable")
 return result
}
