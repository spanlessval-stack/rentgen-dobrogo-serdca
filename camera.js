'use strict';
const $=id=>document.getElementById(id);
const app=$('app'), feed=$('feed'), primary=$('primary'), secondary=$('secondary'), guide=$('guide');
const deeds=[
 ['smile','Улыбнись\nдругу'],
 ['talk','Скажи\n«Спасибо!»'],
 ['pencil','Поделись\nкарандашом'],
 ['hand','Помаши\nдругу'],
 ['pair','Позови\nв игру'],
 ['kind','Нарисуй\nсердечко'],
 ['talk','Похвали\nдруга'],
 ['talk','Скажи\n«Привет!»'],
 ['talk','Скажи\n«Ты молодец!»'],
 ['hand','Предложи\nпомощь'],
 ['pair','Предложи\nобняться'],
 ['kind','Подари\nрисунок'],
 ['talk','Спроси\n«Как дела?»'],
 ['hand','Предложи\nдать пять'],
 ['pencil','Помоги\nрисовать'],
 ['pair','Позови\nгулять'],
 ['talk','Пожелай\nудачи'],
 ['hand','Помоги\nубрать стол'],
 ['talk','Скажи\n«Я рядом»'],
 ['kind','Покажи\nсердечко']
];
let deck=[],last=-1;
function choose(){
 if(!deck.length){
  deck=deeds.map((_,i)=>i);
  for(let i=deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}
  if(deck[deck.length-1]===last) [deck[0],deck[deck.length-1]]=[deck[deck.length-1],deck[0]];
 }
 last=deck.pop();
 return deeds[last];
}
let photoURL=null,stream=null,facing='environment',request=0,mode='home',timeout=0,watch=0,muted=false,audio;
function icon(el,name){el.querySelector('use').setAttribute('href','#'+name)}
function button(el,name,label){icon(el,name);el.querySelector('span').textContent=label}
function audioReady(){
 if(muted)return;
 try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;audio??=new Audio();if(audio.state==='suspended')audio.resume().catch(()=>{})}catch{}
}
function note(freq,after,duration,volume=.05){
 if(!audio||muted||audio.state!=='running')return;
 const t=audio.currentTime+after,o=audio.createOscillator(),g=audio.createGain();
 o.type='sine';o.frequency.value=freq;g.gain.setValueAtTime(.0001,t);
 g.gain.exponentialRampToValueAtTime(volume,t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+duration);
 o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+duration+.01);
}
function ui(next,hint,first,second){
 mode=next;app.dataset.state=mode;app.classList.toggle('live',!!stream||!!photoURL);app.classList.toggle('photo',!!photoURL);
 $('hint').textContent=hint;
 $('flipBtn').hidden=!stream||!['aim','result'].includes(mode);
 button(primary,...first);button(secondary,...second);
 primary.disabled=['scan','loading'].includes(mode);
}
function resetTimers(){clearTimeout(timeout);clearInterval(watch);$('fill').style.transform='scaleX(0)'}
function disconnect(){
 if(photoURL){
  URL.revokeObjectURL(photoURL);photoURL=null;
  $('still').hidden=true;$('still').removeAttribute('src');$('still').style.transform='';
 }
 const old=stream;stream=null;
 if(old)for(const track of old.getTracks()){track.onended=null;track.stop()}
 feed.srcObject=null;feed.style.transform='';
}
function home(){
 ++request;resetTimers();disconnect();
 ui('home','Наведите камеру на грудь человека',['camera','Включить камеру'],['play','Демо']);
}
function explain(problem=''){
 $('heading').textContent=problem?'Камера недоступна':'Как играть';
 $('problem').hidden=!problem;$('rules').hidden=!!problem;
 $('problem').textContent=problem;
 if(!guide.open)guide.showModal();
}
async function start(side='environment'){
 resetTimers();disconnect();
 const current=++request;
 ui('loading','Разрешите браузеру доступ к камере',['busy','Включаю…'],['stop','Отмена']);
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw {name:'Unavailable'};
  const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:side},width:{ideal:1280},height:{ideal:960}},audio:false});
  if(request!==current){s.getTracks().forEach(t=>t.stop());return}
  stream=s;
  const track=s.getVideoTracks()[0];
  facing=track.getSettings?.().facingMode||side;
  track.onended=()=>{if(current===request){home();explain('Камера отключилась. Включите её ещё раз или попробуйте демо.')}};
  feed.srcObject=s;feed.muted=true;feed.style.transform=facing==='user'?'scaleX(-1)':'';
  await feed.play();
  if(current!==request)return;
  aim();
 }catch(e){
  if(current!==request)return;
  home();
  const reason={
   NotAllowedError:'Откройте страницу в Safari или Chrome и разрешите доступ к камере в настройках сайта. Можно также выбрать «Демо».',
   NotFoundError:'Браузер не нашёл камеру. Попробуйте другое устройство или нажмите «Демо».',
   NotReadableError:'Закройте другие приложения, которые используют камеру, и попробуйте ещё раз.',
   Unavailable:'Откройте игру по защищённой ссылке в Safari или Chrome. В окне предпросмотра камера может быть недоступна. Здесь можно выбрать «Демо».'
  };
  explain(reason[e.name]||'Попробуйте ещё раз в браузере телефона или выберите «Демо».');
 }
}
function aim(){
 resetTimers();ui('aim',photoURL?'Подвиньте фото пальцем и совместите плечи с контуром':'Совместите плечи с контуром и замрите',['scanner','Сканировать'],['stop','Выйти']);
 if(!stream)return;
 // Sample only a tiny luminance grid in memory to tell when the phone is steady.
 const canvas=document.createElement('canvas');canvas.width=32;canvas.height=24;
 let ctx;
 try{ctx=canvas.getContext('2d',{willReadFrequently:true})}catch{}
 if(!ctx)return;
 let prev=null,steady=0,until=performance.now()+900;
 watch=setInterval(()=>{
  if(guide.open||document.hidden||feed.readyState<2||performance.now()<until){
   prev=null;steady=0;$('fill').style.transform='scaleX(0)';return;
  }
  let px;
  try{ctx.drawImage(feed,0,0,32,24);px=ctx.getImageData(0,0,32,24).data}
  catch{clearInterval(watch);return}
  const cur=new Uint8Array(768);
  let diff=0,bright=0,lo=255,hi=0;
  for(let i=0;i<cur.length;i++){
   const k=i*4,value=cur[i]=(px[k]+px[k+1]*2+px[k+2])>>2;
   bright+=value;lo=Math.min(lo,value);hi=Math.max(hi,value);
   if(prev)diff+=Math.abs(value-prev[i]);
  }
  const ok=prev&&diff/cur.length<7&&bright/cur.length>12&&hi-lo>28;
  prev=cur;
  steady=ok?steady+1:0;
  $('fill').style.transform='scaleX('+steady/16+')';
  if(steady>=16)scan();
 },125);
}
function scan(){
 resetTimers();ui('scan','Сканируем сердце…',['busy','Сканирование'],['stop','Отмена']);
 note(440,0,.4);note(554,.6,.4);note(659,1.2,.4);
 timeout=setTimeout(()=>{
  const [glyph,task]=choose();
  icon($('deed'),glyph);$('caption').textContent=task;
  const hint=last===10||last===13?'Сначала спроси, хочет ли этого друг':last===19?'Сложи пальцы в форме сердца':'';
  ui('result',hint||'Доброе дело найдено!',['again',photoURL?'Новое фото':'Ещё раз'],['stop','Выйти']);

  note(659,0,.62);note(830,.13,.62);note(988,.26,.7);note(1318,.4,.85,.035);
 },2220);
}
primary.onclick=()=>{
 audioReady();
 if(mode==='home')start();
 else if(mode==='aim')scan();
 else if(mode==='result')stream?aim():photoURL?$('capture').click():scan();
};
secondary.onclick=()=>{if(mode==='home'){audioReady();scan()}else home()};
$('scope').onclick=()=>{if(mode==='aim'&&!photoURL){audioReady();scan()}};
$('flipBtn').onclick=()=>start(facing==='user'?'environment':'user');
$('sound').onclick=()=>{
 muted=!muted;
 const el=$('sound');icon(el,muted?'mute':'audio');
 el.title=muted?'Включить звук':'Выключить звук';el.setAttribute('aria-label',el.title);
 if(muted&&audio)audio.suspend().catch(()=>{});
 else{audioReady();note(740,0,.3)}
};
$('info').onclick=()=>explain();
$('photoBtn').onclick=()=>{guide.close();$('capture').click()};
let dx=0,dy=0,drag=null;
$('capture').onchange=async e=>{
 const file=e.target.files?.[0];if(!file)return;
 e.target.value='';home();
 const img=$('still'),current=request;
 photoURL=URL.createObjectURL(file);img.src=photoURL;
 try{await img.decode()}catch{if(request===current){home();explain('Не получилось открыть фото. Попробуйте снимок в формате JPEG.')}return}
 if(request!==current)return;
 dx=0;dy=0;drag=null;img.hidden=false;aim();
};
$('stage').onpointerdown=e=>{
 if(!photoURL||mode!=='aim')return;
 drag={x:e.clientX-dx,y:e.clientY-dy};$('stage').setPointerCapture(e.pointerId);
};
$('stage').onpointermove=e=>{
 if(!drag||mode!=='aim'||!photoURL)return;
 const x=innerWidth*.45,y=innerHeight*.45;
 dx=Math.max(-x,Math.min(x,e.clientX-drag.x));dy=Math.max(-y,Math.min(y,e.clientY-drag.y));
 $('still').style.transform='translate('+dx+'px,'+dy+'px)';
};
$('stage').onlostpointercapture=()=>{drag=null};
$('ok').onclick=()=>guide.close();
guide.onclick=e=>{if(e.target===guide)guide.close()};
window.addEventListener('pagehide',home);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(stream||mode==='loading'))home()});
