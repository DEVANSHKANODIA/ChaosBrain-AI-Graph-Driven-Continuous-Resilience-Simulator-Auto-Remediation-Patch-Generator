import { useEffect, useMemo, useState } from "react";
import { Copy, LoaderCircle, Search } from "lucide-react";
import { historyApi, websiteTestApi } from "../api/actions";
import type { WebsiteTestResult } from "../types";
import { useToast } from "../components/common/useToast";
import { copyText } from "../utils/clipboard";

function relativeTime(timestamp:string) {
  const date=new Date(timestamp);
  const seconds=(date.getTime()-Date.now())/1000;
  if(!Number.isFinite(seconds)) return "Unknown date";
  const formatter=new Intl.RelativeTimeFormat(undefined,{numeric:"auto"});
  const units:[Intl.RelativeTimeFormatUnit,number][]=[["year",31536000],["month",2592000],["week",604800],["day",86400],["hour",3600],["minute",60]];
  const unit=units.find(([,length])=>Math.abs(seconds)>=length);
  return unit?formatter.format(Math.round(seconds/unit[1]),unit[0]):formatter.format(Math.round(seconds),"second");
}

export default function HistoryPage({onSelectRun, onSelectWebsiteTest}:{onSelectRun:(id:number)=>void; onSelectWebsiteTest:(r:WebsiteTestResult)=>void}) {
  const [runs,setRuns]=useState<any[]>([]);
  const [web,setWeb]=useState<any[]>([]);
  const [err,setErr]=useState("");
  const [loading,setLoading]=useState(true);
  const [query,setQuery]=useState("");
  const [refreshKey,setRefreshKey]=useState(0);
  const {notify}=useToast();
  useEffect(()=>{
    let active=true;
    Promise.allSettled([historyApi.runs(),websiteTestApi.list()]).then(([runResult,webResult])=>{
      if(!active) return;
      if(runResult.status==="fulfilled") setRuns(runResult.value);
      else setErr(runResult.reason?.message||"Unable to load simulation history.");
      if(webResult.status==="fulfilled") setWeb(webResult.value);
      else setErr((previous)=>previous?`${previous} Website reports could not be loaded.`:webResult.reason?.message||"Unable to load website reports.");
    }).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[refreshKey]);
  const refreshHistory=()=>{setLoading(true);setErr("");setRefreshKey((key)=>key+1);};
  const filteredWeb=useMemo(()=>web.filter((item)=>`${item.id} ${item.url} ${item.classification} ${item.test_mode}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())),[query,web]);
  const filteredRuns=useMemo(()=>runs.filter((item)=>`${item.id} ${item.experiment_type} ${item.target_node_key}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())),[query,runs]);
  const loadWeb = async (id:number)=>{ try{ const r = await websiteTestApi.get(id); onSelectWebsiteTest(r); }catch(e:any){ const message=e?.response?.data?.detail||e?.message||"Unable to load report.";setErr(message);notify({kind:"error",title:"Could not load report",description:message}); } };
  const download = async (id:number)=>{ try{
    const r = await websiteTestApi.get(id);
    const blob=new Blob([JSON.stringify(r,null,2)],{type:"application/json"});
    const objectUrl=URL.createObjectURL(blob);
    const a=document.createElement("a"); a.href=objectUrl; a.download=`resilience-report-${id}.json`; a.click();
    URL.revokeObjectURL(objectUrl);
    notify({kind:"success",title:"Report downloaded",description:`Report #${id}`});
  }catch(e:any){ const message=e?.response?.data?.detail||e?.message||"Unable to download report.";setErr(message);notify({kind:"error",title:"Report download failed",description:message}); } };
  const copyIdentifier=async(value:string)=>{try{await copyText(value);notify({kind:"success",title:"Identifier copied"});}catch(e:unknown){notify({kind:"error",title:"Copy failed",description:e instanceof Error?e.message:"Clipboard access failed."});}};
  return <div className="space-y-6">
    <div><h1 className="text-2xl font-semibold tracking-tight">History</h1><p className="text-sm text-slate-400 mt-1">Stored website reports and simulation runs.</p></div>
    <div className="history-toolbar"><label className="node-search"><Search size={15}/><input className="input" value={query} onChange={(event)=>setQuery(event.target.value)} placeholder="Search reports and experiments" aria-label="Search history"/><span>{filteredWeb.length+filteredRuns.length} results</span></label><button type="button" className="btn-secondary" onClick={refreshHistory} disabled={loading}>{loading?<LoaderCircle className="animate-spin" size={14}/>:null}Refresh history</button></div>
    {err && <div className="bg-red-500/10 border border-red-500/30 text-red-300 p-3 rounded text-sm" role="alert">{err} <button type="button" className="ml-2 underline" onClick={refreshHistory}>Retry</button></div>}
    <div className="card p-4"><div className="font-medium mb-3">Website Resilience Reports</div>
      <div className="overflow-auto"><table className="w-full text-sm"><thead className="text-slate-400"><tr><th className="text-left py-2">ID</th><th className="text-left">URL</th><th>Score</th><th>Class</th><th>Mode</th><th>Date</th><th></th></tr></thead>
      <tbody>{filteredWeb.map(r=><tr key={r.id} className="table-row border-t border-slate-800"><td className="py-2"><span>#{r.id}</span><button type="button" className="icon-button inline-grid ml-1" aria-label={`Copy report ID ${r.id}`} onClick={()=>void copyIdentifier(String(r.id))}><Copy size={12}/></button></td><td className="max-w-[280px] truncate">{r.url}</td><td className="text-center">{r.overall_score}</td><td className="text-center">{r.classification}</td><td className="text-center">{r.test_mode}</td><td className="text-center text-slate-400"><time dateTime={r.created_at} title={new Date(r.created_at).toLocaleString()}>{relativeTime(r.created_at)}</time></td><td className="text-right space-x-2"><button className="btn-secondary" onClick={()=>loadWeb(r.id)}>View</button><button className="btn-secondary" onClick={()=>download(r.id)}>Download</button></td></tr>)}
      {!loading&&filteredWeb.length===0 && <tr><td colSpan={7} className="py-6 text-center text-slate-500">{query?"No website reports match this search.":"No website tests have been stored yet."}</td></tr>}
      {loading&&<tr><td colSpan={7} className="py-6 text-center text-slate-500">Loading website reports…</td></tr>}</tbody></table></div>
    </div>
    <div className="card p-4"><div className="font-medium mb-3">Chaos Simulation History</div>
      <table className="w-full text-sm"><thead className="text-slate-400"><tr><th className="text-left py-2">Run</th><th className="text-left">Experiment</th><th>Target</th><th>Score</th><th>Date</th><th></th></tr></thead>
      <tbody>{filteredRuns.map(r=><tr key={r.id} className="table-row border-t border-slate-800"><td className="py-2"><span>#{r.id}</span><button type="button" className="icon-button inline-grid ml-1" aria-label={`Copy run ID ${r.id}`} onClick={()=>void copyIdentifier(String(r.id))}><Copy size={12}/></button></td><td>{r.experiment_type}</td><td className="text-center">{r.target_node_key}</td><td className="text-center">{r.resilience_score}</td><td className="text-center text-slate-400"><time dateTime={r.created_at} title={new Date(r.created_at).toLocaleString()}>{relativeTime(r.created_at)}</time></td><td className="text-right"><button className="btn-secondary" onClick={()=>onSelectRun(r.id)}>Load</button></td></tr>)}
      {!loading&&filteredRuns.length===0 && <tr><td colSpan={6} className="py-6 text-center text-slate-500">{query?"No experiments match this search.":"No simulation runs have been stored yet."}</td></tr>}
      {loading&&<tr><td colSpan={6} className="py-6 text-center text-slate-500">Loading simulation history…</td></tr>}</tbody></table>
    </div>
  </div>;
}
