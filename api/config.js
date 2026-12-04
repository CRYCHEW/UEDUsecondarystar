module.exports=(req,res)=>res.status(200).setHeader('Cache-Control','no-store').json({googleClientId:process.env.GOOGLE_OAUTH_CLIENT_ID||''});
