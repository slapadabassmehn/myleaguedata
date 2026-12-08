import Link from 'next/link';
import { mgr, avatarUrl, managerColor, playerImg, player, gradeTone, teamName } from '@/lib/data';

export function Avatar({ uid, size = 32 }) {
  const m = mgr(uid);
  const url = avatarUrl(m.avatar);
  const style = { width: size, height: size, background: managerColor[uid] };
  if (url) return <img className="avatar" src={url} alt="" width={size} height={size} style={style} loading="lazy" />;
  return (
    <span className="avatar" style={{ ...style, fontSize: size * 0.4 }} aria-hidden="true">
      {m.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function Who({ uid, s, size = 32, sub }) {
  const m = mgr(uid);
  return (
    <span className="who">
      <Avatar uid={uid} size={size} />
      <span>
        <Link href={`/managers/${uid}`} className="t">{m.name}</Link>
        <span className="m" style={{ display: 'block' }}>{sub ?? (s ? teamName(s, uid) : null)}</span>
      </span>
    </span>
  );
}

export function MLink({ uid }) {
  return <Link href={`/managers/${uid}`}>{mgr(uid).name}</Link>;
}

export function PlayerName({ pid, pos = true }) {
  const p = player(pid);
  return (
    <span>
      {p.n}
      {pos && p.pos ? <span className="muted small"> {p.pos}{p.team ? `, ${p.team}` : ''}</span> : null}
    </span>
  );
}

export function PlayerFace({ pid, size = 36 }) {
  return <img src={playerImg(pid)} alt="" width={size} height={size} style={{ borderRadius: '50%', background: 'var(--line)', objectFit: 'cover' }} loading="lazy" />;
}

export function Grade({ g, label }) {
  return <span className={`grade ${gradeTone(g)}`} title={label}>{g || '—'}</span>;
}

export function CsvLink({ file, label = 'Download CSV' }) {
  return <a className="btn" href={`/exports/${file}`} download>{label}</a>;
}

export function Trophy({ title = 'Champion' }) {
  return (
    <svg className="trophy" width="16" height="16" viewBox="0 0 24 24" aria-label={title} role="img" style={{ display: 'inline', verticalAlign: '-2px' }}>
      <path fill="currentColor" d="M7 3h10v2h4v3a5 5 0 0 1-5 5h-.3A5 5 0 0 1 13 15.9V18h3v3H8v-3h3v-2.1A5 5 0 0 1 8.3 13H8a5 5 0 0 1-5-5V5h4V3Zm10 4v4a3 3 0 0 0 2-3V7h-2ZM5 7v1a3 3 0 0 0 2 3V7H5Z" />
    </svg>
  );
}
