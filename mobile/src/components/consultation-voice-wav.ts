const maxRate=16000;
const maxSeconds=119;

/** Collects mono PCM and keeps enough state to downsample across native buffer boundaries. */
export class ConsultationVoiceWav {
  private samples=new Int16Array(maxRate*maxSeconds);
  private offset=0;
  private nextSample=0;
  private length=0;
  private rate=0;
  private sourceRate=0;
  private channels=0;

  get seconds(){
    return this.rate?this.length/this.rate:0;
  }

  append(data:ArrayBuffer,sourceRate:number,channels:number){
    if(!Number.isInteger(sourceRate)||sourceRate<8000||![1,2].includes(channels))throw Error('Unsupported audio format');
    if(this.sourceRate&&(this.sourceRate!==sourceRate||this.channels!==channels))throw Error('Audio format changed');
    this.sourceRate=sourceRate;this.channels=channels;this.rate=Math.min(sourceRate,maxRate);
    if(data.byteLength%(channels*4))throw Error('Incomplete PCM buffer');

    const input=new Float32Array(data);
    const limit=this.rate*maxSeconds;
    const end=this.offset+input.length/channels;
    const step=sourceRate/this.rate;
    while(this.nextSample<end&&this.length<limit){
      const frame=Math.floor(this.nextSample-this.offset)*channels;
      const value=channels===1?input[frame]:(input[frame]+input[frame+1])/2;
      const sample=Math.max(-1,Math.min(1,Number.isFinite(value)?value:0));
      this.samples[this.length++]=Math.round(sample*(sample<0?32768:32767));
      this.nextSample+=step;
    }
    this.offset=end;
    return this.length===limit;
  }

  encode(){
    if(this.seconds<.15)throw Error('Recording too short');
    const bytes=new Uint8Array(44+this.length*2);
    const view=new DataView(bytes.buffer);
    const text=(offset:number,value:string)=>{
      for(let index=0;index<value.length;index++)bytes[offset+index]=value.charCodeAt(index);
    };
    text(0,'RIFF');view.setUint32(4,bytes.length-8,true);text(8,'WAVE');text(12,'fmt ');
    view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
    view.setUint32(24,this.rate,true);view.setUint32(28,this.rate*2,true);
    view.setUint16(32,2,true);view.setUint16(34,16,true);
    text(36,'data');view.setUint32(40,this.length*2,true);
    for(let index=0;index<this.length;index++)view.setInt16(44+index*2,this.samples[index],true);
    return bytes;
  }
}
