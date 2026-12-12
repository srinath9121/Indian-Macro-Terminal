export default function ResearchState({ status, dataset, emptyMessage, onRetry }) {
  return (
    <div className="research-state">
      <p role="status">{
        status === "loading" ? `Loading ${dataset}…` :
        status === "error" ? `Could not load ${dataset}.` : emptyMessage
      }</p>
      {status === "error" && <button data-terminal-control="secondary" type="button" onClick={onRetry}>Try again</button>}
    </div>
  );
}
