import React from 'react';
import { GOD_CS } from '../../constants/card';
import { renderGameLayer } from '../../ui/gameLayers';
import { CardBackLayer } from '../cards/AnimatedCardBack';
import { CardFaceImage } from '../cards';
import { getZoneCardPolarity } from '../../game/coreUtils';
import { shouldHideBlindZoneIdentity } from '../../game/blindZoneDecision';
import { captureDecisionCardAnchors, captureRevealCardAnchor, getCardRevealMetrics, getPileCardAnchor, getPlayerHandCardAnchor } from '../../utils/dom';
import { useWindowSize } from '../../hooks/useWindowSize';
import { getCardFlightStyle, getDrawPickupAnchor } from './cardSizing';
import { SMOKE_COLS, FLOWER_CONFIGS } from './data';
import { getCardFlipGlowColor, getInspectionCardPolarity, petalPath } from './utils';
import { GodHighlightBurst } from './GodHighlightBurst';

function FlowerSVG({petals,hue,variant,size}){
  const r=size*0.44;
  const shapes=petalPath(petals,r,variant);
  const petalFill=`hsla(${hue},70%,88%,0.92)`;
  const petalStroke=`hsla(${hue},55%,72%,0.60)`;
  const centerFill=`hsla(${hue+20},80%,96%,1)`;
  const glowFill=`hsla(${hue},60%,95%,0.50)`;
  return(
    <svg viewBox={`${-size/2} ${-size/2} ${size} ${size}`}
      width={size} height={size} style={{overflow:'visible'}}>
      <circle cx="0" cy="0" r={r*1.35}
        fill={glowFill} style={{filter:'blur(8px)'}}/>
      {shapes.map((d,i)=>(
        <path key={i} d={d}
          fill={petalFill} stroke={petalStroke} strokeWidth="0.8"
          style={{filter:'blur(0.4px)'}}/>
      ))}
      <circle cx="0" cy="0" r={r*0.22}
        fill={centerFill}
        stroke={`hsla(${hue+10},60%,78%,0.70)`} strokeWidth="0.8"/>
      <circle cx="0" cy="0" r={r*0.10} fill={`hsla(${hue+30},90%,98%,1)`}/>
    </svg>
  );
}

function FlowerBloom(){
  return(
    <>
      {FLOWER_CONFIGS.map(([side,xOff,yOff,scale,hue,petals,delay,variant],i)=>{
        const size=Math.round(72*scale);
        const left=side===-1
          ?`calc(50% - 60px - ${xOff}px)`
          :`calc(50% + 60px + ${xOff - size}px)`;
        const top=`calc(50% + ${yOff - size/2}px)`;
        const bloomDur=0.55;
        const holdDur=0.70;
        const fadeDur=0.40;
        return(
          <div key={i} style={{
            position:'absolute',
            left, top,
            width:size, height:size,
            opacity:0,
            transformOrigin:'center center',
            animation:`flowerBloom ${bloomDur}s ease-out ${delay}s both,
                       flowerFade  ${fadeDur}s ease-in ${delay+bloomDur+holdDur}s forwards`,
            pointerEvents:'none',
          }}>
            <FlowerSVG petals={petals} hue={hue} variant={variant} size={size}/>
          </div>
        );
      })}
    </>
  );
}

function BlindFishScotoma({top}){
  return(
    <div
      aria-hidden="true"
      style={{
        position:'absolute',left:0,right:0,top,bottom:0,
        overflow:'hidden',borderRadius:'0 0 5px 5px',
        background:'rgba(2,3,4,0.995)',
        boxShadow:'inset 0 12px 30px rgba(0,0,0,0.9)',
        WebkitMaskImage:'linear-gradient(180deg,transparent 0%,rgba(0,0,0,0.35) 2.5%,#000 7%)',
        maskImage:'linear-gradient(180deg,transparent 0%,rgba(0,0,0,0.35) 2.5%,#000 7%)',
        zIndex:3,
      }}
    >
      <div style={{
        position:'absolute',inset:'-15% -18%',
        background:'radial-gradient(ellipse at 18% 14%,rgba(26,29,31,0.52) 0 4%,transparent 13%), radial-gradient(ellipse at 78% 24%,rgba(21,24,26,0.42) 0 5%,transparent 16%), radial-gradient(ellipse at 43% 67%,rgba(25,28,30,0.38) 0 7%,transparent 22%)',
        filter:'blur(8px)',
        animation:'blindFishScotomaDrift 4.6s ease-in-out infinite alternate',
      }}/>
      <div style={{
        position:'absolute',inset:'-8%',
        background:'radial-gradient(ellipse at 52% 45%,rgba(0,0,0,0.15) 0 14%,rgba(0,0,0,0.88) 38%,#000 70%), radial-gradient(ellipse at 24% 72%,rgba(32,34,35,0.22),transparent 28%)',
        filter:'blur(7px)',
        animation:'blindFishScotomaPulse 3.8s ease-in-out infinite alternate',
      }}/>
      <div style={{
        position:'absolute',inset:0,
        background:'radial-gradient(ellipse at 50% 0%,rgba(12,14,15,0.65) 0%,rgba(0,0,0,0.98) 28%,#000 58%)',
        mixBlendMode:'multiply',
      }}/>
    </div>
  );
}

// The back stays visible until the drawer has the card. The reading pose
// starts with this exact size, angle and perspective in the overlay layer.
const DRAW_PERSPECTIVE = 4;

export function CardDrawFlight({card,from,to,backStyle,expansionKey='地神的潜影'}){
  const flight=getCardFlightStyle(from,to,0,'endpoints');
  return <div data-card-draw-flight="back" style={{
    ...flight,position:'absolute',borderRadius:4,
    '--flight-perspective':`${flight.width * DRAW_PERSPECTIVE}px`,
    left:from.x-flight.width/2,top:from.y-flight.height/2,
    background:'#100c08',boxShadow:'0 4px 18px #000b',
    animation:'cardTravelToPlayer 0.65s cubic-bezier(.3,.03,.35,1) forwards',
  }}>
    <CardBackLayer expansionKey={expansionKey} card={card} animated={false} style={backStyle}/>
  </div>;
}

// CSS freezes with the board. Count only active playback time so resuming
// cannot skip the pickup or put choices over a still face-down card.
function useRevealDelay(enabled, paused, delay, complete){
  const remaining=React.useRef(delay);
  React.useEffect(()=>{
    if(!enabled||paused)return;
    const start=performance.now();
    const timer=setTimeout(()=>complete(true),remaining.current);
    return()=>{
      clearTimeout(timer);
      remaining.current=Math.max(0,remaining.current-(performance.now()-start));
    };
  },[enabled,paused,complete]);
}

function CardFlipAnim({card,triggerName,targetPid,exiting,skipTravel=false,travelOnly=false,guessCorrect,expansionKey='地神的潜影',sourcePile='deck',settled=false,preserveOnExit=false,showBackdrop=true,decisionKind,earlyActions=false,paused=false,children}){
  const [traveled,setTraveled]=React.useState(skipTravel||settled);
  const [earlyActionsReady,setEarlyActionsReady]=React.useState(false);
  const viewport=useWindowSize();
  const revealRef=React.useRef(null);
  // Hovering the hand or mounting the full-screen overlay changes its DOM
  // bounds. Keep both halves of the motion on the same sampled anchor.
  const {x:centerX,y:centerY,width:flipW,height:flipH,scale:cardScale}=getCardRevealMetrics(viewport.w,viewport.h);
  const destination=React.useMemo(()=>{
    if(!card||skipTravel||settled)return null;
    const hand=getPlayerHandCardAnchor(targetPid??0,card);
    return travelOnly ? hand : getDrawPickupAnchor(hand,viewport,flipW,(targetPid??0)===0);
  },[card,targetPid,skipTravel,settled,travelOnly,viewport,flipW]);
  // Moving to the overlay remounts the back. Hold the top card's frame so
  // the animated texture never flashes its static fallback at the seam.
  const backStyle=React.useMemo(()=>{
    if(skipTravel||settled||sourcePile!=='deck'||card?.effect||card?.isBlackGoatYoung||card?.isTsathogguaSlime)return;
    const frame=globalThis.document?.querySelector?.('[data-deck-pile] [data-pile-card-top] [data-card-back] img')?.currentSrc;
    if(frame)return {backgroundImage:`url(${JSON.stringify(frame)})`};
  },[card,sourcePile,skipTravel,settled]);
  React.useLayoutEffect(()=>{
    const element=revealRef.current;
    // Capture before React removes the face, including automatic AI reveals.
    // Keep each card's last frame across intervening inspections/effects.
    return()=>captureRevealCardAnchor(element,card);
  },[card,traveled,settled,viewport.w,viewport.h]);
  useRevealDelay(!settled&&!skipTravel&&!traveled,paused,650,setTraveled);
  useRevealDelay(earlyActions&&!settled&&(traveled||skipTravel)&&!travelOnly&&!earlyActionsReady,paused,510,setEarlyActionsReady);
  const actionsVisible=!!children&&(!earlyActions||settled||earlyActionsReady);
  React.useLayoutEffect(()=>{
    if((settled||actionsVisible)&&decisionKind)captureDecisionCardAnchors();
  },[settled,actionsVisible,decisionKind,viewport.w,viewport.h]);

  const isInspection=!!card?.effect;
  if(!card) return null;
  const hideZoneIdentity=shouldHideBlindZoneIdentity(card,targetPid===0)&&!isInspection;
  const displayTriggerName=isInspection&&(targetPid??0)===0?'你':triggerName;
  const inspectionTone=isInspection?getInspectionCardPolarity(card):null;
  // Blind Fish must not leak the concealed card's effect through reveal VFX.
  const cardPolarity=hideZoneIdentity?'neutral':isInspection?inspectionTone:(card.isGod?'negative':getZoneCardPolarity(card));
  // Zone and inspection cards share one semantic glow palette; god cards keep their bespoke glow.
  const primaryGlow=card.isGod&&!isInspection?GOD_CS.glow:getCardFlipGlowColor(cardPolarity);
  const isEvil=cardPolarity==='negative';
  const isNeutralCard=cardPolarity==='neutral';
  const showAtmosphereEffects=!settled;
  const revealMotion=card.isGod?'cardFlipGod':isEvil?'cardFlipOmen':'cardFlip';
  const px=value=>Math.round(value*cardScale);
  // Keep every atmosphere effect anchored to the card rather than the viewport.
  // The unscaled frame is enlarged around the card, then scales with cardScale.
  const atmosphereFrameStyle={
    position:'absolute',
    left:centerX,
    top:centerY,
    width:320,
    height:208*590/392,
    pointerEvents:'none',
    transform:`translate(-50%,-50%) scale(${cardScale})`,
    transformOrigin:'center',
    zIndex:2,
  };

  const getSourceCenter=()=>{
    if(!isInspection&&sourcePile==='discard'){
      return getPileCardAnchor(
        '[data-discard-pile]',
        {x:window.innerWidth*0.35,y:window.innerHeight*0.50}
      );
    }
    return getPileCardAnchor(
      isInspection?'[data-inspection-pile]':'[data-deck-pile]',
      isInspection
      ?{x:window.innerWidth*0.10,y:window.innerHeight*0.14}
      :{x:window.innerWidth*0.94-35,y:window.innerHeight*0.08}
    );
  };
  if(!traveled&&!skipTravel&&!settled) return(
    <div style={{position:'fixed',inset:0,zIndex:999,background:'rgba(4,4,2,0)',pointerEvents:'none'}}>
      <CardDrawFlight card={card} from={getSourceCenter()} to={destination} backStyle={backStyle} expansionKey={expansionKey}/>
    </div>
  );

  // 暗抽直接落入手牌，不展示中央翻牌阶段。
  if(travelOnly)return null;
  const pickup=destination;

  const spirits=!showAtmosphereEffects||card.isGod
    ?[]
    :isEvil
    ?SMOKE_COLS.flatMap((col,i)=>[
      <div key={`${i}a`} style={{
        position:'absolute',left:col.x,bottom:'4%',
        width:18,height:140,
        borderRadius:'44% 56% 40% 60% / 8% 14% 86% 92%',
        background:'linear-gradient(180deg,rgba(200,100,255,0) 0%,rgba(170,45,240,0.68) 18%,rgba(125,18,195,0.90) 45%,rgba(85,5,145,0.80) 70%,rgba(48,1,88,0.58) 88%,rgba(20,0,45,0) 100%)',
        filter:'blur(8px)',opacity:0,
        animation:`smokeRise${i} 1.4s cubic-bezier(0.15,0,0.45,1) ${.65+col.d1}s both`,
        transformOrigin:'50% 100%',
      }}/>,
      <div key={`${i}b`} style={{
        position:'absolute',left:`calc(${col.x} - 18px)`,bottom:'2%',
        width:54,height:170,
        borderRadius:'50%/8% 8% 92% 92%',
        background:'linear-gradient(180deg,rgba(165,65,255,0) 0%,rgba(130,22,215,0.28) 28%,rgba(92,7,168,0.40) 52%,rgba(58,2,115,0.30) 76%,rgba(22,0,52,0) 100%)',
        filter:'blur(20px)',opacity:0,
        animation:`smokeRise${i} 1.4s cubic-bezier(0.15,0,0.45,1) ${.65+col.d2}s both`,
        transformOrigin:'50% 100%',
      }}/>,
    ])
    :[...'✦✦✦✦'].map((_,i)=>(
      <div key={i} style={{
        position:'absolute',fontSize:18,color:'#fffbe8',
        left:`${20+i*17}%`,bottom:'10%',
        animation:`particleRise 1.0s ease-out ${1.2+i*0.09}s both`,
        opacity:0,
        filter:'drop-shadow(0 0 10px #fffbe8) drop-shadow(0 0 4px #c8a96e)',
      }}>✦</div>
    ));

  return renderGameLayer(
    <div data-ui-dialog={decisionKind} data-card-reveal-settled={settled?'true':undefined}
      data-card-reveal-actions-ready={actionsVisible?'true':undefined}
      role={decisionKind?'dialog':undefined} aria-modal={decisionKind?true:undefined}
      aria-label={decisionKind==='god-choice'?'邪神牌决策':decisionKind?'区域牌决策':undefined}
      onPointerDownCapture={decisionKind?captureDecisionCardAnchors:undefined}
      onKeyDownCapture={decisionKind?captureDecisionCardAnchors:undefined}
      style={{
      position:'fixed',inset:0,zIndex:999,
      background:'transparent',
      display:'flex',alignItems:'center',justifyContent:'center',
      animation:exiting&&!preserveOnExit?'animFadeOut 0.18s ease-in forwards':'none',
      overflow:'clip',
    }}>
      {showBackdrop&&<div aria-hidden="true" style={{
        position:'absolute',inset:0,background:isEvil?'rgba(8,4,14,.84)':'rgba(4,6,5,.8)',
        animation:settled?'none':'animFadeIn .24s ease-out both',
      }}/>}
      {showAtmosphereEffects&&(
        <div style={{
          position:'absolute',left:centerX-px(320)/2,top:centerY-px(320)/2,width:px(320),height:px(320),borderRadius:'50%',
          background:isNeutralCard
            ?'radial-gradient(circle,rgba(140,155,180,0.12) 0%,rgba(70,80,98,0.08) 40%,transparent 70%)'
            :isEvil
            ?'radial-gradient(circle,#7010aa44 0%,#3a0060 40%,transparent 70%)'
            :'radial-gradient(circle,#e8c87a33 0%,#c8a96e22 40%,transparent 70%)',
          animation:'burstPulse 1.0s ease-out .62s both',
          pointerEvents:'none',
        }}/>
      )}

      {showAtmosphereEffects&&cardPolarity==='positive'&&(
        <div style={{...atmosphereFrameStyle,opacity:.42,filter:'saturate(.42)'}}>
          <FlowerBloom/>
        </div>
      )}

      {!settled&&triggerName==='斯芬克斯'&&guessCorrect!==undefined&&(
        <div style={{
          position:'absolute',
          left:0,right:0,
          top:'calc(50% - 170px)',
          display:'flex',
          justifyContent:'center',
          pointerEvents:'none',
          zIndex:1000,
        }}>
          <div style={{
            fontFamily:"var(--toe-ui-font, 'Noto Serif SC', 'Songti SC', 'SimSun', serif)",
            fontSize:32,
            fontWeight:700,
            letterSpacing:2,
            color:guessCorrect?'#4ade80':'#ef4444',
            textShadow:guessCorrect
              ?'0 0 10px rgba(74,222,128,0.7), 0 0 22px rgba(74,222,128,0.4)'
              :'0 0 10px rgba(239,68,68,0.7), 0 0 22px rgba(239,68,68,0.4)',
            animation:'animPop 0.5s cubic-bezier(0.34,1.56,0.64,1) 1.0s both',
          }}>
            {guessCorrect?'猜对了！':'猜错了！'}
          </div>
        </div>
      )}

      <div data-card-flip-atmosphere={cardPolarity} style={{...atmosphereFrameStyle,opacity:.52,filter:'saturate(.48)'}}>{spirits}</div>

      {displayTriggerName&&!children&&(
        <div style={{
          position:'absolute',bottom:'12%',left:'50%',transform:'translateX(-50%)',
          fontFamily:"var(--toe-ui-font, 'Noto Serif SC', 'Songti SC', 'SimSun', serif)",fontWeight:700,letterSpacing:3,fontSize:13,
          color:isInspection?(inspectionTone==='positive'?'#7ef2aa':inspectionTone==='neutral'?'#c7d3e8':'#e28cff'):(cardPolarity==='negative'?'#c060dd':cardPolarity==='neutral'?'#c7d3e8':'#c8a96e'),
          textShadow:isInspection?(inspectionTone==='positive'?'0 0 16px #2dbf6688':inspectionTone==='neutral'?'0 0 16px #8fa0bf66':'0 0 16px #9020cc88'):(cardPolarity==='negative'?'0 0 16px #9020cc88':cardPolarity==='neutral'?'0 0 16px #8fa0bf66':'0 0 16px #c8a96e88'),
          textTransform:'uppercase',whiteSpace:'nowrap',
          animation:settled?'none':'animFadeIn 0.4s ease-out 1.2s both',
        }}>{displayTriggerName} 翻开卡牌</div>
      )}

      <div
        ref={revealRef}
        data-card-reveal
        data-inspection-flip-card={isInspection ? 'true' : undefined}
        style={{
          position:'absolute',left:centerX-flipW/2,top:centerY-flipH/2,
          width:flipW,
          height:flipH,
          '--pickup-x':`${pickup ? pickup.x-centerX : 0}px`,
          '--pickup-y':`${pickup ? pickup.y-centerY : 18}px`,
          '--pickup-scale':pickup ? pickup.width/flipW : .96,
          '--pickup-pitch':`${pickup?.tilt ?? 8}deg`,
          '--pickup-roll':`${pickup?.rotation ?? -7}deg`,
          animation:settled?'none':'cardRise 1.2s both',
          transform:settled?'translateY(0)':undefined,
          perspective:flipW*DRAW_PERSPECTIVE,
          overflow:'visible',
        }}
      >
        <div style={{
          width:flipW,height:flipH,position:'relative',
          transformStyle:'preserve-3d',
          animation:settled?'none':`${revealMotion} 1.2s both`,
          transform:settled?'rotateY(0deg)':undefined,
        }}>
          <div style={{
            position:'absolute',inset:0,backfaceVisibility:'hidden',transform:'rotateY(180deg)',
            backgroundColor:'#100c08',
            borderRadius:5,
            display:'flex',alignItems:'center',justifyContent:'center',
            boxShadow:'0 0 20px #0a0600',
            overflow:'hidden',
          }}>
            <CardBackLayer expansionKey={expansionKey} card={card} animated={false} style={backStyle}/>
          </div>
          {!hideZoneIdentity?(
            <div style={{
              position:'absolute',inset:0,backfaceVisibility:'hidden',
              borderRadius:5,
              boxShadow:(isNeutralCard)?'0 0 18px rgba(120,136,155,0.22)':`0 10px 28px #000a, 0 0 28px ${primaryGlow}55`,
            }}>
              <CardFaceImage card={card} godLevel={1} width={flipW} style={{borderRadius:5,boxShadow:'none'}}/>
            </div>
          ):(
            <div style={{
              position:'absolute',inset:0,backfaceVisibility:'hidden',
              borderRadius:5,overflow:'hidden',
              boxShadow:'0 0 18px rgba(120,136,155,0.22)',
            }}>
              <CardFaceImage card={card} godLevel={1} width={flipW} style={{borderRadius:5,boxShadow:'none'}}/>
              <BlindFishScotoma top={Math.round(flipH*54/590)}/>
            </div>
          )}
        </div>
        {!settled&&card?.isGod&&(
          <GodHighlightBurst
            godKey={card.godKey}
            delayMs={860}
            durationMs={1320}
            intensity={0.92}
            style={{inset:0,zIndex:4}}
          />
        )}
      </div>
      {actionsVisible&&<div data-card-reveal-options style={{
        position:'absolute',left:centerX,top:centerY+flipH/2+14,
        transform:'translateX(-50%)',width:Math.min(viewport.w-32,Math.max(flipW+160,360)),
        zIndex:5,
      }}>{children}</div>}
    </div>
  );
}

export { FlowerBloom, CardFlipAnim };

