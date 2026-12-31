import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { RINFO } from '../../game/setup';
import { ROLE_ART } from '../roleArt';
import './story-scenes.css';
import { buildPublicUrl } from '../../utils/url';
import { CardFaceImage } from '../cards/CardFaceImage';
import { CARD_FACE_RATIO } from '../cards/CardFaceAssets';
import { FullscreenLightLayer } from './FullscreenLightLayer';
import { _getZoomCompensatedRect, getPlayerHandCardAnchor } from '../../utils/dom';
import { CARD_FLIGHT_POSE, getCardFlightStyle } from './cardSizing';

const TREASURE_FLIGHT_STYLES = `
  @keyframes treasureCardAssemble {
    0%   { translate: calc(var(--tx,0px) * -1) calc(var(--ty,0px) * -1); transform: translateY(0) ${CARD_FLIGHT_POSE.from}; opacity: 0; }
    55%  { transform: translateY(-14px) ${CARD_FLIGHT_POSE.mid}; opacity: 1; }
    100% { translate: 0 0; transform: translateY(0) ${CARD_FLIGHT_POSE.to}; opacity: 1; }
  }
`;

// Both media completion and the fallback clock can close a scene. Only the
// first should advance playback, even if the parent changes its callback.
function useSceneCompletion(onDone, duration) {
  const callback = useRef(onDone);
  const completed = useRef(false);
  useLayoutEffect(() => { callback.current = onDone; }, [onDone]);
  const finish = React.useCallback(() => {
    if (completed.current) return;
    completed.current = true;
    callback.current?.();
  }, []);
  useEffect(() => {
    const timer = setTimeout(finish, duration);
    return () => clearTimeout(timer);
  }, [finish, duration]);
  return finish;
}

function GodResurrectionAnim({ onDone }) {
  const finish = useSceneCompletion(onDone, 8000);
  return (
    <div className="toe-story-scene toe-resurrection">
      <video
        id="god-resurrection-video"
        src={buildPublicUrl('/videos/ancient_god_tentacles.mp4')}
        autoPlay muted playsInline onEnded={finish}
      />
      <div className="toe-resurrection-caption">
        <strong>邪神复活</strong>
        <div>邪祀者的献祭唤醒了古神</div>
      </div>
    </div>
  );
}

// ── Treasure Map Win Animation (寻宝者 win, single unified impl) ─────────────
// confirmMode:
//   - 默认：显示「宣布胜利」按钮，玩家点击后 onConfirm
//   - confirmCountdownSec：按钮带倒计时，归零自动点击（联机获胜者侧，避免房间卡死）
//   - waitingLabel：不显示按钮，替换为等待提示（远端玩家集齐宝藏时本地所见）
//   - autoConfirmMs：不显示按钮，地图揭示后停留一段时间自动 onConfirm（AI 集齐宝藏）
// Compute the minimal ordered set of cards that covers all 4 letters AND 4 numbers.
function pickWinCards(h){
    const nonGod=h.filter(c=>!c.isGod);
    const chosen=[];
    const ls=new Set(),ns=new Set();
    // Greedy: repeatedly pick card with most new coverage
    const rem=[...nonGod];
    while((ls.size<4||ns.size<4)&&rem.length){
      let bestIdx=0,bestScore=-1;
      rem.forEach((c,i)=>{
        const gain=(!ls.has(c.letter)?1:0)+(!ns.has(c.number)?1:0);
        if(gain>bestScore){bestScore=gain;bestIdx=i;}
      });
      const pick=rem.splice(bestIdx,1)[0];
      chosen.push(pick);
      ls.add(pick.letter);ns.add(pick.number);
    }
    return chosen;
}

function TreasureMapAnim({hand,onConfirm,confirmCountdownSec=null,waitingLabel=null,autoConfirmMs=null,subtitle=null,sourcePlayerIndex=0,sourceCardAnchors={}}){
  const winCards=pickWinCards(hand);
  const N=winCards.length; // 4 to 8
  // Phase: 0=init, 1..N = card N flies in, N+1=all in (glow builds), N+2=flash, N+3=map revealed, N+4=button shown
  const [phase,setPhase]=useState(0);
  const firedRef=useRef(false);
  const [countdown,setCountdown]=useState(confirmCountdownSec);
  const confirmFiredRef=useRef(false);
  const gridRef=useRef(null);
  // Result scenes unmount the board; retain its last measured card geometry.
  const sourceCardAnchorsRef=useRef(sourceCardAnchors);
  const [handOrigins,setHandOrigins]=useState([]);
  const [viewport,setViewport]=useState(()=>({
    width:typeof window==='undefined'?1280:window.innerWidth,
    height:typeof window==='undefined'?720:window.innerHeight,
  }));
  useEffect(()=>{
    const measure=()=>setViewport({width:window.innerWidth,height:window.innerHeight});
    window.addEventListener('resize',measure);
    return()=>window.removeEventListener('resize',measure);
  },[]);
  useEffect(()=>{
    if(firedRef.current)return;firedRef.current=true;
    const ts=[];
    let t=300;
    for(let i=1;i<=N;i++){const _i=i;ts.push(setTimeout(()=>setPhase(_i),t));t+=350;}
    ts.push(setTimeout(()=>setPhase(N+1),t));t+=800; // all assembled, glow
    ts.push(setTimeout(()=>setPhase(N+2),t));t+=500; // flash
    ts.push(setTimeout(()=>setPhase(N+3),t));t+=600; // map
    ts.push(setTimeout(()=>setPhase(N+4),t));        // button
    return()=>{ts.forEach(clearTimeout);firedRef.current=false;};
  },[N]);
  const allIn=phase>N;
  const glowing=phase===N+1;
  const flashing=phase===N+2;
  const mapRevealed=phase>=N+3;
  const btnVisible=phase>=N+4;
  // AI 集齐宝藏：地图揭示后停留 autoConfirmMs 再自动进入结算
  useEffect(()=>{
    if(!btnVisible||autoConfirmMs==null||!onConfirm||confirmFiredRef.current)return;
    const t=setTimeout(()=>{
      if(confirmFiredRef.current)return;
      confirmFiredRef.current=true;
      onConfirm();
    },autoConfirmMs);
    return()=>clearTimeout(t);
  },[btnVisible,autoConfirmMs,onConfirm]);
  // 联机获胜者侧：宣布胜利按钮倒计时，归零自动点击
  useEffect(()=>{
    if(!btnVisible||confirmCountdownSec==null||!onConfirm)return;
    const iv=setInterval(()=>{
      setCountdown(prev=>{
        if(prev==null)return prev;
        if(prev<=1){
          clearInterval(iv);
          if(!confirmFiredRef.current){
            confirmFiredRef.current=true;
            onConfirm();
          }
          return 0;
        }
        return prev-1;
      });
    },1000);
    return()=>clearInterval(iv);
  },[btnVisible,confirmCountdownSec,onConfirm]);
  // Layout: cards in a grid, max 4 per row
  const COLS=Math.min(N,4),ROWS=Math.ceil(N/COLS);
  // 以 1280x720 下 96px 卡宽为基准随视口放大/缩小；最终仍受可用宽高约束，避免小屏溢出。
  const viewportScale=Math.min(viewport.width/1280,viewport.height/720);
  const desiredCW=96*viewportScale;
  const maxCWByWidth=(viewport.width-48-(COLS-1)*12)/COLS;
  const maxCWByHeight=(viewport.height*0.56-(ROWS-1)*12)/(ROWS*CARD_FACE_RATIO);
  const CW=Math.round(Math.max(52,Math.min(180,desiredCW,maxCWByWidth,maxCWByHeight)));
  const CH=Math.round(CW*CARD_FACE_RATIO),GAP=Math.round(Math.max(6,Math.min(12,CW/9)));
  const gridW=COLS*(CW+GAP)-GAP, gridH=ROWS*(CH+GAP)-GAP;
  useLayoutEffect(()=>{
    const grid=_getZoomCompensatedRect(gridRef.current);
    if(!grid)return;
    setHandOrigins(pickWinCards(hand).map((card,i)=>{
      const source=sourceCardAnchorsRef.current[card.id]||getPlayerHandCardAnchor(sourcePlayerIndex,card);
      return getCardFlightStyle(source,{
        x:grid.left+(i%COLS)*(CW+GAP)+CW/2,
        y:grid.top+Math.floor(i/COLS)*(CH+GAP)+CH/2,
        width:CW,rotation:0,tilt:0,
      });
    }));
  },[hand,sourcePlayerIndex,COLS,CW,CH,GAP,viewport.width,viewport.height]);
  return(
    <>
      <style>{TREASURE_FLIGHT_STYLES}</style>
      {flashing&&(
        <FullscreenLightLayer style={{background:'rgba(210,195,155,0.38)'}} />
      )}
      <div className="toe-win-scene" style={{position:'fixed',inset:0,zIndex:4000,display:'flex',flexDirection:'column',
        alignItems:'center',justifyContent:'center',
        backgroundColor:flashing?'rgba(210,195,155,0.38)':'rgba(4,3,1,0.94)',
        backdropFilter:'blur(2px)',transition:'background 0.35s ease',
        animation:'animFadeIn 0.35s ease-out'}}>
      <div style={{textAlign:'center',marginBottom:22,animation:'animFadeIn 0.5s 0.1s both'}}>
        <div style={{fontFamily:"var(--toe-ui-font, 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'SimSun', serif)",fontSize:26,fontWeight:700,
          letterSpacing:4,color:'#d8c8a5',textShadow:'0 2px 8px #000',marginBottom:6}}>
          ✦ 藏宝图已完整 ✦
        </div>
        <div style={{fontFamily:"var(--toe-ui-font, 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'SimSun', serif)",fontStyle:'normal',
          color:'#b89858',fontSize:13,letterSpacing:1}}>
          遗迹的秘密，尽在掌中
        </div>
        {subtitle&&(
          <div style={{fontFamily:"var(--toe-ui-font, 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'SimSun', serif)",color:'#e8c87a',fontSize:14,letterSpacing:2,
            marginTop:10,textShadow:'0 0 20px #c8a96e66',animation:'animFadeIn 0.6s 0.3s both'}}>
            {subtitle}
          </div>
        )}
      </div>
      {/* Card grid / Map area */}
      <div ref={gridRef} style={{position:'relative',width:gridW,height:gridH,marginBottom:32}}>
        {/* Glow overlay on grid */}
        {(glowing||flashing)&&(
          <div style={{position:'absolute',inset:-12,borderRadius:8,pointerEvents:'none',
            background:flashing?'rgba(255,240,180,0.85)':'rgba(200,169,110,0.10)',
            boxShadow:glowing?'0 0 60px #c8a96ecc, 0 0 120px #c8a96e66':
              flashing?'0 0 120px #fff8e0ff, 0 0 200px #ffffffcc':'none',
            transition:'all 0.5s ease',animation:glowing?'animPop 0.4s ease-out':undefined,
            zIndex:10}}/>
        )}
        {/* Cards */}
        {!mapRevealed&&winCards.map((card,i)=>{
          const col=i%COLS,row=Math.floor(i/COLS);
          const tx=col*(CW+GAP),ty=row*(CH+GAP);
          const arrived=phase>i;
          const flight=handOrigins[i];
          const cardWidth=flight?.width||CW;
          const cardHeight=flight?.height||CH;
          return(
            <div key={card.id} style={{
              ...flight,
              position:'absolute',left:tx+CW/2,top:ty+CH/2,width:cardWidth,height:cardHeight,
              marginLeft:-cardWidth/2,marginTop:-cardHeight/2,
              animation:arrived&&flight?'treasureCardAssemble 0.55s cubic-bezier(0.22,1.1,0.36,1) both':'none',
              opacity:arrived&&flight?1:0,
              transition:'box-shadow 0.4s ease',
              backfaceVisibility:'hidden',
              borderRadius:5,
              boxShadow:allIn?'0 0 14px #c8a96e99, 0 0 26px #c8a96e44':'0 0 4px rgba(0,0,0,0.6)',
            }}>
              <CardFaceImage card={card} width={cardWidth} style={{boxShadow:'none'}} />
            </div>
          );
        })}
        {/* Treasure map revealed */}
        {mapRevealed&&(
          <div className="toe-treasure-map" style={{
            position:'absolute',inset:0,borderRadius:8,
            background:'linear-gradient(135deg,#3a2508 0%,#6b4010 35%,#8b5a18 55%,#5a3808 80%,#2a1804 100%)',
            border:'2px solid #c8a96e',
            boxShadow:'0 0 40px #c8a96e88, inset 0 0 30px rgba(0,0,0,0.6)',
            display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',
            animation:'animPop 0.5s ease-out',
            overflow:'hidden',
          }}>
            {/* Map decorations */}
            <div style={{position:'absolute',inset:0,opacity:0.15,
              backgroundImage:'repeating-linear-gradient(0deg,transparent,transparent 18px,#c8a96e22 18px,#c8a96e22 19px),repeating-linear-gradient(90deg,transparent,transparent 18px,#c8a96e22 18px,#c8a96e22 19px)'}}/>
            <div style={{position:'absolute',top:8,left:12,right:12,bottom:8,
              border:'1px solid #c8a96e44',borderRadius:4,pointerEvents:'none'}}/>
            <div style={{fontSize:48,opacity:0.6,color:'#c8a96e',
              filter:'drop-shadow(0 0 10px #c8a96eaa)',marginBottom:6}}>✦</div>
            <div style={{fontFamily:"var(--toe-ui-font, 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'SimSun', serif)",fontSize:11,color:'#c8a96e',
              letterSpacing:3,opacity:0.8}}>TREASURE MAP</div>
            <div style={{marginTop:10,display:'flex',gap:5,flexWrap:'wrap',justifyContent:'center'}}>
              {['A1','B2','C3','D4'].map(k=>(
                <div key={k} style={{fontFamily:"var(--toe-ui-font, 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'SimSun', serif)",fontSize:9,color:'#8a6020',
                  border:'1px solid #6a4010',borderRadius:2,padding:'1px 5px',background:'#1a0e04'}}>
                  {k}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      {btnVisible&&waitingLabel&&(
        <div style={{padding:'12px 44px',background:'#140d06',border:'2px solid #6a5230',
          color:'#b89858',fontFamily:"var(--toe-ui-font, 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'SimSun', serif)",fontWeight:700,fontSize:14,
          borderRadius:2,letterSpacing:3,
          boxShadow:'0 0 24px #c8a96e33',animation:'animPop 0.35s ease-out'}}>
          {waitingLabel}
        </div>
      )}
      {btnVisible&&!waitingLabel&&autoConfirmMs==null&&(
        <button className="toe-button toe-button-primary" onClick={onConfirm}
          style={{padding:'12px 44px',
            fontFamily:"var(--toe-ui-font, 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'SimSun', serif)",fontWeight:700,fontSize:14,
            cursor:'pointer',letterSpacing:3,
            animation:'animPop 0.35s ease-out',
            transition:'all .2s'}}
        >✦ 宣布胜利{confirmCountdownSec!=null&&countdown!=null?`（${countdown}）`:''}</button>
      )}
      </div>
    </>
  );
}

function RoleRevealAnim({ role, onDone }) {
  useSceneCompletion(onDone, 2500);
  const art = ROLE_ART[role];
  return (
    <div className="toe-story-scene toe-opening" style={{ '--role-color': art?.accent }}>
      {art && <img className="toe-opening-art" alt=""
        src={buildPublicUrl('/img/ui/start/role-' + art.art + '-v3-2x.webp')} />}
      <div className="toe-role-reveal" role="status">
        <div className="toe-opening-kicker">探索开始</div>
        {art && <img alt="" src={buildPublicUrl('/img/logo/logo_' + art.icon + '-no-bg.webp')} />}
        <strong>{role}</strong>
        <div className="toe-opening-goal">{RINFO[role]?.goal}</div>
      </div>
    </div>
  );
}

export { GodResurrectionAnim, TreasureMapAnim, RoleRevealAnim };
