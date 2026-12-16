import { useCallback, useEffect, useMemo, useState } from "react";
import {
  addEdge,
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
} from "@xyflow/react";
import type { Connection, Edge, Node, ReactFlowInstance } from "@xyflow/react";
import type { MouseEvent } from "react";
import { Maximize, Plus, Trash2 } from "lucide-react";
import "@xyflow/react/dist/style.css";
import StatusNode from "./StatusNode";
import type { Infrastructure, GraphNode, GraphEdge, SimulationResult } from "../../types";

const nodeTypes = { status: StatusNode };

function toFlow(infra: Infrastructure, sim?: SimulationResult | null, searchTerm = ""): { nodes: Node[]; edges: Edge[] } {
  const statuses = sim?.node_statuses || {};
  const search = searchTerm.trim().toLocaleLowerCase();
  return {
    nodes: infra.nodes.map((n) => ({
      id: n.node_key,
      type: "status",
      className: search ? (n.name.toLocaleLowerCase().includes(search) ? "node-search-match" : "node-search-dim") : undefined,
      position: { x: n.x, y: n.y },
      data: { label: n.name, status: statuses[n.node_key] || n.status, nodeType: n.type, raw: n },
    })),
    edges: infra.edges.map((e) => ({
      id: e.edge_key,
      source: e.source_key,
      target: e.target_key,
      label: e.dependency_type,
      markerEnd: { type: MarkerType.ArrowClosed },
      animated: !!sim && (
        statuses[e.source_key] === "failed" ||
        statuses[e.target_key] === "warning" ||
        statuses[e.target_key] === "failed"
      ),
      style: { stroke: e.critical ? "#8b704b" : "#59636a" },
    })),
  };
}

export default function InfraGraph({
  infra,
  simulation,
  onChange,
  onSelect,
  searchTerm = "",
  selectedNodeId,
  editable = true,
}: {
  infra: Infrastructure;
  simulation?: SimulationResult | null;
  onChange: (nodes: GraphNode[], edges: GraphEdge[]) => void;
  onSelect?: (node: GraphNode | null) => void;
  searchTerm?: string;
  selectedNodeId?: string | null;
  editable?: boolean;
}) {
  const init = useMemo(() => toFlow(infra, simulation), [infra.id]); // eslint-disable-line
  const [nodes, setNodes, onNodesChange] = useNodesState(init.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(init.edges);
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [flowInstance, setFlowInstance] = useState<ReactFlowInstance | null>(null);

  useEffect(() => {
    const flow = toFlow(infra, simulation, searchTerm);
    setNodes(flow.nodes);
    setEdges(flow.edges);
  }, [infra, searchTerm, simulation, setNodes, setEdges]);

  const serialize = useCallback((flowNodes: Node[], flowEdges: Edge[]) => {
    const graphNodes: GraphNode[] = flowNodes.map((node) => {
      const raw = node.data.raw as GraphNode;
      return {
        ...raw,
        x: node.position.x,
        y: node.position.y,
        name: String(node.data.label ?? raw.name),
        type: String(node.data.nodeType ?? raw.type),
      };
    });
    const previousEdges = new Map(infra.edges.map((edge) => [edge.edge_key, edge]));
    const graphEdges: GraphEdge[] = flowEdges.map((edge) => ({
      ...(previousEdges.get(edge.id) ?? {}),
      edge_key: edge.id,
      source_key: edge.source,
      target_key: edge.target,
      dependency_type: String(edge.label ?? previousEdges.get(edge.id)?.dependency_type ?? "sync"),
      critical: previousEdges.get(edge.id)?.critical ?? true,
    }));
    onChange(graphNodes, graphEdges);
  }, [infra.edges, onChange]);

  const connect = useCallback((connection: Connection) => {
    if (!editable) return;
    const nextEdges = addEdge({
      ...connection,
      id: `edge-${Date.now()}`,
      label: "sync",
      markerEnd: { type: MarkerType.ArrowClosed },
      style: { stroke: "#8b704b" },
    }, edges);
    setEdges(nextEdges);
    serialize(nodes, nextEdges);
  }, [edges, editable, nodes, serialize, setEdges]);

  const addServiceNode = useCallback(() => {
    const id = `service-${Date.now()}`;
    const offset = nodes.length * 22;
    const raw: GraphNode = {
      node_key: id,
      name: `Service ${nodes.length + 1}`,
      type: "service",
      status: "healthy",
      criticality: 1,
      x: 120 + offset,
      y: 120 + offset,
      metadata: {},
    };
    const nextNodes = [...nodes, {
      id,
      type: "status",
      position: { x: raw.x, y: raw.y },
      data: { label: raw.name, status: raw.status, nodeType: raw.type, raw },
    } as Node];
    setNodes(nextNodes);
    serialize(nextNodes, edges);
  }, [edges, nodes, serialize, setNodes]);

  const handleNodeDragStop = useCallback((_event: unknown, _node: Node, flowNodes: Node[]) => {
    if (editable) serialize(flowNodes, edges);
  }, [edges, editable, serialize]);

  const handleNodeClick = useCallback((_event: MouseEvent, node: Node) => {
    setSelected(node.id);
    setSelectedEdgeId(null);
    onSelect?.((node.data.raw as GraphNode) ?? null);
  }, [onSelect]);

  const handleEdgeClick = useCallback((_event: MouseEvent, edge: Edge) => {
    setSelected(null);
    setSelectedEdgeId(edge.id);
    onSelect?.(null);
  }, [onSelect]);

  const deleteSelection = async () => {
    const node = nodes.find((item) => item.id === selected);
    const edge = edges.find((item) => item.id === selectedEdgeId);
    if (!node && !edge) return;
    const target = node ? `node "${String(node.data.label)}"` : `dependency "${edge?.source} → ${edge?.target}"`;
    if (!window.confirm(`Delete ${target} from this graph? This change will remain unsaved until you save the graph.`)) return;
    if (!flowInstance) return;
    await flowInstance.deleteElements({ nodes: node ? [node] : [], edges: edge ? [edge] : [] });
    setSelected(null);
    setSelectedEdgeId(null);
    onSelect?.(null);
  };

  const handleDelete = useCallback(({ nodes: deletedNodes, edges: deletedEdges }: { nodes: Node[]; edges: Edge[] }) => {
    if (!editable) return;
    const deletedNodeIds = new Set(deletedNodes.map((node) => node.id));
    const deletedEdgeIds = new Set(deletedEdges.map((edge) => edge.id));
    const nextNodes = nodes.filter((node) => !deletedNodeIds.has(node.id));
    const nextEdges = edges.filter((edge) =>
      !deletedEdgeIds.has(edge.id) && !deletedNodeIds.has(edge.source) && !deletedNodeIds.has(edge.target),
    );
    serialize(nextNodes, nextEdges);
    if (selected && deletedNodeIds.has(selected)) {
      setSelected(null);
      onSelect?.(null);
    }
  }, [editable, edges, nodes, onSelect, selected, serialize]);

  const selectedNode = nodes.find((node) => node.id === (selectedNodeId === undefined ? selected : selectedNodeId));

  return (
    <div className="card relative h-[520px] overflow-hidden">
      {editable && (
        <div className="absolute left-3 top-3 z-10 flex items-center gap-2">
          <button type="button" className="btn-secondary flex items-center gap-1.5" onClick={addServiceNode}>
            <Plus size={14} /> Add service
          </button>
          {(selected || selectedEdgeId) && (
            <button type="button" className="btn-secondary flex items-center gap-1.5" onClick={() => void deleteSelection()}>
              <Trash2 size={13} /> Delete selected
            </button>
          )}
          <span className="rounded border border-[#343b41] bg-[#111518]/90 px-2 py-1 text-[10px] text-slate-400">
            Drag to arrange · Connect handles to add dependencies
          </span>
        </div>
      )}
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onDelete={handleDelete}
        onInit={(instance) => setFlowInstance(instance)}
        onConnect={connect}
        onNodeDragStop={handleNodeDragStop}
        onNodeClick={handleNodeClick}
        onEdgeClick={handleEdgeClick}
        nodeTypes={nodeTypes}
        nodesConnectable={editable}
        nodesDraggable={editable}
        deleteKeyCode={null}
        fitView
      >
        <Background gap={20} size={1} />
        <MiniMap
          nodeColor={(node) => {
            const status = String(node.data.status ?? "unknown");
            return status === "healthy" ? "#69a985" : status === "warning" ? "#d6a04d" : status === "failed" ? "#c96c68" : "#7299c5";
          }}
        />
        <Controls />
      </ReactFlow>
      <button
        type="button"
        className="graph-fit-button"
        onClick={() => void flowInstance?.fitView({ padding: 0.18, duration: 300 })}
        aria-label="Fit graph to view"
        title="Fit graph to view"
      >
        <Maximize size={14} /> Fit
      </button>
      {selectedNode && (
        <div className="absolute bottom-3 left-3 z-10 max-w-[calc(100%-24px)] rounded border border-[#343b41] bg-[#111518]/95 px-3 py-2 text-xs">
          <span className="text-slate-400">SELECTED / </span>
          <span className="text-slate-100">{String(selectedNode.data.label)}</span>
          <span className="ml-2 font-mono text-slate-500">{selectedNode.id}</span>
        </div>
      )}
    </div>
  );
}
