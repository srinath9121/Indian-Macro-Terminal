import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const fx = {
  calm: false,
  ticks: vi.fn(),
  puff: vi.fn(),
  lines: vi.fn(),
  later: vi.fn(),
  at: () => ({ x: 120, y: 24, h: 40, w: 60 }),
  esc: value => value,
  Spring: class {
    constructor(x) { this.x = this.to = x; this.v = 0; }
    step() { return (this.x = this.to); }
  },
  Base: class extends HTMLElement {
    connectedCallback() {
      this.attachShadow({ mode: "open" }).innerHTML = this.render();
      this.setup();
    }
    $(selector) { return this.shadowRoot.querySelector(selector); }
    $$(selector) { return Array.from(this.shadowRoot.querySelectorAll(selector)); }
  },
  define: (tag, cls) => customElements.define(tag, cls),
};

beforeAll(() => {
  window.SakugaFX = fx;
  window.eval(readFileSync(resolve(process.cwd(), "public/tabs.js"), "utf8"));
});

beforeEach(() => {
  fx.calm = false;
  vi.clearAllMocks();
  vi.stubGlobal("ResizeObserver", class { observe() {} });
});

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

function mountTabs(immediate = true) {
  const tabs = document.createElement("sakuga-tabs");
  if (immediate) tabs.setAttribute("effect-on-select", "");
  tabs.innerHTML = '<option value="home">Home</option><option value="markets">Markets</option>';
  document.body.append(tabs);
  return { tabs, markets: tabs.shadowRoot.querySelector('[data-value="markets"]') };
}

describe("Sakura tab effects", () => {
  it("plays the particles before navigation replaces the header", () => {
    const { tabs, markets } = mountTabs();
    let effectsAtNavigation;
    tabs.addEventListener("change", () => {
      effectsAtNavigation = fx.ticks.mock.calls.length;
      tabs.remove();
    });
    markets.click();

    expect(effectsAtNavigation).toBe(1);
    expect(tabs.isConnected).toBe(false);
    expect(tabs.value).toBe("markets");
    expect(fx.ticks).toHaveBeenCalledWith(120, 28, expect.any(Object));
    expect(fx.puff).toHaveBeenCalledOnce();
    expect(fx.lines).toHaveBeenCalledOnce();
  });

  it("keeps ordinary tabs on their original spring landing", () => {
    const { tabs, markets } = mountTabs(false);
    markets.click();
    expect(fx.ticks).not.toHaveBeenCalled();
    tabs.frame(0.016);
    expect(fx.ticks).toHaveBeenCalledOnce();
  });

  it("leaves URL-driven selection and reselecting the same tab quiet", () => {
    const { tabs, markets } = mountTabs();
    expect(fx.ticks).not.toHaveBeenCalled();
    tabs.selected = 1;
    markets.click();
    expect(fx.ticks).not.toHaveBeenCalled();
  });

  it("changes tabs without particles when reduced motion is preferred", () => {
    fx.calm = true;
    const { tabs, markets } = mountTabs();
    markets.dispatchEvent(new KeyboardEvent("keydown", { key: "End" }));
    expect(tabs.value).toBe("markets");
    expect(fx.ticks).not.toHaveBeenCalled();
    expect(fx.puff).not.toHaveBeenCalled();
    expect(fx.later).not.toHaveBeenCalled();
  });
});
