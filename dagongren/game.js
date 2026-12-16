/* 打工人升职记 v1.0 · 代码技术官 2026-12-12
   按立项卡「必须有 9 条」开发：摆道具/相邻联动/KPI升职/肉鸽补牌/连败出口/复活广告位/退出无损/结算数字爆炸/分享卡 */
'use strict';

/* ---------- 道具目录（22 种 ≥20） ---------- */
var CATALOG = [
  {id:'coffee',name:'咖啡',icon:'☕',base:15},
  {id:'waimai',name:'外卖',icon:'🍱',base:15},
  {id:'keyboard',name:'键盘',icon:'⌨️',base:15},
  {id:'fapiao',name:'发票',icon:'🧾',base:15},
  {id:'plant',name:'绿植',icon:'🪴',base:15},
  {id:'monitor',name:'显示器',icon:'🖥️',base:15},
  {id:'snack',name:'零食',icon:'🍪',base:15},
  {id:'sticky',name:'便利贴',icon:'🗒️',base:15},
  {id:'lamp',name:'加班灯',icon:'💡',base:15},
  {id:'clockin',name:'打卡机',icon:'🕐',base:15},
  {id:'slipper',name:'拖鞋',icon:'🩴',base:15},
  {id:'goji',name:'枸杞茶',icon:'🍵',base:15},
  {id:'calc',name:'计算器',icon:'🧮',base:15},
  {id:'folder',name:'文件夹',icon:'📁',base:15},
  {id:'printer',name:'打印机',icon:'🖨️',base:15},
  {id:'stapler',name:'订书机',icon:'📎',base:15},
  {id:'earphone',name:'耳机',icon:'🎧',base:15},
  {id:'whiteboard',name:'白板',icon:'📓',base:15},
  {id:'water',name:'饮水机',icon:'🚰',base:15},
  {id:'fan',name:'小风扇',icon:'🌬️',base:15},
  {id:'cushion',name:'抱枕',icon:'🛋️',base:15},
  {id:'charger',name:'充电线',icon:'🔌',base:15}
];
var RARE = {id:'raise',name:'加薪单',icon:'💰',base:150}; // 连败出口稀有道具

/* ---------- 相邻联动组合表（16 条 ≥12） ---------- */
var COMBOS = [
  {a:'coffee',b:'keyboard',v:80,label:'加班冲刺'},
  {a:'waimai',b:'fapiao',v:50,label:'报销款'},
  {a:'plant',b:'monitor',v:40,label:'护眼搭档'},
  {a:'snack',b:'goji',v:45,label:'摸鱼下午茶'},
  {a:'lamp',b:'coffee',v:90,label:'通宵爆肝'},
  {a:'clockin',b:'keyboard',v:55,label:'全勤标记'},
  {a:'slipper',b:'cushion',v:35,label:'工位躺平'},
  {a:'calc',b:'fapiao',v:60,label:'精打细算'},
  {a:'folder',b:'sticky',v:50,label:'待办清零'},
  {a:'printer',b:'folder',v:65,label:'材料齐活'},
  {a:'stapler',b:'calc',v:55,label:'报表装订'},
  {a:'earphone',b:'snack',v:40,label:'带薪追剧'},
  {a:'whiteboard',b:'sticky',v:70,label:'头脑风暴'},
  {a:'water',b:'goji',v:45,label:'养生续命'},
  {a:'fan',b:'waimai',v:50,label:'干饭神器'},
  {a:'charger',b:'monitor',v:60,label:'电量拉满'}
];
var comboMap = {};
COMBOS.forEach(function(c){
  comboMap[c.a+'|'+c.b] = c;
  comboMap[c.b+'|'+c.a] = c;
});
function comboBetween(a,b){ return comboMap[a+'|'+b] || null; }
function itemById(id){
  if(id === RARE.id) return RARE;
  for(var i=0;i<CATALOG.length;i++){ if(CATALOG[i].id===id) return CATALOG[i]; }
  return null;
}

/* ---------- 职级线（10 关） ---------- */
var RANKS = ['实习生','专员','主管','经理','高级经理','总监','高级总监','副总裁','高级副总裁','CEO'];
function baseTarget(n){ return 300 + (n-1)*150; }   // L1=300 … L10=1650（立项卡功能3）
function kpiMult(n){ return 1 + (n-1)/9; }          // 职级倍率 1.0→2.0，保 L10 可达成
function poolFor(n){ return CATALOG.slice(0, Math.min(12+n, CATALOG.length)); } // 新道具逐关解锁

/* ---------- 存储（功能7：随时退出无损） ---------- */
var SAVE_KEY = 'dagongren_save_v1';
var canStore = true;
try{ localStorage.setItem('__t','1'); localStorage.removeItem('__t'); }
catch(e){ canStore = false; }
var memStore = {};
function rawSave(str){ if(canStore){ try{ localStorage.setItem(SAVE_KEY,str); return true; }catch(e){ canStore=false; } } memStore[SAVE_KEY]=str; return false; }
function rawLoad(){ if(canStore){ try{ return localStorage.getItem(SAVE_KEY); }catch(e){ canStore=false; } } return memStore[SAVE_KEY]||null; }


/* ---------- 音频（工单②：循环BGM＋五类音效＋静音键，首点才响） ---------- */
var actx = null, master = null, bgmTimer = null;
var state = null; // 后面初始化
function audioReady(){ return actx !== null; }
function ensureAudio(){
  if(actx) { if(actx.state==='suspended') actx.resume(); return; }
  var AC = window.AudioContext || window.webkitAudioContext;
  if(!AC) return;
  actx = new AC();
  master = actx.createGain();
  master.gain.value = state && state.muted ? 0 : 0.9;
  master.connect(actx.destination);
  startBgm();
}
function tone(freq,at,dur,type,vol){
  if(!actx) return;
  var o = actx.createOscillator(), g = actx.createGain();
  o.type = type||'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(vol||0.1, at+0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, at+dur);
  o.connect(g); g.connect(master);
  o.start(at); o.stop(at+dur+0.05);
}
function startBgm(){
  if(bgmTimer) return;
  var chords=[[261.63,329.63,392],[196,246.94,293.66],[220,261.63,329.63],[174.61,220,261.63]];
  var mel=[523.25,587.33,659.25,783.99];
  var bar=0;
  function scheduleBar(){
    var t = actx.currentTime + 0.05;
    var ch = chords[bar%4];
    for(var i=0;i<ch.length;i++) tone(ch[i], t, 1.9, 'triangle', 0.035);
    for(var j=0;j<4;j++) tone(mel[(bar*2+j)%4], t+j*0.5, 0.34, 'sine', 0.045);
    bar++;
    bgmTimer = setTimeout(scheduleBar, 2000);
  }
  scheduleBar();
}
function sfxPlace(){ if(!actx)return; var t=actx.currentTime; tone(440,t,0.12,'square',0.12); tone(660,t+0.06,0.14,'square',0.10); }
function sfxCombo(){ if(!actx)return; var t=actx.currentTime; tone(880,t,0.16,'sine',0.14); tone(1320,t+0.07,0.2,'sine',0.12); }
function sfxPromote(){ if(!actx)return; var t=actx.currentTime; [523.25,659.25,783.99,1046.5].forEach(function(f,i){ tone(f,t+i*0.13,0.3,'triangle',0.14); }); }
function sfxFail(){ if(!actx)return; var t=actx.currentTime; [392,329.63,261.63,196].forEach(function(f,i){ tone(f,t+i*0.16,0.25,'sawtooth',0.09); }); }
function sfxClick(){ if(!actx)return; var t=actx.currentTime; tone(1200,t,0.06,'square',0.08); }

/* ---------- 游戏状态 ---------- */
function freshLevel(st, keepFactor){
  var pool = poolFor(st.level);
  st.grid = []; for(var i=0;i<16;i++) st.grid.push(null);
  st.grid[Math.floor(Math.random()*16)] = pool[Math.floor(Math.random()*pool.length)].id;
  var idx2 = Math.floor(Math.random()*16);
  while(st.grid[idx2]) idx2 = Math.floor(Math.random()*16);
  st.grid[idx2] = pool[Math.floor(Math.random()*pool.length)].id;
  st.hand = []; for(var k=0;k<3;k++) st.hand.push(pool[Math.floor(Math.random()*pool.length)].id);
  st.kpi = 0;
  if(!keepFactor) st.targetFactor = 1;
  st.revived = false;
  st.hint = null;
  st.lastGainLog = [];
}
function newState(){
  var st = {
    level:1, muted:false, failStreak:0, v:1
  };
  freshLevel(st);
  return st;
}
function loadState(){
  var raw = rawLoad();
  if(raw){
    try{
      var st = JSON.parse(raw);
      if(st && st.v===1 && st.grid && st.grid.length===16 && st.hand && st.hand.length===3) return st;
    }catch(e){}
  }
  return null;
}
function save(){
  if(state) rawSave(JSON.stringify(state));
}

/* ---------- 工具 ---------- */
function neighbors(i){
  var r = Math.floor(i/4), c = i%4, out=[];
  if(r>0) out.push(i-4);
  if(r<3) out.push(i+4);
  if(c>0) out.push(i-1);
  if(c<3) out.push(i+1);
  return out;
}
function emptyCells(){
  var out=[]; for(var i=0;i<16;i++) if(!state.grid[i]) out.push(i);
  return out;
}
function effTarget(){ return Math.round(baseTarget(state.level) * (state.targetFactor||1)); }
function recommendCell(itemId){
  var empties = emptyCells();
  if(!empties.length) return -1;
  var best = empties[0], bestGain = -1;
  empties.forEach(function(ci){
    var g = 0;
    neighbors(ci).forEach(function(ni){
      if(state.grid[ni]){
        var c = comboBetween(itemId, state.grid[ni]);
        if(c) g += c.v;
      }
    });
    if(g > bestGain){ bestGain = g; best = ci; }
  });
  return best;
}


/* ---------- 核心流程：摆放 / 联动 / 升职 / 失败 ---------- */
var comboLogArr = [];
function pushLog(txt){
  comboLogArr.unshift(txt);
  if(comboLogArr.length>6) comboLogArr.pop();
}
function placeCard(handIdx, cellIdx){
  var itemId = state.hand[handIdx];
  if(!itemId) return false;
  if(cellIdx==null || cellIdx<0 || state.grid[cellIdx]) cellIdx = recommendCell(itemId);
  if(cellIdx<0) return false;
  var cellEl = cellEls[cellIdx];
  state.grid[cellIdx] = itemId;
  state.hand.splice(handIdx,1);
  if(state.hint){ state.hint = null; }

  var mult = kpiMult(state.level);
  var item = itemById(itemId);
  var gain = Math.round(item.base * mult);
  var lines = [{cell:cellIdx, text:'+'+gain, combo:false}];
  neighbors(cellIdx).forEach(function(ni){
    var other = state.grid[ni];
    if(!other || other===RARE.id && itemId===RARE.id) return;
    var c = comboBetween(itemId, other);
    if(c){
      var gv = Math.round(c.v * mult);
      gain += gv;
      lines.push({cell:ni, text:'+'+gv+' '+c.label, combo:true});
      pushLog(c.label+'：'+item.name+'＋'+itemById(other).name+' ＋'+gv+' KPI');
    }
  });
  state.kpi += gain;
  sfxPlace();
  if(lines.length>1) sfxCombo();
  renderGrid(lines, cellIdx);
  renderHand(); renderHUD(); renderLog();
  save();

  if(state.kpi >= effTarget()){ promote(); return true; }
  if(emptyCells().length===0){ doFail(); return true; }

  /* 功能4：肉鸽补牌（稀有加薪单不进随机池） */
  var pool = poolFor(state.level);
  state.hand.push(pool[Math.floor(Math.random()*pool.length)].id);
  renderHand(); save();
  return true;
}

/* 功能3+8：升职（数字滚动 1.5-2 秒）＋功能9 分享卡 */
var winKpi = 0, winRank = '';
function promote(){
  winKpi = state.kpi; winRank = RANKS[state.level-1];
  sfxPromote();
  state.failStreak = 0;
  var achieved = state.level;
  state.level++;
  if(state.level > 10){ // 通关
    freshLevel(state);
    state.finished = true;
    save();
    showWin('通关！', '你已经从实习生一路升到 CEO，打工人之光！');
    return;
  }
  freshLevel(state);
  save();
  showWin('升职！', '恭喜达成「'+winRank+'」· KPI '+winKpi+'｜下一关：'+RANKS[state.level-1]+'（目标 '+effTarget()+'）');
  void achieved;
}
function showWin(title, sub){
  var ov = document.getElementById('ovWin');
  document.getElementById('winTitle').textContent = title;
  document.getElementById('winSub').textContent = sub;
  var big = document.getElementById('bigNum');
  var img = document.getElementById('shareImg');
  img.style.display='none';
  var shareBtn = document.getElementById('btnShare');
  shareBtn.disabled = true; shareBtn.textContent='📸 结算结算中…';
  ov.classList.add('show');
  var t0 = performance.now(), dur = 1700; // 1.5-2 秒滚动
  function tick(t){
    var p = Math.min(1,(t-t0)/dur);
    var eased = 1-Math.pow(1-p,3);
    big.textContent = Math.round(winKpi*eased).toLocaleString();
    if(p<1) requestAnimationFrame(tick);
    else{
      // 升职动画结束后 2 秒内出现分享按钮（这里立即出现）
      shareBtn.disabled=false; shareBtn.textContent='📸 生成升职分享卡';
    }
  }
  requestAnimationFrame(tick);
}

/* 功能9：分享卡（canvas 截图 ≤3 秒） */
function makeShareCard(){
  var cv = document.createElement('canvas');
  cv.width=750; cv.height=1000;
  var x = cv.getContext('2d');
  var g = x.createLinearGradient(0,0,0,1000);
  g.addColorStop(0,'#1b2430'); g.addColorStop(1,'#0f141a');
  x.fillStyle=g; x.fillRect(0,0,750,1000);
  x.strokeStyle='#ffc53d'; x.lineWidth=6; x.strokeRect(28,28,694,944);
  x.fillStyle='#ffc53d'; x.font='bold 44px sans-serif'; x.textAlign='center';
  x.fillText('打工人升职记',375,150);
  x.fillStyle='#e8edf2'; x.font='bold 76px sans-serif';
  x.fillText(winRank,375,340);
  x.font='42px sans-serif'; x.fillStyle='#9fb0c0';
  x.fillText('KPI 达成',375,430);
  x.fillStyle='#ffc53d'; x.font='bold 96px sans-serif';
  x.fillText(String(winKpi),375,540);
  x.font='36px sans-serif'; x.fillStyle='#e8edf2';
  x.fillText('我已经升到「'+winRank+'」',375,700);
  x.fillText('你呢？快来挑战！',375,760);
  var d = new Date();
  x.font='26px sans-serif'; x.fillStyle='#8494a5';
  x.fillText(d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate(),375,900);
  return cv.toDataURL('image/png');
}


/* ---------- 功能5 连败出口 ＋ 功能6 复活广告位 ---------- */
var pendingWin = false;
function doFail(){
  state.failStreak++;
  sfxFail();
  save();
  var ov = document.getElementById('ovFail');
  document.getElementById('failText').textContent =
    '工位摆满了，KPI '+state.kpi+' / 目标 '+effTarget()+'（'+RANKS[state.level-1]+'）';
  var aid = document.getElementById('aidBox');
  aid.style.display = state.failStreak>=3 ? 'block' : 'none'; // 连败3次自动三选一
  var rv = document.getElementById('btnRevive');
  rv.disabled = state.revived;
  rv.textContent = state.revived ? '本局已用过续命' : '▶ 看广告续命（KPI +30%，本局限 1 次）';
  ov.classList.add('show');
}
function retryLevel(keepFactor){
  document.getElementById('ovFail').classList.remove('show');
  freshLevel(state, keepFactor); // keepFactor=true 时保留降目标
  save();
  renderAll();
}
/* 看广告续命：KPI +30%，随机回收 3 件道具腾格子，每局限 1 次 */
function revive(){
  state.revived = true;
  document.getElementById('ovFail').classList.remove('show');
  var ov = document.getElementById('ovAd');
  ov.classList.add('show');
  var n = 3, cd = document.getElementById('adCount'), btn = document.getElementById('btnAdDone');
  btn.disabled = true; btn.textContent='请稍候…';
  var timer = setInterval(function(){
    n--;
    if(n<=0){
      clearInterval(timer);
      cd.textContent='✓';
      btn.disabled=false; btn.textContent='领取奖励';
    } else cd.textContent = n;
  },1000);
  btn.onclick = function(){
    ov.classList.remove('show');
    state.kpi += Math.round(effTarget()*0.3);
    var occ=[]; for(var i=0;i<16;i++) if(state.grid[i]) occ.push(i);
    for(var k=0;k<3 && occ.length;k++){
      var j=Math.floor(Math.random()*occ.length);
      state.grid[occ[j]]=null; occ.splice(j,1);
    }
    sfxCombo();
    save(); renderAll();
    if(state.kpi >= effTarget()) promote();
    else if(emptyCells().length===0) doFail();
  };
}
/* 三选一：①稀有道具 ②目标降20% ③高亮联动提示 —— 选完自动重开本关 */
function applyAid(kind){
  if(kind==='item'){ state.pendingRare = true; }
  if(kind==='target'){ state.targetFactor = 0.8; }
  if(kind==='hint'){
    var h = findHint();
    if(h) state.hint = h;
  }
  state.failStreak = 0;
  document.getElementById('ovFail').classList.remove('show');
  freshLevel(state, kind==='target');
  if(kind==='item'){
    var pool = poolFor(state.level);
    state.hand[0] = RARE.id;
    void pool;
  }
  save(); renderAll();
}
function findHint(){
  var best=null, bestV=-1;
  for(var hi=0; hi<state.hand.length; hi++){
    var it = itemById(state.hand[hi]);
    if(!it) continue;
    var empties = emptyCells();
    for(var ei=0; ei<empties.length; ei++){
      var ci = empties[ei], v=0;
      neighbors(ci).forEach(function(ni){
        if(state.grid[ni]){
          var c = comboBetween(it.id, state.grid[ni]);
          if(c) v += c.v;
        }
      });
      if(v>bestV){ bestV=v; best={handIdx:hi, cellIdx:ci, v:v}; }
    }
  }
  return best;
}


/* ---------- 渲染 ---------- */
var cellEls = [];
var pendingRare = false; // 选了稀有道具后下一张手牌强制是加薪单
function renderHUD(){
  var t = effTarget();
  document.getElementById('rankBadge').textContent = RANKS[state.level-1]||'CEO';
  var _kt = document.getElementById('kpiText');
  var _sv = 'KPI '+state.kpi+' / '+t+'（'+RANKS[state.level-1]+'）';
  if (window._lastKpiShown !== _sv) {
    window._lastKpiShown = _sv;
    _kt.textContent = _sv;
    _kt.classList.remove('pop'); void _kt.offsetWidth; _kt.classList.add('pop');
  }
  var pct = Math.min(100, Math.round(state.kpi/t*100));
  document.getElementById('kpiFill').style.width = pct+'%';
  var m = kpiMult(state.level);
  document.getElementById('multText').textContent = '职级倍率 ×'+m.toFixed(2);
}
function renderGrid(floats, popIdx){
  var g = document.getElementById('grid');
  if(!g.children.length){
    for(var i=0;i<16;i++){
      var d = document.createElement('div');
      d.className='cell empty'; d.dataset.idx=i;
      d.addEventListener('click', onCellClick);
      g.appendChild(d);
      cellEls.push(d);
    }
  }
  for(var i2=0;i2<16;i2++){
    var el = cellEls[i2], id = state.grid[i2];
    el.classList.remove('rec','chosen','hint');
    el.classList.toggle('empty', !id);
    if(id){
      var it = itemById(id);
      el.innerHTML = '<div class="item">'+it.icon+'<span class="nm">'+it.name+'</span></div>';
      if(popIdx===i2) el.classList.add('pop');
    } else {
      el.textContent = '';
    }
  }
  if(floats) floats.forEach(function(f){
    var s = document.createElement('span');
    s.className = 'float-txt'+(f.combo?' combo':'');
    s.textContent = f.text;
    cellEls[f.cell].appendChild(s);
    setTimeout(function(){ if(s.parentNode) s.parentNode.removeChild(s); }, 950);
  });
  var rec = null;
  if(selectedCard>=0 && state.hand[selectedCard]) rec = recommendCell(state.hand[selectedCard]);
  if(rec!=null && rec>=0) cellEls[rec].classList.add('rec');
  if(chosenCell>=0) cellEls[chosenCell].classList.add('chosen');
  if(state.hint){
    if(cellEls[state.hint.cellIdx]) cellEls[state.hint.cellIdx].classList.add('hint');
  }
}
function renderHand(){
  var h = document.getElementById('hand');
  h.innerHTML='';
  state.hand.forEach(function(id, i){
    var it = itemById(id);
    var d = document.createElement('div');
    d.className='card'; d.dataset.idx=i;
    d.innerHTML = it.icon+'<span class="nm">'+it.name+'</span>';
    if(i===selectedCard) d.style.borderColor='#ffc53d';
    if(state.hint && state.hint.handIdx===i) d.classList.add('hint');
    d.addEventListener('click', onCardClick);
    h.appendChild(d);
  });
}
function renderLog(){
  document.getElementById('comboLog').innerHTML = comboLogArr.length
    ? '最近联动：'+comboLogArr.map(function(t){return '<b>'+t+'</b>';}).join('｜')
    : '联动组合表共 '+COMBOS.length+' 条：咖啡＋键盘＝加班冲刺、外卖＋发票＝报销款…摆在一起就吃分！';
}
function renderAll(){ renderHUD(); renderGrid(); renderHand(); renderLog(); }

/* ---------- 交互 ---------- */
var selectedCard = -1, chosenCell = -1;
function onCardClick(e){
  ensureAudio(); sfxClick();
  var idx = parseInt(e.currentTarget.dataset.idx,10);
  var targetCell = (chosenCell>=0 && !state.grid[chosenCell]) ? chosenCell : null; // 自选位置优先
  var used = placeCard(idx, targetCell);
  if(used){ selectedCard=-1; chosenCell=-1; renderGrid(); }
}
function onCellClick(e){
  ensureAudio(); sfxClick();
  var idx = parseInt(e.currentTarget.dataset.idx,10);
  if(state.grid[idx]){ chosenCell=-1; renderGrid(); return; }
  if(selectedCard>=0){
    var ok = placeCard(selectedCard, idx);
    if(ok){ selectedCard=-1; chosenCell=-1; renderGrid(); }
  } else {
    chosenCell = (chosenCell===idx) ? -1 : idx; // 先选格子再点手牌＝自选位置
    renderGrid();
  }
}

/* ---------- 初始化 ---------- */
function init(){
  state = loadState() || newState();
  if(state.pendingRare){ // 上局选了稀有道具还没发
    if(state.hand.indexOf(RARE.id)<0) state.hand[0]=RARE.id;
    state.pendingRare=false;
  }
  save();
  document.getElementById('muteBtn').addEventListener('click', function(e){
    e.stopPropagation();
    ensureAudio();
    state.muted = !state.muted;
    if(master) master.gain.value = state.muted?0:0.9;
    e.currentTarget.textContent = state.muted?'🔇':'🔊';
    e.currentTarget.classList.toggle('muted', state.muted);
    save(); sfxClick();
  });
  if(state.muted){
    var mb=document.getElementById('muteBtn');
    mb.textContent='🔇'; mb.classList.add('muted');
  }
  document.getElementById('btnRetry').addEventListener('click', function(){ sfxClick(); retryLevel(false); });
  document.getElementById('btnRevive').addEventListener('click', function(){ sfxClick(); revive(); });
  document.getElementById('aidItem').addEventListener('click', function(){ sfxClick(); applyAid('item'); });
  document.getElementById('aidTarget').addEventListener('click', function(){ sfxClick(); applyAid('target'); });
  document.getElementById('aidHint').addEventListener('click', function(){ sfxClick(); applyAid('hint'); });
  document.getElementById('btnShare').addEventListener('click', function(){
    sfxClick();
    var url = makeShareCard();
    var img = document.getElementById('shareImg');
    img.src = url; img.style.display='block';
  });
  document.getElementById('btnNext').addEventListener('click', function(){
    sfxClick();
    document.getElementById('ovWin').classList.remove('show');
    if(state.finished){ // 通关后新周目
      state.finished=false; state.level=1; freshLevel(state); save();
    }
    renderAll();
  });
  document.body.addEventListener('pointerdown', ensureAudio, {once:false});
  renderAll();
  if(!canStore){
    document.getElementById('storageNote').textContent='（当前环境不支持本地存储，进度仅本次打开内有效）';
  }
}
/* 自动化验证钩子（不影响正常玩法） */
window.__dg = {
  get state(){ return state; },
  place:function(h,c){ return placeCard(h,c); },
  forceFail:function(){ doFail(); },
  setKpi:function(v){ state.kpi=v; save(); renderHUD(); },
  snapshot:function(){ return JSON.stringify({grid:state.grid,hand:state.hand,kpi:state.kpi,level:state.level}); },
  audioReady: audioReady
};
init();

/* ---------- 升级：报错限频 toast ---------- */
(function(){
  var t = document.getElementById('errToast');
  if (!t) return;
  window.addEventListener('error', function(e){
    t.textContent = '出错了：' + ((e && e.message) || '未知错误');
    t.style.display = 'block';
    clearTimeout(window._errTimer);
    window._errTimer = setTimeout(function(){ t.style.display = 'none'; }, 4000);
  });
})();
