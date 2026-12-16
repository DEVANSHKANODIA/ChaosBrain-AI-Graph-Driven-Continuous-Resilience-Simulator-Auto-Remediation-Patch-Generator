import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Copy, Redo2, Search, Undo2 } from "lucide-react";
import InfraGraph from "../components/graph/InfraGraph";
import { graphApi } from "../api/graph";
import { copyText } from "../utils/clipboard";
import { useToast } from "../components/common/useToast";
import type { GraphEdge, GraphNode, Infrastructure, SimulationResult, WebsiteTestResult } from "../types";

export default function InfrastructurePage({infra, setInfra, sim, websiteTest, discovery, selectedUrl, onDiscover, graphLoading}:{infra:Infrastructure|null; setInfra:(i:Infrastructure)=>void; sim:SimulationResult|null; websiteTest:WebsiteTestResult|null; discovery:any; selectedUrl:string; onDiscover:(url:string)=>Promise<void>; graphLoading:boolean}) {
  const [url, setUrl] = useState(selectedUrl || websiteTest?.url || "https://example.com");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [selectedNode, setSelectedNode] = useState<GraphNode|null>(null);
  const savedGraph = useRef<Infrastructure|null>(null);
  const [undoStack, setUndoStack] = useState<Infrastructure[]>([]);
  const [redoStack, setRedoStack] = useState<Infrastructure[]>([]);
  const [nodeSearch, setNodeSearch] = useState("");
  const [lastSavedAt, setLastSavedAt] = useState<Date|null>(null);
  const { notify } = useToast();
  useEffect(()=>{ if(selectedUrl) setUrl(selectedUrl); },[selectedUrl]);
  const dInfra = useMemo(()=>discovery?.nodes ? {id:0,name:`Discovered: ${discovery.url}`,description:discovery.summary||"",nodes:discovery.nodes,edges:discovery.edges} : null,[discovery]);
  const shown = dInfra || infra;
  const editableGraph = !!infra && !dInfra;
  const normalizedSearch = nodeSearch.trim().toLocaleLowerCase();
  const matchingNodes:GraphNode[] = (shown?.nodes||[]).filter((node:GraphNode)=>
    !normalizedSearch || `${node.name} ${node.type} ${node.node_key}`.toLocaleLowerCase().includes(normalizedSearch),
  );
  const relatedEdges = selectedNode && shown
    ? shown.edges.filter((edge:GraphEdge)=>edge.source_key===selectedNode.node_key||edge.target_key===selectedNode.node_key)
    : [];
  const save = useCallback(async () => {
    if (!infra || !dirty) return;
    setSaving(true);
    setErr("");
    try {
      const saved = await graphApi.update(infra.id, {
        name: infra.name,
        description: infra.description,
        nodes: infra.nodes,
        edges: infra.edges,
      });
      setInfra(saved);
      savedGraph.current=saved;
      setDirty(false);
      setUndoStack([]);
      setRedoStack([]);
      setLastSavedAt(new Date());
      notify({kind:"success",title:"Graph saved",description:`${saved.nodes.length} nodes and ${saved.edges.length} dependencies saved.`});
    } catch (e: any) {
      const message=e?.response?.data?.detail || e?.message || "Unable to save infrastructure graph.";
      setErr(message);
      notify({kind:"error",title:"Graph save failed",description:message});
    } finally {
      setSaving(false);
    }
  },[dirty,infra,notify,setInfra]);
  const updateGraph = (nodes:GraphNode[], edges:GraphEdge[]) => {
    if (!infra) return;
    if(savedGraph.current?.id!==infra.id) savedGraph.current=infra;
    setUndoStack((history)=>[...history,infra].slice(-40));
    setRedoStack([]);
    setInfra({...infra,nodes,edges});
    setDirty(true);
  };
  const undo = useCallback(()=>{
    const previous=undoStack[undoStack.length-1];
    if(!infra||!previous) return;
    setUndoStack((history)=>history.slice(0,-1));
    setRedoStack((history)=>[...history,infra].slice(-40));
    setInfra(previous);
    setDirty(true);
  },[infra,setInfra,undoStack]);
  const redo = useCallback(()=>{
    const next=redoStack[redoStack.length-1];
    if(!infra||!next) return;
    setRedoStack((history)=>history.slice(0,-1));
    setUndoStack((history)=>[...history,infra].slice(-40));
    setInfra(next);
    setDirty(true);
  },[infra,redoStack,setInfra]);
  const discard = () => {
    if(!savedGraph.current||!dirty) return;
    if(!window.confirm("Discard all unsaved infrastructure graph changes?")) return;
    setInfra(savedGraph.current);
    setDirty(false);
    setUndoStack([]);
    setRedoStack([]);
    notify({kind:"info",title:"Changes discarded",description:"The saved graph has been restored."});
  };
  const copyNodeId = async (nodeId:string) => {
    try {
      await copyText(nodeId);
      notify({kind:"success",title:"Node ID copied",description:nodeId});
    } catch(e:unknown) {
      notify({kind:"error",title:"Copy failed",description:e instanceof Error?e.message:"Clipboard access failed."});
    }
  };
  useEffect(()=>{
    if(!dirty) return;
    const protectUnload=(event:BeforeUnloadEvent)=>{
      event.preventDefault();
      event.returnValue="";
    };
    window.addEventListener("beforeunload",protectUnload);
    return ()=>window.removeEventListener("beforeunload",protectUnload);
  },[dirty]);
  useEffect(()=>{
    const handleGraphShortcut=(event:KeyboardEvent)=>{
      const target=event.target;
      const isTyping=target instanceof HTMLElement&&(target.isContentEditable||!!target.closest("input, textarea, select, [contenteditable='true']"));
      if(isTyping||!(event.ctrlKey||event.metaKey)) return;
      if(event.key.toLowerCase()==="s") { event.preventDefault(); void save(); }
      if(event.key.toLowerCase()==="z") {
        event.preventDefault();
        if(event.shiftKey) redo(); else undo();
      }
    };
    window.addEventListener("keydown",handleGraphShortcut);
    return ()=>window.removeEventListener("keydown",handleGraphShortcut);
  },[redo,save,undo]);
  const run = async () => { if(!url.trim()) return; setLoading(true); setErr(""); try{ await onDiscover(url.trim()); } catch(e:any){ const message=e?.response?.data?.detail||e?.message||"Discovery failed";setErr(message);notify({kind:"error",title:"Discovery failed",description:message}); } finally{ setLoading(false); } };
  return <div className="space-y-4">
    <div className="flex justify-between items-center gap-4 flex-wrap"><div><h1 className="text-2xl font-semibold tracking-tight">ChaosBrain Infrastructure Map</h1><p className="text-sm text-slate-400 mt-1">Explore dependencies, health, and discovered components.</p></div><div className="flex gap-2 flex-wrap"><input aria-label="Website URL for infrastructure discovery" className="input w-80 max-w-full" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://example.com"/><button className="btn" onClick={run} disabled={loading}>{loading?"Discovering...":"Discover / Refresh"}</button></div></div>
    {err && <div className="text-red-300 text-sm bg-red-500/10 border border-red-500/30 p-3 rounded">{err}</div>}
    <div className="grid lg:grid-cols-[minmax(0,1fr)_300px] gap-4">
      <div className="space-y-3">
        {editableGraph && <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs">
            <span className={dirty?"text-amber-300":"text-slate-400"}>{dirty ? "Unsaved changes" : "All changes saved"}</span>
            {!dirty&&lastSavedAt&&<span className="text-slate-600">· Saved {lastSavedAt.toLocaleTimeString()}</span>}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="btn-secondary flex items-center gap-1" title="Undo (Ctrl/Cmd+Z)" onClick={undo} disabled={!undoStack.length}><Undo2 size={14}/>Undo</button>
            <button type="button" className="btn-secondary flex items-center gap-1" title="Redo (Ctrl/Cmd+Shift+Z)" onClick={redo} disabled={!redoStack.length}><Redo2 size={14}/>Redo</button>
            {dirty&&<button type="button" className="btn-secondary" onClick={discard}>Discard</button>}
            <button type="button" className="btn" onClick={()=>void save()} disabled={!dirty||saving}>{saving?"Saving…":"Save graph"}</button>
          </div>
        </div>}
        {editableGraph&&<label className="node-search"><Search size={15}/><input className="input" value={nodeSearch} onChange={(event)=>setNodeSearch(event.target.value)} placeholder="Search nodes by name, type, or ID" aria-label="Search infrastructure nodes"/><span>{matchingNodes.length} / {shown?.nodes.length??0}</span></label>}
        {shown ? <InfraGraph infra={shown} simulation={sim} onChange={editableGraph?updateGraph:()=>{}} onSelect={setSelectedNode} selectedNodeId={selectedNode?.node_key??null} searchTerm={nodeSearch} editable={editableGraph}/> : graphLoading ? <div className="card h-[520px] p-5"><div className="skeleton h-full"/></div> : <div className="card p-8 text-slate-400">No saved graph is available. Start the backend or discover a website to view its topology.</div>}
      </div>
      <div className="card p-4 space-y-3 text-sm">
        <div className="font-medium">{selectedNode ? "Node Inspector" : "Topology Details"}</div>
        {selectedNode && <div className="space-y-3">
          <div><div className="flex items-start justify-between gap-2"><div className="text-lg font-medium text-slate-100">{selectedNode.name}</div><button type="button" className="icon-button" aria-label="Copy node ID" title="Copy node ID" onClick={()=>void copyNodeId(selectedNode.node_key)}><Copy size={14}/></button></div><div className="font-mono text-[10px] text-slate-500 break-all">{selectedNode.node_key}</div></div>
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-panel2 rounded p-2"><div className="label">Type</div><div>{selectedNode.type}</div></div>
            <div className="bg-panel2 rounded p-2"><div className="label">Health</div><div className="capitalize">{sim?.node_statuses?.[selectedNode.node_key]||selectedNode.status}</div></div>
            <div className="bg-panel2 rounded p-2"><div className="label">Criticality</div><div>{selectedNode.criticality}</div></div>
            <div className="bg-panel2 rounded p-2"><div className="label">Dependencies</div><div>{relatedEdges.length}</div></div>
          </div>
          {relatedEdges.length>0 && <div><div className="label">Connected components</div><div className="space-y-1">{relatedEdges.map((edge:GraphEdge)=>{
            const neighborKey=edge.source_key===selectedNode.node_key?edge.target_key:edge.source_key;
            const neighbor=shown?.nodes.find((node:GraphNode)=>node.node_key===neighborKey);
            return <div key={edge.edge_key} className="rounded border border-slate-800 bg-panel2 px-2 py-1 text-xs">{edge.source_key===selectedNode.node_key?"OUT":"IN"} · {neighbor?.name||neighborKey}</div>;
          })}</div></div>}
          {Object.keys(selectedNode.metadata||{}).length>0 && <div><div className="label">Available metadata</div><div className="space-y-1">{Object.entries(selectedNode.metadata).slice(0,6).map(([key,value])=><div key={key} className="flex justify-between gap-2 border-b border-slate-800 py-1 text-xs"><span className="text-slate-500">{key.replaceAll("_"," ")}</span><span className="text-right text-slate-300 break-all">{typeof value==="object"?JSON.stringify(value):String(value)}</span></div>)}</div></div>}
        </div>}
        {!selectedNode && <>
        <div className="text-slate-400">Selected URL: <span className="text-slate-200 break-all">{selectedUrl || "none"}</span></div>
        <div className="text-slate-400">Source: <span className="text-slate-200">{dInfra ? "Live discovery/test data" : infra ? "Saved infrastructure graph" : "Unavailable"}</span></div>
        <div className="text-slate-400">Nodes: <span className="text-slate-200">{shown?.nodes.length ?? 0}</span></div>
        <div className="text-slate-400">Edges: <span className="text-slate-200">{shown?.edges.length ?? 0}</span></div>
        {discovery?.partial && <div className="text-amber-300">Partial discovery: some checks failed; showing verified/inferred components only.</div>}
        <div className="border-t border-slate-800 pt-2"><div className="label mb-1">Components</div><div className="max-h-72 overflow-auto space-y-2">{matchingNodes.map((n:GraphNode)=><button type="button" key={n.node_key} onClick={()=>setSelectedNode(n)} className="w-full bg-panel2 p-2 rounded border border-slate-800 text-left hover:border-slate-600"><div className="font-medium">{n.name}</div><div className="text-xs text-slate-400">{n.type} • {sim?.node_statuses?.[n.node_key]||n.status} • {n.metadata?.confidence||"confidence unavailable"}</div></button>)}{shown&&matchingNodes.length===0&&<div className="text-slate-500">{normalizedSearch?"No nodes match this search.":"No infrastructure nodes yet."}</div>}{!shown && <div className="text-slate-500">No data.</div>}</div></div>
        </>}
      </div>
    </div>
  </div>;
}
