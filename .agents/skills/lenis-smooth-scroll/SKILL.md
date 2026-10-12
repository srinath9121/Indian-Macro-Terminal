---
name: lenis-smooth-scroll
description: Expert guide and reference for Lenis smooth scrolling, inertia physics, virtual scrollbars, scroll snapping, and responsive touch normalization on modern web and React applications. Use when implementing smooth scrolling, Lenis configuration, scroll synchronization, Parallax/GSAP/Framer Motion integration, or diagnosing nested overflow and scrolling performance issues.
---

# Lenis Smooth Scrolling & Kinetic Motion Guide

Lenis is an ultra-lightweight, robust smooth-scrolling library designed to deliver standardized inertia physics across desktop wheel, trackpad, and touch devices while preserving standard native browser APIs (`window.scrollY`, `IntersectionObserver`, and keyboard accessibility).

---

## 1. Core Architecture & Mental Model

Traditional smooth scrolling libraries intercept and prevent default browser scrolling with heavy transforms (`transform: translate3d(...)`), which breaks sticky elements, `position: fixed`, and accessibility.

**Lenis takes a hybrid native approach:**
1. It listens to wheel and touch events, computes smooth exponential deceleration curves, and animates `window.scrollTo` (or element `scrollTop`).
2. Native sticky positioning and DOM layout calculations remain 100% intact.
3. Deceleration curve is mathematically modeled:
   $$\text{easing}(t) = \min(1, 1.001 - 2^{-10t})$$
   yielding immediate initial response with smooth asymptotic settling.

---

## 2. Installation & Quickstart

```bash
npm install lenis
```

### Vanilla JavaScript Setup

```javascript
import Lenis from 'lenis';

// Initialize Lenis
const lenis = new Lenis({
  duration: 1.0,               // Scroll duration in seconds
  easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)), // Easing curve
  orientation: 'vertical',     // 'vertical' | 'horizontal'
  gestureOrientation: 'vertical',
  smoothWheel: true,
  wheelMultiplier: 1.0,
  touchMultiplier: 1.5,
  infinite: false,
});

// Animation loop
function raf(time) {
  lenis.raf(time);
  requestAnimationFrame(raf);
}
requestAnimationFrame(raf);
```

### Essential CSS Rules

```css
html.lenis, html.lenis body {
  height: auto;
}

.lenis.lenis-smooth {
  scroll-behavior: auto !important;
}

.lenis.lenis-smooth [data-lenis-prevent] {
  overscroll-behavior: contain;
}

.lenis.lenis-stopped {
  overflow: hidden;
}

.lenis.lenis-smooth iframe {
  pointer-events: none;
}
```

---

## 3. React Integration Pattern

Wrap your app or scroll root inside an idiomatic Provider:

```jsx
import { useEffect } from 'react';
import Lenis from 'lenis';

export default function SmoothScrollProvider({ children }) {
  useEffect(() => {
    // Respect accessibility
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const lenis = new Lenis({
      duration: 0.9,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 0.9,
    });

    window.__lenis = lenis;

    let rafId;
    function raf(time) {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    }
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
      if (window.__lenis === lenis) window.__lenis = null;
    };
  }, []);

  return children;
}
```

---

## 4. Key Configuration Options

| Option | Default | Description |
| :--- | :--- | :--- |
| `duration` | `1.2` | Duration in seconds of scroll inertia |
| `easing` | `exponential` | Function `(t: number) => number` returning progression between 0 and 1 |
| `orientation` | `'vertical'` | Primary scroll direction (`'vertical'` \| `'horizontal'`) |
| `smoothWheel` | `true` | Enable smooth interpolation for mousewheel events |
| `wheelMultiplier` | `1.0` | Mouse wheel step multiplier (lower = slower, higher = faster) |
| `touchMultiplier` | `1.0` | Multiplier for touch swipe gestures |
| `autoResize` | `true` | Automatically observe DOM resize and recalculate limits |
| `prevent` | `undefined` | Custom filter predicate `(node) => boolean` to bypass smoothing |

---

## 5. API Reference & Controlling Scroll

### Programmatic Navigation (`scrollTo`)
```javascript
// Scroll to target element or offset
lenis.scrollTo('#target-section', {
  offset: -60,        // Account for sticky header
  duration: 1.2,
  immediate: false,
  lock: false,
  onComplete: () => console.log('Reached section'),
});

// Scroll to top instantly
lenis.scrollTo(0, { immediate: true });
```

### Stop & Resume Scroll (e.g. Modals / Dialogs)
```javascript
// Prevent page scrolling behind a modal
lenis.stop();

// Re-enable scrolling when modal unmounts
lenis.start();
```

### Scroll Event Listener
```javascript
lenis.on('scroll', ({ scroll, limit, velocity, direction, progress }) => {
  // scroll: current scroll position (px)
  // velocity: current velocity
  // progress: 0.0 to 1.0 of the page
});
```

---

## 6. Nested Containers & Exclusions (`data-lenis-prevent`)

When you have inner scrollable areas (code blocks, dense data tables, modal dialogs, or dropdown trays) that should not scroll the parent page:

```html
<!-- Prevent Lenis from intercepting scroll inside this table -->
<div class="table-scroll-container" data-lenis-prevent>
  <table>...</table>
</div>

<!-- Touch specific prevention -->
<div data-lenis-prevent-touch>...</div>

<!-- Wheel specific prevention -->
<div data-lenis-prevent-wheel>...</div>
```

---

## 7. Performance & High-Frequency Best Practices

1. **Tabular & Financial Data**: Avoid floaty/loose durations (> 1.4s) in dense analytical apps. Keep duration between `0.7s - 1.0s` for snappy, high-precision tactile feedback.
2. **WebGL / Canvas Contexts**: Disable pointer events on canvas/three.js viewports during high velocity scrolls to maintain 60/120fps refresh rates.
3. **Accessibility**: Always check `window.matchMedia('(prefers-reduced-motion: reduce)')` and skip smooth wheel initialization if enabled.
