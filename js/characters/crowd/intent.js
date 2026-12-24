import {ARRIVAL_TOLERANCE} from '../owner/rules.js?v=b4a4556dd647c5d0'
// Old servers reply with a frame followed by {seat,cmd}, without echoing seq.
// Serialize until that acknowledgement. Only the latest queued destination survives.
export class Intent{
 constructor(link){this.link=link}
 clear(){
  clearTimeout(this.timer)
  this.flight=this.next=this.retry=null
 }
 get actor(){return this.link.view.player}
 get pending(){return !!(this.flight?.moving||this.next||this.retry)}
 matches(t){
  const l=this.link
  return !!this.actor&&l.ws===t.ws&&l.own===t.id&&l.seat===t.seat&&l.epoch===t.epoch&&l.map===t.map
 }
 push(op,data){
  if(!this.actor)return
  this.retry=null
  const next={op,data}
  if(this.flight){
   this.next=next
   this.flight.follow=false
   this.flight.cancel=false
  }else this.issue(next)
 }
 issue({op,data,follow=true,tries=0}){
  const l=this.link,a=this.actor
  if(!a)return
  if(op==='point'&&l.pointNow)op='pointNow'
  this.flight={op,data,follow,tries,ws:l.ws,epoch:l.epoch,map:l.map,id:l.own,seat:l.seat,seq:l.seq+1,no:l.last,
   previous:a.command,moving:!!data.target||op!=='point'&&op!=='pointNow'||dist(a.position,data.goal)>=ARRIVAL_TOLERANCE}
  this.timer=setTimeout(()=>this.uncertain(),7000)
  l.send(op,data)
  l.view.renderControls()
 }
 halt(){
  this.next=null
  if(this.flight){this.flight.follow=false;this.flight.cancel=true;return}
  this.cancel()
 }
 cancel(tries=0){
  const a=this.actor
  if(a?.trip)this.issue({op:'cancel',data:{cmd:a.command,rev:a.rev},follow:false,tries})
 }
 uncertain(){
  this.clear()
  this.link.sync()
  notice('Chưa khớp lệnh. Đang cập nhật lại vị trí.')
 }
 ack(f){
  const t=this.flight
  if(!t)return
  const next=this.next,a=this.actor,l=this.link
  this.clear()
  if(!this.matches(t)||l.last<=t.no||f.seat!==t.seat||f.cmd!==a.command||
   (f.seq!=null&&f.seq!==t.seq)||(f.rev!=null&&f.rev!==a.rev))return this.uncertain()
  if(next)return this.issue(next)
  if(t.cancel&&t.op!=='cancel')return this.cancel()
  if(t.op==='point'&&a.trip?.pending){
   // The immediately preceding, ordered frame must describe a NEW preview
   // from this controller and have the same snapped endpoint as this tap.
   const plan=l.view.navigation.grid.plan(a.position,t.data.goal,true)
   const end=a.trip.path.at(-1)
   if(!plan||!end||dist(plan.path.at(-1),end)>.03||a.command===t.previous||
      a.lastEvent.kind!=='preview'||!Number.isSafeInteger(a.rev)||l.seq!==t.seq)return this.uncertain()
   return this.issue({op:'confirm',data:{cmd:a.command,rev:a.rev},follow:t.follow})
  }
  if(f.follow&&t.follow&&a.trip?.run&&!a.trip.pending&&!draft&&!visiting)l.view.camera.track()
  l.view.renderControls()
 }
 rejected(f){
  const t=this.flight
  if(!t)return false
  const next=this.next
  this.clear()
  if(!this.matches(t)||f.seq!=null&&f.seq!==t.seq)return false
  if(next&&['rev','route'].includes(f.reason)){this.issue(next);return true}
  if(t.op==='cancel'&&f.reason==='rev'&&t.tries<2){
   this.retry=t;this.link.sync(true);return true
  }
  return false
 }
 resume(){
  const t=this.retry
  this.retry=null
  if(t&&this.matches(t)&&this.actor.command===t.data.cmd&&this.actor.trip)this.cancel(t.tries+1)
 }
}
