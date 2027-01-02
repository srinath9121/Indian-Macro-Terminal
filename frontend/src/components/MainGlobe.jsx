import Globe from "react-globe.gl";
import { useEffect, useMemo, useRef, useState } from "react";
import { INDIA_MARKER_COLOR, SELECTED_LINK_COLOR } from "../research/riskChannels";

const initialView = { lat: 22, lng: 78, altitude: 2.1 };
const idleRotationSpeed = 0.65;
const focusDurationMs = 1000;
const countryName = shape => shape?.properties?.ADMIN ?? shape?.properties?.name ?? shape?.properties?.NAME ?? "";

function markerPoints(connections) {
  if (!connections.length) return [];
  const [india] = connections;
  return [
    { lat: india.endLat, lng: india.endLng, color: INDIA_MARKER_COLOR },
    ...connections.map(connection => ({
      lat: connection.startLat, lng: connection.startLng, color: connection.color,
    })),
  ];
}

export default function MainGlobe({ connections, selectedId, focus, rotationPaused, onSelect, onCountrySelect }) {
  const stage = useRef(null);
  const renderer = useRef(null);
  const [ready, setReady] = useState(false);
  const [cameraMoving, setCameraMoving] = useState(false);
  const [size, setSize] = useState(null);
  const [countries, setCountries] = useState([]);
  const [place, setPlace] = useState(null);
  const [arc, setArc] = useState(null);
  const [reducedMotion, setReducedMotion] = useState(() =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  const markers = useMemo(() => markerPoints(connections), [connections]);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(preference.matches);
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const target = stage.current;
    if (!target) return;
    const measure = () => {
      if (target.clientWidth && target.clientHeight) {
        setSize({ width: target.clientWidth, height: target.clientHeight });
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/countries.json", { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error("Country outlines unavailable");
        return response.json();
      })
      .then(data => {
        if (!controller.signal.aborted && Array.isArray(data?.features)) setCountries(data.features);
      })
      .catch(() => {}); // The map remains usable without outlines.
    return () => controller.abort();
  }, []);

  function prepareGlobe() {
    const globe = renderer.current;
    if (!globe) return;
    const controls = globe.controls();
    if (controls) {
      controls.autoRotateSpeed = idleRotationSpeed;
      controls.enableZoom = true;
      controls.enablePan = false;
      controls.enableDamping = true;
      controls.dampingFactor = .08;
    }
    globe.pointOfView(focus || initialView, 0);
    setReady(true);
  }

  useEffect(() => {
    const globe = renderer.current;
    if (!focus || !globe) return;
    const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : focusDurationMs;
    setCameraMoving(duration > 0);
    globe.pointOfView(focus, duration);
    if (!duration) return;
    const timer = window.setTimeout(() => setCameraMoving(false), duration);
    return () => window.clearTimeout(timer);
  }, [focus]);

  useEffect(() => {
    const controls = renderer.current?.controls();
    if (ready && controls) {
      // OrbitControls also suspends auto-rotation while a drag is in progress.
      controls.autoRotate = !(reducedMotion || rotationPaused || selectedId || cameraMoving || place || arc);
    }
  }, [ready, reducedMotion, rotationPaused, selectedId, cameraMoving, place, arc]);

  function clearHover() {
    setPlace(null);
    setArc(null);
  }

  const label = arc?.label || countryName(place);

  return <div className="risk-globe-renderer" ref={stage} onPointerLeave={clearHover}>
    {size && <Globe
      ref={renderer}
      width={size.width}
      height={size.height}
      backgroundColor="rgba(0,0,0,0)"
      globeImageUrl="/assets/earth_2048.jpg"
      bumpImageUrl="/assets/earth_bump.jpg"
      showAtmosphere
      atmosphereColor="#0284c7"
      atmosphereAltitude={0.2}
      animateIn={false}
      rendererConfig={{ antialias: true, powerPreference: "low-power" }}
      onGlobeReady={prepareGlobe}
      polygonsData={countries}
      polygonCapColor={shape => shape === place ? "rgba(74,164,210,.30)" : "rgba(15,23,42,.05)"}
      polygonSideColor={shape => shape === place ? "rgba(255,255,255,.35)" : "rgba(0,0,0,.18)"}
      polygonStrokeColor={shape => shape === place ? "#79CCF2" : "rgba(255,255,255,.28)"}
      polygonAltitude={shape => shape === place ? .035 : .006}
      polygonLabel={() => ""}
      onPolygonHover={setPlace}
      onPolygonClick={shape => {
        const name = countryName(shape);
        if (name) onCountrySelect?.(name);
      }}
      arcsData={connections}
      arcColor={link => link.id === selectedId ? SELECTED_LINK_COLOR : link.color}
      arcDashLength={reducedMotion ? 1 : .4}
      arcDashGap={reducedMotion ? 0 : .2}
      arcDashAnimateTime={reducedMotion ? 0 : 1600}
      arcAltitude={link => link.id === selectedId ? .38 : .28}
      arcStroke={link => link.id === selectedId ? 2.8 : 1.6}
      arcLabel={() => ""}
      onArcClick={connection => onSelect(connection.id)}
      onArcHover={setArc}
      pointsData={reducedMotion ? markers : []}
      pointColor="color"
      pointRadius={.4}
      pointAltitude={.01}
      ringsData={reducedMotion ? [] : markers}
      ringColor="color"
      ringMaxRadius={3.6}
      ringPropagationSpeed={1.8}
      ringRepeatPeriod={1600}
    />}
    {label && <div className="risk-globe-label">
      {arc && <span>{arc.name} · </span>}<strong>{label}</strong>
    </div>}
  </div>;
}
