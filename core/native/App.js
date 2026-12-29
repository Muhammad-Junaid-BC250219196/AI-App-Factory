import React,{useState} from "react"
import {Button,ScrollView,Text,TextInput,View} from "react-native"
import {SafeAreaProvider,SafeAreaView} from "react-native-safe-area-context"
import {request} from "./api.mjs"
import config from "./app.json"
const origin=process.env.EXPO_PUBLIC_API_ORIGIN
function Field({label,...rest}){return <TextInput accessibilityLabel={label} placeholder={label} style={{borderColor:"#c5ccd6",borderWidth:1,borderRadius:12,padding:14,color:"#142032"}} {...rest}/>}
export default function App(){
 const [token,session]=useState(""),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[rows,list]=useState([]),[title,setTitle]=useState(""),[body,setBody]=useState(""),[editor,show]=useState(false),[error,warn]=useState(""),[busy,wait]=useState(false)
 const act=fn=>async()=>{if(busy)return;wait(true);warn("");try{await fn()}catch(e){warn(e.message)}finally{wait(false)}}
 const login=register=>act(async()=>{const user=await request(origin,"auth","",{email,password,register});setPassword("");session(user.token);list(await request(origin,"notes",user.token))})
 const button=(name,fn)=><Button title={name} disabled={busy} onPress={fn}/>
 return <SafeAreaProvider><SafeAreaView style={{flex:1,backgroundColor:"#f5f7fa"}}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:24,gap:14,maxWidth:640,width:"100%",alignSelf:"center"}}>
 <Text style={{fontWeight:"700",fontSize:28}}>{config.expo.name}</Text>
 {error?<Text accessibilityRole="alert" style={{color:"#93291d"}}>{error}</Text>:null}
 {!token?<><Field label="Email" keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail}/><Field label="Password (10+ characters)" secureTextEntry value={password} onChangeText={setPassword}/>{button("Sign in",login(false))}{button("Register",login(true))}</>:<>
 {editor?<><Field label="Title" value={title} onChangeText={setTitle}/><Field multiline label="Note" value={body} onChangeText={setBody}/>
 {button("Save",act(async()=>{await request(origin,"notes",token,{title,body});setBody("");setTitle("");show(false);list(await request(origin,"notes",token))}))}
 {button("Back",()=>show(false))}</>:<>
 {button("New entry",()=>show(true))}{button("Refresh",act(async()=>list(await request(origin,"notes",token))))}
 {rows.length===0?<Text>No entries yet</Text>:rows.map(r=><View key={r.id} style={{backgroundColor:"white",padding:18,borderRadius:12}}><Text style={{fontWeight:"700"}}>{r.title}</Text><Text>{r.body}</Text></View>)}</>}
 {button("Sign out",act(async()=>{try{await request(origin,"logout",token,{})}finally{session("");list([]);setTitle("");setBody("");show(false)}}))}</>}
 </ScrollView></SafeAreaView></SafeAreaProvider>
}
