import { lazy, Suspense, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import ResearchPage from "../components/layout/ResearchPage";
import ErrorBoundary from "../components/ErrorBoundary";
import OilShockReplay from "../components/OilShockReplay";
import OfficialBriefPanel from "../components/OfficialBriefPanel";
import { mapConnection, riskChannels } from "../research/riskChannels";
import "./global-risk.css";

const MainGlobe = lazy(() => import("../components/MainGlobe"));
const connections = riskChannels.map(mapConnection);
const indiaView = { lat: 22, lng: 78, altitude: 2.1 };

export default function GeoMap() {
  const [panel, setPanel] = useState("daily");
  const [selectedId, setSelectedId] = useState(riskChannels[0].id);
  const [focus, setFocus] = useState(null);
  const [focusedChannel, setFocusedChannel] = useState(null);
  const [focusedCountry, setFocusedCountry] = useState("");
  const [rotationPaused, setRotationPaused] = useState(false);
  const [mapVisible, setMapVisible] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(min-width: 850px)").matches
  );
  const selected = riskChannels.find(channel => channel.id === selectedId);
  const visibleConnections = useMemo(() => panel !== "scenarios" ? [] : focusedChannel
    ? connections.filter(connection => connection.id === focusedChannel) : connections, [panel, focusedChannel]);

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

  const mapFigure = (
          <figure className="risk-map" aria-labelledby="risk-map-title">
            <div className="risk-map-tools">
              <h3 id="risk-map-title">{panel === "scenarios" ? "Map of scenarios" : "Globe"}</h3>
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
              {mapVisible ? <ErrorBoundary fallback={<p className="risk-map-message" role="status">Globe unavailable. You can still read the updates.</p>}>
                <Suspense fallback={<p className="risk-map-message" role="status">Loading globe…</p>}>
                  <MainGlobe connections={visibleConnections} selectedId={focusedChannel} focus={focus}
                    rotationPaused={rotationPaused} onSelect={selectChannel} onCountrySelect={setFocusedCountry} />
                </Suspense>
              </ErrorBoundary> : <p className="risk-map-message">Open the globe to explore countries.</p>}
            </div>
            {mapVisible && focusedCountry && <p className="risk-country-focus" role="status">Selected country: <strong>{focusedCountry}</strong></p>}
            <figcaption>{panel === "scenarios" ? "Lines illustrate economic links, not actual routes or incidents." : "Choose a country to explore. No live incident markers."}</figcaption>
          </figure>
  );

  return (
    <ResearchPage className={panel === "daily" ? "risk-room risk-daily-room" : "risk-room"} title="Global Risk" description="Global updates and what they may mean for India.">
      <section className="research-section risk-desk" aria-label="Global Risk research">
        <div className="risk-panel-mode risk-view-tabs" aria-label="Map view">
          {[["daily", "Today & week"], ["scenarios", "Map scenarios"], ["replay", "Historical replay"]].map(([id, label]) =>
            <button type="button" key={id} aria-pressed={panel === id}
              onClick={() => { setPanel(id); resetView(); }}>{label}</button>)}
        </div>
        {panel === "daily" ? <div className="risk-daily-workbench">
          <OfficialBriefPanel period="today" />
          {mapFigure}
          <OfficialBriefPanel period="week" />
        </div> : <div className="risk-workbench">
          <div className="risk-brief">
            <p className="risk-panel-mode">{panel === "scenarios" ? "Illustrative, not a live feed" : "Historical replay"}</p>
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
          {mapFigure}
        </div>}
      </section>
    </ResearchPage>
  );
}
