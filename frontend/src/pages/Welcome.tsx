import { useEffect, useRef, useState } from "react";
import type { AnimationEvent } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowUpRight,
  ChevronRight,
  CircleGauge,
  Globe,
  Network,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import "./Welcome.css";
import { useAuth } from "../auth/AuthContext";

type IntroPhase = "initial" | "entering" | "centered" | "splitting" | "revealing" | "complete";

const capabilities = [
  {
    title: "Infrastructure Mapping",
    description: "Explore saved and discovered components as an editable dependency graph.",
    path: "/infrastructure",
    icon: Network,
  },
  {
    title: "Chaos Experimentation",
    description: "Run controlled failure simulations against your dependency model.",
    path: "/chaos",
    icon: ShieldAlert,
  },
  {
    title: "Resilience Analysis",
    description: "Review measured resilience scores, contributing factors, and risks.",
    path: "/resilience",
    icon: CircleGauge,
  },
  {
    title: "Remediation Recommendations",
    description: "Generate and review proposed fixes without automatic execution.",
    path: "/remediation",
    icon: Wrench,
  },
  {
    title: "Website Testing",
    description: "Run safe external checks and inspect the returned test results.",
    path: "/testing-lab",
    icon: Globe,
  },
];

const workflow = [
  "Infrastructure Discovery",
  "Chaos Simulation",
  "Impact Analysis",
  "Remediation Review",
  "Improved Resilience",
];

export default function Welcome() {
  const { user, status } = useAuth();
  const [phase, setPhase] = useState<IntroPhase>(() =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "complete" : "initial",
  );
  const exitedCurtains = useRef(new Set<string>());

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handlePreferenceChange = (event: MediaQueryListEvent) => {
      if (event.matches) setPhase("complete");
    };
    preference.addEventListener("change", handlePreferenceChange);
    return () => preference.removeEventListener("change", handlePreferenceChange);
  }, []);

  useEffect(() => {
    if (phase === "initial") {
      const frame = window.requestAnimationFrame(() => setPhase("entering"));
      return () => window.cancelAnimationFrame(frame);
    }
    if (phase === "centered") {
      const timer = window.setTimeout(() => {
        exitedCurtains.current.clear();
        setPhase("splitting");
      }, 850);
      return () => window.clearTimeout(timer);
    }
  }, [phase]);

  const handleAnimationEnd = (event: AnimationEvent<HTMLDivElement>) => {
    if (phase === "entering" && event.animationName === "welcome-word-enter") {
      setPhase("centered");
    } else if (phase === "splitting" && event.animationName.startsWith("welcome-curtain-exit-")) {
      const curtain = event.target instanceof HTMLElement ? event.target.dataset.curtain : undefined;
      if (curtain) exitedCurtains.current.add(curtain);
      if (exitedCurtains.current.size === 2) setPhase("revealing");
    } else if (phase === "revealing" && event.animationName === "welcome-reveal-top-down") {
      setPhase("complete");
    }
  };

  const explore = () => {
    document.getElementById("platform")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <main className="welcome-page">
      <section className="welcome-hero" aria-labelledby="welcome-title">
        <div className="welcome-grid" aria-hidden="true" />
        <div className="welcome-grain" aria-hidden="true" />
        <div className={`welcome-intro phase-${phase}`} onAnimationEnd={handleAnimationEnd}>
          {phase !== "revealing" && phase !== "complete" && (
            <div className="welcome-word-lockup" aria-hidden="true">
              <span className="welcome-word welcome-word-chaos" data-curtain="chaos">CHAOS</span>
              <span className="welcome-word welcome-word-brain" data-curtain="brain">BRAIN</span>
            </div>
          )}
          <div className="welcome-reveal-content">
            <div className="welcome-center">
              <div className="welcome-kicker"><span /> INFRASTRUCTURE RESILIENCE / SYSTEM 01</div>
              <h1 id="welcome-title">ChaosBrain</h1>
              <p className="welcome-tagline">Graph-Driven Continuous Resilience Platform</p>
              <p className="welcome-description">Understand your infrastructure. Simulate failure. Build resilience.</p>
              <div className="welcome-actions">
                <Link className="welcome-primary" to="/dashboard">
                  ENTER CHAOSBRAIN <ArrowUpRight size={16} />
                </Link>
                <button className="welcome-secondary" type="button" onClick={explore}>
                  EXPLORE PLATFORM <ArrowDown size={14} />
                </button>
              </div>
            </div>
            <div className="welcome-hero-footer">
              <span>CONTROLLED SIMULATION</span>
              <span>NO PRODUCTION CHANGES</span>
              <span>CHAOSBRAIN / 01</span>
            </div>
          </div>
        </div>
        <div className="welcome-topline">
          <Link to="/dashboard" className="welcome-mini-brand" aria-label="Open ChaosBrain dashboard">
            <img className="welcome-mini-logo" src="/CBA.png" alt="" /> CHAOSBRAIN
          </Link>
          <div className="welcome-auth-actions">
            {status === "authenticated" && user ? (
              <Link to="/account">{user.full_name}</Link>
            ) : (
              <><Link to="/login">Sign in</Link><Link to="/register">Create account</Link></>
            )}
          </div>
        </div>
      </section>

      <section id="platform" className="welcome-section platform-section">
        <div className="welcome-section-heading">
          <span className="welcome-eyebrow">01 / PLATFORM OVERVIEW</span>
          <h2>Resilience is engineered,<br /><span>not assumed.</span></h2>
          <p>ChaosBrain combines safe website checks, graph-based dependency modeling, controlled simulations, resilience scoring, and review-oriented remediation guidance.</p>
        </div>
        <div className="capability-grid">
          {capabilities.map(({ title, description, path, icon: Icon }, index) => (
            <Link to={path} className="capability-card" key={path}>
              <div className="capability-index">0{index + 1}</div>
              <Icon size={19} strokeWidth={1.7} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{description}</p>
              <span className="capability-link">OPEN WORKSPACE <ChevronRight size={13} /></span>
            </Link>
          ))}
        </div>
      </section>

      <section className="welcome-section workflow-section">
        <div className="welcome-section-heading workflow-heading">
          <span className="welcome-eyebrow">02 / OPERATIONAL WORKFLOW</span>
          <h2>From discovery<br /><span>to resilience.</span></h2>
        </div>
        <div className="workflow-track">
          {workflow.map((step, index) => (
            <div className="workflow-step" key={step}>
              <div className="workflow-node"><span>{String(index + 1).padStart(2, "0")}</span></div>
              <div className="workflow-label">{step}</div>
              {index < workflow.length - 1 && <div className="workflow-connector" aria-hidden="true" />}
            </div>
          ))}
        </div>
      </section>

      <section className="welcome-final">
        <div>
          <img className="welcome-final-logo" src="/CBA.png" alt="CBA" />
          <span className="welcome-eyebrow">CHAOSBRAIN / GRAPH-DRIVEN CONTINUOUS RESILIENCE</span>
          <h2>Know what breaks<br /><span>before it matters.</span></h2>
        </div>
        <Link to="/dashboard" className="welcome-primary">OPEN CHAOSBRAIN <ArrowUpRight size={16} /></Link>
      </section>
      <footer className="welcome-footer">
        <span><img src="/CBA.png" alt="" /> CHAOSBRAIN</span>
        <span>Graph-Driven Continuous Resilience Platform</span>
        <Link to="/about">ABOUT THE PLATFORM <ArrowUpRight size={12} /></Link>
      </footer>
    </main>
  );
}
