import { RINFO } from '../../game/setup';
import { buildPublicUrl } from '../../utils/url';
import { ROLE_ART } from '../roleArt';

export function RoleSelectionDialog({ onSelect, onCancel }) {
  return (
    <div className="toe-role-curtain" style={{ '--role-backdrop': `url('${buildPublicUrl('/img/bg/bg_main.webp')}')` }}>
      <section className="toe-role-selection" role="dialog" aria-modal="true" aria-labelledby="toe-choose-role">
        <h2 id="toe-choose-role">选择本局身份</h2>
        <div className="toe-role-options">
          {Object.entries(ROLE_ART).map(([name, art]) => (
            <button
              key={name}
              type="button"
              className="toe-battle-role-choice"
              onClick={() => onSelect(name)}
              style={{
                '--toe-role-accent': art.accent,
                '--role-scene': `url('${buildPublicUrl('/img/ui/start/role-' + art.art + '-v3-2x.webp')}')`,
              }}
            >
              <img src={buildPublicUrl('/img/logo/logo_' + art.icon + '-no-bg.webp')} alt="" />
              <strong>{name}</strong>
              <small>{RINFO[name].goal}</small>
            </button>
          ))}
        </div>
        <div className="toe-role-actions">
          {onCancel && <button type="button" onClick={onCancel}>返回</button>}
          <button type="button" className="toe-battle-role-choice toe-role-random" onClick={() => onSelect('random')}>随机身份</button>
        </div>
      </section>
    </div>
  );
}
