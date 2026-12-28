import { ArrowUpRight, Menu, Moon, Sun, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from '../../hooks/useTheme';
import { RoadcodeLogo } from '../layout/RoadcodeLogo';

const links = [
  { to: '/explore', label: 'Roadmaps' },
  { to: '/#features', label: 'Learning tools' },
  { to: '/study-material', label: 'Study material' },
  { to: '/#garden', label: 'Garden' },
];

export function LearningNavbar({ signedIn }: { signedIn: boolean }) {
  const { isDark, toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  const authLinks = (
    <>
      {!signedIn && (
        <Link to="/login" onClick={() => setOpen(false)}>
          Sign in
        </Link>
      )}
      <Link
        className="rc-home-button rc-home-primary"
        to={signedIn ? '/dashboard' : '/register'}
        onClick={() => setOpen(false)}
      >
        {signedIn ? 'Dashboard' : 'Get started'} <ArrowUpRight aria-hidden="true" size={15} />
      </Link>
    </>
  );

  return (
    <header
      className="rc-home-header"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <div className="rc-home-wrap rc-home-nav">
        <Link
          to="/"
          className="rc-home-brand"
          aria-label="RoadCode home"
          onClick={() => setOpen(false)}
        >
          <RoadcodeLogo compact />
          <span>RoadCode</span>
        </Link>
        <nav className="rc-home-nav-links" aria-label="Primary">
          {links.map(({ to, label }) => (
            <Link key={to} to={to}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="rc-home-nav-actions">
          <button
            type="button"
            className="rc-home-icon-button"
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            onClick={toggleTheme}
          >
            {isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          </button>
          <div className="rc-home-desktop-auth">{authLinks}</div>
          <button
            ref={toggle}
            type="button"
            className="rc-home-icon-button rc-home-menu-toggle"
            aria-expanded={open}
            aria-controls="rc-home-mobile-nav"
            aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={21} aria-hidden="true" /> : <Menu size={21} aria-hidden="true" />}
          </button>
        </div>
      </div>
      <nav
        id="rc-home-mobile-nav"
        className="rc-home-mobile-nav"
        aria-label="Mobile primary"
        hidden={!open}
      >
        <div className="rc-home-wrap">
          {links.map(({ to, label }) => (
            <Link key={to} to={to} onClick={() => setOpen(false)}>
              {label}
            </Link>
          ))}
          <div className="rc-home-mobile-auth">{authLinks}</div>
        </div>
      </nav>
    </header>
  );
}
