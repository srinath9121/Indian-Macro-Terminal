# UI Motion & Interactive Controls Rule

When building or modifying interactive UI controls (buttons, toggles, inputs, modals):
- Use the `sakuga-vfx` core (`window.SakugaFX`) tuned for **tactile, mechanical Bloomberg-keyboard precision**:
  1. **Spring Physics (<120ms settle)**: `Spring(x, 1800, 80)` / `squashy(el, { low: 0.94, k: 2000, d: 82, wide: 0.22 })` for timeframe switches and overlay toggles.
  2. **Sliding Smear & Crisp Impact Wedges**: 2–3px `ticks()` matched to the active terminal accent (`Midnight` teal, `Amber` `#FF9900`, `OLED` `#00FF88`).
  3. **Single-Frame Impact Inversion (`flash(el)`)**: ~16ms inversion on command execution (`RUN`, `EXPORT CSV`, `SET ALERT`, `Terminal` toggle).
  4. **Directional Alert Bursts (`alertBurst`)**: Reserved strictly for live macro surprises (RBI MPC, MoSPI CPI/GDP prints, key level breaks) — Emerald `#00C853` for dovish/beat, Crimson `#FF1744` for hawkish/miss.
- **Strictly Disabled**: No keystroke dust/smoke on `<input>` typing, and **no Japanese manga SFX text** (`ドン!`, `ポン`, `カチッ`, `ゴゴゴゴ`) anywhere in the terminal.
