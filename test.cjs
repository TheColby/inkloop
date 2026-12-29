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
 function open(page){
  const elements={}
  function element(){return {style:{setProperty(){}},setAttribute(){},add(){},click(){this.onclick?.()},close(){},setPointerCapture(){},getBoundingClientRect(){return {left:0,top:0,width:256,height:128}},getContext(){return new Proxy({},{get:()=>()=>{}})}}}
  const pens=[element(),element(),element()]
  const document={documentElement:{outerHTML:page},querySelector:q=>elements[q]??=element(),querySelectorAll:()=>pens,createElement:element}
  elements['.pen']=pens[0]
  elements['#seed']={textContent:page.match(/id="seed"[^>]*>([^<]*)/)[1]}
  const env=vm.createContext({document,devicePixelRatio:1,location:{hash:'',protocol:'file:'},Option:class{},ResizeObserver:class{observe(){}},URL:{createObjectURL:b=>{blob=b}},Blob,setTimeout(){},btoa,atob,TextEncoder})
  for(const m of page.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(m[1],env)
  return {elements,code:()=>vm.runInContext('encode(state)',env)}
 }
 const {elements:e,code}=open(html)
 const initial=code()
 assert.deepEqual(encode(decode(initial)),initial)
 e['#clear'].click()
 e['#undo'].click()
 assert.equal(code(),initial)
 e['#clear'].click()
 e.canvas.onpointerdown({pointerId:1,button:0,clientX:0,clientY:127})
 e.canvas.onpointerup({pointerId:1,clientX:255,clientY:127})
 assert.equal(score(decode(code())).length,32)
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
