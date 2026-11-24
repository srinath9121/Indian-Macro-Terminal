import Globe from 'react-globe.gl';
import { useRef, useEffect, useState } from 'react';

// ────── DEFAULT RISK SCORES FOR ALL COUNTRIES ──────
const DEFAULT_COUNTRY_RISKS = {
  // CRITICAL ≥80
  'RU': 88, 'UA': 92, 'SY': 90, 'YE': 85, 'AF': 87, 'MM': 82, 'SO': 84, 'LY': 81, 'SD': 83, 'SS': 86, 'IQ': 80, 'KP': 89, 'PS': 85,
  // HIGH ≥60
  'IR': 75, 'PK': 68, 'CN': 72, 'IL': 70, 'LB': 73, 'ML': 65, 'BF': 63, 'NE': 62, 'TD': 61, 'CF': 66, 'CD': 67, 'ET': 64, 'ER': 60, 'HT': 69, 'VE': 62, 'NG': 61, 'MZ': 60,
  // MEDIUM ≥35
  'IN': 45, 'TR': 52, 'SA': 48, 'EG': 44, 'TH': 38, 'PH': 40, 'CO': 42, 'MX': 43, 'BR': 39, 'ZA': 37, 'KE': 41, 'TZ': 36, 'ID': 38, 'MY': 35, 'US': 42, 'GB': 36, 'FR': 37, 'DE': 35, 'IT': 36, 'ES': 35, 'PL': 40, 'RO': 38, 'HU': 39, 'RS': 45, 'BA': 42, 'XK': 48, 'GE': 50, 'AZ': 47, 'AM': 52, 'BY': 55, 'MD': 46, 'TN': 40, 'DZ': 42, 'MA': 36, 'JO': 38, 'KW': 37, 'BH': 36, 'QA': 35, 'AE': 35, 'OM': 35, 'TW': 55, 'KR': 40, 'JP': 36, 'VN': 37, 'LA': 36, 'KH': 37, 'BD': 42, 'LK': 40, 'NP': 38, 'UZ': 37, 'KG': 38, 'TJ': 39, 'TM': 36, 'KZ': 37, 'MN': 35, 'UG': 40, 'RW': 38, 'BI': 42, 'AO': 37, 'ZW': 43, 'PE': 39, 'BO': 38, 'EC': 40, 'GT': 39, 'HN': 38, 'SV': 37, 'NI': 41, 'CU': 48, 'DO': 36, 'JM': 35,
  // LOW <35
  'CA': 18, 'AU': 15, 'NZ': 12, 'NO': 10, 'SE': 11, 'FI': 14, 'DK': 12, 'IS': 8, 'IE': 13, 'CH': 10, 'AT': 14, 'BE': 16, 'NL': 15, 'LU': 10, 'PT': 14, 'GR': 20, 'CZ': 17, 'SK': 18, 'SI': 15, 'HR': 19, 'EE': 22, 'LV': 23, 'LT': 24, 'BG': 22, 'CY': 25, 'MT': 12, 'SG': 10, 'BN': 12, 'FJ': 10, 'PG': 25, 'CL': 20, 'UY': 14, 'CR': 12, 'PA': 16, 'TT': 18, 'BW': 15, 'NA': 14, 'MU': 12, 'SC': 10, 'MW': 28, 'MG': 30, 'SN': 25, 'GH': 22, 'CI': 28, 'CM': 32, 'GA': 20, 'CG': 28, 'GN': 30, 'SL': 32, 'LR': 33, 'TG': 29, 'BJ': 27, 'GM': 24, 'GW': 30, 'CV': 12, 'BT': 10, 'MV': 15, 'AR': 30, 'PY': 25,
};

const getCountryScore = (polygon, liveScores) => {
  const props = polygon.properties || {};
  const iso2 = props.ISO_A2 || '';
  const iso3 = props.ADM0_A3 || props.ISO_A3 || '';
  return liveScores[iso2] || liveScores[iso3]
    || DEFAULT_COUNTRY_RISKS[iso2] || DEFAULT_COUNTRY_RISKS[iso3]
    || 25;
};

const getRiskColor = (score) => {
  if (score >= 80) return 'rgba(239,68,68,0.85)';
  if (score >= 60) return 'rgba(255,140,0,0.80)';
  if (score >= 35) return 'rgba(59,130,246,0.75)';
  return 'rgba(34,197,94,0.70)';
};

const isMobile = () => (typeof navigator !== 'undefined') && navigator.maxTouchPoints > 0;

const MainGlobe = ({
  gtiValue = 50,
  countryScores = {},
  arcsData = [],
  ringsData = [],
  onCountryClick,
  onArcClick,
  onArcHover,
  selectedArcId = null,
  focusCoords = null,
  bottomOffset = 20,
}) => {
  const containerRef = useRef(null);
  const globeEl = useRef();
  const [dimensions, setDimensions] = useState({ width: 700, height: 500 });
  const [countries, setCountries] = useState({ features: [] });
  const [hoverD, setHoverD] = useState(null);
  const [hoverArc, setHoverArc] = useState(null);
  const isHovering = useRef(false);

  // ResizeObserver to adapt smoothly to desktop layout
  useEffect(() => {
    if (!containerRef.current) return;
    const updateDimensions = () => {
      if (containerRef.current) {
        const { clientWidth, clientHeight } = containerRef.current;
        if (clientWidth > 0 && clientHeight > 0) {
          setDimensions({ width: clientWidth, height: clientHeight });
        }
      }
    };
    updateDimensions();
    const observer = new ResizeObserver(updateDimensions);
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // Load countries GeoJSON with automatic CDN fallback
  useEffect(() => {
    const loadGeoJson = async () => {
      try {
        const res = await fetch('/countries.json');
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && !contentType.includes('text/html')) {
          const data = await res.json();
          if (data && data.features && data.features.length > 0) {
            setCountries(data);
            return;
          }
        }
        throw new Error('Local countries.json not valid');
      } catch (err) {
        console.warn('Local countries.json fallback to CDN...', err);
        try {
          const fallbackRes = await fetch('https://raw.githubusercontent.com/datasets/geo-countries/master/data/countries.geojson');
          const fallbackData = await fallbackRes.json();
          setCountries(fallbackData);
        } catch (cdnErr) {
          console.error('All Globe GeoJSON loads failed:', cdnErr);
        }
      }
    };
    loadGeoJson();
  }, []);

  // Camera + auto-rotation setup centered on India
  useEffect(() => {
    if (!globeEl.current) return;
    globeEl.current.pointOfView({ lat: 22, lng: 78, altitude: 2.1 }, 1200);
    const controls = globeEl.current.controls();
    if (controls) {
      controls.autoRotate = false;
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.autoRotateSpeed = 0.35;
    }
  }, []);

  // Smooth camera orientation when an arc or region is focused
  useEffect(() => {
    if (!globeEl.current || !focusCoords) return;
    globeEl.current.pointOfView({
      lat: focusCoords.lat,
      lng: focusCoords.lng,
      altitude: focusCoords.altitude || 1.95,
    }, 1000);
  }, [focusCoords]);

  // Proximity-triggered smooth low-speed motion when cursor comes near
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let isPointerDown = false;

    const handlePointerDown = () => { isPointerDown = true; };
    const handlePointerUp = () => { isPointerDown = false; };

    const handleMouseMove = (e) => {
      if (!globeEl.current) return;
      const controls = globeEl.current.controls();
      if (!controls) return;

      if (isPointerDown || isHovering.current) {
        controls.autoRotate = false;
        return;
      }

      const rect = container.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const deltaX = e.clientX - centerX;
      const deltaY = e.clientY - centerY;
      const dist = Math.hypot(deltaX, deltaY);
      const radius = Math.max(rect.width, rect.height) * 0.6;

      if (dist <= radius) {
        controls.autoRotate = true;
        // Direction follows cursor position (left vs right relative to center)
        const sign = deltaX < 0 ? -1 : 1;
        const normOffset = Math.min(Math.abs(deltaX) / (rect.width / 2), 1);
        // Strictly capped low speed: between 0.15 and 0.38 RPM
        controls.autoRotateSpeed = sign * (0.15 + normOffset * 0.23);
      } else {
        controls.autoRotate = false;
      }
    };

    const handleMouseLeave = () => {
      if (globeEl.current) {
        const controls = globeEl.current.controls();
        if (controls) controls.autoRotate = false;
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handlePointerUp);
    container.addEventListener('mousedown', handlePointerDown);
    container.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handlePointerUp);
      container.removeEventListener('mousedown', handlePointerDown);
      container.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
      }}
    >
      <Globe
        ref={globeEl}
        width={dimensions.width}
        height={dimensions.height}
        backgroundColor="#00000000"
        showAtmosphere={true}
        atmosphereColor="#0284c7"
        atmosphereAltitude={0.2}
        globeImageUrl="/assets/earth_2048.jpg"
        bumpImageUrl="/assets/earth_bump.jpg"
        animateIn={true}
        rendererConfig={{
          antialias: !isMobile(),
          powerPreference: 'high-performance',
          pixelRatio: Math.min(window.devicePixelRatio, 2),
        }}

        // Country polygons
        polygonsData={countries.features}
        polygonAltitude={d => d === hoverD ? 0.06 : 0.006}
        polygonCapColor={d => {
          const score = getCountryScore(d, countryScores);
          const col = getRiskColor(score);
          return d === hoverD ? col.replace(/0\.\d+\)/, '0.70)') : 'rgba(15, 23, 42, 0.05)';
        }}
        polygonSideColor={d => d === hoverD ? 'rgba(255, 255, 255, 0.4)' : 'rgba(0, 0, 0, 0.2)'}
        polygonStrokeColor={d => d === hoverD ? '#38bdf8' : 'rgba(255, 255, 255, 0.12)'}
        polygonLabel={() => ''}
        onPolygonHover={d => {
          setHoverD(d);
          isHovering.current = !!d;
          if (globeEl.current) {
            globeEl.current.controls().autoRotate = false;
          }
        }}
        onPolygonClick={d => {
          if (d?.properties && onCountryClick) {
            const name = d.properties.ADMIN || d.properties.name || d.properties.NAME || 'Unknown';
            onCountryClick(name);
          }
        }}

        // Trade & geopolitical flow arcs
        arcsData={arcsData}
        arcLabel={() => ''}
        arcStartLat={d => d.startLat}
        arcStartLng={d => d.startLng}
        arcEndLat={d => d.endLat}
        arcEndLng={d => d.endLng}
        arcColor={d => (d.id === selectedArcId || d.isSelected) ? 'rgba(255, 255, 255, 0.95)' : d.color}
        arcDashLength={d => d.dashLength || 0.4}
        arcDashGap={d => d.dashGap || 0.2}
        arcDashAnimateTime={d => d.speed || 1500}
        arcAltitude={d => (d.id === selectedArcId || d.isSelected) ? 0.38 : (d.altitude || 0.28)}
        arcStroke={d => (d.id === selectedArcId || d.isSelected) ? 2.8 : (d.thickness || 1.6)}
        onArcHover={d => {
          setHoverArc(d || null);
          if (onArcHover) onArcHover(d || null);
        }}
        onArcClick={d => {
          if (onArcClick) onArcClick(d);
        }}

        // Strategic maritime & border chokepoints radar rings
        ringsData={ringsData}
        ringLat={d => d.lat}
        ringLng={d => d.lng}
        ringColor={d => d.color || 'rgba(234,179,8,0.7)'}
        ringMaxRadius={d => d.maxR || 3.2}
        ringPropagationSpeed={d => d.propagationSpeed || 1.8}
        ringRepeatPeriod={d => d.repeatPeriod || 1600}
      />

      {/* Fixed Center-Bottom Telemetry Status Strip: Arc or Country Hover */}
      {hoverArc ? (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'absolute',
            bottom: bottomOffset,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 25,
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: 9,
            background: 'rgba(10, 15, 29, 0.94)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            border: `1px solid ${hoverArc.color ? hoverArc.color.replace(/[\d\.]+\)$/, '0.45)') : 'rgba(255, 255, 255, 0.2)'}`,
            borderLeft: `3px solid ${hoverArc.color || 'var(--accent-teal, #14b8a6)'}`,
            padding: '5px 14px',
            borderRadius: 2,
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.75)',
            fontFamily: "var(--mono, 'JetBrains Mono', monospace)",
            fontSize: 11,
            letterSpacing: '0.02em',
            whiteSpace: 'nowrap',
            color: '#f8fafc',
          }}
        >
          <span
            style={{
              color: hoverArc.color || 'var(--accent-amber, #f59e0b)',
              fontWeight: 700,
              fontSize: 10,
              letterSpacing: '0.06em',
            }}
          >
            [ {(hoverArc.channel ? hoverArc.channel.replace(/_/g, ' ') : hoverArc.flow || 'CORRIDOR').toUpperCase()} ]
          </span>

          <span style={{ fontWeight: 600, color: 'var(--text-primary, #f8fafc)' }}>
            {hoverArc.originName || 'Origin'} → {hoverArc.destinationName || 'India'}
          </span>

          <span style={{ color: 'rgba(255, 255, 255, 0.35)' }}>·</span>

          <span
            style={{
              color: (hoverArc.status === 'ELEVATED' || hoverArc.status === 'CRITICAL')
                ? 'var(--accent-red, #ef4444)'
                : 'var(--accent-teal, #14b8a6)',
              fontWeight: 600,
            }}
          >
            Transit Risk: {hoverArc.status ? (hoverArc.status.charAt(0).toUpperCase() + hoverArc.status.slice(1).toLowerCase()) : 'Elevated'}
          </span>

          {hoverArc.beta && (
            <span style={{ color: 'var(--text-muted, #94a3b8)', fontSize: 10 }}>
              (β = {typeof hoverArc.beta === 'number' ? hoverArc.beta.toFixed(2) : hoverArc.beta})
            </span>
          )}
        </div>
      ) : hoverD ? (
        (() => {
          const score = getCountryScore(hoverD, countryScores);
          const name = hoverD.properties?.ADMIN || hoverD.properties?.name || hoverD.properties?.NAME || 'Country';
          const col = getRiskColor(score);
          const riskLevel = score >= 80 ? 'CRITICAL' : score >= 60 ? 'HIGH' : score >= 35 ? 'ELEVATED' : 'LOW';

          return (
            <div
              role="status"
              aria-live="polite"
              style={{
                position: 'absolute',
                bottom: bottomOffset,
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 25,
                pointerEvents: 'none',
                display: 'flex',
                alignItems: 'center',
                gap: 9,
                background: 'rgba(10, 15, 29, 0.94)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
                border: `1px solid ${col.replace(/[\d\.]+\)$/, '0.45)')}`,
                borderLeft: `3px solid ${col}`,
                padding: '5px 14px',
                borderRadius: 2,
                boxShadow: '0 8px 24px rgba(0, 0, 0, 0.75)',
                fontFamily: "var(--mono, 'JetBrains Mono', monospace)",
                fontSize: 11,
                letterSpacing: '0.02em',
                whiteSpace: 'nowrap',
                color: '#f8fafc',
              }}
            >
              <span
                style={{
                  color: col,
                  fontWeight: 700,
                  fontSize: 10,
                  letterSpacing: '0.06em',
                }}
              >
                [ COUNTRY SURVEILLANCE ]
              </span>

              <span style={{ fontWeight: 600, color: 'var(--text-primary, #f8fafc)' }}>
                {name}
              </span>

              <span style={{ color: 'rgba(255, 255, 255, 0.35)' }}>·</span>

              <span>
                Risk Score: <b style={{ color: col, fontWeight: 700 }}>{score}</b> ({riskLevel})
              </span>

              <span style={{ color: 'rgba(255, 255, 255, 0.35)' }}>·</span>

              <span style={{ color: 'var(--text-muted, #94a3b8)', fontSize: 10 }}>
                Click to inspect regional exposure
              </span>
            </div>
          );
        })()
      ) : null}
    </div>
  );
};

export default MainGlobe;
