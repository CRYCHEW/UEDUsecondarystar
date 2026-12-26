const SHEET_ID = '1HNsldy1ZjA4FI1a6gj2sKJKC6DyYwVgoxhIbUcp6ZGo';
const GRADES = ['Peralihan','Form 1','Form 2','Form 3','Form 4','Form 5'];
function setupStarSystem() {
  const p=PropertiesService.getScriptProperties();
  ['API_KEY','SIGNING_KEY'].forEach(k=>{if(!p.getProperty(k))p.setProperty(k,Utilities.getUuid()+Utilities.getUuid());});
  SpreadsheetApp.openById(SHEET_ID).getSheets().forEach(s=>s.setFrozenRows(1));
  console.log('初始化完成。请在项目设置的脚本属性中查看 API_KEY，并安全填写 Vercel APPS_SCRIPT_KEY。');
}
function doGet(){return ContentService.createTextOutput('优教育星星后台已部署。请从学校网站登入。');}
function doPost(e){
  try {
    const p=PropertiesService.getScriptProperties(),b=JSON.parse(e.postData.contents||'{}');
    if(!p.getProperty('API_KEY')||!equal(b.key,p.getProperty('API_KEY')))return reply({error:'接口未授权',status:403});
    const lock=LockService.getScriptLock();if(!lock.tryLock(20000))return reply({error:'系统繁忙，请稍后重试',status:503});
    try{return reply(route(b));}finally{lock.releaseLock();}
  }catch(e){console.error(e);return reply({error:'后台暂时无法处理，请稍后重试',status:500});}
}
function reply(d){return ContentService.createTextOutput(JSON.stringify(d)).setMimeType(ContentService.MimeType.JSON);}
function error(message,status){return {error:message,status:status||400};}
function props(){return PropertiesService.getScriptProperties();}
function tab(name){const t=SpreadsheetApp.openById(SHEET_ID).getSheetByName(name);if(!t)throw Error('Missing sheet');return t;}
function read(name,width){const t=tab(name),last=t.getLastRow();return last<2?[]:t.getRange(2,1,last-1,width).getValues().map((r,i)=>({r,row:i+2})).filter(x=>x.r[0]);}
function append(name,r){const t=tab(name),row=t.getLastRow()+1;t.getRange(row,1,1,r.length).setNumberFormat('@').setValues([r.map(x=>typeof x==='string'&&/^[=+\-@]/.test(x)?"'"+x:x)]);return row;}
function phone(s){let p=String(s||'').replace(/[\s()-]/g,'');if(p.startsWith('0'))p='+60'+p.slice(1);if(!p.startsWith('+'))p='+'+p;return p;}
function sid(){return Utilities.getUuid().replace(/-/g,'').toUpperCase();}
function now(){return new Date().toISOString();}
function digest(s){return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s,Utilities.Charset.UTF_8));}
function hmac(s){return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s,props().getProperty('SIGNING_KEY'),Utilities.Charset.UTF_8));}
function equal(a,b){a=String(a||'');b=String(b||'');let n=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)n|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return n===0;}
function session(u){const body=Utilities.base64EncodeWebSafe(JSON.stringify({...u,exp:Date.now()+14*86400000}));return body+'.'+hmac(body);}
function identity(token){try{const [body,sig]=String(token||'').split('.');if(!equal(sig,hmac(body)))return null;const u=JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(body)).getDataAsString());if(u.exp<Date.now())return null;if(u.kind==='teacher'){const account=JSON.parse(props().getProperty('teacher:'+u.email)||'null');if(!account||account.version!==u.version)return null;}return u;}catch(e){return null;}}
function teachers(){return read('Teachers',4).map(x=>({email:String(x.r[0]).trim().toLowerCase(),name:x.r[1],role:x.r[2],subjects:String(x.r[3]).split(',').map(s=>s.trim().toUpperCase()).filter(Boolean)}));}
function students(){return read('Students',6).map(x=>({id:x.r[0],name:x.r[1],grade:x.r[2],phone:phone(x.r[3]),created:x.r[4],branch:x.r[5]||''}));}
function nextStudentNumber(all,branch,grade){
  const prefix='Y26',branchCode={Bercham:'UK','Gunung Rapat':'GR'}[branch],gradeCode=grade==='Peralihan'?'P':'F'+grade.split(' ')[1];
  let count=Math.max(Number(props().getProperty('STUDENT_SEQUENCE_Y26'))||0,...all.map(s=>{const m=String(s.id).match(/^Y26(?:UK|GR)(?:P|F[1-5])(\d{4,})$/);return m?Number(m[1]):0;}));
  let id;do{count++;id=prefix+branchCode+gradeCode+String(count).padStart(4,'0');}while(all.some(s=>s.id===id));
  props().setProperty('STUDENT_SEQUENCE_Y26',String(count));return id;
}
function requests(){return read('Requests',11).map(x=>({row:x.row,id:x.r[0],studentId:x.r[1],teacherEmail:String(x.r[2]).toLowerCase(),subject:x.r[3],rule:x.r[4],points:Number(x.r[5]),reason:x.r[6],status:x.r[7],created:x.r[8],reviewed:x.r[9],note:x.r[10]}));}
function ledger(){return read('Ledger',6).map(x=>({id:x.r[0],studentId:x.r[1],amount:Number(x.r[2]),title:x.r[3],requestId:x.r[4],created:x.r[5]}));}
function rules(){return read('RewardRules',5).filter(x=>String(x.r[4]).toUpperCase()==='TRUE').map(x=>[x.r[1],x.r[2],Number(x.r[3])]);}
function limited(key,max,period){const p=props(),k='rate:'+key,a=JSON.parse(p.getProperty(k)||'null'),v=a&&a.until>Date.now()?a:{count:0,until:Date.now()+period};v.count++;p.setProperty(k,JSON.stringify(v));return v.count>max;}
function route(b){
  const email=String(b.email||'').trim().toLowerCase(),u=identity(b.token),a=b.action;
  if(a==='register'){
    if(limited('register:'+b.client,15,3600000))return error('注册次数较多，请一小时后再试',429);
    const name=String(b.name||'').trim(),grade=b.grade,p=phone(b.phone),branch=b.branch;
    if(!['Bercham','Gunung Rapat'].includes(branch))return error('请选择分院：Bercham 或 Gunung Rapat');
    if(name.length<2||name.length>80||!GRADES.includes(grade)||!/^\+\d{8,15}$/.test(p))return error('请检查华语全名、年级和电话');
    const access=studentAccess({branch,grade});if(!access.allowed)return studentAccessDenied(access);
    const all=students();if(all.some(s=>s.phone===p))return error('电话号码已经注册，请用电话号码登入',409);
    const s={kind:'student',id:nextStudentNumber(all,branch,grade),name,grade,phone:p,branch};
    const studentTab=tab('Students');if(!studentTab.getRange(1,6).getValue())studentTab.getRange(1,6).setValue('分院');
    append('Students',[s.id,name,grade,p,now(),branch]);return {user:s,token:session({kind:'student',id:s.id}),access,created:true};
  }
  if(a==='studentLogin'){
    if(limited('login:'+b.client,30,900000))return error('登入次数较多，请15分钟后再试',429);
    const id=String(b.identifier||'').trim(),s=students().find(s=>String(s.id).toUpperCase()===id.toUpperCase()||s.phone===phone(id));
    if(!s)return error('没有找到学生资料，请核对学号或电话号码',404);
    const access=studentAccess(s);if(!access.allowed)return studentAccessDenied(access);
    return {user:{kind:'student',...s},token:session({kind:'student',id:s.id}),access};
  }
  if(a==='teacherCode'){
    const t=teachers().find(t=>t.email===email);
    if(!t)return error('此邮箱不在教师名单中',403);
    if(limited('mail:'+email,3,900000)||limited('mailClient:'+b.client,6,3600000))return error('验证码申请过于频繁，请稍后再试',429);
    if(MailApp.getRemainingDailyQuota()<1)return error('今日邮件额度已用完，请明天再试',503);
    const code=String(parseInt(sid().slice(0,10),16)%1000000).padStart(6,'0');
    props().setProperty('otp:'+email,JSON.stringify({hash:hmac(email+':'+code),expires:Date.now()+600000,tries:0}));
    MailApp.sendEmail({to:email,subject:'优教育星星计划 · 教师密码设置验证码',body:'你的教师密码设置验证码是：'+code+'\n有效期10分钟。若不是你申请的，请忽略此邮件。'});
    return {ok:true,message:'验证码已发送至登记邮箱，有效期10分钟'};
  }
  if(a==='teacherSetPassword'){
    const t=teachers().find(t=>t.email===email);if(!t)return error('此邮箱不在教师名单中',403);
    const key='otp:'+email,otp=JSON.parse(props().getProperty(key)||'null');
    if(!otp||otp.expires<Date.now()||otp.tries>=5)return error('验证码已过期或次数已用完，请重新申请');
    otp.tries++;props().setProperty(key,JSON.stringify(otp));
    if(!equal(otp.hash,hmac(email+':'+String(b.code||''))))return error('验证码不正确');
    if(!/^[a-f0-9]{128}$/.test(String(b.verifier||'')))return error('密码资料无效');
    const account={hash:hmac(email+':'+b.verifier),version:sid()};props().setProperty('teacher:'+email,JSON.stringify(account));props().deleteProperty(key);props().deleteProperty('rate:teacher:'+email);
    return {user:{kind:'teacher',...t},token:session({kind:'teacher',email,version:account.version})};
  }
  if(a==='teacherLogin'){
    if(limited('teacher:'+email,5,900000)||limited('teacherClient:'+b.client,20,900000))return error('连续登入失败次数过多，请15分钟后再试',429);
    const t=teachers().find(t=>t.email===email),account=JSON.parse(props().getProperty('teacher:'+email)||'null');
    if(!t||!account||!equal(account.hash,hmac(email+':'+b.verifier)))return error('邮箱或密码不正确；首次登入请先设置密码',401);
    props().deleteProperty('rate:teacher:'+email);return {user:{kind:'teacher',...t},token:session({kind:'teacher',email,version:account.version})};
  }
  if(a==='me'){
    if(!u)return {user:null};
    if(u.kind==='teacher'){const t=teachers().find(t=>t.email===u.email);return {user:t?{kind:'teacher',...t}:null};}
    const s=students().find(s=>s.id===u.id);if(!s)return {user:null};const access=studentAccess(s);if(!access.allowed)return studentAccessDenied(access);return {user:{kind:'student',...s},access};
  }
  if(!u)return error('请先登入',401);
  if(u.kind==='student'){const student=students().find(s=>s.id===u.id);if(!student)return error('学生不存在',404);const access=studentAccess(student);if(!access.allowed)return studentAccessDenied(access);}
  if(a.startsWith('gift')&&u.kind==='student')return giftStudent(b,u);
  if(a.startsWith('practice')&&u.kind==='student')return qStudent(b,u);
  if(a==='studentData'&&u.kind==='student'){
    giftRecover(u.id);
    const ls=ledger().filter(x=>x.studentId===u.id),rs=requests().filter(x=>x.studentId===u.id);
    return {teachers:teachers().map(t=>({name:t.name,subjects:t.subjects})),rules:rules(),ledger:ls.reverse(),requests:rs.map(({teacherEmail,...r})=>r).reverse(),balance:ls.reduce((n,x)=>n+x.amount,0)};
  }
  if(a==='request'&&u.kind==='student'){
    const rule=rules().find(x=>x[1]===b.rule),teacher=teachers().find(t=>t.name===b.teacher),reason=String(b.reason||'').trim(),subject=String(b.subject||'').toUpperCase();
    if(!rule||rule[2]!==Number(b.points)||!teacher||!teacher.subjects.includes(subject)||reason.length<2||reason.length>500)return error('请检查奖励项目、科目、老师和申请原因');
    if(requests().some(r=>r.studentId===u.id&&r.status==='pending'&&r.rule===rule[1]&&r.subject===subject&&r.teacherEmail===teacher.email&&r.reason===reason))return error('相同申请正在审核，请勿重复提交',409);
    const id='REQ-'+sid();append('Requests',[id,u.id,teacher.email,subject,rule[1],rule[2],reason,'pending',now(),'','']);return {ok:true,id};
  }
  if(u.kind==='teacher'){
    const t=teachers().find(t=>t.email===u.email);if(!t)return error('教师账号已停用',403);
    if(a.startsWith('giftTeacher'))return giftTeacher(b,t);
    if(a.startsWith('bank'))return qTeacher(b,t);
    if(a==='searchStudents'){
      const q=String(b.query||'').trim().toLowerCase();if(!q||q.length>80)return error('请输入学生华语姓名');
      const matches=students().filter(s=>String(s.name).toLowerCase().includes(q));
      return {students:matches.slice(0,50).map(s=>({id:s.id,name:s.name,grade:s.grade,branch:s.branch})),hasMore:matches.length>50};
    }
    if(a==='grant'){
      const points=Number(b.points),reason=String(b.reason||'').trim(),requestId=String(b.grantId||'');
      if(!Number.isInteger(points)||points<1||points>300)return error('每位学生每次只能发放1至300颗整数星星');
      if(reason.length<2||reason.length>500)return error('请填写2至500字的发放原因');
      if(!/^[a-f0-9-]{36}$/i.test(requestId))return error('发放编号无效，请刷新页面');
      const student=students().find(s=>s.id===b.studentId);if(!student)return error('学生不存在，请重新搜索',404);
      const id='GRANT-'+requestId,previous=read('Ledger',8).find(x=>x.r[0]===id);
      if(previous){if(previous.r[1]!==student.id||Number(previous.r[2])!==points||previous.r[6]!==t.email||previous.r[7]!==reason)return error('发放编号已使用，请重新开始',409);return {ok:true,alreadyProcessed:true,points,student:{id:student.id,name:student.name}};}
      const l=tab('Ledger');if(!l.getRange(1,7).getValue())l.getRange(1,7,1,2).setValues([['发放教师邮箱','发放原因']]);
      append('Ledger',[id,student.id,points,t.name+' 发放：'+reason,id,now(),t.email,reason]);SpreadsheetApp.flush();
      return {ok:true,points,student:{id:student.id,name:student.name}};
    }
    if(a==='roster')return t.role==='owner'?{students:students()}:error('仅主管理员可查看完整名册',403);
    if(a==='staffData'){
      const ss=students(),rs=requests().filter(r=>t.role==='owner'||r.teacherEmail===t.email&&t.subjects.includes(r.subject));
      return {teacher:t,requests:rs.reverse().map(r=>({...r,student:(()=>{const s=ss.find(s=>s.id===r.studentId);return s?{name:s.name,id:s.id,grade:s.grade}:null;})()}))};
    }
    if(a==='review'){
      const r=requests().find(r=>r.id===b.id);if(!r)return error('申请不存在',404);
      if(t.role!=='owner'&&(r.teacherEmail!==t.email||!t.subjects.includes(r.subject)))return error('没有审核权限',403);
      if(typeof b.approve!=='boolean')return error('审核结果无效');
      if(r.status!=='pending')return {ok:true,status:r.status,alreadyProcessed:true};
      const status=b.approve?'approved':'rejected',time=now();
      // Share the ledger with manual grants; retries find the same request ID.
      const existing=read('Ledger',6).find(x=>x.r[0]===r.id);
      if(!existing)append('Ledger',[r.id,r.studentId,b.approve?r.points:0,b.approve?'申请通过：'+r.rule:'申请退回：'+r.rule,r.id,time]);
      else if(Number(existing.r[2])!==(b.approve?r.points:0))return error('该申请已有不同入账结果，请管理员核对',409);
      tab('Requests').getRange(r.row,8,1,4).setValues([[status,r.created,time,String(b.note||'').slice(0,500)]]);SpreadsheetApp.flush();return {ok:true,status};
    }
  }
  return error('无权进行此操作',403);
}

// Versioned multi-subject practice; old PracticeLog/Ledger are retained.
const QUIZ_CORE=['BM+BMK','BI','MM','SEJ'];
function qDay(){return Utilities.formatDate(new Date(),'Asia/Kuala_Lumpur','yyyy-MM-dd');}
function qEnsure(name,headers){const ss=SpreadsheetApp.openById(SHEET_ID);let s=ss.getSheetByName(name);if(!s){s=ss.insertSheet(name);s.getRange(1,1,1,headers.length).setValues([headers]);s.setFrozenRows(1);}return s;}
function qRead(name,width){const s=SpreadsheetApp.openById(SHEET_ID).getSheetByName(name);return s?read(name,width):[];}
function qWrite(name,row,values){tab(name).getRange(row,1,1,values.length).setNumberFormat('@').setValues([values.map(v=>typeof v==='string'&&/^[=+\-@]/.test(v)?"'"+v:v)]);}
function qSubjects(grade){return ['Form 1','Form 2','Form 3'].includes(grade)?['BM+BMK','BI','SEJ','MM','SC','GEO','BC']:['Form 4','Form 5'].includes(grade)?['BM+BMK','BI','SEJ','MM','SC','CHE','ACC','BIO','PHY']:[];}
function qTeacherSubjects(t){return [...new Set(t.subjects.map(s=>['BM','BMK'].includes(s)?'BM+BMK':s))].filter(s=>['BM+BMK','BI','SEJ','MM','SC','GEO','BC','CHE','ACC','BIO','PHY'].includes(s));}
function qBanks(){return qRead('QuizBanks',9).map(x=>({row:x.row,id:x.r[0],subject:x.r[1],grade:x.r[2],title:x.r[3],status:x.r[4],teacher:x.r[5],created:x.r[6],count:Number(x.r[7]),updated:x.r[8]}));}
function qQuestions(id){return qRead('QuizQuestions',9).filter(x=>x.r[0]===id).map(x=>({id:Number(x.r[1]),question:x.r[2],options:x.r.slice(3,7),answer:Number(x.r[7]),explanation:x.r[8]}));}
function qHistory(id){return qRead('QuizHistory',12).filter(x=>!id||x.r[1]===id).map(x=>({row:x.row,id:x.r[0],studentId:x.r[1],day:x.r[2],subject:x.r[3],bankId:x.r[4],round:Number(x.r[5]),created:x.r[6],score:Number(x.r[7]),total:Number(x.r[8]),snapshot:x.r[9],answers:x.r[10],offset:Number(x.r[11])}));}
function qSelection(student){if(['Form 1','Form 2','Form 3'].includes(student.grade))return {courses:qSubjects(student.grade),needed:false};if(!['Form 4','Form 5'].includes(student.grade))return {courses:[],needed:false};const r=qRead('QuizCourses',6).find(x=>x.r[0]===student.id&&x.r[5]===student.grade);if(!r)return {courses:QUIZ_CORE,needed:true};const courses=[...QUIZ_CORE,...(r.r[1]==='SC'?['SC']:['CHE','PHY'])];if(r.r[1]==='SCIENCE'&&String(r.r[2])==='true')courses.push('BIO');if(String(r.r[3])==='true')courses.push('ACC');return {courses,needed:false};}
function qSaveCourses(b,s){if(!['Form 4','Form 5'].includes(s.grade))return error('此年级无需选科');if(!qSelection(s).needed)return error('已保存选科，如需更改请联系Crystal',409);if(!['SC','SCIENCE'].includes(b.science)||typeof b.bio!=='boolean'||typeof b.acc!=='boolean'||b.science==='SC'&&b.bio)return error('请选择SC或CHE／PHY，SC不能同时选择BIO');qEnsure('QuizCourses',['学号','科学路线','BIO','ACC','确认时间','年级']);const old=qRead('QuizCourses',6).find(x=>x.r[0]===s.id),r=[s.id,b.science,String(b.bio),String(b.acc),now(),s.grade];old?qWrite('QuizCourses',old.row,r):append('QuizCourses',r);return {ok:true};}
function qRound(s,active,history){const old=qRead('QuizRounds',6).find(x=>x.r[0]===s.id&&x.r[5]===s.grade);let state=old?{round:Number(old.r[1]),done:JSON.parse(old.r[2]),completed:old.r[3]||'',row:old.row}:{round:1,done:[],completed:'',row:null};const recovered=history.filter(h=>h.round===state.round).map(h=>h.subject);state.done=[...new Set([...state.done,...recovered])];const day=qDay();if(!state.completed&&state.done.length&&active.every(x=>state.done.includes(x.subject)))state.completed=history.filter(h=>h.round===state.round).map(h=>h.day).sort().pop()||day;if(state.completed&&day>state.completed){state.round++;state.done=[];state.completed='';}return state;}
function qStoreRound(s,state){if(!state.row&&!state.done.length&&!state.completed)return;qEnsure('QuizRounds',['学号','当前轮次','已完成科目JSON','整轮完成日期','更新时间','年级']);const r=[s.id,state.round,JSON.stringify(state.done),state.completed,now(),s.grade];if(state.row)qWrite('QuizRounds',state.row,r);else state.row=append('QuizRounds',r);}
function qAward(h){if(!qRead('Ledger',6).some(x=>x.r[0]===h.id))append('Ledger',[h.id,h.studentId,5,h.subject+' 第'+h.round+'轮打卡 · '+h.day+' · '+h.score+'/'+h.total,h.id,h.created]);}
function qResult(h){const qs=JSON.parse(h.snapshot),answers=JSON.parse(h.answers);return {completed:true,day:h.day,subject:h.subject,round:h.round,score:h.score,total:h.total,points:5,results:qs.map((q,i)=>({...q,selected:answers[i]}))};}
function qLegacyToday(id){return qRead('PracticeLog',7).some(x=>x.r[1]===id&&x.r[2]===qDay());}
function qStudent(b,u){const s=students().find(x=>x.id===u.id);if(!s)return error('学生不存在',404);if(b.action==='practiceCourses')return qSaveCourses(b,s);const selection=qSelection(s),banks=qBanks(),active=banks.filter(x=>x.status==='active'&&x.grade===s.grade&&selection.courses.includes(x.subject)),history=qHistory(s.id),state=qRound(s,active,history.filter(h=>banks.some(b=>b.id===h.bankId&&b.grade===s.grade))),day=qDay(),today=history.find(h=>h.day===day);if(today)qAward(today);const dailyLocked=!!today||qLegacyToday(s.id);
  if(b.action==='practiceToday'){qStoreRound(s,state);return {day,grade:s.grade,round:state.round,selectionNeeded:selection.needed,courses:selection.courses,dailyLocked,roundCompleted:!!state.completed,today:today?qResult(today):null,subjects:selection.courses.map(subject=>{const bank=active.find(x=>x.subject===subject),done=state.done.includes(subject);return {subject,status:!bank?'empty':done?'done':dailyLocked||state.completed?'locked':'ready',title:bank?.title||'',count:bank?.count||0};})};}
  if(selection.needed)return error('请先确认自己的选科',409);
  if(b.action==='practiceHistory'){return {records:history.slice().reverse().slice(0,100).map(h=>({id:h.id,day:h.day,subject:h.subject,round:h.round,score:h.score,total:h.total,points:5}))};}
  if(b.action==='practiceSubmit'&&today)return qResult(today);
  if(dailyLocked)return error('今天已经完成一科，明天再来打卡',409);
  if(state.completed)return error('本轮已完成，次日00:00开启下一轮',409);
  let subject=b.subject,attempt=null;
  if(b.action==='practiceSubmit'){try{const [body,sig]=String(b.attempt||'').split('.');if(!equal(sig,hmac(body)))return error('练习凭证无效',403);attempt=JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(body)).getDataAsString());}catch(e){return error('练习凭证无效',403);}if(attempt.student!==s.id||attempt.day!==day||attempt.round!==state.round)return error('练习已跨日或轮次变化，请重新打开',409);subject=attempt.subject;}
  const bank=active.find(x=>x.subject===subject);if(!bank||state.done.includes(subject))return error('该科目尚未开放或本轮已经完成',409);
  if(attempt&&attempt.bank!==bank.id)return error('老师已经更换题库，请刷新后重新开始',409);
  const bankQs=qQuestions(bank.id);if(bankQs.length<10)return error('题库尚未准备完成',409);
  const offset=(history.filter(h=>h.bankId===bank.id).length*10)%bankQs.length,qs=Array.from({length:10},(_,i)=>bankQs[(offset+i)%bankQs.length]).map(q=>{const keys=q.options.map((_,i)=>({i,key:hmac(bank.id+':'+s.id+':'+state.round+':'+q.id+':'+i)})).sort((a,b)=>a.key.localeCompare(b.key));const order=keys.map(x=>x.i);return {...q,options:order.map(i=>q.options[i]),answer:order.indexOf(q.answer)};});
  if(b.action==='practiceBegin'){const body=Utilities.base64EncodeWebSafe(JSON.stringify({student:s.id,bank:bank.id,subject,day,round:state.round,offset}));return {day,subject,round:state.round,total:10,attempt:body+'.'+hmac(body),questions:qs.map(({answer,explanation,...q})=>q)};}
  if(!attempt||attempt.offset!==offset||!Array.isArray(b.answers)||b.answers.length!==10||b.answers.some(x=>!Number.isInteger(x)||x<0||x>3))return error('请完成全部10题再提交');
  const score=qs.reduce((n,q,i)=>n+(q.answer===b.answers[i]?1:0),0),id='QUIZ-'+s.id+'-'+day,h={id,studentId:s.id,day,subject,bankId:bank.id,round:state.round,created:now(),score,total:10,snapshot:JSON.stringify(qs),answers:JSON.stringify(b.answers),offset};
  qEnsure('QuizHistory',['打卡编号','学号','日期（马来西亚）','科目','固定题库版本','轮次','提交时间','答对题数','题数','题目答案快照JSON','学生答案JSON','题库起始位置']);append('QuizHistory',[h.id,h.studentId,h.day,h.subject,h.bankId,h.round,h.created,h.score,h.total,h.snapshot,h.answers,h.offset]);SpreadsheetApp.flush();qAward(h);state.done.push(subject);if(active.every(x=>state.done.includes(x.subject)))state.completed=day;qStoreRound(s,state);SpreadsheetApp.flush();return qResult(h);
}
function qTeacher(b,t){const subjects=t.role==='owner'?['BM+BMK','BI','SEJ','MM','SC','GEO','BC','CHE','ACC','BIO','PHY']:qTeacherSubjects(t),banks=qBanks();
  if(b.action==='bankInfo')return {subjects,grades:['Form 1','Form 2','Form 3','Form 4','Form 5'],banks:banks.filter(x=>t.role==='owner'||x.teacher===t.email).map(x=>({...x})),teacher:{name:t.name,role:t.role},maxQuestions:500};
  if(b.action==='bankDraft'){
    if(!subjects.includes(b.subject)||!qSubjects(b.grade).includes(b.subject))return error('不能为此科目或年级上传题库',403);
    if(banks.some(x=>x.status==='active'&&x.subject===b.subject&&x.grade===b.grade))return error('此年级该科已有题库，请先下架旧版本',409);
    const qs=b.questions,title=String(b.title||'').trim();if(!title||title.length>100||!Array.isArray(qs)||qs.length<10||qs.length>500)return error('题库需有标题及10至500题');
    const unique=new Set();for(const q of qs){if(typeof q.question!=='string'||q.question.trim().length<1||q.question.length>1500||!Array.isArray(q.options)||q.options.length!==4||q.options.some(x=>typeof x!=='string'||!x.trim()||x.length>500)||new Set(q.options.map(x=>x.trim())).size!==4||!Number.isInteger(q.answer)||q.answer<0||q.answer>3||typeof q.explanation!=='string'||!q.explanation.trim()||q.explanation.length>1500)return error('题库格式不完整');if(unique.has(q.question.trim()))return error('题库有重复题目');unique.add(q.question.trim());}
    qEnsure('QuizBanks',['版本编号','科目','年级','标题','状态','上传教师邮箱','上传时间','题数','最后更新时间']);const qt=qEnsure('QuizQuestions',['版本编号','题序','题目','A','B','C','D','正确答案索引','解释']),id='BANK-'+sid(),start=qt.getLastRow()+1,rows=qs.map((q,i)=>[id,i+1,q.question,...q.options,q.answer,q.explanation].map(x=>typeof x==='string'&&/^[=+\-@]/.test(x)?"'"+x:x));if(qt.getMaxRows()<start+rows.length)qt.insertRowsAfter(qt.getMaxRows(),start+rows.length-qt.getMaxRows());qt.getRange(start,1,rows.length,9).setNumberFormat('@').setValues(rows);append('QuizBanks',[id,b.subject,b.grade,title,'draft',t.email,now(),qs.length,now()]);SpreadsheetApp.flush();return {ok:true,bankId:id,count:qs.length,preview:qs.slice(0,20)};
  }
  if(b.action==='bankResetCourses'){if(t.role!=='owner')return error('仅Crystal可以重设选科',403);const choice=qRead('QuizCourses',6).find(x=>x.r[0]===b.studentId);if(choice)tab('QuizCourses').getRange(choice.row,6).setValue('reset');return {ok:true};}
  const bank=banks.find(x=>x.id===b.bankId);if(!bank)return error('题库版本不存在',404);if(t.role!=='owner'&&(bank.teacher!==t.email||!subjects.includes(bank.subject)))return error('只能管理自己上传且属于负责科目的题库',403);
  if(b.action==='bankPublish'){if(bank.status==='active')return {ok:true};if(bank.status!=='draft')return error('下架的版本不能重新发布，请上传新版本',409);if(banks.some(x=>x.id!==bank.id&&x.status==='active'&&x.subject===bank.subject&&x.grade===bank.grade))return error('请先下架旧题库',409);if(qQuestions(bank.id).length!==bank.count)return error('题库未完整保存，请重新上传');tab('QuizBanks').getRange(bank.row,5).setValue('active');tab('QuizBanks').getRange(bank.row,9).setValue(now());return {ok:true};}
  if(b.action==='bankArchive'){tab('QuizBanks').getRange(bank.row,5).setValue('archived');tab('QuizBanks').getRange(bank.row,9).setValue(now());return {ok:true};}
  if(b.action==='bankScores'){const ss=students();return {bank,records:qHistory().filter(x=>x.bankId===bank.id).slice(-1000).reverse().map(h=>({id:h.id,studentId:h.studentId,name:ss.find(s=>s.id===h.studentId)?.name||'',day:h.day,score:h.score,total:h.total,round:h.round}))};}
  return error('未知题库操作');
}

// Gift orders are the durable checkout record; the shared script lock serializes redemptions.
function giftCatalog(){return qRead('Gifts',9).map(x=>({row:x.row,id:x.r[0],name:x.r[1],description:x.r[2],cost:Number(x.r[3]),status:x.r[4],photoId:x.r[5],teacher:x.r[6],created:x.r[7],updated:x.r[8]}));}
function giftOrders(studentId){return qRead('GiftOrders',12).filter(x=>!studentId||x.r[1]===studentId).map(x=>({row:x.row,id:x.r[0],studentId:x.r[1],items:JSON.parse(x.r[2]),total:Number(x.r[3]),status:x.r[4],created:x.r[5],collected:x.r[6],collector:x.r[7],request:x.r[8],name:x.r[9],grade:x.r[10],branch:x.r[11]}));}
function giftPublicOrder(o){return {id:o.id,studentId:o.studentId,items:o.items,total:o.total,status:o.status,created:o.created,collected:o.collected,name:o.name,grade:o.grade,branch:o.branch};}
function giftDebit(order){const prior=ledger().find(x=>x.id===order.id);if(prior){if(prior.studentId!==order.studentId||prior.amount!==-order.total)throw Error('Gift debit conflict');return;}append('Ledger',[order.id,order.studentId,-order.total,'礼物兑换：'+order.items.map(x=>x.name).join('、'),order.id,order.created]);SpreadsheetApp.flush();}
function giftRecover(studentId){giftOrders(studentId).forEach(giftDebit);}
function giftBalance(studentId){return ledger().filter(x=>x.studentId===studentId).reduce((n,x)=>n+x.amount,0);}
function giftPhoto(gift,version){if(version&&version!==gift.photoId)return error('照片已经更新，请刷新',404);const photo=qRead('GiftPhotos',3).filter(x=>x.r[0]===gift.photoId).sort((a,b)=>Number(a.r[1])-Number(b.r[1])).map(x=>x.r[2]).join('');if(!photo)return error('照片不存在',404);return {photo};}
function giftStudent(b,u){const s=students().find(x=>x.id===u.id);if(!s)return error('学生不存在',404);if(!['giftList','giftImage','giftCheckout'].includes(b.action))return error('无权进行此操作',403);const gifts=giftCatalog();if(b.action==='giftImage'){const g=gifts.find(x=>x.id===b.giftId&&x.status==='active');return g?giftPhoto(g,b.photoId):error('礼物已下架',404);}giftRecover(s.id);const orders=giftOrders(s.id),purchased=new Set(orders.flatMap(o=>o.items.map(x=>x.id)));
  if(b.action==='giftList')return {balance:giftBalance(s.id),gifts:gifts.filter(x=>x.status==='active').map(({row,teacher,...g})=>({...g,redeemed:purchased.has(g.id)})),orders:orders.slice().reverse().map(giftPublicOrder)};
  if(!/^[a-f0-9-]{36}$/i.test(String(b.checkoutId||'')))return error('兑换编号无效，请刷新页面');
  if(!Array.isArray(b.items)||!b.items.length||b.items.length>20||b.items.some(x=>!x||typeof x.id!=='string'||typeof x.updated!=='string')||new Set(b.items.map(x=>x.id)).size!==b.items.length)return error('每款礼物只能选择一份，每次最多20款');
  const requested=b.items.map(x=>({id:x.id,updated:x.updated})).sort((a,b)=>a.id.localeCompare(b.id)),request=JSON.stringify(requested),id='REDEEM-'+s.id+'-'+b.checkoutId,old=orders.find(o=>o.id===id);
  if(old){if(old.request!==request)return error('兑换编号已使用，请刷新购物车',409);return {ok:true,alreadyProcessed:true,order:giftPublicOrder(old),balance:giftBalance(s.id)};}
  const selected=[];for(const item of requested){const g=gifts.find(x=>x.id===item.id&&x.status==='active');if(!g)return error('购物车中有礼物已下架，请刷新',409);if(purchased.has(g.id))return error('每款礼物累计只能兑换一份：'+g.name,409);if(g.updated!==item.updated)return error('礼物资料或星星数量已更新，请刷新后重新选择',409);if(!Number.isSafeInteger(g.cost)||g.cost<1)return error('礼物星星数量无效');selected.push({id:g.id,name:g.name,description:g.description,cost:g.cost,photoId:g.photoId});}
  const total=selected.reduce((n,x)=>n+x.cost,0);if(!Number.isSafeInteger(total)||total>giftBalance(s.id))return error('星星数量不足，无法兑换',409);
  qEnsure('GiftOrders',['兑换编号','学号','礼物固定快照JSON','扣除星星','领取状态','兑换日期','领取日期','发放老师邮箱','原始购物车JSON','学生姓名','年级','分院']);
  const order={id,studentId:s.id,items:selected,total,status:'pending',created:now(),collected:'',collector:'',request,name:s.name,grade:s.grade,branch:s.branch||''};
  append('GiftOrders',[id,s.id,JSON.stringify(selected),total,order.status,order.created,'','',request,s.name,s.grade,s.branch||'']);SpreadsheetApp.flush();giftDebit(order);return {ok:true,order:giftPublicOrder(order),balance:giftBalance(s.id)};
}
function giftTeacher(b,t){const gifts=giftCatalog();
  if(b.action==='giftTeacherList')return {gifts:gifts.map(({row,...g})=>g),orders:giftOrders().slice().reverse().map(giftPublicOrder)};
  if(b.action==='giftTeacherImage'){const g=gifts.find(x=>x.id===b.giftId);return g?giftPhoto(g,b.photoId):error('礼物不存在',404);}
  if(b.action==='giftTeacherCollect'){const o=giftOrders().find(x=>x.id===b.orderId);if(!o)return error('兑换记录不存在',404);giftDebit(o);if(o.status==='collected')return {ok:true};tab('GiftOrders').getRange(o.row,5,1,4).setValues([['collected',o.created,now(),t.email]]);return {ok:true};}
  const old=gifts.find(x=>x.id===b.giftId);
  if(b.action==='giftTeacherArchive'){if(!old)return error('礼物不存在',404);if(old.status==='archived')return {ok:true};tab('Gifts').getRange(old.row,5).setValue('archived');tab('Gifts').getRange(old.row,9).setValue(sid());return {ok:true};}
  if(b.action!=='giftTeacherSave')return error('无效礼物操作');
  if(b.giftId&&!old)return error('礼物不存在',404);if(old&&b.expectedUpdated!==old.updated)return error('另一位老师已修改礼物，请刷新后重试',409);
  const name=String(b.name||'').trim(),description=String(b.description||'').trim(),cost=Number(b.cost);if(!name||name.length>80||!description||description.length>1000||!Number.isSafeInteger(cost)||cost<1||cost>100000)return error('请填写礼物名称、详情及1至100000颗整数星星');
  if(!old&&gifts.length>=200)return error('礼物目录已达200款，请联系Crystal');
  const photo=b.photo;if(photo!==undefined&&(typeof photo!=='string'||photo.length>60000||!/^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(photo)))return error('请上传有效的礼物照片');if(!old&&!photo)return error('请上传礼物照片');
  let photoId=old?.photoId||'';if(photo){photoId='PHOTO-'+sid();const ps=qEnsure('GiftPhotos',['照片编号','片段序号','JPEG内容']);const chunks=[];for(let i=0;i<photo.length;i+=30000)chunks.push([photoId,chunks.length,photo.slice(i,i+30000)]);const start=ps.getLastRow()+1;if(ps.getMaxRows()<start+chunks.length)ps.insertRowsAfter(ps.getMaxRows(),start+chunks.length-ps.getMaxRows());ps.getRange(start,1,chunks.length,3).setNumberFormat('@').setValues(chunks);}
  qEnsure('Gifts',['礼物编号','礼物名称','礼物详情','所需星星','状态','照片编号','上传老师','创建日期','版本编号']);const id=old?.id||'GIFT-'+sid(),r=[id,name,description,cost,'active',photoId,old?.teacher||t.email,old?.created||now(),sid()];if(old)qWrite('Gifts',old.row,r);else append('Gifts',r);return {ok:true,giftId:id};
}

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
