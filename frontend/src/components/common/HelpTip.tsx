import { CircleHelp } from "lucide-react";

export default function HelpTip({ label, explanation }: { label: string; explanation: string }) {
  return (
    <button
      type="button"
      className="help-tip"
      title={explanation}
      aria-label={`${label}: ${explanation}`}
    >
      <CircleHelp size={13} aria-hidden="true" />
    </button>
  );
}
