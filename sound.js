'use strict';

// Offline instrumental sound: countdown, race, celebration and prize wheel.
window.LuckySound = (() => {
  let context, master, muted=false, volumeLevel=.8, loopTimer=null, mode=null, lastTick=-1, winnerMinUntil=0, wheelClip=null, wheelClips=[], wheelClipFailed=false, wheelInput=null, wheelGain=null, winnerClip=null, winnerInput=null, winnerGain=null, countdownClip=null, countdownInput=null, countdownGain=null, runClip=null, runInput=null, runGain=null, eliminationClip=null, eliminationInput=null, eliminationGain=null;
  const sources = new Set();
  function unlock(isMuted = false) {
    muted = isMuted;
    try {
      if (!context) {
        context = new (window.AudioContext || window.webkitAudioContext)();
        master = context.createGain();
        master.gain.value = muted ? 0 : volumeLevel;
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = -15;
        limiter.ratio.value = 7;
        master.connect(limiter);
        limiter.connect(context.destination);
      }
      context.resume().catch(() => {});
    } catch { /* Keep the visual workflow available if audio is unsupported. */ }
    // Load the supplied wheel track independently, so it still works when
    // Web Audio is unavailable in the browser.
    if (!wheelClip && typeof Audio !== 'undefined') {
      wheelClip = new Audio('./assets/audio/wheel-spin.mp3');
      wheelClip.preload = 'auto';
      wheelClip.loop = true;
      wheelClip.volume = 1;
      wheelClip.addEventListener('error', () => { wheelClipFailed = true; });
      wheelClip.load();
      wheelClips=[wheelClip];
      if (context && master && context.createMediaElementSource) {
        try {
          wheelInput = context.createMediaElementSource(wheelClip);
          wheelGain = context.createGain();
          // 500% wheel amplification requested for event speakers.
          wheelGain.gain.value = 5*volumeLevel;
          wheelInput.connect(wheelGain);
          // Bypass the global music compressor so this amplified track is
          // actually loud through presentation speakers.
          wheelGain.connect(context.destination);
        } catch { wheelInput = null; wheelGain = null; }
      }
    }
    if (wheelClip && context && context.createMediaElementSource && !wheelInput) {
      try { wheelInput=context.createMediaElementSource(wheelClip);wheelGain=context.createGain();wheelGain.gain.value=5*volumeLevel;wheelInput.connect(wheelGain);wheelGain.connect(context.destination); } catch {}
    }
    if (winnerClip && context && context.createMediaElementSource && !winnerInput) {
      try { winnerInput=context.createMediaElementSource(winnerClip);winnerGain=context.createGain();winnerGain.gain.value=5*volumeLevel;winnerInput.connect(winnerGain);winnerGain.connect(context.destination); } catch {}
    }
    if(eliminationClip&&context.createMediaElementSource&&!eliminationInput){try{eliminationInput=context.createMediaElementSource(eliminationClip);eliminationGain=context.createGain();eliminationGain.gain.value=5*volumeLevel;eliminationInput.connect(eliminationGain);eliminationGain.connect(context.destination);}catch{}}
    for(const item of [[countdownClip,'countdownInput','countdownGain'],[runClip,'runInput','runGain']]){const clip=item[0];if(clip&&context.createMediaElementSource&&!({countdownInput,runInput}[item[1]])){try{const input=context.createMediaElementSource(clip),gain=context.createGain();gain.gain.value=5*volumeLevel;input.connect(gain);gain.connect(context.destination);if(item[1]==='countdownInput'){countdownInput=input;countdownGain=gain;}else{runInput=input;runGain=gain;}}catch{}}}
  }

  function stop(keepWinner=false) {
    if(!keepWinner&&winnerClip&&Date.now()<winnerMinUntil){setTimeout(()=>stop(false),winnerMinUntil-Date.now());return;}
    if(loopTimer!==null)clearInterval(loopTimer);loopTimer=null;if(!keepWinner)mode=null;
    for(const clip of wheelClips){try{clip.pause();clip.currentTime=0;}catch{}}
    if(!keepWinner&&winnerClip){try{winnerClip.pause();winnerClip.currentTime=0;}catch{}}
    for(const clip of [countdownClip,runClip,eliminationClip])if(clip){try{clip.pause();clip.currentTime=0;}catch{}}
    for (const source of sources) { try { source.stop(); } catch {} }
    sources.clear();

  }

  function setMuted(value) {
    const previous=mode;muted=value;
    if(master)master.gain.setValueAtTime(muted?0:volumeLevel,context.currentTime);
    if(wheelGain)wheelGain.gain.setValueAtTime(muted?0:5*volumeLevel,context.currentTime);
    if(winnerGain)winnerGain.gain.setValueAtTime(muted?0:5*volumeLevel,context.currentTime);if(countdownGain)countdownGain.gain.setValueAtTime(muted?0:5*volumeLevel,context.currentTime);if(runGain)runGain.gain.setValueAtTime(muted?0:5*volumeLevel,context.currentTime);
    for(const clip of wheelClips)clip.muted=muted;
    if(muted){stop();mode=previous;}
    else if(previous==='race')race();else if(previous==='victory')victory();else if(previous==='wheel')wheel();
  }

  function track(source, end) {
    sources.add(source);
    source.onended = () => { sources.delete(source); source.disconnect(); };
    source.stop(end);
  }

  function note(frequency, duration, delay = 0, volume = .12, type = 'triangle', endFrequency) {
    if (!context || muted) return;
    const t = context.currentTime + delay;
    const oscillator = context.createOscillator(), gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, t);
    if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, t + duration);
    gain.gain.setValueAtTime(.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
    oscillator.connect(gain); gain.connect(master);
    oscillator.onended = null;
    oscillator.start(t); track(oscillator, t + duration + .02);
  }

  function noise(duration, delay, volume, frequency, filterType = 'highpass') {
    if (!context || muted) return;
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
    source.buffer = buffer; filter.type = filterType; filter.frequency.value = frequency;
    filter.Q.value = .65;
    const t = context.currentTime + delay;
    gain.gain.setValueAtTime(.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
    source.connect(filter); filter.connect(gain); gain.connect(master);
    source.start(t); track(source, t + duration + .02);
  }

  function kick(delay, volume = .55) { note(145, .24, delay, volume, 'sine', 42); }
  function snare(delay, volume = .18) {
    noise(.14, delay, volume, 1500);
    note(185, .08, delay, volume * .5, 'triangle', 80);
  }

  function countdown(value) {
    if(value===3&&countdownClip&&!muted){countdownClip.currentTime=0;countdownClip.play().catch(()=>{});}
    if(muted)return;
    note(value===0?1046.5:660,value===0?.85:.62,0,.48,'sine');
    note(value===0?1568:1320,value===0?.7:.5,0,.1,'triangle');
    if(value===0){kick(0,.4);noise(.4,0,.08,3200);}
  }

  function victoryPhrase() {
    if(muted)return;
    // Fast snare pickup, a danceable kick/clap rhythm, then a major-key fanfare.
    for (let i = 0; i < 8; i++) snare(i * .055, .055 + i * .012);
    for (let beat = 0; beat < 8; beat++) {
      const t = .45 + beat * .3;
      kick(t, .4);
      if (beat % 2) snare(t, .2);
      noise(.055, t + .15, .06, 6500);
    }
    const melody = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    melody.forEach((f, i) => {
      note(f, i === 5 ? .95 : .3, .45 + i * .3, .11, 'triangle');
      note(f / 2, .25, .45 + i * .3, .035, 'sawtooth');
    });
    [523.25, 659.25, 783.99, 1046.5].forEach(f => note(f, 1.1, 2.25, .045));
    noise(1.5, .45, .12, 4500); // Cymbal crash.
    // Filtered crowd swell and scattered handclaps under the music.
    noise(2.7, .2, .16, 850, 'bandpass');
    for (let i = 0; i < 20; i++) noise(.075, .5 + i * .125, .06 + (i % 3) * .015, 1900, 'bandpass');
  }

  function startLoop(next,phrase,seconds,preserve=false){
    if(preserve){if(loopTimer!==null)clearInterval(loopTimer);loopTimer=null;}else stop();
    mode=next;if(muted||!context)return;
    phrase();loopTimer=setInterval(()=>{if(!muted)phrase();},seconds*1000);
  }
  function racePhrase(){
    const melody=[523.25,659.25,783.99,659.25,587.33,698.46,880,783.99];
    melody.forEach((f,i)=>{const t=.85+i*.3;note(f,.2,t,.085);note(i<4?130.81:146.83,.22,t,.12);kick(t,.27);if(i%2)snare(t,.09);noise(.045,t+.15,.035,6500);});
  }
  function race(){startLoop('race',racePhrase,2.4,true);if(runClip&&!muted){runClip.currentTime=0;runClip.play().catch(()=>{});}}
  function victory(loop=true){
    if(loop)startLoop('victory',victoryPhrase,3.6);
    else{stop();victoryPhrase();}
  }
  function wheel(){
    stop(true);mode='wheel';lastTick=-1;
    if(muted)return;
    // Keep an audible spinning bed even when the MP3 cannot be decoded or the
    // app is opened before that file has finished loading. The regular segment
    // ticks are layered over this low mechanical whirr.
    if(context){
      noise(8,0,.13,720,'bandpass');
      note(92,8,0,.055,'sawtooth',68);
    }
    if(wheelClip&&!wheelClipFailed){
      try { wheelClip.currentTime=0; wheelClip.muted=false; const playback=wheelClip.play(); if(playback?.catch)playback.catch(()=>{wheelClipFailed=true;}); }
      catch { wheelClipFailed=true; }
    }
    for(const clip of wheelClips.slice(1)){try{clip.currentTime=0;clip.muted=false;const playback=clip.play();if(playback?.catch)playback.catch(()=>{});}catch{}}
  }
  function wheelTick(){
    if(mode==='elimination'){eliminationTick();return;}
    if(muted||!context||mode!=='wheel'||context.currentTime-lastTick<.035)return;
    lastTick=context.currentTime;noise(.025,0,.32,2400);note(950,.035,0,.12,'triangle',500);
  }
  function elimination(){stop();mode='elimination';}
  function eliminationTick(){if(muted||mode!=='elimination')return;if(eliminationClip){eliminationClip.currentTime=0;eliminationClip.play().catch(()=>{});return;}if(!context)return;kick(0,1.5);note(95,.28,0,.7,'sine',28);noise(.28,0,.8,150,'lowpass');noise(.12,0,.45,900,'bandpass');}
  function announceWinner(){
    if(mode==='winner'&&winnerClip&&!winnerClip.paused)return;stop();mode='winner';winnerMinUntil=Date.now()+1000;if(muted||!winnerClip)return;
    try{winnerClip.currentTime=0;winnerClip.muted=false;const playback=winnerClip.play();if(playback?.catch)playback.catch(()=>{});}catch{}
  }
  function setVolume(value){volumeLevel=Math.max(0,Math.min(1,Number(value)||0));if(master)master.gain.setValueAtTime(muted?0:volumeLevel,context.currentTime);if(wheelGain)wheelGain.gain.setValueAtTime(muted?0:5*volumeLevel,context.currentTime);if(winnerGain)winnerGain.gain.setValueAtTime(muted?0:5*volumeLevel,context.currentTime);if(countdownGain)countdownGain.gain.setValueAtTime(muted?0:5*volumeLevel,context.currentTime);if(runGain)runGain.gain.setValueAtTime(muted?0:5*volumeLevel,context.currentTime);if(eliminationGain)eliminationGain.gain.setValueAtTime(muted?0:5*volumeLevel,context.currentTime);for(const clip of [...wheelClips,winnerClip,countdownClip,runClip,eliminationClip].filter(Boolean))clip.volume=volumeLevel;}
  // Preload the wheel layers before the user starts a draw to avoid startup lag.
  if(typeof Audio!=='undefined'){
    wheelClip=new Audio('./assets/audio/wheel-spin.mp3');wheelClip.preload='auto';wheelClip.loop=true;wheelClip.volume=1;wheelClip.addEventListener('error',()=>{wheelClipFailed=true;});wheelClip.load();wheelClips=[wheelClip];
    winnerClip=new Audio('./assets/audio/winner-mas.mp3');winnerClip.preload='auto';winnerClip.loop=true;winnerClip.volume=1;winnerClip.addEventListener('timeupdate',()=>{if(winnerClip.currentTime>=50)winnerClip.currentTime=0;});winnerClip.load();countdownClip=new Audio('./assets/audio/countdown.mp3');countdownClip.preload='auto';countdownClip.volume=1;countdownClip.load();runClip=new Audio('./assets/audio/run.mp3');runClip.preload='auto';runClip.loop=true;runClip.volume=1;runClip.load();eliminationClip=new Audio('./assets/audio/elimination-bomb.wav');eliminationClip.preload='auto';eliminationClip.volume=1;eliminationClip.load();
  }
  return { unlock, stop, setMuted, setVolume, countdown, victory, race, wheel, wheelTick, elimination, eliminationTick, announceWinner };
})();
