const {json,call,fail,allowed}=require('../lib/backend');
module.exports=async(req,res)=>{try{
  if(!allowed(req,res))return;
  if(req.method==='GET'&&req.query.image){
    const d=await call(req,req.query.staff==='1'?'giftTeacherImage':'giftImage',{giftId:req.query.image,photoId:req.query.version});
    res.setHeader('Content-Type','image/jpeg');res.setHeader('Cache-Control','private, max-age=300');res.setHeader('X-Content-Type-Options','nosniff');return res.status(200).send(Buffer.from(d.photo,'base64'));
  }
  if(req.method==='GET')return json(res,200,await call(req,req.query.staff==='1'?'giftTeacherList':'giftList'));
  const b=req.body||{},action={save:'giftTeacherSave',archive:'giftTeacherArchive',collect:'giftTeacherCollect',checkout:'giftCheckout'}[b.action];
  if(!action)return json(res,400,{error:'无效礼物操作'});
  if(b.photo!==undefined&&(typeof b.photo!=='string'||b.photo.length>60000||!/^[A-Za-z0-9+/]+={0,2}$/.test(b.photo)||!Buffer.from(b.photo,'base64').subarray(0,3).equals(Buffer.from([255,216,255]))))return json(res,400,{error:'请重新选择礼物照片'});
  return json(res,200,await call(req,action,{giftId:b.giftId,name:b.name,description:b.description,cost:b.cost,photo:b.photo,expectedUpdated:b.expectedUpdated,items:b.items,checkoutId:b.checkoutId,orderId:b.orderId}));
}catch(e){return fail(res,e)}};
