const { google } = require("googleapis");
const crypto = require("crypto");

const SHEETS = {
  Users: ["username","display_name","channel_name","channel_url"],
  Submissions: ["id","username","date","video_url","video_title","note","status","created_at"],
  Statistics: ["id","username","date","subscribers","total_views","video_count","created_at"],
  Corrections: ["id","submission_id","requested_by","reason","status","created_at"],
  Audit_Log: ["id","username","action","detail","created_at"]
};

function b64url(v){ return Buffer.from(v).toString("base64url"); }
function sign(payload){
  const head=b64url(JSON.stringify({alg:"HS256",typ:"JWT"}));
  const body=b64url(JSON.stringify(payload));
  const sig=crypto.createHmac("sha256",process.env.JWT_SECRET).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
}
function verify(token){
  if(!token) throw new Error("Please sign in.");
  const [h,p,s]=token.split(".");
  const expected=crypto.createHmac("sha256",process.env.JWT_SECRET).update(`${h}.${p}`).digest();
  const actual=Buffer.from(s||"","base64url");
  if(actual.length!==expected.length || !crypto.timingSafeEqual(actual,expected)) throw new Error("Session expired. Please sign in again.");
  const data=JSON.parse(Buffer.from(p,"base64url").toString());
  if(data.exp<Date.now()/1000) throw new Error("Session expired. Please sign in again.");
  return data;
}
async function sheets(){
  if(!process.env.GOOGLE_SHEETS_ID || !process.env.GOOGLE_SERVICE_ACCOUNT_JSON_BASE64) throw new Error("Database is not configured. Follow SETUP.md.");
  const creds=JSON.parse(Buffer.from(process.env.GOOGLE_SERVICE_ACCOUNT_JSON_BASE64,"base64").toString("utf8"));
  const auth=new google.auth.GoogleAuth({credentials:creds,scopes:["https://www.googleapis.com/auth/spreadsheets"]});
  return google.sheets({version:"v4",auth});
}
async function rows(api,tab){
  const r=await api.spreadsheets.values.get({spreadsheetId:process.env.GOOGLE_SHEETS_ID,range:`${tab}!A:Z`});
  const v=r.data.values||[];
  return v.slice(1).map(row=>Object.fromEntries(SHEETS[tab].map((k,i)=>[k,row[i]??""])));
}
async function append(api,tab,obj){
  const values=[SHEETS[tab].map(k=>obj[k]??"")];
  await api.spreadsheets.values.append({spreadsheetId:process.env.GOOGLE_SHEETS_ID,range:`${tab}!A:A`,valueInputOption:"USER_ENTERED",insertDataOption:"INSERT_ROWS",requestBody:{values}});
}
async function audit(api,user,action,detail){
  await append(api,"Audit_Log",{id:crypto.randomUUID(),username:user,action,detail,created_at:new Date().toISOString()});
}
function dateNow(){
  return new Intl.DateTimeFormat("en-CA",{timeZone:process.env.CHALLENGE_TIMEZONE||"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
}
function json(res,status,obj){res.status(status).setHeader("Content-Type","application/json").send(JSON.stringify(obj));}
module.exports=async function(req,res){
  res.setHeader("Access-Control-Allow-Origin","*");
  res.setHeader("Access-Control-Allow-Headers","Content-Type, Authorization");
  res.setHeader("Access-Control-Allow-Methods","GET, POST, OPTIONS");
  if(req.method==="OPTIONS") return res.status(204).end();
  try{
    const route=(req.url||"").split("?")[0].replace(/^\/api\/?/,"");
    const body=typeof req.body==="string"?JSON.parse(req.body||"{}"):(req.body||{});
    if(route==="login" && req.method==="POST"){
      const username=String(body.username||"").toLowerCase();
      const allowed={pruthvi:process.env.CW_PRUTHVI_PASSWORD,shravani:process.env.CW_SHRAVANI_PASSWORD};
      if(!allowed[username] || !allowed[username] || !body.password || body.password!==allowed[username]) return json(res,401,{error:"Invalid username or password."});
      const api=await sheets(), users=await rows(api,"Users");
      const user=users.find(x=>x.username===username);
      if(!user) return json(res,500,{error:`Add ${username} to the Users tab in your spreadsheet.`});
      const token=sign({sub:username,exp:Math.floor(Date.now()/1000)+60*60*24*14});
      await audit(api,username,"login","Signed in");
      return json(res,200,{token,user});
    }
    const auth=verify((req.headers.authorization||"").replace(/^Bearer\s+/i,""));
    const api=await sheets();
    if(route==="dashboard" && req.method==="GET"){
      const [users,subs,stats]=await Promise.all([rows(api,"Users"),rows(api,"Submissions"),rows(api,"Statistics")]);
      const start=process.env.CHALLENGE_START_DATE||dateNow(), days=Number(process.env.CHALLENGE_DAYS||30);
      const summary=users.map(u=>{
        const mine=subs.filter(s=>s.username===u.username && s.status!=="voided" && s.date>=start);
        const history=stats.filter(s=>s.username===u.username && s.date>=start).sort((a,b)=>a.date.localeCompare(b.date));
        const first=history[0],last=history[history.length-1];
        return {username:u.username,name:u.display_name,channel:u.channel_name,channel_url:u.channel_url,uploads:mine.length,points:mine.length,subscribers:last?Number(last.subscribers):null,views:last?Number(last.total_views):null,subs_gained:first&&last?Number(last.subscribers)-Number(first.subscribers):0,views_gained:first&&last?Number(last.total_views)-Number(first.total_views):0,submissions:mine.sort((a,b)=>b.date.localeCompare(a.date)),statistics:history};
      }).sort((a,b)=>b.points-a.points||b.views_gained-a.views_gained||b.subs_gained-a.subs_gained);
      return json(res,200,{me:auth.sub,summary,start_date:start,end_date:addDays(start,days-1),days,today:dateNow()});
    }
    if(route==="submission" && req.method==="POST"){
      const date=String(body.date||"");
      const start=process.env.CHALLENGE_START_DATE||dateNow(), days=Number(process.env.CHALLENGE_DAYS||30), today=dateNow();
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<start||date>today||date>addDays(start,days-1)) return json(res,400,{error:"Date must be within the challenge and not in the future."});
      if(!/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(body.video_url||"")) return json(res,400,{error:"Enter a valid YouTube URL."});
      const existing=await rows(api,"Submissions");
      if(existing.some(s=>s.username===auth.sub&&s.date===date&&s.status!=="voided")) return json(res,409,{error:"You already submitted an upload for this date."});
      await append(api,"Submissions",{id:crypto.randomUUID(),username:auth.sub,date,video_url:body.video_url,video_title:String(body.video_title||"").slice(0,200),note:String(body.note||"").slice(0,500),status:"valid",created_at:new Date().toISOString()});
      await audit(api,auth.sub,"submission",`Submitted for ${date}`);
      return json(res,200,{ok:true,message:"Submission saved."});
    }
    if(route==="statistics" && req.method==="POST"){
      const date=String(body.date||"");
      const start=process.env.CHALLENGE_START_DATE||dateNow(), today=dateNow();
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<start||date>today) return json(res,400,{error:"Choose a valid challenge date up to today."});
      const nums=["subscribers","total_views","video_count"].map(k=>Number(body[k]));
      if(nums.some(n=>!Number.isSafeInteger(n)||n<0)) return json(res,400,{error:"Statistics must be non-negative whole numbers."});
      const existing=await rows(api,"Statistics");
      if(existing.some(s=>s.username===auth.sub&&s.date===date)) return json(res,409,{error:"Statistics already exist for this date. Ask the admin to correct them rather than duplicating."});
      await append(api,"Statistics",{id:crypto.randomUUID(),username:auth.sub,date,subscribers:nums[0],total_views:nums[1],video_count:nums[2],created_at:new Date().toISOString()});
      await audit(api,auth.sub,"statistics",`Saved stats for ${date}`);
      return json(res,200,{ok:true,message:"Statistics saved."});
    }
    if(route==="profile" && req.method==="POST"){
      const name=String(body.display_name||"").trim().slice(0,80),channel=String(body.channel_name||"").trim().slice(0,100),url=String(body.channel_url||"").trim();
      if(!name) return json(res,400,{error:"Display name is required."});
      const urlRow=`Users!A2:D`;
      const u=(await rows(api,"Users")).find(x=>x.username===auth.sub);
      const all=await api.spreadsheets.values.get({spreadsheetId:process.env.GOOGLE_SHEETS_ID,range:urlRow});
      const index=(all.data.values||[]).findIndex(r=>r[0]===auth.sub);
      if(index<0) return json(res,404,{error:"User not found."});
      await api.spreadsheets.values.update({spreadsheetId:process.env.GOOGLE_SHEETS_ID,range:`Users!B${index+2}:D${index+2}`,valueInputOption:"USER_ENTERED",requestBody:{values:[[name,channel,url]]}});
      await audit(api,auth.sub,"profile","Updated profile");
      return json(res,200,{ok:true,message:"Profile updated."});
    }
    return json(res,404,{error:"Endpoint not found."});
  }catch(e){return json(res,500,{error:e.message||"Server error"});}
};
function addDays(date,n){const d=new Date(date+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
