// Portable studio projects keep v1/v2 decoding in the original engine.
function layer(s,i){return {gain:80,pan:0,mute:false,solo:false,...s.layers?.[i]}}
function enabled(s,i){
 const l=layer(s,i)
 return l.gain>0&&!l.mute&&(!s.layers?.some(x=>x.solo)||l.solo)
}
function color(i){return colors[i]||'hsl('+(i*137.508%360)+' 65% 41%)'}
function pack(s){
 const {strokes,sounds,layers=[],...rest}=s
 const lines=strokes.map(([v,p])=>[v,btoa(p.map(([x,y])=>String.fromCharCode(x,y)).join(''))])
 const config=encode({...rest,sounds:[0,1,2],strokes:[]})
 return 'v3.'+btoa(JSON.stringify([config,sounds,layers,lines,extras(s)])).replaceAll('/','_').replaceAll('+','-').replaceAll('=','')
}
function extras(s){return {tuning:s.tuning,fx:s.fx}}
function requireValue(condition){
 if(!condition)throw Error('Invalid project settings')
}
function between(x,min,max){return Number.isInteger(x)&&x>=min&&x<=max}
function validateLayer(l){
 requireValue(l&&between(l.gain,0,100)&&between(l.pan,-100,100)&&typeof l.mute==='boolean'&&typeof l.solo==='boolean')
 if(l.clock){
  const {num,den,beats,div}=l.clock
  requireValue(between(num,1,64)&&between(den,1,32)&&between(beats,1,Math.min(64,16*den))&&between(div,1,12))
 }
 return {glide:l.glide===true,clock:l.clock?{num:l.clock.num,den:l.clock.den,beats:l.clock.beats,div:l.clock.div}:undefined,gain:l.gain,pan:l.pan,mute:l.mute,solo:l.solo}
}
function unpack(code){
 if(!code.startsWith('v3.'))return decode(code)
 requireValue(code.length<=4000000)
 const [base,sounds,layers,lines,more]=JSON.parse(atob(code.slice(3).replaceAll('_','/').replaceAll('-','+')))
 const s=decode(base)
 requireValue(Array.isArray(sounds)&&sounds.length>=3&&sounds.every(i=>between(i,0,patches.length-1)))
 requireValue(Array.isArray(layers)&&layers.length<=sounds.length&&Array.isArray(lines))
 s.sounds=sounds
 s.layers=layers.map(validateLayer)
 s.strokes=lines.map(([v,line])=>{
  requireValue(between(v,0,sounds.length-1)&&typeof line==='string')
  const bytes=atob(line),points=[]
  requireValue(bytes.length>0&&bytes.length%2===0)
  for(let i=0;i<bytes.length;i+=2){
   requireValue(bytes.charCodeAt(i+1)<128)
   points.push([bytes.charCodeAt(i),bytes.charCodeAt(i+1)])
  }
  return [v,points]
 })
 restoreExtras(s,more)
 return s
}
function restoreExtras(s,more){if(more.fx){requireValue(Array.isArray(more.fx)&&more.fx.length===4&&more.fx.every(v=>between(v,0,100)));s.fx=more.fx}if(more.tuning)s.tuning=validateTuning(more.tuning)}
function localState(s,i){return {...s,glide:layer(s,i).glide,...layer(s,i).clock,strokes:s.strokes.filter(([v])=>v===i)}}
function gcd(a,b){while(b)[a,b]=[b,a%b];return a}
function cycle(s){
 let top=1,bottom=0
 for(const i of new Set(s.strokes.map(x=>x[0]))){
  const {beats,den}=layer(s,i).clock||s,d=gcd(beats,den)
  top=top/gcd(top,beats/d)*(beats/d)
  bottom=gcd(bottom,den/d)
  if(top/bottom>16)return seconds(s)
 }
 return bottom?top/bottom*240/s.bpm:seconds(s)
}
function phaseAt(s,i,t){return t/seconds(layer(s,i).clock?{...s,...s.layers[i].clock}:s)%1}
function clipped(s){return s.layers?.some(l=>l.clock&&Math.abs(cycle(s)/seconds({...s,...l.clock})%1-.5)<.499999)}
function voiceAudio(s,rate){return s.glide?glideAudio(s,rate):render(s,rate)}
function mix(s,rate=44100){
 const n=Math.round(cycle(s)*rate)
 const left=new Float32Array(n),right=new Float32Array(n)
 for(const i of new Set(s.strokes.map(x=>x[0]))){
  if(!enabled(s,i))continue
  const l=layer(s,i),a=voiceAudio(localState(s,i),rate)
  const angle=(l.pan+100)*Math.PI/400
  const gl=l.gain/100*Math.cos(angle),gr=l.gain/100*Math.sin(angle)
  for(let k=0;k<n;k++){
   const sample=a[k%a.length]
   left[k]+=sample*gl;right[k]+=sample*gr
  }
 }
 return master(s,[left,right],rate)
}
function master(s,channels,rate){
 if(s.fx)channels.forEach((ch,i)=>effects(ch,s.fx,rate,i))
 let peak=1
 for(const ch of channels)for(const x of ch)peak=Math.max(peak,Math.abs(x))
 if(peak>1)for(const ch of channels)for(let i=0;i<ch.length;i++)ch[i]/=peak
 return channels
}
function stereoWav([left,right]){
 const data=new Float32Array(2*left.length)
 for(let i=0;i<left.length;i++){data[2*i]=left[i];data[2*i+1]=right[i]}
 const bytes=wav(data)
 bytes[22]=2;bytes[32]=4
 new DataView(bytes.buffer).setUint32(28,44100*4,true)
 return bytes
}

function scalaLines(text){return text.split(/\r?\n/).map(x=>x.split('!')[0].trim()).filter(Boolean)}
function readScala(scl,kbm=''){
 const [,count,...entries]=scalaLines(scl)
 requireValue(between(+count,1,1024)&&entries.length===+count)
 const steps=entries.map(line=>{
  const x=line.split(/\s/)[0]
  requireValue(/^([+\-]?\d*\.\d*|\d+(\/\d+)?)$/.test(x))
  const [a,b=1]=x.split('/')
  return x.includes('.')?Number(x)/100:12*Math.log2(a/b)
 })
 const tuning={steps}
 if(kbm){
  const [size,lo,hi,mid,ref,hz,period,...keys]=scalaLines(kbm).map(x=>x.split(/\s/)[0])
  requireValue(between(+size,0,256)&&keys.length===+size)
  tuning.map=[+lo,+hi,+mid,+ref,+hz,+period,keys.map(k=>k.toLowerCase()==='x'?null:+k)]
 }
 return validateTuning(tuning)
}
function validateTuning({steps,map}){
 requireValue(Array.isArray(steps)&&between(steps.length,1,1024)&&steps.every(x=>Number.isFinite(x)&&Math.abs(x)<256)&&steps.at(-1)>0)
 if(map){
  const [lo,hi,mid,ref,hz,period,keys]=map
  requireValue([lo,hi,mid,ref].every(x=>between(x,0,127))&&hi>=lo&&Number.isFinite(hz)&&hz>0&&hz<25000&&between(period,0,4096)&&Array.isArray(keys)&&keys.length<=256&&keys.every(x=>x===null||between(x,-4096,4096)))
  requireValue(keyDegree(ref,map)!==null)
 }
 return {steps,map}
}
function keyDegree(key,[,,mid,,,period,keys]){
 const offset=key-mid
 if(!keys.length)return offset
 const index=((offset%keys.length)+keys.length)%keys.length
 return keys[index]===null?null:keys[index]+period*Math.floor(offset/keys.length)
}
function interval(steps,d){
 const octave=Math.floor(d/steps.length),index=d-octave*steps.length
 return octave*steps.at(-1)+(index?steps[index-1]:0)
}
function tunedNote(s,position){
 const {steps,map}=s.tuning
 if(!map)return 48+s.root+interval(steps,Math.round(position*s.octaves*steps.length))
 const key=48+s.root+Math.round(position*s.octaves*12),d=keyDegree(key,map)
 if(d===null||key<map[0]||key>map[1])return null
 return 69+12*Math.log2(map[4]/440)+interval(steps,d)-interval(steps,keyDegree(map[3],map))
}

// Each stroke supplies a continuous pitch contour from left to right.
function contours(s){
 return s.strokes.map(([v,points])=>{
  const knots=new Map(points)
  const line=[...knots].sort((a,b)=>a[0]-b[0])
  const from=line[0][0]/256,to=Math.min(1,Math.max((line.at(-1)[0]+1)/256,from+1/(s.beats*(s.div||4))))
  const pitch=x=>{
   let lo=0,hi=line.length-1
   while(hi-lo>1){
    const m=(lo+hi)>>1
    if(line[m][0]<=x*256)lo=m;else hi=m
   }
   const [a,b]=line[lo],[c,d]=line[hi]
   const y=a===c?b:b+(d-b)*Math.max(0,Math.min(1,(x*256-a)/(c-a)))
   return 48+s.root+12*s.octaves*(1-y/127)
  }
  return {v,from,to,pitch}
 })
}
function glideAudio(s,rate){
 const len=Math.round(seconds(s)*rate),out=new Float32Array(len)
 for(const {v,from,to,pitch} of contours(s)){
  const [,,attack,,amps,index=0,ratio=0,detune=0,shift=0]=patches[s.sounds[v]]
  let phase=0
  const a=Math.round(from*len),b=Math.round(to*len)
  for(let i=a;i<b;i++){
   const hz=440*2**((pitch(i/len)+shift-69)/12)
   phase+=2*Math.PI*hz/rate
   let y=amps[0]*Math.sin(phase+index*Math.sin(phase*ratio))+detune*Math.sin(1.004*phase)
   for(let h=1;h<amps.length&&(h+1)*hz<rate*.48;h++)y+=amps[h]*Math.sin((h+1)*phase)
   out[i]+=y*Math.min(1,(i-a)/Math.min(rate*attack/1000,(b-a)/3),(b-i)/(.01*rate))*.55
  }
 }
 return out
}

function performanceNotes(s){
 const total=cycle(s),notes=[]
 for(const i of new Set(s.strokes.map(x=>x[0]))){
  if(!enabled(s,i))continue
  const sub=localState(s,i),len=seconds(sub),unit=len/(sub.beats*(sub.div||4))
  const shift=patches[s.sounds[i]][8]||0
  const list=sub.glide?contours(sub).map(c=>({at:c.from*len,end:c.to*len,pitch:t=>c.pitch(t/len)+shift,slide:true})):
   score(sub).map(e=>({at:e.t*unit,end:(e.t+.9)*unit,pitch:()=>e.note+shift}))
  for(let k=0;k*len<total-1e-7;k++)for(const event of list){
   const off=k*len,at=off+event.at
   if(at>=total-1e-7)continue
   notes.push({i,at,end:Math.min(total,off+event.end),slide:event.slide,pitch:t=>event.pitch(t-off)})
   if(notes.length>100000)throw Error('Too many MIDI events. Shorten the cycle.')
  }
 }
 return notes.sort((a,b)=>a.at-b.at)
}
function midiPlan(s,mpe=false,file=false){
 const plan=[],channels=Array.from({length:16},(_,i)=>i).filter(i=>mpe?i!==0:i!==9)
 const free=channels.map(()=>0),range=mpe?48:2
 const emit=(at,...bytes)=>plan.push({at,bytes})
 const rpn=(ch,param,v)=>{
  for(const [a,b] of [[101,0],[100,param],[6,v],[38,0],[101,127],[100,127]])emit(0,176+ch,a,b)
 }
 if(mpe)rpn(0,6,15)
 const initialized=new Set()
 for(const event of performanceNotes(s)){
  const {at,end,i,pitch,slide}=event,l=layer(s,i)
  const idx=free.findIndex(t=>t<=at+1e-8)
  if(idx<0)throw Error('MIDI exceeds 15 concurrent notes. Solo fewer layers.')
  free[idx]=end
  const ch=channels[idx]
  if(!initialized.has(ch)){rpn(ch,0,range);initialized.add(ch)}
  if(file)emit(at,192+ch,patches[s.sounds[i]][1])
  emit(at,176+ch,10,Math.round((l.pan+100)*127/200))
  let key
  const vel=Math.max(1,Math.round(110*l.gain/100))
  for(let t=at;t<end;t+=1/100){
   const n=Math.max(0,Math.min(127,pitch(t)))
   const change=key===undefined||Math.abs(n-key)>=range
   if(change){
    if(key!==undefined)emit(t,128+ch,key,0)
    key=Math.round(n)
   }
   const bend=Math.max(0,Math.min(16383,8192+Math.round((n-key)*8192/range)))
   emit(t,224+ch,bend&127,bend>>7)
   if(change)emit(t,144+ch,key,vel)
   if(!slide)break
  }
  emit(end,128+ch,key,0)
  emit(end,224+ch,0,64)
 }
 return plan.sort((a,b)=>a.at-b.at)
}
function studioMidi(s){
 const p=Math.round(Math.log2(s.den)),us=Math.round(60000000/s.bpm*2**p/s.den)
 const track=[0,255,81,3,us>>16,us>>8,us,0,255,88,4,s.num,p,24,8]
 let last=0
 function append(at,bytes){
  const ticks=Math.max(last,Math.round(at*480e6/us)),delta=[(ticks-last)&127]
  for(let v=(ticks-last)>>7;v;v>>=7)delta.unshift(128|(v&127))
  track.push(...delta,...bytes);last=ticks
 }
 for(const event of midiPlan(s,false,true))append(event.at,event.bytes)
 append(cycle(s),[255,47,0])
 const n=track.length,out=new Uint8Array(22+n)
 out.set([77,84,104,100,0,0,0,6,0,0,0,1,1,224,77,84,114,107,n>>24,n>>16,n>>8,n])
 out.set(track,22);return out
}
function effects(ch,fx,rate,side){
 const n=ch.length
 fx.forEach((v,k)=>{
  if(!v)return
  const dry=ch.slice(),wet=v/100
  if(k<2){
   // Circular convolution with a sparse room response or four echoes.
   const taps=k?4:72
   for(let i=0;i<n;i++)ch[i]*=1-wet*.5
   for(let j=1;j<=taps;j++){
    const delay=Math.round(rate*(k?.32*j:.012+.001*side+.95*(j/taps)**2))%n
    const amp=wet*(k?.58**j:Math.sin(j*23+side)*.25*Math.exp(-3*j/taps))
    for(let i=0;i<n;i++)ch[i]+=dry[(i+n-delay)%n]*amp
   }
  }else if(k===2){
   const hop=Math.round(.046*rate)
   for(let i=0;i<n;i++)ch[i]*=1-wet
   for(let a=0;a<n;a+=hop){
    const offset=Math.floor((.5+.49*Math.sin(a*17))*n)
    for(let j=0;j<2*hop;j++)ch[(a+j)%n]+=dry[(offset+j)%n]*wet*Math.sin(Math.PI*j/(2*hop))**2
   }
  }else{
   let peak=0
   for(let i=0;i<n;i++)if(Math.abs(dry[i])>Math.abs(dry[peak]))peak=i
   const bins=[]
   for(let b=1;b<160;b++){
    let re=0,im=0
    for(let j=0;j<2048;j++){
     const a=2*Math.PI*j/2048,x=dry[(peak+n+j-1024)%n]*(1-Math.cos(a))
     re+=x*Math.cos(a*b);im+=x*Math.sin(a*b)
    }
    bins.push([Math.hypot(re,im)/2048,Math.round(b*n/2048)*2*Math.PI/n,Math.atan2(im,re)])
   }
   const loud=bins.sort((a,b)=>b[0]-a[0]).slice(0,12)
   for(let i=0;i<n;i++){
    let y=0
    for(const [a,w,p] of loud)y+=a*Math.cos(w*i-p)
    ch[i]=dry[i]*(1-wet)+wet*y
   }
  }
 })
}

function counter(s,i,method,steps,delay){
 const sub=localState(s,i),id=s.sounds.length,mode=scales[s.scale]||parseTuning(s.custom)
 const count=mode.length*s.octaves,voice=layer(s,i)
 if(!sub.strokes.length)throw Error('Draw on this layer first.')
 const out=[]
 const shift=Math.round(delay*256/sub.beats)
 const yFor=d=>Math.round(127*(1-Math.min(count,Math.max(0,d))/count))
 const degree=y=>Math.round((127-y)*count/127)
 if(['First species','Tintinnabuli'].includes(method)){
  if(s.tuning||mode.length!==7||voice.glide)throw Error('Choose a seven-note scale and switch Glide off.')
  const melody=[...new Map(score(sub).map(e=>[e.t,e.note])).entries()]
  const pitches=Array.from({length:count+1},(_,d)=>48+s.root+mode[d%7]+12*Math.floor(d/7))
  let paths=[{cost:0,line:[]}]
  for(const [j,[t,n]] of melody.entries()){
   const candidates=[]
   pitches.forEach((p,d)=>{
    const gap=Math.abs(p-n),perfect=[0,7].includes(gap%12)
    if(method==='Tintinnabuli'){
     if([0,2,4].includes(d%7)&&p!==n)candidates.push({cost:gap,line:[d]})
     return
    }
    if(gap>16||(!j||j===melody.length-1?!perfect:![3,4,7,8,9,12].includes(gap)))return
    let best
    for(const path of paths){
     const before=pitches[path.line.at(-1)],prev=melody[j-1]?.[1],move=j?p-before:0
     if(j&&((before-prev)*(p-n)<0||Math.abs(move)>7||Math.abs(move)===6||(perfect&&move*(n-prev)>0)))continue
     const cost=path.cost+Math.abs(move)+(j&&!move?4:0)+(move*(n-prev)>0?2:0)+(perfect?2:0)
     if(!best||cost<best.cost)best={cost,line:[...path.line,d]}
    }
    if(best)candidates.push(best)
   })
   paths=candidates.sort((a,b)=>a.cost-b.cost)
   if(!paths.length)throw Error('No voice fits. Try a smoother line or wider range.')
   if(method==='Tintinnabuli')out.push([id,[[Math.ceil(t*256/(sub.beats*(sub.div||4))),yFor(paths[0].line[0])]]])
  }
  if(method==='First species')paths[0].line.forEach((d,j)=>out.push([id,[[Math.ceil(melody[j][0]*256/(sub.beats*(sub.div||4))),yFor(d)]]]))
 }else{
  if(['Augmentation','Diminution'].includes(method)){
   const clock={beats:sub.beats,num:sub.num,den:sub.den,div:sub.div||4}
   if(method==='Augmentation')clock.beats*=2
   else clock.den*=2
   if(clock.beats>64||clock.den>32||clock.beats>16*clock.den)throw Error('Result exceeds the clock range.')
   voice.clock=clock
  }
  for(const [,pts] of sub.strokes){
   let row=[],last
   for(let [x,y] of pts){
    if(method==='Inversion')y=127-y
    if(method==='Retrograde')x=255-x
    if(method==='Canon')y=yFor(degree(y)+steps)
    if(method==='Stochastic variation')y=yFor(degree(y)+Math.floor(Math.random()*5)-2)
    if(method==='Canon'||method==='Phase shift'){
     const wrap=Math.floor((x+shift)/256)
     if(row.length&&last!==wrap){out.push([id,row]);row=[]}
     last=wrap;x=x+shift-wrap*256
    }
    row.push([x,y])
   }
   out.push([id,row])
  }
 }
 return {sounds:[...s.sounds,s.sounds[i]],layers:[...s.sounds.map((_,v)=>layer(s,v)),{...voice,mute:false}],strokes:[...s.strokes,...out]}
}
