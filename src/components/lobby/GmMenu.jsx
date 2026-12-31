import { useEffect, useRef, useState } from 'react';
import { GOD_DEFS } from '../../constants/card';
import { TEMPORARY_STARS_CALL_KEY } from '../../game/setup';
import { GameLayerPortal } from '../../ui/GameLayerPortal';
import { CardFaceImage } from '../cards/CardFaceImage';
import { LoadingPentagramSpinner } from '../LoadingPentagramSpinner';
import { resolveGmSettings } from './debugSettingsModel';
import './gm-menu.css';

function Toggle({ label, checked, onChange }) {
  return <button type="button" role="switch" className="gm-switch" aria-label={label}
    aria-checked={checked} onClick={() => onChange(!checked)}>
    {label === '启用 GM 设置' ? 'GM ' : ''}{checked ? '已开启' : '已关闭'}<span aria-hidden="true" />
  </button>;
}

function Choices({ label, options, value, onChange }) {
  return <div className="gm-choices" role="group" aria-label={label}>
    {options.map(([key, name]) => <button type="button" key={key} aria-pressed={value === key}
      onClick={() => onChange(key)}>{name}</button>)}
  </div>;
}

export function GmMenu({ settings, onClose, onClickCapture }) {
  const dialog = useRef(null);
  const list = useRef(null);
  const [draft, setDraft] = useState(() => resolveGmSettings(settings).values);
  const [enabled, setEnabled] = useState(settings.localDebugMode);
  const [search, setSearch] = useState('');
  const { values, expansionOptions, zoneCards, godKeys, zone, canChoose } = resolveGmSettings(draft);
  const god = values.debugForceCardType === 'god';
  const forced = !!values.debugForceCard;
  const cards = god ? godKeys.map(key => ({ ...GOD_DEFS[key], key, godKey: key, isGod: true })) : zoneCards;
  const card = god ? cards.find(item => item.key === values.debugForceGodCardKey)
    : { ...zone, isZone: true, letter: zone.key[0], number: Number(zone.key.slice(1)) };
  const matches = cards.filter(item => (item.key + ' ' + item.name).toLowerCase().includes(search.trim().toLowerCase()));
  const edit = patch => { setDraft({ ...values, ...patch }); setEnabled(true); };
  const pick = item => edit({ debugForceCard: '1', ...(god ? { debugForceGodCardKey: item.key }
    : { debugForceZoneCardKey: item.key, debugForceZoneCardName: item.name }) });
  const apply = () => {
    for (const [key, value] of Object.entries(values)) {
      settings['set' + key[0].toUpperCase() + key.slice(1)](value);
    }
    if (enabled !== settings.localDebugMode) settings.setLocalDebugMode(enabled);
    onClose();
  };
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    const container = list.current;
    const selected = container.querySelector('[aria-pressed="true"]');
    if (!selected) return;
    const revealSelection = () => {
      const offset = selected.getBoundingClientRect().top - container.getBoundingClientRect().top;
      if (offset < 0 || offset + selected.offsetHeight > container.clientHeight) {
        container.scrollTop += offset - (container.clientHeight - selected.offsetHeight) / 2;
      }
    };
    revealSelection();
    window.addEventListener('resize', revealSelection);
    return () => window.removeEventListener('resize', revealSelection);
  }, [values.debugExpansionKey, values.debugForceCardType, card.key, card.name, search]);
  return <GameLayerPortal>
    <dialog ref={dialog} data-ui-dialog="debug" className="gm-dialog" aria-labelledby="gm-title"
      onClickCapture={onClickCapture} onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === dialog.current) onClose(); }}>
      <div className="gm-sheet">
        <header className="gm-header">
          <LoadingPentagramSpinner size={40} imageSize={38} duration="24s" />
          <h2 id="gm-title">GM 菜单</h2>
          <span className="gm-local">本地单机</span>
          <Toggle label="启用 GM 设置" checked={enabled} onChange={setEnabled} />
          <button type="button" className="toe-dialog-close" aria-label="关闭 GM 菜单" onClick={onClose}>×</button>
        </header>
        <div className="gm-body">
          <section className="gm-setup" aria-label="开局设置">
            <h3>开局设置</h3>
            <div className="gm-setting">
              <label htmlFor="gm-expansion">扩展包</label>
              <select className="toe-field" id="gm-expansion" value={values.debugExpansionKey}
                onChange={event => { edit({ debugExpansionKey: event.target.value }); setSearch(''); }}>
                {expansionOptions.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}
              </select>
              {values.debugExpansionKey === TEMPORARY_STARS_CALL_KEY && <p>使用地神牌组，随机替换一组邪神为拉莱耶之主。</p>}
            </div>
            <div className="gm-setting">
              <strong>身份配比 <small>5 人局</small></strong>
              <Choices label="身份配比" value={values.debugRoleCompositionKey} options={[['random', '随机'], ['2-2-1', '固定 2 / 2 / 1']]}
                onChange={debugRoleCompositionKey => edit({ debugRoleCompositionKey })} />
              <p>{values.debugRoleCompositionKey === 'random' ? '按正式规则随机分配身份。' : '寻宝者 2 人 · 追猎者 2 人 · 邪祀者 1 人'}</p>
            </div>
            <div className="gm-setting">
              <strong>新手引导 <small>仅下一局</small></strong>
              <Choices label="新手引导" value={values.debugTutorialPromptMode} options={[['default', '默认'], ['show', '重看'], ['hide', '跳过']]}
                onChange={debugTutorialPromptMode => edit({ debugTutorialPromptMode })} />
              <p>同时控制开场教学和局内提示。</p>
            </div>
          </section>
          <section className="gm-draw" aria-label="指定摸牌">
            <h3>指定摸牌<Toggle label="指定摸牌" checked={forced} onChange={active => edit({ debugForceCard: active ? '1' : null })} /></h3>
            <div className="gm-draw-fields">
              <label>摸牌者<select className="toe-field" value={values.debugForceCardTarget}
                onChange={event => edit({ debugForceCardTarget: event.target.value, debugForceCard: '1' })}>
                <option value="player">自己</option>
                {[1,2,3,4].map(seat => <option key={seat} value={'ai' + seat}>{seat} 号位 AI</option>)}
              </select></label>
              <label>处理方式<select className="toe-field" disabled={!canChoose} value={canChoose ? values.debugForceCardKeep : 'auto'}
                onChange={event => edit({ debugForceCardKeep: event.target.value, debugForceCard: '1' })}>
                <option value="auto">{canChoose ? '正常选择' : god ? '邪神遭遇' : '强制触发'}</option>
                <option value="keep">强制收入</option><option value="discard">强制弃置</option>
              </select></label>
            </div>
            <div className="gm-library">
              <div className="gm-picker">
                <Choices label="卡牌类型" value={values.debugForceCardType} options={[['zone', '区域牌'], ['god', '邪神牌']]}
                  onChange={debugForceCardType => { edit({ debugForceCardType, debugForceCard: '1' }); setSearch(''); }} />
                <input className="toe-field" type="search" placeholder="搜索牌名或编号" aria-label="搜索牌名或编号"
                  value={search} onChange={event => setSearch(event.target.value)} />
                <div className="gm-cards" ref={list} key={values.debugExpansionKey + values.debugForceCardType + search} role="group" aria-label="选择卡牌">
                  {matches.map(item => <button type="button" key={item.key + item.name} title={item.name}
                    aria-pressed={item.key === card.key && item.name === card.name} onClick={() => pick(item)}>
                    <span>{item.key}</span>{item.name}
                  </button>)}
                  {!matches.length && <p role="status">没有找到卡牌</p>}
                </div>
              </div>
              <div className="gm-preview" aria-live="polite">
                <CardFaceImage card={card} width={164} />
                <p>{forced ? '首次摸牌' : '预览'} · {card.name}</p>
              </div>
            </div>
          </section>
        </div>
        <footer className="gm-footer">
          <button type="button" className="gm-reset" onClick={() => {
            setDraft(resolveGmSettings().values); setEnabled(false); setSearch('');
          }}>恢复默认</button>
          <p>{enabled ? '仅对新开单机局生效' : 'GM 关闭，按正常规则开局'}</p>
          <button type="button" className="toe-button" onClick={onClose}>取消</button>
          <button type="button" className="toe-button toe-button-primary" onClick={apply}>保存设置</button>
        </footer>
      </div>
    </dialog>
  </GameLayerPortal>;
}
