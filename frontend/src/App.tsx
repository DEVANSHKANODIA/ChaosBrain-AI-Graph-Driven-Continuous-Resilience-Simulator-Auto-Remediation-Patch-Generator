import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import Layout from "./components/layout/Layout";
import Chatbot from "./components/common/Chatbot";
import { ToastProvider } from "./components/common/ToastProvider";
import { useToast } from "./components/common/useToast";
import { graphApi } from "./api/graph";
import { discoveryApi, historyApi } from "./api/actions";
import type { Infrastructure, SimulationResult, WebsiteTestResult } from "./types";

const Overview = lazy(() => import("./pages/Overview"));
const InfrastructurePage = lazy(() => import("./pages/Infrastructure"));
const ChaosExperiments = lazy(() => import("./pages/ChaosExperiments"));
const ResilienceAnalysis = lazy(() => import("./pages/ResilienceAnalysis"));
const RemediationPage = lazy(() => import("./pages/Remediation"));
const HistoryPage = lazy(() => import("./pages/History"));
const SettingsPage = lazy(() => import("./pages/Settings"));
const TestingLab = lazy(() => import("./pages/TestingLab"));
const About = lazy(() => import("./pages/About"));
const Welcome = lazy(() => import("./pages/Welcome"));

function Application() {
  const [infra, setInfra] = useState<Infrastructure|null>(null);
  const [sim, setSim] = useState<SimulationResult|null>(null);
  const [websiteTest, setWebsiteTest] = useState<WebsiteTestResult|null>(null);
  const [selectedUrl, setSelectedUrl] = useState("");
  const [discovery, setDiscovery] = useState<any|null>(null);
  const [err, setErr] = useState("");
  const [infraErr, setInfraErr] = useState("");
  const infraLoading = !infra && !infraErr;
  const location = useLocation();
  const isWelcome = location.pathname === "/" || location.pathname === "/welcome";
  const {notify}=useToast();

  const loadInfrastructure = useCallback(async () => {
    try {
      const list = await graphApi.list();
      setInfraErr("");
      if (list.length) setInfra(list[0]);
      else { const created = await graphApi.create({name:"Default",description:"",nodes:[],edges:[]}); setInfra(created); }
    } catch(e:unknown) {
      const message=e instanceof Error ? e.message : "Failed to load infrastructure. Ensure the backend is running.";
      setInfraErr(message);
      notify({kind:"error",title:"Infrastructure could not be loaded",description:message});
    }
  }, [notify]);

  useEffect(() => {
    if (!isWelcome) void loadInfrastructure();
  }, [isWelcome, loadInfrastructure]);

  const loadRun = async (id:number) => {
    const r = await historyApi.run(id);
    setSim({run_id:r.id, infrastructure_id:r.infrastructure_id, experiment:{experiment_type:r.experiment_type,target_node_key:r.target_node_key,severity:r.severity}, ...r.result});
    if (r.result?.url) setSelectedUrl(r.result.url);
  };

  const onWebsiteResult = async (r:WebsiteTestResult) => {
    setWebsiteTest(r);
    setSelectedUrl(r.url);
    if (r.discovered_infrastructure) setDiscovery(r.discovered_infrastructure);
    else {
      try { setDiscovery(await discoveryApi.infrastructure(r.url)); }
      catch(e:unknown) { setErr(e instanceof Error ? e.message : "Infrastructure discovery failed."); }
    }
  };

  const refreshDiscovery = async (url:string) => {
    setSelectedUrl(url);
    try { setDiscovery(await discoveryApi.infrastructure(url)); } catch (e:any) { setErr(e?.response?.data?.detail || e?.message || "Discovery failed"); }
  };
  const retryInfrastructure = () => {
    setInfraErr("");
    void loadInfrastructure();
  };

  if (isWelcome) {
    return <Suspense fallback={<div className="welcome-loading">Loading ChaosBrain introduction…</div>}><Welcome /></Suspense>;
  }

  return <Layout>
      {infraErr && <div className="mb-4 flex items-center justify-between gap-3 bg-red-500/10 border border-red-500/30 text-red-300 p-3 rounded" role="alert"><span>Infrastructure unavailable: {infraErr}</span><button type="button" className="btn-secondary" onClick={retryInfrastructure} disabled={infraLoading}>{infraLoading?"Retrying…":"Retry"}</button></div>}
      {err && <div className="mb-4 bg-red-500/10 border border-red-500/30 text-red-300 p-3 rounded" role="alert">{err}</div>}
      <Suspense fallback={<div className="card p-5 text-sm text-slate-400">Loading ChaosBrain workspace…</div>}>
        <Routes>
          <Route path="/dashboard" element={<Overview infra={infra} sim={sim} websiteTest={websiteTest} />} />
          <Route path="/testing-lab" element={<TestingLab onResult={onWebsiteResult} latest={websiteTest} discovery={discovery} onDiscover={refreshDiscovery} selectedUrl={selectedUrl} />} />
          <Route path="/infrastructure" element={<InfrastructurePage infra={infra} setInfra={setInfra} sim={sim} websiteTest={websiteTest} discovery={discovery} selectedUrl={selectedUrl} onDiscover={refreshDiscovery} graphLoading={infraLoading} />} />
          <Route path="/chaos" element={<ChaosExperiments infra={infra} onSim={setSim} selectedUrl={selectedUrl} websiteTest={websiteTest} discovery={discovery} />} />
          <Route path="/resilience" element={<ResilienceAnalysis sim={sim} websiteTest={websiteTest} />} />
          <Route path="/remediation" element={<RemediationPage sim={sim} websiteTest={websiteTest} selectedUrl={selectedUrl} />} />
          <Route path="/history" element={<HistoryPage onSelectRun={loadRun} onSelectWebsiteTest={onWebsiteResult} />} />
          <Route path="/about" element={<About />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </Suspense>
      <Chatbot context={websiteTest} />
    </Layout>;
}

export default function App() {
  return <BrowserRouter><ToastProvider><Application /></ToastProvider></BrowserRouter>;
}
