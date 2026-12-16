import { Handle, Position } from "@xyflow/react";
import type { NodeProps } from "@xyflow/react";

const statusClass: Record<string, string> = {
  healthy: "node-healthy",
  warning: "node-warning",
  failed: "node-failed",
  recovering: "node-recovering",
};

const statusLabel: Record<string, string> = {
  healthy: "HEALTHY",
  warning: "WARNING",
  failed: "FAILED",
  recovering: "RECOVERING",
};

export default function StatusNode({ data, selected }: NodeProps) {
  const status = String(data.status || "unknown");
  return (
    <div className={`infra-node ${statusClass[status] ?? "node-unknown"}${selected ? " infra-node-selected" : ""}`}>
      <Handle type="target" position={Position.Left} />
      <div className="infra-node-heading">
        <span className="infra-node-name">{String(data.label ?? "Unnamed node")}</span>
        <span className="infra-node-indicator" />
      </div>
      <div className="infra-node-meta">{String(data.nodeType ?? "component")}</div>
      <div className="infra-node-status">{statusLabel[status] ?? status.toUpperCase()}</div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
