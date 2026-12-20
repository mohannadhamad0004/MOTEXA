import {fileURLToPath} from 'node:url';
import sharp, {type OverlayOptions} from 'sharp';
import type {VehicleAssessment} from './vehicle-assessment.js';

const width=1120, height=1584, margin=82;
const textWidth=width-2*margin;
const fontfile=fileURLToPath(new URL('../../../mobile/assets/fonts/Cairo-Regular.ttf',import.meta.url));
const escape=(value:string)=>value.replace(/[<>&]/g,char=>({'<':'&lt;','>':'&gt;','&':'&amp;'})[char]!);
const stream=(data:Buffer,attributes='')=>Buffer.concat([
  Buffer.from('<< /Length '+data.length+' '+attributes+' >>\nstream\n'),data,Buffer.from('\nendstream'),
]);

const unicodeHex=(text:string)=>'FEFF'+Buffer.from(text,'utf16le').swap16().toString('hex').toUpperCase();
type Page={image:Buffer;content:string[]};
function encodePages(images:Page[]){
  const objects:Buffer[]=[];
  const add=(body:string|Buffer)=>objects.push(Buffer.from(body));
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add('<< /Type /Pages /Count '+images.length+' /Kids ['+images.map((_,index)=>(3+index*3)+' 0 R').join(' ')+'] >>');
  for(const [index,{image,content}] of images.entries()){
    const page=3+index*3;
    add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Report '+(page+1)+
      ' 0 R >> /Font << /TextLayer << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> /Contents '+(page+2)+' 0 R >>');
    add(stream(image,'/Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode'));
    add(stream(Buffer.from('q 595 0 0 842 0 0 cm /Report Do Q\n'+content.join('\n'))));
  }
  const chunks=[Buffer.from('%PDF-1.4\n')];
  const offsets=[0];
  let size=chunks[0].length;
  for(const [index,object] of objects.entries()){
    offsets.push(size);
    const chunk=Buffer.concat([Buffer.from((index+1)+' 0 obj\n'),object,Buffer.from('\nendobj\n')]);
    chunks.push(chunk);
    size+=chunk.length;
  }
  chunks.push(Buffer.from('xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+
    offsets.slice(1).map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('')+
    'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+size+'\n%%EOF\n'));
  return Buffer.concat(chunks);
}

export async function assessmentPdf(report:VehicleAssessment){
  const ar=report.language==='ar';
  const t=(en:string,arabic:string)=>ar?arabic:en;
  const pages:Page[]=[];
  let content:string[]=[];
  let overlays:OverlayOptions[]=[];
  let top=75;
  const render=(text:string,size:number,tone:string,align:'left'|'right'=ar?'right':'left')=>sharp({text:{
    text:'<span foreground="'+tone+'">'+escape(text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/gu,''))+'</span>',font:'Cairo '+size,fontfile,
    width:textWidth,align,wrap:'word-char',rgba:true,
  }}).png().toBuffer({resolveWithObject:true});
  async function finishPage(){
    const footer=await render('MOTEXA INTELLIGENCE  /  '+String(pages.length+1),18,'#765639');
    overlays.push({input:footer.data,top:height-62,left:ar?width-margin-footer.info.width:margin});
    const image=await sharp({create:{width,height,channels:3,background:'#fffaf2'}})
      .composite(overlays).jpeg({quality:91}).toBuffer();
    pages.push({image,content});
    content=[];
    overlays=[];
    top=75;
  }
  async function line(text:string,{size=26,tone='#30231b',gap=14}: {size?:number;tone?:string;gap?:number}={}){
    if(!text.trim())return;
    const firstLetter=text.match(/\p{Letter}/u)?.[0];
    const rtl=firstLetter?/\p{Script=Arabic}/u.test(firstLetter):ar;
    const row=await render(text,size,tone,rtl?'right':'left');
    if(row.info.height>height-170){
      const middle=Math.ceil(text.length/2);
      await line(text.slice(0,middle),{size,tone,gap});
      await line(text.slice(middle),{size,tone,gap});
      return;
    }
    if(top+row.info.height>height-90)await finishPage();
    overlays.push({input:row.data,top,left:rtl?width-margin-row.info.width:margin});
    const baseline=Math.round(842*(1-(top+row.info.height/2)/height));
    content.push('/Span << /ActualText <'+unicodeHex(text)+'> >> BDC BT /TextLayer 12 Tf 3 Tr 1 0 0 1 44 '+baseline+' Tm (.) Tj ET EMC');
    top+=row.info.height+gap;
  }
  const heading=(text:string)=>line(text,{size:31,tone:'#785236',gap:9});
  await heading('MOTEXA INTELLIGENCE');
  await line(report.kind==='EMERGENCY'?t('Emergency assessment','تقييم طوارئ'):
    report.kind==='KNOWLEDGE'?t('Knowledge report','تقرير معرفي'):t('Diagnostic assessment','تقرير تشخيصي'),{size:45});
  const vehicle=report.vehicle;
  if(vehicle)await line([vehicle.make,vehicle.model,vehicle.year].join(' · '));
  await line(t('Revision','الإصدار')+' '+report.revision+' · '+new Intl.DateTimeFormat(report.language,
    {dateStyle:'medium',timeZone:'UTC'}).format(new Date(report.createdAt)),{size:23,tone:'#785236'});
  if(report.safety.warning){
    await heading(t('Safety guidance','إرشادات السلامة'));
    await line(report.safety.warning,{tone:'#8A382A'});
    for(const [index,action] of report.safety.actions.entries())await line((index+1)+'. '+action);
  }
  await heading(t('Summary','الملخص'));
  await line(report.summary);
  for(const section of report.sections){
    const items=section.items.filter(item=>!report.safety.actions.includes(item.text));
    if(!items.length)continue;
    await heading(section.title);
    for(const item of items){
      await line(item.text);
      for(const citation of item.citations??[])await line(citation.publisher+' · '+citation.url,{size:17,tone:'#785236'});
    }
  }
  const modes={ONLINE:t('Online consultation','استشارة عن بُعد'),ON_SITE:t('Mobile mechanic','ميكانيكي متنقل'),
    WORKSHOP:t('Workshop inspection','فحص في ورشة'),PARTS:t('Spare parts','قطع الغيار'),
    TOWING:t('Roadside assistance / towing','مساعدة على الطريق / سحب'),EMERGENCY:t('Local emergency services','الطوارئ المحلية')};
  const statuses={REQUIRED:t('Required','مطلوبة'),RECOMMENDED:t('Recommended','موصى بها'),
    CONDITIONAL:t('Conditional','مشروطة'),INSUFFICIENT_EVIDENCE:t('Insufficient evidence','أدلة غير كافية')};
  const services=report.services?.some(service=>service.status!=='INSUFFICIENT_EVIDENCE')?report.services:[];
  if(services.length)await heading(t('Recommended MOTEXA Services','خدمات موتكسا الموصى بها'));
  for(const service of services)await line(modes[service.mode]+' · '+statuses[service.status]+'\n'+service.reason);
  if(report.kind!=='KNOWLEDGE')await line(t('Remote assessment cannot confirm a fault.','التقييم عن بُعد لا يؤكد وجود عطل.'),{size:22,tone:'#785236'});
  await finishPage();
  return encodePages(pages);
}

