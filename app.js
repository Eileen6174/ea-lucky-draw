'use strict';
const $=id=>document.getElementById(id);
let profiles=Object.create(null);
let svgSerial=0,importBusy=false;
let removeWinners=true;
let events=Object.create(null),activeEventId='main',eventName='Main Event',basePlayers=[],basePrizes=[],gameArchives=[];
let countdownTimer=null; let selectedPrize=null; let activeScreen='dashboard'; let winnerIndex=0;
let players=[], prizes=[], history=[], winner=null, running=false, spinning=false, wheelAngle=0, raf=0, round=0, awarded=false;
let gameMode='run',playerWheelAngle=0;
let availability={licensed:false,until:''};
let visualTheme='neon';
function applyVisualTheme(){document.documentElement.classList.toggle('theme-christmas',visualTheme==='christmas');}
function loadVisualTheme(){try{visualTheme=localStorage.getItem('eaLuckyDrawTheme')==='christmas'?'christmas':'neon';}catch{}applyVisualTheme();}
loadVisualTheme();
const gameModes={
 run:{label:'Lucky Run',brand:' / LUCKY RUN',heading:'LUCKY RUN<span>DRAW</span>',intro:'One race. One winner. Your moment in the spotlight.',start:'Start Race'},
 name:{label:'Lucky Name',brand:' / LUCKY NAME',heading:'LUCKY NAME<span>DRAW</span>',intro:'Watch the names fly, slow down, and stop at one lucky winner.',start:'Spin Names'},
 wheel:{label:'Spinning Wheel',brand:' / SPINNING WHEEL',heading:'SPINNING<span>WHEEL</span>',intro:'Every player has a place on the wheel. One spin finds the winner.',start:'Spin Wheel'},
 slots:{label:'Name Slot Machine',brand:' / NAME SLOTS',heading:'NAME SLOT<span>MACHINE</span>',intro:'Three reels spin until the winning name lines up.',start:'Spin Reels',title:'JACKPOT NAME',hint:'The reels are searching for one lucky winner.'},
 elimination:{label:'Name Elimination',brand:' / ELIMINATION',heading:'NAME<span>ELIMINATION</span>',intro:'Names disappear one by one until the winner remains.',start:'Start Elimination',title:'LAST NAME STANDING',hint:'Stay on the board to stay in the game.'},
 spotlight:{label:'Lucky Spotlight',brand:' / SPOTLIGHT',heading:'LUCKY<span>SPOTLIGHT</span>',intro:'A roaming spotlight searches the stage for one winner.',start:'Start Spotlight',title:'IN THE SPOTLIGHT',hint:'The light will lock onto one lucky player.'},
 cards:{label:'Roulette Cards',brand:' / ROULETTE CARDS',heading:'ROULETTE<span>CARDS</span>',intro:'Player cards shuffle before the winning card is revealed.',start:'Shuffle Cards',title:'PICK A WINNING CARD',hint:'The deck is shuffling the players.'},
 capsules:{label:'Mystery Capsules',brand:' / CAPSULES',heading:'MYSTERY<span>CAPSULES</span>',intro:'Mystery capsules shake until one opens with the winner.',start:'Open Capsules',title:'OPEN THE LUCKY CAPSULE',hint:'One capsule contains the winning name.'},
 balloons:{label:'Rising Names',brand:' / RISING NAMES',heading:'RISING<span>NAMES</span>',intro:'Names float into the sky while one golden winner remains.',start:'Release Names',title:'NAMES ARE RISING',hint:'Watch for the golden name.'},
 scanner:{label:'Name Scanner',brand:' / NAME SCANNER',heading:'NAME<span>SCANNER</span>',intro:'A digital scanner sweeps the player list and locks on.',start:'Start Scan',title:'SCANNING PLAYERS',hint:'Identity scan in progress.'},
 tornado:{label:'Name Tornado',brand:' / NAME TORNADO',heading:'NAME<span>TORNADO</span>',intro:'Player names swirl in a neon vortex before one escapes.',start:'Start Tornado',title:'ENTER THE NAME VORTEX',hint:'One name will fly into the centre.'},
 doors:{label:'Lucky Door',brand:' / LUCKY DOOR',heading:'LUCKY<span>DOOR</span>',intro:'Mystery doors narrow down until the winning door opens.',start:'Open Doors',title:'CHOOSE THE LUCKY DOOR',hint:'Behind one door is the winner.'},
 drop:{label:'Name Drop',brand:' / NAME DROP',heading:'NAME<span>DROP</span>',intro:'Names fall toward the glowing winner zone.',start:'Drop Names',title:'DROP INTO THE WINNER ZONE',hint:'One name will land perfectly.'}
};
function ui(id,msg){if(window.LuckyLanguage)window.LuckyLanguage.set(id,msg);else $(id).textContent=msg;}
const status=msg=>ui('status',msg);
function todayLocal(){const now=new Date(),offset=now.getTimezoneOffset()*60000;return new Date(now-offset).toISOString().slice(0,10);}
function availabilityState(){const today=todayLocal();if(!availability.licensed)return {open:false,message:'License required. Open Admin and enter the license code.'};if(availability.until&&today>availability.until)return {open:false,message:'This license expired on '+availability.until+'.'};return {open:true,message:availability.until?'License is available until '+availability.until+'.':'License is active with no expiry date.'};}
function loadAvailability(){try{const saved=JSON.parse(localStorage.getItem('eaLuckyDrawAvailability'));if(saved&&typeof saved==='object'){availability.licensed=saved.licensed===true;availability.until=typeof saved.until==='string'?saved.until:'';if(availability.licensed&&availability.until&&todayLocal()>availability.until){availability.licensed=false;localStorage.setItem('eaLuckyDrawAvailability',JSON.stringify(availability));}}}catch{}}
function lines(id){const values=$(id).value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);return id==='prizes'?values:[...new Set(values)];}
function snapshot(){return {name:eventName,players,prizes,history,profiles,basePlayers,basePrizes,gameArchives,removeWinners,round,winner,winnerIndex,awarded,selectedPrize,gameMode,manual:$('manual').checked};}
function persist(){events[activeEventId]=snapshot();try{localStorage.setItem('luckyRunDraw',JSON.stringify({version:2,activeEventId,events,updatedAt:new Date().toISOString()}));window.LuckyCloudSave?.();}catch{status('Browser storage unavailable. Keep this page open and export your winners.');}}

function eligiblePlayers(){return players.filter(name=>profiles[name]?.play!==false);}
function updateGameUI(){const mode=gameModes[gameMode],open=$('gameTypeOpen'),label=$('gameTypeLabel'),brand=$('brandMode'),heading=$('gameHeading'),intro=$('gameIntro'),start=$('start');if(open)open.disabled=running||spinning||!!winner;if(label)label.textContent=mode.label;if(brand)brand.textContent=mode.brand;if(heading)heading.innerHTML=mode.heading;if(intro)intro.textContent=mode.intro;if(start?.firstElementChild)start.firstElementChild.textContent=mode.start+' ';document.querySelectorAll?.('.game-card').forEach(card=>card.classList.toggle('selected',card.dataset.game===gameMode));}
function refresh(){ $('importPlayers').disabled=importBusy||running||spinning||!!winner; $('eventTitle').textContent=eventName;['eventSelect','newEventName','createEvent','editEventName','renameEvent'].forEach(id=>$(id).disabled=running||spinning); $('playerTotal').textContent=eligiblePlayers().length;$('prizeTotal').textContent=prizes.length;$('roundTotal').textContent=String(round+1).padStart(2,'0');$('settingsOpen').disabled=running||spinning;  ui('count',`${players.length} registered player(s), ${prizes.length} prize(s) remaining.`);$('start').disabled=running||spinning||!!winner||eligiblePlayers().length<1||!prizes.length;$('next').disabled=running||spinning||!winner||!awarded;$('save').disabled=running||spinning||!!winner; ['players','prizes','manual','selectPrize','keepWinners','playerName','playerGender','addPlayer'].forEach(id=>$(id).disabled=running||spinning||!!winner);$('spin').disabled=spinning||!winner||awarded||!prizes.length; $('prizeChoice').classList.toggle('hidden',!$('manual').checked||!prizes.length);const previousPrize=$('selectPrize').value; $('selectPrize').replaceChildren(...prizes.map((p,i)=>{let o=document.createElement('option');o.value=i;o.textContent=p;return o}));if([...$('selectPrize').options].some(o=>o.value===previousPrize))$('selectPrize').value=previousPrize; const h=$('history');h.replaceChildren();if(!history.length){let li=document.createElement('li');li.textContent=window.LuckyLanguage?.text('No winners yet.')||'No winners yet.';h.append(li);}history.forEach(x=>{let li=document.createElement('li');li.textContent=window.LuckyLanguage?.text(`Round ${x.round}: ${x.name} — ${x.prize}`)||`Round ${x.round}: ${x.name} — ${x.prize}`;h.append(li)});gameArchives.forEach((game,i)=>(game.history||[]).forEach(x=>{const li=document.createElement('li');const message='Previous game '+(i+1)+' / Round '+x.round+': '+x.name+' ? '+x.prize;li.textContent=window.LuckyLanguage?.text(message)||message;h.append(li);}));}
function commitListEdits(){
 removeWinners=!$('keepWinners').checked;
 const won=new Set(removeWinners?history.map(x=>x.name):[]);
 players=lines('players').filter(n=>!won.has(n));prizes=lines('prizes');players.forEach((name,i)=>{if(!profiles[name])profiles[name]={gender:'male'};});
 basePlayers=[...new Set([...players,...history.map(x=>x.name)])];basePrizes=[...new Set([...prizes,...history.map(x=>x.prize)])];
 $('players').value=players.join('\n');$('prizes').value=prizes.join('\n');
 persist();
}
function save(){
 if(running||spinning||winner)return;
 commitListEdits();
 $('track').replaceChildren();
 status(players.length&&prizes.length?'Saved. Ready to race!':'Add at least 1 eligible player and 1 prize.');
 refresh();$('settings').close();
}
function runnerSVG(i,name=winner){
 const female=profiles[name]?.gender==='female';
 const festive=visualTheme==='christmas';
 const shirt=(festive?['#c51f35','#157347','#d83b46','#208a5b','#b71c2b']:['#47f5e0','#ff49be','#9f8cff','#ffce5c','#46baff'])[i%5];
 const id='athlete-'+(++svgSerial);
 const leg=side=>`<g class="${side}-leg leg-swing">
  <path d="M50 66 Q47 79 50 94" fill="none" stroke="url(#${id}-skin)" stroke-width="9" stroke-linecap="round"/>
  <path d="M48 71 L49 88" stroke="#f8d9bc" stroke-width="2" stroke-linecap="round" opacity=".5"/>
  <g class="lower-leg"><path d="M50 94 Q53 105 50 121" fill="none" stroke="url(#${id}-skin)" stroke-width="6.5" stroke-linecap="round"/>
   <path d="M50 113 L50 120" stroke="#eef2f8" stroke-width="7"/>
   <g class="shoe"><path d="M47 120 Q51 118 54 121 L64 124 Q66 127 61 128 L46 127 Z" fill="#f4f7ff"/><path d="M47 127 L64 127" stroke="${shirt}" stroke-width="2"/><path d="M53 122 L58 124" stroke="#73849c" stroke-width="1"/></g>
  </g>
 </g>`;
 const arm=side=>`<g class="${side}-arm arm-swing"><path d="M52 35 Q49 44 52 53" fill="none" stroke="url(#${id}-skin)" stroke-width="6.5" stroke-linecap="round"/><g class="forearm"><path d="M52 53 L64 42" stroke="url(#${id}-skin)" stroke-width="5.5" stroke-linecap="round"/><path d="M63 43 L67 40" stroke="#ddb08b" stroke-width="6" stroke-linecap="round"/></g></g>`;
 return `<svg viewBox="0 0 100 140" role="img" aria-label="${female?'Female':'Male'} Malaysian athlete in ${female?'mini skirt':'shorts'}" xmlns="http://www.w3.org/2000/svg">
 <defs><linearGradient id="${id}-skin" x1="0" x2="1"><stop stop-color="#edc7a5"/><stop offset=".55" stop-color="#ddb08b"/><stop offset="1" stop-color="#bc8968"/></linearGradient><linearGradient id="${id}-jersey" x1="0" x2="1"><stop stop-color="${shirt}"/><stop offset="1" stop-color="${shirt}" stop-opacity=".65"/></linearGradient></defs>
 <ellipse class="ground-shadow" cx="50" cy="134" rx="24" ry="3" fill="#000" opacity=".28"/>
 <g class="athlete-body">
 <g opacity=".82">${leg('back')}${arm('back')}</g>
 ${leg('front')}
 <g class="torso"><path d="M48 29 L51 23 L57 24 L56 33" fill="url(#${id}-skin)"/>
 <path d="${female?'M46 29 Q53 25 58 31 L60 42 L57 52 L61 62 L40 62 L44 49 L42 36 Z':'M43 30 Q51 24 60 30 L64 42 L61 62 L39 62 L40 43 Z'}" fill="url(#${id}-jersey)"/>
 <path d="M44 34 L44 53 M59 35 L58 53" stroke="#ffffff66" stroke-width="1.3"/>
 ${festive?'<path d="M43 34 Q51 39 59 34" fill="none" stroke="#fff8e7" stroke-width="2.8"/><circle cx="51" cy="42" r="2" fill="#f5cf55"/>':'<path d="M44 34 H52 V40 H44 Z" fill="#fff"/><path d="M44 35 H52 M44 37 H52 M44 39 H52" stroke="#e54c63" stroke-width=".7"/><path d="M44 34 H48 V37 H44 Z" fill="#2446a4"/>'}
 <path d="M44 44 H56 V53 H44 Z" fill="#f4f7ff" opacity=".95"/><text x="50" y="50.8" font-size="5.5" font-weight="800" text-anchor="middle" fill="#233148">${String(i+1).padStart(2,'0')}</text>
 </g>
 ${female?'<g class="running-skirt"><path d="M40 59 L60 59 L68 78 Q52 83 33 77 Z" fill="#263652"/><path d="M40 61 L60 61" stroke="'+shirt+'" stroke-width="2.5"/><path d="M43 65 L39 77 M50 65 L50 79 M57 65 L62 78" stroke="#60718c" stroke-width="1.3"/><path d="M35 77 Q51 82 67 78" fill="none" stroke="'+shirt+'" stroke-width="1.5"/></g>':'<g class="running-shorts"><path d="M40 59 H60 L65 77 L53 81 L50 70 L47 81 L35 77 Z" fill="#263652"/><path d="M40 61 H60" stroke="'+shirt+'" stroke-width="2.5"/><path d="M39 65 L36 76 M60 65 L63 76" stroke="#fff" stroke-width="1.7"/><path d="M50 65 V70" stroke="#101a2c" stroke-width="1.2"/></g>'}
 <g class="runner-head"><path d="M48 10 Q55 5 62 10 L64 19 L67 22 L63 24 Q61 30 54 27 L49 23 Z" fill="url(#${id}-skin)"/><path d="M48 19 Q43 6 51 4 Q61 0 64 10 L60 12 L54 9 L50 19 Z" fill="#352b28"/>
 ${female?'<path class="ponytail" d="M48 9 Q39 4 36 15 Q32 25 23 23 Q32 31 40 23 L49 13 Z" fill="#352b28"/>':''}
 <path d="M52 17 Q48 14 49 20 L52 22" fill="none" stroke="#b78262" stroke-width="1"/><path d="M59 16 L62 16" stroke="#3d302e" stroke-width="1.2"/><path d="M59 23 Q62 24 63 22" stroke="#955f4c" stroke-width=".8" fill="none"/>
 </g>
 ${arm('front')}
 </g></svg>`;
}

function race(){if(running||winner||eligiblePlayers().length<1||!prizes.length)return;unlockSound(); selectedPrize=$('manual').checked?Number($('selectPrize').value):null; running=true;awarded=false;round++;showScreen('raceScreen');ui('raceRound','ROUND '+String(round).padStart(2,'0'));refresh();status(`Round ${round}: Get ready!`);const track=$('track');track.replaceChildren();const runners=eligiblePlayers().map((name,i)=>{const lane=document.createElement('div');lane.className='lane';const r=document.createElement('div');r.className='runner js-gait';const e=document.createElement('span');e.className='character';e.innerHTML=runnerSVG(i,name);const t=document.createElement('span');t.className='runner-name';t.textContent=name;r.append(t,e);lane.append(r);track.append(lane);const joints={};for(const side of ['front','back']){const leg=e.querySelector?.('.'+side+'-leg');const arm=e.querySelector?.('.'+side+'-arm');joints[side]={leg,knee:leg?.querySelector('.lower-leg'),foot:leg?.querySelector('.shoe'),arm,elbow:arm?.querySelector('.forearm')};}return {name,lane,r,e,joints,gaitPhase:i*.17};});const winningIndex=Math.floor(Math.random()*runners.length);const earlyLeader=runners.length>1?(winningIndex+1+Math.floor(Math.random()*(runners.length-1)))%runners.length:winningIndex;const duration=15000;const overlay=$('countdown'),number=$('countdownNumber');overlay.classList.remove('hidden');overlay.classList.remove('go');let count=4;ui('countdownNumber','');let start=0,lastGaitTime=0;function beginRace(){window.LuckySound?.race();runners.forEach(x=>x.r.classList.add('racing'));status(`Round ${round}: Players are racing!`);start=performance.now();lastGaitTime=start;raf=requestAnimationFrame(frame);}countdownTimer=setInterval(()=>{count--;if(count>0){ui('countdownNumber',count);window.LuckySound?.countdown(count);number.style.animation='none';void number.offsetWidth;number.style.animation='countPop .7s ease-out';}else if(count===0){ui('countdownNumber','GO!');overlay.classList.add('go');window.LuckySound?.countdown(0);beginRace();}else{clearInterval(countdownTimer);countdownTimer=null;overlay.classList.add('hidden');}},1000);function frame(now){const dt=Math.max(0,Math.min(.08,(now-lastGaitTime)/1000));lastGaitTime=now;const p=Math.min(1,(now-start)/duration);runners.forEach((x,i)=>{const progress=raceProgress(p,i,winningIndex,earlyLeader);const max=Math.max(0,x.lane.clientWidth-x.r.offsetWidth-16);x.r.style.transform=`translateX(${progress*max}px)`;const delta=Math.min(.002,p);const speed=delta>0?(progress-raceProgress(p-delta,i,winningIndex,earlyLeader))/delta:1;const rate=Math.max(.8,Math.min(1.4,.75+speed*.35));animateRunnerFeet(x,dt,rate);});if(p<1){raf=requestAnimationFrame(frame);}else{running=false;winner=runners[winningIndex].name;runners[winningIndex].lane.classList.add('winner');runners.forEach(x=>x.r.classList.remove('racing'));runners[winningIndex].r.classList.add('champion');status(`🏆 ${winner} reached the finish line first!`);winnerIndex=winningIndex;showWinner();drawWheel();persist();celebrate();refresh();}}}
function completePlayerDraw(name,index,message){running=false;spinning=false;winner=name;winnerIndex=index;window.LuckySound?.stop(true);status(message);showWinner();drawWheel();persist();celebrate();refresh();updateGameUI();}
function luckyName(){if(running||spinning||winner||eligiblePlayers().length<1||!prizes.length)return;unlockSound();selectedPrize=$('manual').checked?Number($('selectPrize').value):null;const names=eligiblePlayers(),chosen=Math.floor(Math.random()*names.length);round++;spinning=true;showScreen('nameScreen');ui('nameRound','ROUND '+String(round).padStart(2,'0'));updateGameUI();refresh();window.LuckySound?.wheel();const display=$('spinningName'),start=performance.now(),duration=5200;let last=-1;function frame(now){const p=Math.min(1,(now-start)/duration),gap=55+Math.pow(p,3)*650,index=Math.floor((now-start)/gap)%names.length;if(index!==last){display.textContent=names[index];display.classList.remove('name-pop');void display.offsetWidth;display.classList.add('name-pop');window.LuckySound?.wheelTick();last=index;}if(p<1)raf=requestAnimationFrame(frame);else{display.textContent=names[chosen];display.classList.add('is-winner');setTimeout(()=>completePlayerDraw(names[chosen],chosen,'Lucky Name stopped at '+names[chosen]+'!'),650);}}raf=requestAnimationFrame(frame);}
function drawPlayerWheel(){const canvas=$('playerWheel'),ctx=canvas.getContext('2d'),names=eligiblePlayers(),n=names.length;if(!n)return;const c=450,r=405,step=2*Math.PI/n;ctx.clearRect(0,0,900,900);ctx.beginPath();ctx.arc(c,c,435,0,Math.PI*2);ctx.fillStyle='#10172d';ctx.fill();ctx.strokeStyle='#47f5e0';ctx.lineWidth=6;ctx.stroke();names.forEach((name,i)=>{const a=playerWheelAngle+i*step;ctx.beginPath();ctx.moveTo(c,c);ctx.arc(c,c,r,a,a+step);ctx.closePath();ctx.fillStyle=colors[i%colors.length];ctx.fill();ctx.strokeStyle='#ffffffaa';ctx.lineWidth=3;ctx.stroke();ctx.save();ctx.translate(c,c);ctx.rotate(a+step/2);ctx.fillStyle='#0b1224';ctx.textAlign='right';ctx.textBaseline='middle';ctx.font='900 '+Math.max(12,Math.min(36,step*175))+'px system-ui';ctx.fillText(name,r-25,0,270);ctx.restore();});ctx.beginPath();ctx.arc(c,c,80,0,Math.PI*2);ctx.fillStyle='#0b1224';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=5;ctx.stroke();ctx.fillStyle='#47f5e0';ctx.font='900 25px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('SPIN',c,c);}
function luckyWheel(){if(running||spinning||winner||eligiblePlayers().length<1||!prizes.length)return;unlockSound();selectedPrize=$('manual').checked?Number($('selectPrize').value):null;const names=eligiblePlayers(),selected=Math.floor(Math.random()*names.length),step=2*Math.PI/names.length,target=-Math.PI/2-(selected+.5)*step,normalize=x=>((x%(2*Math.PI))+2*Math.PI)%(2*Math.PI),delta=normalize(target-playerWheelAngle)+Math.PI*2*7,initial=playerWheelAngle,start=performance.now(),duration=6200;round++;spinning=true;showScreen('playerWheelScreen');ui('playerWheelRound','ROUND '+String(round).padStart(2,'0'));ui('playerWheelStatus','Spinning...');drawPlayerWheel();updateGameUI();refresh();window.LuckySound?.wheel();let last=-1;function frame(now){const p=Math.min(1,(now-start)/duration),ease=1-Math.pow(1-p,4);playerWheelAngle=initial+delta*ease;const segment=Math.floor((playerWheelAngle+Math.PI/2)/step);if(segment!==last){window.LuckySound?.wheelTick();last=segment;}drawPlayerWheel();if(p<1)raf=requestAnimationFrame(frame);else{ui('playerWheelStatus','Winner: '+names[selected]);setTimeout(()=>completePlayerDraw(names[selected],selected,'The wheel selected '+names[selected]+'!'),650);}}raf=requestAnimationFrame(frame);}
function finishThemedDraw(names,chosen,mode,stage,tiles){const winningTile=tiles[chosen],needsReveal=['slots','cards','capsules','doors'].includes(gameMode);stage.classList.add('is-revealing');tiles.forEach((tile,i)=>{tile.classList.remove('active','ajar');tile.classList.toggle('out',i!==chosen);tile.classList.toggle('winner',i===chosen);});stage.prepend(winningTile);ui('specialHint',needsReveal?'Winner selected — revealing...':'Winner: '+names[chosen]);requestAnimationFrame(()=>winningTile.classList.add('zoomed'));setTimeout(()=>{winningTile.classList.add('revealed');ui('specialHint','Winner: '+names[chosen]);},gameMode==='doors'?1200:700);setTimeout(()=>{stage.classList.remove('is-revealing');completePlayerDraw(names[chosen],chosen,mode.label+' selected '+names[chosen]+'!');},gameMode==='doors'?3100:3000);}
function eliminationDraw(){
 if(running||spinning||winner||eligiblePlayers().length<1||!prizes.length)return;
 unlockSound();selectedPrize=$('manual').checked?Number($('selectPrize').value):null;
 const names=eligiblePlayers(),chosen=Math.floor(Math.random()*names.length),mode=gameModes.elimination,stage=$('specialStage');
 round++;spinning=true;showScreen('specialScreen');$('specialScreen').dataset.mode='elimination';ui('specialEyebrow','ELIMINATION / LIVE DRAW');ui('specialTitle',mode.title);ui('specialRound','ROUND '+String(round).padStart(2,'0'));ui('specialHint','Every X removes one name. Stay on the board!');stage.className='special-stage elimination-stage';stage.classList.add(names.length>30?'density-xl':names.length>18?'density-large':names.length>10?'density-medium':'density-small');stage.replaceChildren();const columns=Math.max(1,Math.ceil(Math.sqrt(names.length*1.65))),rows=Math.ceil(names.length/columns);stage.style.setProperty('--name-cols',columns);stage.style.setProperty('--name-rows',rows);stage.style.setProperty('--name-count',names.length);
 const tiles=names.map((name,i)=>{const tile=document.createElement('div');tile.className='draw-tile elimination-tile';tile.dataset.index=i;const x=document.createElement('span');x.className='draw-symbol elimination-x';x.textContent='X';const label=document.createElement('strong');label.textContent=name;tile.append(x,label);stage.append(tile);return tile;});
 const order=tiles.map((_,i)=>i).filter(i=>i!==chosen);for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
 updateGameUI();refresh();window.LuckySound?.elimination();let remaining=tiles.length;
 function eliminateNext(){
  if(!order.length){const winningTile=tiles[chosen];window.LuckySound?.stop();ui('specialHint','The last name standing is... '+names[chosen]+'!');stage.classList.add('elimination-finale');winningTile.classList.add('winner','elimination-winner');stage.prepend(winningTile);requestAnimationFrame(()=>winningTile.classList.add('zoomed'));setTimeout(()=>completePlayerDraw(names[chosen],chosen,'Name Elimination winner: '+names[chosen]+'!'),1100);return;}
  const index=order.shift(),tile=tiles[index],delay=remaining>12?210:remaining>=10?480:remaining>5?950:remaining>3?1350:remaining===3?2100:3800,markTime=remaining===2?1800:Math.max(220,Math.min(1050,delay*.58));
  ui('specialHint',remaining===2?'Final two — who will survive?':remaining+' names remain');tile.classList.add('eliminating');window.LuckySound?.wheelTick();
  setTimeout(()=>{tile.classList.remove('eliminating');tile.classList.add('out','eliminated');remaining--;},markTime);
  setTimeout(eliminateNext,delay);
 }
 setTimeout(eliminateNext,700);
}
function themedDraw(){
 if(running||spinning||winner||eligiblePlayers().length<1||!prizes.length)return;
 unlockSound();selectedPrize=$('manual').checked?Number($('selectPrize').value):null;
 const names=eligiblePlayers(),chosen=Math.floor(Math.random()*names.length),mode=gameModes[gameMode],stage=$('specialStage');
 round++;spinning=true;showScreen('specialScreen');$('specialScreen').dataset.mode=gameMode;
 ui('specialEyebrow',gameMode.toUpperCase()+' / LIVE DRAW');ui('specialTitle',mode.title);ui('specialRound','ROUND '+String(round).padStart(2,'0'));ui('specialHint',mode.hint);
 stage.className='special-stage';stage.removeAttribute('style');stage.replaceChildren();if(gameMode==='cards'){const columns=Math.max(1,Math.ceil(Math.sqrt(names.length*1.6))),rows=Math.ceil(names.length/columns);stage.classList.add('card-stage',names.length>30?'density-xl':names.length>18?'density-large':names.length>10?'density-medium':'density-small');stage.style.setProperty('--card-cols',columns);stage.style.setProperty('--card-rows',rows);}
 const tiles=names.map((name,i)=>{const tile=document.createElement('div');tile.className='draw-tile';tile.dataset.index=i;const symbol=document.createElement('span');symbol.className='draw-symbol';symbol.textContent={slots:'7',elimination:'×',spotlight:'✦',cards:'?',capsules:'●',balloons:'↑',scanner:'⌁',tornado:'↻',doors:'▥',drop:'↓'}[gameMode]||'✦';const label=document.createElement('strong');label.textContent=name;tile.append(symbol,label);stage.append(tile);return tile;});
 updateGameUI();refresh();(gameMode==='elimination'?window.LuckySound?.elimination():window.LuckySound?.wheel());let tick=0,active=-1;
 const interval=setInterval(()=>{if(active>=0)tiles[active]?.classList.remove('active');active=(tick*7+Math.floor(tick/3))%tiles.length;tiles[active]?.classList.add('active');window.LuckySound?.wheelTick();if(gameMode==='elimination'&&tick>3&&tick%2===0){const remaining=tiles.filter((tile,i)=>i===chosen||!tile.classList.contains('out'));const target=remaining.find(tile=>Number(tile.dataset.index)!==chosen);target?.classList.add('out');}if(gameMode==='doors'&&tick%3===0)tiles.forEach((tile,i)=>tile.classList.toggle('ajar',(i+tick)%3===0));tick++;},120);
 setTimeout(()=>{clearInterval(interval);window.LuckySound?.stop();window.LuckySound?.announceWinner();finishThemedDraw(names,chosen,mode,stage,tiles);},5200);
}
function startGame(){const access=availabilityState();if(!access.open){status(access.message);return;}if(gameMode==='name')luckyName();else if(gameMode==='wheel')luckyWheel();else if(gameMode==='run')race();else if(gameMode==='elimination')eliminationDraw();else themedDraw();}
const colors=['#f97373','#fbbf24','#38bdf8','#a78bfa','#34d399','#fb7185','#60a5fa','#f59e0b'];
function drawWheel(){
 const ctx=$('wheel').getContext('2d'),n=prizes.length;if(!n)return;
 const center=450,radius=405,step=2*Math.PI/n;
 ctx.clearRect(0,0,900,900);
 ctx.beginPath();ctx.arc(center,center,436,0,Math.PI*2);ctx.fillStyle='#121c36';ctx.fill();ctx.strokeStyle='#68fff0';ctx.lineWidth=5;ctx.stroke();
 for(let i=0;i<n;i++){
  const a=wheelAngle+i*step;
  ctx.beginPath();ctx.moveTo(center,center);ctx.arc(center,center,radius,a,a+step);ctx.closePath();ctx.fillStyle=colors[i%colors.length];ctx.fill();ctx.strokeStyle='#ffffffaa';ctx.lineWidth=3;ctx.stroke();
  ctx.save();ctx.translate(center,center);ctx.rotate(a+step/2);
  ctx.fillStyle='#101a32';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.textAlign='right';
  const fontSize=Math.max(11,Math.min(40,step*285*.65));ctx.font='900 '+fontSize+'px system-ui';
  const label=prizes[i];ctx.fillText(label,radius-22,0,285);
  ctx.restore();
 }
 for(let i=0;i<48;i++){const a=i*Math.PI/24;ctx.beginPath();ctx.arc(center+422*Math.cos(a),center+422*Math.sin(a),4,0,Math.PI*2);ctx.fillStyle=i%2?'#fff4c1':'#47f5e0';ctx.fill();}
 ctx.beginPath();ctx.arc(center,center,78,0,Math.PI*2);ctx.fillStyle='#0c1428';ctx.fill();ctx.strokeStyle='#ffffff';ctx.lineWidth=5;ctx.stroke();
 ctx.fillStyle='#47f5e0';ctx.font='900 34px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('EA',center,center-13);ctx.font='700 16px system-ui';ctx.fillStyle='#fff';ctx.fillText('LUCKY DRAW',center,center+20);
}

function award(index){if(!winner||awarded||!Number.isInteger(index)||index<0||index>=prizes.length)return;awarded=true;const prize=prizes.splice(index,1)[0];history.push({round,name:winner,prize});if(removeWinners)players=players.filter(n=>n!==winner);ui('result',`🎉 ${winner} wins ${prize}!`);status(`Round ${round} complete. Click Next Round to continue.`);$('players').value=players.join('\n');$('prizes').value=prizes.join('\n');persist();celebrate();refresh();showPrizePopup(prize);}
function polishWheelCanvas(canvas){const ctx=canvas.getContext('2d'),c=canvas.width/2;if(!ctx.createRadialGradient)return;const g=ctx.createRadialGradient(c-20,c-28,4,c,c,82);if(!g||!g.addColorStop)return;ctx.save();ctx.beginPath();ctx.arc(c,c,c-18,0,Math.PI*2);ctx.strokeStyle='#fff8d088';ctx.lineWidth=5;ctx.stroke();ctx.beginPath();ctx.arc(c,c,c-30,Math.PI*1.08,Math.PI*1.72);ctx.strokeStyle='#ffffff55';ctx.lineWidth=10;ctx.stroke();g.addColorStop(0,'#fff5c9');g.addColorStop(.35,'#d79b38');g.addColorStop(1,'#5a2d12');ctx.beginPath();ctx.arc(c,c,76,0,Math.PI*2);ctx.fillStyle=g;ctx.fill();ctx.strokeStyle='#fff2aa';ctx.lineWidth=4;ctx.stroke();ctx.beginPath();ctx.arc(c,c,54,0,Math.PI*2);ctx.strokeStyle='#572b15';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='#fff8d5';ctx.font='900 22px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('SPIN',c,c+1);ctx.restore();}
const basicDrawWheel=drawWheel,basicDrawPlayerWheel=drawPlayerWheel;drawWheel=()=>{basicDrawWheel();polishWheelCanvas($('wheel'));};drawPlayerWheel=()=>{basicDrawPlayerWheel();polishWheelCanvas($('playerWheel'));};
function spin(){if(!winner||awarded||spinning||!prizes.length)return;unlockSound();if($('manual').checked){award(selectedPrize);return;}spinning=true;window.LuckySound?.wheel();refresh();const selected=Math.floor(Math.random()*prizes.length),step=2*Math.PI/prizes.length,target=-Math.PI/2-(selected+.5)*step;const normalize=x=>((x%(2*Math.PI))+2*Math.PI)%(2*Math.PI);const delta=normalize(target-wheelAngle)+2*Math.PI*6;const initial=wheelAngle,start=performance.now(),duration=4500;let lastSegment=-1;function frame(now){const p=Math.min(1,(now-start)/duration),ease=1-Math.pow(1-p,4);wheelAngle=initial+delta*ease;const segment=Math.floor((wheelAngle+Math.PI/2)/step);if(segment!==lastSegment){window.LuckySound?.wheelTick();lastSegment=segment;}drawWheel();if(p<1)raf=requestAnimationFrame(frame);else{window.LuckySound?.stop();spinning=false;award(selected);}}raf=requestAnimationFrame(frame);}
function next(){if(!winner||!awarded||running||spinning)return;$('prizePopup').close();window.LuckySound?.stop();showScreen('dashboard');winner=null;awarded=false;$('wheelPanel').classList.add('hidden');$('track').replaceChildren();status(players.length>=1&&prizes.length?'Ready for the next '+gameModes[gameMode].label+' round.':'Event finished! Not enough players or prizes for another round.');persist();refresh();updateGameUI();}
function reset(){
 if(!confirm(window.LuckyLanguage?.text('Restart this event from round 1? All configured players and prizes will return. Current results will be archived.')||'Restart this event from round 1? All configured players and prizes will return. Current results will be archived.'))return;
 if(!running&&!spinning&&!winner)save();
 $('prizePopup').close();window.LuckySound?.stop();cancelAnimationFrame(raf);if(countdownTimer)clearInterval(countdownTimer);countdownTimer=null;
 if(history.length)gameArchives.push({finishedAt:new Date().toISOString(),history:history.map(x=>({...x}))});
 players=[...basePlayers];prizes=[...basePrizes];history=[];round=0;winner=null;awarded=false;running=false;spinning=false;wheelAngle=0;selectedPrize=null;
 $('players').value=players.join('\n');$('prizes').value=prizes.join('\n');$('countdown').classList.add('hidden');$('track').replaceChildren();$('confetti').replaceChildren();ui('result','');showScreen('dashboard');$('settings').close();persist();refresh();status('Event restarted. All players and prizes are ready again.');
}
function stopGame(){if(!running&&!spinning)return;running=false;spinning=false;cancelAnimationFrame(raf);raf=0;if(countdownTimer)clearInterval(countdownTimer);countdownTimer=null;window.LuckySound?.stop();$('countdown').classList.add('hidden');$('prizePopup').close();$('track').replaceChildren();$('confetti').replaceChildren();showScreen('dashboard');status('Game stopped. Ready to start again.');refresh();updateGameUI();}

function exportCSV(){const quote=x=>'"'+String(/^[=+@\-\t\r]/.test(String(x))?"'"+x:x).replaceAll('"','""')+'"';const rows=[...gameArchives.flatMap((game,i)=>(game.history||[]).map(x=>[i+1,x.round,x.name,x.prize])),...history.map(x=>[gameArchives.length+1,x.round,x.name,x.prize])];const csv='Game,Round,Winner,Prize\r\n'+rows.map(row=>row.map(quote).join(',')).join('\r\n');const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='ea-lucky-draw-winners.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('save').onclick=save;$('start').onclick=startGame;$('spin').onclick=spin;$('next').onclick=next;$('reset').onclick=reset;$('export').onclick=exportCSV;$('manual').onchange=()=>{persist();refresh();if(winner){ui('spin',$('manual').checked?'🎁 Award Selected Prize':'🎡 Spin for Prize');}};
function loadEvent(saved={}){$('prizePopup').close();
 const strings=x=>Array.isArray(x)?x.filter(v=>typeof v==='string'):[];
 eventName=typeof saved.name==='string'?saved.name:'Main Event';players=strings(saved.players);prizes=strings(saved.prizes);history=Array.isArray(saved.history)?saved.history.filter(x=>x&&typeof x.name==='string'&&typeof x.prize==='string'&&Number.isInteger(x.round)):[];
 basePlayers=Array.isArray(saved.basePlayers)?strings(saved.basePlayers):[...new Set([...players,...history.map(x=>x.name)])];basePrizes=Array.isArray(saved.basePrizes)?strings(saved.basePrizes):[...new Set([...prizes,...history.map(x=>x.prize)])];gameArchives=Array.isArray(saved.gameArchives)?saved.gameArchives:[];
 profiles=Object.create(null);if(saved.profiles&&typeof saved.profiles==='object')for(const [name,p] of Object.entries(saved.profiles))if(p&&['male','female'].includes(p.gender))profiles[name]={gender:p.gender,play:p.play!==false};
 removeWinners=saved.removeWinners!==false;$('keepWinners').checked=!removeWinners;$('manual').checked=!!saved.manual;round=Math.max(Number.isInteger(saved.round)?saved.round:0,...history.map(x=>x.round));winner=typeof saved.winner==='string'?saved.winner:null;winnerIndex=Number.isInteger(saved.winnerIndex)?saved.winnerIndex:0;awarded=!!saved.awarded;selectedPrize=Number.isInteger(saved.selectedPrize)?saved.selectedPrize:null;gameMode=gameModes[saved.gameMode]&&saved.gameMode!=='slots'?saved.gameMode:'run';running=false;spinning=false;updateGameUI();
 $('players').value=players.join('\n');$('prizes').value=prizes.join('\n');$('playerName').value='';ui('playerMessage','');$('track').replaceChildren();ui('result','');showScreen('dashboard');refresh();
 if(winner){if(awarded){openPrize();const last=history[history.length-1];ui('result',last?last.name+' wins '+last.prize+'!':'Prize recorded.');}else showWinner();}
}
function renderEvents(){const select=$('eventSelect');select.replaceChildren(...Object.entries(events).map(([id,event])=>{const option=document.createElement('option');option.value=id;option.textContent=event.name||'Main Event';return option;}));select.value=activeEventId;$('editEventName').value=eventName;}
function stashEvent(){if(!winner&&!running&&!spinning)save();else persist();}
function switchEvent(id){if(running||spinning||!events[id])return;stashEvent();window.LuckySound?.stop();activeEventId=id;loadEvent(events[id]);persist();renderEvents();renderProfiles();$('settings').showModal();status('Selected event: '+eventName);}
function createEvent(){
 if(running||spinning)return;const name=$('newEventName').value.trim();if(!name)return;
 if(Object.values(events).some(e=>e.name.toLowerCase()===name.toLowerCase())){status('An event with this name already exists. Choose it from the list.');return;}
 stashEvent();window.LuckySound?.stop();activeEventId='event-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);loadEvent({name});persist();renderEvents();renderProfiles();$('newEventName').value='';$('settings').showModal();status('Created event: '+name);
}
try{const saved=JSON.parse(localStorage.getItem('luckyRunDraw'));if(saved?.version===2&&saved.events&&typeof saved.events==='object'){for(const [id,event] of Object.entries(saved.events))if(event&&typeof event==='object')events[id]=event;activeEventId=events[saved.activeEventId]?saved.activeEventId:Object.keys(events)[0]||'main';loadEvent(events[activeEventId]);}else loadEvent(saved||{});}catch(e){console.warn('Could not restore saved event',e);loadEvent();}
events[activeEventId]=snapshot();renderEvents();
$('eventSelect').onchange=()=>switchEvent($('eventSelect').value);$('createEvent').onclick=createEvent;
$('newEventName').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();createEvent();}};

function unlockSound(){window.LuckySound?.unlock($('mute').checked);}
function celebrate(){if(winner||activeScreen==='winnerScreen')window.LuckySound?.announceWinner();else window.LuckySound?.victory(false);const box=$('confetti');box.replaceChildren();for(let i=0;i<85;i++){const piece=document.createElement('i');piece.style.cssText='left:'+Math.random()*100+'%;background:'+colors[i%colors.length]+';animation-delay:'+Math.random()*.8+'s;transform:rotate('+Math.random()*360+'deg)';box.append(piece);}setTimeout(()=>box.replaceChildren(),4500);}
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{status('Full-screen unavailable. Use your browser full-screen shortcut (F11).');}};
$('gameTypeOpen').onclick=()=>{if(!running&&!spinning&&!winner){updateGameUI();$('gameType').showModal();}};
$('gameTypeClose').onclick=()=>$('gameType').close();
document.querySelectorAll?.('.game-card').forEach(card=>card.onclick=()=>{if(running||spinning||winner)return;gameMode=card.dataset.game;updateGameUI();persist();$('gameType').close();status(gameModes[gameMode].label+' selected. Add players and prizes, then start the draw.');});

function showScreen(id){activeScreen=id;document.documentElement.classList.toggle('arena-active',id==='raceScreen'||id==='nameScreen'||id==='playerWheelScreen'||id==='specialScreen');document.documentElement.classList.toggle('wheel-active',id==='wheelPanel');['dashboard','raceScreen','nameScreen','playerWheelScreen','specialScreen','winnerScreen','wheelPanel'].forEach(key=>$(key).classList.toggle('hidden',key!==id));window.scrollTo?.({top:0,behavior:'instant'});}
function showWinner(){showScreen('winnerScreen');$('winnerName').textContent=winner;$('winnerAvatar').innerHTML=winnerSVG(winnerIndex,winner);}
function openPrize(){if(!winner)return;showScreen('wheelPanel');$('wheelWinner').textContent=winner;ui('wheelTitle',$('manual').checked?'Your selected prize.':'Spin for your prize.');ui('spin',$('manual').checked?'Award Selected Prize':'Spin for Prize');ui('result',awarded?'Prize recorded. Click Next Round.':$('manual').checked?'Your selected prize: '+prizes[selectedPrize]:'Your prize is one spin away.');drawWheel();refresh();}
$('getPrize').onclick=()=>{openPrize();spin();};
 $('settingsOpen').onclick=()=>{if(!running&&!spinning){ensurePrizeEditor();renderProfiles();renderPrizes();$('settings').showModal();}};
$('settingsClose').onclick=()=>$('settings').close();

function renderProfiles(){
 const container=$('playerProfiles');container.replaceChildren();const won=new Set($('keepWinners').checked?[]:history.map(x=>x.name));
 lines('players').filter(name=>!won.has(name)).forEach((name,i)=>{
  if(!profiles[name])profiles[name]={gender:'male'};
  const row=document.createElement('div');row.className='profile-row';
  const label=document.createElement('input');label.type='text';label.value=name;label.setAttribute('aria-label','Edit player '+name);label.disabled=!!winner||running||spinning;label.onchange=()=>{const renamed=label.value.trim();const names=lines('players');if(!renamed||names.some(n=>n===renamed&&n!==name)){label.value=name;return;}profiles[renamed]={...profiles[name]};delete profiles[name];$('players').value=names.map(n=>n===name?renamed:n).join('\n');commitListEdits();renderProfiles();refresh();ui('playerMessage',renamed+' saved online.');};
  const gender=document.createElement('select');gender.setAttribute('aria-label',name+' player gender');
  ['male','female'].forEach(value=>{const option=document.createElement('option');option.value=value;option.textContent=value==='male'?'M':'F';gender.append(option);});gender.value=profiles[name].gender;
  gender.disabled=!!winner||running||spinning;
  gender.onchange=()=>{profiles[name].gender=gender.value;persist();ui('playerMessage',name+' saved online.');};
  const remove=document.createElement('button');remove.textContent=window.LuckyLanguage?.text('Remove')||'Remove';remove.className='secondary';remove.disabled=!!winner||running||spinning;remove.onclick=()=>{$('players').value=lines('players').filter(n=>n!==name).join('\n');delete profiles[name];commitListEdits();renderProfiles();refresh();ui('playerMessage',name+' removed and saved online.');};const playLabel=document.createElement('label');playLabel.className='play-choice';const play=document.createElement('input');play.type='checkbox';play.checked=profiles[name].play!==false;play.disabled=!!winner||running||spinning;play.setAttribute('aria-label','Include '+name+' in this round');play.onchange=()=>{profiles[name].play=play.checked;persist();refresh();ui('playerMessage',name+' saved online.');};const playText=document.createElement('span');playText.textContent=window.LuckyLanguage?.text('Play')||'Play';playLabel.append(play,playText);row.append(label,gender,remove,playLabel);container.append(row);
 });
}

function ensurePrizeEditor(){
 if($('prizeProfiles'))return;
 const textarea=$('prizes');
 const section=textarea.closest('section');
 textarea.hidden=true;
 if(textarea.previousElementSibling?.tagName==='LABEL')textarea.previousElementSibling.hidden=true;
 const entry=document.createElement('div');entry.className='player-entry';
 entry.innerHTML='<label for="prizeName">Prize name<input id="prizeName" type="text" maxlength="150" placeholder="Enter prize name" autocomplete="off"></label><button id="addPrize" type="button" class="primary">Add</button>';
 const files=document.createElement('div');files.className='player-file-actions';files.innerHTML='<label class="file-label">Import Excel / CSV<input id="importPrizes" type="file" accept=".xlsx,.csv,.tsv"></label>';
 const message=document.createElement('p');message.id='prizeMessage';message.className='hint';message.setAttribute('role','status');
 const list=document.createElement('div');list.id='prizeProfiles';list.className='player-profiles';
 section.insertBefore(entry,textarea);section.insertBefore(files,textarea);section.insertBefore(message,textarea);section.insertBefore(list,textarea);
 $('addPrize').onclick=()=>{const value=$('prizeName').value.trim();if(!value)return;const values=lines('prizes');$('prizes').value=[...values,value].join('\n');$('prizeName').value='';renderPrizes();refresh();};
 $('prizeName').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('addPrize').click();}};
 $('importPrizes').onchange=()=>importPrizeFile($('importPrizes').files?.[0]);
}
function renderPrizes(){
 ensurePrizeEditor();$('addPrize').disabled=!!winner||running||spinning;$('prizeName').disabled=!!winner||running||spinning;$('importPrizes').disabled=!!winner||running||spinning;const container=$('prizeProfiles');container.replaceChildren();
 lines('prizes').forEach((prize,index)=>{const row=document.createElement('div');row.className='profile-row';const input=document.createElement('input');input.type='text';input.value=prize;input.setAttribute('aria-label','Edit prize '+prize);input.disabled=!!winner||running||spinning;input.onchange=()=>{const value=input.value.trim(),values=lines('prizes');if(!value){input.value=prize;return;}values[index]=value;$('prizes').value=values.join('\n');renderPrizes();};const remove=document.createElement('button');remove.textContent=window.LuckyLanguage?.text('Remove')||'Remove';remove.className='secondary';remove.disabled=!!winner||running||spinning;remove.onclick=()=>{const values=lines('prizes');values.splice(index,1);$('prizes').value=values.join('\n');renderPrizes();refresh();};row.append(input,remove);container.append(row);});
}
$('prizes').oninput=renderPrizes;
$('players').oninput=renderProfiles;

$('keepWinners').onchange=()=>{
 if(running||spinning||winner)return;
 const names=lines('players');const won=new Set(history.map(x=>x.name));
 $('players').value=($('keepWinners').checked?[...new Set([...names,...won])]:names.filter(name=>!won.has(name))).join('\n');
 renderProfiles();
};
function winnerSVG(i,name){
 const female=profiles[name]?.gender==='female';
 const christmas=visualTheme==='christmas';
 const palettes=christmas?[['#d82f43','#86162a','#fff5df'],['#168553','#0b5033','#ffe477'],['#df4250','#8c1828','#fff5df'],['#249b65','#11613f','#ffe477'],['#c72439','#771124','#fff5df']]:[['#e76f9a','#8f294f','#f8c8d8'],['#6c8fe8','#294b9b','#cad8ff'],['#8c6bd8','#4d328f','#ded1ff'],['#2eaa8b','#176653','#bcebdd'],['#df8b45','#8d481f','#ffe0bd']];
 const [shirt,dark,accent]=palettes[i%palettes.length];
 return `<svg class="front-winner chibi-winner ${female?'chibi-female':'chibi-male'}" viewBox="0 0 200 240" role="img" aria-label="Cute ${female?'female':'male'} Christmas winner jumping and cheering" xmlns="http://www.w3.org/2000/svg">
 <g class="winner-sparkles" aria-hidden="true"><path class="spark spark-a" d="M24 58v18M15 67h18"/><path class="spark spark-b" d="M172 77v20M162 87h20"/><path class="spark spark-c" d="M38 130v13M31 136h14"/><circle class="spark-dot dot-a" cx="163" cy="132" r="4"/><circle class="spark-dot dot-b" cx="27" cy="103" r="3"/></g>
 <ellipse class="chibi-shadow" cx="100" cy="225" rx="48" ry="9" fill="#421018" opacity=".22"/>
 <g class="chibi-body">
  <g class="chibi-arm arm-left"><path d="M72 133 Q49 133 35 111" fill="none" stroke="${shirt}" stroke-width="18" stroke-linecap="round"/><circle cx="31" cy="106" r="10" fill="#f3c4a2"/><path d="M25 105q5-13 11-1M29 101l-1-9M34 103l4-8" fill="none" stroke="#f3c4a2" stroke-width="5" stroke-linecap="round"/></g>
  <g class="chibi-arm arm-right"><path d="M128 133 Q151 133 165 111" fill="none" stroke="${shirt}" stroke-width="18" stroke-linecap="round"/><circle cx="169" cy="106" r="10" fill="#f3c4a2"/><path d="M175 105q-5-13-11-1M171 101l1-9M166 103l-4-8" fill="none" stroke="#f3c4a2" stroke-width="5" stroke-linecap="round"/></g>
  <path d="M78 183l-6 34M122 183l6 34" stroke="${dark}" stroke-width="18" stroke-linecap="round"/>
  <path d="M61 214q11-5 22 0l-2 11H55q-3-7 6-11M139 214q-11-5-22 0l2 11h26q3-7-6-11" fill="#fff9e9" stroke="${dark}" stroke-width="3"/>
  <path d="M66 125q34-18 68 0l-8 66q-26 12-52 0z" fill="${shirt}" stroke="${dark}" stroke-width="3"/>
  <path d="M70 149h60M76 177h48" stroke="${accent}" stroke-width="6" stroke-linecap="round" opacity=".9"/>
  ${female?`<path d="M72 177q28 12 56 0l13 25q-41 15-82 0z" fill="${shirt}" stroke="${dark}" stroke-width="3"/><path d="M68 194q32 12 64 0" fill="none" stroke="${accent}" stroke-width="5"/>`:`<path d="M75 183h50l3 22-28-4-28 4z" fill="${dark}"/><path d="M100 184v18" stroke="${accent}" stroke-width="3"/>`}
  <circle cx="100" cy="94" r="58" fill="#3b2928" opacity=".18"/>
  ${female?'<path d="M49 93q-1-60 51-60t51 60v34q-10 10-22 13l-5-48H76l-5 48q-13-4-22-13z" fill="#4a3029"/>':'<path d="M51 85q4-52 49-52t49 52q-14-22-32-27-27 19-66 27" fill="#49312b"/>'}
  <ellipse cx="100" cy="91" rx="51" ry="53" fill="#f3c4a2" stroke="#b96d58" stroke-width="2"/>
  <g class="chibi-face"><g class="chibi-eyes"><ellipse cx="79" cy="88" rx="8" ry="11" fill="#2b2428"/><ellipse cx="121" cy="88" rx="8" ry="11" fill="#2b2428"/><circle cx="76" cy="84" r="3" fill="#fff"/><circle cx="118" cy="84" r="3" fill="#fff"/></g><ellipse cx="69" cy="105" rx="11" ry="6" fill="#ee8290" opacity=".7"/><ellipse cx="131" cy="105" rx="11" ry="6" fill="#ee8290" opacity=".7"/><path d="M84 108q16 20 32 0" fill="#9f4050" stroke="#71303c" stroke-width="2" stroke-linecap="round"/><path d="M91 113q9 5 18 0" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g>
  <g class="chibi-hat"><path d="M50 56q10-42 54-43 37 0 63 31-24-7-36 9-36-16-75 10z" fill="#d82f43" stroke="#8b1729" stroke-width="3"/><path d="M53 58q40-17 80-3" fill="none" stroke="#fff9e9" stroke-width="13" stroke-linecap="round"/><circle class="hat-pom" cx="166" cy="44" r="13" fill="#fff9e9"/></g>
 </g>
 </svg>`;
}

// Integrating positive, alternating speeds keeps every runner moving forward.
function raceProgress(p,index,winningIndex,earlyLeader){
 p=Math.max(0,Math.min(1,p));
 const cycles=index===winningIndex||index===earlyLeader?2:2+(index%3);
 const phase=index===winningIndex?0:index===earlyLeader?Math.PI:(index*2.399963229728653+round*.73)%(2*Math.PI);
 const omega=2*Math.PI*cycles;
 // A minimum of 40% pace prevents near-stops, including at the finish.
 const paced=p+.6/omega*(Math.sin(omega*p+phase)-Math.sin(phase));
 const finish=index===winningIndex?1:.94-(index%4)*.012;
 return p===1?finish:Math.max(0,finish*paced);
}
function addPlayer(){
 if(running||spinning||winner)return;
 const name=$('playerName').value.trim(),names=lines('players');
 if(!name){ui('playerMessage','Enter a player name.');return;}
 if(/[\r\n]/.test(name)||names.includes(name)){ui('playerMessage','Use a unique player name.');return;}
 if(!$('keepWinners').checked&&history.some(x=>x.name===name)){ui('playerMessage','This player already won. Enable Winners can play again to include them.');return;}
 profiles[name]={gender:$('playerGender').value==='female'?'female':'male'};
 $('players').value=[...names,name].join('\n');$('playerName').value='';commitListEdits();ui('playerMessage',name+' added and saved online.');renderProfiles();refresh();$('playerName').focus?.();
}
$('addPlayer').onclick=addPlayer;
$('playerName').onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();addPlayer();}};

$('mute').onchange=()=>{window.LuckySound?.setMuted($('mute').checked);};


function showPrizePopup(prize){$('prizePopupName').textContent=prize;ui('prizePopupWinner',winner+' wins');$('prizePopupClose').textContent='Back to '+gameModes[gameMode].label;$('prizePopupNext').textContent='Next '+gameModes[gameMode].label+' Round';if(document.fullscreenElement)$('prizePopup').show();else $('prizePopup').showModal();}
$('prizePopupClose').onclick=()=>{if(awarded)next();else{window.LuckySound?.stop();$('prizePopup').close();}};
$('prizePopupNext').onclick=next;

function renameEvent(){
 if(running||spinning)return;
 const name=$('editEventName').value.trim();
 if(!name){status('Enter an event name.');return;}
 if(Object.entries(events).some(([id,event])=>id!==activeEventId&&event.name.toLowerCase()===name.toLowerCase())){status('Another event already uses this name.');return;}
 eventName=name;persist();renderEvents();refresh();status('Event renamed to '+name+'.');
}
$('renameEvent').onclick=renameEvent;
$('editEventName').onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();renameEvent();}};

const dashboardEyebrow=document.querySelector?.('#dashboard .eyebrow');if(dashboardEyebrow)dashboardEyebrow.textContent='LUCKY DRAW';
document.querySelector?.('.game-card[data-game="slots"]')?.remove();if(gameMode==='slots')gameMode='run';
const themeLabel=document.createElement('label');themeLabel.className='theme-control';themeLabel.textContent='Theme';const themeSelect=document.createElement('select');themeSelect.id='themeSelect';[['neon','Neon'],['christmas','Christmas']].forEach(([value,label])=>{const option=document.createElement('option');option.value=value;option.textContent=label;themeSelect.append(option);});themeSelect.value=visualTheme;themeLabel.append(themeSelect);document.querySelector?.('.language-controls')?.append(themeLabel);themeSelect.onchange=()=>{visualTheme=themeSelect.value==='christmas'?'christmas':'neon';try{localStorage.setItem('eaLuckyDrawTheme',visualTheme);}catch{}applyVisualTheme();if(winner)showWinner();status((visualTheme==='christmas'?'Christmas':'Neon')+' theme applied.');};
const volumeControl=document.createElement('label');volumeControl.className='sound volume-control';volumeControl.innerHTML='Volume <input id="volumeControl" type="range" min="0" max="1" step="0.01" value="0.8" aria-label="Volume">';document.querySelector?.('.topbar nav')?.append(volumeControl);$('volumeControl')?.addEventListener?.('input',()=>window.LuckySound?.setVolume($('volumeControl').value));
const stopButton=document.createElement('button');stopButton.id='stopGame';stopButton.className='secondary';stopButton.textContent='Stop';stopButton.disabled=true;document.querySelector?.('.topbar nav')?.append(stopButton);stopButton.onclick=stopGame;
const exitFullscreenButton=document.createElement('button');exitFullscreenButton.id='exitFullscreen';exitFullscreenButton.className='secondary';exitFullscreenButton.textContent='×';exitFullscreenButton.setAttribute('aria-label','Exit fullscreen');exitFullscreenButton.title='Exit fullscreen';document.querySelector?.('.topbar nav')?.append(exitFullscreenButton);exitFullscreenButton.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();}catch{}};
const presentationTopbar=document.querySelector?.('.topbar');document.addEventListener?.('fullscreenchange',()=>{if(!presentationTopbar)return;if(document.fullscreenElement)document.body.append(presentationTopbar);else document.querySelector?.('main.app')?.prepend(presentationTopbar);});
loadAvailability();
const adminButton=document.createElement('button');adminButton.id='adminOpen';adminButton.className='secondary';adminButton.textContent='Admin';if($('settingsOpen').insertAdjacentElement)$('settingsOpen').insertAdjacentElement('afterend',adminButton);else document.querySelector?.('.topbar nav')?.append(adminButton);
const adminDialog=document.createElement('dialog');adminDialog.id='admin';adminDialog.className='admin-dialog';
const adminHeading=document.createElement('div');adminHeading.className='settings-heading';const adminTitle=document.createElement('h2');adminTitle.textContent='License & Availability';const adminClose=document.createElement('button');adminClose.className='secondary';adminClose.textContent='✕';adminClose.setAttribute('aria-label','Close admin');adminHeading.append(adminTitle,adminClose);
const adminLogin=document.createElement('section');adminLogin.className='admin-login';const licenseLabel=document.createElement('label');licenseLabel.textContent='License code';const licenseInput=document.createElement('input');licenseInput.type='password';licenseInput.placeholder='Enter license code';licenseInput.autocomplete='off';licenseLabel.append(licenseInput);const licenseUnlock=document.createElement('button');licenseUnlock.className='primary';licenseUnlock.textContent='Unlock Admin';const licenseMessage=document.createElement('p');licenseMessage.className='hint';adminLogin.append(licenseLabel,licenseUnlock,licenseMessage);
const adminControls=document.createElement('section');adminControls.className='admin-controls hidden';const availabilityHint=document.createElement('p');availabilityHint.className='hint';availabilityHint.textContent='Choose the final date when this lucky draw may be used. Leave it empty for no expiry.';const untilLabel=document.createElement('label');untilLabel.textContent='Available until';const untilInput=document.createElement('input');untilInput.type='date';untilLabel.append(untilInput);const saveAvailability=document.createElement('button');saveAvailability.className='primary';saveAvailability.textContent='Save End Date';const availabilityMessage=document.createElement('p');availabilityMessage.className='hint';adminControls.append(availabilityHint,untilLabel,saveAvailability,availabilityMessage);adminDialog.append(adminHeading,adminLogin,adminControls);document.querySelector?.('main')?.append(adminDialog);
adminButton.onclick=()=>{licenseInput.value='';licenseMessage.textContent='';adminLogin.classList.remove('hidden');adminControls.classList.add('hidden');adminDialog.showModal();licenseInput.focus?.();};adminClose.onclick=()=>adminDialog.close();
function unlockAdmin(){if(licenseInput.value!=='Eileen6174'){licenseMessage.textContent='Invalid license code.';licenseInput.select?.();return;}if(availability.until&&todayLocal()>availability.until)availability.until='';availability.licensed=true;try{localStorage.setItem('eaLuckyDrawAvailability',JSON.stringify(availability));}catch{}untilInput.value=availability.until;adminLogin.classList.add('hidden');adminControls.classList.remove('hidden');availabilityMessage.textContent=availabilityState().message;refresh();updateGameUI();}
licenseUnlock.onclick=unlockAdmin;licenseInput.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();unlockAdmin();}};
saveAvailability.onclick=()=>{availability={licensed:true,until:untilInput.value};try{localStorage.setItem('eaLuckyDrawAvailability',JSON.stringify(availability));}catch{}const access=availabilityState();availabilityMessage.textContent='Saved. '+access.message;refresh();updateGameUI();status(access.message);};
const licenseMemo=document.createElement('p');licenseMemo.id='licenseMemo';licenseMemo.className='hint';const gameIntro=$('gameIntro');if(gameIntro.insertAdjacentElement)gameIntro.insertAdjacentElement('afterend',licenseMemo);else $('dashboard').append(licenseMemo);
setInterval(()=>{stopButton.disabled=!(running||spinning);const access=availabilityState();licenseMemo.textContent=access.open?'✓ License activated. '+access.message:'⚠ License must be activated before you can play. '+access.message;if(!access.open&&!running&&!spinning)$('start').disabled=true;},200);
window.LuckyLanguage?.onChange(()=>{refresh();renderProfiles();});
if(typeof navigator!=='undefined'&&'serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{});

function runningJointPose(phase){
 const t=((phase%1)+1)%1;
 const interpolate=values=>{const scaled=t*4,index=Math.floor(scaled),mix=scaled-index;return values[index]+(values[(index+1)%4]-values[index])*mix;};
 return {hip:interpolate([-36,-10,32,12]),knee:interpolate([58,6,16,110]),ankle:interpolate([-15,8,-24,-32]),arm:38*Math.cos(t*Math.PI*2),elbow:-6+18*Math.cos(t*Math.PI*2)};
}
function animateRunnerFeet(runner,dt,rate){
 runner.gaitPhase+=dt*rate/.72;
 for(const [side,offset] of [['front',0],['back',.5]]){
  const pose=runningJointPose(runner.gaitPhase+offset),joints=runner.joints[side];
  const rotate=(element,angle,x,y)=>{if(element){element.style.transformOrigin=x+'px '+y+'px';element.style.transform='rotate('+angle.toFixed(2)+'deg)';}};
  rotate(joints.leg,pose.hip,50,66);rotate(joints.knee,pose.knee,50,94);rotate(joints.foot,pose.ankle,50,121);rotate(joints.arm,pose.arm,52,35);rotate(joints.elbow,pose.elbow,52,53);
 }
}

async function importPlayerFile(file){
 if(!file||importBusy||running||spinning||winner)return;
 const eventId=activeEventId;importBusy=true;refresh();
 try{
  const imported=await window.PlayerFiles.read(file);
  if(eventId!==activeEventId||running||spinning||winner){ui('playerMessage','Event changed. Please import again.');return;}
  const names=lines('players'),known=new Set(names),won=new Set($('keepWinners').checked?[]:history.map(x=>x.name));let added=0,skipped=0;
  for(const player of imported){if(known.has(player.name)||won.has(player.name)){skipped++;continue;}names.push(player.name);known.add(player.name);profiles[player.name]={gender:player.gender};added++;}
  $('players').value=names.join('\n');commitListEdits();renderProfiles();refresh();ui('playerMessage',added+' player(s) imported, '+skipped+' skipped. Saved automatically.');
 }catch(error){ui('playerMessage',error.message||'Could not import this file.');}
 finally{importBusy=false;$('importPlayers').value='';refresh();}
}
async function importPrizeFile(file){
 if(!file||running||spinning||winner)return;
 try{
  let rows;if(/\.xlsx$/i.test(file.name))rows=await window.PlayerFiles.xlsxRows(await file.arrayBuffer());
  else {const text=(await file.text()).replace(/^\ufeff/,'');for(const delimiter of [',',';','\t']){try{const candidate=window.PlayerFiles.csvRows(text,delimiter);if(candidate.length){rows=candidate;break;}}catch{}}}
  if(!rows?.length)throw Error('The file is empty.');
  const first=rows.findIndex(row=>row.some(x=>String(x??'').trim()));if(first<0)throw Error('The file is empty.');
  const header=rows[first].map(x=>String(x??'').trim().toLowerCase()),column=header.findIndex(x=>['prize','prize name','name','item','reward',' hadiah'].includes(x));
  const start=column>=0?first+1:first;const values=lines('prizes');let added=0,skipped=0;
  for(let i=start;i<rows.length;i++){const value=String(rows[i][column>=0?column:0]??'').trim();if(!value){continue;}values.push(value);added++;}
  $('prizes').value=values.join('\n');commitListEdits();renderPrizes();refresh();ui('prizeMessage',added+' prize(s) imported, '+skipped+' skipped. Saved automatically.');
 }catch(error){ui('prizeMessage',error.message||'Could not import this file.');}
 finally{$('importPrizes').value='';}
}
function downloadPlayerCSV(template=false){
 const quote=value=>'"'+String(/^[=+@\-\t\r]/.test(value)?"'"+value:value).replaceAll('"','""')+'"';
 const rows=template?[['Ali','M'],['Siti','F']]:lines('players').map(name=>[name,profiles[name]?.gender==='female'?'F':'M']);
 const blob=new Blob(['\ufeffName,Sex\r\n'+rows.map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=template?'player-template.csv':'event-players.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('importPlayers').onchange=()=>importPlayerFile($('importPlayers').files?.[0]);
$('exportPlayers').onclick=()=>downloadPlayerCSV();$('playerTemplate').onclick=()=>downloadPlayerCSV(true);
