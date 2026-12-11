import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import MainGlobe from "../MainGlobe";

const captured = vi.hoisted(() => ({ props: null, controls: {}, pointOfView: vi.fn() }));
vi.mock("react-globe.gl", async () => {
  const { forwardRef, useImperativeHandle } = await import("react");
  return {
    default: forwardRef(function MockGlobe(props, ref) {
      useImperativeHandle(ref, () => ({ controls: () => captured.controls, pointOfView: captured.pointOfView }), []);
      captured.props = props;
      return <div data-testid="globe-renderer" />;
    }),
  };
});

const connections = [{
  id: "test-research", name: "Research topic", label: "Example region to India",
  startLat: 27, startLng: 52, endLat: 22, endLng: 78, color: "#EAB308",
}];

function openView(reducedMotion = false) {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: reducedMotion, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  })));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ features: [] }) })));
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(950);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(650);
  const onSelect = vi.fn();
  const onCountrySelect = vi.fn();
  captured.controls = {};
  captured.pointOfView.mockClear();
  const view = (props = {}) => <MainGlobe connections={connections} selectedId={null}
    onSelect={onSelect} onCountrySelect={onCountrySelect} {...props} />;
  const { rerender } = render(view());
  return { onSelect, onCountrySelect, update: props => rerender(view(props)) };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Globe rendering controls", () => {
  it("shows pulses on the scenario anchors and preserves country and arc interactions", async () => {
    const { onSelect, onCountrySelect } = openView();
    await act(async () => {});
    expect(captured.props.ringsData).toHaveLength(2);
    expect(captured.props.arcDashAnimateTime).toBeGreaterThan(0);
    const shape = { properties: { ADMIN: "India" } };
    act(() => captured.props.onPolygonHover(shape));
    expect(screen.getByText("India")).toBeInTheDocument();
    act(() => captured.props.onPolygonClick(shape));
    expect(onCountrySelect).toHaveBeenCalledWith("India");
    act(() => captured.props.onArcHover(connections[0]));
    expect(screen.getByText("Example region to India")).toBeInTheDocument();
    act(() => captured.props.onArcClick(connections[0]));
    expect(onSelect).toHaveBeenCalledWith("test-research");
  });

  it("turns slowly when idle and stops for hover, manual pause or a focused connection", async () => {
    const { update } = openView();
    await act(async () => {});
    act(() => captured.props.onGlobeReady());
    expect(captured.controls.autoRotate).toBe(true);
    expect(captured.controls.autoRotateSpeed).toBe(0.65);
    act(() => captured.props.onPolygonHover({ properties: { ADMIN: "India" } }));
    expect(captured.controls.autoRotate).toBe(false);
    act(() => captured.props.onPolygonHover(null));
    expect(captured.controls.autoRotate).toBe(true);
    update({ rotationPaused: true });
    expect(captured.controls.autoRotate).toBe(false);
    update({ selectedId: connections[0].id });
    expect(captured.controls.autoRotate).toBe(false);

    vi.useFakeTimers();
    const focus = { lat: 22, lng: 78, altitude: 2.1 };
    update({ focus });
    expect(captured.pointOfView).toHaveBeenLastCalledWith(focus, 1000);
    expect(captured.controls.autoRotate).toBe(false);
    act(() => vi.advanceTimersByTime(1000));
    expect(captured.controls.autoRotate).toBe(true);
  });

  it("uses fixed markers and arcs when reduced motion is requested", async () => {
    openView(true);
    await act(async () => {});
    expect(captured.props.ringsData).toHaveLength(0);
    expect(captured.props.pointsData).toHaveLength(2);
    act(() => captured.props.onGlobeReady());
    expect(captured.controls.autoRotate).toBe(false);
    expect(captured.props.arcDashAnimateTime).toBe(0);
  });
});
