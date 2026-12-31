import React, { useEffect, useState } from 'react';
import { NARRATOR_AVATAR } from '../tutorial/InGameTutorialOverlay';
import { GmMenu } from './GmMenu';

// ── Room Modal ────────────────────────────────────────────────
function RoomCountdown({ countdown, playerUUID, players }) {
  const [receivedAt] = useState(() => performance.now());
  const [elapsedMs, setElapsedMs] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setElapsedMs(performance.now() - receivedAt), 250);
    return () => clearInterval(timer);
  }, [receivedAt]);
  // Use the server's remaining duration, not the browser's wall clock. Reaching
  // zero only changes this label; the server alone starts games/removes seats.
  const seconds = Math.max(0, Math.ceil((countdown.deadline - countdown.serverNow - elapsedMs) / 1000));
  const target = players.find(player => player.uuid === String(countdown.targetSeat));
  const targetName = target?.uuid === playerUUID ? '你' : target?.username || '未准备玩家';
  const message = seconds > 0
    ? countdown.type === 'start' ? `全员准备！${seconds}s 后开始游戏…` : `${targetName}尚未准备，${seconds}s 后将被移出房间`
    : countdown.type === 'start' ? '正在等待服务器开始对局…' : '正在等待服务器更新房间…';
  return <div role="status" style={{ textAlign: 'center', padding: '10px 12px', color: countdown.type === 'start' ? '#92b579' : '#d18d6e', fontSize: 13 }}>{message}</div>;
}

function RoomModal({ roomModal, playerUUID, cdType, cdSecondsLeft, onClose, onTogglePrivacy, onSetReady, onCopyRoomId, onStart, canStart = false, busy = false, waiting = true }) {
  if (!roomModal) return null;
  const myPlayerRec = roomModal.players.find(p => p.uuid === playerUUID);
  const myReady = myPlayerRec?.ready || false;
  return (
    <div className="toe-dialog-backdrop" style={{ position: 'fixed', inset: 0, zIndex: 1500, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="toe-dialog" data-ui-dialog="room" role="dialog" aria-label="联机房间" onClick={e => e.stopPropagation()} style={{ padding: '32px clamp(20px, 4vw, 36px)', maxWidth: 560, width: '92%', maxHeight: '92dvh', overflowY: 'auto', position: 'relative' }}>
        <button className="toe-dialog-close" type="button" aria-label="关闭房间" disabled={busy} onClick={onClose} style={{ position: 'absolute', top: 12, right: 14 }}>✕</button>
        <div className="toe-dialog-header" style={{ textAlign: 'center', marginBottom: 24 }}>
          <div className="toe-title" style={{ fontSize: 28, letterSpacing: 4, marginBottom: 10 }}>等待旅者</div>
          <div className="toe-subtitle" style={{ fontSize: 13 }}>分享房间号，等待其他旅者加入并准备。</div>
        </div>
        <div className="toe-panel" style={{ padding: '18px 16px', marginBottom: 18 }}>
          <div className="toe-subtitle" style={{ fontSize: 12, letterSpacing: 2, marginBottom: 10 }}>房间号</div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <strong className="toe-title" style={{ fontSize: 'clamp(24px, 5vw, 36px)', letterSpacing: 5, overflowWrap: 'anywhere' }}>{roomModal.roomId}</strong>
            <button className="toe-button" type="button" onClick={onCopyRoomId} title="复制房间号" style={{ padding: '8px 18px', flexShrink: 0 }}>复制</button>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 14, flexWrap: 'wrap' }}>
            <span className="toe-subtitle" style={{ fontSize: 12 }}>房间人数：{roomModal.count || roomModal.players.length}/{roomModal.max || 12}</span>
            {roomModal.owner === playerUUID && onTogglePrivacy ? (
              <button className="toe-button" type="button" disabled={busy || !waiting} aria-pressed={!roomModal.isPrivate} onClick={() => onTogglePrivacy(!roomModal.isPrivate)} title={roomModal.isPrivate ? '切换为公开' : '切换为私密'} style={{ padding: '5px 12px', fontSize: 12 }}>
                {roomModal.isPrivate ? '私密房间' : '公开房间'} · 切换
              </button>
            ) : <span className="toe-subtitle" style={{ fontSize: 12 }}>{roomModal.isPrivate ? '私密房间' : '公开房间'}</span>}
          </div>
        </div>
        <div style={{ marginBottom: 20 }}>
          <div className="toe-subtitle" style={{ fontSize: 12, letterSpacing: 2, marginBottom: 10 }}>当前旅者</div>
          {roomModal.players.map(p => (
            <div className="toe-panel" key={p.uuid} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', marginBottom: 6 }}>
              <span aria-hidden="true" style={{ color: 'var(--toe-ui-accent)', fontSize: 17 }}>{p.uuid === roomModal.owner ? '♛' : '♟'}</span>
              <span style={{ color: p.isSpecialName ? '#d8b35c' : 'var(--toe-ui-text)', fontSize: 14, flex: 1, overflowWrap: 'anywhere' }}>
                {p.username}{p.uuid === playerUUID ? '（你）' : ''}{p.isAI ? ' [AI]' : ''}
              </span>
              <span style={{ fontSize: 12, whiteSpace: 'nowrap', color: p.ready ? '#92b579' : 'var(--toe-ui-muted)' }}><span aria-hidden="true">● </span>{p.ready ? '已准备' : '未准备'}</span>
            </div>
          ))}
        </div>
        {roomModal.botCount > 0 && <p className="toe-subtitle" role="status">另有 {roomModal.botCount} 位 AI 将加入对局</p>}
        {!waiting && <p className="toe-subtitle" role="status">等待其他玩家完成结算并返回房间</p>}
        <div style={{ display: 'flex', gap: 14, marginBottom: 14 }}>
          <button className="toe-button toe-button-danger" type="button" disabled={busy} onClick={onClose} style={{ flex: 1, padding: '12px', fontSize: 16 }}>离开房间</button>
          <button className="toe-button toe-button-primary" type="button" disabled={busy || !waiting || !myPlayerRec} aria-pressed={myReady} onClick={() => onSetReady(!myReady)} style={{ flex: 1, padding: '12px', fontSize: 16 }}>{myReady ? '取消准备' : '准备'}</button>
        </div>
        {onStart && roomModal.owner === playerUUID && <button className="toe-button toe-button-primary" type="button" disabled={busy || !canStart || !waiting} onClick={onStart} style={{ width: '100%', padding: '12px', marginBottom: 14 }}>开始对局</button>}
        {waiting && roomModal.countdown && <RoomCountdown
          key={`${roomModal.roomId}:${roomModal.countdown.version}:${roomModal.countdown.serverNow}`}
          countdown={roomModal.countdown} players={roomModal.players} playerUUID={playerUUID} />}
        {!roomModal.countdown && cdType && cdSecondsLeft !== null && cdSecondsLeft > 0 && (
          <div role="status" style={{ textAlign: 'center', padding: '10px 12px', color: cdType === 'start' ? '#92b579' : '#d18d6e', fontSize: 13 }}>
            {cdType === 'start' ? '全员准备！' + cdSecondsLeft + 's 后开始游戏…' : cdSecondsLeft + 's 后将踢出未准备的玩家'}
          </div>
        )}
        {myReady && !roomModal.players.every(p => p.ready) && <div className="toe-subtitle" role="status" style={{ textAlign: 'center', fontSize: 13 }}>等待其他玩家就绪…</div>}
      </div>
    </div>
  );
}

// ── Game Lobby Modal ──────────────────────────────────────────
function LobbyModal({ lobbyModal, lobbyLoading, lobbyRooms, onClose, onRefresh, onJoinRoom }) {
  if (!lobbyModal) return null;
  return (
    <div className="toe-dialog-backdrop" style={{ position: 'fixed', inset: 0, zIndex: 1500, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <div className="toe-dialog" data-ui-dialog="lobby" role="dialog" aria-label="游戏大厅" onClick={e => e.stopPropagation()} style={{ padding: '32px clamp(20px, 4vw, 36px)', maxWidth: 640, width: '92%', maxHeight: '92dvh', overflowY: 'auto', position: 'relative' }}>
        <button className="toe-dialog-close" type="button" aria-label="关闭大厅" onClick={onClose} style={{ position: 'absolute', top: 12, right: 14 }}>✕</button>
        <div className="toe-dialog-header" style={{ textAlign: 'center', marginBottom: 24 }}>
          <div className="toe-title" style={{ fontSize: 28, letterSpacing: 4, marginBottom: 10 }}>游戏大厅</div>
          <div className="toe-subtitle" style={{ fontSize: 13 }}>选择一个房间，加入其他旅者的冒险。</div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <span className="toe-subtitle" style={{ fontSize: 12, letterSpacing: 2 }}>公开房间</span>
          <button className="toe-button" type="button" onClick={onRefresh} disabled={lobbyLoading} style={{ padding: '7px 16px', fontSize: 13 }}>↻ 刷新</button>
        </div>
        <div className="toe-panel" style={{ minHeight: 220, maxHeight: '48dvh', overflowY: 'auto', marginBottom: 22 }}>
          <div className="toe-subtitle" style={{ display: 'grid', gridTemplateColumns: '1fr 72px 72px', gap: 10, padding: '12px 16px', borderBottom: '1px solid var(--toe-ui-accent)', fontSize: 12 }}><span>房间号</span><span>人数</span><span>探索</span></div>
          {lobbyLoading ? <div className="toe-subtitle" role="status" style={{ textAlign: 'center', padding: '56px 16px' }}>正在寻找旅者…</div> : lobbyRooms.length === 0 ? (
            <div className="toe-subtitle" style={{ textAlign: 'center', padding: '56px 16px', fontSize: 14 }}>暂无公开房间<br /><span style={{ display: 'block', marginTop: 10, fontSize: 12 }}>返回创建房间，邀请朋友一起探索。</span></div>
          ) : lobbyRooms.map(room => (
            <div key={room.roomId} style={{ display: 'grid', gridTemplateColumns: '1fr 72px 72px', gap: 10, alignItems: 'center', padding: '14px 16px', borderBottom: '1px solid rgba(159, 129, 80, .22)' }}>
              <span className="toe-title" style={{ fontSize: 20, letterSpacing: 2, overflowWrap: 'anywhere' }}>{room.roomId}</span>
              <span className="toe-subtitle" style={{ fontSize: 13 }}>{room.count}/{room.max}</span>
              <button className="toe-button toe-button-primary" type="button" onClick={() => onJoinRoom(room.roomId)} style={{ padding: '8px 12px', fontSize: 13 }}>加入</button>
            </div>
          ))}
        </div>
        <button className="toe-button" type="button" onClick={onClose} style={{ display: 'block', minWidth: 220, margin: '0 auto', padding: '12px 24px', fontSize: 16 }}>返回</button>
      </div>
    </div>
  );
}

// ── Privacy Toggle Confirm Modal ──────────────────────────────
function PrivacyToggleModal({ show, dontShowAgain, onChangeDontShow, onConfirm, onCancel }) {
  if (!show) return null;
  return (
    <div className="toe-dialog-backdrop" style={{ position: 'fixed', inset: 0,  zIndex: 1600, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onCancel}>
      <div className="toe-dialog" data-ui-dialog="privacy" role="dialog" onClick={e => e.stopPropagation()} style={{
        padding: '28px 32px', maxWidth: 400, width: '90%',
         animation: 'animPop 0.25s ease-out',
        position: 'relative',
      }}>
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <div style={{ fontSize: 24, marginBottom: 12, filter: 'drop-shadow(0 0 12px #a080d088)' }}>🔓</div>
          <div className="toe-title" style={{  fontSize: 20,  letterSpacing: 2, marginBottom: 10 }}>确认公开房间</div>
          <div style={{ width: 100, height: 1, background: 'linear-gradient(90deg,transparent,#7a50b0,transparent)', margin: '0 auto', marginBottom: 16 }} />
          <div className="toe-subtitle" style={{ fontSize: 14, lineHeight: 1.8, textAlign: 'center' }}>
            该房间将在游戏大厅对所有用户公开，是否继续？
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 6 }}>
            <input
              type="checkbox"
              id="dontShowAgain"
              checked={dontShowAgain}
              onChange={e => onChangeDontShow(e.target.checked)}
              style={{
                transform: 'scale(1.2)',
              }}
            />
            <label className="toe-subtitle" htmlFor="dontShowAgain" style={{
               fontSize: 12,  letterSpacing: 1,
              cursor: 'pointer',
            }}>
              下次不再提示
            </label>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <button className="toe-button toe-button-primary" type="button" onClick={onConfirm} style={{
            flex: 1, padding: '10px',
            fontSize: 12, letterSpacing: 2, cursor: 'pointer',
            transition: 'all .2s',
          }}>
            公开
          </button>
          <button className="toe-button" type="button" onClick={onCancel} style={{
            flex: 1, padding: '10px',
            fontSize: 12, letterSpacing: 2, cursor: 'pointer',
            transition: 'all .2s',
          }}>
            不公开
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Tutorial Overlay ──────────────────────────────────────────
function TutorialOverlay({ show, step, onComplete, onStart, onResume }) {
  if (!show) return null;
  return (
    <div className="toe-dialog-backdrop" style={{ position: 'fixed', inset: 0,  zIndex: 999, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {/* ── Step 1: Greeting ── */}
      {step === 1 && (
        <div className="toe-dialog" data-ui-dialog="tutorial-intro" role="dialog" style={{    padding: '36px 40px', maxWidth: 380, width: '90%', textAlign: 'center',  position: 'relative', animation: 'animPop 0.25s ease-out' }}>
          <img
            src={NARRATOR_AVATAR}
            alt="narrator"
            style={{
              width: 72,
              height: 72,
              borderRadius: 4,
              objectFit: 'cover',
              objectPosition: 'top',
              border: '2px solid #5a3a10',
              boxShadow: '0 0 16px #7a502066',
              margin: '0 auto 16px',
              display: 'block',
            }}
          />
          <p style={{ color: '#e8c87a', fontSize: 15, lineHeight: 2, fontStyle: 'italic', marginBottom: 10, }}>
            哈，又是一个不怕死的人！
          </p>
          <p style={{ color: '#c8a96e', fontSize: 14, lineHeight: 2, fontStyle: 'italic', marginBottom: 32, opacity: 0.75, }}>
            等等——我们是不是见过…
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button className="toe-button" type="button"
              onClick={onComplete}
              style={{ padding: '9px 24px',     fontWeight: 700, fontSize: 12,  cursor: 'pointer', letterSpacing: 1.5, textTransform: 'uppercase', transition: 'all .2s' }}
            >
              我是老手（跳过引导）
            </button>
            <button className="toe-button toe-button-primary" type="button"
              onClick={onStart}
              style={{ padding: '10px 24px',     fontWeight: 700, fontSize: 12,  cursor: 'pointer', letterSpacing: 1.5, textTransform: 'uppercase',  transition: 'all .2s' }}
            >
              ✦ 告诉我如何探索
            </button>
            {onResume && <button className="toe-button" type="button" onClick={onResume} style={{ padding: '10px 24px' }}>继续上次教学</button>}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Connection Error Modal ────────────────────────────────────
function ConnectionErrorModal({ show, onClose }) {
  if (!show) return null;
  return (
    <div className="toe-dialog-backdrop" onClick={onClose} style={{ position: 'fixed', inset: 0,  zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
      <div className="toe-dialog" data-ui-dialog="connection-error" role="dialog" onClick={e => e.stopPropagation()} style={{    padding: '32px 36px', maxWidth: 360, width: '90%', textAlign: 'center',  animation: 'animPop 0.25s ease-out', cursor: 'default' }}>
        <div className="toe-title" style={{ fontSize: 24, marginBottom: 12 }}>连接暂时中断</div>
        <p style={{ color: "var(--toe-ui-text, #d7ccb2)",  fontStyle: 'italic', fontSize: 14, lineHeight: 1.9, marginBottom: 24 }}>
          无法连接服务器，<br />先试试单人玩法吧
        </p>
        <button className="toe-button toe-button-primary" type="button" onClick={onClose} style={{ padding: '10px 28px', fontSize: 14 }}>返回</button>
      </div>
    </div>
  );
}

// Retain the legacy controller and the visual gallery's settings fixture.
function DebugControls({ menuStyle, isLocalTestMode, showSettings, onToggleShowSettings, onToggleDebugMode, ...settings }) {
  if (!isLocalTestMode) return null;
  return <>
    <div className="toe-debug-controls" style={{ position: 'fixed', top: 14, left: 14, zIndex: 120, ...menuStyle }}>
      <button type="button" className="toe-button" aria-haspopup="dialog" onClick={onToggleShowSettings}>GM 菜单</button>
    </div>
    {showSettings && <GmMenu settings={{ ...settings, setLocalDebugMode: onToggleDebugMode }} onClose={onToggleShowSettings} />}
  </>;
}

export {
  RoomModal,
  LobbyModal,
  PrivacyToggleModal,
  TutorialOverlay,
  ConnectionErrorModal,
  DebugControls,
};
