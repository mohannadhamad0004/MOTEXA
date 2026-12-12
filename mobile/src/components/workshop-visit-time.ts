const timeZone='Asia/Jerusalem';
export function visitTimeLabel(value:string,ar:boolean){
  return new Intl.DateTimeFormat(ar?'ar':'en',{timeZone,weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(value));
}

export function visitOptions(now=Date.now()){
  const hourMs=3600000;
  const firstHour=Math.ceil((now+hourMs)/hourMs)*hourMs;
  const hourFormat=new Intl.DateTimeFormat('en',{timeZone,hour:'numeric',hourCycle:'h23'});
  return Array.from({length:72},(_,i)=>new Date(firstHour+i*hourMs))
    .filter(date=>[9,12,15].includes(Number(hourFormat.format(date))))
    .slice(0,6).map(date=>date.toISOString());
}
