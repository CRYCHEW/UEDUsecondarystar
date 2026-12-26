// Shared verbatim with Apps Script. All intervals use Malaysia time (UTC+08:00).
const STUDENT_HOURS_RULES={
  UK:{'Peralihan':[[480,780],[1260,1440]],'Form 1':[[480,780],[1260,1440]],'Form 2':[[480,780],[1260,1440]],'Form 3':[[660,840],[870,1170]],'Form 4':[[300,480],[1170,1500]],'Form 5':[[300,480],[1170,1500]]},
  GR:{'Peralihan':[[480,780],[1260,1440]],'Form 2':[[480,780],[1260,1440]],'Form 3':[[660,840],[870,1170]],'Form 4':[[300,480],[1170,1500]],'Form 5':[[300,480],[1170,1500]]}
};
function studentAccess(student,when){
  const at=when||new Date(),match=String(student.id||'').match(/^Y26(UK|GR)(P|F[1-5])\d{4,}$/i),branch=match?match[1].toUpperCase():({Bercham:'UK','Gunung Rapat':'GR'}[student.branch]||''),grade=match?(match[2].toUpperCase()==='P'?'Peralihan':'Form '+match[2].slice(1)):student.grade||'',windows=STUDENT_HOURS_RULES[branch]?.[grade],serverNow=at.toISOString();
  if(!windows)return {allowed:true,restricted:false,branch,grade,timezone:'Asia/Kuala_Lumpur',serverNow};
  const clock=m=>String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0'),schedule='每天 '+windows.map(([start,end])=>clock(start)+'–'+(end>=1440?'次日 ':'')+clock(end)).join('、'),local=new Date(at.getTime()+480*60000),dayStart=Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate())-480*60000,nowMs=at.getTime(),intervals=[];
  for(let d=-1;d<=1;d++)for(const [start,end] of windows)intervals.push({start:dayStart+(d*1440+start)*60000,end:dayStart+(d*1440+end)*60000});
  const current=intervals.find(w=>nowMs>=w.start&&nowMs<w.end),next=intervals.filter(w=>w.start>nowMs).sort((a,b)=>a.start-b.start)[0],nextOpen=next?new Date(next.start).toISOString():null,nextLocal=next?new Date(next.start+480*60000):null,nextOpenText=nextLocal?nextLocal.toISOString().slice(0,10)+' '+clock(nextLocal.getUTCHours()*60+nextLocal.getUTCMinutes()):'';
  return {allowed:!!current,restricted:true,branch,grade,schedule,timezone:'Asia/Kuala_Lumpur',serverNow,closesAt:current?new Date(current.end).toISOString():null,nextOpen,nextOpenText};
}
function studentAccessDenied(access){return {error:'当前不在你的开放时段。'+access.schedule+'（马来西亚时间）',status:423,code:'STUDENT_HOURS_CLOSED',access};}
if(typeof module!=='undefined')module.exports={studentAccess,studentAccessDenied,STUDENT_HOURS_RULES};
