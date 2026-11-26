// Sakuga Controls for India Macro Terminal: <sakuga-button>, <sakuga-switch>, <sakuga-slider>
// Uses window.SakugaFX (from /sakuga-core.js or /tabs.js).
(() => {
  function initControls(fx) {
    if (!fx) return;
    const { Spring, squashy, at, ticks, puff, lines } = fx;

    // 1. <sakuga-button>: tactile spring press + subtle tick burst on click
    if (!customElements.get('sakuga-button')) {
      class SakugaButton extends fx.Base {
        static observedAttributes = ['disabled', 'variant'];
        static css = `
          :host { display: inline-flex; }
          button {
            position: relative;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            padding: 6px 12px;
            border: var(--sk-bw, 1.5px) solid var(--sk-soft, #1f2937);
            border-radius: var(--sk-r, 6px);
            background: var(--sk-card, #111622);
            color: var(--sk-ink, #e5e7eb);
            font: 600 12px/1.2 "JetBrains Mono", ui-monospace, monospace;
            letter-spacing: 0.04em;
            cursor: pointer;
            white-space: nowrap;
            will-change: transform;
          }
          :host([variant="primary"]) button {
            background: var(--sk-pri, #14b8a6);
            color: var(--sk-pri-ink, #0b0e14);
            border-color: var(--sk-pri, #14b8a6);
          }
          button:hover:not(:disabled) {
            border-color: var(--sk-pri, #14b8a6);
          }
          button:disabled {
            opacity: 0.45;
            cursor: not-allowed;
          }
        `;
        render() {
          const disabled = this.hasAttribute('disabled') ? 'disabled' : '';
          return `<button type="button" part="button" ${disabled}><slot></slot></button>`;
        }
        setup() {
          this.btn = this.$('button');
          this.sq = squashy(this.btn, { low: 0.92, wide: 1.06 });
          this.btn.addEventListener('click', (e) => {
            if (this.hasAttribute('disabled')) {
              e.stopImmediatePropagation();
              return;
            }
            const c = at(this.btn, 0.5, 0.5);
            ticks(c.x, c.y, { dir: -Math.PI / 2, n: 3, r: 4, len: 10, fan: 0.7, life: 0.35 });
          });
        }
        attributeChangedCallback(name) {
          if (name === 'disabled' && this.btn) {
            this.btn.disabled = this.hasAttribute('disabled');
          }
        }
        frame(dt) {
          this.sq.step(dt);
        }
      }
      fx.define('sakuga-button', SakugaButton);
    }

    // 2. <sakuga-switch>: spring-driven binary toggle
    if (!customElements.get('sakuga-switch')) {
      class SakugaSwitch extends fx.Base {
        static observedAttributes = ['checked', 'disabled'];
        static css = `
          :host { display: inline-flex; align-items: center; gap: 8px; }
          button {
            position: relative;
            width: 36px;
            height: 20px;
            padding: 0;
            border: var(--sk-bw, 1.5px) solid var(--sk-soft, #1f2937);
            border-radius: 999px;
            background: var(--sk-track, #0b0e14);
            cursor: pointer;
            transition: background-color 0.15s ease, border-color 0.15s ease;
          }
          button[aria-checked="true"] {
            background: var(--sk-pri, #14b8a6);
            border-color: var(--sk-pri, #14b8a6);
          }
          .knob {
            position: absolute;
            top: 2px;
            left: 2px;
            width: 13px;
            height: 13px;
            border-radius: 50%;
            background: var(--sk-ink, #e5e7eb);
            will-change: transform;
          }
          button[aria-checked="true"] .knob {
            background: var(--sk-pri-ink, #0b0e14);
          }
          button:disabled { opacity: 0.45; cursor: not-allowed; }
        `;
        get checked() { return this.hasAttribute('checked'); }
        set checked(v) {
          if (v) this.setAttribute('checked', '');
          else this.removeAttribute('checked');
        }
        render() {
          const on = this.checked ? 'true' : 'false';
          const dis = this.hasAttribute('disabled') ? 'disabled' : '';
          return `<button type="button" role="switch" aria-checked="${on}" ${dis}><span class="knob"></span></button><slot></slot>`;
        }
        setup() {
          this.btn = this.$('button');
          this.knob = this.$('.knob');
          this.sx = new Spring(this.checked ? 16 : 0, 380, 22);
          this.btn.addEventListener('click', () => {
            if (this.hasAttribute('disabled')) return;
            const next = !this.checked;
            this.checked = next;
            const c = at(this.btn, next ? 0.85 : 0.15, 0.5);
            puff(c.x, c.y, { size: 5, n: 2, vx: next ? 12 : -12, vy: -4, life: 0.35 });
            this.dispatchEvent(new CustomEvent('change', { bubbles: true, detail: { checked: next } }));
          });
        }
        attributeChangedCallback(name) {
          if (!this.btn) return;
          if (name === 'checked') {
            const on = this.checked;
            this.btn.setAttribute('aria-checked', String(on));
            if (this.sx) this.sx.to = on ? 16 : 0;
          } else if (name === 'disabled') {
            this.btn.disabled = this.hasAttribute('disabled');
          }
        }
        frame(dt) {
          const x = this.sx.step(dt);
          const stretch = 1 + Math.min(0.25, Math.abs(this.sx.v) * 0.0012);
          this.knob.style.transform = `translateX(${x}px) scaleX(${stretch})`;
        }
      }
      fx.define('sakuga-switch', SakugaSwitch);
    }

    // 3. <sakuga-slider>: spring-smoothed range slider with subtle release tick
    if (!customElements.get('sakuga-slider')) {
      class SakugaSlider extends fx.Base {
        static observedAttributes = ['value', 'min', 'max', 'step'];
        static css = `
          :host { display: inline-flex; align-items: center; width: 100%; }
          .wrap { position: relative; width: 100%; height: 20px; display: flex; align-items: center; }
          input[type="range"] {
            -webkit-appearance: none;
            appearance: none;
            width: 100%;
            height: 4px;
            border-radius: 999px;
            background: var(--sk-track, #1f2937);
            outline: none;
            cursor: pointer;
          }
          input[type="range"]::-webkit-slider-thumb {
            -webkit-appearance: none;
            appearance: none;
            width: 14px;
            height: 14px;
            border-radius: 50%;
            background: var(--sk-pri, #14b8a6);
            border: 1.5px solid var(--sk-pri-ink, #0b0e14);
            cursor: pointer;
          }
          input[type="range"]::-moz-range-thumb {
            width: 14px;
            height: 14px;
            border-radius: 50%;
            background: var(--sk-pri, #14b8a6);
            border: 1.5px solid var(--sk-pri-ink, #0b0e14);
            cursor: pointer;
          }
        `;
        get value() { return Number(this.inp ? this.inp.value : (this.getAttribute('value') ?? 0)); }
        set value(v) {
          this.setAttribute('value', String(v));
          if (this.inp) this.inp.value = String(v);
        }
        render() {
          const min = this.getAttribute('min') ?? '0';
          const max = this.getAttribute('max') ?? '100';
          const step = this.getAttribute('step') ?? '1';
          const val = this.getAttribute('value') ?? min;
          return `<div class="wrap"><input type="range" min="${min}" max="${max}" step="${step}" value="${val}" /></div>`;
        }
        setup() {
          this.inp = this.$('input');
          this.sq = squashy(this.inp, { low: 0.96, wide: 1.02 });
          this.inp.addEventListener('input', () => {
            this.dispatchEvent(new CustomEvent('input', { bubbles: true, detail: { value: Number(this.inp.value) } }));
          });
          this.inp.addEventListener('change', () => {
            const c = at(this.inp, 0.5, 0.5);
            lines(c.x, c.y, { n: 2, dir: 0, len: 14, spread: 4 });
            this.dispatchEvent(new CustomEvent('change', { bubbles: true, detail: { value: Number(this.inp.value) } }));
          });
        }
        attributeChangedCallback(name, _, val) {
          if (this.inp && val !== null) {
            this.inp[name] = val;
          }
        }
        frame(dt) {
          this.sq.step(dt);
        }
      }
      fx.define('sakuga-slider', SakugaSlider);
    }
  }

  if (window.SakugaFX) {
    initControls(window.SakugaFX);
  } else {
    window.addEventListener('DOMContentLoaded', () => initControls(window.SakugaFX));
  }
})();
