(() => {
  'use strict';
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const el = (id) => document.getElementById(id);
  const GLYPH = {king:'♚',queen:'♛',rook:'♜',bishop:'♝',knight:'♞',pawn:'♟'};
  const TYPE = {K:'king',Q:'queen',R:'rook',B:'bishop',N:'knight',P:'pawn'};
  const ROUND_SECONDS = 8;
  const COLORS = {ivory:'#eff0d9',onyx:'#a8b5a4',lime:'#d7fa7e',amber:'#edbd72'};
  let W=0,H=0,dpr=1,cell=30,ox=0,oy=0, boardW=0,boardH=0;
  let pieces=[], balls=[], selected=null, legal=[], whiteMoves=3, blackMoves=0, round=1, timer=ROUND_SECONDS;
  let scoreWhite=0,scoreBlack=0,gameOver=false, toastTimer=0, soundOn=false, audio=null;
  let lastTime=performance.now(), particles=[],shake=0;
  const startPos=(side,type,x,y)=>({id:side+'-'+type+'-'+x+'-'+y,side,type,x,y,fx:x,fy:y,fromX:x,fromY:y,moveAt:1,facingX:0,facingY:side==='white'?-1:1,knock:0,stun:0,glow:0});
  function freshGame(){
    pieces=[]; const back=['rook','knight','bishop','queen','king','bishop','knight','rook'];
    for(let x=0;x<8;x++){pieces.push(startPos('black',back[x],x,0));pieces.push(startPos('black','pawn',x,1));pieces.push(startPos('white','pawn',x,14));pieces.push(startPos('white',back[x],x,15));}
    balls=[{side:'white',x:3.35,y:7.55,vx:0,vy:0,r:.19,trail:[],pulse:0},{side:'black',x:4.65,y:8.45,vx:0,vy:0,r:.19,trail:[],pulse:0}];
    selected=null;legal=[];whiteMoves=3;blackMoves=0;round=1;timer=ROUND_SECONDS;scoreWhite=0;scoreBlack=0;gameOver=false;particles=[];shake=0;
    el('resultOverlay').classList.add('hidden');el('phaseLabel').textContent='KICKOFF · WHITE TO PLAY';updateHUD();
  }
  function resize(){
    const r=canvas.getBoundingClientRect(); if(!r.width||!r.height)return;
    dpr=Math.min(window.devicePixelRatio||1,2);W=r.width;H=r.height;canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
    cell=Math.min((W-28)/8,(H-24)/16,56);cell=Math.max(15,cell);boardW=cell*8;boardH=cell*16;ox=(W-boardW)/2;oy=(H-boardH)/2;
  }
  function toScreen(x,y){return {x:ox+x*cell,y:oy+y*cell};}
  function fromScreen(px,py){return {x:Math.floor((px-ox)/cell),y:Math.floor((py-oy)/cell)};}
  function at(x,y){return pieces.find(p=>p.x===x&&p.y===y);}
  function inBoard(x,y){return x>=0&&x<8&&y>=0&&y<16;}
  function clearPath(a,b){const dx=Math.sign(b.x-a.x),dy=Math.sign(b.y-a.y);let x=a.x+dx,y=a.y+dy;while(x!==b.x||y!==b.y){if(at(x,y))return false;x+=dx;y+=dy;}return true;}
  function movesFor(p){
    if(p.knock>0||p.stun>0)return [];
    const out=[],add=(x,y,captureOnly=false)=>{if(!inBoard(x,y))return false;const target=at(x,y);if(target&&target.side===p.side)return false;if(target&&target.type==='king')return false;if(captureOnly&&!target)return true;if(target&&p.type==='pawn'&&Math.abs(x-p.x)!==1)return false;out.push({x,y,capture:!!target});return !target;};
    const dxs=[-1,0,1],dys=[-1,0,1];
    if(p.type==='pawn'){
      const d=p.side==='white'?-1:1,oneY=p.y+d;
      if(inBoard(p.x,oneY)&&!at(p.x,oneY)){add(p.x,oneY);const home=p.side==='white'?14:1;if(p.y===home&&!at(p.x,p.y+2*d))add(p.x,p.y+2*d);}
      for(const dx of [-1,1]){const t=at(p.x+dx,oneY);if(t&&t.side!==p.side)add(p.x+dx,oneY);}
    }else if(p.type==='knight'){
      for(const [dx,dy] of [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]])add(p.x+dx,p.y+dy);
    }else{
      let dirs=[];
      if(p.type==='rook'||p.type==='queen')dirs.push([1,0],[-1,0],[0,1],[0,-1]);
      if(p.type==='bishop'||p.type==='queen')dirs.push([1,1],[1,-1],[-1,1],[-1,-1]);
      if(p.type==='king')dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
      for(const [dx,dy] of dirs){for(let n=1;n<=(p.type==='king'?1:16);n++){const x=p.x+dx*n,y=p.y+dy*n;if(!inBoard(x,y))break;const dest=at(x,y);if(dest&&(dest.side===p.side||dest.type==='king'))break;out.push({x,y,capture:!!dest});if(dest)break;}}
    }
    return out;
  }
  function updateHUD(){
    el('whiteScore').textContent=scoreWhite;el('blackScore').textContent=scoreBlack;el('period').textContent='ROUND '+String(round).padStart(2,'0');
    el('movesCount').textContent=whiteMoves+' / 3';const pips=[...el('pips').children];pips.forEach((p,i)=>p.classList.toggle('used',i>=whiteMoves));
    const secs=Math.max(0,timer);el('timerText').textContent=secs.toFixed(1)+'s';el('timerBar').style.width=(secs/ROUND_SECONDS*100)+'%';
    if(gameOver)return;
    if(!whiteMoves)el('statusText').textContent='Orders sent. Watch the play unfold.';
    else if(selected)el('statusText').textContent=selected.type.toUpperCase()+' selected · choose a glowing square.';
    else el('statusText').textContent='Select a piece to see its chess moves.';
  }
  function say(text){const t=el('toast');t.textContent=text;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),1500);}
  function tone(freq,duration=.09,type='sine',volume=.035){if(!soundOn)return;try{audio=audio||new(window.AudioContext||window.webkitAudioContext)();const o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(volume,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+duration);}catch(_){}}
  function choosePiece(p){if(p.actedRound===round){say('That piece has already moved this phase.');return;}selected=p;legal=movesFor(p);updateHUD();}
  function playerMove(p,m){
    if(gameOver||whiteMoves<=0)return;
    const old={x:p.x,y:p.y};const target=at(m.x,m.y);
    if(target&&target.side!=='white'){pieces=pieces.filter(q=>q!==target);say('A clean capture.');tone(260,.12,'triangle');}
    p.fromX=p.x;p.fromY=p.y;p.x=m.x;p.y=m.y;p.moveAt=0;p.actedRound=round;p.facingX=Math.sign(p.x-old.x);p.facingY=Math.sign(p.y-old.y);p.glow=.6;
    const ball=balls.find(b=>b.side==='white');const before=Math.hypot(ball.x-(old.x+.5),ball.y-(old.y+.5));const after=Math.hypot(ball.x-(p.x+.5),ball.y-(p.y+.5));
    if(Math.min(before,after)<1.42){kick(ball,p.x-old.x,p.y-old.y);say('STRIKE! Your piece has driven the ball.');}
    whiteMoves--;selected=null;legal=[];updateHUD();
  }
  function kick(ball,dx,dy){
    let n=Math.hypot(dx,dy)||1;dx/=n;dy/=n;ball.vx=dx*7.8;ball.vy=dy*7.8;ball.pulse=.4;shake=Math.max(shake,2);tone(180,.18,'triangle',.06);
    for(let i=0;i<7;i++)particles.push({x:ball.x,y:ball.y,vx:dx*(Math.random()*1.7),vy:dy*(Math.random()*1.7),life:.4+Math.random()*.3,side:ball.side});
  }
  function onCanvasClick(e){
    if(gameOver)return;const rect=canvas.getBoundingClientRect();const {x,y}=fromScreen(e.clientX-rect.left,e.clientY-rect.top);if(!inBoard(x,y))return;
    const p=at(x,y);
    if(selected){const m=legal.find(a=>a.x===x&&a.y===y);if(m){playerMove(selected,m);return;}if(p&&p.side==='white'&&whiteMoves){choosePiece(p);return;}selected=null;legal=[];updateHUD();return;}
    if(p&&p.side==='white'&&whiteMoves)choosePiece(p);
  }
  function botMove(){
    const candidates=[];const ownBall=balls.find(b=>b.side==='black'),enemyBall=balls.find(b=>b.side==='white');
    for(const p of pieces.filter(q=>q.side==='black'&&q.type!=='king'&&q.actedRound!==round))for(const m of movesFor(p)){
      const dx=m.x-p.x,dy=m.y-p.y,dist=Math.hypot(ownBall.x-(p.x+.5),ownBall.y-(p.y+.5)),after=Math.hypot(ownBall.x-(m.x+.5),ownBall.y-(m.y+.5));let s=Math.random()*.7;
      if(dist<1.42)s+=dy>0?9:dy<0?-2:1;
      else s+=(dist-after)*3.1+(dy>0?.38:0);
      if(Math.min(dist,after)<1.5)s+=dy>0?4:-1.5;
      const king=pieces.find(q=>q.side==='white'&&q.type==='king');if(king){const prev=Math.hypot(king.x-p.x,king.y-p.y),next=Math.hypot(king.x-m.x,king.y-m.y);s+=(prev-next)*.2;}
      if(m.capture)s+=2.4;
      const danger=Math.hypot(enemyBall.x-(m.x+.5),enemyBall.y-(m.y+.5));if(danger<1.2)s-=2;
      candidates.push({p,m,s});
    }
    if(!candidates.length)return false;candidates.sort((a,b)=>b.s-a.s);const top=candidates.filter(c=>c.s>candidates[0].s-1.6);const pick=top[Math.floor(Math.random()*Math.min(3,top.length))];
    const {p,m}=pick,oldX=p.x,oldY=p.y,target=at(m.x,m.y);if(target)pieces=pieces.filter(q=>q!==target);
    p.fromX=p.x;p.fromY=p.y;p.x=m.x;p.y=m.y;p.moveAt=0;p.actedRound=round;p.facingX=Math.sign(m.x-oldX);p.facingY=Math.sign(m.y-oldY);p.glow=.45;
    const d=Math.hypot(ownBall.x-(oldX+.5),ownBall.y-(oldY+.5)),a=Math.hypot(ownBall.x-(p.x+.5),ownBall.y-(p.y+.5));if(Math.min(d,a)<1.42)kick(ownBall,m.x-oldX,m.y-oldY);
    blackMoves++;return true;
  }
  function beginRound(){round++;whiteMoves=3;blackMoves=0;timer=ROUND_SECONDS;selected=null;legal=[];el('phaseLabel').textContent='LIVE PHASE · WHITE TO PLAY';updateHUD();say('New phase · three fresh orders.');}
  function scoreGoal(ball,king){
    if(ball.side==='white')scoreWhite++;else scoreBlack++;ball.vx=ball.vy=0;ball.x=3.45+(ball.side==='black'?1.1:0);ball.y=7.65+(ball.side==='black'?.7:0);ball.pulse=1;shake=8;
    for(let i=0;i<30;i++)particles.push({x:king.x+.5,y:king.y+.5,vx:(Math.random()-.5)*5,vy:(Math.random()-.5)*5,life:.5+Math.random()*.8,side:ball.side});
    tone(ball.side==='white'?560:260,.5,'sawtooth',.06);say((ball.side==='white'?'IVORY':'ONYX')+' STRIKES THE KING!');updateHUD();
    if(scoreWhite>=3||scoreBlack>=3){gameOver=true;el('resultTitle').textContent=scoreWhite>=3?'IVORY WINS':'ONYX WINS';el('resultMessage').textContent=scoreWhite>=3?'Three precise strikes. The crown is yours.':'The onyx side found its line. Rematch?';el('resultOverlay').classList.remove('hidden');}
  }
  function updateBall(b,dt){
    b.pulse=Math.max(0,b.pulse-dt);const speed=Math.hypot(b.vx,b.vy);if(speed>.02){b.trail.unshift({x:b.x,y:b.y,life:1});if(b.trail.length>9)b.trail.pop();}b.trail.forEach(t=>t.life-=dt*1.6);b.trail=b.trail.filter(t=>t.life>0);
    b.x+=b.vx*dt;b.y+=b.vy*dt;const friction=Math.pow(.986,dt*60);b.vx*=friction;b.vy*=friction;
    const minX=.36,maxX=7.64,minY=.35,maxY=15.65;
    if(b.x<minX){b.x=minX;b.vx=Math.abs(b.vx)*.82;tone(110,.05,'sine',.02);}if(b.x>maxX){b.x=maxX;b.vx=-Math.abs(b.vx)*.82;tone(110,.05,'sine',.02);}
    if(b.y<minY){b.y=minY;b.vy=Math.abs(b.vy)*.8;}if(b.y>maxY){b.y=maxY;b.vy=-Math.abs(b.vy)*.8;}
    for(const p of pieces){
      const cx=p.x+.5,cy=p.y+.5,dx=b.x-cx,dy=b.y-cy,dist=Math.hypot(dx,dy),min=.49;
      if(dist>=min||dist===0)continue;const nx=dx/dist,ny=dy/dist,impact=-(b.vx*nx+b.vy*ny);b.x=cx+nx*min;b.y=cy+ny*min;
      if(impact>0){b.vx+=2*impact*nx;b.vy+=2*impact*ny;b.vx*=.66;b.vy*=.66;const fromBehind=(b.vx* -nx*p.facingX+b.vy* -ny*p.facingY)<0;
        if(p.type==='king'&&p.side!==b.side&&Math.hypot(b.vx,b.vy)>1.05){scoreGoal(b,p);return;}
        if(Math.hypot(b.vx,b.vy)>2.0&&fromBehind){p.knock=2.2;p.stun=2.2;shake=Math.max(shake,2);say(p.type==='king'?'King rattled!':'Weak point hit · piece down!');tone(95,.22,'square',.045);}
        else if(Math.hypot(b.vx,b.vy)>1.8){p.stun=Math.max(p.stun,.45);}
      }
    }
    for(const other of balls){if(other===b)continue;const dx=b.x-other.x,dy=b.y-other.y,d=Math.hypot(dx,dy);if(d<.4&&d>0){const nx=dx/d,ny=dy/d;const approach=(b.vx-other.vx)*nx+(b.vy-other.vy)*ny;if(approach<0){b.vx-=approach*nx;b.vy-=approach*ny;other.vx+=approach*nx;other.vy+=approach*ny;}}}
  }
  function update(dt,now){
    if(!gameOver){timer-=dt;const elapsed=ROUND_SECONDS-timer;if(blackMoves<3&&elapsed>.9+blackMoves*2.15)botMove();if(timer<=0)beginRound();}
    pieces.forEach(p=>{p.moveAt=Math.min(1,p.moveAt+dt*5.7);p.fx=p.fromX+(p.x-p.fromX)*ease(p.moveAt);p.fy=p.fromY+(p.y-p.fromY)*ease(p.moveAt);p.knock=Math.max(0,p.knock-dt);p.stun=Math.max(0,p.stun-dt);p.glow=Math.max(0,p.glow-dt);});
    for(const b of balls)updateBall(b,dt);
    particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;p.vx*=.98;p.vy*=.98;});particles=particles.filter(p=>p.life>0);shake*=Math.pow(.08,dt);
    updateHUD();draw(now);
  }
  function ease(t){return 1-Math.pow(1-t,3);}
  function roundRect(x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r);}
  function draw(now){
    ctx.clearRect(0,0,W,H);const jitter=shake>0.15?(Math.random()-.5)*shake:0;ctx.save();ctx.translate(jitter,0);
    // Pitch shadow and raised edge.
    ctx.fillStyle='rgba(0,0,0,.32)';roundRect(ox-6,oy-1,boardW+12,boardH+13,9);ctx.fill();ctx.fillStyle='#182a24';roundRect(ox-3,oy-3,boardW+6,boardH+9,7);ctx.fill();
    for(let y=0;y<16;y++)for(let x=0;x<8;x++){
      const px=ox+x*cell,py=oy+y*cell;ctx.fillStyle=(Math.floor(y/2)%2===0?'#266042':'#22563e');ctx.fillRect(px,py,cell,cell);
      if((x+y)%2===0){ctx.fillStyle='rgba(184,216,131,.045)';ctx.fillRect(px,py,cell,cell);}
      // subtle alternating mowing bands
      if(y%4===0){ctx.fillStyle='rgba(213,234,157,.018)';ctx.fillRect(px,py,cell,cell);}
    }
    // Pitch boundary and football markings.
    ctx.strokeStyle='rgba(223,239,196,.35)';ctx.lineWidth=Math.max(1,cell*.025);ctx.strokeRect(ox+cell*.22,oy+cell*.22,boardW-cell*.44,boardH-cell*.44);
    ctx.beginPath();ctx.moveTo(ox,oy+boardH/2);ctx.lineTo(ox+boardW,oy+boardH/2);ctx.stroke();
    ctx.beginPath();ctx.ellipse(ox+boardW/2,oy+boardH/2,cell*1.35,cell*1.35,0,0,Math.PI*2);ctx.stroke();ctx.fillStyle='rgba(224,241,199,.35)';ctx.beginPath();ctx.arc(ox+boardW/2,oy+boardH/2,cell*.055,0,Math.PI*2);ctx.fill();
    // Penalty areas and goal mouths on each short side.
    for(const upper of [true,false]){const gy=upper?oy:oy+boardH-cell*.5,dir=upper?1:-1;ctx.strokeStyle='rgba(224,239,196,.3)';ctx.beginPath();ctx.rect(ox+cell*1.5,upper?oy:oy+boardH-cell*2.7,cell*5,cell*2.2);ctx.stroke();ctx.fillStyle=upper?'rgba(234,177,106,.16)':'rgba(217,243,154,.16)';ctx.fillRect(ox+cell*2.55,gy-cell*.18,cell*2.9,cell*.4);ctx.strokeStyle=upper?'rgba(231,174,113,.75)':'rgba(208,242,134,.8)';ctx.lineWidth=2;ctx.strokeRect(ox+cell*2.55,gy-cell*.18,cell*2.9,cell*.4);ctx.lineWidth=Math.max(1,cell*.025);ctx.fillStyle='rgba(230,239,197,.45)';ctx.font=`${Math.max(8,cell*.22)}px DM Mono,monospace`;ctx.textAlign='center';ctx.fillText(upper?'ONYX GOAL':'IVORY GOAL',ox+boardW/2,upper?oy+cell*.68:oy+boardH-cell*.62);}
    // File and rank coordinates are tucked into the pitch edge.
    ctx.font=`${Math.max(7,cell*.2)}px DM Mono,monospace`;ctx.textAlign='left';ctx.fillStyle='rgba(220,237,192,.35)';for(let y=0;y<16;y++)ctx.fillText(String(16-y),ox+cell*.25,oy+y*cell+cell*.34);
    // Legal destinations and selection.
    if(selected){const s=toScreen(selected.x,selected.y);ctx.strokeStyle='rgba(219,250,134,.95)';ctx.lineWidth=2;ctx.strokeRect(s.x+2,s.y+2,cell-4,cell-4);for(const m of legal){const q=toScreen(m.x,m.y),cx=q.x+cell/2,cy=q.y+cell/2;ctx.fillStyle=m.capture?'rgba(245,174,103,.42)':'rgba(211,250,119,.44)';ctx.beginPath();ctx.arc(cx,cy,m.capture?cell*.38:cell*.17,0,Math.PI*2);ctx.fill();if(m.capture){ctx.strokeStyle='rgba(251,187,115,.8)';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(cx,cy,cell*.42,0,Math.PI*2);ctx.stroke();}}}
    // Ball streaks and field motes.
    for(const b of balls){for(let i=b.trail.length-1;i>=0;i--){const t=b.trail[i],q=toScreen(t.x,t.y),fade=t.life*(.12+(1-i/b.trail.length)*.2);ctx.fillStyle=b.side==='white'?`rgba(218,255,140,${fade})`:`rgba(248,168,91,${fade})`;ctx.beginPath();ctx.arc(q.x,q.y,cell*.1*(1-i/b.trail.length),0,Math.PI*2);ctx.fill();}}
    for(const p of pieces)drawPiece(p,now);
    for(const b of balls)drawBall(b,now);
    for(const p of particles){const q=toScreen(p.x,p.y);ctx.globalAlpha=Math.max(0,p.life);ctx.fillStyle=p.side==='white'?'#d7fa7e':'#f0a768';ctx.beginPath();ctx.arc(q.x,q.y,Math.max(1.2,cell*.08*p.life),0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
    ctx.restore();
  }
  function drawPiece(p,now){
    const pos=toScreen(p.fx+.5,p.fy+.5),cx=pos.x,cy=pos.y,white=p.side==='white',col=white?COLORS.ivory:COLORS.onyx;
    ctx.save();ctx.translate(cx,cy);const down=p.knock>0,tilt=down?1.12:0;ctx.rotate(tilt);
    // Footed plinth creates a small tabletop-game 3D lift.
    ctx.fillStyle='rgba(2,15,12,.35)';ctx.beginPath();ctx.ellipse(1,cell*.24,cell*.34,cell*.16,0,0,Math.PI*2);ctx.fill();
    if(p===selected||p.glow>0){ctx.strokeStyle=p===selected?'rgba(220,255,140,.9)':`rgba(221,251,141,${p.glow})`;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,cell*.14,cell*.37,cell*.19,0,0,Math.PI*2);ctx.stroke();}
    const grad=ctx.createLinearGradient(0,-cell*.15,0,cell*.25);if(white){grad.addColorStop(0,'#e7e8d1');grad.addColorStop(1,'#a8b69d');}else{grad.addColorStop(0,'#718578');grad.addColorStop(1,'#364c43');}
    ctx.fillStyle=grad;ctx.beginPath();ctx.ellipse(0,cell*.14,cell*.32,cell*.17,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle=white?'#f0f3db':'#9cb09a';ctx.globalAlpha=.5;ctx.lineWidth=1;ctx.stroke();ctx.globalAlpha=1;
    const glyph=white?({king:'♔',queen:'♕',rook:'♖',bishop:'♗',knight:'♘',pawn:'♙'})[p.type]:GLYPH[p.type];
    ctx.shadowColor=white?'rgba(0,0,0,.6)':'rgba(0,0,0,.8)';ctx.shadowBlur=cell*.11;ctx.shadowOffsetY=cell*.055;
    ctx.fillStyle=white?'#fffde8':'#18251f';ctx.strokeStyle=white?'rgba(63,80,61,.38)':'rgba(204,222,189,.65)';ctx.lineWidth=Math.max(.6,cell*.018);ctx.font=`${cell*(p.type==='king'||p.type==='queen'?.78:.72)}px Georgia,serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeText(glyph,0,-cell*.12);ctx.fillText(glyph,0,-cell*.12);ctx.shadowBlur=0;ctx.shadowOffsetY=0;
    // Tiny amber pin marks the exposed back side of each piece.
    const wx=-p.facingX,wy=-p.facingY;ctx.fillStyle='rgba(240,184,106,.9)';ctx.beginPath();ctx.arc(wx*cell*.25,wy*cell*.25,Math.max(1.3,cell*.045),0,Math.PI*2);ctx.fill();
    if(p.knock>0){ctx.fillStyle='rgba(244,178,101,.85)';ctx.font=`${cell*.18}px DM Mono,monospace`;ctx.fillText('DOWN',0,cell*.43);}
    else if(p.stun>0){ctx.fillStyle='#f0c077';ctx.font=`${cell*.25}px sans-serif`;ctx.fillText('✦',0,-cell*.55);}
    ctx.restore();
  }
  function drawBall(b,now){
    const q=toScreen(b.x,b.y),x=q.x,y=q.y,white=b.side==='white',accent=white?'#e4ff9d':'#f0a967',core=white?'#f5f2dc':'#202824',r=cell*.205;
    const glow=ctx.createRadialGradient(x,y,0,x,y,r*3.1);glow.addColorStop(0,white?'rgba(210,255,120,.27)':'rgba(241,163,91,.25)');glow.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=glow;ctx.beginPath();ctx.arc(x,y,r*3.1,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='rgba(1,10,9,.48)';ctx.beginPath();ctx.ellipse(x+1,y+cell*.14,r*1.1,r*.48,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=core;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.strokeStyle=accent;ctx.lineWidth=Math.max(1,cell*.04);ctx.stroke();
    ctx.strokeStyle=white?'rgba(91,117,63,.8)':'rgba(255,214,158,.85)';ctx.lineWidth=Math.max(.7,cell*.024);ctx.beginPath();ctx.arc(x,y,r*.58,now*.002,now*.002+Math.PI*1.5);ctx.stroke();ctx.beginPath();ctx.moveTo(x-r*.55,y);ctx.lineTo(x+r*.55,y);ctx.moveTo(x,y-r*.55);ctx.lineTo(x,y+r*.55);ctx.stroke();
    ctx.fillStyle=white?'#71844d':'#ffd09d';ctx.beginPath();ctx.arc(x-r*.32,y-r*.35,r*.14,0,Math.PI*2);ctx.fill();
    if(b.pulse>0){ctx.strokeStyle=accent;ctx.globalAlpha=b.pulse;ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,r+b.pulse*cell*.55,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1;}
  }
  function frame(now){const dt=Math.min(.04,(now-lastTime)/1000||0);lastTime=now;update(dt,now);requestAnimationFrame(frame);}
  canvas.addEventListener('click',onCanvasClick);
  canvas.addEventListener('pointermove',e=>{const r=canvas.getBoundingClientRect(),q=fromScreen(e.clientX-r.left,e.clientY-r.top);const p=at(q.x,q.y);canvas.style.cursor=selected&&legal.some(m=>m.x===q.x&&m.y===q.y)?'pointer':p&&p.side==='white'&&whiteMoves?'pointer':'default';});
  el('restartBtn').addEventListener('click',freshGame);el('playAgain').addEventListener('click',freshGame);
  el('soundBtn').addEventListener('click',()=>{soundOn=!soundOn;el('soundBtn').textContent=soundOn?'♫':'♪';el('soundBtn').classList.toggle('sound-on',soundOn);if(soundOn)tone(440,.08);});
  window.addEventListener('keydown',e=>{if(e.key==='Escape'){selected=null;legal=[];updateHUD();}if(e.key.toLowerCase()==='r'&&!e.repeat)freshGame();});
  const ro=new ResizeObserver(resize);ro.observe(canvas);window.addEventListener('resize',resize);
  freshGame();resize();requestAnimationFrame(frame);
})();
