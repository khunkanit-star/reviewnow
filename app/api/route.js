import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { randomInt, randomUUID } from 'node:crypto';
import { sendSignInCode } from '../../lib/mail';
import { readWorkbook, preview, parse, parseAdditional, parseRmpvReference } from '../../lib/workbook';
import { fleetSkuReferenceMatches } from '../../lib/fleet-sku-reference';
import { query, transaction } from '../../lib/db';
import { combineMonthlyUploads } from '../../lib/monthly-uploads';
import { parseExistingFleet } from '../../lib/existing-fleet';
import { summarizeCaseTrend } from '../../lib/case-trend';
import { extractFailureCases } from '../../lib/failure-cases';
import { planBreakFixImport, extractClosedMonths } from '../../lib/break-fix-dedup';
import { planFleetImport, detectFleetSerialColumn } from '../../lib/fleet-import';
import { user, accessible, hash, otpHash, makeSession } from '../../lib/auth';
import { verifyAdminPassword } from '../../lib/admin-password';

const ok = data => NextResponse.json(data);
const fail = (message,status=400) => NextResponse.json({error:message},{status});
const emailValid = s => typeof s==='string' && s.length<=255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
function sameOrigin(req) { const origin=req.headers.get('origin'); return origin && origin===process.env.APP_URL; }
export async function GET(req) {
 try { const u=await user(); if(!u)return fail('Sign in required',401); const url=new URL(req.url); const customer=url.searchParams.get('customer');
  if(url.searchParams.has('customerLogo')){if(!customer||!await accessible(u,customer))return fail('Access denied',403);const rows=await query('SELECT data,mime_type FROM customer_logos WHERE customer_id=?',[customer]);if(!rows.length)return fail('Logo not found.',404);return new NextResponse(rows[0].data,{headers:{'Content-Type':rows[0].mime_type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});}
  if(url.searchParams.has('breakFixFile')){if(u.role!=='admin')return fail('Administrator access required',403);if(!customer||!await accessible(u,customer))return fail('Access denied',403);const rows=await query('SELECT id,filename,data FROM break_fix_extracts WHERE id=? AND customer_id=?',[url.searchParams.get('breakFixFile'),customer]);if(!rows.length)return fail('Data Extract not found',404);return ok({id:rows[0].id,filename:rows[0].filename,data:JSON.parse(rows[0].data)});}
  if(url.searchParams.has('breakFixList')){if(u.role!=='admin')return fail('Administrator access required',403);if(!customer||!await accessible(u,customer))return fail('Access denied',403);const rows=await query("SELECT id,filename,data,DATE_FORMAT(updated_at, '%Y-%m-%d') AS uploaded_date FROM break_fix_extracts WHERE customer_id=? ORDER BY updated_at DESC,filename",[customer]);return ok({files:rows.map(row=>({id:row.id,filename:row.filename,uploaded_date:row.uploaded_date,months:extractClosedMonths(JSON.parse(row.data))}))});}
  if(customer){ if(!await accessible(u,customer))return fail('Access denied',403); const rows=await query("SELECT id,filename,period,data,created_at,DATE_FORMAT(created_at, '%Y-%m-%d') AS uploaded_date FROM uploads WHERE customer_id=? ORDER BY period,filename",[customer]); const extra=await query('SELECT id,filename,period,data,created_at FROM additional_uploads WHERE customer_id=? ORDER BY period,filename',[customer]); const refs=await query('SELECT data FROM rmpv_reference WHERE id=?',['current']),reference=refs.length?JSON.parse(refs[0].data):[]; const fleet=await query("SELECT filename,data,updated_at,DATE_FORMAT(updated_at, '%Y-%m-%d') AS uploaded_date FROM existing_fleet_files WHERE customer_id=?",[customer]),fleetData=fleet.length?JSON.parse(fleet[0].data):null; const logos=await query('SELECT filename, updated_at FROM customer_logos WHERE customer_id=?',[customer]); const reviewItems=await query('SELECT id,kind,content,period FROM customer_review_items WHERE customer_id=? ORDER BY created_at DESC,id',[customer]); const caseFiles=await query('SELECT data FROM break_fix_extracts WHERE customer_id=?',[customer]),extracts=caseFiles.map(row=>({data:JSON.parse(row.data)})),caseTrend=summarizeCaseTrend(extracts); return ok({customerLogo:logos.length?{filename:logos[0].filename,updatedAt:logos[0].updated_at}:null,reviewItems,caseTrend,failureCases:extractFailureCases(extracts),uploads:combineMonthlyUploads(rows.map(r=>{const data=JSON.parse(r.data),devices=data.devices||[],matched=fleetSkuReferenceMatches(devices,fleetData,reference);return {...r,data:{...data,devices:devices.map((device,i)=>({...device,referenceRmpv:matched[i]?.rmpv??null,fleetSku:matched[i]?.sku||'',fleetSite:matched[i]?.fleetSite||'',fleetBuilding:matched[i]?.fleetBuilding||'',yearsInUse:matched[i]?.yearsInUse||'',pagesTotalLtd:matched[i]?.pagesTotalLtd||'',engineLife:matched[i]?.engineLife??'',referenceProductNumber:matched[i]?.sku||'',referenceMatch:matched[i]?.matchedBy||''}))}}})),additionalUploads:extra.map(r=>({...r,data:JSON.parse(r.data)})),existingFleet:u.role==='admin'&&fleet.length?{filename:fleet[0].filename,data:fleetData,updatedAt:fleet[0].updated_at,uploadedDate:fleet[0].uploaded_date}:null}); }
  const customers= u.role==='admin' ? await query('SELECT * FROM customers ORDER BY name') : await query('SELECT c.* FROM customers c JOIN customer_access a ON c.id=a.customer_id WHERE a.user_id=? ORDER BY c.name',[u.id]);
  const users=u.role==='admin'?await query('SELECT id,email,role FROM users ORDER BY email'):[]; const grants=u.role==='admin'?await query('SELECT user_id,customer_id FROM customer_access'):[];
  const refs=u.role==='admin'?await query("SELECT filename,data,updated_at,DATE_FORMAT(updated_at, '%Y-%m-%d') AS uploaded_date FROM rmpv_reference WHERE id=?",['current']):[];
  return ok({user:u,customers,users,grants,rmpvReference:refs.length?{filename:refs[0].filename,entries:JSON.parse(refs[0].data),updatedAt:refs[0].updated_at,uploadedDate:refs[0].uploaded_date}:null});
 }catch(e){console.error(e);return fail('Server error',500)}
}
export async function POST(req) {
 try {
  if(!sameOrigin(req))return fail('Invalid request origin',403);
  const type=req.headers.get('content-type')||''; let body, file;
  if(type.includes('multipart/form-data')){const form=await req.formData();body=Object.fromEntries(form.entries());file=form.get('file');}else body=await req.json();
  const action=body.action;
  if(action==='admin-password-login') {
   const email=String(body.email||'').trim().toLowerCase(), password=body.password;
   if(!emailValid(email)||typeof password!=='string'||password.length>256)return fail('Invalid email or password.',401);
   const rows=await query("SELECT id FROM users WHERE email=? AND role='admin'",[email]);
   if(rows.length!==1||!process.env.ADMIN_PASSWORD_HASH||email!==(process.env.ADMIN_PASSWORD_EMAIL||'').trim().toLowerCase())return fail('Invalid email or password.',401);
   await query('INSERT INTO admin_login_attempts (user_id,attempts,window_start) VALUES (?,1,NOW()) ON DUPLICATE KEY UPDATE attempts=IF(window_start < DATE_SUB(NOW(), INTERVAL 15 MINUTE),1,attempts+1), window_start=IF(window_start < DATE_SUB(NOW(), INTERVAL 15 MINUTE),NOW(),window_start)',[rows[0].id]);
   const attempts=await query('SELECT attempts FROM admin_login_attempts WHERE user_id=?',[rows[0].id]);
   if(attempts[0].attempts>5)return fail('Too many attempts. Please wait 15 minutes.',429);
   if(!verifyAdminPassword(password,process.env.ADMIN_PASSWORD_HASH))return fail('Invalid email or password.',401);
   await makeSession(rows[0].id); return ok({message:'Signed in'});
  }
  if(action==='request-code') {
   const email=String(body.email||'').trim().toLowerCase(); if(!emailValid(email))return fail('Enter a valid email address.');
   const rows=await query('SELECT id FROM users WHERE email=?',[email]);
   if(rows.length){ const previous=await query('SELECT requested_at FROM otp_codes WHERE email=? AND requested_at>DATE_SUB(NOW(), INTERVAL 60 SECOND)',[email]); if(previous.length)return fail('Please wait one minute before requesting another code.',429);
    const code=String(randomInt(0,1000000)).padStart(6,'0'); await query('INSERT INTO otp_codes (email,code_hash,expires_at,attempts,requested_at) VALUES (?,?,DATE_ADD(NOW(), INTERVAL 10 MINUTE),0,NOW()) ON DUPLICATE KEY UPDATE code_hash=VALUES(code_hash),expires_at=VALUES(expires_at),attempts=0,requested_at=NOW()',[email,otpHash(email,code)]);
    if(process.env.LOCAL_DEV_OTP==='true' && process.env.NODE_ENV!=='production' && process.env.APP_URL==='http://127.0.0.1:3000') return ok({message:`Local test code: ${code}`});
    else { await sendSignInCode(email,code); }
   } return ok({message:'If your email has access, a sign-in code has been sent.'});
  }
  if(action==='verify-code') { const email=String(body.email||'').trim().toLowerCase(),code=String(body.code||''); if(!emailValid(email)||!/^\d{6}$/.test(code))return fail('Invalid email or code.');
   const updated=await query('UPDATE otp_codes SET attempts=attempts+1 WHERE email=? AND expires_at>NOW() AND attempts<5',[email]); if(!updated.affectedRows)return fail('Invalid or expired code.');
   const rows=await query('SELECT code_hash FROM otp_codes WHERE email=? AND expires_at>NOW()',[email]); if(!rows.length||rows[0].code_hash!==otpHash(email,code))return fail('Invalid or expired code.');
   const deleted=await query('DELETE FROM otp_codes WHERE email=? AND code_hash=?',[email,otpHash(email,code)]); if(!deleted.affectedRows)return fail('Code already used.'); const users=await query('SELECT id FROM users WHERE email=?',[email]); if(!users.length)return fail('Access unavailable.',403); await makeSession(users[0].id); return ok({message:'Signed in'});
  }
  const u=await user(); if(!u)return fail('Sign in required',401);
  if(action==='logout'){const token=(await cookies()).get('reviewnow_session')?.value;if(token)await query('DELETE FROM sessions WHERE token_hash=?',[hash(token)]);(await cookies()).delete('reviewnow_session');return ok({message:'Signed out'});}
  if(u.role!=='admin')return fail('Administrator access required',403);
  if(action==='customer-logo-upload'){
   const customer=typeof body.customer==='string'?body.customer:'';if(!customer||!(await query('SELECT id FROM customers WHERE id=?',[customer])).length)return fail('Select a valid customer.',404);
   if(!file||typeof file.arrayBuffer!=='function'||!file.size||file.size>2*1024*1024)return fail('Choose a PNG, JPEG or WebP image no larger than 2 MB.');
   const data=Buffer.from(await file.arrayBuffer()),png=data.length>8&&data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),jpeg=data.length>3&&data[0]===255&&data[1]===216&&data[2]===255,webp=data.length>12&&data.toString('ascii',0,4)==='RIFF'&&data.toString('ascii',8,12)==='WEBP',mime=png?'image/png':jpeg?'image/jpeg':webp?'image/webp':'';if(!mime)return fail('Choose a valid PNG, JPEG or WebP image.');
   await query('INSERT INTO customer_logos (customer_id,filename,mime_type,data) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE filename=VALUES(filename),mime_type=VALUES(mime_type),data=VALUES(data),updated_at=CURRENT_TIMESTAMP',[customer,String(file.name||'logo').slice(0,255),mime,data]);return ok({message:'Customer logo saved.'});
  }
  if(action==='customer-logo-delete'){const customer=typeof body.customer==='string'?body.customer:'';if(!customer)return fail('Select a customer.');const result=await query('DELETE FROM customer_logos WHERE customer_id=?',[customer]);if(!result.affectedRows)return fail('Customer logo not found.',404);return ok({message:'Customer logo removed.'});}
  if(action==='review-item-save'){
   const customer=typeof body.customer==='string'?body.customer:'',id=typeof body.id==='string'?body.id:'',kind=body.kind,content=typeof body.content==='string'?body.content.trim():'',period=typeof body.period==='string'?body.period.trim():'';
   if(!customer||!(await query('SELECT id FROM customers WHERE id=?',[customer])).length)return fail('Select a valid customer.',404);if(!['summary','action'].includes(kind))return fail('Choose a summary or action item.');if(!content||content.length>5000)return fail('Enter an item of at most 5,000 characters.');if(period&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))return fail('Enter a valid month.');
   if(id){const result=await query('UPDATE customer_review_items SET kind=?,content=?,period=? WHERE id=? AND customer_id=?',[kind,content,period||null,id,customer]);if(!result.affectedRows)return fail('Item not found.',404);}else await query('INSERT INTO customer_review_items (id,customer_id,kind,content,period) VALUES (?,?,?,?,?)',[randomUUID(),customer,kind,content,period||null]);return ok({message:'Review item saved.'});
  }
  if(action==='review-item-delete') {const customer=typeof body.customer==='string'?body.customer:'',id=typeof body.id==='string'?body.id:'';if(!customer||!id||!await accessible(u,customer))return fail('Select a valid item.',403);const result=await query('DELETE FROM customer_review_items WHERE id=? AND customer_id=?',[id,customer]);if(!result.affectedRows)return fail('Item not found.',404);return ok({message:'Review item deleted.'});}
  if(action==='create-customer'){const name=String(body.name||'').trim();if(!name||name.length>255)return fail('Enter a customer name.');await query('INSERT INTO customers (id,name) VALUES (?,?)',[randomUUID(),name]);return ok({message:'Customer created'});}
  if(action==='rename-customer'){
   const id=typeof body.customer==='string'?body.customer:'',name=typeof body.name==='string'?body.name.trim():'';
   if(!id)return fail('Select a customer.');if(!name||name.length>255)return fail('Enter a customer name of at most 255 characters.');
   try{const result=await query('UPDATE customers SET name=? WHERE id=?',[name,id]);if(!result.affectedRows)return fail('Customer not found.',404);}catch(e){if(e.code==='ER_DUP_ENTRY')return fail('A customer with that name already exists.');throw e;}
   return ok({message:'Customer name updated.'});
  }
  if(action==='grant'){const email=String(body.email||'').trim().toLowerCase();if(!emailValid(email))return fail('Enter a valid email.');const customer=await query('SELECT id FROM customers WHERE id=?',[body.customer]);if(!customer.length)return fail('Customer not found',404);await query('INSERT IGNORE INTO users (id,email,role) VALUES (?,?,?)',[randomUUID(),email,'viewer']);const target=(await query('SELECT id FROM users WHERE email=?',[email]))[0];await query('INSERT IGNORE INTO customer_access (user_id,customer_id) VALUES (?,?)',[target.id,body.customer]);return ok({message:'Access granted'});}
  if(action==='revoke'){await query('DELETE FROM customer_access WHERE user_id=? AND customer_id=?',[body.user,body.customer]);return ok({message:'Access removed'});}
  if(action==='break-fix-delete') {
    if(typeof body.customer!=='string'||typeof body.fileId!=='string'||!body.customer||!body.fileId)return fail('Select an uploaded Data Extract file.');
    const deleted=await transaction(async tx=>{await tx('SELECT id FROM customers WHERE id=? FOR UPDATE',[body.customer]);return tx('DELETE FROM break_fix_extracts WHERE id=? AND customer_id=?',[body.fileId,body.customer])});
    if(!deleted.affectedRows)return fail('Data Extract file not found for this customer.',404);
    return ok({message:'Data Extract deleted.'});
  }
  if(action==='break-fix-sheets'||action==='break-fix-check'||action==='break-fix-upload') {
    if(!(await query('SELECT id FROM customers WHERE id=?',[body.customer])).length)return fail('Customer not found',404);
    let book;try{book=await readWorkbook(file)}catch(e){return fail(e.message)}
    if(action==='break-fix-sheets')return ok({sheets:book.worksheets.map(sheet=>sheet.name)});
    let data;try{data=parseExistingFleet(book,String(body.sheet||''),Number(body.headerRow))}catch(e){return fail(e.message)}
    if(file.name.length>255)return fail('The filename is too long. Rename it to 255 characters or fewer.');
    const mode=String(body.duplicateMode||'keep');if(!['keep','replace'].includes(mode))return fail('Choose keep or replace for duplicate records.');
    if(action==='break-fix-check'){
      try{const existing=await query('SELECT id,filename,data FROM break_fix_extracts WHERE customer_id=?',[body.customer]),result=planBreakFixImport(data,existing.map(row=>({...row,data:JSON.parse(row.data)})),file.name,mode);return ok({total:result.total,newRows:result.newRows,duplicates:result.duplicates,missing:result.missing,replaced:result.replaced,months:result.months});}catch(e){return fail(e.message)}
    }
    let outcome;try{outcome=await transaction(async tx=>{
      await tx('SELECT id FROM customers WHERE id=? FOR UPDATE',[body.customer]);
      const existing=await tx('SELECT id,filename,data FROM break_fix_extracts WHERE customer_id=? FOR UPDATE',[body.customer]);
      const result=planBreakFixImport(data,existing.map(row=>({...row,data:JSON.parse(row.data)})),file.name,mode);
      for(const changed of result.updatedFiles)await tx('UPDATE break_fix_extracts SET data=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND customer_id=?',[JSON.stringify(changed.data),changed.id,body.customer]);
      if(result.newFile)await tx('INSERT INTO break_fix_extracts (id,customer_id,filename,data) VALUES (?,?,?,?)',[randomUUID(),body.customer,file.name,JSON.stringify(result.newFile)]);
      return {added:result.newRows,replaced:result.replaced,duplicates:result.duplicates,missing:result.missing};
    });}catch(e){return fail(e.message)}
    return ok({message:`Added ${outcome.added} records; replaced ${outcome.replaced} existing records. Found ${outcome.duplicates} duplicate rows; skipped ${outcome.missing} rows without Case ID or SubID.`,...outcome});
  }
  if(action==='existing-fleet-sheets'||action==='existing-fleet-preview'||action==='existing-fleet-check'||action==='existing-fleet-upload') {
    if(!(await query('SELECT id FROM customers WHERE id=?',[body.customer])).length)return fail('Customer not found',404);
    let book;try{book=await readWorkbook(file)}catch(e){return fail(e.message)}
    if(action==='existing-fleet-sheets')return ok({sheets:book.worksheets.map(sheet=>sheet.name)});
    let data;try{data=parseExistingFleet(book,String(body.sheet||''),Number(body.headerRow))}catch(e){return fail(e.message)}
    if(action==='existing-fleet-preview')return ok({columns:data.columns,serialColumn:detectFleetSerialColumn(data)});
    const mode=String(body.duplicateMode||'keep'),parseIndex=value=>typeof value==='string'&&/^\d+$/.test(value)?Number(value):null,incomingSerial=parseIndex(body.serialColumn),existingSerial=parseIndex(body.existingSerialColumn);
    const plan=existing=>{if(existing&&existing.columns?.[existingSerial]!==body.existingSerialName)throw Error('The existing fleet or serial column changed. Refresh it and check duplicates again.');return planFleetImport(data,existing,incomingSerial,existingSerial,mode)};
    if(action==='existing-fleet-check'){try{const rows=await query('SELECT data FROM existing_fleet_files WHERE customer_id=?',[body.customer]),existing=rows.length?JSON.parse(rows[0].data):null,result=plan(existing);return ok({total:result.total,added:result.added,replaced:result.replaced,duplicates:result.duplicates,missing:result.missing});}catch(e){return fail(e.message)}}
    let outcome;try{outcome=await transaction(async tx=>{await tx('SELECT id FROM customers WHERE id=? FOR UPDATE',[body.customer]);const rows=await tx('SELECT data FROM existing_fleet_files WHERE customer_id=? FOR UPDATE',[body.customer]),existing=rows.length?JSON.parse(rows[0].data):null,result=plan(existing);if(result.data)await tx('INSERT INTO existing_fleet_files (customer_id,filename,data) VALUES (?,?,?) ON DUPLICATE KEY UPDATE filename=VALUES(filename),data=VALUES(data),updated_at=CURRENT_TIMESTAMP',[body.customer,file.name.slice(0,255),JSON.stringify(result.data)]);return {added:result.added,replaced:result.replaced,duplicates:result.duplicates,missing:result.missing}})}catch(e){return fail(e.message)}
    return ok({message:`Added ${outcome.added} devices; replaced ${outcome.replaced} existing serial numbers. Found ${outcome.duplicates} duplicate rows; skipped ${outcome.missing} rows without a serial number.`,...outcome});
  }
  if(action==='rmpv-sheets'||action==='rmpv-preview'||action==='rmpv-upload') {
    let book;try{book=await readWorkbook(file)}catch(e){return fail(e.message)}
    if(action==='rmpv-sheets')return ok({sheets:book.worksheets.map(sheet=>sheet.name)});
    if(action==='rmpv-preview'){try{return ok({candidates:preview(book,null,String(body.sheet||''))})}catch(e){return fail(e.message)}}
    let entries;try{entries=parseRmpvReference(book,String(body.sheet||''),Number(body.headerRow),JSON.parse(body.mapping||'{}'))}catch(e){return fail(e.message)}
    await query('INSERT INTO rmpv_reference (id,filename,data) VALUES (?,?,?) ON DUPLICATE KEY UPDATE filename=VALUES(filename),data=VALUES(data),updated_at=CURRENT_TIMESTAMP',['current',file.name.slice(0,255),JSON.stringify(entries)]);
    return ok({message:`Saved ${entries.length} RMPV reference entries.`});
  }
  if(action==='sheets' || action==='preview' || action==='upload' || action==='upload-additional') {
    if(!(await query('SELECT id FROM customers WHERE id=?',[body.customer])).length)return fail('Customer not found',404);
    let book; try { book=await readWorkbook(file); } catch(e) { return fail(e.message); }
    if(action==='sheets') return ok({sheets:book.worksheets.map(sheet=>sheet.name)});
    if(action==='preview') { const saved=await query('SELECT columns_json FROM import_mappings WHERE customer_id=?',[body.customer]); try { return ok({candidates:preview(book,saved.length?JSON.parse(saved[0].columns_json):null,String(body.sheet||''))}); } catch(e) { return fail(e.message); } }
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(body.period||''))return fail('Choose a valid month.');
    if(action==='upload-additional') {
      let data;try{data=parseAdditional(book,String(body.sheet||''),Number(body.headerRow),JSON.parse(body.mapping||'{}'));}catch(e){return fail(e.message)}
      const filename=file.name.slice(0,200);
      await query('INSERT INTO additional_uploads (id,customer_id,filename,period,data) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE data=VALUES(data),created_at=CURRENT_TIMESTAMP',[randomUUID(),body.customer,filename,body.period,JSON.stringify(data)]);
      return ok({message:`Imported ${data.items.length} supplementary items.`});
    }
    let parsed; try { parsed=parse(book,String(body.sheet||''),Number(body.headerRow),JSON.parse(body.mapping||'{}')); } catch(e) { return fail(e.message); }
    await query('INSERT INTO uploads (id,customer_id,filename,period,data) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE filename=VALUES(filename),data=VALUES(data),created_at=CURRENT_TIMESTAMP',[randomUUID(),body.customer,file.name.slice(0,255),body.period,JSON.stringify(parsed.data)]);
    await query('INSERT INTO import_mappings (customer_id,columns_json) VALUES (?,?) ON DUPLICATE KEY UPDATE columns_json=VALUES(columns_json)',[body.customer,JSON.stringify(parsed.names)]);
    return ok({message:'Workbook imported. Files with the same name for this customer and month are replaced; other files are retained.'});
  }
  return fail('Unknown action');
 }catch(e){console.error(e);return fail('Request failed. Check server configuration or duplicate entries.',500)}
}
