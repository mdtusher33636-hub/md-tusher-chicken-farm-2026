/**
 * MD TUSHER CHICKEN FARM — Apps Script API
 * Uses the existing Drive root and spreadsheet created by DriveSetup.gs.
 * Add this file to the SAME Apps Script project as DriveSetup.gs.
 *
 * One-time setup:
 * 1) Set ADMIN_PASSWORD below to a strong password (at least 12 chars).
 * 2) Run ONE_TIME_SET_ADMIN() once, then replace the value with
 *    "CHANGE_ME_AFTER_SETUP" and save. The hash remains in Script Properties.
 * 3) Deploy as Web App: Execute as Me. Restrict access as much as practical.
 */
const API_VERSION = "2.0";
const ADMIN_PASSWORD = "CHANGE_ME_AFTER_SETUP";
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

const MODULES = {
  chickens: {sheet:"Chickens", id:"Chicken_ID", fields:[
    "Chicken_ID","Chicken_Name","Breed","Gender","Date_of_Birth","Purchase_Date",
    "Purchase_Price","Source","Color","Initial_Weight","Current_Weight","Parent_ID",
    "Status","Photo_URL","Drive_Folder_ID","Notes","Created_At","Updated_At"
  ]},
  chicks: {sheet:"Chicks", id:"Chick_ID", fields:["Chick_ID","Parent_Male_ID","Parent_Female_ID","Hatch_Date","Quantity","Breed","Average_Weight","Health_Status","Survival_Status","Photo_URL","Drive_Folder_ID","Notes","Created_At"]},
  health: {sheet:"Health", id:"Health_ID", fields:["Health_ID","Chicken_ID","Date","Symptoms","Disease_Name","Diagnosis","Treatment","Medicine_ID","Dosage","Treatment_Start","Treatment_End","Recovery_Status","Veterinarian","Document_URL","Notes","Created_At"]},
  vaccination: {sheet:"Vaccination", id:"Vaccine_ID", fields:["Vaccine_ID","Chicken_ID","Vaccine_Name","Disease_Prevention","Vaccination_Date","Next_Due_Date","Dosage","Administration_Method","Batch_Number","Manufacturer","Administered_By","Status","Notes","Created_At"]},
  medicine: {sheet:"Medicine", id:"Medicine_ID", fields:["Medicine_ID","Medicine_Name","Brand","Active_Ingredient","Category","Purchase_Date","Expiry_Date","Quantity","Unit","Dosage","Usage_Date","Chicken_ID","Purpose","Cost","Notes","Created_At"]},
  media: {sheet:"Media", id:"Media_ID", fields:["Media_ID","Chicken_ID","Media_Type","File_Name","Drive_File_ID","Drive_URL","Upload_Date","Description","Uploaded_By"]},
  eggs: {sheet:"Egg Production", id:"Record_ID", fields:["Record_ID","Date","Total_Hens","Egg_Count","Broken_Eggs","Usable_Eggs","Sold_Eggs","Remaining_Eggs","Sale_Price","Total_Income","Notes","Created_At"]},
  feed: {sheet:"Feed", id:"Feed_ID", fields:["Feed_ID","Feed_Name","Category","Purchase_Date","Supplier","Opening_Stock","Purchased_Quantity","Used_Quantity","Remaining_Stock","Unit","Unit_Price","Total_Cost","Expiry_Date","Notes"]},
  finance: {sheet:"Finance", id:"Transaction_ID", fields:["Transaction_ID","Date","Transaction_Type","Category","Description","Income","Expense","Payment_Method","Reference_ID","Receipt_URL","Notes","Created_At"]},
  breeding: {sheet:"Breeding", id:"Breeding_ID", fields:["Breeding_ID","Male_Chicken_ID","Female_Chicken_ID","Pairing_Date","Expected_Hatch_Date","Actual_Hatch_Date","Eggs_Set","Eggs_Hatched","Success_Rate","Status","Notes"]},
  calendar: {sheet:"Calendar", id:"Event_ID", fields:["Event_ID","Event_Title","Event_Category","Event_Date","Reminder_Date","Chicken_ID","Description","Priority","Status","Created_At"]},
  inventory: {sheet:"Inventory", id:"Item_ID", fields:["Item_ID","Item_Name","Category","Quantity","Unit","Minimum_Stock","Purchase_Price","Supplier","Expiry_Date","Status","Notes"]},
  reports: {sheet:"Reports", id:"Report_ID", fields:["Report_ID","Report_Name","Report_Type","Start_Date","End_Date","Generated_Date","Drive_File_ID","Drive_URL","Generated_By"]},
  settings: {sheet:"Settings", id:"Setting_Key", fields:["Setting_Key","Setting_Value","Description","Updated_At"]}
};

function doGet(e) {
  const p = (e && e.parameter) || {};
  const action = p.action || "health";
  let result;
  try {
    if (action === "health") result = {ok:true, app:"MD TUSHER CHICKEN FARM", version:API_VERSION, time:new Date().toISOString()};
    else if (action === "publicChickens") result = publicChickens_();
    else if (action === "publicChicken") result = publicChicken_(p.id);
    else if (action === "list") result = withAuth_(p.token, () => list_(p.module));
    else if (action === "dashboard") result = withAuth_(p.token, dashboard_);
    else if (action === "folderAudit") result = withAuth_(p.token, folderAudit_);
    else if (action === "logout") result = {ok:true};
    else result = {ok:false,error:"Unknown action"};
  } catch(err) { result = {ok:false,error:String(err.message || err)}; }
  return output_(result, p.callback);
}

function doPost(e) {
  let body = {};
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    let result;
    if (body.action === "login") result = login_(body.password);
    else if (body.action === "save") result = withAuth_(body.token, () => save_(body.module, body.record));
    else if (body.action === "delete") result = withAuth_(body.token, () => delete_(body.module, body.id));
    else if (body.action === "upload") result = withAuth_(body.token, () => upload_(body));
    else if (body.action === "setPublic") result = withAuth_(body.token, () => setPublic_(body.id, body.isPublic));
    else result = {ok:false,error:"Unknown action"};
    return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
  } catch(err) {
    return ContentService.createTextOutput(JSON.stringify({ok:false,error:String(err.message || err)}))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function output_(obj, callback) {
  const json = JSON.stringify(obj);
  if (callback && /^[A-Za-z_$][\w.$]*$/.test(callback))
    return ContentService.createTextOutput(callback + "(" + json + ");").setMimeType(ContentService.MimeType.JAVASCRIPT);
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function ONE_TIME_SET_ADMIN() {
  if (!ADMIN_PASSWORD || ADMIN_PASSWORD === "CHANGE_ME_AFTER_SETUP" || ADMIN_PASSWORD.length < 12)
    throw new Error("Set ADMIN_PASSWORD to a strong password of at least 12 characters first.");
  const salt = Utilities.getUuid() + Utilities.getUuid();
  const hash = hashPassword_(ADMIN_PASSWORD, salt);
  PropertiesService.getScriptProperties().setProperties({
    FARM_ADMIN_SALT:salt, FARM_ADMIN_HASH:hash, FARM_ADMIN_CREATED:new Date().toISOString()
  });
  Logger.log("Admin password hash saved. Do not share the password or this project.");
}
function hashPassword_(password, salt) {
  return Utilities.base64Encode(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + password, Utilities.Charset.UTF_8)
  );
}
function login_(password) {
  const props = PropertiesService.getScriptProperties();
  const salt = props.getProperty("FARM_ADMIN_SALT"), hash = props.getProperty("FARM_ADMIN_HASH");
  if (!salt || !hash) throw new Error("Admin is not configured. Run ONE_TIME_SET_ADMIN.");
  if (hashPassword_(String(password || ""), salt) !== hash) throw new Error("Incorrect password.");
  const token = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put("session_" + token, "admin", 21600);
  return {ok:true,token:token,expiresIn:21600};
}
function withAuth_(token, callback) {
  if (!token || CacheService.getScriptCache().get("session_" + token) !== "admin")
    throw new Error("Session expired. Please sign in again.");
  return callback();
}
function db_() {
  const id = PropertiesService.getScriptProperties().getProperty("FARM_SPREADSHEET_ID");
  if (!id) throw new Error("Database ID missing. Run CREATE_FARM_STORAGE first.");
  return SpreadsheetApp.openById(id);
}
function list_(key) {
  const m = MODULES[key]; if (!m) throw new Error("Invalid module.");
  const sh = db_().getSheetByName(m.sheet); if (!sh) throw new Error("Missing sheet: " + m.sheet);
  const values = sh.getDataRange().getValues(); if (values.length < 2) return {ok:true,records:[]};
  const headers = values.shift().map(String);
  const records = values.filter(r => r.some(v => v !== "")).map(r => {
    const o={}; headers.forEach((h,i)=>o[h]=serialize_(r[i])); return o;
  });
  return {ok:true,records:records};
}
function serialize_(v) { return v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone() || "Asia/Dhaka", "yyyy-MM-dd'T'HH:mm:ss") : v; }
function save_(key, record) {
  const m=MODULES[key]; if(!m) throw new Error("Invalid module.");
  if(!record || typeof record!=="object") throw new Error("Record is required.");
  const sh=db_().getSheetByName(m.sheet); if(!sh) throw new Error("Missing sheet: "+m.sheet);
  const headers=sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String);
  const id=String(record[m.id] || (key.toUpperCase()+"-"+Utilities.getUuid().slice(0,8).toUpperCase()));
  record[m.id]=id;
  if(headers.includes("Created_At") && !record.Created_At) record.Created_At=new Date();
  if(headers.includes("Updated_At")) record.Updated_At=new Date();
  const last=sh.getLastRow();
  let row=-1;
  if(last>1) {
    const col=headers.indexOf(m.id)+1;
    const ids=sh.getRange(2,col,last-1,1).getDisplayValues().flat();
    const ix=ids.indexOf(id); if(ix>=0) row=ix+2;
  }
  const values=headers.map(h=>record[h]===undefined?"":record[h]);
  if(row>0) sh.getRange(row,1,1,headers.length).setValues([values]);
  else sh.appendRow(values);
  log_("SAVE",key,id,"Record saved");
  return {ok:true,id:id,record:record};
}
function delete_(key,id) {
  const m=MODULES[key]; if(!m) throw new Error("Invalid module.");
  const sh=db_().getSheetByName(m.sheet); const last=sh.getLastRow();
  if(last<2) throw new Error("Record not found.");
  const col=sh.getRange(2,1,last-1,sh.getLastColumn()).getValues();
  const ix=col.findIndex(r=>String(r[MODULES[key].fields.indexOf(m.id)])===String(id));
  if(ix<0) throw new Error("Record not found.");
  sh.deleteRow(ix+2); log_("DELETE",key,id,"Record deleted"); return {ok:true};
}
function dashboard_() {
  const counts={}; Object.keys(MODULES).forEach(k=>counts[k]=list_(k).records.length);
  const chickens=list_("chickens").records;
  const finance=list_("finance").records;
  const income=finance.reduce((a,r)=>a+(Number(r.Income)||0),0);
  const expense=finance.reduce((a,r)=>a+(Number(r.Expense)||0),0);
  return {ok:true,counts:counts,totalChickens:counts.chickens,totalIncome:income,totalExpense:expense,net:income-expense,
    upcomingVaccines:list_("vaccination").records.filter(r=>r.Next_Due_Date).slice(0,8),
    upcomingEvents:list_("calendar").records.filter(r=>r.Event_Date).slice(0,8)};
}
function publicChickens_() {
  const records=list_("chickens").records;
  return {ok:true,records:records.filter(r=>String(r.Public_Profile||"").toLowerCase()==="yes" || String(r.Public_Profile).toLowerCase()==="true")
    .map(r=>({Chicken_ID:r.Chicken_ID,Chicken_Name:r.Chicken_Name,Breed:r.Breed,Gender:r.Gender,Date_of_Birth:r.Date_of_Birth,Color:r.Color,Status:r.Status,Photo_URL:r.Photo_URL,Notes:r.Public_Description||""}))};
}
function publicChicken_(id) {
  const r=publicChickens_().records.find(x=>String(x.Chicken_ID)===String(id));
  if(!r) throw new Error("Public profile not found.");
  return {ok:true,record:r};
}
function setPublic_(id,isPublic) {
  const sh=db_().getSheetByName("Chickens"), headers=sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String);
  if(!headers.includes("Public_Profile")) throw new Error("Add Public_Profile and Public_Description columns to Chickens sheet first.");
  const col=headers.indexOf("Chicken_ID")+1, ids=sh.getRange(2,col,Math.max(sh.getLastRow()-1,1),1).getDisplayValues().flat();
  const ix=ids.indexOf(String(id)); if(ix<0) throw new Error("Chicken not found.");
  sh.getRange(ix+2,headers.indexOf("Public_Profile")+1).setValue(isPublic?"YES":"NO");
  log_("PUBLIC_PROFILE","chickens",id,isPublic?"Public enabled":"Public disabled"); return {ok:true};
}
function upload_(body) {
  const data=String(body.base64||"").replace(/^data:[^,]+,/, "");
  if(!data) throw new Error("No file data.");
  const bytes=Utilities.base64Decode(data);
  if(bytes.length>MAX_UPLOAD_BYTES) throw new Error("File exceeds 8 MB. Compress or choose a smaller file.");
  const mime=String(body.mimeType||"application/octet-stream");
  const allowed=/^(image\/(jpeg|png|webp)|video\/mp4|application\/pdf)$/.test(mime);
  if(!allowed) throw new Error("Allowed: JPG, PNG, WEBP, MP4 and PDF.");
  const rootId=PropertiesService.getScriptProperties().getProperty("FARM_ROOT_FOLDER_ID");
  const folderMap=JSON.parse(PropertiesService.getScriptProperties().getProperty("FARM_FOLDER_IDS")||"{}");
  let folderId=body.folderId;
  if(!folderId) {
    const key=mime.indexOf("video/")===0?"06_MEDIA_GALLERY/VIDEOS":
      mime.indexOf("image/")===0?"06_MEDIA_GALLERY/PHOTOS":"06_MEDIA_GALLERY/DOCUMENTS";
    folderId=folderMap[key];
  }
  const folder=folderId?DriveApp.getFolderById(folderId):DriveApp.getFolderById(rootId);
  const safeName=String(body.fileName||"upload").replace(/[^\w.\- ]/g,"_").slice(0,100);
  const blob=Utilities.newBlob(bytes,mime,safeName);
  const file=folder.createFile(blob);
  // Keep private by default. Public profile images need a separate explicit publishing workflow.
  const result={ok:true,fileId:file.getId(),name:file.getName(),url:file.getUrl(),mimeType:mime,size:bytes.length};
  if(body.module==="chickens" && body.chickenId) {
    const photoUrl="https://drive.google.com/thumbnail?id="+file.getId()+"&sz=w1200";
    result.photoUrl=photoUrl;
  }
  log_("UPLOAD",body.module||"media",body.chickenId||file.getId(),safeName);
  return result;
}
function folderAudit_() {
  const rootId=PropertiesService.getScriptProperties().getProperty("FARM_ROOT_FOLDER_ID");
  const map=JSON.parse(PropertiesService.getScriptProperties().getProperty("FARM_FOLDER_IDS")||"{}");
  const root=DriveApp.getFolderById(rootId), out=[];
  Object.keys(map).forEach(k=>{try{const f=DriveApp.getFolderById(map[k]);out.push({path:k,id:f.getId(),name:f.getName(),files:f.getFiles().hasNext()?"has files":"empty"});}catch(e){out.push({path:k,error:String(e)});}});
  return {ok:true,root:{name:root.getName(),id:root.getId(),url:root.getUrl()},folders:out};
}
function log_(action,module,id,description) {
  try { const sh=db_().getSheetByName("Activity Log"); if(sh) sh.appendRow([Utilities.getUuid(),new Date(),"Admin",action,module,id,description,"SUCCESS"]); } catch(e) {}
}

function UPGRADE_CHICKEN_PUBLIC_FIELDS() {
  const sh=db_().getSheetByName("Chickens");
  const headers=sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String);
  ["Public_Profile","Public_Description"].forEach(h=>{if(!headers.includes(h)) sh.getRange(1,sh.getLastColumn()+1).setValue(h);});
  Logger.log("Public profile fields are ready.");
}
