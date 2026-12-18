import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  BookOpen,
  ChevronRight,
  Command,
  Flame,
  Globe,
  History,
  Keyboard,
  Menu,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Shield,
  Wrench,
  X,
} from "lucide-react";
import CommandPalette from "./CommandPalette";
import { useAuth } from "../../auth/AuthContext";

const items = [
  { to: "/dashboard", label: "Command Center", icon: Activity },
  { to: "/testing-lab", label: "Website Testing Lab", icon: Globe },
  { to: "/infrastructure", label: "Infrastructure Map", icon: Network },
  { to: "/chaos", label: "Chaos Laboratory", icon: Flame },
  { to: "/resilience", label: "Resilience Observatory", icon: Shield },
  { to: "/remediation", label: "Remediation Workshop", icon: Wrench },
  { to: "/history", label: "History", icon: History },
  { to: "/settings", label: "Settings", icon: Settings },
  { to: "/about", label: "About", icon: BookOpen },
];

export default function Layout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem("chaosbrain.sidebar.collapsed") === "true");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, status, logout } = useAuth();
  const [accountOpen, setAccountOpen] = useState(false);
  const goSequence = useRef(false);
  const goSequenceTimer = useRef<number | null>(null);
  const currentPage = items.find((item) =>
    location.pathname === item.to || location.pathname.startsWith(`${item.to}/`),
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPaletteOpen(false);
        setShortcutsOpen(false);
        setSidebarOpen(false);
        return;
      }

      const target = event.target;
      const isTyping = target instanceof HTMLElement &&
        (target.isContentEditable || !!target.closest("input, textarea, select, [contenteditable='true']"));
      if (isTyping) return;

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(true);
        return;
      }
      if (event.key === "?") {
        event.preventDefault();
        setShortcutsOpen(true);
        return;
      }
      if (goSequence.current) {
        goSequence.current = false;
        if (goSequenceTimer.current !== null) window.clearTimeout(goSequenceTimer.current);
        const routes: Record<string, string> = { d: "/dashboard", i: "/infrastructure", c: "/chaos", r: "/resilience", h: "/history" };
        const route = routes[event.key.toLowerCase()];
        if (route) navigate(route);
        return;
      }
      if (event.key.toLowerCase() === "g") {
        goSequence.current = true;
        goSequenceTimer.current = window.setTimeout(() => { goSequence.current = false; }, 1400);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (goSequenceTimer.current !== null) window.clearTimeout(goSequenceTimer.current);
    };
  }, [navigate]);

  const toggleSidebar = () => {
    setSidebarCollapsed((current) => {
      const next = !current;
      localStorage.setItem("chaosbrain.sidebar.collapsed", String(next));
      return next;
    });
  };

  const navigateFromPalette = (path: string) => {
    navigate(path);
    setSidebarOpen(false);
  };

  return (
    <div className={`app-shell${sidebarCollapsed ? " app-shell-collapsed" : ""}`}>
      {sidebarOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside className={`app-sidebar${sidebarOpen ? " app-sidebar-open" : ""}${sidebarCollapsed ? " app-sidebar-collapsed" : ""}`}>
        <div className="brand-lockup">
          <div className="brand-mark" title="ChaosBrain"><img src="/CBA.png" alt="ChaosBrain" /></div>
          <div className="brand-wordmark min-w-0">
            <div className="brand-name">ChaosBrain</div>
            <div className="brand-subtitle">Graph-Driven Continuous<br />Resilience Platform</div>
          </div>
          <button
            type="button"
            className="icon-button sidebar-close"
            aria-label="Close navigation"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <div className="nav-caption">WORKSPACE</div>
        <nav className="primary-nav" aria-label="Main navigation">
          {items.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setSidebarOpen(false)}
              title={sidebarCollapsed ? label : undefined}
              aria-label={label}
              className={({ isActive }) => `nav-link${isActive ? " nav-link-active" : ""}`}
            >
              <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
              <span className="nav-link-label">{label}</span>
              <ChevronRight className="nav-chevron" size={14} aria-hidden="true" />
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footnote">
          <span className="footnote-indicator" />
          <div>
            <div className="footnote-title">SAFETY POLICY</div>
            <p>Experiments run against the dependency model. No production changes.</p>
          </div>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <button
            type="button"
            className="icon-button collapse-button"
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!sidebarCollapsed}
            onClick={toggleSidebar}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
          <button
            type="button"
            className="icon-button menu-button"
            aria-label="Open navigation"
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen(true)}
          >
            <Menu size={19} />
          </button>
          <div className="topbar-crumb">
            <img className="topbar-logo" src="/CBA.png" alt="" />
            <span className="topbar-brand">CHAOSBRAIN</span>
            <ChevronRight size={13} aria-hidden="true" />
            <strong>{currentPage?.label ?? "Workspace"}</strong>
          </div>
          <div className="topbar-note">
            <span className="simulation-dot" />
            Simulations · safe external checks
          </div>
          <button type="button" className="command-trigger" onClick={() => setPaletteOpen(true)} aria-label="Open command palette">
            <Search size={14} /><span>Search</span><kbd><Command size={10} /> K</kbd>
          </button>
          <button type="button" className="icon-button shortcuts-trigger" aria-label="Show keyboard shortcuts" title="Keyboard shortcuts (?)" onClick={() => setShortcutsOpen(true)}>
            <Keyboard size={16} />
          </button>
          {status === "authenticated" && user ? (
            <div className="account-menu">
              <button type="button" className="account-menu-trigger" aria-expanded={accountOpen} onClick={() => setAccountOpen((open) => !open)}>
                <span className="account-mini-avatar">{user.full_name.slice(0,1).toUpperCase()}</span>
                <span>{user.full_name}</span>
              </button>
              {accountOpen && (
                <div className="account-dropdown">
                  <button type="button" onClick={() => { setAccountOpen(false); navigate("/account"); }}>Account profile</button>
                  <button type="button" onClick={() => { setAccountOpen(false); navigate("/settings"); }}>Account settings</button>
                  <button type="button" onClick={async () => { setAccountOpen(false); await logout(); navigate("/welcome", { replace: true }); }}>Sign out</button>
                </div>
              )}
            </div>
          ) : (
            <div className="guest-actions">
              <button type="button" onClick={() => navigate(`/login?next=${encodeURIComponent(location.pathname)}`)}>Sign in</button>
              <button type="button" onClick={() => navigate(`/register?next=${encodeURIComponent(location.pathname)}`)}>Create account</button>
            </div>
          )}
        </header>
        <main className="page-content">{children}</main>
      </div>
      {paletteOpen && <CommandPalette open onClose={() => setPaletteOpen(false)} onNavigate={navigateFromPalette} />}
      {shortcutsOpen && (
        <div className="dialog-overlay" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShortcutsOpen(false);
        }}>
          <section className="shortcut-dialog" role="dialog" aria-modal="true" aria-labelledby="shortcut-title">
            <div className="dialog-heading">
              <div><span className="shortcut-eyebrow">QUICK REFERENCE</span><h2 id="shortcut-title">Keyboard shortcuts</h2></div>
              <button type="button" className="icon-button" aria-label="Close shortcuts" onClick={() => setShortcutsOpen(false)}><X size={17} /></button>
            </div>
            <div className="shortcut-list">
              <div><span>Open command palette</span><kbd>Ctrl / ⌘ K</kbd></div>
              <div><span>Dashboard</span><kbd>G, D</kbd></div>
              <div><span>Infrastructure Map</span><kbd>G, I</kbd></div>
              <div><span>Chaos Laboratory</span><kbd>G, C</kbd></div>
              <div><span>Resilience Observatory</span><kbd>G, R</kbd></div>
              <div><span>History</span><kbd>G, H</kbd></div>
              <div><span>Show this reference</span><kbd>?</kbd></div>
              <div><span>Close overlay / drawer</span><kbd>Esc</kbd></div>
            </div>
            <p className="dialog-footnote">Shortcuts are paused while typing in a field.</p>
          </section>
        </div>
      )}
    </div>
  );
}
