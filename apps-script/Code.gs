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
    const all=students();if(all.some(s=>s.phone===p))return error('电话号码已经注册，请用电话号码登入',409);
    const s={kind:'student',id:nextStudentNumber(all,branch,grade),name,grade,phone:p,branch};
    const studentTab=tab('Students');if(!studentTab.getRange(1,6).getValue())studentTab.getRange(1,6).setValue('分院');
    append('Students',[s.id,name,grade,p,now(),branch]);return {user:s,token:session({kind:'student',id:s.id}),created:true};
  }
  if(a==='studentLogin'){
    if(limited('login:'+b.client,30,900000))return error('登入次数较多，请15分钟后再试',429);
    const id=String(b.identifier||'').trim(),s=students().find(s=>String(s.id).toUpperCase()===id.toUpperCase()||s.phone===phone(id));
    if(!s)return error('没有找到学生资料，请核对学号或电话号码',404);
    return {user:{kind:'student',...s},token:session({kind:'student',id:s.id})};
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
    const s=students().find(s=>s.id===u.id);return {user:s?{kind:'student',...s}:null};
  }
  if(!u)return error('请先登入',401);
  if(a==='studentData'&&u.kind==='student'){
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
