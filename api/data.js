const {json,call,fail,allowed}=require('../lib/backend');
module.exports=async(req,res)=>{try{if(!allowed(req,res))return;const b=req.body||{};return json(res,200,await call(req,req.method==='GET'?'studentData':'request',{rule:b.rule,points:b.points,teacher:b.teacher,subject:b.subject,reason:b.reason}))}catch(e){return fail(res,e)}};
