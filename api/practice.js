const {json,call,fail,allowed}=require('../lib/backend');
module.exports=async(req,res)=>{try{if(!allowed(req,res))return;return json(res,200,await call(req,req.method==='GET'?'practiceToday':'practiceSubmit',{day:req.body?.day,answers:req.body?.answers}))}catch(e){return fail(res,e)}};
