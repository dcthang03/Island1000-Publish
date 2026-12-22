// Safari before 17.4 lacks AbortSignal.any. Use one cancellable deadline
// for each operation, and release the listener even if the parent stays alive.
export function deadline(parent,ms){
 const task=new AbortController()
 const abort=()=>task.abort()
 const timer=setTimeout(abort,ms)
 if(parent.aborted)abort()
 else parent.addEventListener('abort',abort,{once:true})
 return {signal:task.signal,close(){
  clearTimeout(timer)
  parent.removeEventListener('abort',abort)
 }}
}
