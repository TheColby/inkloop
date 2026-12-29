const $=s=>document.querySelector(s)
const canvas=$('canvas'), ctx=canvas.getContext('2d'), dialog=$('dialog')
const colors=['#f43e19','#184dda','#eda600','#079654']
const original=document.documentElement.outerHTML
$('#icon').href=$('#mark').src
const historyStack=[]
let state,pen=0,active=null,context,source,start,duration,frame

function example(){
  const strokes=[]
  for(let j=0;j<2;j++){
    const path=[]
    for(let i=0;i<=180;i++){
      const a=i/180
      const x=j ? 7+240*a+17*Math.sin(6*Math.PI*a) : 254*a
      const y=j ? 73+42*Math.sin(6*Math.PI*a+.4) : 58-44*Math.sin(4*Math.PI*a-.32)*(1-.28*a)
      path.push([Math.round(x),Math.round(y)])
    }
    strokes.push([j,path])
  }
  for(let i=0;i<16;i++) strokes.push([2,[[4+16*i,[21,92,68,107,38,19,75,31][i%8]]]])
  return strokes
}
function message(s){$('#hint').textContent=s}
function loadDrawing(raw){
 const sketch=settings(raw?unpack(raw):{strokes:example(),bpm:104,scale:Object.keys(scales)[0]})
 sketch.sounds=[...sketch.sounds]
 if(sketch.sounds.length===3)sketch.sounds.push(3)
 return sketch
}
const remixHint='Press Play to hear the sketch. Draw a new part, then copy your remix link.'
try{
 state=loadDrawing(location.hash.slice(1)||$('#seed').textContent)
 if(location.hash)message(remixHint)
}catch{
 state=loadDrawing('')
 state.strokes=[]
 message('This sketch link is incomplete or invalid. Ask for the full remix link or editable HTML.')
}
let baseline=pack(state)
$('#restore').hidden=!(location.hash||$('#seed').textContent)
$('#restore').onclick=()=>{
 if(active!==null)return
 remember();state=unpack(baseline);pen=0;grid();update()
 message('Original restored. Undo to recover your remix.')
}
const roots=['C','C♯ / D♭','D','D♯ / E♭','E','F','F♯ / G♭','G','G♯ / A♭','A','A♯ / B♭','B']
roots.forEach((name,i)=>$('#root').add(new Option(name,i)))
patches.forEach(([name],i)=>$('#sound').add(new Option(name,i)))
for(const name of Object.keys(scales))$('#mode').add(new Option(name,name))
$('#mode').add(new Option('Scala file','Scala'))
function grid(){
 for(let i=0;i<4;i++)if($("#fx"+i))$("#fx"+i).value=state.fx?.[i]||0
 const {beats,num,den,root,custom,scale,bpm,sounds}=state
 mixer()
 $('#octaves').value=state.octaves
 $('#root').value=root
 $('#sound').value=sounds[pen]
 $('#mode').value=state.tuning?'Scala':scale
 $('#custom').value=custom
 $('#tuning').hidden=!!state.tuning||scale!=='Custom'
 const size=(scales[scale]||parseTuning(custom)).length
 $('#degree').textContent=size+' tones per octave'+(size*state.octaves>127?' · Narrow the range to reach every step.':'')
 $('#tempo').value=bpm
 $('#num').value=num
 $('#den').value=den
 $('#beatsCount').value=beats
 $('#beatsCount').max=Math.min(64,16*den)
 const bars=Math.floor(beats/num),extra=beats%num
 $('#meter').textContent=[bars?bars+' bar'+(bars===1?'':'s'):'',extra?extra+' beat'+(extra===1?'':'s'):''].filter(Boolean).join(' + ')+' · '+seconds(state).toFixed(2)+' s'
 const clock=layer(state,pen).clock
 $('#independent').checked=!!clock
 for(const k of ['num','den','beats','div']){
  $('#l'+k).disabled=!clock
  $('#l'+k).value=(clock||state)[k]||4
 }
 $('#period').textContent='Full mix · '+cycle(state).toFixed(2)+' s'+(clipped(state)?' · Long cycle resets at master length.':'')
 if(state.tuning)$('#degree').textContent=state.tuning.steps.length+' Scala steps'+(state.tuning.map?' · KBM':'')
 drawGrid(clock||state)
}
function drawGrid({num,beats,div=4}){
 const row=$('#beats')
 row.style.gridTemplateColumns='repeat('+beats+',minmax(0,1fr))'
 const stride=Math.ceil(beats*24/(canvas.clientWidth||1000))
 row.innerHTML=Array.from({length:beats},(_,i)=>{
   const first=i%num===0
   const visible=stride===1||i%(num*Math.ceil(stride/num))===0
   return '<span class="'+(first?'bar':'')+'">'+(visible?(stride===1?i%num+1:Math.floor(i/num)+1):'')+'</span>'
 }).join('')
 $('#paper').style.setProperty('--bar',100*num/beats+'%')
 canvas.style.backgroundSize=100/(beats*div)+'% 6.25%'
 document.querySelectorAll('.pen').forEach((b,i)=>{
   b.title=patches[state.sounds[i]][0]
   b.setAttribute('aria-label',['Red','Blue','Gold','Green'][i]+' · '+b.title)
 })
}
grid()
function change(s){
 const next={...state,...s}
 if(next.beats>16*next.den){
   message('This meter allows up to '+16*next.den+' beats per loop. Shorten the loop first.')
   grid();return
 }
 if(pack(next).length>4000000){message('Sketch full. Undo a stroke first.');grid();return}
 remember();state=next
 grid();update()
}
$('#octaves').onchange=e=>change({octaves:+e.target.value})
$('#root').onchange=e=>change({root:+e.target.value})
$('#sound').onchange=e=>{
 const sounds=state.sounds.slice()
 sounds[pen]=+e.target.value
 change({sounds})
}
$('#custom').onchange=e=>{
 try{
  const custom=e.target.value.trim().replace(/\s+/g,' ')
  if(!/^[0-9., /]+$/.test(custom))throw Error('Use numbers, spaces, commas and ratios only.')
  parseTuning(custom)
  change({custom,octaves:Math.min(state.octaves,Math.floor(127/parseTuning(custom).length))})
  message('Custom tuning applied.')
 }catch(err){message(err.message);grid()}
}
for(const [id,key,max] of [['num','num',64],['den','den',32],['beatsCount','beats',64]]){
 $('#'+id).onchange=e=>change({[key]:Math.max(1,Math.min(max,Math.round(+e.target.value||state[key])))})
}
$('#one').onclick=()=>change({beats:state.num})
document.querySelectorAll('.pen').forEach((b,i)=>{
  b.style.setProperty('--color',colors[i])
  b.onclick=()=>{
    pen=i;grid()
    document.querySelectorAll('.pen').forEach((el,k)=>el.setAttribute('aria-pressed',k===i))
    $('#sound').value=state.sounds[pen]
  }
})
$('.pen').click()

function paint(){
  const w=canvas.width,h=canvas.height
  ctx.clearRect(0,0,w,h)
  ctx.lineCap='round'
  ctx.globalCompositeOperation='multiply'
  let seed=12
  function noise(){seed=seed*16807%2147483647;return seed/2147483647-.5}
  for(const [v,pts] of state.strokes){
    ctx.strokeStyle=ctx.fillStyle=color(v)
    const width=Math.max(9*devicePixelRatio,w/48)*[1,.38,.73][v%3]
    if(pts.length===1){
      ctx.beginPath()
      ctx.arc(pts[0][0]*w/256,pts[0][1]*h/128,width*.62,0,Math.PI*2)
      ctx.fill()
      continue
    }
    for(let pass=0;pass<10;pass++){
      ctx.globalAlpha=pass?.42:1
      let prev
      for(let i=0;i<pts.length;i++){
        const [x,y]=pts[i]
        const size=width*(.62+.37*Math.sin(12*i/pts.length+.5))
        const off=pass?size*(pass-5)/8:0
        const point=[x*w/256+off,y*h/128+off+(pass?noise()*size*.3:0)]
        if(prev){
          ctx.beginPath()
          ctx.lineWidth=pass?Math.max(1,size*.085):size
          ctx.moveTo(...prev);ctx.lineTo(...point);ctx.stroke()
        }
        prev=point
      }
    }
    ctx.globalAlpha=1
  }
}
new ResizeObserver(()=>{
  grid()
  canvas.width=canvas.clientWidth*devicePixelRatio
  canvas.height=canvas.clientHeight*devicePixelRatio
  paint()
}).observe(canvas)

function remember(){
  historyStack.push(pack(state))
  if(historyStack.length>50) historyStack.shift()
}
function draw(e){
  if(active!==e.pointerId)return
  const r=canvas.getBoundingClientRect()
  const coord=(x,n)=>Math.min(n-1,Math.max(0,Math.floor(x*n)))
  const p=[coord((e.clientX-r.left)/r.width,256),coord((e.clientY-r.top)/r.height,128)]
  const pts=state.strokes.at(-1)[1]
  if(String(pts.at(-1))===String(p))return
  pts.push(p)
  if(pts.length%512===0&&pack(state).length>3990000){
    pts.pop()
    if(!pts.length)state.strokes.pop()
    finish(e)
    message('Sketch full. Export it or undo a stroke to make room.')
    return
  }
  paint()
}
canvas.onpointerdown=e=>{
  if(active!==null||e.button!==0)return
  active=e.pointerId
  canvas.setPointerCapture(active)
  remember()
  state.strokes.push([pen,[]])
  draw(e)
}
function finish(e){
  if(active!==e.pointerId)return
  sendStroke(state.strokes.at(-1))
  active=null
  update()
}
canvas.onpointermove=draw
canvas.onlostpointercapture=finish
canvas.onpointerup=e=>{draw(e);finish(e)}
function replace(strokes){if(active!==null)return;remember();state.strokes=strokes;update()}
$('#undo').onclick=()=>{if(active===null&&historyStack.length){state=unpack(historyStack.pop());pen=Math.min(pen,state.sounds.length-1);grid();update()}}
$('#clear').onclick=()=>replace([])
$('#demo').onclick=()=>replace(example())
$('#tempo').onchange=e=>{
  remember();state.bpm=Math.max(60,Math.min(180,Math.round(+e.target.value||104)))
  grid();update()
}
$('#mode').onchange=e=>{
 const scale=e.target.value
 if(scale==='Scala'){grid();message('Use Scala tuning to load a file.');return}
 const size=(scales[scale]||parseTuning(state.custom)).length
 change({scale,tuning:undefined,octaves:Math.min(state.octaves,Math.floor(127/size))})
}

const mediaMode=$('#mediaMode')
mediaMode.checked=/iPhone|iPad|iPod/.test(navigator.userAgent||'')||
  (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
let media,playRequest=0
function audioStatus(text){$('#audioStatus').textContent=text}
function playbackSession(){
 try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
}
function stop(){
  ++playRequest
  if(media){
    const old=media
    media=null
    old.player.pause()
    old.player.removeAttribute('src')
    old.player.load()
    URL.revokeObjectURL(old.url)
  }
  silenceMidi()
  source?.stop()
  source=null
  cancelAnimationFrame(frame)
  $('#cursor').hidden=true
  $('#play').textContent='▶ Play'
}
function makeBuffer(){
  const data=mix(state)
  const buffer=context.createBuffer(2,data[0].length,44100)
  data.forEach((ch,i)=>buffer.copyToChannel(ch,i))
  return buffer
}
// Use real loop audio in the media element so iOS can route it as music.
function playMedia(keep=false){
 const offset=keep&&media?media.player.currentTime/media.length:0
 const channels=mix(state)
 const length=channels[0].length/44100
 stop()
 const player=new Audio()
 const url=URL.createObjectURL(new Blob([stereoWav(channels)],{type:'audio/wav'}))
 media={player,url,length}
 player.loop=true
 player.preload='auto'
 const current=()=>media?.player===player
 function fail(){
   if(!current())return
   stop()
   audioStatus('Media playback stopped. Tap Play again or uncheck Media playback.')
 }
 player.onerror=fail
 player.onpause=()=>{if(current()&&player.paused)fail()}
 player.onloadedmetadata=()=>{
   if(current()&&offset>0)player.currentTime=(offset%1)*length
 }
 player.onplaying=()=>{if(current())audioStatus('')}
 player.src=url
 $('#play').textContent='■ Stop'
 $('#cursor').hidden=false
 function follow(){
   if(!current())return
   $('#cursor').style.left=100*phaseAt(state,pen,player.currentTime)+'%'
   frame=requestAnimationFrame(follow)
 }
 try{
   const result=player.play()
   result?.catch(fail)
   follow()
 }catch{fail()}
}
mediaMode.onchange=()=>{stop();audioStatus('Tap Play to use the selected audio mode.')}
function play(keep=false){
  const buffer=makeBuffer()
  const now=context.currentTime
  const phase=keep?((now-start)/duration)%1:0
  stop()
  source=context.createBufferSource()
  source.buffer=buffer
  source.loop=true
  source.connect(context.destination)
  duration=buffer.duration
  start=now-phase*duration
  source.start(now,phase*duration)
  scheduleMidi()
  $('#play').textContent='■ Stop'
  $('#cursor').hidden=false
  function tick(){
    $('#cursor').style.left=100*phaseAt(state,pen,(context.currentTime-start)%duration)+'%'
    frame=requestAnimationFrame(tick)
  }
  tick()
}
function update(){
  paint()
  if(media)playMedia(true)
  else if(source)play(true)
  syncAddress()
}
$('#play').onclick=async()=>{
  if(source||media)return stop()
  audioStatus('')
  playbackSession()
  const request=++playRequest
  try{
    if(mediaMode.checked&&output){audioStatus('Turn MIDI output off to use Media playback.');return}
    if(mediaMode.checked)return playMedia()
    if(!context||context.state==='closed')context=new AudioContext()
    context.onstatechange=()=>{
      if(source&&context.state!=='running'){
        stop()
        audioStatus('Audio interrupted. Tap Play to resume.')
      }
    }
    const resumed=context.resume()
    const timeout=setTimeout(()=>{
      if(request===playRequest&&!source){
        stop();audioStatus('Audio stalled. Enable Media playback and tap Play.')
      }
    },3000)
    await resumed
    clearTimeout(timeout)
    if(request===playRequest)play()
  }catch{
    stop()
    audioStatus('Could not start audio. Switch Media playback and tap Play again.')
  }
}
document.onkeydown=e=>{
  if(dialog.open||e.repeat||active!==null)return
  if(e.code==='Space'&&!e.target.matches('input,select,button')){e.preventDefault();$('#play').click()}
  if((e.metaKey||e.ctrlKey)&&e.key==='z'&&!e.target.matches('input')){e.preventDefault();$('#undo').click()}
}
function save(data,type,ext){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([data],{type}))
  a.download='inkloop.'+ext
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  dialog.close()
}
$('#save').onclick=()=>{if(active===null)dialog.showModal()}
$('#audio').onclick=()=>save(stereoWav(mix(state)),'audio/wav','wav')
for(const [id,encoder,type] of [['mp3',mp3,'audio/mpeg'],['flac',flac,'audio/flac']]){
 $('#'+id).onclick=()=>{
  try{save(encoder(mix(state)),type,id)}
  catch(err){dialog.close();message('Export failed. '+err.message)}
 }
}
$('#notes').onclick=()=>{
 try{
  save(studioMidi(state),'audio/midi','mid')
  message('MIDI uses ±2 semitone pitch bends.'+(Number.isInteger(Math.log2(state.den))?'':' This denominator requires an adjusted MIDI tempo and meter.'))
 }catch(err){dialog.close();message(err.message)}
}
$('#page').onclick=()=>{
  const html=original.replace(/(<script id="seed"[^>]*>)[^<]*/,(_,tag)=>tag+pack(state))
  save('<!doctype html>'+html,'text/html','html')
}
$('#link').onclick=$('#share').onclick=async()=>{
  if(active!==null)return
  const base=/^https?:$/.test(location.protocol)?location.href.split('#')[0]:'https://thecolby.github.io/inkloop/'
  const url=base+'#'+pack(state)
  syncAddress()
  if(dialog.open)dialog.close()
  if(url.length>32000){message('Large drawing. Export editable HTML to share this sketch.');return}
  try{await navigator.clipboard.writeText(url);message('Remix link copied. Open it and press Play.')}catch{prompt('Copy this remix link',url)}
}
// replaceState avoids adding one Back entry per stroke. Only user navigation fires hashchange.
function syncAddress(){
 if(!/^https?:$/.test(location.protocol))return
 const code=pack(state)
 try{
  history.replaceState(null,'',location.href.split('#')[0]+'#'+code)
  if(code.length>32000)message('Large drawing. Share editable HTML to avoid a truncated link.')
 }catch{message('Address bar could not update. Use Copy remix link.')}
}
globalThis.onhashchange=()=>{
 try{
  const incoming=loadDrawing(location.hash.slice(1)||$('#seed').textContent)
  if(active!==null)finishPending()
  if(source||media)stop()
  remember()
  state=incoming;pen=0;baseline=pack(state)
  $('#restore').hidden=false
  grid();paint();message(remixHint)
 }catch{message('This link is incomplete or invalid. Your drawing is unchanged.')}
}
function finishPending(){
 active=null
 if(!state.strokes.at(-1)?.[1].length)state.strokes.pop()
}

// Record the same rendered buffer as playback against the audio clock.
$('#video').onclick=async()=>{
 let stream,track,animation,rec,player
 const button=$('#video')
 function cleanup(){
  cancelAnimationFrame(animation)
  stream?.getTracks().forEach(t=>t.stop())
  track?.stop()
  try{player?.stop()}catch{}
  button.disabled=false
  button.textContent='Animated loop with audio'
  dialog.oncancel=null;dialog.onclose=null
 }
 function fail(e){cleanup();dialog.close();message('Video unavailable. '+e.message)}
 try{
  if(!globalThis.MediaRecorder||!canvas.captureStream)throw Error('Use a browser with MediaRecorder and canvas capture.')
  button.disabled=true
  button.textContent='Preparing video…'
  context ||= new AudioContext()
  await context.resume()
  stop()
  const audio=makeBuffer(),dest=context.createMediaStreamDestination()
  const film=document.createElement('canvas')
  film.width=1280;film.height=720
  const g=film.getContext('2d'),chunks=[]
  stream=film.captureStream(30)
  track=dest.stream.getAudioTracks()[0]
  stream.addTrack(track)
  const mimeType=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/mp4'].find(x=>MediaRecorder.isTypeSupported(x))
  rec=new MediaRecorder(stream,mimeType?{mimeType}:{})
  player=context.createBufferSource();player.buffer=audio;player.connect(dest)
  const startTime=context.currentTime+.06
  function drawFrame(){
   const fraction=Math.max(0,Math.min(1,(context.currentTime-startTime)/audio.duration))
   g.fillStyle='#fff8e9';g.fillRect(0,0,1280,720)
   g.fillStyle='#1c1915';g.font='italic bold 52px "New Century Schoolbook", serif'
   g.fillText('Inkloop',60,80)
   g.font='26px "New Century Schoolbook", serif'
   g.fillText(roots[state.root]+' · '+state.scale+' · '+state.num+'/'+state.den+' · '+state.bpm+' BPM',60,667)
   g.drawImage(canvas,60,116,1160,480)
   g.fillRect(60+phaseAt(state,pen,fraction*audio.duration)*1160,116,3,480)
   button.textContent='Recording '+Math.round(100*fraction)+'% · Keep this tab visible'
   if(fraction<1)animation=requestAnimationFrame(drawFrame)
  }
  rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
  rec.onerror=e=>fail(e.error)
  rec.onstop=()=>{
   const type=rec.mimeType||chunks[0]?.type||'video/webm'
   cleanup()
   if(chunks.length)save(new Blob(chunks,{type}),type,type.includes('mp4')?'mp4':'webm')
   else fail(Error('Recorder returned no frames.'))
  }
  const cancel=()=>{rec.onstop=null;if(rec.state!=='inactive')rec.stop();cleanup()}
  dialog.oncancel=cancel
  dialog.onclose=()=>{if(button.disabled)cancel()}
  drawFrame();rec.start();player.start(startTime)
  player.onended=()=>{if(rec.state==='recording')rec.stop()}
 }catch(err){fail(err)}
}

function mixer(){
 const picker=$('#layer')
 picker.innerHTML=state.sounds.map((id,i)=>'<option value="'+i+'">'+(i+1)+' · '+patches[id][0]+'</option>').join('')
 picker.value=pen;picker.style.color=color(pen)
 const l=layer(state,pen)
 for(const k of ['gain','pan'])$('#'+k).value=l[k]
 for(const k of ['mute','solo','glide'])$('#'+k).checked=l[k]
 $('#remove').disabled=state.sounds.length<=4
 document.querySelectorAll('.pen').forEach((el,k)=>el.setAttribute('aria-pressed',k===pen))
}
function editLayer(changes){
 const layers=state.sounds.map((_,i)=>layer(state,i))
 Object.assign(layers[pen],changes)
 change({layers})
}
$('#layer').onchange=e=>{pen=+e.target.value;grid()}
$('#add').onclick=()=>{
 const layers=state.sounds.map((_,i)=>layer(state,i))
 pen=layers.length
 change({sounds:[...state.sounds,pen%patches.length],layers:[...layers,layer(state,pen)]})
}
$('#erase').onclick=()=>replace(state.strokes.filter(([i])=>i!==pen))
$('#remove').onclick=()=>{
 if(state.sounds.length<=4||active!==null)return
 const j=pen
 pen=Math.max(0,pen-1)
 const strokes=state.strokes.filter(([i])=>i!==j).map(([i,p])=>[i>j?i-1:i,p])
 change({strokes,sounds:state.sounds.filter((_,i)=>i!==j),layers:state.layers.filter((_,i)=>i!==j)})
}
for(const k of ['gain','pan'])$('#'+k).onchange=e=>editLayer({[k]:+e.target.value})
for(const k of ['mute','solo','glide'])$('#'+k).onchange=e=>editLayer({[k]:e.target.checked})

$('#independent').onchange=e=>editLayer({clock:e.target.checked?{num:state.num,den:state.den,beats:state.beats,div:4}:undefined})
for(const k of ['num','den','beats','div'])$('#l'+k).onchange=e=>{
 const clock={...layer(state,pen).clock,[k]:Math.round(+e.target.value)}
 try{validateLayer({...layer(state,pen),clock});editLayer({clock})}
 catch{message('Check the meter, loop length and subdivision. Maximum 16 whole notes.');grid()}
}
$('#importScale').onclick=async()=>{
 try{
  const file=$('#scl').files[0],map=$('#kbm').files[0]
  if(!file||file.size>256000||map?.size>256000)throw Error('Choose a .scl file and optional .kbm under 256 KB.')
  const tuning=readScala(await file.text(),map?await map.text():'')
  change({tuning,octaves:tuning.steps.length>42?1:state.octaves})
  message('Scala tuning applied. Unmapped and out-of-range pitches are silent.')
 }catch(err){message('Could not import tuning. '+err.message)}
}

let ports,output,midiTimer
function silenceMidi(){
 clearInterval(midiTimer)
 if(!output)return
 try{
  output.clear()
  for(let ch=0;ch<16;ch++){
   output.send([176+ch,123,0])
   output.send([224+ch,0,64])
  }
 }catch{output=null;message('MIDI device disconnected.')}
}
function scheduleMidi(){
 if(!output||!source)return
 try{
  const events=midiPlan(state,$('#mpe').checked)
  if(!events.length)return
  let next=0,origin=start
  const now=context.currentTime
  while(next<events.length&&origin+events[next].at<now-.015){
   const e=events[next++]
   if(e.at===0&&(e.bytes[0]>>4)===11)output.send(e.bytes)
  }
  function queue(){
   try{
    const clock=context.currentTime,wall=performance.now()
    if(origin<clock-duration)origin+=Math.floor((clock-origin)/duration)*duration
    while(true){
     if(next===events.length){origin+=duration;next=0}
     const e=events[next],dt=origin+e.at-clock
     if(dt>.12)break
     if(dt>-.12||(e.bytes[0]>>4)===8)output.send(e.bytes,wall+Math.max(0,dt*1000))
     next++
    }
   }catch{silenceMidi()}
  }
  midiTimer=setInterval(queue,30);queue()
 }catch(err){message(err.message)}
}
$('#ports').onclick=async()=>{
 try{
  if(!navigator.requestMIDIAccess)throw Error('Web MIDI needs a supported secure browser.')
  ports=await navigator.requestMIDIAccess()
  silenceMidi();output=null
  $('#port').innerHTML='<option value="">Off</option>'
  for(const dev of ports.outputs.values())$('#port').add(new Option(dev.name,dev.id))
  message(ports.outputs.size+' MIDI outputs found.')
 }catch(err){message(err.message)}
}
$('#port').onchange=e=>{
 if(e.target.value&&mediaMode.checked){stop();mediaMode.checked=false;audioStatus('MIDI uses Web Audio. Tap Play.')}
 silenceMidi();output=ports?.outputs.get(e.target.value);scheduleMidi()}
$('#mpe').onchange=()=>{silenceMidi();scheduleMidi()}
$('#panic').onclick=stop
globalThis.onpagehide=silenceMidi
$('#photo').onchange=async e=>{
 try{
 const img=await createImageBitmap(e.target.files[0])
 const c=document.createElement('canvas');c.width=128;c.height=128
 const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,128,128);g.drawImage(img,0,0,128,128);img.close()
 const pixels=g.getImageData(0,0,128,128).data
 const strokes=state.strokes.slice()
 for(let x=0;x<128;x+=2){
  let weight=0,sum=0
  for(let y=0;y<128;y++){
   const i=(y*128+x)*4,d=Math.max(0,210-(pixels[i]+pixels[i+1]+pixels[i+2])/3)
   sum+=d*y;weight+=d
  }
  if(weight>20)strokes.push([pen,[[2*x,Math.round(sum/weight)]]])
 }
 replace(strokes);message('Traced the center of dark pixels across the image.')
 }catch{message('Choose a readable image.')}
 e.target.value=''
}
$('#rack').innerHTML=['Room convolution','Delay','Grains','Spectral freeze'].map((label,i)=>'<label>'+label+'<input type="range" id="fx'+i+'" min="0" max="100"></label>').join('')
for(let i=0;i<4;i++)$('#fx'+i).onchange=e=>{
 const fx=[...(state.fx||[0,0,0,0])];fx[i]=+e.target.value;change({fx})
}
grid()
let peer,wire
function sendStroke(stroke){
 if(wire?.readyState==='open'&&stroke&&stroke[1].length<=5000)wire.send(JSON.stringify(stroke))
}
function listen(channel){
 wire=channel
 channel.onopen=()=>$('#status').textContent='Connected'
 channel.onclose=()=>$('#status').textContent='Disconnected'
 channel.onmessage=e=>{
  if(typeof e.data!=='string'||e.data.length>60000)return
  try{
   const [v,p]=JSON.parse(e.data)
   if(!between(v,0,state.sounds.length-1)||!Array.isArray(p)||!p.length||p.length>5000||!p.every(q=>Array.isArray(q)&&q.length===2&&between(q[0],0,255)&&between(q[1],0,127)))return
   const strokes=state.strokes.slice()
   strokes.splice(strokes.length-(active===null?0:1),0,[v,p])
   if(pack({...state,strokes}).length>3900000)return
   state.strokes=strokes
   if(active===null)update();else paint()
  }catch{}
 }
}
$('#leave').onclick=()=>{wire?.close();peer?.close();peer=wire=null;$('#status').textContent='Disconnected'}
for(const action of ['invite','reply','join'])$('#'+action).onclick=async()=>{
 const field=$('#signal')
 try{
  const remote=action==='invite'?null:JSON.parse(field.value)
  if(action==='join'){
   await peer.setRemoteDescription({type:'answer',sdp:remote.sdp});field.value='';return
  }
  $('#leave').click()
  const pc=peer=new RTCPeerConnection({iceServers:[]})
  pc.onconnectionstatechange=()=>{if(pc===peer)$('#status').textContent=pc.connectionState}
  pc.ondatachannel=e=>listen(e.channel)
  if(remote)await pc.setRemoteDescription({type:'offer',sdp:remote.sdp})
  else listen(pc.createDataChannel('ink'))
  pc.onicecandidate=e=>{
   if(!e.candidate&&pc===peer){field.value=JSON.stringify(pc.localDescription);field.select();$('#status').textContent='Copy the selected code'}
  }
  await pc.setLocalDescription(remote?await pc.createAnswer():await pc.createOffer())
 }catch(err){$('#status').textContent='Connection failed. '+err.message}
}
$('#generate').onclick=()=>{
 try{
  const result=counter(state,pen,$('#method').value,Math.round(+$('#interval').value),+$('#offset').value)
  change(result);pen=state.sounds.length-1;grid();message('Voice added on layer '+(pen+1)+'.')
 }catch(err){message(err.message)}
}
