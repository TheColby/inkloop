const test=require('node:test')
const assert=require('node:assert/strict')
const {render,score,encode,decode,wav,midi}=require('./engine')
const state={bpm:120,scale:'C pentatonic',strokes:[[0,[[0,127],[255,127]]],[2,[[255,0]]]]}
test('32 sixteenths plus one bell',()=>{
 const notes=score(state)
 assert.equal(notes.length,33)
 assert.deepEqual(notes.at(-1),{t:31,note:84,voice:2})
 assert(notes.slice(0,-1).every(n=>n.note===48))
})
test('URL format round trip and invalid input',()=>{
 assert.deepEqual(decode(encode(state)),require("./engine").settings(state))
 for(const s of ['','AQ','bad!','AXgAgP8'])assert.throws(()=>decode(s))
})
test('four second PCM buffer and RIFF header',()=>{
 const audio=render(state)
 assert.equal(audio.length,176400)
 assert(audio.every(x=>Math.abs(x)<.801))
 assert(audio.some(x=>x>.2))
 const file=Buffer.from(wav(audio))
 assert.equal(file.readUInt32LE(40),352800)
 assert.equal(file.readUInt32LE(24),44100)
})
test('MIDI timing and note balance',()=>{
 const file=Buffer.from(midi(state))
 assert.equal(file.readUInt32BE(18),file.length-22)
 let i=22,ticks=0,notes=0
 while(i<file.length){
  let d=0,b
  do{b=file[i++];d=d*128+(b&127)}while(b&128)
  ticks+=d
  const status=file[i++]
  if(status===255){i++;const length=file[i++];i+=length}
  else if(status>>4===14)i+=2
  else if(status>>4===12)i++
  else{notes+=status>>4===9?1:-1;i+=2}
 }
 assert.equal(ticks,3840)
 assert.equal(notes,0)
})
test('standalone scripts, drawing, undo and editable export with simulated DOM',async()=>{
 const html=require('node:fs').readFileSync('inkloop.html','utf8')
 const vm=require('node:vm')
 let blob
 function open(page,hash=""){
  const elements={}
  function element(){return {style:{setProperty(){}},setAttribute(){},add(){},click(){this.onclick?.()},close(){},setPointerCapture(){},getBoundingClientRect(){return {left:0,top:0,width:256,height:128}},getContext(){return new Proxy({},{get:()=>()=>{}})}}}
  const pens=[element(),element(),element(),element()]
  const document={documentElement:{outerHTML:page},querySelector:q=>elements[q]??=element(),querySelectorAll:()=>pens,createElement:element}
  elements['.pen']=pens[0]
  elements['#seed']={textContent:page.match(/id="seed"[^>]*>([^<]*)/)[1]}
  const location={hash,protocol:'https:',href:'https://thecolby.github.io/inkloop/inkloop.html'+hash}
  let copied
  const history={replaceState(a,b,url){location.href=url;location.hash=url.slice(url.indexOf('#'))}}
  const navigator={clipboard:{writeText(url){copied=url}}}
  const env=vm.createContext({document,devicePixelRatio:1,location,history,navigator,Option:class{},ResizeObserver:class{observe(){}},URL:{createObjectURL:b=>{blob=b}},Blob,setTimeout(){},btoa,atob,TextEncoder})
  for(const m of page.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(m[1],env)
  return {elements,pens,location,env,copied:()=>copied,code:()=>vm.runInContext('pack(state)',env)}
 }
 const {elements:e,code,pens,location,env,copied}=open(html)
 const initial=code()
 const phone=open(html)
 const calls=[]
 Object.assign(phone.env,{
  clearInterval(){},cancelAnimationFrame(){},requestAnimationFrame(){return 1},
  Audio:class{
   play(){calls.push('play');return Promise.resolve()}
   pause(){calls.push('pause')}
   removeAttribute(){}
   load(){}
  }
 })
 phone.env.navigator.audioSession={}
 phone.elements['#mediaMode'].checked=true
 await phone.elements['#play'].onclick()
 assert.equal(blob.type,'audio/wav')
 assert(blob.size>1000)
 assert.equal(phone.env.navigator.audioSession.type,'playback')
 await phone.elements['#play'].onclick()
 assert.deepEqual(calls,['play','pause'])
 assert.equal(lab.pack(lab.unpack(initial)),initial)
 assert.equal(lab.unpack(initial).sounds.length,4)
 e['#clear'].click()
 e['#undo'].click()
 assert.equal(code(),initial)
 e['#clear'].click()
 pens[3].click()
 e.canvas.onpointerdown({pointerId:1,button:0,clientX:0,clientY:127})
 e.canvas.onpointerup({pointerId:1,clientX:255,clientY:127})
 assert.equal(score(lab.unpack(code())).length,32)
 assert.equal(lab.unpack(code()).strokes[0][0],3)
 assert.equal(location.hash,'#'+code())
 await e['#share'].onclick()
 assert.equal(copied(),location.href)
 const fresh=open(html,copied().slice(copied().indexOf('#')))
 assert.equal(fresh.code(),code())
 fresh.location.hash='#'+initial;fresh.env.onhashchange()
 assert.equal(fresh.code(),initial)
 fresh.location.hash='#broken';fresh.env.onhashchange()
 assert.equal(fresh.code(),initial)
 assert.match(fresh.elements['#hint'].textContent,/invalid/)
 const legacy=open(html,'#'+encode(state))
 assert.equal(lab.unpack(legacy.code()).sounds.length,4)
 assert.equal(lab.unpack(legacy.code()).strokes.length,2)
 e['#page'].click()
 assert.equal(open(await blob.text()).code(),code())
})
const {scales,patches,parseTuning,seconds}=require('./engine')
test('all scales and patches survive serialization',()=>{
 for(const [i,scale] of Object.keys(scales).entries()){
  const s={...state,scale,root:i%12,beats:13,num:13,den:16,sounds:[i%48,32,17],octaves:1,custom:'0 150 5/4 3/2'}
  assert.deepEqual(decode(encode(s)),s)
  assert.equal(seconds(s),1.625)
  assert.equal(score(s)[0].note,48+i%12)
 }
 for(let i=0;i<patches.length;i++){
  const audio=render({...state,beats:1,sounds:[i,1,2],strokes:[[0,[[0,127]]]]})
  assert(audio.every(Number.isFinite)&&audio.some(x=>x>.05))
 }
})
test('custom tuning, legacy sketch, pitch bends and unusual meter',()=>{
 assert.deepEqual(parseTuning('1/1 150 3/2 2/1'),[0,1.5,12*Math.log2(1.5)])
 for(const bad of ['1/0','200 100','0','400 400','-5','foo'])assert.throws(()=>parseTuning(bad))
 assert.equal(decode('AXgAgH8A').scale,'Major pentatonic')
 const s={...state,scale:'24 EDO',root:2,beats:7,num:7,den:8,octaves:1,strokes:[[0,[[0,122]]]]}
 assert.equal(score(s)[0].note,50.5)
 assert.equal(seconds(s),1.75)
 assert.deepEqual([...midi(s).slice(33,35)],[7,3])
 assert(Buffer.from(midi(s)).includes(Buffer.from([224,0,48])))
 assert.equal(seconds({...s,den:10}),1.4)
})
test('one octave covers every step in 96 EDO',()=>{
 const s={...state,scale:'96 EDO',octaves:1,strokes:[[0,Array.from({length:128},(_,y)=>[0,y])]]}
 assert.equal(score(s).length,97)
})
test('audio encoders in the bundled HTML produce actual FLAC and MPEG frames',async()=>{
 const html=require('node:fs').readFileSync('inkloop.html','utf8')
 const vm=require('node:vm')
 const env=vm.createContext({Blob,TextEncoder})
 const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
 for(const script of scripts.slice(0,-1))vm.runInContext(script[1],env)
 const samples=render({...state,beats:1})
 const lossless=Buffer.from(await env.flac(samples).arrayBuffer())
 assert.equal(lossless.toString('ascii',0,4),'fLaC')
 assert.equal(lossless.readUInt32BE(22),samples.length)
 const compressed=Buffer.from(await env.mp3(samples).arrayBuffer())
 assert.equal(compressed.readUInt16BE(0)&0xfffe,0xfffa)
})
const lab=require('node:vm').createContext({atob,btoa,Blob,TextEncoder})
for(const file of ['engine.js','studio.js','codecs.js'])require('node:vm').runInContext(require('node:fs').readFileSync(file,'utf8'),lab)
const project={...lab.settings(state),sounds:[0,1,2,3],layers:[0,1,2,3].map(()=>lab.layer({},0)),strokes:[[3,[[0,70]]]]}
test('additional layers round-trip, pan hard right and mute',()=>{
 const s=lab.unpack(lab.pack(project))
 s.layers[3].pan=100
 const [l,r]=lab.mix(s,8000)
 assert(l.every(x=>Math.abs(x)<1e-8)&&r.some(x=>x>.1))
 s.layers[3].mute=true
 assert(lab.mix(s,8000)[1].every(x=>x===0))
})
test('three beats against four and triplet grid',()=>{
 const s=lab.unpack(lab.pack(project))
 s.beats=4;s.strokes.push([0,[[12,50]]])
 s.layers[3].clock={beats:3,num:3,den:4,div:3}
 assert.equal(lab.cycle(s),6)
 assert.equal(lab.phaseAt(s,3,1.5),0)
 assert.equal(lab.phaseAt(s,0,1.5),.75)
 assert.equal(lab.mix(s,8000)[0].length,48000)
})
test('Scala non-octave and KBM reference, skipped keys and round trip',()=>{
 const scl='! sample\nTritave\n2\n700.0\n3/1'
 const s={...project,tuning:lab.readScala(scl),octaves:1}
 assert(Math.abs(lab.tunedNote(s,1)-48-12*Math.log2(3))<1e-6)
 s.tuning=lab.readScala(scl,'2\n0\n127\n48\n48\n440\n2\n0\nx')
 assert.equal(lab.tunedNote(lab.unpack(lab.pack(s)),0),69)
 assert.equal(lab.tunedNote(s,1/12),null)
 assert.throws(()=>lab.readScala('bad\n2\n1/0'))
})
test('phase-continuous glide crosses a fractional pitch without scale steps',()=>{
 const s={...project,strokes:[[3,[[0,127],[128,0]]]]}
 const c=lab.contours(s)[0]
 assert.equal(c.pitch(.125),57)
 assert(Math.abs(c.pitch(.13)-57.36)<1e-8)
 assert(lab.glideAudio(s,8000).some(x=>Math.abs(x)>.1))
})
test('MPE isolates glide bends, balances releases and exports a timed SMF',()=>{
 const s=lab.unpack(lab.pack(project))
 s.layers[3].glide=true
 s.strokes=[[3,[[0,127],[127,0]]],[2,[[0,70]]]]
 const p=lab.midiPlan(s,true)
 assert(p.filter(e=>e.bytes[0]>>4===14).length>100)
 assert.equal(p.filter(e=>e.bytes[0]>>4===9).length,2)
 assert.equal(p.filter(e=>e.bytes[0]>>4===8).length,2)
 assert(p.some(e=>e.bytes[0]===146))
 const file=Buffer.from(lab.studioMidi(s))
 assert.equal(file.readUInt32BE(18),file.length-22)
})
test('effects preserve length and produce finite stereo audio',()=>{
 const s=lab.unpack(lab.pack({...project,fx:[35,25,50,40]}))
 const a=lab.mix(s,8000)[0]
 assert.equal(a.length,32000);assert(a.every(Number.isFinite)&&a.some(x=>x>.01))
})
test('counterpoint transformations preserve the source and add an editable layer',()=>{
 const s={...project,scale:'Major',strokes:[[3,[[0,127],[16,110]]]]}
 for(const name of ['Inversion','Retrograde','Canon','Augmentation','Diminution','Phase shift','Tintinnabuli','First species','Stochastic variation']){
  const v=lab.counter(s,3,name,2,1)
  assert.equal(v.strokes.at(-1)[0],4)
  assert.equal(v.strokes[0][1][0][1],127)
 }
})
