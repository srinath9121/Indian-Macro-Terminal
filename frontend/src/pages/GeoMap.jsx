import { lazy, Suspense, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import ResearchPage from "../components/layout/ResearchPage";
import ErrorBoundary from "../components/ErrorBoundary";
import OilShockReplay from "../components/OilShockReplay";
import { INDIA_MARKER_COLOR, SELECTED_LINK_COLOR, mapConnection, riskChannels } from "../research/riskChannels";
import "./global-risk.css";

const MainGlobe = lazy(() => import("../components/MainGlobe"));
const connections = riskChannels.map(mapConnection);
const indiaView = { lat: 22, lng: 78, altitude: 2.1 };
const legendGroups = new Map();
for (const { color, name } of riskChannels) {
  legendGroups.set(color, [...(legendGroups.get(color) || []), name]);
}

function MapLegend() {
  return <div className="risk-map-legend" role="group" aria-label="Map colour legend">
    <h4>Map key</h4>
    <ul>
      {[...legendGroups].map(([color, names]) => <li key={color}>
        <span aria-hidden="true" className="risk-key-line" style={{ backgroundColor: color }} />
        <span>{names.join(" / ")}</span>
      </li>)}
      <li><span aria-hidden="true" className="risk-key-dot" style={{ backgroundColor: INDIA_MARKER_COLOR }} /><span>India</span></li>
      <li><span aria-hidden="true" className="risk-key-line" style={{ backgroundColor: SELECTED_LINK_COLOR }} /><span>Selected link</span></li>
    </ul>
    <p>Link types, not risk levels.</p>
  </div>;
}

export default function GeoMap() {
  const [panel, setPanel] = useState("replay");
  const [selectedId, setSelectedId] = useState(riskChannels[0].id);
  const [focus, setFocus] = useState(null);
  const [focusedChannel, setFocusedChannel] = useState(null);
  const [focusedCountry, setFocusedCountry] = useState("");
  const [rotationPaused, setRotationPaused] = useState(false);
  const [mapVisible, setMapVisible] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(min-width: 850px)").matches
  );
  const selected = riskChannels.find(channel => channel.id === selectedId);
  const visibleConnections = useMemo(() => focusedChannel
    ? connections.filter(connection => connection.id === focusedChannel) : connections, [focusedChannel]);

  function resetView() {
    setFocusedChannel(null);
    setFocusedCountry("");
    setFocus({ ...indiaView });
  }

  function selectChannel(id, source) {
    const match = riskChannels.find(channel => channel.id === id);
    if (!match) return;
    setPanel("scenarios");
    setSelectedId(id);
    setFocusedCountry("");
    if (focusedChannel === id) {
      resetView();
      return;
    }
    setFocusedChannel(id);
    setFocus({ ...match.view });

    if (mapVisible && source && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const fx = window.SakugaFX;
      if (fx) {
        fx.syncPalette?.();
        const { x, y } = fx.at(source);
        fx.slash(x, y, { len: 32, thick: 3, life: .22, col: match.color });
      }
    }
  }

  return (
    <ResearchPage className="risk-room" title="Global Risk" description="Replay a global event and check what changed for India.">
      <section className="research-section risk-desk" aria-label="Global Risk research">
        <div className="risk-workbench">
          <div className="risk-brief">
            <div className="risk-panel-mode">
              <span>{panel === "replay" ? "Historical replay" : "Illustrative, not a live feed"}</span>
              <button type="button" aria-controls="risk-panel-content"
                onClick={() => setPanel(value => value === "replay" ? "scenarios" : "replay")}>
                {panel === "replay" ? "Explore map scenarios" : "Back to replay"}
              </button>
            </div>
            <div id="risk-panel-content">
              {panel === "replay" ? <OilShockReplay /> : <>
                <ul className="risk-channel-list" aria-label="Choose a research scenario">
                  {riskChannels.map(channel => (
                    <li key={channel.id}>
                      <button data-terminal-control="data" type="button" aria-controls="risk-channel-detail" aria-pressed={selectedId === channel.id}
                        onClick={event => selectChannel(channel.id, event.currentTarget)}>
                        <strong>{channel.name}</strong><span>{channel.region}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <article id="risk-channel-detail" className="risk-channel-detail" aria-live="polite">
                  <h3>{selected.question}</h3>
                  <p>{selected.compare}</p>
                  <p className="research-source"><Link to={selected.desk}>{selected.link}</Link></p>
                </article>
              </>}
            </div>
          </div>
          <figure className="risk-map" aria-labelledby="risk-map-title">
            <div className="risk-map-tools">
              <h3 id="risk-map-title">Map of scenarios</h3>
              <div>
                {mapVisible && <>
                  <button data-terminal-control="secondary" type="button" className="risk-rotation-toggle" aria-controls="risk-map-stage"
                    onClick={() => setRotationPaused(value => !value)}>
                    {rotationPaused ? "Resume rotation" : "Pause rotation"}
                  </button>
                  <button data-terminal-control="secondary" type="button" onClick={resetView}>Reset view</button>
                </>}
                <button data-terminal-control="secondary" type="button" aria-controls="risk-map-stage" aria-expanded={mapVisible}
                  onClick={() => setMapVisible(value => !value)}>{mapVisible ? "Hide globe" : "Show globe"}</button>
              </div>
            </div>
            <div className={mapVisible ? "risk-map-stage" : "risk-map-stage is-collapsed"} id="risk-map-stage">
              {mapVisible ? <ErrorBoundary fallback={<p className="risk-map-message" role="status">The 3D globe is unavailable. The replay and scenarios are still available.</p>}>
                <Suspense fallback={<p className="risk-map-message" role="status">Loading globe…</p>}>
                  <MainGlobe connections={visibleConnections} selectedId={focusedChannel} focus={focus}
                    rotationPaused={rotationPaused} onSelect={selectChannel} onCountrySelect={setFocusedCountry} />
                </Suspense>
              </ErrorBoundary> : <p className="risk-map-message">The map is optional. You can read the replay and scenarios without opening it.</p>}
            </div>
            {mapVisible && focusedCountry && <p className="risk-country-focus" role="status">Selected country: <strong>{focusedCountry}</strong></p>}
            {mapVisible && <MapLegend />}
            <figcaption>Lines show illustrative research connections. They do not show actual routes, incidents, or risk levels.</figcaption>
          </figure>
        </div>
      </section>
    </ResearchPage>
  );
}
