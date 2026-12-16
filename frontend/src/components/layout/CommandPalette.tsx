import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import {
  Activity,
  BookOpen,
  Flame,
  Globe,
  History,
  Network,
  Settings,
  Shield,
  Wrench,
} from "lucide-react";

const commands = [
  { label: "Command Center", path: "/dashboard", icon: Activity },
  { label: "Infrastructure Map", path: "/infrastructure", icon: Network },
  { label: "Chaos Laboratory", path: "/chaos", icon: Flame },
  { label: "Resilience Observatory", path: "/resilience", icon: Shield },
  { label: "Remediation Workshop", path: "/remediation", icon: Wrench },
  { label: "Website Testing Lab", path: "/testing-lab", icon: Globe },
  { label: "History", path: "/history", icon: History },
  { label: "Settings", path: "/settings", icon: Settings },
  { label: "About ChaosBrain", path: "/about", icon: BookOpen },
];

export default function CommandPalette({
  open,
  onClose,
  onNavigate,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return commands.filter((command) =>
      !needle || `${command.label} ${command.path}`.toLocaleLowerCase().includes(needle),
    );
  }, [query]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  if (!open) return null;

  const select = (path: string) => {
    onNavigate(path);
    onClose();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % Math.max(filtered.length, 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + filtered.length) % Math.max(filtered.length, 1));
    } else if (event.key === "Enter" && filtered[activeIndex]) {
      event.preventDefault();
      select(filtered[activeIndex].path);
    } else if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  };

  return (
    <div className="palette-overlay" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="command-palette" role="dialog" aria-modal="true" aria-label="Command palette">
        <div className="palette-search">
          <span aria-hidden="true">⌕</span>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => { setQuery(event.target.value); setActiveIndex(0); }}
            onKeyDown={handleKeyDown}
            placeholder="Search pages and commands..."
            aria-label="Search commands"
            aria-controls="command-results"
            aria-activedescendant={filtered[activeIndex] ? `command-${filtered[activeIndex].path.replaceAll("/", "-") || "home"}` : undefined}
          />
          <kbd>ESC</kbd>
        </div>
        <div id="command-results" className="command-results" role="listbox" aria-label="Available pages">
          {filtered.map((command, index) => {
            const Icon = command.icon;
            const id = `command-${command.path.replaceAll("/", "-") || "home"}`;
            return (
              <button
                type="button"
                key={command.path}
                id={id}
                role="option"
                aria-selected={index === activeIndex}
                className={`command-option${index === activeIndex ? " command-option-active" : ""}`}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => select(command.path)}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{command.label}</span>
                <kbd>{command.path === "/" ? "↵" : command.path}</kbd>
              </button>
            );
          })}
          {filtered.length === 0 && <div className="command-empty">No matching pages. Try a different search.</div>}
        </div>
        <footer className="palette-footer"><span>↑↓ Navigate</span><span>↵ Open</span><span>ESC Close</span></footer>
      </section>
    </div>
  );
}
