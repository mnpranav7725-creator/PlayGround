(() => {
  'use strict';
  const W=8,H=16, canvas=document.getElementById('arena'), ctx=canvas.getContext('2d');
  const $=id=>document.getElementById(id);
  const ui={round:$('round-number'),whiteScore:$('white-score'),blackScore:$('black-score'),pips:$('order-pips'),turnTitle:$('turn-title'),turnCopy:$('turn-copy'),turnLabel:document.querySelector('.turn-label'),timer:$('turn-timer'),pieceToken:$('piece-token'),pieceName:$('piece-name'),pieceDetail:$('piece-detail'),range:$('range-tag'),kick:$('kick-button'),kickHint:$('kick-hint'),toast:$('toast'),feed:$('feed-list'),modal:$('result-modal'),resultTitle:$('result-title'),resultCopy:$('result-copy'),resultIcon:$('result-icon')};
  const SYMBOL={w:{K:'♔',Q:'♕',R:'♖',B:'♗',N:'♘',P:'♙'},b:{K:'♚',Q:'♛',R:'♜',B:'♝',N:'♞',P:'♟'}};
  const NAME={K:'King',Q:'Queen',R:'Rook',B:'Bishop',N:'Knight',P:'Pawn'};
  let pieces=[],balls=[],selected=null,legal=[],aiming=false,side='w',actions=3,round=1,score={w:0,b:0},gameOver=false,aiBusy=false,soundOn=false,audio=null,lastTime=performance.now(),elapsed=0,toastTimeout,hover=null;
  let board={x:0,y:0,cell:0},movesFx=[];
  const rand=(a,b)=>Math.random()*(b-a)+a;
  function makePiece(color,type,x,y){return{id:`${color}${type}${x}${y}`,color,type,x,y,stun:0,anim:null};}
  function reset(){
    pieces=[];balls=[];movesFx=[];selected=null;legal=[];aiming=false;side='w';actions=3;round=1;score={w:0,b:0};gameOver=false;aiBusy=false;elapsed=0;
    const back=['R','N','B','Q','K','B','N','R'];
    for(let x=0;x<W;x++){pieces.push(makePiece('w',back[x],x,0),makePiece('w','P',x,1));pieces.push(makePiece('b','P',x,14),makePiece('b',back[x],x,15));}
    balls=[{color:'w',x:3.25,y:6.35,vx:.22,vy:.05,r:.19},{color:'b',x:4.75,y:9.65,vx:-.18,vy:-.04,r:.19}];
    ui.modal.classList.remove('show');ui.modal.setAttribute('aria-hidden','true');$('round-number').textContent='01';ui.whiteScore.textContent='00';ui.blackScore.textContent='00';
    ui.feed.innerHTML='';feed('Both squads take their positions.','green');feed('Two balls. Two kings. One arena.','gold');
    setTurnUI();setSelectionUI();render();
  }
  function feed(text,tone='green'){const row=document.createElement('div');row.className='feed-item';row.innerHTML=`<span class="feed-dot ${tone==='gold'?'gold':''}"></span><span>${text}</span><time>NOW</time>`;ui.feed.prepend(row);while(ui.feed.children.length>4)ui.feed.lastChild.remove();}
  function toast(text){ui.toast.textContent=text;ui.toast.classList.add('show');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>ui.toast.classList.remove('show'),1400);}
  function setTurnUI(){
    const human=side==='w';ui.turnLabel.innerHTML=`<span class="live-dot"></span> ${human?'YOUR TURN':'ONYX TURN'}`;
    ui.turnTitle.textContent=gameOver?'Match complete.':(human?'Make your move.':'Onyx is thinking…');
    ui.turnCopy.textContent=human?'Move with purpose. Your three orders resolve before Onyx responds.':'Onyx has three orders. Watch the lanes and protect your king.';
    ui.pips.innerHTML='';for(let i=0;i<3;i++){const pip=document.createElement('i');if(i<actions)pip.className='filled';ui.pips.append(pip);}
    $('end-turn').disabled=!human||aiBusy||gameOver;$('end-turn').style.opacity=(!human||gameOver)?.5:1;
  }
  function setSelectionUI(){
    const p=pieces.find(p=>p.id===selected);if(!p){ui.pieceToken.textContent='—';ui.pieceName.textContent='Select a piece';ui.pieceDetail.textContent='Your squad is ready.';ui.range.textContent='—';ui.kick.disabled=true;ui.kickHint.textContent='MOVE INTO RANGE';ui.kick.classList.remove('armed');return;}
    const ownBall=balls.find(b=>b.color===p.color),distance=Math.hypot(ownBall.x-p.x,ownBall.y-p.y);
    ui.pieceToken.textContent=SYMBOL[p.color][p.type];ui.pieceName.textContent=`${p.color==='w'?'Ivory':'Onyx'} ${NAME[p.type]}`;ui.pieceDetail.textContent=p.stun?'Knocked down · recovering':'Ready · chess movement';
    ui.range.textContent=distance<=1.8?'IN RANGE':`${distance.toFixed(1)} TILES`;
    ui.kick.disabled=side!=='w'||actions===0||distance>1.8||p.stun>0||gameOver||aiBusy;
    ui.kickHint.textContent=distance<=1.8?'CLICK TO AIM':'MOVE INTO RANGE';ui.kick.classList.toggle('armed',aiming);
  }
  function resize(){const r=canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2);canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(r.height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);const w=r.width,h=r.height;board.cell=Math.min((w-14)/W,(h-14)/H);board.x=(w-board.cell*W)/2;board.y=(h-board.cell*H)/2;render();}
  function pos(x,y){return{x:board.x+(x+.5)*board.cell,y:board.y+(H-y-.5)*board.cell};}
  function cellAt(clientX,clientY){const r=canvas.getBoundingClientRect(),x=clientX-r.left,y=clientY-r.top,cx=Math.floor((x-board.x)/board.cell),ry=Math.floor((y-board.y)/board.cell);if(cx<0||cx>=W||ry<0||ry>=H)return null;return{x:cx,y:H-1-ry};}
  function occupant(x,y){return pieces.find(p=>p.x===x&&p.y===y);}
  function onBoard(x,y){return x>=0&&x<W&&y>=0&&y<H;}
  function movesFor(p){
    if(!p||p.stun)return[];const out=[],add=(x,y)=>{if(!onBoard(x,y))return false;const hit=occupant(x,y);if(hit?.color===p.color)return false;if(hit?.type==='K')return false;out.push({x,y,capture:!!hit});return !hit;};
    if(p.type==='P'){const d=p.color==='w'?1:-1,start=p.color==='w'?1:14;if(onBoard(p.x,p.y+d)&&!occupant(p.x,p.y+d)){out.push({x:p.x,y:p.y+d});if(p.y===start&&!occupant(p.x,p.y+2*d))out.push({x:p.x,y:p.y+2*d});}for(const dx of[-1,1]){const q=occupant(p.x+dx,p.y+d);if(q&&q.color!==p.color&&q.type!=='K')out.push({x:p.x+dx,y:p.y+d,capture:true});}return out;}
    const dirs=[];if(p.type==='R'||p.type==='Q')dirs.push([1,0],[-1,0],[0,1],[0,-1]);if(p.type==='B'||p.type==='Q')dirs.push([1,1],[1,-1],[-1,1],[-1,-1]);if(p.type==='N')dirs.push([1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]);if(p.type==='K')dirs.push([1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]);
    for(const[dx,dy]of dirs){let x=p.x+dx,y=p.y+dy;if(p.type==='N'||p.type==='K'){add(x,y);continue;}while(onBoard(x,y)){if(!add(x,y))break;x+=dx;y+=dy;}}
    return out;
  }
  function pickPiece(x,y){const p=occupant(x,y);if(p&&p.color==='w'&&side==='w'&&!aiBusy&&!gameOver){selected=p.id;legal=movesFor(p);aiming=false;setSelectionUI();render();return true;}return false;}
  function distance(a,b){return Math.hypot(a.x-b.x,a.y-b.y);}
  function performMove(p,to,actor='w'){
    const taken=occupant(to.x,to.y);if(taken&&taken.color!==p.color){pieces=pieces.filter(q=>q.id!==taken.id);feed(`${p.color==='w'?'Ivory':'Onyx'} ${NAME[p.type].toLowerCase()} captures ${NAME[taken.type].toLowerCase()}.`);}
    const from={x:p.x,y:p.y};p.x=to.x;p.y=to.y;p.anim={from,to:{x:to.x,y:to.y},t:0,d:.17};movesFx.push({x:to.x,y:to.y,t:0,color:p.color});
    if(p.type==='P'&&(p.y===15||p.y===0)){p.type='Q';feed(`${p.color==='w'?'Ivory':'Onyx'} pawn promotes to queen!`,'gold');}
    if(actor==='w'){const b=balls.find(q=>q.color==='w');if(Math.hypot(b.x-to.x,b.y-to.y)<.48){const dx=to.x-from.x,dy=to.y-from.y,k=Math.hypot(dx,dy)||1;b.vx=dx/k*6;b.vy=dy/k*6;feed('Piece clips the ivory ball!','gold');sfx(180,.09);}}
    if(actor==='b'){const b=balls.find(q=>q.color==='b');if(Math.hypot(b.x-to.x,b.y-to.y)<.48){const dx=to.x-from.x,dy=to.y-from.y,k=Math.hypot(dx,dy)||1;b.vx=dx/k*6;b.vy=dy/k*6;feed('Onyx piece clips its ball.','gold');}}
    if(p.color==='w')selected=p.id;legal=movesFor(p);setSelectionUI();
  }
  function spendAction(){actions=Math.max(0,actions-1);setTurnUI();if(side==='w'&&actions===0){selected=null;legal=[];aiming=false;setSelectionUI();setTimeout(beginAI,420);}else if(side==='w'){setSelectionUI();}}
  function kickBall(piece,target,team='w'){
    const ball=balls.find(b=>b.color===team),dx=target.x-ball.x,dy=target.y-ball.y,len=Math.hypot(dx,dy)||1;ball.vx=dx/len*7.8;ball.vy=dy/len*7.8;
    feed(`${team==='w'?'Ivory':'Onyx'} ${NAME[piece.type].toLowerCase()} drives the ${team==='w'?'ivory':'onyx'} ball!`,'gold');sfx(110,.16);movesFx.push({x:piece.x,y:piece.y,t:0,color:'#ecc078'});
  }
  function userClick(e){
    if(gameOver||side!=='w'||aiBusy)return;const c=cellAt(e.clientX,e.clientY);if(!c)return;
    if(aiming){const p=pieces.find(p=>p.id===selected);if(!p)return;const b=balls.find(b=>b.color==='w');if(Math.hypot(b.x-p.x,b.y-p.y)>1.8){aiming=false;setSelectionUI();return;}kickBall(p,c);aiming=false;actions--;setTurnUI();setSelectionUI();if(actions===0){selected=null;legal=[];setTimeout(beginAI,500);}render();return;}
    if(selected){const move=legal.find(m=>m.x===c.x&&m.y===c.y);if(move){const p=pieces.find(p=>p.id===selected);performMove(p,c);spendAction();render();return;}}
    if(pickPiece(c.x,c.y))return;
    if(selected){selected=null;legal=[];setSelectionUI();render();}
  }
  function doKickClick(){if(ui.kick.disabled)return;aiming=!aiming;ui.kick.classList.toggle('armed',aiming);ui.kickHint.textContent=aiming?'CLICK A TILE TO AIM':'CLICK TO AIM';toast(aiming?'Choose a target tile':'Aim cancelled');render();}
  function endTurn(){if(side==='w'&&!gameOver&&!aiBusy){actions=0;selected=null;legal=[];aiming=false;setSelectionUI();setTurnUI();beginAI();}}
  function beginAI(){if(gameOver)return;side='b';actions=3;aiBusy=true;selected=null;legal=[];for(const p of pieces)if(p.color==='b'&&p.stun)p.stun--;setTurnUI();setSelectionUI();toast('Onyx is taking its orders');setTimeout(aiAction,380);}
  function aiAction(){
    if(gameOver)return;if(actions<=0){finishAI();return;}
    const ball=balls.find(b=>b.color==='b'),king=pieces.find(p=>p.color==='w'&&p.type==='K'),all=pieces.filter(p=>p.color==='b'&&!p.stun);
    if(!all.length){actions=0;finishAI();return;}
    const near=all.map(p=>({p,d:Math.hypot(ball.x-p.x,ball.y-p.y)})).sort((a,b)=>a.d-b.d)[0];
    if(near&&near.d<=1.8){kickBall(near.p,king?{x:king.x,y:king.y}: {x:3.5,y:0},'b');actions--;setTurnUI();render();setTimeout(aiAction,560);return;}
    let candidates=[];
    for(const p of all){for(const m of movesFor(p)){const d=Math.hypot(ball.x-m.x,ball.y-m.y),adv=p.y-m.y;let value=-d*.9+adv*.12;if(p.type==='N'||p.type==='B')value+=.12;if(m.capture)value+=1.5;if(king&&Math.hypot(king.x-m.x,king.y-m.y)<3)value+=.2;value+=Math.random()*.55;candidates.push({p,m,value});}}
    candidates.sort((a,b)=>b.value-a.value);const choice=candidates[0];
    if(choice){performMove(choice.p,choice.m,'b');}
    else {kickBall(near.p,king?{x:king.x,y:king.y}:{x:3.5,y:0},'b');}
    actions--;setTurnUI();render();setTimeout(aiAction,510);
  }
  function finishAI(){
    side='w';round++;actions=3;aiBusy=false;for(const p of pieces)if(p.color==='w'&&p.stun)p.stun--;ui.round.textContent=String(round).padStart(2,'0');selected=null;legal=[];aiming=false;setTurnUI();setSelectionUI();feed(`Round ${round} begins. Three orders each.`);toast('Your move');render();
  }
  function sfx(freq=170,duration=.1){if(!soundOn)return;try{audio=audio||new(window.AudioContext||window.webkitAudioContext)();const o=audio.createOscillator(),g=audio.createGain();o.type='triangle';o.frequency.value=freq;g.gain.setValueAtTime(.06,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+duration);}catch(_){}}
  function win(team){if(gameOver)return;gameOver=true;aiBusy=false;score[team]++;ui.whiteScore.textContent=String(score.w).padStart(2,'0');ui.blackScore.textContent=String(score.b).padStart(2,'0');setTurnUI();ui.resultTitle.textContent=team==='w'?'King down.':'The king is down.';ui.resultCopy.textContent=team==='w'?'The arena belongs to Ivory. A perfectly placed strike.':'Onyx found the opening. The king has fallen.';ui.resultIcon.textContent=team==='w'?'♛':'♔';ui.modal.classList.add('show');ui.modal.setAttribute('aria-hidden','false');feed(`${team==='w'?'IVORY':'ONYX'} WINS — KING STRUCK!`,'gold');sfx(440,.35);render();}
  function collideBall(ball,dt){
    const radius=.19;ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;
    if(ball.x<radius){ball.x=radius;ball.vx=Math.abs(ball.vx)*.78;}if(ball.x>W-radius){ball.x=W-radius;ball.vx=-Math.abs(ball.vx)*.78;}
    if(ball.y<radius){ball.y=radius;ball.vy=Math.abs(ball.vy)*.8;}if(ball.y>H-radius){ball.y=H-radius;ball.vy=-Math.abs(ball.vy)*.8;}
    ball.vx*=Math.exp(-.24*dt);ball.vy*=Math.exp(-.24*dt);
    for(const p of pieces){const dx=ball.x-(p.x+.5),dy=ball.y-(p.y+.5),dist=Math.hypot(dx,dy),minimum=.48;if(dist<minimum){
      if(p.type==='K'&&p.color!==ball.color){win(ball.color);return;}
      if(dist<.001)continue;const nx=dx/dist,ny=dy/dist;ball.x=p.x+.5+nx*minimum;ball.y=p.y+.5+ny*minimum;const dot=ball.vx*nx+ball.vy*ny;ball.vx=(ball.vx-2*dot*nx)*.48+nx*.65;ball.vy=(ball.vy-2*dot*ny)*.48+ny*.65;
      if(Math.hypot(ball.vx,ball.vy)>1.25&&!p.stun){p.stun=1;feed(`${p.color==='w'?'Ivory':'Onyx'} ${NAME[p.type].toLowerCase()} knocked down!`,'gold');sfx(78,.13);const tx=p.x+Math.sign(nx),ty=p.y+Math.sign(ny);if(onBoard(tx,ty)&&!occupant(tx,ty)){p.x=tx;p.y=ty;p.anim={from:{x:p.x-Math.sign(nx),y:p.y-Math.sign(ny)},to:{x:tx,y:ty},t:0,d:.22};}}
    }}
  }
  function update(dt){elapsed+=dt;ui.timer.textContent=`${String(Math.floor(elapsed/60)).padStart(2,'0')}:${String(Math.floor(elapsed%60)).padStart(2,'0')}`;for(const p of pieces){if(p.anim){p.anim.t+=dt;if(p.anim.t>=p.anim.d)p.anim=null;}}for(const fx of movesFx)fx.t+=dt;movesFx=movesFx.filter(f=>f.t<.55);for(const b of balls)collideBall(b,Math.min(dt,.035));}
  function roundRect(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,r);}
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight;ctx.clearRect(0,0,w,h);if(!board.cell)return;const s=board.cell,x0=board.x,y0=board.y;
    // Soft cast shadow and hand-finished pitch.
    ctx.save();ctx.shadowColor='rgba(0,0,0,.27)';ctx.shadowBlur=18;ctx.shadowOffsetY=7;roundRect(ctx,x0-2,y0-2,s*W+4,s*H+4,5);ctx.fillStyle='#163527';ctx.fill();ctx.restore();
    for(let row=0;row<H;row++)for(let col=0;col<W;col++){
      const x=x0+col*s,y=y0+row*s,boardY=H-1-row,light=(col+boardY)%2===0;
      ctx.fillStyle=light?'#315b43':'#294f3b';ctx.fillRect(x,y,s,s);
      // subtle stripe in each half, plus edge wear
      if(Math.floor(boardY/2)%2===1){ctx.fillStyle='rgba(192,220,168,.025)';ctx.fillRect(x,y,s,s);}
      ctx.strokeStyle='rgba(225,239,210,.045)';ctx.lineWidth=.6;ctx.strokeRect(x+.3,y+.3,s-.6,s-.6);
    }
    // Lanes and center line.
    ctx.save();ctx.strokeStyle='rgba(224,239,201,.24)';ctx.lineWidth=1;ctx.setLineDash([3,5]);ctx.beginPath();ctx.moveTo(x0+1,y0+s*H/2);ctx.lineTo(x0+s*W-1,y0+s*H/2);ctx.stroke();ctx.setLineDash([]);
    ctx.strokeStyle='rgba(217,234,193,.12)';ctx.beginPath();ctx.ellipse(x0+s*W/2,y0+s*H/2,s*1.2,s*.62,0,0,Math.PI*2);ctx.stroke();ctx.restore();
    // King-zone markings and goal mouths.
    for(const row of[0,15]){const y=y0+(H-1-row)*s;ctx.fillStyle=row===15?'rgba(23,34,29,.28)':'rgba(219,239,197,.055)';ctx.fillRect(x0+1,y+1,s*W-2,s);}
    ctx.save();ctx.strokeStyle='rgba(225,238,205,.45)';ctx.lineWidth=1.4;ctx.setLineDash([3,3]);ctx.strokeRect(x0+s*2.2,y0+2,s*3.6,s*.42);ctx.strokeRect(x0+s*2.2,y0+s*H-s*.44-2,s*3.6,s*.42);ctx.setLineDash([]);ctx.restore();
    // Legal destination rings.
    for(const m of legal){const q=pos(m.x,m.y);ctx.beginPath();if(m.capture){ctx.arc(q.x,q.y,s*.31,0,Math.PI*2);ctx.strokeStyle='rgba(245,185,93,.95)';ctx.lineWidth=2;ctx.stroke();}else{ctx.arc(q.x,q.y,s*.105,0,Math.PI*2);ctx.fillStyle='rgba(191,231,150,.82)';ctx.fill();}}
    const chosen=pieces.find(p=>p.id===selected);if(chosen){const q=pos(chosen.x,chosen.y);ctx.fillStyle='rgba(203,239,149,.19)';ctx.fillRect(x0+chosen.x*s,y0+(H-1-chosen.y)*s,s,s);ctx.strokeStyle='#c8ed99';ctx.lineWidth=1.6;ctx.strokeRect(x0+chosen.x*s+1,y0+(H-1-chosen.y)*s+1,s-2,s-2);}
    if(aiming&&chosen){const b=balls.find(b=>b.color==='w'),from={x:x0+b.x*s,y:y0+(H-b.y)*s};let to=hover?{x:x0+(hover.x+.5)*s,y:y0+(H-hover.y-.5)*s}:null;if(to){ctx.save();ctx.strokeStyle='rgba(250,193,102,.88)';ctx.lineWidth=2;ctx.setLineDash([5,4]);ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(to.x,to.y);ctx.stroke();ctx.setLineDash([]);ctx.beginPath();ctx.arc(to.x,to.y,s*.12,0,Math.PI*2);ctx.fillStyle='#f2ba66';ctx.fill();ctx.restore();}}
    for(const fx of movesFx){const q=pos(fx.x,fx.y),t=fx.t/.55;ctx.beginPath();ctx.arc(q.x,q.y,s*(.14+t*.5),0,Math.PI*2);ctx.strokeStyle=fx.color==='#ecc078'?`rgba(236,192,120,${1-t})`:`rgba(211,240,177,${.8*(1-t)})`;ctx.lineWidth=1.6;ctx.stroke();}
    for(const p of pieces)drawPiece(p);
    for(const b of balls)drawBall(b);
    // outside edge inset
    ctx.strokeStyle='rgba(222,238,205,.16)';ctx.lineWidth=1;ctx.strokeRect(x0+.5,y0+.5,s*W-1,s*H-1);
  }
  function drawPiece(p){
    const s=board.cell;let x=p.x,y=p.y;if(p.anim){const t=Math.min(1,p.anim.t/p.anim.d),ease=1-Math.pow(1-t,3);x=p.anim.from.x+(p.anim.to.x-p.anim.from.x)*ease;y=p.anim.from.y+(p.anim.to.y-p.anim.from.y)*ease;}
    const q=pos(x,y),r=s*.365,white=p.color==='w';ctx.save();ctx.globalAlpha=p.stun?.56:1;
    ctx.fillStyle='rgba(4,16,11,.28)';ctx.beginPath();ctx.ellipse(q.x+1,q.y+r*.62,r*.88,r*.3,0,0,Math.PI*2);ctx.fill();
    const grad=ctx.createRadialGradient(q.x-r*.35,q.y-r*.55,r*.08,q.x,q.y,r*1.2);if(white){grad.addColorStop(0,'#fffdf1');grad.addColorStop(.55,'#e8e6d8');grad.addColorStop(1,'#b7c0ad');}else{grad.addColorStop(0,'#69766a');grad.addColorStop(.3,'#303d35');grad.addColorStop(1,'#111b16');}
    ctx.fillStyle=grad;ctx.beginPath();ctx.arc(q.x,q.y,r,0,Math.PI*2);ctx.fill();ctx.strokeStyle=white?'rgba(255,255,241,.9)':'rgba(190,211,180,.65)';ctx.lineWidth=1;ctx.stroke();
    ctx.beginPath();ctx.arc(q.x-r*.18,q.y-r*.2,r*.7,Math.PI*1.05,Math.PI*1.75);ctx.strokeStyle=white?'rgba(255,255,255,.76)':'rgba(225,239,216,.14)';ctx.lineWidth=1;ctx.stroke();
    ctx.fillStyle=white?'#33483a':'#f0efe4';ctx.font=`${Math.round(s*.59)}px Georgia,serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.shadowColor=white?'rgba(30,52,35,.17)':'rgba(0,0,0,.45)';ctx.shadowBlur=2;ctx.fillText(SYMBOL[p.color][p.type],q.x,q.y+s*.015);ctx.shadowBlur=0;
    if(p.stun){ctx.strokeStyle='#f1c16f';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(q.x,q.y,r+2,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#f3c06a';ctx.font=`bold ${Math.max(7,s*.2)}px sans-serif`;ctx.fillText('✦',q.x+r*.72,q.y-r*.7);}
    if(p.type==='K'){ctx.strokeStyle=white?'rgba(115,150,91,.9)':'rgba(214,190,129,.75)';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(q.x,q.y,r+3,0,Math.PI*2);ctx.stroke();}
    ctx.restore();
  }
  function drawBall(b){
    const s=board.cell,x=board.x+b.x*s,y=board.y+(H-b.y)*s,r=s*.18,ivory=b.color==='w';ctx.save();
    ctx.shadowColor=ivory?'rgba(240,238,212,.45)':'rgba(0,0,0,.5)';ctx.shadowBlur=10;ctx.fillStyle=ivory?'#f8f5df':'#17221d';ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
    ctx.strokeStyle=ivory?'#b6c9a5':'#8ca092';ctx.lineWidth=1;ctx.stroke();ctx.beginPath();ctx.arc(x,y,r*.52,0,Math.PI*2);ctx.strokeStyle=ivory?'rgba(106,133,89,.8)':'rgba(214,226,206,.62)';ctx.lineWidth=.7;ctx.stroke();
    ctx.beginPath();ctx.moveTo(x-r*.86,y);ctx.lineTo(x+r*.86,y);ctx.moveTo(x,y-r*.86);ctx.lineTo(x,y+r*.86);ctx.stroke();
    ctx.beginPath();ctx.arc(x-r*.3,y-r*.25,r*.18,0,Math.PI*2);ctx.fillStyle=ivory?'#fff':'#b4c3b4';ctx.fill();ctx.restore();
  }
  function render(){draw();}
  function frame(now){const dt=Math.min((now-lastTime)/1000,.05);lastTime=now;if(!gameOver){update(dt);render();}requestAnimationFrame(frame);}
  canvas.addEventListener('click',userClick);
  canvas.addEventListener('pointermove',e=>{hover=cellAt(e.clientX,e.clientY);if(aiming)render();});
  canvas.addEventListener('pointerleave',()=>{hover=null;if(aiming)render();});
  canvas.addEventListener('contextmenu',e=>{e.preventDefault();if(aiming){aiming=false;setSelectionUI();render();}});
  $('kick-button').addEventListener('click',doKickClick);$('end-turn').addEventListener('click',endTurn);$('new-game').addEventListener('click',reset);$('play-again').addEventListener('click',reset);
  $('sound-toggle').addEventListener('click',e=>{soundOn=!soundOn;e.currentTarget.textContent=soundOn?'♫':'♪';e.currentTarget.classList.toggle('sound-on',soundOn);if(soundOn)sfx(360,.08);});
  window.addEventListener('resize',resize);new ResizeObserver(resize).observe(canvas);
  reset();resize();requestAnimationFrame(frame);
})();
