import {execFile} from 'node:child_process';
import {mkdtemp,writeFile,unlink,rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {promisify} from 'node:util';
import {prepareVehiclePhoto} from './vehicle-photo.js';
import {fail} from './mechanic-policy.js';

const exec=promisify(execFile);
const videoLimit=60;
const audioLimit=120;
const encodedLimit=7_000_000;
const formats:Record<string,string[]>={
  'audio/wav':['wav'],'audio/mpeg':['mp3'],'audio/aac':['aac'],'audio/ogg':['ogg'],
  'audio/webm':['webm'],'video/webm':['webm'],'audio/mp4':['mp4'],'video/mp4':['mp4'],
  'video/quicktime':['mov'],'audio/x-m4a':['m4a','mp4'],
};

type Probe={format?:{format_name?:string;duration?:string};streams?:{codec_type:string;duration?:string;codec_name?:string}[]};

function pcmDuration(bytes:Buffer){
  if(bytes.length<44||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WAVE'
    ||bytes.readUInt32LE(4)+8!==bytes.length)return null;
  let rate=0,align=0,dataLength=0;
  for(let position=12;position+8<=bytes.length;){
    const tag=bytes.toString('ascii',position,position+4),length=bytes.readUInt32LE(position+4),start=position+8;
    const next=start+length+(length%2);
    if(next>bytes.length)return null;
    if(tag==='fmt '){
      if(rate||length<16||bytes.readUInt16LE(start)!==1||bytes.readUInt16LE(start+14)!==16)return null;
      const channels=bytes.readUInt16LE(start+2);
      rate=bytes.readUInt32LE(start+4);align=bytes.readUInt16LE(start+12);
      if(![1,2].includes(channels)||rate<8000||rate>48000||align!==channels*2||bytes.readUInt32LE(start+8)!==rate*align)return null;
    }else if(tag==='data'){
      if(dataLength||!rate||!length||length%align)return null;
      dataLength=length;
    }
    position=next;
    if(position<bytes.length&&position+8>bytes.length)return null;
  }
  return dataLength?dataLength/(rate*align):null;
}

export async function prepareConsultationMedia(mime:unknown,encoded:unknown) {
  if(typeof mime!=='string'||typeof encoded!=='string'||!encoded.length||encoded.length>encodedLimit
    ||encoded.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))fail(400,'Choose a supported attachment under 5 MB.');
  if(['image/jpeg','image/png','image/webp'].includes(mime)){
    const photo=await prepareVehiclePhoto(encoded);
    if(!photo)fail(400,'Choose an image.');
    return {bytes:photo.bytes,mime:'image/jpeg',size:photo.bytes.length,duration:null};
  }
  const bytes=Buffer.from(encoded,'base64');
  if(bytes.length>5*1024*1024)fail(400,'Choose an attachment under 5 MB.');
  if(mime==='application/pdf'){
    if(!/^%PDF-(?:1\.[0-7]|2\.0)(?:\r|\n)/.test(bytes.toString('latin1',0,12))||
      !/%%EOF[\x00\t\n\f\r ]*$/.test(bytes.subarray(-1024).toString('latin1')))
      fail(400,'Choose a valid PDF document.');
    return {bytes,mime,size:bytes.length,duration:null};
  }
  if(!Object.hasOwn(formats,mime))fail(400,'This attachment format is unsupported.');
  const binary=process.env.MOTEXA_FFPROBE_PATH;
  if(mime==='audio/wav'){
    const duration=pcmDuration(bytes);
    if(duration){
      if(duration>audioLimit)fail(400,'Choose a recording of 120 seconds or less.');
      return {bytes,mime,size:bytes.length,duration};
    }
    if(!binary)fail(400,'Choose a valid 16-bit PCM WAV recording.');
  }
  if(!binary)fail(503,'Audio and video uploads are unavailable until media validation is configured.');
  const directory=await mkdtemp(join(tmpdir(),'motexa-consultation-'));
  const file=join(directory,'upload');
  try {
    await writeFile(file,bytes,{flag:'wx',mode:0o600});
    const args=['-v','error','-protocol_whitelist','file','-format_whitelist','mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,ogg,wav,mp3,aac'];
    const {stdout}=await exec(binary,[...args,'-show_entries','format=format_name,duration:stream=codec_type,codec_name,duration','-of','json',file],
      {timeout:5000,maxBuffer:256_000,windowsHide:true});
    const probe=JSON.parse(stdout) as Probe;
    const actual=probe.format?.format_name?.split(',')??[];
    const streams=probe.streams??[];
    const codecs=new Set(['h264','vp8','vp9','av1','hevc','aac','opus','vorbis','mp3','pcm_s16le','pcm_s24le']);
    const video=mime.startsWith('video/');
    if(!formats[mime].some(f=>actual.includes(f))||!streams.some(s=>s.codec_type===(video?'video':'audio'))
      ||streams.length>2||streams.some(s=>!['video','audio'].includes(s.codec_type)||(!video&&s.codec_type==='video')||!codecs.has(s.codec_name??'')))
      fail(400,'This file does not match its declared media type.');
    let duration=Math.max(0,...[Number(probe.format?.duration),...streams.map(s=>Number(s.duration))].filter(Number.isFinite));
    const limit=video?videoLimit:audioLimit;
    if(!duration){
      const packet=await exec(binary,[...args,'-read_intervals','%+'+(limit+2),'-show_entries','packet=pts_time,duration_time','-of','csv=p=0',file],
        {timeout:5000,maxBuffer:512_000,windowsHide:true});
      for(const line of packet.stdout.split(/\r?\n/)){
        const [start,length]=line.split(',').map(Number);
        if(Number.isFinite(start))duration=Math.max(duration,start+(Number.isFinite(length)?length:0));
      }
    }
    if(duration<=0||duration>limit)fail(400,video?'Choose a video of 60 seconds or less.':'Choose a recording of 120 seconds or less.');
    return {bytes,mime,size:bytes.length,duration};
  } catch(error){
    if(error instanceof Error&&error.name==='MechanicError')throw error;
    if((error as {status?:number})?.status===400)throw error;
    if((error as {code?:string})?.code==='ENOENT')fail(503,'The media validator is unavailable.');
    fail(400,'This media file could not be validated.');
  } finally {
    await unlink(file).catch(()=>undefined);
    await rmdir(directory);
  }
}
