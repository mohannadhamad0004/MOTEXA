import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const password='Motexa-License-Demo-2026!';

export async function licenseRequest(origin, path, { token, body, method, status=200 }={}){
  const response=await fetch(origin+'/api/'+path,{
    method:method??(body?'POST':'GET'),signal:AbortSignal.timeout(45_000),
    headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    ...(body?{body:JSON.stringify(body)}:{}),
  });
  const result=await response.json();
  assert.equal(response.status,status,path+' '+(result.message??''));
  return result;
}

export async function seedLicenseDemo(origin, root, images, prefix='license'){
  await mkdir(images,{recursive:true});
  const python=process.env.MOTEXA_ACADEMIC_PYTHON??join(root,'runtime/.private/venv',
    process.platform==='win32'?'Scripts/python.exe':'bin/python');
  const drawing=spawnSync(python,[join(root,'license-demo-images.py'),images],{windowsHide:true,stdio:'inherit'});
  if(drawing.error||drawing.status!==0)throw drawing.error??new Error('Could not make marked test images.');
  const rows=JSON.parse(await readFile(join(images,'cases.json'),'utf8'));
  const api=(path,options)=>licenseRequest(origin,path,options);
  const accounts=[];
  for(const row of rows){
    const email=prefix+'-'+row.key+'@motexa-academic.invalid';
    const phoneNumber='0590000017';
    const registration={email,fullName:row.name,academicTestId:row.id,phoneNumber,city:'Nablus',password,acceptTerms:true};
    const {userId}=await api('auth/mechanic/register',{body:registration,status:201});
    const {accessToken:token}=await api('auth/login',{body:{email,password}});
    await api('mechanics/me',{method:'PUT',token,body:{city:'Nablus',phoneNumber,
      specializations:[row.specialty],yearsOfExperience:5,experienceSummary:'Fictional academic demonstration account.',
      offersOnline:true,offersWorkshop:false,offersOnSite:false}});
    for(const [kind,image] of [['IDENTITY','identity.png'],['CERTIFICATE',row.image]]){
      const base64=(await readFile(join(images,image))).toString('base64');
      await api('mechanics/me/documents',{token,status:201,body:{kind,fileName:'upload.png',mimeType:'image/png',base64}});
    }
    const {profile}=await api('mechanics/me/submit',{token,body:{acceptPrivacy:true}});
    assert.equal(profile.verificationStatus,'PENDING');
    accounts.push({...row,email,target:{userId,submissionVersion:profile.submissionVersion}});
  }
  await writeFile(join(images,'accounts.json'),JSON.stringify(accounts.map(({target,...account})=>account),null,2));
  return accounts;
}
