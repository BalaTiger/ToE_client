import React from 'react';
import { getReliefDisplayConfig } from '../../constants/theme';
import { buildPublicUrl } from '../../utils/url';
import { getFontZoomCompensate } from '../../utils/scale';
import { normalizeLogForViewer } from '../../game/logPerspective';
import '../battle/coastal-panels.css';

function getLogPatternBackground(expansionKey = '地神的潜影') {
  const suffix = expansionKey === '群星呼唤' ? 'stars' : 'earth';
  return buildPublicUrl(`/img/ui/theme_relief/log_relief_${suffix}.webp`);
}

function getLogReliefLayers(expansionKey = '地神的潜影') {
  const { log } = getReliefDisplayConfig(expansionKey);
  return [
    { color: '#030201', dx: 1, dy: 1, opacity: log.shadowOpacity },
    { color: 'var(--toe-glow,#c8a96e)', dx: -0.8, dy: -0.8, opacity: log.glowOpacity },
    { color: 'var(--toe-line,#3a2510)', dx: 0, dy: 0, opacity: log.lineOpacity },
  ];
}

function getLogReliefMaskStyle(isMobile) {
  if (isMobile) {
    return {
      WebkitMaskSize: '188px auto',
      maskSize: '188px auto',
      WebkitMaskRepeat: 'repeat',
      maskRepeat: 'repeat',
      WebkitMaskPosition: 'center top',
      maskPosition: 'center top',
    };
  }
  return {
    WebkitMaskSize: '232px auto',
    maskSize: '232px auto',
    WebkitMaskRepeat: 'repeat-y',
    maskRepeat: 'repeat-y',
    WebkitMaskPosition: 'right -2px top 6px',
    maskPosition: 'right -2px top 6px',
  };
}

export function BattleLogPanel({
  logRef,
  visibleLog,
  players,
  isMultiplayer,
  isSpectating,
  expansionKey,
  isMobile,
  middleRowHeight,
  fontSizes,
  scaleRatio = 1,
  coastalBook = false,
}) {
  const reliefConfig = getReliefDisplayConfig(expansionKey);
  const allLogLines = Array.isArray(visibleLog) ? visibleLog : [];
  const myName = isSpectating ? undefined : players?.[0]?.name;
  // Normalize before truncating so the current turn owner is still known when
  // a long turn pushes its heading outside the last 50 visible entries.
  const allNormalizedLines = normalizeLogForViewer(allLogLines, { isMultiplayer, myName, playerNames: players?.map(player => player.name) });
  const logLines = allLogLines.slice(-50);
  const normalizedLines = allNormalizedLines.slice(-50);
  const displayLogLines = logLines.map((line, index) => ({ line, display: normalizedLines[index] }));
  const fontZoom = getFontZoomCompensate(scaleRatio);
  const mobileLogHeight = Math.round(132 * fontZoom);
  const reliefMaskStyle = getLogReliefMaskStyle(isMobile);
  const heading = <div className="toe-log-heading" style={{
    fontFamily: "var(--toe-ui-font, 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'SimSun', serif)",
    color: 'var(--toe-log-title-ink,' + reliefConfig.logText.title + ')',
    fontSize: Math.max(12 * fontZoom, fontSizes.small),
    letterSpacing: 2,
    marginBottom: 5,
    textTransform: 'uppercase',
    position: 'relative',
  }}>冒险日志</div>;

  return (
    <div className="toe-log-frame-shell toe-closed-panel" data-log-book={coastalBook || undefined} style={{
      width: isMobile ? '100%' : 218,
      flexBasis: isMobile ? '100%' : undefined,
      flexShrink: 0,
      height: isMobile ? mobileLogHeight : middleRowHeight,
      '--toe-coastal-body-font': `${12 * fontZoom}px`,
    }}>
    {coastalBook && heading}
    <div ref={logRef} className="toe-battle-panel" data-log-panel style={{
      width: isMobile ? '100%' : 218,
      flexBasis: isMobile ? '100%' : undefined,
      flexShrink: 0,
      backgroundColor: 'var(--toe-panel,#0e0904)',
      border: '1.5px solid var(--toe-line-dim,#2a1a08)',
      borderRadius: 3,
      padding: '8px 10px',
      overflowY: 'auto',
      minHeight: isMobile ? mobileLogHeight : middleRowHeight,
      maxHeight: isMobile ? mobileLogHeight : middleRowHeight,
      position: 'relative',
      overflowX: 'hidden',
      scrollbarGutter: 'stable',
    }}>
      <div className="toe-log-relief" style={{
        position: 'sticky',
        top: 0,
        height: 0,
        zIndex: 0,
        pointerEvents: 'none',
      }}>
        <div style={{
          position: 'absolute',
          top: -8,
          left: -10,
          right: isMobile ? -10 : -18,
          height: isMobile ? mobileLogHeight : middleRowHeight,
        }}>
          {getLogReliefLayers(expansionKey).map((layer, idx) => (
            <div key={idx} style={{
              position: 'absolute',
              inset: 0,
              backgroundColor: layer.color,
              transform: `translate(${layer.dx}px,${layer.dy}px)`,
              opacity: layer.opacity,
              WebkitMaskImage: `url("${getLogPatternBackground(expansionKey)}")`,
              maskImage: `url("${getLogPatternBackground(expansionKey)}")`,
              ...reliefMaskStyle,
            }} />
          ))}
        </div>
      </div>
      {!coastalBook && heading}
      {displayLogLines.map(({ line, display }, i) => {
        return (
          <div key={i} className="toe-log-line" data-turn-heading={line.includes('──')} style={{
            fontFamily: "var(--toe-ui-font, 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'SimSun', serif)",
            fontStyle: 'normal',
            fontSize: Math.max(12 * fontZoom, fontSizes.body),
            lineHeight: 1.7,
            color: line.includes('──') ? `var(--toe-log-turn-ink,${reliefConfig.logText.turn})`
              : line.includes('☠') || line.includes('死亡') || line.includes('倒下') ? 'var(--toe-log-danger-ink,#cc8b7c)'
                : line.includes('获胜') || line.includes('集齐') ? 'var(--toe-log-win-ink,var(--toe-strong,#c8a96e))'
                  : `var(--toe-log-body-ink,${reliefConfig.logText.body})`,
            fontWeight: line.includes('──') ? 700 : 400,
            position: 'relative',
          }}>{coastalBook && line.includes('──') ? display.replace(/^─+\s*|\s*─+$/g, '') : display}</div>
        );
      })}
    </div>
    </div>
  );
}
