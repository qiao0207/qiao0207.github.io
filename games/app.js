/* ===== 音频系统：WebAudio 程序化合成，首次交互才启动 ===== */
var Snd = {
  ctx:null, master:null, musicGain:null, sfxGain:null, muted:false, musicTimer:null, step:0,
  init:function(){
    if(this.ctx) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.16;
    this.musicGain.connect(this.master);
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.5;
    this.sfxGain.connect(this.master);
    this._lastShoot = 0;
  },
  resume:function(){ this.init(); if(this.ctx && this.ctx.state==='suspended') this.ctx.resume(); },
  setMuted:function(m){
    this.muted = m;
    if(this.master) this.master.gain.value = m ? 0 : 0.9;
  },
  _tone:function(freq,dur,type,vol,slideTo,dest,when){
    if(!this.ctx || this.muted) return;
    var t = this.ctx.currentTime + (when||0);
    var o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type||'sine'; o.frequency.setValueAtTime(freq,t);
    if(slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20,slideTo), t+dur);
    g.gain.setValueAtTime(vol||0.3, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
    o.connect(g); g.connect(dest||this.sfxGain);
    o.start(t); o.stop(t+dur+0.02);
  },
  _noise:function(dur,vol,freq){
    if(!this.ctx || this.muted) return;
    var t = this.ctx.currentTime;
    var len = Math.floor(this.ctx.sampleRate*dur);
    var buf = this.ctx.createBuffer(1,len,this.ctx.sampleRate);
    var d = buf.getChannelData(0);
    for(var i=0;i<len;i++) d[i] = (Math.random()*2-1)*(1-i/len);
    var src = this.ctx.createBufferSource(); src.buffer = buf;
    var f = this.ctx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=freq||900;
    var g = this.ctx.createGain(); g.gain.value = vol||0.3;
    src.connect(f); f.connect(g); g.connect(this.sfxGain);
    src.start(t);
  },
  shoot:function(){ if(!this.ctx||this.muted) return;
    var now = performance.now();
    if(now - this._lastShoot < 70) return;
    this._lastShoot = now;
    this._tone(340,0.07,'square',0.12,120); },
  hit:function(){ this._noise(0.06,0.22,1400); },
  kill:function(){ this._tone(200,0.16,'sawtooth',0.22,60); this._noise(0.1,0.18,700); },
  boom:function(){ this._noise(0.28,0.4,500); this._tone(120,0.25,'sine',0.3,40); },
  levelup:function(){ if(!this.ctx||this.muted) return;
    var n=[523,659,784,1047];
    for(var i=0;i<4;i++) this._tone(n[i],0.12,'triangle',0.25,null,this.sfxGain,i*0.09); },
  boss:function(){ if(!this.ctx||this.muted) return;
    this._tone(98,0.7,'sawtooth',0.35,82); this._tone(147,0.7,'sawtooth',0.25,110);
    this._tone(49,0.9,'square',0.3,40,null,0.1); },
  coin:function(){ this._tone(1320,0.08,'sine',0.2,1760); },
  fail:function(){ if(!this.ctx||this.muted) return;
    this._tone(392,0.25,'sawtooth',0.3,196); this._tone(196,0.4,'sawtooth',0.25,98,null,0.2); },
  win:function(){ if(!this.ctx||this.muted) return;
    var n=[523,659,784,1047,1319];
    for(var i=0;i<5;i++) this._tone(n[i],0.16,'triangle',0.28,null,this.sfxGain,i*0.11); },
  click:function(){ this._tone(880,0.05,'sine',0.15); },
  /* 循环BGM：小调低音循环 + 节拍 */
  startMusic:function(){
    this.init();
    if(!this.ctx || this.musicTimer) return;
    var bass=[110,110,131,110,98,98,131,147];
    var self=this;
    this.musicTimer = setInterval(function(){
      if(self.muted || !self.ctx || self.ctx.state!=='running') return;
      var s = self.step % 16;
      var f = bass[s % 8];
      self._tone(f, 0.22, 'triangle', 0.5, null, self.musicGain);
      if(s % 2 === 0) self._tone(f*4, 0.1, 'sine', 0.25, null, self.musicGain);
      if(s % 4 === 2) self._tone(f*2, 0.15, 'square', 0.12, null, self.musicGain);
      self.step++;
    }, 250);
  },
  stopMusic:function(){ if(this.musicTimer){ clearInterval(this.musicTimer); this.musicTimer=null; } }
};

/* ===== 存档：localStorage 自动保存，随退无损 ===== */
var SAVE_KEY = 'mosheng_paoshou_save_v1';
var Save = {
  data:null,
  def:function(){ return {coins:0, lvAtk:0, lvHp:0, lvRate:0, level:1, fails:0,
    interstitialCounter:0, muted:false, failExit:null, run:null}; },
  load:function(){
    var d = null;
    try{ d = JSON.parse(localStorage.getItem(SAVE_KEY)); }catch(e){ d = null; }
    this.data = Object.assign(this.def(), d || {});
    if(!this.data.run) this.data.run = null;
    return this.data;
  },
  save:function(){
    try{ localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); }catch(e){}
  },
  reset:function(){ this.data = this.def(); this.save(); }
};


/* ===== 画布与全局状态 ===== */
var W = 420, H = 720;
var cv = $('#cv'), ctx = cv.getContext('2d');
var dpr = Math.min(2, window.devicePixelRatio || 1);
cv.width = W * dpr; cv.height = H * dpr;
ctx.scale(dpr, dpr);

var Save_ = Save.load();
Snd.muted = !!Save_.muted;
var G = {
  state:'menu',          // menu / playing / transition / levelup / dead / settle / ad
  level:1, wave:1, rung:0,
  kills:0, runCoins:0, exp:0, expNeed:5,
  reviveUsed:false, reviveTicket:false,
  player:null, bullets:[], zombies:[], parts:[], texts:[], coinsFx:[],
  spawnQueue:[], spawnT:0, waveKilled:0, waveTotal:0,
  transT:0, bannerT:0, airT:0, shake:0, saveT:0,
  failExitBuff:null, hpDiscount:0,
  settle:null, lastFrame:performance.now(), gameTime:0,
  pointerDown:false
};

/* ===== 数值公式（立项卡：第 n 关僵尸血量 = 100 × 1.15^(n-1)） ===== */
function zhBase(level){ return 100 * Math.pow(1.15, level - 1); }
function waveFactor(wave){ return 0.15 + wave * 0.04; }
var MAX_LEVEL = 30, MAX_WAVE = 15;

/* ===== 场景配色：每 5 关换一套 ===== */
var PALETTES = [
  {bg1:'#0c1812', bg2:'#060a08', grid:'#14241a', zc:['#5f9e57','#3f7a3a'], ac:'#7fe08a'},
  {bg1:'#0b1420', bg2:'#05080d', grid:'#12233a', zc:['#4a7fc2','#2f5c96'], ac:'#5fb6ff'},
  {bg1:'#170f1f', bg2:'#0a060e', grid:'#241538', zc:['#9a5fc2','#6f3f96'], ac:'#b57fe0'},
  {bg1:'#1c0e0c', bg2:'#0c0505', grid:'#31161a', zc:['#c25f4a','#963f2f'], ac:'#ff8a6e'},
  {bg1:'#1c1608', bg2:'#0c0a04', grid:'#2e2612', zc:['#c2a54a','#96823f'], ac:'#ffd36e'},
  {bg1:'#101316', bg2:'#07090b', grid:'#1c242c', zc:['#8fa0b3','#5f7086'], ac:'#cfe0ee'}
];
function palette(){ return PALETTES[(Math.floor((G.level-1)/5)) % 6]; }

/* ===== 技能池（12 种） ===== */
var SKILLS = [
  {k:'blast',    n:'温压爆破', d:'子弹命中引发爆炸，对范围敌人造成一半伤害（可叠加扩大）'},
  {k:'pierce',   n:'穿透电弧', d:'子弹可穿透并命中额外 2 个敌人（可叠加）'},
  {k:'scatter',  n:'散射弹幕', d:'每次开火额外射出 2 发散射弹（可叠加）'},
  {k:'frost',    n:'寒冰减速', d:'命中使敌人减速 45%，持续 1.5 秒（可叠加延长时间）'},
  {k:'twin',     n:'双子炮台', d:'两侧各加一门副炮，同时开火（可叠加）'},
  {k:'airstrike',n:'空袭装甲车', d:'每 10 秒自动呼叫空袭，轰击全场敌人（可叠加增伤）'},
  {k:'atkup',    n:'攻击强化', d:'攻击力 +30%（可叠加）'},
  {k:'rateup',   n:'射速强化', d:'开火速度 +25%（可叠加）'},
  {k:'speedup',  n:'弹道强化', d:'子弹飞行速度 +35%（可叠加）'},
  {k:'vamp',     n:'吸血改造', d:'击杀敌人有 5% 概率回复 2 点血量（可叠加概率）'},
  {k:'shield',   n:'能量护盾', d:'立刻获得 3 层护盾抵挡伤害（可叠加）'},
  {k:'magnet',   n:'磁力金币', d:'金币获取 +20%（可叠加）'}
];
function skillName(k){ for(var i=0;i<SKILLS.length;i++) if(SKILLS[i].k===k) return SKILLS[i].n; return k; }

/* ===== 局外升级三线 ===== */
function upCost(base,lv){ return base * (lv + 1); }
function playerBase(){
  return {
    atk: 10 + Save_.lvAtk * 2,
    maxHp: 50 + Save_.lvHp * 20,
    rate: 2.2 + Save_.lvRate * 0.28
  };
}

/* ===== 开局（新建或续局） ===== */
function startRun(level, fromSnapshot){
  G.level = level;
  var base = playerBase();
  G.failExitBuff = null; G.hpDiscount = 0;
  if(Save_.failExit){
    if(Save_.failExit.type === 'atk') G.failExitBuff = 1.3;
    if(Save_.failExit.type === 'hp') G.hpDiscount = 0.1;
    if(Save_.failExit.type === 'revive'){ G.reviveTicket = true; }
    Save_.failExit = null; Save.save();
  } else { G.reviveTicket = false; }
  G.player = {
    x:W/2, y:H-110, r:16,
    hp: base.maxHp, maxHp: base.maxHp,
    atk: Math.round(base.atk * (G.failExitBuff||1)),
    rate: base.rate,
    shield: 0,
    fireCd: 0,
    skills:{}
  };
  G.bullets=[]; G.zombies=[]; G.parts=[]; G.texts=[]; G.coinsFx=[];
  G.kills=0; G.runCoins=0; G.exp=0; G.expNeed=5; G.rung=0;
  G.reviveUsed=false; G.airT=0; G.gameTime=0; G.wave=1;
  if(fromSnapshot){
    var r = fromSnapshot;
    G.wave = clamp(r.wave,1,MAX_WAVE);
    G.player.hp = clamp(r.hp, 1, G.player.maxHp);
    G.runCoins = r.runCoins||0; G.kills = r.kills||0;
    G.exp = r.exp||0; G.expNeed = r.expNeed||5; G.rung = r.rung||0;
    G.reviveUsed = !!r.reviveUsed;
    if(r.skills){ G.player.skills = JSON.parse(JSON.stringify(r.skills));
      G.player.atk = Math.round(base.atk * (G.failExitBuff||1) * Math.pow(1.3, G.player.skills.atkup||0));
      G.player.rate = base.rate * Math.pow(1.25, G.player.skills.rateup||0);
      G.player.shield = r.shield||0;
    }
  }
  Save_.run = snapshotRun();
  Save.save();
  startWave(G.wave);
}
function snapshotRun(){
  return {level:G.level, wave:G.wave, hp:Math.round(G.player?G.player.hp:0),
    runCoins:G.runCoins, kills:G.kills, exp:G.exp, expNeed:G.expNeed, rung:G.rung,
    reviveUsed:G.reviveUsed, shield:G.player?G.player.shield:0,
    skills:G.player?G.player.skills:{}, t:Date.now()};
}
function persistRun(){ Save_.run = snapshotRun(); Save.save(); }
function clearRun(){ Save_.run = null; Save.save(); }

/* ===== 波次系统 ===== */
function isBossWave(w){ return w===5 || w===10 || w===15; }
function startWave(w){
  G.wave = w;
  G.state = 'transition';
  G.transT = 3.0;
  G.spawnQueue = [];
  var total = 8 + w*2;
  var boss = isBossWave(w);
  if(boss){ total = Math.floor(total * 0.6); }
  G.waveTotal = boss ? total + 1 : total;
  G.waveKilled = 0;
  var interval = Math.max(0.3, 14/total);
  for(var i=0;i<total;i++){
    var t = 'normal';
    var roll = Math.random();
    if(w>=4 && roll<0.18) t='tank';
    else if(w>=3 && roll<0.42) t='fast';
    G.spawnQueue.push({type:t, at:(i+1)*interval});
  }
  if(boss) G.spawnQueue.push({type:'boss', at:2.5});
  G.spawnT = 0;
  Save_.run = snapshotRun(); Save.save();
}
function spawnZombie(type){
  var b = zhBase(G.level) * waveFactor(G.wave) * (1 - G.hpDiscount);
  var z;
  if(type==='fast')  z={r:12, hp:b*0.6,  spd:52+G.wave*2.2, dmg:6, exp:1, coin:1, spdMul:1.0};
  else if(type==='tank') z={r:24, hp:b*2.5, spd:15+G.wave*0.8, dmg:15, exp:2, coin:3, spdMul:1.0};
  else if(type==='boss') z={r:34, hp:b*16,  spd:11+G.wave*0.4, dmg:25, exp:15, coin:30, spdMul:1.0};
  else z={r:16, hp:b, spd:26+G.wave*1.4, dmg:8, exp:1, coin:1, spdMul:1.0};
  z.maxHp = z.hp; z.type = type;
  z.x = rand(30, W-30); z.y = -30 - rand(0,40);
  z.slowT = 0; z.hitCd = 0; z.flash = 0;
  G.zombies.push(z);
}
function showBossBanner(){
  var b = $('#banner');
  b.style.display = 'block';
  setTimeout(function(){ b.style.display = 'none'; }, 2200);
}


/* ===== 战斗更新 ===== */
function fireBullets(){
  var p = G.player, sk = p.skills;
  var twin = sk.twin||0, sc = sk.scatter||0;
  var speed = 420 * (1 + 0.35*(sk.speedup||0));
  /* 自动瞄准最近的僵尸 */
  var ang = 0;
  var best = null, bestD = Infinity;
  for(var m=0;m<G.zombies.length;m++){
    var z0 = G.zombies[m];
    if(z0.dead||z0.hp<=0) continue;
    var dz = z0.y - p.y, dx0 = z0.x - p.x;
    if(dz <= 10){
      var d2 = dx0*dx0 + dz*dz;
      if(d2 < bestD){ bestD = d2; best = z0; }
    }
  }
  if(best) ang = Math.atan2(best.x - p.x, p.y - best.y);
  var cosA = Math.cos(ang), sinA = Math.sin(ang);
  var shots = [];
  shots.push({ox:0, oa:0});
  for(var i=1;i<=twin;i++){
    shots.push({ox:i*14, oa:0});
    shots.push({ox:-i*14, oa:0});
  }
  for(var j=0;j<sc;j++){
    var a = ((j%2===0)?1:-1) * (8 + Math.floor(j/2)*9) * Math.PI/180;
    shots.push({ox:0, oa:a});
  }
  for(var k=0;k<shots.length;k++){
    var s = shots[k];
    var ang2 = ang + s.oa;
    var c2 = Math.cos(ang2), s2 = Math.sin(ang2);
    G.bullets.push({
      x:p.x + s.ox*cosA, y:p.y - 18 + s.ox*sinA,
      vx:s2*speed, vy:-c2*speed,
      dmg:p.atk * (s.oa===0?1:0.7),
      pierce:sk.pierce||0, hitList:[]
    });
  }
  Snd.shoot();
}
function addExp(n){
  G.exp += n;
  while(G.exp >= G.expNeed){
    G.exp -= G.expNeed;
    G.rung++;
    G.expNeed = 5 + G.rung * 4;
    openLevelUp();
    break;
  }
}
function addCoin(n){
  var m = (G.player.skills.magnet||0) > 0 ? (1 + 0.2*(G.player.skills.magnet)) : 1;
  G.runCoins += Math.round(n * m);
}
function damageZombie(z, dmg, bx, by){
  z.hp -= dmg; z.flash = 0.08;
  Snd.hit();
  var sk = G.player.skills;
  if(sk.frost) z.slowT = Math.max(z.slowT, 1.5 * Math.min(3, sk.frost));
  if(sk.blast){
    G.parts.push({x:bx, y:by, r:46+16*sk.blast, life:0.22, max:0.22, kind:'boom'});
    for(var i=0;i<G.zombies.length;i++){
      var o = G.zombies[i];
      if(o!==z && o.hp>0){
        var dx=o.x-bx, dy=o.y-by;
        if(dx*dx+dy*dy < Math.pow(46+16*sk.blast,2)){
          o.hp -= G.player.atk*0.5; o.flash=0.08;
          if(o.hp<=0) killZombie(o);
        }
      }
    }
  }
  addText(z.x, z.y-14, Math.round(dmg), '#ffd36e');
  if(z.hp<=0 && !z.dead) killZombie(z);
}
function killZombie(z){
  if(z.dead) return;
  z.dead = true;
  G.kills++; G.waveKilled++;
  addExp(z.exp);
  addCoin(z.coin);
  Snd.kill();
  for(var i=0;i<8;i++){
    G.parts.push({x:z.x, y:z.y, vx:rand(-90,90), vy:rand(-90,90), life:0.4, max:0.4, kind:'dot', c:palette().zc[0]});
  }
  if((G.player.skills.vamp||0) && Math.random() < 0.05*G.player.skills.vamp){
    G.player.hp = Math.min(G.player.maxHp, G.player.hp+2);
    addText(G.player.x, G.player.y-24, '+2', '#7fe08a');
  }
}
function playerHit(dmg){
  var p = G.player;
  if(p.shield > 0){ p.shield--; addText(p.x, p.y-30, '护盾!', '#39c2ff'); Snd.hit(); return; }
  p.hp -= dmg;
  G.shake = 0.25;
  addText(p.x, p.y-30, '-'+dmg, '#ff5b4a');
  if(p.hp <= 0){ p.hp = 0; onDeath(); }
}
function doAirstrike(){
  var sk = G.player.skills.airstrike||0;
  var dmg = G.player.atk * 3 * sk;
  Snd.boom();
  G.shake = 0.3;
  for(var i=0;i<3;i++){
    var yy = rand(60, H-220);
    var xx = rand(50, W-50);
    G.parts.push({x:xx, y:yy, r:80, life:0.3, max:0.3, kind:'boom'});
    for(var j=0;j<G.zombies.length;j++){
      var z = G.zombies[j];
      var dx=z.x-xx, dy=z.y-yy;
      if(dx*dx+dy*dy < 80*80 && z.hp>0){
        z.hp -= dmg;
        if(z.hp<=0 && !z.dead) killZombie(z);
      }
    }
    addText(xx, yy-20, '空袭!', '#ff8a5c');
  }
}

/* ===== 主更新 ===== */
function update(dt){
  var p = G.player;
  if(G.state === 'transition'){
    G.transT -= dt;
    if(G.transT <= 0){
      if(isBossWave(G.wave)){ showBossBanner(); Snd.boss(); G.state='playing'; }
      else G.state='playing';
    }
    return;
  }
  if(G.state !== 'playing') return;
  G.gameTime += dt;
  /* 生成僵尸 */
  G.spawnT += dt;
  for(var i=G.spawnQueue.length-1;i>=0;i--){
    if(G.spawnQueue[i].at <= G.spawnT){
      spawnZombie(G.spawnQueue[i].type);
      G.spawnQueue.splice(i,1);
    }
  }
  /* 空袭 */
  if(p.skills.airstrike){
    G.airT += dt;
    if(G.airT >= 10){ G.airT = 0; doAirstrike(); }
  }
  /* 开火 */
  p.fireCd -= dt;
  if(p.fireCd <= 0){
    var hasTarget = G.zombies.length > 0;
    if(hasTarget){ fireBullets(); p.fireCd = 1/p.rate; }
    else p.fireCd = 0.05;
  }
  /* 子弹 */
  for(var bi=G.bullets.length-1; bi>=0; bi--){
    var b = G.bullets[bi];
    b.x += b.vx*dt; b.y += b.vy*dt;
    if(b.y < -20 || b.x < -20 || b.x > W+20){ G.bullets.splice(bi,1); continue; }
    for(var zi=0; zi<G.zombies.length; zi++){
      var z = G.zombies[zi];
      if(z.dead || z.hp<=0) continue;
      var hitIdx = b.hitList.indexOf(z);
      if(hitIdx >= 0) continue;
      var dx=z.x-b.x, dy=z.y-b.y;
      var rr = z.r + 6;
      if(dx*dx+dy*dy < rr*rr){
        damageZombie(z, b.dmg, b.x, b.y);
        b.hitList.push(z);
        if(b.pierce > 0) b.pierce--;
        else { G.bullets.splice(bi,1); break; }
      }
    }
  }
  /* 僵尸推进 */
  for(var k=G.zombies.length-1; k>=0; k--){
    var zz = G.zombies[k];
    if(zz.dead){ G.zombies.splice(k,1); continue; }
    var spd = zz.spd * (zz.slowT>0 ? 0.55 : 1);
    if(zz.slowT>0) zz.slowT -= dt;
    zz.y += spd * dt;
    if(zz.hitCd>0) zz.hitCd -= dt;
    zz.flash = Math.max(0, zz.flash - dt);
    /* 接触玩家 */
    var ddx = zz.x-p.x, ddy = zz.y-p.y;
    var cr = zz.r + p.r;
    if(ddx*ddx+ddy*ddy < cr*cr && zz.hitCd<=0){
      zz.hitCd = 0.7;
      playerHit(zz.dmg);
      if(zz.type !== 'boss'){ zz.dead = true; G.waveKilled++; }
      else { zz.y -= 40; }
    }
    /* 到达底线 */
    if(zz.y > H - 46){
      playerHit(zz.dmg);
      zz.dead = true;
      G.waveKilled++;
      if(G.state !== 'playing') return;
    }
    if(zz.dead) G.zombies.splice(k,1);
  }
  /* 粒子与飘字 */
  for(var pi=G.parts.length-1; pi>=0; pi--){
    var pa = G.parts[pi];
    pa.life -= dt;
    if(pa.kind==='dot'){ pa.x += pa.vx*dt; pa.y += pa.vy*dt; }
    if(pa.life<=0) G.parts.splice(pi,1);
  }
  for(var ti=G.texts.length-1; ti>=0; ti--){
    var te = G.texts[ti];
    te.y -= 28*dt; te.life -= dt;
    if(te.life<=0) G.texts.splice(ti,1);
  }
  /* 波次完成判定 */
  if(G.spawnQueue.length===0 && G.zombies.length===0 && G.waveKilled>=G.waveTotal){
    if(G.wave >= MAX_WAVE){ onWin(); }
    else {
      var bonus = 10 + G.wave*2;
      G.runCoins += bonus;
      addText(W/2, H/2-60, '波次奖励 +'+bonus+' 金币', '#ffd36e');
      startWave(G.wave+1);
    }
    return;
  }
  G.shake = Math.max(0, G.shake - dt);
  /* 节流存档：随退无损 */
  G.saveT += dt;
  if(G.saveT > 1){ G.saveT = 0; persistRun(); }
}


/* ===== 绘制 ===== */
function addText(x,y,s,c){
  G.texts.push({x:x, y:y, s:String(s), c:c||'#fff', life:0.8});
}
function draw(){
  var pal = palette();
  var sx = 0, sy = 0;
  if(G.shake>0){ sx = rand(-4,4); sy = rand(-4,4); }
  ctx.save();
  ctx.translate(sx, sy);
  /* 背景 */
  var g = ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0, pal.bg1); g.addColorStop(1, pal.bg2);
  ctx.fillStyle = g;
  ctx.fillRect(-6,-6,W+12,H+12);
  ctx.strokeStyle = pal.grid;
  ctx.lineWidth = 1;
  for(var gy=0; gy<H; gy+=60){ ctx.beginPath(); ctx.moveTo(0,gy); ctx.lineTo(W,gy); ctx.stroke(); }
  for(var gx=0; gx<W; gx+=60){ ctx.beginPath(); ctx.moveTo(gx,0); ctx.lineTo(gx,H); ctx.stroke(); }
  /* 底线 */
  ctx.fillStyle = 'rgba(229,83,61,0.25)';
  ctx.fillRect(0, H-50, W, 4);
  /* 空袭预警 */
  if(G.player && G.player.skills.airstrike && G.state==='playing'){
    var left = 10 - G.airT;
    ctx.fillStyle = pal.ac;
    ctx.font = '10px sans-serif';
    ctx.fillText('空袭冷却 '+Math.max(0,left).toFixed(1)+'s', 12, H-56);
  }
  /* 僵尸 */
  for(var i=0;i<G.zombies.length;i++){
    var z = G.zombies[i];
    var col = z.type==='boss' ? '#c22f3d' : (z.type==='tank' ? pal.zc[1] : pal.zc[0]);
    if(z.type==='fast') col = palette().zc[1];
    ctx.fillStyle = z.flash>0 ? '#ffffff' : col;
    ctx.beginPath();
    ctx.arc(z.x, z.y, z.r, 0, Math.PI*2);
    ctx.fill();
    /* 眼睛 */
    ctx.fillStyle = 'rgba(10,10,14,0.85)';
    ctx.beginPath(); ctx.arc(z.x-z.r*0.35, z.y-z.r*0.2, z.r*0.14, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(z.x+z.r*0.35, z.y-z.r*0.2, z.r*0.14, 0, Math.PI*2); ctx.fill();
    /* 头顶血条 */
    if(z.hp < z.maxHp || z.type==='boss'){
      var bw = z.type==='boss' ? 70 : z.r*2;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(z.x-bw/2, z.y-z.r-10, bw, z.type==='boss'?7:4);
      ctx.fillStyle = z.type==='boss' ? '#ff5b4a' : '#7fe08a';
      ctx.fillRect(z.x-bw/2, z.y-z.r-10, bw*clamp(z.hp/z.maxHp,0,1), z.type==='boss'?7:4);
    }
    if(z.type==='boss'){
      ctx.fillStyle = '#ffd36e';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BOSS', z.x, z.y - z.r - 14);
      ctx.textAlign = 'left';
    }
  }
  /* 子弹 */
  for(var bi=0; bi<G.bullets.length; bi++){
    var b = G.bullets[bi];
    ctx.fillStyle = pal.ac;
    ctx.shadowColor = pal.ac; ctx.shadowBlur = 8;
    ctx.fillRect(b.x-2.5, b.y-9, 5, 16);
    ctx.shadowBlur = 0;
  }
  /* 玩家炮台 */
  if(G.player && G.state!=='menu'){
    var p = G.player;
    if(p.shield>0){
      ctx.strokeStyle = 'rgba(57,194,255,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r+9, 0, Math.PI*2); ctx.stroke();
    }
    ctx.fillStyle = '#e8eef5';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#2c3846';
    ctx.fillRect(p.x-3.5, p.y-30, 7, 18);
    ctx.fillStyle = '#f2a33c';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r*0.5, 0, Math.PI*2); ctx.fill();
  }
  /* 粒子 */
  for(var pi=0; pi<G.parts.length; pi++){
    var pa = G.parts[pi];
    var al = pa.life/pa.max;
    if(pa.kind==='boom'){
      ctx.strokeStyle = 'rgba(255,138,92,'+al+')';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(pa.x, pa.y, pa.r*(1-al*0.3), 0, Math.PI*2); ctx.stroke();
    } else {
      ctx.fillStyle = pa.c;
      ctx.globalAlpha = al;
      ctx.fillRect(pa.x-2, pa.y-2, 4, 4);
      ctx.globalAlpha = 1;
    }
  }
  /* 飘字 */
  ctx.textAlign = 'center';
  for(var ti=0; ti<G.texts.length; ti++){
    var te = G.texts[ti];
    ctx.globalAlpha = clamp(te.life/0.8, 0, 1);
    ctx.fillStyle = te.c;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(te.s, te.x, te.y);
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = 'left';
  /* 波次过渡文字 */
  if(G.state==='transition'){
    ctx.fillStyle = 'rgba(5,8,12,0.55)';
    ctx.fillRect(0, H*0.36, W, 120);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd36e';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('第 '+G.wave+' 波', W/2, H*0.36+58);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#cfe0ee';
    ctx.fillText('准备 ('+Math.ceil(G.transT)+')', W/2, H*0.36+92);
    if(isBossWave(G.wave)){
      ctx.fillStyle = '#ff5b4a';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('⚠ 本波有 BOSS', W/2, H*0.36+118);
    }
    ctx.textAlign = 'left';
  }
  ctx.restore();
}
function updateHud(){
  var p = G.player;
  if(p){
    $('#hpFill').style.width = clamp(p.hp/p.maxHp*100,0,100)+'%';
    $('#hpText').textContent = '血量 '+Math.ceil(p.hp)+'/'+p.maxHp + (p.shield>0 ? ' · 盾x'+p.shield : '');
  }
  var _ir = $('#infoRow');
  var _sv = '第'+G.wave+'/'+MAX_WAVE+'波 · 金币 '+G.runCoins+' · 击杀 '+G.kills + (G.expNeed?(' · 升级 '+G.exp+'/'+G.expNeed):'');
  if (window._lastInfoShown !== _sv) {
    window._lastInfoShown = _sv;
    _ir.textContent = _sv;
    _ir.classList.remove('pop'); void _ir.offsetWidth; _ir.classList.add('pop');
  }
  $('#waveProg').style.width = clamp(G.waveKilled/Math.max(1,G.waveTotal)*100,0,100)+'%';
}


/* ===== 弹窗与界面 ===== */
var overlay = $('#overlay');
function showPanel(html){ overlay.innerHTML = '<div class="panel">'+html+'</div>'; overlay.classList.add('show'); }
function hidePanel(){ overlay.classList.remove('show'); overlay.innerHTML=''; }

function openMenu(){
  G.state = 'menu';
  clearRunIfLevelDone();
  var d = Save_;
  var base = playerBase();
  var html = '<h1>末世小炮手</h1>'
    + '<div class="sub">拖动走位 · 自动开火 · 守住15波 · 一炮倒一片</div>'
    + '<p>💰 金币 <b style="color:#f2b03c">'+d.coins+'</b> ｜ 当前进度 <b>第 '+d.level+'/'+MAX_LEVEL+' 关</b></p>';
  if(d.run && d.run.wave){
    html += '<p style="color:#7fe08a">检测到上次战斗记录：第'+d.run.level+'关 第'+d.run.wave+'波</p>'
      + '<button class="btn blue" id="btnResume">继续战斗（10秒回到原状）</button>';
  }
  html += '<button class="btn" id="btnStart">开始第 '+d.level+' 关</button>'
    + '<h2 style="margin-top:14px">炮台升级（局外金币）</h2>'
    + upRowHtml('atk','攻击力', base.atk, d.lvAtk, upCost(50,d.lvAtk))
    + upRowHtml('hp','血量上限', base.maxHp, d.lvHp, upCost(50,d.lvHp))
    + upRowHtml('rate','射速', base.rate.toFixed(2)+'/秒', d.lvRate, upCost(60,d.lvRate));
  showPanel(html);
  bindMenuBtns();
}
function clearRunIfLevelDone(){
  if(Save_.run && Save_.run.levelDone) clearRun();
}
function upRowHtml(key,name,val,lv,cost){
  return '<div class="upRow"><div><div class="nm">'+name+' <span class="lv">Lv.'+lv+'</span></div>'
    + '<div class="ds">当前 '+val+'</div></div>'
    + '<button class="upBtn'+(Save_.coins<cost?' off':'')+'" data-up="'+key+'" data-cost="'+cost+'">升级<br>'+cost+'💰</button></div>';
}
function bindMenuBtns(){
  var bs = $('#btnStart'), br = $('#btnResume');
  if(bs) bs.onclick = function(){ Snd.resume(); Snd.startMusic(); Snd.click();
    tryEnterGame(Save_.level, null); };
  if(br) br.onclick = function(){ Snd.resume(); Snd.startMusic(); Snd.click();
    var r = Save_.run; tryEnterGame(r.level, r); };
  var ups = document.querySelectorAll('[data-up]');
  for(var i=0;i<ups.length;i++){
    ups[i].onclick = function(){
      var k = this.getAttribute('data-up'), c = parseInt(this.getAttribute('data-cost'),10);
      if(Save_.coins < c){ toast('金币不够'); return; }
      Save_.coins -= c;
      if(k==='atk') Save_.lvAtk++;
      if(k==='hp') Save_.lvHp++;
      if(k==='rate') Save_.lvRate++;
      Save.save(); Snd.coin();
      openMenu();
    };
  }
}
function tryEnterGame(level, snap){
  function go(){ startRun(level, snap); hidePanel(); }
  Save_.interstitialCounter++;
  if(Save_.interstitialCounter >= 2){
    Save_.interstitialCounter = 0;
    Save.save();
    showAdSim('插屏广告', go);
  } else go();
}
function openLevelUp(){
  G.state = 'levelup';
  persistRun();
  var pool = SKILLS.slice();
  var picks = [];
  for(var i=0;i<3 && pool.length;i++){
    var idx = ri(0, pool.length-1);
    picks.push(pool.splice(idx,1)[0]);
  }
  var html = '<h2>⬆ 升级！选一个技能</h2>';
  for(var j=0;j<picks.length;j++){
    var s = picks[j];
    var cur = G.player.skills[s.k]||0;
    html += '<button class="skCard" data-sk="'+s.k+'"><div class="t">'+s.n+'</div>'
      + '<div class="d">'+s.d+'</div>'
      + (cur>0 ? '<div class="cur">当前等级 '+cur+' 级 → 下一级 '+(cur+1)+'</div>' : '<div class="cur">新技能</div>')
      + '</button>';
  }
  showPanel(html);
  var cards = document.querySelectorAll('[data-sk]');
  for(var k=0;k<cards.length;k++){
    cards[k].onclick = function(){
      var kk = this.getAttribute('data-sk');
      G.player.skills[kk] = (G.player.skills[kk]||0) + 1;
      if(kk==='shield') G.player.shield += 3;
      if(kk==='atkup') G.player.atk = Math.round(G.player.atk*1.3);
      if(kk==='rateup') G.player.rate = G.player.rate*1.25;
      Snd.click();
      hidePanel();
      G.state = 'playing';   /* 选完立刻恢复战斗 */
      persistRun();
    };
  }
  Snd.levelup();
}
function onDeath(){
  if(G.reviveTicket){
    G.reviveTicket = false;
    G.player.hp = Math.round(G.player.maxHp*0.5);
    toast('使用免费复活券！');
    persistRun();
    return;
  }
  if(!G.reviveUsed){
    G.state = 'dead';
    Snd.fail();
    persistRun();
    showPanel('<h2>防线失守…</h2><p>血量归零。看一段广告可原地复活，<br>回复 50% 血量继续战斗（每局限 1 次）。</p>'
      + '<button class="btn ad" id="btnReviveAd">📺 看广告复活</button>'
      + '<button class="btn dim" id="btnGiveUp">放弃</button>');
    $('#btnReviveAd').onclick = function(){
      Snd.click();
      showAdSim('激励视频广告', function(){
        G.reviveUsed = true;
        G.player.hp = Math.round(G.player.maxHp*0.5);
        G.zombies = []; G.bullets = [];
        G.spawnQueue = G.spawnQueue.map(function(q){ return q; });
        toast('复活成功！');
        hidePanel();
        G.state = 'playing';
        persistRun();
      });
    };
    $('#btnGiveUp').onclick = function(){ Snd.click(); onFailSettle(); };
  } else {
    Snd.fail();
    onFailSettle();
  }
}
function onFailSettle(){
  G.state = 'settle';
  var remain = MAX_WAVE - G.wave;
  Save_.coins += G.runCoins;
  Save_.fails = (Save_.fails||0) + 1;
  var canExit = Save_.fails >= 3;
  Save_.run = null;
  Save.save();
  var html = '<h2>本局结束</h2>'
    + '<p>差 <b style="color:#ff5b4a">'+remain+'</b> 波守住 —— 就差一点！</p>'
    + '<div class="bigNum" id="failKills">0</div><p>击杀数</p>'
    + '<p>金币 +<b style="color:#f2b03c">'+G.runCoins+'</b></p>'
    + '<button class="btn" id="btnRetry">再战一次</button>'
    + '<button class="btn dim" id="btnMenuFail">回主菜单</button>';
  if(canExit) html += '<p style="color:#7fe08a;margin-top:10px">同一关连败 3 次，给你三选一强力支援：</p>'
    + '<button class="skCard" data-exit="revive"><div class="t">🎟 免费复活券</div><div class="d">下一局失败时自动原地复活，不用看广告</div></button>'
    + '<button class="skCard" data-exit="atk"><div class="t">⚔ 本局攻击 +30%</div><div class="d">下一局炮台攻击力提升三成</div></button>'
    + '<button class="skCard" data-exit="hp"><div class="t">🛡 本关僵尸血量 −10%</div><div class="d">这一关的敌人变脆，更容易割</div></button>';
  showPanel(html);
  rollNumber($('#failKills'), G.kills, 1.6, function(){ Snd.coin(); });
  $('#btnRetry').onclick = function(){ Snd.click(); tryEnterGame(G.level, null); };
  $('#btnMenuFail').onclick = function(){ Snd.click(); Save.save(); openMenu(); };
  var exits = document.querySelectorAll('[data-exit]');
  for(var i=0;i<exits.length;i++){
    exits[i].onclick = function(){
      Save_.failExit = {type:this.getAttribute('data-exit')};
      Save_.fails = 0;
      Save.save();
      toast('已选择支援，下一局生效');
      openMenu();
    };
  }
}
function onWin(){
  G.state = 'settle';
  Snd.win();
  var bonus = 50;
  var earned = G.runCoins + bonus;
  Save_.coins += earned;
  Save_.fails = 0;
  if(G.level < MAX_LEVEL){ Save_.level = G.level + 1; }
  Save_.run = null;
  Save.save();
  var lvlTxt = G.level >= MAX_LEVEL ? '已通全部 '+MAX_LEVEL+' 关！' : '解锁第 '+(G.level+1)+' 关';
  var html = '<h2>🏆 过关！</h2>'
    + '<p>'+lvlTxt+'</p>'
    + '<div class="bigNum" id="winKills">0</div><p>击杀数</p>'
    + '<div class="bigNum" id="winCoins">0</div><p>金币入账（含过关奖励 '+bonus+'）</p>'
    + '<button class="btn ad" id="btnDouble">📺 看广告 金币×2</button><br>'
    + '<button class="btn" id="btnNext">下一关</button>'
    + '<button class="btn dim" id="btnMenuWin">回主菜单</button>';
  showPanel(html);
  rollNumber($('#winKills'), G.kills, 1.8, null);
  rollNumber($('#winCoins'), earned, 1.8, function(){ Snd.coin(); });
  $('#btnDouble').onclick = function(){
    Snd.click();
    var btn = this;
    btn.disabled = true;
    showAdSim('激励视频广告', function(){
      Save_.coins += earned;
      Save.save();
      Snd.coin();
      toast('金币翻倍！+'+earned);
      btn.style.display = 'none';
    });
  };
  $('#btnNext').onclick = function(){ Snd.click(); tryEnterGame(Math.min(MAX_LEVEL, G.level+1), null); };
  $('#btnMenuWin').onclick = function(){ Snd.click(); openMenu(); };
}
function rollNumber(el, target, dur, tick){
  if(!el) return;
  var t0 = performance.now();
  var lastTick = 0;
  function step(now){
    var t = (now - t0)/1000;
    var k = clamp(t/dur, 0, 1);
    var ease = 1 - Math.pow(1-k, 3);
    el.textContent = Math.round(target * ease).toLocaleString();
    if(tick && t - lastTick > 0.12 && k < 1){ lastTick = t; tick(); }
    if(k < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}
function showAdSim(title, onDone){
  G.state = 'ad';
  var left = 3;
  showPanel('<h2>'+title+'</h2><div class="adNote">模拟广告（正式上线接激励视频）</div>'
    + '<div class="adCount" id="adLeft">'+left+'</div>'
    + '<p class="adNote">…</p>');
  var t = setInterval(function(){
    left--;
    var el = $('#adLeft');
    if(el) el.textContent = left;
    if(left <= 0){
      clearInterval(t);
      onDone && onDone();
    }
  }, 1000);
}
var toastT = null;
function toast(msg){
  var el = $('#toast');
  el.textContent = msg;
  el.style.display = 'block';
  if(toastT) clearTimeout(toastT);
  toastT = setTimeout(function(){ el.style.display='none'; }, 1800);
}


/* ===== 输入：拖动走位（触屏+鼠标统一） ===== */
function pointerPos(e){
  var rect = cv.getBoundingClientRect();
  var cx = (e.clientX !== undefined ? e.clientX : (e.touches && e.touches[0].clientX));
  var cy = (e.clientY !== undefined ? e.clientY : (e.touches && e.touches[0].clientY));
  return {x:(cx - rect.left)/rect.width*W, y:(cy - rect.top)/rect.height*H};
}
function onDown(e){
  if(G.state !== 'playing') return;
  e.preventDefault();
  G.pointerDown = true;
  var pt = pointerPos(e);
  movePlayer(pt);
}
function onMove(e){
  if(!G.pointerDown || G.state !== 'playing') return;
  e.preventDefault();
  movePlayer(pointerPos(e));
}
function onUp(){ G.pointerDown = false; }
function movePlayer(pt){
  var p = G.player;
  p.x = clamp(pt.x, p.r+4, W-p.r-4);
  p.y = clamp(pt.y, H*0.45, H-70);
}
cv.addEventListener('pointerdown', onDown);
cv.addEventListener('pointermove', onMove);
window.addEventListener('pointerup', onUp);
cv.addEventListener('touchstart', function(e){ if(G.state==='playing'){ e.preventDefault(); } }, {passive:false});

/* 静音键：右上角，首点才响 */
var muteBtn = $('#muteBtn');
function syncMuteBtn(){ muteBtn.textContent = Snd.muted ? '🔇' : '🔊'; }
syncMuteBtn();
muteBtn.addEventListener('click', function(e){
  e.stopPropagation();
  Snd.resume();
  Snd.setMuted(!Snd.muted);
  if(!Snd.muted) Snd.startMusic();
  Save_.muted = Snd.muted;
  Save.save();
  syncMuteBtn();
});
/* 任何首次交互 → 启动音频（浏览器要求） */
window.addEventListener('pointerdown', function once(){
  Snd.resume();
  Snd.startMusic();
  window.removeEventListener('pointerdown', once);
}, {once:false});
document.addEventListener('visibilitychange', function(){
  if(document.hidden){ Snd.stopMusic(); }
  else if(!Snd.muted && Snd.ctx){ Snd.startMusic(); }
});

/* ===== 主循环 ===== */
function frame(now){
  var dt = Math.min(0.05, (now - G.lastFrame)/1000);
  G.lastFrame = now;
  if(G.state === 'playing' || G.state === 'transition') update(dt);
  draw();
  updateHud();
  requestAnimationFrame(frame);
}

/* ===== 启动 ===== */
function boot(){
  /* 局内存档过期保护：局快照必须和当前关匹配 */
  if(Save_.run && Save_.run.level !== Save_.level && Save_.run.level !== Save_.level){
    Save_.run.level = Save_.run.level; /* 保留：续局以快照的关为准 */
  }
  openMenu();
  requestAnimationFrame(function(t){ G.lastFrame = t; requestAnimationFrame(frame); });
}
boot();

/* ===== 调试钩子（验收脚本用） ===== */
window.__t = {
  G:G, Save:Save, Snd:Snd, startRun:startRun, startWave:startWave,
  SKILLS:SKILLS, zhBase:zhBase, waveFactor:waveFactor, MAX_LEVEL:MAX_LEVEL, MAX_WAVE:MAX_WAVE,
  openLevelUp:openLevelUp, onDeath:onDeath, onFailSettle:onFailSettle, onWin:onWin,
  openMenu:openMenu,
  damageZombie:damageZombie, killZombie:killZombie, playerHit:playerHit,
  persistRun:persistRun, clearRun:clearRun, playerBase:playerBase, Save_:Save_
};

/* ===== 升级：报错提示（复用现成 toast） ===== */
window.addEventListener('error', function(e){
  toast('出错了：' + ((e && e.message) || '未知错误'));
});
