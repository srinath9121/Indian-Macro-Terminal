# Taste Skill Usage — Indian Macro Terminal

Use `design-taste-frontend` and `redesign-existing-projects` as design-review and craft guidance, not as permission to convert this application into a marketing site.

## Authority and scope
- Preserve this project's existing React + Vite architecture, routes, API contracts, analytical meaning, data provenance, and institutional-terminal design philosophy.
- Existing project directives in `AGENTS.md`, `.agents/rules/design_philosophy.md`, and `.agents/rules/operating_checklist.md` take precedence over generic skill examples.
- The product is a dense financial intelligence workstation, not a landing page or portfolio. Ignore recommendations that assume marketing hero sections, oversized display typography, low information density, decorative photography, or generic bento-card layouts.
- Apply Taste principles to improve color harmony, typography, alignment, contrast, state design, visual rhythm, and purposeful interaction. Adapt every technique to the user's analytical workflow.
- Do not add a UI framework or replace the styling architecture just to follow an example in a skill. Avoid new dependencies unless a clear, tested requirement justifies them.

## Color direction
- Audit actual colors and contrast across the complete terminal before editing tokens.
- Use coherent surface neutrals and a restrained primary accent. Keep red, green, and amber for genuine financial/status semantics; they are not decorative accents.
- Improve readability of secondary/micro text and avoid pure-black emptiness, oversaturated borders, random colored panels, purple-blue AI gradients, and glows.
- Prefer semantic CSS variables. Migrate repeated literal values only when the change is scoped and safe; do not accidentally change chart meanings or epistemic color mappings.
- Preserve data density and numeric alignment. Do not recolor a signal in a way that changes its interpretation.

## Implementation and verification
- Fix runtime/build failures before visual redesign.
- Make small, reviewable phases. Preserve functional behavior and existing routes.
- Check `prefers-reduced-motion`, keyboard focus, visible hover/active states, readable contrast, narrow layouts, and loading/error/empty states.
- Run the frontend production build and available tests after changes. Report the exact commands and outcomes; never claim a test passed unless it ran successfully.
