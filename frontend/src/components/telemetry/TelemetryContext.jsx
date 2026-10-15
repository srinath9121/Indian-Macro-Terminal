import React, { createContext, useContext, useState, useEffect } from "react";
import { telemetryStream, INITIAL_TELEMETRY, formatTabular } from "../../services/telemetryStream";

const TelemetryContext = createContext({
  telemetry: INITIAL_TELEMETRY,
  formatTabular,
  resetBaseline: () => {},
});

/**
 * TelemetryProvider — Decoupled State Management Layer
 * Wraps dashboard components and feeds high-density minimalist tables with
 * uniform decimal telemetry streams.
 */
export function TelemetryProvider({ children, intervalMs = 1500 }) {
  const [telemetry, setTelemetry] = useState(INITIAL_TELEMETRY);

  useEffect(() => {
    // Subscribe to stochastic telemetry stream
    const unsubscribe = telemetryStream.subscribe((data) => {
      setTelemetry(data);
    });

    return () => {
      unsubscribe();
    };
  }, [intervalMs]);

  const value = {
    telemetry,
    formatTabular,
    resetBaseline: () => telemetryStream.resetToBaseline(),
  };

  return (
    <TelemetryContext.Provider value={value}>
      {children}
    </TelemetryContext.Provider>
  );
}

export function useTelemetry() {
  const context = useContext(TelemetryContext);
  if (!context) {
    throw new Error("useTelemetry must be used within a TelemetryProvider");
  }
  return context;
}
