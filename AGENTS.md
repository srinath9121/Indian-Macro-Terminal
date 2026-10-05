# India Macro Terminal — Agent & Design Directives

## Design-Generation Mandatory Directives

### Elements to Strictly Avoid
In all UI, design-generation, layout, and component tasks, **AVOID**:
- Generic AI dashboards, SaaS landing page aesthetics, template-like dashboards.
- Excessive rounded cards, floating cards, card-based layouts.
- Glassmorphism, neumorphism, fake holograms, futuristic sci-fi interfaces, neon cyberpunk.
- Purple-blue gradients, gradient text, glowing borders.
- Huge/oversized marketing typography, rounded playful fonts, excessive bold text.
- Excessive whitespace, empty dashboard gaps.
- Decorative 3D objects, spinning objects, particle backgrounds, cinematic animations that compete with data.
- Meaningless animations, constant floating, pulsing, glowing, parallax.
- Excessive icons, emoji UI, AI sparkle icons (`✨`, `🪄`), generic chatbot UI, chat bubbles.
- Dribbble-style concept designs, visual clutter without information value.

---

## 11. The Overall Visual Philosophy

### Think:
**Bloomberg Terminal + Intelligence Analyst Workstation + Scientific Instrument + Modern Editorial Data Visualization**

### Not:
**Linear + Stripe + ChatGPT + Neon Cyberpunk**

---

## The Rule to Remember
> **"If removing a visual element doesn't reduce the user's ability to understand or decide something, question whether it belongs."**

That single rule keeps the terminal from becoming an AI-generated-looking website.

---

## Operational Interface Standards
1. **Layout & Density**:
   - 12-column grid, compact top information bar (36px), persistent left rail.
   - High information density: panels, dense tables, timelines, dependency graphs, analytical workspaces over cards.
2. **Typography**:
   - Compact monospace/sans-serif numerical typography with strict tabular figures (`tnum`).
   - Small uppercase labels for metadata (`font-mono`, `text-[10px]`, `tracking-wider`).
   - Numbers must feel like precision instruments, not promotional graphics.
3. **Data Surfaces & Tables**:
   - Dense professional tables with sortable headers, compact row height, aligned numbers, sigma/z-score anomaly markers, and expandable inspection trays.
4. **Motion & Transitions**:
   - Subtle, short, functional transitions only: live number flashes (tick up/down), clean panel expansions, event arrival markers, meter transitions.
   - Zero continuous loops, pulsing, or floating.
