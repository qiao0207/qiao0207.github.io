/* =====================================================================
 * 冰河点将台 · 新游戏#9 三国冰河放置（蜡笔手绘噪点 · 冰雪军帐）
 * 美术/玩法按《需求拆解产品经理-新游戏立项卡#9-v1.0-20261212》锁定
 * ===================================================================== */
'use strict';

/* ---------------- 常量：武将 6 族 × 4 名 = 24 ---------------- */
const FAMS = [
  {name:'蜀汉', col:'#C4402F'},
  {name:'曹魏', col:'#4A7A96'},
  {name:'东吴', col:'#4E7A50'},
  {name:'群雄', col:'#8B5AA6'},
  {name:'军师', col:'#D9A441'},
  {name:'猛将', col:'#B0653A'}
];
const HEROES = [
  {id:'guanyu',  name:'关羽', fam:0, w:'blade'},
  {id:'zhangfei',name:'张飞', fam:0, w:'spear'},
  {id:'zhaoyun', name:'赵云', fam:0, w:'sword'},
  {id:'zhuge',   name:'诸葛亮',fam:0, w:'fan'},
  {id:'zhangliao',name:'张辽', fam:1, w:'sword'},
  {id:'dianwei', name:'典韦', fam:1, w:'hammer'},
  {id:'xuchu',   name:'许褚', fam:1, w:'hammer'},
  {id:'xiahou',  name:'夏侯惇',fam:1, w:'blade'},
  {id:'zhouyu',  name:'周瑜', fam:2, w:'fan'},
  {id:'luxun',   name:'陆逊', fam:2, w:'fan'},
  {id:'ganning', name:'甘宁', fam:2, w:'blade'},
  {id:'taishici',name:'太史慈',fam:2, w:'bow'},
  {id:'lvbu',    name:'吕布', fam:3, w:'spear'},
  {id:'diaochan',name:'貂蝉', fam:3, w:'fan'},
  {id:'huaxiong',name:'华雄', fam:3, w:'blade'},
  {id:'yuanshao',name:'袁绍', fam:3, w:'sword'},
  {id:'guojia',  name:'郭嘉', fam:4, w:'fan'},
  {id:'xunyu',   name:'荀彧', fam:4, w:'fan'},
  {id:'pangtong',name:'庞统', fam:4, w:'fan'},
  {id:'sima',    name:'司马懿',fam:4, w:'sword'},
  {id:'machao',  name:'马超', fam:5, w:'spear'},
  {id:'huangzhong',name:'黄忠',fam:5, w:'bow'},
  {id:'xuhuang', name:'徐晃', fam:5, w:'axe'},
  {id:'sunce',   name:'孙策', fam:5, w:'blade'}
];
const SUMMON_COST = 10;      // 召唤一名武将需碎片
const BIOMS = [
  {lv:1,  name:'冰原雪道'},   {lv:6,  name:'霜风隘口'},
  {lv:11, name:'冻湖栈桥'},   {lv:16, name:'雪松林海'},
  {lv:21, name:'寒鸦要塞'},   {lv:26, name:'北境雪城'}
];
const BOSSES = [
  '雪怪大王 · 暴风雪之主','冰牙巨兽 · 碎川者','霜爪狼王 · 白灾',
  '冰甲熊霸 · 雪崩','寒潮魔将 · 冻土','玄冰古龙 · 千年霜'
];

/* ---------------- 状态 ---------------- */
const SAVE_KEY = 'iceage9_save_v1';
let S = null; // state
function freshState(){
  return {
    food:0, gold:0, poolFood:0, poolGold:0,
    herolv:1, citylv:1,
    level:1, waveHp:0, waveMax:0, battleOn:true,
    boxes:0, shards:{}, unlocked:[], famsLit:[],
    exp:{bossIdx:0, nextAt:0, best:0, wins:0, settleCount:0},
    lbSeed:[92000,76000,61000,48000,39000,31000,26000,21000,17000,13000],
    lastSeen:Date.now(),
    muted:false
  };
}
function loadState(){
  try{
    const raw = localStorage.getItem(SAVE_KEY);
    if(raw){ const s = JSON.parse(raw); const f = freshState(); return Object.assign(f, s, {exp:Object.assign(freshState().exp, s.exp||{})}); }
  }catch(e){}
  return freshState();
}
let saveTimer = null;
function save(){
  if(saveTimer) return;
  saveTimer = setTimeout(()=>{ saveTimer=null; try{ S.lastSeen=Date.now(); localStorage.setItem(SAVE_KEY, JSON.stringify(S)); }catch(e){} }, 250);
}
window.addEventListener('beforeunload', ()=>{ try{ S.lastSeen=Date.now(); localStorage.setItem(SAVE_KEY, JSON.stringify(S)); }catch(e){} });

/* ---------------- 数值 ---------------- */
function famLitCount(){ return S.famsLit.length; }
function power(){
  const base = 100 + S.herolv*50 + S.citylv*30 + (S.unlocked.length*40);
  return Math.floor(base * (1 + famLitCount()*0.05));  // 每族 +5%
}
function foodPerSec(){ return 2 + S.citylv*3 + S.unlocked.length*2; }
function goldPerSec(){ return 1 + Math.floor(S.citylv*1.5); }
function heroCost(){ return Math.floor(50*Math.pow(1.25, S.herolv-1)); }
function cityCost(){ return Math.floor(80*Math.pow(1.3, S.citylv-1)); }
function fmt(n){
  n = Math.floor(n);
  if(n>=100000000) return (n/100000000).toFixed(1)+'亿';
  if(n>=10000) return (n/10000).toFixed(1)+'万';
  return String(n);
}
function waveHpTotal(lv){ return 900 + lv*300; }
function armyDps(){ return power()*2; }

/* ---------------- 音频引擎（WebAudio 合成，无外部文件） ---------------- */
const Audio2 = (()=>{
  let ctx=null, master=null, bgmGain=null, bgmTimer=null, unlocked=false;
  function ensure(){
    if(!ctx){
      const AC = window.AudioContext||window.webkitAudioContext;
      if(!AC) return false;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = S.muted?0:0.8; master.connect(ctx.destination);
      bgmGain = ctx.createGain(); bgmGain.gain.value = 0.16; bgmGain.connect(master);
    }
    if(ctx.state==='suspended') ctx.resume();
    return true;
  }
  function unlock(){ // 首点才响
    if(unlocked) return;
    if(!ensure()) return;
    unlocked = true;
    startBGM();
  }
  function tone(f, t0, dur, type, vol, dest){
    const o=ctx.createOscillator(), g=ctx.createGain();
    o.type=type||'sine'; o.frequency.value=f;
    g.gain.setValueAtTime(0.0001,t0);
    g.gain.exponentialRampToValueAtTime(vol,t0+0.012);
    g.gain.exponentialRampToValueAtTime(0.0001,t0+dur);
    o.connect(g); g.connect(dest||master);
    o.start(t0); o.stop(t0+dur+0.05);
  }
  function noise(t0,dur,vol,fLP){
    const len=Math.floor(ctx.sampleRate*dur);
    const buf=ctx.createBuffer(1,len,ctx.sampleRate);
    const d=buf.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*(1-i/len);
    const src=ctx.createBufferSource(); src.buffer=buf;
    const g=ctx.createGain(); g.gain.value=vol;
    const f=ctx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=fLP||1200;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0);
  }
  /* 五类音效 + 滴答 */
  const sfx = {
    coin(){ // ① 一键领取「哗啦」金币声
      if(!ensure())return; const t=ctx.currentTime;
      [1320,1760,2217,2637,1976].forEach((f,i)=> tone(f, t+i*0.045, 0.16, 'triangle', 0.22));
      tone(880, t, 0.22, 'sine', 0.16);
    },
    box(){ // ② 开箱「嘭→叮」两段
      if(!ensure())return; const t=ctx.currentTime;
      noise(t, 0.14, 0.5, 500); tone(120, t, 0.14, 'sine', 0.5);
      tone(1760, t+0.24, 0.4, 'triangle', 0.28); tone(2637, t+0.30, 0.5, 'sine', 0.18);
    },
    upgrade(){ // ③ 升级/战力上行
      if(!ensure())return; const t=ctx.currentTime;
      [523,659,784,1047].forEach((f,i)=> tone(f, t+i*0.07, 0.18, 'triangle', 0.24));
    },
    hit(){ // ④ 战斗打击
      if(!ensure())return; const t=ctx.currentTime;
      noise(t, 0.07, 0.28, 900); tone(180+Math.random()*60, t, 0.08, 'square', 0.12);
    },
    collection(){ // ⑤ 图鉴点亮/称号
      if(!ensure())return; const t=ctx.currentTime;
      [784,988,1319,1568,2093].forEach((f,i)=> tone(f, t+i*0.08, 0.3, 'triangle', 0.26));
    },
    tick(){ // ⑥ 远征最后 5 秒滴答
      if(!ensure())return; const t=ctx.currentTime;
      tone(1600, t, 0.05, 'square', 0.14);
    },
    bossdown(){ if(!ensure())return; const t=ctx.currentTime;
      noise(t,0.3,0.5,400); tone(98,t,0.5,'sine',0.4); [660,880,1320].forEach((f,i)=>tone(f,t+0.3+i*0.09,0.25,'triangle',0.2));
    }
  };
  /* 循环 BGM：五声音阶轻拨弦 */
  const MELODY = [ // [beat, freq, len]
    [0,392,1],[1,440,1],[2,523,2],[4,440,1],[5,392,1],[6,330,2],
    [8,392,1],[9,440,1],[10,587,2],[12,523,1],[13,440,1],[14,392,2],
    [16,294,1],[17,330,1],[18,392,2],[20,440,1],[21,523,1],[22,440,2],
    [24,392,1],[25,330,1],[26,294,2],[28,330,1],[29,392,1],[30,262,2]
  ];
  const BEAT = 0.36;
  function startBGM(){
    if(bgmTimer) return;
    let beat = 0;
    const play = ()=>{
      if(!ctx || S.muted) { return; }
      const t = ctx.currentTime + 0.05;
      MELODY.forEach(([b,f,l])=>{
        if(b>=beat && b<beat+8){
          tone(f, t+(b-beat)*BEAT, l*BEAT*0.92, 'triangle', 0.5, bgmGain);
          if(b%4===0) tone(f/2, t+(b-beat)*BEAT, l*BEAT*0.9, 'sine', 0.3, bgmGain);
        }
      });
      beat += 8; if(beat>=32) beat=0;
    };
    play();
    bgmTimer = setInterval(play, 8*BEAT*1000);
  }
  function setMuted(m){
    if(ctx && master) master.gain.value = m?0:0.8;
  }
  return {unlock, sfx, setMuted, isUnlocked:()=>unlocked};
})();

/* ---------------- SVG 美术（蜡笔噪点） ---------------- */
const NOISE_FILTER = `<filter id="crayon"><feTurbulence type="fractalNoise" baseFrequency="0.12" numOctaves="2" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.4"/></filter>`;
function svgWrap(w,h,inner,id){
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">
  <defs>${NOISE_FILTER.replace('id="crayon"','id="crayon'+(id||'a')+'"')}</defs>
  <g filter="url(#crayon${id||'a'})">${inner}</g></svg>`;
}
/* 蓝屏宝 · 冰城守将（母本变体：炭黑小披风＋朱砂缨盔＋描金黄点将令） */
function mascotSVG(w){
  const s = w/240;
  const inner = `
  <g transform="scale(${s})">
    <!-- 披风 -->
    <path d="M78 150 Q60 190 70 216 L170 216 Q180 190 162 150 Z" fill="#3a3f44" stroke="#2C2A26" stroke-width="4"/>
    <!-- 短短小脚 -->
    <ellipse cx="102" cy="222" rx="16" ry="10" fill="#fff" stroke="#2C2A26" stroke-width="3.5"/>
    <ellipse cx="138" cy="222" rx="16" ry="10" fill="#fff" stroke="#2C2A26" stroke-width="3.5"/>
    <!-- 机身 -->
    <rect x="74" y="118" width="92" height="92" rx="18" fill="#EAF2F5" stroke="#2C2A26" stroke-width="4"/>
    <!-- 屏幕脸 -->
    <rect x="86" y="130" width="68" height="52" rx="10" fill="#BFDCE8" stroke="#2C2A26" stroke-width="3"/>
    <g fill="#2C2A26">
      <circle cx="108" cy="152" r="4.5"/><circle cx="132" cy="152" r="4.5"/>
      <path d="M112 168 Q120 175 128 168" stroke="#2C2A26" stroke-width="3" fill="none" stroke-linecap="round"/>
      <circle cx="97" cy="163" r="4" fill="#F2B8A0" opacity="0.8"/><circle cx="143" cy="163" r="4" fill="#F2B8A0" opacity="0.8"/>
    </g>
    <!-- 天线 -->
    <line x1="120" y1="118" x2="120" y2="96" stroke="#2C2A26" stroke-width="3.5"/>
    <circle cx="120" cy="92" r="6" fill="#C4402F" stroke="#2C2A26" stroke-width="3"/>
    <!-- 朱砂缨盔 -->
    <path d="M78 112 Q120 84 162 112 L162 122 L78 122 Z" fill="#C4402F" stroke="#2C2A26" stroke-width="3.5"/>
    <line x1="152" y1="106" x2="166" y2="88" stroke="#2C2A26" stroke-width="3"/>
    <circle cx="168" cy="84" r="7" fill="#D9A441" stroke="#2C2A26" stroke-width="2.5"/>
    <!-- 白色小圆手＋点将令 -->
    <circle cx="70" cy="160" r="13" fill="#fff" stroke="#2C2A26" stroke-width="3.5"/>
    <circle cx="170" cy="160" r="13" fill="#fff" stroke="#2C2A26" stroke-width="3.5"/>
    <rect x="176" y="130" width="16" height="52" rx="6" fill="#D9A441" stroke="#2C2A26" stroke-width="3"/>
    <circle cx="184" cy="126" r="8" fill="#C4402F" stroke="#2C2A26" stroke-width="2.5"/>
    <!-- 歪斜贴纸补丁 -->
    <g transform="rotate(-8 90 196)"><rect x="82" y="190" width="18" height="12" rx="3" fill="#A9C6D4" stroke="#2C2A26" stroke-width="2"/></g>
  </g>`;
  return svgWrap(240,240,inner,'m');
}
/* Q 版三头身武将（蜡笔 Q 版：圆头短身 / 2px 炭黑描边 / 只写长相＋此刻状态） */
function heroSVG(h, size, state){
  state = state||'idle';
  const col = FAMS[h.fam].col;
  const W=120,H=150;
  let weapon='';
  const ink='#2C2A26';
  const wp=(d,fill)=>`<path d="${d}" fill="${fill||'#D9A441'}" stroke="${ink}" stroke-width="3"/>`;
  if(h.w==='blade') weapon = wp('M96 46 L112 18 L118 22 L104 50 Z') + wp('M92 44 L100 40 L102 46 L94 50 Z','#7a4a22');
  else if(h.w==='spear') weapon = `<line x1="106" y1="14" x2="100" y2="60" stroke="${ink}" stroke-width="4"/><path d="M106 14 L114 24 L104 28 Z" fill="#D9A441" stroke="${ink}" stroke-width="2.5"/>`;
  else if(h.w==='sword') weapon = wp('M104 16 L110 52 L104 54 L98 20 Z','#cfd6da') + wp('M96 50 L112 50 L112 56 L96 56 Z');
  else if(h.w==='fan') weapon = `<path d="M100 24 Q120 10 116 40 Q108 34 100 24 Z" fill="#fff" stroke="${ink}" stroke-width="3"/><line x1="100" y1="24" x2="100" y2="44" stroke="${ink}" stroke-width="2.5"/>`;
  else if(h.w==='bow') weapon = `<path d="M108 12 Q126 34 106 58" fill="none" stroke="#8a5a2b" stroke-width="4"/><line x1="108" y1="12" x2="106" y2="58" stroke="${ink}" stroke-width="2"/>`;
  else if(h.w==='hammer') weapon = `<line x1="102" y1="16" x2="100" y2="54" stroke="#8a5a2b" stroke-width="4"/><rect x="92" y="8" width="20" height="14" rx="3" fill="#9aa4a8" stroke="${ink}" stroke-width="3"/>`;
  else weapon = wp('M100 18 Q118 26 102 48 L96 46 Z','#9aa4a8'); // axe fallback
  const armY = state==='cheer' ? 'translate(0,-4)' : '';
  const inner = `
  <g transform="scale(${size/150})">
    ${weapon}
    <!-- 短腿 -->
    <ellipse cx="52" cy="140" rx="12" ry="8" fill="#fff" stroke="${ink}" stroke-width="3"/>
    <ellipse cx="70" cy="140" rx="12" ry="8" fill="#fff" stroke="${ink}" stroke-width="3"/>
    <!-- 短身 -->
    <rect x="36" y="92" width="50" height="44" rx="14" fill="${col}" stroke="${ink}" stroke-width="3.5" ${state==='cheer'?'transform="rotate(-3 61 114)"':''}/>
    <!-- 手 -->
    <circle cx="${state==='cheer'?30:34}" cy="${state==='cheer'?96:108}" r="9" fill="#fff" stroke="${ink}" stroke-width="3" ${armY}/>
    <circle cx="88" cy="104" r="9" fill="#fff" stroke="${ink}" stroke-width="3"/>
    <!-- 圆头（三头身大头） -->
    <circle cx="61" cy="56" r="34" fill="#F6E4D4" stroke="${ink}" stroke-width="3.5"/>
    <!-- 头巾/盔 缨 -->
    <path d="M27 46 Q61 20 95 46 L95 54 Q61 34 27 54 Z" fill="${col}" stroke="${ink}" stroke-width="3"/>
    ${h.fam===0?'<circle cx="92" cy="34" r="5" fill="#D9A441" stroke="'+ink+'" stroke-width="2"/>':''}
    <!-- 脸 -->
    <circle cx="50" cy="60" r="3.6" fill="${ink}"/><circle cx="72" cy="60" r="3.6" fill="${ink}"/>
    <path d="M54 72 Q61 ${state==='cheer'?80:76} 68 72" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/>
    <circle cx="44" cy="68" r="3.4" fill="#F2B8A0" opacity="0.8"/><circle cx="78" cy="68" r="3.4" fill="#F2B8A0" opacity="0.8"/>
  </g>`;
  return svgWrap(W,H,inner,'h'+h.id);
}
/* 雪怪 */
function monsterSVG(size, angry){
  const W=130,H=130; const ink='#2C2A26';
  const eye = angry ? `<path d="M46 62 l14 6 M84 62 l-14 6" stroke="${ink}" stroke-width="4" stroke-linecap="round"/><circle cx="53" cy="70" r="4" fill="${ink}"/><circle cx="77" cy="70" r="4" fill="${ink}"/>`
    : `<circle cx="53" cy="68" r="4.5" fill="${ink}"/><circle cx="77" cy="68" r="4.5" fill="${ink}"/>`;
  const inner = `
  <g transform="scale(${size/130})">
    <ellipse cx="65" cy="126" rx="30" ry="6" fill="#DCE9EE"/>
    <path d="M30 34 L22 14 L40 26 Z" fill="#DCE9EE" stroke="${ink}" stroke-width="3"/>
    <path d="M100 34 L108 14 L90 26 Z" fill="#DCE9EE" stroke="${ink}" stroke-width="3"/>
    <ellipse cx="65" cy="80" rx="42" ry="44" fill="#FDFEFF" stroke="${ink}" stroke-width="4"/>
    <ellipse cx="46" cy="112" rx="13" ry="9" fill="#FDFEFF" stroke="${ink}" stroke-width="3"/>
    <ellipse cx="84" cy="112" rx="13" ry="9" fill="#FDFEFF" stroke="${ink}" stroke-width="3"/>
    ${eye}
    <path d="M52 90 Q65 98 78 90" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/>
    <circle cx="40" cy="86" r="5" fill="#A9C6D4" opacity="0.7"/><circle cx="90" cy="86" r="5" fill="#A9C6D4" opacity="0.7"/>
  </g>`;
  return svgWrap(W,H,inner,'mo'+(angry?1:0));
}
/* 宝箱 */
function boxSVG(size){
  const W=140,H=120; const ink='#2C2A26';
  const inner = `
  <g transform="scale(${size/140})">
    <rect x="24" y="52" width="92" height="54" rx="10" fill="#D9A441" stroke="${ink}" stroke-width="4"/>
    <path d="M24 58 Q70 20 116 58 L116 66 L24 66 Z" fill="#C4402F" stroke="${ink}" stroke-width="4"/>
    <rect x="60" y="48" width="20" height="26" rx="5" fill="#2C2A26"/>
    <circle cx="70" cy="62" r="5" fill="#D9A441"/>
    <path d="M32 46 L44 36 M70 40 L70 28 M108 46 L96 36" stroke="#D9A441" stroke-width="3" stroke-linecap="round"/>
  </g>`;
  return svgWrap(W,H,inner,'bx');
}
/* 碎片粒子（金色碎屑） */
function sparkle(x,y,parent,delay){
  const el=document.createElement('div');
  el.className='spark'; el.textContent=['✦','✧','＊'][Math.floor(Math.random()*3)];
  el.style.left=x+'px'; el.style.top=y+'px';
  if(delay) el.style.animationDelay=delay+'ms';
  parent.appendChild(el);
  setTimeout(()=>el.remove(),900+ (delay||0));
}

/* ---------------- UI 基础 ---------------- */
const $ = id=>document.getElementById(id);
function toast(msg){
  const t=$('toast'); t.textContent=msg; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
  clearTimeout(t._tm); t._tm=setTimeout(()=>t.classList.remove('show'),1800);
}
function floatNum(x,y,text,color){
  const app=$('app');
  const el=document.createElement('div');
  el.className='floatnum'; el.textContent=text;
  if(color) el.style.color=color;
  el.style.left=Math.min(x,300)+'px'; el.style.top=y+'px';
  app.appendChild(el);
  setTimeout(()=>el.remove(),950);
}
function openModal(html, opts){
  const wrap=$('modalwrap'), host=$('modalhost');
  wrap.classList.add('show');
  const m=document.createElement('div'); m.className='modal'; m.innerHTML=html;
  if(opts && opts.id) m.id=opts.id;
  host.innerHTML=''; host.appendChild(m);
  return m;
}
function closeModal(){
  const wrap=$('modalwrap');
  const m=wrap.querySelector('.modal');
  if(m){ m.classList.add('hide'); const node=m; setTimeout(()=>{ // 仅当没有新弹窗顶替时才清场
    if($('modalhost').contains(node)){ wrap.classList.remove('show'); $('modalhost').innerHTML=''; }
  },190); }
  else { wrap.classList.remove('show'); $('modalhost').innerHTML=''; }
}
/* 按压反馈统一 0.96（手感验收） */
document.addEventListener('pointerdown', e=>{
  const b=e.target.closest('.btn,.navbtn,.navbadge');
  if(b){ b.style.transform='scale(0.96)'; }
});
document.addEventListener('pointerup', e=>{
  const b=e.target.closest('.btn,.navbtn,.navbadge');
  if(b){ b.style.transform=''; }
});
/* 首点解锁音频 */
document.addEventListener('pointerdown', ()=>Audio2.unlock(), {once:false, capture:true});

/* ---------------- 广告仿真（激励视频：玩家主动点击触发，操作中不弹） ---------------- */
let adCb=null;
function showRewardedAd(cb){
  adCb=cb;
  const layer=$('adlayer'); layer.classList.add('show');
  const close=$('adclose'); close.classList.remove('show');
  let t=3; $('adtime').textContent=t+'s';
  const stage=$('adstage');
  stage.style.background='linear-gradient(135deg,#16303f,#2c4a5e)';
  stage.innerHTML = `<span class="adtag">广告 · 模拟激励视频</span><div id="adtime">${t}s</div>
    <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#F4F7F6;font-family:var(--font-title);font-size:26px;">❄ 广告占位 · 冰河点将台 ❄</div>`;
  const iv=setInterval(()=>{
    t--;
    const tm=$('adtime'); if(tm) tm.textContent=Math.max(t,0)+'s';
    if(t<=0){ clearInterval(iv); close.classList.add('show'); }
  },1000);
  close.onclick=()=>{
    clearInterval(iv); layer.classList.remove('show');
    if(adCb){ const f=adCb; adCb=null; f(); }
  };
}
function showInterstitial(){
  const wrap=$('modalwrap'), host=$('modalhost');
  wrap.classList.add('show');
  const m=document.createElement('div'); m.className='modal';
  m.innerHTML=`<span class="adtag" style="position:absolute;left:10px;top:-8px;">插屏广告</span>
    <div class="modal-title">❄ 休息一下？</div>
    <div class="modal-sub">下一波雪怪正在集结<br>回主城继续点将推关</div>
    <div class="btn btn-primary" id="itsclose">继续游戏（<span id="itsT">1</span>）</div>`;
  host.innerHTML=''; host.appendChild(m);
  let t=1; const tm=m.querySelector('#itsT');
  const iv=setInterval(()=>{ t--; if(tm)tm.textContent=Math.max(t,1); if(t<=0){clearInterval(iv); const b=m.querySelector('#itsclose'); b.style.opacity='1'; b.textContent='继续游戏';} },1000);
  m.querySelector('#itsclose').onclick=closeModal;
}


/* ---------------- 渲染：主城 ---------------- */
function monsterName(lv){
  const n=['小雪团','雪球兵','冰碴怪','风雪妖','冻手怪','雪崩兽'];
  return n[lv % n.length];
}
function renderBattleField(){
  const bf=$('battlefield');
  const enemies = B.enemies;
  const heroes = B.heroes;
  let html='';
  // 我方三人（蜡笔武将，自动上阵：优先已解锁，否则蓝屏宝守将+替补剪影）
  heroes.forEach((h,i)=>{
    const x=18+i*8, y=96+i*16;
    html += `<div class="fighter" data-side="me" data-i="${i}" style="position:absolute;left:${x}px;top:${y}px;${B.atkAnim[i]?'animation:meatk 260ms var(--ease-pop);':''}">
      ${h?heroSVG(h,84,'idle'):`<div style="width:67px;height:84px;display:flex;align-items:center;justify-content:center;font-size:12px;color:var(--c-ink-soft);">待召唤<br>武将位</div>`}
    </div>`;
  });
  enemies.forEach((m,i)=>{
    if(m.hp<=0) return;
    const x=218+(i%2)*10, y=14+Math.floor(i/2)*64;
    html += `<div class="fighter" data-side="mob" data-i="${i}" style="position:absolute;right:${8+(i%2)*46}px;top:${y}px;${m.hit?'animation:mobhit 220ms linear;':''}">
      ${monsterSVG(64, m.hp/m.max<0.35)}
      <div style="position:relative;top:-4px;left:0;width:64px;height:8px;border:1.5px solid var(--c-ink);border-radius:4px;background:#fff;overflow:hidden;">
        <div style="height:100%;width:${(m.hp/m.max*100).toFixed(0)}%;background:var(--c-error);"></div>
      </div>
      <div style="font-size:12px;color:var(--c-ink-soft);text-align:center;">${monsterName(S.level+i)}</div>
    </div>`;
  });
  bf.innerHTML = html;
}
function renderTop(){
  $('powval').textContent = fmt(power());
  $('foodval').textContent = fmt(S.food);
  $('goldval').textContent = fmt(S.gold);
  $('poolfood').textContent = fmt(S.poolFood);
  $('poolgold').textContent = fmt(S.poolGold);
  $('fpersec').textContent = fmt(foodPerSec());
  $('gpersec').textContent = fmt(goldPerSec());
  const sum = Math.floor(S.poolFood + S.poolGold);
  $('claimsum').textContent = fmt(sum);
  $('herolv').textContent = S.herolv;
  $('citylv').textContent = S.citylv;
  const hc=heroCost(), cc=cityCost();
  const uh=$('uphero'), uc=$('upcity');
  uh.textContent = `🌾 ${fmt(hc)} 升级`; uh.disabled = S.food < hc;
  uc.textContent = `🪙 ${fmt(cc)} 升级`; uc.disabled = S.gold < cc;
  const bi = Math.min(BIOMS.length-1, Math.floor((S.level-1)/5));
  $('levelname').textContent = `第 ${S.level} 关 · ${BIOMS[bi].name}`;
}
function renderLineup(){
  const box=$('lineup');
  const sel = currentLineup();
  let html='';
  sel.forEach(h=>{
    if(!h){ html += `<div style="flex:1;text-align:center;font-size:12px;color:var(--c-ink-soft);padding:4px 0;">虚位以待</div>`; return; }
    html += `<div style="flex:1;text-align:center;">
      ${heroSVG(h,56,'idle')}
      <div style="font-size:12px;font-weight:700;">${h.name}</div>
    </div>`;
  });
  box.innerHTML = html;
}
function currentLineup(){
  const arr=[];
  const unlocked = S.unlocked.map(id=>HEROES.find(h=>h.id===id));
  const n = Math.min(3, Math.max(1, unlocked.length));
  for(let i=0;i<3;i++) arr.push(unlocked[i]||null);
  return arr;
}

/* ---------------- 主线自动战斗 ---------------- */
const B = {enemies:[], heroes:[], atk:[], tickTimer:null, atkAnim:[false,false,false]};
function startWave(){
  const total = waveHpTotal(S.level);
  const cnt = Math.min(4, 2+Math.floor(S.level/3));
  const per = Math.floor(total/cnt);
  B.enemies = [];
  for(let i=0;i<cnt;i++) B.enemies.push({hp:per, max:per, hit:false});
  renderBattleField();
  updateWaveBar();
}
function updateWaveBar(){
  const cur = B.enemies.reduce((a,m)=>a+Math.max(m.hp,0),0);
  const max = waveHpTotal(S.level);
  $('wavehpbar').style.width = (max? (cur/max*100):0)+'%';
}
function battleTick(){
  // 我方出击：每 0.5s 一次，总伤 = armyDps()*0.5
  const lineup = currentLineup();
  const dmg = armyDps()*0.5;
  // 均摊到存活怪
  const alive = B.enemies.filter(m=>m.hp>0);
  if(alive.length===0){
    waveClear();
    return;
  }
  const each = dmg/alive.length;
  let died = false;
  B.enemies.forEach((m,i)=>{
    if(m.hp<=0) return;
    m.hp -= each; m.hit=true;
    if(m.hp<=0) died=true;
    setTimeout(()=>{ m.hit=false; },230);
  });
  // 我方攻击动画
  const idx = Math.floor(Math.random()*3);
  B.atkAnim[idx]=true; setTimeout(()=>{B.atkAnim[idx]=false;},260);
  if(died) Audio2.sfx.hit();
  renderBattleField();
  updateWaveBar();
}
function waveClear(){
  stopBattle();
  const bi = Math.min(BIOMS.length-1, Math.floor((S.level-1)/5));
  Audio2.sfx.bossdown();
  toast(`第 ${S.level} 关通关！${BIOMS[bi].name} · 战报已入档`);
  // 必开 1 箱
  setTimeout(()=>{ openBoxFlow(); }, 600);
}
function stopBattle(){ if(B.tickTimer){ clearInterval(B.tickTimer); B.tickTimer=null; } }
function continueMain(){ // 开箱后回主线
  S.level += 1;
  startWave();
  B.tickTimer = setInterval(battleTick, 500);
  renderTop();
  save();
}

/* ---------------- 开宝箱（动画 ≤1.2s；每10箱保底武将碎片组） ---------------- */
function openBoxFlow(){
  S.boxes += 1;
  const isBao = (S.boxes % 10 === 0); // 保底
  // 奖励预生成
  const goldR = 40 + S.level*8 + Math.floor(Math.random()*30);
  const foodR = 60 + S.level*10 + Math.floor(Math.random()*40);
  let shardR = null;
  if(isBao){
    shardR = 4 + Math.floor(Math.random()*3); // 保底碎片组 4-6
  } else if(Math.random()<0.42){
    shardR = 1 + Math.floor(Math.random()*2);
  }
  // 随机归属武将
  let shardHero = null;
  if(shardR){
    const locked = HEROES.filter(h=>!S.unlocked.includes(h.id));
    const pool = locked.length? locked : HEROES;
    shardHero = pool[Math.floor(Math.random()*pool.length)];
  }
  // 广告位②：开箱前主动选择双倍奖励箱（玩家点击，0 强制弹窗）
  const r = {goldR, foodR, shardR, shardHero, isBao};
  const m = openModal(`
    <div class="modal-title">关卡通关 · 宝箱待开</div>
    <div style="display:flex;justify-content:center;margin:4px 0 8px;">${boxSVG(88)}</div>
    <div class="modal-note">第 ${S.boxes} 箱${isBao?' · 第 10 箱保底武将碎片组':''}</div>
    <div class="btn btn-gold" id="boxnormal">普通开箱</div>
    <div class="btn btn-red" id="boxdbl">▶ 看广告 · 双倍奖励箱</div>
  `);
  m.querySelector('#boxnormal').onclick = ()=>{ closeModal(); showBoxModal(r,false); };
  m.querySelector('#boxdbl').onclick = ()=>{
    closeModal();
    showRewardedAd(()=>{ toast('双倍奖励箱已激活'); showBoxModal(r,true); });
  };
}

function applyBoxReward(r, dbl){
  const m = dbl?2:1;
  S.gold += r.goldR*m; S.food += r.foodR*m;
  if(r.shardHero){
    S.shards[r.shardHero.id] = (S.shards[r.shardHero.id]||0) + (r.shardR||0)*m;
  }
  renderTop(); renderTujian(); save();
}
function showBoxModal(r, dbl){
  const m = openModal(`
    <div class="stamp">过关</div>
    <div class="modal-title">宝箱爆开！${dbl?'<span style="color:var(--c-red);">双倍！</span>':''}</div>
    <div style="display:flex;justify-content:center;margin:6px 0 8px;" id="boxart">${boxSVG(96)}</div>
    <div id="boxfx" style="position:relative;height:0;"></div>
    <div class="modal-sub" id="boxresult">…</div>
    <div class="modal-note" style="margin-top:4px;">第 ${S.boxes} 箱${r.isBao?' · 第 10 箱保底武将碎片组 ✓':''}</div>
    <div class="btn btn-gold" id="boxok">收下</div>
  `);
  // 动画：爆开 ≤1.2s（0.2s 轻震屏 + 6-10 粒金色碎屑）
  Audio2.sfx.box();
  const app=$('app');
  app.style.animation='quake 200ms linear';
  setTimeout(()=>app.style.animation='',220);
  const fx=m.querySelector('#boxfx');
  const art=m.querySelector('#boxart');
  const n = 6+Math.floor(Math.random()*5); // 6–10 粒
  for(let i=0;i<n;i++) sparkle(120+Math.random()*80, 150+Math.random()*40, fx, i*40);
  art.style.animation='boxpop 420ms var(--ease-pop)';
  setTimeout(()=>{
    let txt = `🌾 粮草 +${fmt(r.foodR*(dbl?2:1))}　🪙 金币 +${fmt(r.goldR*(dbl?2:1))}`;
    if(r.shardHero) txt += `<br>📜 ${r.shardHero.name}碎片 ×${(r.shardR||0)*(dbl?2:1)}`;
    m.querySelector('#boxresult').innerHTML = txt;
    applyBoxReward(r,dbl);
    checkShardBadge();
  }, 500);
  m.querySelector('#boxok').onclick = ()=>{ closeModal(); continueMain(); };
}

/* ---------------- 升级（战力 0.5s 内刷新，只涨不跌） ---------------- */
$('uphero').onclick = ()=>{
  const c=heroCost(); if(S.food<c) return;
  S.food-=c; S.herolv+=1;
  Audio2.sfx.upgrade();
  renderTop(); renderLineup(); save();
  const r=$('powval').getBoundingClientRect(), a=$('app').getBoundingClientRect();
  floatNum(r.left-a.left-20, r.top-a.top+30, '战力↑', 'var(--c-primary)');
};
$('upcity').onclick = ()=>{
  const c=cityCost(); if(S.gold<c) return;
  S.gold-=c; S.citylv+=1;
  Audio2.sfx.upgrade();
  renderTop(); save();
  const r=$('powval').getBoundingClientRect(), a=$('app').getBoundingClientRect();
  floatNum(r.left-a.left-20, r.top-a.top+30, '产出↑战力↑', 'var(--c-primary)');
};

/* ---------------- 一键领取（连点不重复入账） ---------------- */
$('claimbtn').onclick = ()=>{
  const f=Math.floor(S.poolFood), g=Math.floor(S.poolGold);
  if(f<=0 && g<=0){ toast('暂时没有待领的产出，挂机涨一涨再来'); return; }
  S.food+=f; S.gold+=g; S.poolFood-=f; S.poolGold-=g;
  Audio2.sfx.coin();
  renderTop(); save();
  const r=$('claimbtn').getBoundingClientRect(), a=$('app').getBoundingClientRect();
  floatNum(r.left-a.left+140, r.top-a.top-6, `+${fmt(f+g)}`);
};

/* ---------------- 图鉴（24 格，集齐一族 +5%） ---------------- */
function renderTujian(){
  const grid=$('tujianGrid');
  let html='';
  FAMS.forEach((f,fi)=>{
    const heroes = HEROES.filter(h=>h.fam===fi);
    const lit = S.famsLit.includes(fi);
    const done = heroes.every(h=>S.unlocked.includes(h.id));
    html += `<div class="card" style="padding:8px 12px 10px;">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div class="card-h" style="padding:0;font-size:16px;color:${f.col};">${f.name}族 ${lit?'<span style="font-size:12px;color:var(--c-gold);">★ 已点亮 +5%</span>':''}</div>
        <div style="font-size:12px;color:var(--c-ink-soft);">${heroes.filter(h=>S.unlocked.includes(h.id)).length}/4</div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:6px;">`;
    heroes.forEach(h=>{
      const un = S.unlocked.includes(h.id);
      const sh = S.shards[h.id]||0;
      if(un){
        html += `<div class="tjcell" data-hero="${h.id}" style="border:2px solid var(--c-ink);border-radius:var(--radius-cell);background:${lit?'#F3EBDD':'#fff'};padding:4px 2px;cursor:pointer;">
          ${heroSVG(h,52,'idle')}
          <div style="font-size:12px;font-weight:700;text-align:center;">${h.name}</div>
        </div>`;
      } else {
        const can = sh>=SUMMON_COST;
        html += `<div class="tjcell" data-hero="${h.id}" style="border:2px dashed var(--c-ink-soft);border-radius:var(--radius-cell);background:#F4F7F6;padding:4px 2px;cursor:pointer;position:relative;">
          <div style="width:52px;height:62px;margin:0 auto;display:flex;align-items:flex-end;justify-content:center;opacity:0.35;">${heroSVG(h,52,'idle')}</div>
          <div style="font-size:12px;text-align:center;color:var(--c-ink-soft);">？？？</div>
          <div style="font-size:12px;text-align:center;color:${can?'var(--c-red)':'var(--c-ink-soft)'};">📜 ${sh}/${SUMMON_COST}</div>
          ${can?'<div style="position:absolute;top:-6px;right:-6px;width:16px;height:16px;border-radius:8px;background:var(--c-red);color:#fff;font-size:11px;line-height:16px;text-align:center;">!</div>':''}
        </div>`;
      }
    });
    html += `</div>${done&&!lit?`<div class="btn btn-gold" style="height:36px;font-size:13px;border-radius:12px;margin-top:8px;" data-litfam="${fi}">点亮「${f.name}」族 · 全军战力 +5%</div>`:''}</div>`;
  });
  grid.innerHTML = html;
  $('famsdone').textContent = famLitCount();
  // 事件
  grid.querySelectorAll('.tjcell').forEach(el=>{
    el.onclick = ()=>{
      const hid = el.getAttribute('data-hero');
      const h = HEROES.find(x=>x.id===hid);
      if(S.unlocked.includes(hid)){ showHeroBio(h); return; }
      const sh = S.shards[hid]||0;
      if(sh>=SUMMON_COST){ summonHero(h); }
      else toast(`${h.name}碎片 ${sh}/${SUMMON_COST}，开宝箱继续攒`);
    };
  });
  grid.querySelectorAll('[data-litfam]').forEach(el=>{
    el.onclick = ()=>{
      const fi = Number(el.getAttribute('data-litfam'));
      lightFamily(fi);
    };
  });
}
function summonHero(h){
  S.shards[h.id] -= SUMMON_COST;
  S.unlocked.push(h.id);
  const m = openModal(`
    <div class="stamp">点将</div>
    <div class="modal-title">召唤成功！</div>
    <div style="display:flex;justify-content:center;">${heroSVG(h,110,'cheer')}</div>
    <div class="modal-sub"><b style="font-size:18px;">${h.name}</b> · ${FAMS[h.fam].name}族<br>已自动上阵，战力 +40</div>
    <div class="btn btn-primary" id="sumok">点将入列</div>
  `);
  Audio2.sfx.collection();
  m.querySelector('#sumok').onclick=()=>{ closeModal(); };
  renderTop(); renderTujian(); renderLineup(); checkShardBadge(); save();
}
function lightFamily(fi){
  S.famsLit.push(fi);
  Audio2.sfx.collection();
  const f=FAMS[fi];
  const before = power();
  renderTop();
  const after = power();
  const m = openModal(`
    <div class="stamp">称号</div>
    <div class="modal-title">「${f.name}」族点亮！</div>
    <div style="display:flex;justify-content:center;gap:4px;" id="famjump">
      ${HEROES.filter(h=>h.fam===fi).map(h=>`<div style="animation:famjump 400ms var(--ease-pop) ${HEROES.filter(h2=>h2.fam===fi).findIndex(x=>x.id===h.id)*120}ms both;">${heroSVG(h,56,'cheer')}</div>`).join('')}
    </div>
    <div class="modal-sub">全队头像依次跳动（120ms 一跳）<br>全军战力 ${fmt(before)} → <b style="color:var(--c-gold);">${fmt(after)}</b>（+5%，只涨不跌）</div>
    <div class="btn btn-gold" id="famok">领取称号</div>
  `);
  m.querySelector('#famok').onclick=()=>{ closeModal(); };
  renderTujian(); save();
}
function checkShardBadge(){
  const can = HEROES.some(h=>!S.unlocked.includes(h.id) && (S.shards[h.id]||0)>=SUMMON_COST)
    || HEROES.some(h=>S.unlocked.includes(h.id) && S.famsLit.indexOf(h.fam)<0 && HEROES.filter(x=>x.fam===h.fam).every(x=>S.unlocked.includes(x.id)));
  $('tjbadge').style.display = can?'block':'none';
}
function showHeroBio(h){
  const fam=FAMS[h.fam];
  openModal(`
    <div style="display:flex;justify-content:center;">${heroSVG(h,100,'idle')}</div>
    <div class="modal-title" style="margin-bottom:4px;">${h.name} · ${fam.name}族</div>
    <div class="modal-sub" style="text-align:left;font-size:13px;line-height:22px;">
      ${BIOS[h.id]||'冰原之上，一员虎将，横刀立马，静待点将。'}
    </div>
    <div class="btn btn-ghost" id="biok">合上传记</div>
  `);
  document.querySelector('#biok').onclick=closeModal;
}
const BIOS = {
  guanyu:'青龙偃月，义薄云天。冰河之上单刀赴会，雪怪闻其名而退散三里。',
  zhangfei:'燕人张翼德，吼断当阳桥。如今在雪原一声吼，震落冰挂三千。',
  zhaoyun:'白袍银枪，七进七出。雪原冲阵如入无人之境，浑身是胆。',
  zhuge:'羽扇纶巾，草船借箭。他算准了每一次雪暴的间隙再出兵。',
  lvbu:'马中赤兔，人中吕布。方天画戟在雪地里划出金色弧线。',
  diaochan:'闭月之姿，舞于风雪。她的裙摆扬起处，雪怪都看呆了。'
};

/* ---------------- 冰原远征（30 秒速局；Boss 每 2h 刷新） ---------------- */
const E = {on:false, timer:null, t:30, dmg:0, hp:0, hpMax:0, extra:0};
function expBossHp(){ return 80000 * (1+E_ReqIdx()*0.35); }
function E_ReqIdx(){ return Math.floor((S.level-1)/8); }
function renderExpIdle(){
  $('expfield').innerHTML = `<div style="position:absolute;left:22px;bottom:6px;">${mascotSVG(90)}</div>
    <div style="position:absolute;right:20px;bottom:10px;">${monsterSVG(96,true)}</div>
    <div style="position:absolute;left:50%;top:8px;transform:translateX(-50%);font-size:12px;color:var(--c-ink-soft);">整装待发</div>`;
  $('bosshpbar').style.width='100%';
  $('expdmg').textContent='0';
}
function startExpedition(extra){
  if(E.on) return;
  E.on=true; E.t=30+(extra?10:0); E.extra=extra; E.dmg=0;
  E.hpMax=expBossHp(); E.hp=E.hpMax;
  $('expstart').textContent='⚔ 交战中…';
  $('expstart').style.pointerEvents='none';
  $('expad').disabled=true;
  renderExpBattle();
  E.timer=setInterval(expTick, 250);
}
function renderExpBattle(){
  const idx = E_ReqIdx();
  $('expfield').innerHTML = `<div style="position:absolute;left:14px;bottom:6px;">${mascotSVG(80)}</div>
    <div style="position:absolute;right:14px;bottom:8px;animation:bosshit 250ms linear;">${monsterSVG(104,true)}</div>
    <div style="position:absolute;left:50%;top:6px;transform:translateX(-50%);font-family:var(--font-title);font-size:13px;color:var(--c-red);">${BOSSES[idx%BOSSES.length].split(' · ')[0]}</div>`;
}
function expTick(){
  E.t -= 0.25;
  const dmg = armyDps()*3.2*0.25;
  E.dmg += dmg;
  E.hp = Math.max(0, E.hp - dmg);
  $('exptimer').textContent = Math.max(E.t,0).toFixed(1);
  $('expdmg').textContent = fmt(E.dmg);
  $('bosshpbar').style.width = (E.hp/E.hpMax*100)+'%';
  if(Math.floor(E.t*2)%2===0 && E.t<=5.2 && E.t>0) Audio2.sfx.tick(); // 最后5秒滴答
  if(E.t<=0 || E.hp<=0){ endExpedition(); }
}
function endExpedition(){
  clearInterval(E.timer); E.timer=null; E.on=false;
  $('expstart').textContent='🗡 点将出兵 · 开局';
  $('expstart').style.pointerEvents='';
  $('expad').disabled=false;
  const dmg = Math.floor(E.dmg);
  S.exp.wins += (E.hp<=0)?1:0;
  if(dmg > S.exp.best) S.exp.best = dmg;
  // 全服伤害榜：即时名次（≤10 秒可见）
  S.lbSeed = S.lbSeed.map(v=>Math.floor(v*(0.92+Math.random()*0.2)));
  S.lbSeed.push(dmg); S.lbSeed.sort((a,b)=>b-a); S.lbSeed=S.lbSeed.slice(0,10);
  const rank = S.lbSeed.indexOf(dmg)+1;
  renderLB(rank);
  S.exp.settleCount += 1;
  save();
  const m = openModal(`
    <div class="stamp">结算</div>
    <div class="modal-title">远征结算</div>
    <div class="modal-sub">本次伤害 <b style="font-family:var(--font-title);font-size:24px;color:var(--c-red);">${fmt(dmg)}</b><br>
      全服伤害榜 第 <b style="font-family:var(--font-title);color:var(--c-gold);">${rank}</b> 名${E.hp<=0?'<br><span style="color:var(--c-gold);">★ Boss 已被击溃！</span>':'<br>打不过？一键换阵马上重来，无惩罚'}</div>
    <div class="btn btn-red" id="expretry">🔁 一键换阵 · 重开</div>
    <div class="btn btn-ghost" id="expback">回主城</div>
  `);
  m.querySelector('#expretry').onclick=()=>{ closeModal(); startExpedition(false); }; // 重开到进局 ≤1s
  m.querySelector('#expback').onclick=()=>{ closeModal(); renderExpIdle(); };
  // 插屏：平均每 2 局 ≤1 次，结算后弹，不挡操作中
  if(S.exp.settleCount % 2 === 0) setTimeout(showInterstitial, 900);
}
function renderLB(myRank){
  const names=['玄冰老怪','雪原散人','冻湖钓叟','白灾骑士','北风太守','霜狼先锋','雪城守备','寒鸦游侠','冰碴小将','候补新兵'];
  let html='';
  S.lbSeed.forEach((v,i)=>{
    const me = (i+1)===myRank;
    html += `<div style="display:flex;justify-content:space-between;${me?'background:#F3EBDD;border-radius:8px;padding:0 6px;':''}">
      <span>${i+1}. ${me?'<b style="color:var(--c-red);">我军·冰河点将台</b>':names[i%names.length]}</span>
      <b style="font-variant-numeric:tabular-nums;">${fmt(v)}</b></div>`;
  });
  $('leaderboard').innerHTML = html;
}
$('expstart').onclick = ()=>{ if(!E.on) startExpedition(false); };
$('expad').onclick = ()=>{ // 广告位③：远征开局看广告加 10 秒（主动点击）
  showRewardedAd(()=>{ toast('远征 +10 秒已到账'); startExpedition(true); });
};
function renderBossRefresh(){
  // Boss 每 2 小时刷新（示例口径展示下一波倒计时）
  const now=Date.now();
  const next = S.exp.nextAt || (now + 2*3600*1000);
  let left = Math.max(0, next-now);
  const h=Math.floor(left/3600000), mi=Math.floor(left%3600000/60000), se=Math.floor(left%60000/1000);
  $('bossrefresh').textContent = `下一波 Boss ${h}:${String(mi).padStart(2,'0')}:${String(se).padStart(2,'0')}`;
}

/* ---------------- 离线收益（≥1h 弹卡 ≤2s；12h 封顶；看广告翻倍） ---------------- */
function checkOffline(){
  const away = Date.now() - (S.lastSeen||Date.now());
  if(away < 3600*1000) return;
  const capped = Math.min(away, 12*3600*1000);
  const f = Math.floor(foodPerSec()*capped/1000);
  const g = Math.floor(goldPerSec()*capped/1000);
  const hrs = (capped/3600000).toFixed(1);
  const m = openModal(`
    <div class="stamp">离线</div>
    <div class="modal-title">离线收益 · ${hrs} 小时</div>
    <div class="modal-sub">守军没有偷懒：<br>🌾 粮草 +${fmt(f)}　🪙 金币 +${fmt(g)}</div>
    <div class="modal-note">离线收益 12 小时封顶；看广告可翻倍</div>
    <div class="btn btn-gold" id="offad">▶ 看广告 · 翻倍领取</div>
    <div class="btn btn-ghost" id="offok">普通领取</div>
  `);
  m.querySelector('#offok').onclick = ()=>{ S.poolFood+=f; S.poolGold+=g; renderTop(); closeModal(); toast('已放入待领取，点一键领取入账'); save(); };
  m.querySelector('#offad').onclick = ()=>{ // 广告位①：主动点击
    closeModal();
    showRewardedAd(()=>{ S.poolFood+=f*2; S.poolGold+=g*2; renderTop(); Audio2.sfx.coin(); toast('翻倍收益已入待领取'); save(); });
  };
}

/* ---------------- 双倍奖励箱（广告位②：开箱前主动选择） ---------------- */
// 在 showBoxModal 前若累计过半则给机会：改在每 5 箱时提示（保持操作中 0 弹窗，仅宝箱待开时展示）

/* ---------------- 导航 ---------------- */
document.querySelectorAll('.navbtn').forEach(b=>{
  b.onclick = ()=>{
    document.querySelectorAll('.navbtn').forEach(x=>x.classList.remove('on'));
    b.classList.add('on');
    document.querySelectorAll('.page').forEach(p=>p.classList.remove('show'));
    $('page-'+b.getAttribute('data-page')).classList.add('show');
    if(b.getAttribute('data-page')==='tujian'){ renderTujian(); checkShardBadge(); }
    if(b.getAttribute('data-page')==='exp'){ renderLB(0); }
  };
});

/* ---------------- 静音键 ---------------- */
$('mutebtn').onclick = ()=>{
  S.muted=!S.muted;
  $('mutebtn').textContent = S.muted?'🔇':'🔊';
  Audio2.setMuted(S.muted);
  save();
};

/* ---------------- 主循环 ---------------- */
let prodAcc=0;
setInterval(()=>{
  if(!S) return;
  const dt=1;
  S.poolFood += foodPerSec()*dt;
  S.poolGold += goldPerSec()*dt;
  renderTop();
},1000);
setInterval(renderBossRefresh, 1000);

/* ---------------- 初始化 ---------------- */
function init(){
  S = loadState();
  $('mutebtn').textContent = S.muted?'🔇':'🔊';
  // 随退无损：离线收益检查（弹卡 ≤2s，这里是即时的）
  renderTop(); renderTujian(); renderLB(0); renderExpIdle(); renderBossRefresh();
  renderLineup();
  startWave();
  B.tickTimer = setInterval(battleTick, 500);
  checkShardBadge();
  checkOffline();
  save();
  // 页面可见性：切走再回来不丢账
  document.addEventListener('visibilitychange', ()=>{
    if(document.visibilityState==='visible'){
      // 补上切走期间的产出（视作挂机）
    } else {
      save();
    }
  });
}
init();
