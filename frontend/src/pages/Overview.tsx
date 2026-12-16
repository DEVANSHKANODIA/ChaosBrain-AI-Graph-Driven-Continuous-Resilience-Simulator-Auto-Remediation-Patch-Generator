import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { historyApi, monitoringApi, websiteTestApi } from "../api/actions";
import type { Infrastructure, SimulationResult, WebsiteTestResult } from "../types";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, BarChart, Bar, PieChart, Pie, Cell } from "recharts";
import HelpTip from "../components/common/HelpTip";

const COLORS=["#69a985","#d6a04d","#c96c68","#7299c5","#81a9a0","#a28fbd"];
export default function Overview({infra, sim, websiteTest}:{infra:Infrastructure|null; sim:SimulationResult|null; websiteTest:WebsiteTestResult|null}) {
  const [runs,setRuns]=useState<any[]>([]); const [webTests,setWebTests]=useState<any[]>([]); const [mon,setMon]=useState<any>(null);
  const [err,setErr]=useState("");
  const [loading,setLoading]=useState(true);
  const [lastUpdated,setLastUpdated]=useState<Date|null>(null);
  const [showOnboarding,setShowOnboarding]=useState(()=>localStorage.getItem("chaosbrain.onboarding.dismissed")!=="true");
  useEffect(()=>{
    let active=true;
    Promise.allSettled([historyApi.runs(),websiteTestApi.list(),monitoringApi.status()]).then((results)=>{
      if(!active) return;
      const failures:string[]=[];
      if(results[0].status==="fulfilled") setRuns(results[0].value);
      else failures.push(results[0].reason?.message||"Simulation history could not be loaded.");
      if(results[1].status==="fulfilled") setWebTests(results[1].value);
      else failures.push(results[1].reason?.message||"Website reports could not be loaded.");
      if(results[2].status==="fulfilled") setMon(results[2].value);
      else failures.push(results[2].reason?.message||"Monitoring status could not be loaded.");
      setErr(failures.join(" "));
      if(failures.length<3) setLastUpdated(new Date());
    }).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[sim?.run_id, websiteTest?.id]);
  const latestWeb = websiteTest || null;
  const score = latestWeb?.overall_score ?? sim?.resilience?.score ?? null;
  const cls = latestWeb?.classification ?? sim?.resilience?.classification ?? "";
  const chart = webTests.slice().reverse().map(r=>({name:`#${r.id}`, score:r.overall_score}));
  const factorData = latestWeb ? Object.entries(latestWeb.factors).map(([k,v]:any)=>({name:k.replaceAll("_"," "), value:v.score})) : [];
  const failDist = latestWeb ? [{name:"Passed",value:latestWeb.tests.filter((t:any)=>t.passed).length},{name:"Failed",value:latestWeb.tests.filter((t:any)=>!t.passed).length}] : [];
  const simChart = runs.slice().reverse().map(r=>({name:`#${r.id}`, score:r.resilience_score}));
  return <div className="space-y-6">
    <div className="flex justify-between items-end gap-3 flex-wrap"><div><h1 className="text-2xl font-semibold tracking-tight">ChaosBrain Command Center</h1><p className="text-slate-400 mt-1">Live resilience, infrastructure, simulation, and remediation insights.</p></div><div className="text-xs text-slate-500 font-mono">BACKEND DATA{lastUpdated&&<span className="ml-2">· UPDATED {lastUpdated.toLocaleTimeString()}</span>}</div></div>
    {showOnboarding&&<div className="onboarding-panel"><div><div className="font-medium">Start with the system model</div><p>Map dependencies, run a controlled scenario, then review measured impact and remediation suggestions.</p><div className="flex gap-2 flex-wrap"><Link to="/infrastructure">Infrastructure Map <span>↗</span></Link><Link to="/chaos">Chaos Laboratory <span>↗</span></Link><Link to="/resilience">Resilience Observatory <span>↗</span></Link><Link to="/remediation">Remediation Workshop <span>↗</span></Link></div></div><button type="button" aria-label="Dismiss getting started guide" onClick={()=>{localStorage.setItem("chaosbrain.onboarding.dismissed","true");setShowOnboarding(false);}}>Dismiss</button></div>}
    {err && <div className="bg-red-500/10 border border-red-500/30 text-red-300 p-3 rounded text-sm" role="alert">{err}</div>}
    <div className="grid md:grid-cols-4 gap-4">
      <div className="card p-4"><div className="text-slate-400 text-sm">Latest Resilience <HelpTip label="Resilience score" explanation="The dashboard prioritizes the latest website test score. It uses the latest simulation score only when no website test score is available." /></div>{loading?<div className="skeleton mt-3 h-9 w-20"/>:<><div className="text-3xl font-bold">{score ?? "-"}</div><div className="text-sm text-accent">{cls || "No data"}</div></>}</div>
      <div className="card p-4"><div className="text-slate-400 text-sm">Website Tests</div>{loading?<div className="skeleton mt-3 h-9 w-16"/>:<><div className="text-3xl font-bold">{webTests.length}</div><div className="text-sm text-slate-400">stored reports</div></>}</div>
      <div className="card p-4"><div className="text-slate-400 text-sm">Infra Nodes</div><div className="text-3xl font-bold">{infra?.nodes.length ?? 0}</div><div className="text-sm text-slate-400">current graph</div></div>
      <div className="card p-4"><div className="text-slate-400 text-sm">Monitoring</div><div className="text-3xl font-bold">{mon?.system_health ?? "-"}</div><div className="text-sm text-slate-400">simulated status</div></div>
    </div>
    <div className="grid lg:grid-cols-2 gap-4">
      <div className="card p-4 h-80"><div className="mb-2 font-medium">Website Resilience History</div>{loading?<div className="skeleton h-[90%]"/>:chart.length?<ResponsiveContainer width="100%" height="90%"><LineChart data={chart}><CartesianGrid strokeDasharray="3 3" stroke="#334155"/><XAxis dataKey="name" stroke="#94a3b8"/><YAxis stroke="#94a3b8" domain={[0,100]}/><Tooltip/><Line type="monotone" dataKey="score" stroke="#d69a42" strokeWidth={2}/></LineChart></ResponsiveContainer>:<div className="text-slate-500 text-sm">No website test data yet.</div>}</div>
      <div className="card p-4 h-80"><div className="mb-2 font-medium">Latest Factor Scores</div>{loading?<div className="skeleton h-[90%]"/>:factorData.length?<ResponsiveContainer width="100%" height="90%"><BarChart data={factorData}><CartesianGrid strokeDasharray="3 3" stroke="#334155"/><XAxis dataKey="name" stroke="#94a3b8" tick={{fontSize:10}} interval={0} angle={-12} height={55}/><YAxis stroke="#94a3b8" domain={[0,100]}/><Tooltip/><Bar dataKey="value" fill="#d69a42" /></BarChart></ResponsiveContainer>:<div className="text-slate-500 text-sm">Run a website test to populate factor visualizations.</div>}</div>
    </div>
    <div className="grid lg:grid-cols-3 gap-4">
      <div className="card p-4 h-72"><div className="mb-2 font-medium">Test Pass/Fail</div>{failDist.length?<ResponsiveContainer width="100%" height="90%"><PieChart><Pie data={failDist} dataKey="value" nameKey="name" outerRadius={80} label>{failDist.map((_,i)=><Cell key={i} fill={COLORS[i]}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer>:<div className="text-slate-500 text-sm">No test distribution yet.</div>}</div>
      <div className="card p-4 h-72"><div className="mb-2 font-medium">Chaos Simulation Scores</div>{simChart.length?<ResponsiveContainer width="100%" height="90%"><LineChart data={simChart}><CartesianGrid strokeDasharray="3 3" stroke="#334155"/><XAxis dataKey="name" stroke="#94a3b8"/><YAxis domain={[0,100]} stroke="#94a3b8"/><Tooltip/><Line dataKey="score" stroke="#22c55e" strokeWidth={2}/></LineChart></ResponsiveContainer>:<div className="text-slate-500 text-sm">No simulations yet.</div>}</div>
      <div className="card p-4"><div className="font-medium mb-2">Recent Website Tests</div><div className="space-y-2 text-sm">{webTests.slice(0,6).map(r=><div key={r.id} className="flex justify-between border-b border-slate-800 pb-1"><span className="truncate pr-2">#{r.id} {r.url}</span><span className="text-slate-400">{r.overall_score}</span></div>)}{!webTests.length && <div className="text-slate-500">No website tests yet.</div>}</div></div>
    </div>
  </div>;
}
