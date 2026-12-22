# Theme references

Reviewed December 11, 2026 for the Indian Macro Terminal. These are references, not templates.

- [Groww All Indices](https://groww.in/indices): visually checked the public page at 1440 × 900. White canvas, quiet row dividers, dark numerals, and a thin green selection line. Daylight borrows the hierarchy. Its deeper green is a Terminal choice; no Groww fonts, logo, or map are reused.
- [Groww web dark-mode update](https://groww.in/blog/groww-product-updates-june-2021) and [Kite theme controls](https://support.zerodha.com/category/trading-and-markets/general-kite/others-kite/articles/how-do-i-switch-to-the-dark-theme-on-kite): keep a discoverable appearance control without interrupting the research workflow.
- [Upstox web theme announcement](https://upstox.com/announcements/updates/switch-your-trading-platform-themes/): the appearance control belongs in the top bar, including on a narrow viewport.
- [TradingView chart theme guidance](https://www.tradingview.com/support/solutions/43000506669-how-do-i-turn-on-the-dark-theme/): the chart and its surrounding interface need to read as one palette. Here the same variables drive surfaces, selection, labels, and charts.

Daylight is the default neutral-white palette. Midnight is the slate option. Paper adds a warm background for longer reading. Each retains signed figures, positive and negative meanings, and the existing Sakura interactions. Theme choice is stored on the device. Existing Amber and OLED settings migrate to Paper and Midnight, respectively.

## Japanese-inspired color pass

Reviewed December 11, 2026. The historical references inform the relationships between colors, not exact RGB values. No reference imagery was added to the Terminal.

- [DIC: Traditional Colours of Nippon](https://www3.dic-global.com/dic-global/event/dic_tokyopack2016.pdf#page=21) describes *ai-iro*, an indigo associated with textile dyeing. The app uses readable indigo for comparisons and selected views.
- [Cabinet Office: Kasane no irome](https://www.gov-online.go.jp/eng/publicity/book/hlj/html/202010/202010_06_jp.html) illustrates seasonal color layering and a pale blossom combination. We use one flat blush surface for the RBI source panels, with deeper rose for their labels. The rendered source diagram was inspected.
- [Nippon Colors by Ono Takehiko](https://nipponcolors.com/) is a visual reference for traditional swatches, including Sakura and Bengara. The app uses a muted iron-red for negative figures. [Highlighting Japan's kimono feature](https://www.gov-online.go.jp/eng/publicity/book/hlj/html/202305/202305_11_en.html) describes *moegi* young-leaf green; the app uses a darker green for positive figures to preserve contrast.
- Daylight keeps the uncluttered Groww-style white base. Paper pairs warm cream with fuller indigo and blossom tones. Midnight uses blue ink and a dark plum version of the source tint.

Prices and yields retain their precise values, signs and dates. The tones sit on flat surfaces. No gradients, ornamental graphics, new motion, branding assets, or data changes are introduced.

## Typography preview (22 December 2026)
- Sources: https://groww.in/stocks/reliance-industries-ltd and https://kite-demo.zerodha.com/ public web pages, desktop 1440 x 900 and mobile 390 x 844. Groww uses Groww Sans/Söhne (not reused); measured stock page sizes: 20px title, 18px section, 16px subheading, 14px body, 10px radius. Kite demo uses Open Sans, 24px main heading, 16px subsection, 4px spacing rhythm, 3px radius. Its 10px compact body scale is too small for first-time readers; only the licensed Open Sans family is reused.
- Proposed: 28px desktop / 22px mobile title, 18px section, 14px prose, 12px metadata, 24px desktop / 20px mobile leading price, 40px desktop / 44px mobile controls, 24px desktop / 16px mobile gutters, 1216px maximum content width. These are adopted Terminal tokens, not pixel-perfect claims of the native applications.
- No new data, theme, chart, navigation or source values. Draft legacy text overrides are scoped to HTML, not SVG axis text; replace with component tokens before shipping if needed.
