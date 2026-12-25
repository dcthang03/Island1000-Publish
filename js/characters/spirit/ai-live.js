// One revision subscription per signed-in desktop. Events only invalidate a server snapshot.
export function watchSpirit(client,signal,receive,status){
 let sub,timer,retry,reset,busy=false,again=false,live=false,rev=-1,wanted=-1,backoff=1500
 function queue(ms=80){
  clearTimeout(timer)
  if(!signal.aborted)timer=setTimeout(read,ms)
 }
 async function read(){
  if(signal.aborted)return
  if(busy){again=true;return}
  busy=true
  try{
   const {data,error}=await client.rpc('spirit_ai_snapshot').abortSignal(AbortSignal.any([signal,AbortSignal.timeout(10000)]))
   if(signal.aborted)return
   if(error||!data?.personal||!Number.isSafeInteger(data.revision))throw Error()
   if(data.revision<Math.max(rev,wanted)){queue(400);return}
   rev=data.revision
   receive(data)
   status(live?'Live':'Reconnecting')
   const periods=Object.values(data.npcs).flatMap(n=>[Date.parse(n.day),Date.parse(n.month)])
   if(data.refresh)periods.push(Date.parse(data.refresh))
   clearTimeout(reset)
   if(periods.length)reset=setTimeout(read,Math.max(1000,Math.min(...periods)-Date.parse(data.at)+200))
  }catch{
   if(!signal.aborted){status('Data Stale');queue(8000)}
  }finally{
   busy=false
   if(again){again=false;queue()}
  }
 }
 function connect(){
  if(signal.aborted)return
  if(sub){const old=sub;sub=null;void client.removeChannel(old)}
  const channel=sub=client.channel('ai-spirit-'+crypto.randomUUID())
  channel.on('postgres_changes',{schema:'public',table:'spirit_ai_revision',event:'UPDATE'},event=>{
   if(signal.aborted||sub!==channel||event.new.revision<=Math.max(rev,wanted))return
   wanted=event.new.revision;queue()
  }).subscribe(state=>{
   if(signal.aborted||sub!==channel)return
   live=state==='SUBSCRIBED'
   clearTimeout(retry)
   if(live){backoff=1500;queue(0)}
   else{status('Reconnecting');retry=setTimeout(connect,backoff);backoff=Math.min(backoff*2,30000)}
  })
 }
 addEventListener('online',()=>{if(!live)connect();queue(0)},{signal})
 addEventListener('offline',()=>{live=false;status('Data Stale')},{signal})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)queue(0)},{signal})
 signal.addEventListener('abort',()=>{
  clearTimeout(reset);clearTimeout(timer);clearTimeout(retry)
  if(sub)void client.removeChannel(sub)
 },{once:true})
 connect();queue(0)
}
