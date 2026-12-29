// Distances from the selected root, in semitones. Octave is implicit.
const scales={
 'Major pentatonic':[0,2,4,7,9], 'Minor pentatonic':[0,3,5,7,10],
 'Major':[0,2,4,5,7,9,11], 'Natural minor':[0,2,3,5,7,8,10],
 'Dorian':[0,2,3,5,7,9,10], 'Phrygian':[0,1,3,5,7,8,10],
 'Lydian':[0,2,4,6,7,9,11], 'Mixolydian':[0,2,4,5,7,9,10],
 'Locrian':[0,1,3,5,6,8,10], 'Harmonic minor':[0,2,3,5,7,8,11],
 'Melodic minor':[0,2,3,5,7,9,11], 'Harmonic major':[0,2,4,5,7,8,11],
 'Double harmonic':[0,1,4,5,7,8,11], 'Hungarian minor':[0,2,3,6,7,8,11],
 'Phrygian dominant':[0,1,4,5,7,8,10], 'Lydian dominant':[0,2,4,6,7,9,10],
 'Altered':[0,1,3,4,6,8,10], 'Dorian ♭2':[0,1,3,5,7,9,10],
 'Lydian augmented':[0,2,4,6,8,9,11], 'Locrian ♮2':[0,2,3,5,6,8,10],
 'Major blues':[0,2,3,4,7,9], 'Minor blues':[0,3,5,6,7,10],
 'Bebop dominant':[0,2,4,5,7,9,10,11], 'Bebop major':[0,2,4,5,7,8,9,11],
 'Whole tone':[0,2,4,6,8,10], 'Half–whole':[0,1,3,4,6,7,9,10],
 'Whole–half':[0,2,3,5,6,8,9,11], 'Augmented':[0,3,4,7,8,11],
 'Hirajoshi':[0,2,3,7,8], 'In sen':[0,1,5,7,10], 'Iwato':[0,1,5,6,10],
 'Yo':[0,2,5,7,9], 'Prometheus':[0,2,4,6,9,10], 'Tritone':[0,1,4,6,7,10],
 'Chromatic':Array.from({length:12},(_,i)=>i)
}
function parseTuning(str){
 const values=str.trim().split(/[\s,]+/).filter(Boolean).map(token=>{
   if(/^\d+(\.\d+)?\/\d+(\.\d+)?$/.test(token)){
     const [a,b]=token.split('/').map(Number)
     return 12*Math.log2(a/b)
   }
   return Number(token)/100
 })
 if(values[0]!==0)values.unshift(0)
 if(values.at(-1)===12)values.pop()
 if(values.length<2||values.length>127||values.some((v,i)=>!Number.isFinite(v)||v>=12||(i&&v<=values[i-1])))
   throw Error('Enter ascending intervals within one octave, e.g. 0 150 5/4 700 970.')
 return values
}
for(const [name,ratios] of Object.entries({
 'Just major':'9/8 5/4 4/3 3/2 5/3 15/8',
 'Just minor':'9/8 6/5 4/3 3/2 8/5 9/5',
 'Pythagorean major':'9/8 81/64 4/3 3/2 27/16 243/128',
 'Harmonics 8–15':'9/8 10/8 11/8 12/8 13/8 14/8 15/8',
 'Neutral thirds':'200 350 500 700 900 1050'
}))scales[name]=parseTuning(ratios)
for(const n of [5,7,9,10,11,13,14,15,16,17,18,19,20,21,22,23,24,26,27,29,31,34,36,41,43,46,48,53,60,72,96])
 scales[n+' EDO']=Array.from({length:n},(_,i)=>12*i/n)
scales.Custom=null
const defaults={octaves:3,root:0,beats:8,num:4,den:4,sounds:[0,1,2],custom:'0 150 350 500 700 850 1050'}
const legacy=['Major pentatonic','Natural minor','Major','Whole tone']
function settings(s){
 const merged={...defaults,...s}
 const i=['C pentatonic','C minor','C major','C whole tone'].indexOf(s.scale)
 if(i>=0)merged.scale=legacy[i]
 return merged
}
function score(s){
 const {strokes,scale,root,beats,custom,octaves}=settings(s)
 const steps=Array.from({length:beats*(s.div||4)},()=>new Map())
 const mode=scales[scale]||parseTuning(custom)
 for(const [voice,points] of strokes){
  points.forEach(([x,y],i)=>{
   const [a,b]=points[i-1]||[x,y]
   const count=Math.max(1,Math.abs(x-a))
   for(let k=0;k<=count;k++){
    const t=Math.floor((a+(x-a)*k/count)*steps.length/256)
    const degree=Math.round((127-b-(y-b)*k/count)*mode.length*octaves/127)
    const note=s.tuning?tunedNote(s,(127-b-(y-b)*k/count)/127):48+root+mode[degree%mode.length]+12*Math.floor(degree/mode.length)
    if(note===null||note<0||note>127)continue
    steps[t].set(voice+":"+note,{t,note,voice})
   }
  })
 }
 return steps.flatMap(step=>[...step.values()].sort((a,b)=>a.note-b.note))
}

// Name, GM program, attack in ms, decay in seconds, partials, optional FM index and ratio.
const patches=[
 ['Pluck',11,4,.65,[1,.3]],['Glass',89,45,1.3,[1,0,.12],0,0,.42],
 ['Bell',12,4,.32,[1],2.4,2.01],
 ['Felt piano',0,7,1.6,[1,.4,.22,.08,.04]],['Tine keys',4,6,1.4,[1,.15],1,3],
 ['Reed keys',5,10,1,[1,.5,.2],.7,2],['Clav',7,2,.38,[1,.6,.2,.25,.11]],
 ['Harpsichord',6,2,.85,[1,.63,.4,.25,.2,.16,.12]],['Celesta',8,5,1.6,[1],1.5,4.01],
 ['Vibraphone',11,8,2.2,[1,.05],.6,4],['Marimba',12,3,.48,[1,0,0,.2]],
 ['Xylophone',13,2,.25,[1,.2,.1],1,3],['Music box',10,2,1.15,[1,.1],1.9,5.02],
 ['Tubular bells',14,8,2.8,[1,.2],2,1.415],['Kalimba',108,4,.5,[1,.15],1.4,2.7],
 ['Gamelan bronze',9,6,1.8,[1,.08],2.5,2.41],['Crystal',98,33,2,[1],1.7,3.51,.14],
 ['Sine',80,10,.8,[1]],['Triangle',80,7,.9,[1,0,-.111,0,.04,0,-.02]],
 ['Square',80,6,.68,[1,0,.333,0,.2,0,.143,0,.111]],
 ['Saw',81,6,.75,[1,.5,.33,.25,.2,.167,.143,.125,.111,.1]],
 ['Nasal pulse',84,4,.6,[1,.85,.5,.15,-.1,-.2,-.15]],
 ['Sub bass',38,6,.95,[1,.15],0,0,0,-12],['Rubber bass',39,3,.55,[1,.3],2,1,0,-12],
 ['Finger bass',33,4,.8,[1,.45,.22,.1,.07],0,0,0,-12],
 ['Nylon string',24,5,1.1,[1,.43,.09,.15,.05]],['Steel string',25,3,1.4,[1,.5,.32,.25,.18,.12],0,0,.18],
 ['Harp',46,9,1.9,[1,.31,.12,.05]],['Pizzicato',45,3,.33,[1,.3,.16,.14]],
 ['Koto',107,3,.9,[1,.52,.3],.75,2.04],['Banjo',105,2,.4,[1,.8,.37,.25],.85,3],
 ['Stopped flute',19,48,1.5,[1,0,.17,0,.05]],['Principal 8′',19,32,1.7,[1,.55,.27,.14,.08]],
 ['Bourdon 16′',19,65,2,[1,0,.23,0,.03],0,0,0,-12],
 ['Mixture',19,24,1.5,[.65,.9,.8,.55,0,.4,0,.3]],
 ['Drawbars',16,16,1.2,[1,.8,.6,.4,0,.3,0,.2]],
 ['Clarinet',71,33,1.2,[1,.02,.45,0,.24,0,.12]],['Oboe',68,35,1,[.7,1,.65,.25,.16]],
 ['Flute',73,58,1.3,[1,.1,.04],0,0,.15],['Horn',60,90,1.65,[1,.6,.45,.17,.07]],
 ['Warm strings',48,145,2.4,[1,.42,.24,.18,.12,.1],0,0,.65],
 ['Chorus',52,200,2.9,[1,.22,.64,.25,.11],0,0,.72],
 ['Air pad',89,280,3,[1,.12,.03],0,0,.9],['Halo',94,170,2.7,[1,0,.18],.5,2.5,.55],
 ['Slow brass',62,180,2.3,[1,.46,.33,.2,.12],.5,1,.35],
 ['Water drop',98,3,.42,[1],3.2,.5],['Laser',87,2,.28,[1],5,1],
 ['Gong',14,21,3.2,[1,.27],3.7,1.47,0,-12]
]
function seconds(s){const {beats,den,bpm}=settings(s);return beats*240/(bpm*den)}
function render(s,rate=44100){
 const n=Math.round(rate*seconds(s)),out=new Float32Array(n)
 const {sounds}=settings(s)
 const groups=new Map()
 for(const {t,note,voice} of score(s)){
  const id=sounds[voice],key=id+':'+note
  if(!groups.has(key))groups.set(key,{id,note,starts:[]})
  groups.get(key).starts.push(Math.round(n*t/((s.div||4)*(s.beats||8))))
 }
 for(const {id,note,starts} of groups.values()){
  const [,,attack,decay,amps,index=0,ratio=0,detune=0,shift=0]=patches[id]
  const f=440*2**((note+shift-69)/12),w=2*Math.PI*f/rate
  const length=Math.round(rate*decay),data=new Float32Array(length)
  const harmonics=Math.min(amps.length,Math.floor(.48*rate/f))
  for(let i=0;i<length;i++){
   const a=w*i,u=i/length
   let wave=Math.sin(a+(index?index*Math.exp(-10*u)*Math.sin(a*ratio):0))*amps[0]
   if(detune)wave+=detune*Math.sin(a*1.004)
   for(let k=1;k<harmonics;k++)if(amps[k])wave+=amps[k]*Math.sin(a*(k+1))
   data[i]=wave*Math.min(1,i*1000/(rate*attack))*Math.exp(-5*u)*(1-u)
  }
  for(const pos of starts)for(let i=0,j=pos;i<length;i++){
   out[j]+=data[i]
   if(++j===n)j=0
  }
 }
 let peak=1
 for(const v of out)peak=Math.max(peak,Math.abs(v))
 return out.map(v=>.8*v/peak)
}
function wav(samples, rate=44100) {
  const bytes=new Uint8Array(44+samples.length*2)
  const view=new DataView(bytes.buffer)
  const tag=(offset,s)=>bytes.set(new TextEncoder().encode(s),offset)
  tag(0,'RIFF'); tag(8,'WAVEfmt '); tag(36,'data')
  for(const [i,v] of [[4,bytes.length-8],[16,16],[24,rate],[28,rate*2],[40,bytes.length-44]])
    view.setUint32(i,v,true)
  bytes[20]=1; bytes[22]=1; bytes[32]=2; bytes[34]=16
  samples.forEach((v,i)=>view.setInt16(44+i*2,Math.round(v*32767),true))
  return bytes
}

function midi(s){
 const {num,den,beats,bpm,sounds}=settings(s)
 const power=Math.round(Math.log2(den))
 const us=Math.round(60000000/bpm*2**power/den)
 const track=[0,255,81,3,us>>16,us>>8,us,0,255,88,4,num,power,24,8]
 const unit=480/2**power
 let last=0
 function emit(t,...data){
  let d=t-last
  const bytes=[d&127]
  while(d>>=7)bytes.unshift(128|(d&127))
  track.push(...bytes,...data)
  last=t
 }
 const slots=new Map()
 for(const e of score(s)){
  if(!slots.has(e.t))slots.set(e.t,[])
  slots.get(e.t).push(e)
 }
 // One channel per simultaneous (pen, bend) pair. Skip GM percussion.
 const channels=[0,1,2,3,4,5,6,7,8,10,11,12,13,14,15]
 const prev=[]
 for(const [step,events] of slots){
  const groups=new Map(),off=[]
  for(const {note,voice} of events){
   const pitch=note+(patches[sounds[voice]][8]||0)
   const key=Math.round(pitch),bend=8192+Math.round((pitch-key)*4096)
   const id=voice*16384+bend
   if(!groups.has(id)){
    if(groups.size===15)throw Error('MIDI needs more than 15 simultaneous bends. Use audio or simplify the chord.')
    const ch=channels[groups.size]
    groups.set(id,ch)
    if(prev[ch]!==id){
     emit(step*unit,192+ch,patches[sounds[voice]][1])
     emit(step*unit,224+ch,bend&127,bend>>7)
     prev[ch]=id
    }
   }
   const ch=groups.get(id)
   emit(step*unit,144+ch,key,88)
   off.push([128+ch,key,0])
  }
  for(const data of off)emit(step*unit+Math.floor(unit*.92),...data)
 }
 emit(4*beats*unit,255,47,0)
 const n=track.length,bytes=new Uint8Array(22+n)
 bytes.set([77,84,104,100,0,0,0,6,0,0,0,1,1,224,77,84,114,107,0,n>>16,n>>8,n])
 bytes.set(track,22)
 return bytes
}

function encode(input){
 const {bpm,scale,strokes,root,octaves,beats,num,den,sounds,custom}=settings(input)
 const data=[2,bpm,Object.keys(scales).indexOf(scale),root,octaves,beats,num,den,...sounds,custom.length]
 for(const c of custom)data.push(c.charCodeAt(0))
 for(const [v,p] of strokes)data.push(128+v,...p.flatMap(([x,y])=>[y,x]))
 return btoa(String.fromCharCode(...data)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
}
function decode(hash){
 if(hash.length>8500)throw Error('Too long')
 const [version,bpm,index,...data]=Uint8Array.from(atob(hash.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
 const state={...defaults,bpm,scale:legacy[index],strokes:[],sounds:[...defaults.sounds]}
 if(version===2){
  const [root,octaves,beats,num,den,a,b,c,n]=data.splice(0,9)
  if(!(root<12&&octaves>=1&&octaves<=3&&beats>=1&&beats<=64&&num>=1&&num<=64&&den>=1&&den<=32&&beats/den<=16&&
    [a,b,c].every(i=>i<patches.length)&&n<=data.length))throw Error('Invalid settings')
  const custom=String.fromCharCode(...data.splice(0,n))
  if(!/^[0-9., /]+$/.test(custom))throw Error('Invalid tuning')
  parseTuning(custom)
  Object.assign(state,{root,octaves,beats,num,den,sounds:[a,b,c],custom,scale:Object.keys(scales)[index]})
 }
 if(![1,2].includes(version)||!(bpm>=60&&bpm<=180)||!state.scale)throw Error('Invalid settings')
 const {strokes}=state
 for(let i=0;i<data.length;i++){
  const y=data[i]
  if(y>=128&&y<=130)strokes.push([y-128,[]])
  else if(y<128&&strokes.length&&i+1<data.length)strokes.at(-1)[1].push([data[++i],y])
  else throw Error('Invalid point')
 }
 if(strokes.some(s=>!s[1].length))throw Error('Invalid drawing')
 return state
}
if(typeof module!=='undefined')module.exports={scales,patches,settings,parseTuning,score,seconds,render,wav,midi,encode,decode}
