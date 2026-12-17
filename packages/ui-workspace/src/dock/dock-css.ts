/**
 * <workspace-dock>'s styles, once per document: golden-layout's base CSS, then the dock's (plain text tabs, the
 * Clear window style, theme-coloured SVG icons).
 *
 *   ensureStyles(document)
 */
import baseCss from 'golden-layout/dist/css/goldenlayout-base.css';

const STYLE_ID = 'workspace-dock-styles';
/** The tab bar's height: the CSS draws it, and golden-layout must size panels for it too (saved layouts included). */
export const HEADER_H = 30;
const icon = (path: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`)}")`;
const DOCK_CSS = `
workspace-dock { display: grid; grid-template-rows: minmax(0, 1fr); height: 100%; background: var(--bg); color: var(--fg); font: 14px var(--font); }
workspace-dock .dock-area { position: relative; min-height: 0; overflow: hidden; }
.dock-panel { box-sizing: border-box; height: 100%; overflow: auto; padding: 14px; background: var(--surface); color: var(--fg); font-family: var(--font); }
.dock-panel.flush { padding: 0; }
.lm_goldenlayout { background: var(--bg); }
.lm_content { background: var(--surface); border: 1px solid var(--line); box-sizing: border-box; }
.lm_splitter { background: var(--line); opacity: .6; transition: opacity .15s; }
.lm_splitter:hover, .lm_splitter.lm_dragging { background: var(--accent); opacity: 1; }
.lm_header { height: ${HEADER_H}px; }
/* plain text tabs: the active one is underlined; a tab's close shows on hover */
.lm_header .lm_tabs { gap: 4px; padding-left: 4px; }
/* the title is an inline-block with overflow hidden, whose baseline is its bottom edge: centre it as a flex item instead */
.lm_header .lm_tab { display: flex; align-items: center; height: 28px; line-height: 28px; padding: 0 22px 0 8px; font: 12px var(--font); color: var(--muted); background: none; border: 0; border-radius: 0; box-shadow: none; }
.lm_header .lm_tab:hover { color: var(--fg); }
.lm_header .lm_tab.lm_active { color: var(--fg); background: none; font-weight: 600; box-shadow: inset 0 -2px 0 var(--accent); }
.lm_header.lm_focused .lm_tab.lm_active { color: var(--accent); }
/* Golden Layout supplies divs for maximise and close. Give them the same geometry as the add button. */
.lm_header .lm_controls { align-items: center; gap: 2px; top: 3px; right: 4px; }
.lm_header .lm_controls > :is(.dock-split, .lm_maximise, .lm_close) {
  display: grid; place-items: center; box-sizing: border-box; width: 24px; height: 24px; padding: 0;
  border: 0; border-radius: 6px; background: transparent; color: var(--muted);
}
.lm_header .lm_controls > :is(.dock-split, .lm_maximise, .lm_close):hover {
  color: var(--fg); background: color-mix(in srgb, currentColor 9%, transparent);
}
.lm_header .lm_controls > :focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.lm_controls > .dock-split { --glyph: ${icon('M12 4v16M4 12h16')}; }
.lm_controls > .lm_maximise { --glyph: ${icon('M9 4H4v5M15 4h5v5M20 15v5h-5M9 20H4v-5')}; }
.lm_maximised .lm_controls > .lm_maximise { --glyph: ${icon('M4 9h5V4M15 4v5h5M20 15h-5v5M9 20v-5H4')}; }
.lm_controls > .lm_close, .lm_close_tab { --glyph: ${icon('M5 5l14 14M19 5 5 19')}; }
.lm_controls > :is(.dock-split, .lm_maximise, .lm_close)::before, .lm_close_tab::before {
  content: ''; display: block; width: 16px; height: 16px; background: currentColor;
  mask: var(--glyph) center / contain no-repeat;
}
.lm_header .lm_tab .lm_close_tab { position: absolute; top: 7px; right: 5px; width: 14px; height: 14px; color: var(--muted); opacity: 0; }
.lm_close_tab::before { width: 100%; height: 100%; }
.lm_header .lm_tab:hover .lm_close_tab { opacity: 1; }
.lm_header .lm_tab .lm_close_tab:hover { color: var(--fg); }
.lm_dragProxy .lm_content { box-shadow: 0 10px 30px rgb(0 0 0 / .25); }
.lm_dropTargetIndicator { outline: 2px dashed var(--accent); background: color-mix(in srgb, var(--accent) 14%, transparent); transition: all .1s; }
.lm_dropTargetIndicator .lm_inner { background: transparent; }
.lm_maximised { z-index: 40; }
.lm_dragging, .lm_dragging * { cursor: grabbing !important; user-select: none; }
.dock-empty { position: absolute; inset: 0; z-index: 1; overflow: auto; padding: 12px; box-sizing: border-box; background: var(--bg); }
.dock-empty[hidden] { display: none; }
/* Clear: a stack with one panel has no tab bar; its maximise and close float over it on hover.
   Stacked panels keep their tabs. The panel takes the header's room (golden-layout sizes it inline). */
workspace-dock[chrome="focus"] .lm_stack:not(:has(.lm_tab + .lm_tab)) > .lm_header { position: absolute; top: 0; right: 0; left: auto; width: 0 !important; z-index: 5; opacity: 0; transition: opacity .15s; }
workspace-dock[chrome="focus"] .lm_stack:not(:has(.lm_tab + .lm_tab)) > .lm_header .lm_tabs { display: none; }
workspace-dock[chrome="focus"] .lm_stack:not(:has(.lm_tab + .lm_tab)):hover > .lm_header,
workspace-dock[chrome="focus"] .lm_stack:not(:has(.lm_tab + .lm_tab)) > .lm_header:focus-within { opacity: 1; }
workspace-dock[chrome="focus"] .lm_stack:not(:has(.lm_tab + .lm_tab)) > .lm_header .lm_controls { top: 6px; right: 6px; padding: 2px; border-radius: 9px; background: var(--surface); border: 1px solid var(--line); box-shadow: 0 2px 6px rgb(0 0 0 / .06); }
workspace-dock[chrome="focus"] .lm_stack:not(:has(.lm_tab + .lm_tab)) > .lm_items,
workspace-dock[chrome="focus"] .lm_stack:not(:has(.lm_tab + .lm_tab)) > .lm_items > .lm_item { height: 100% !important; }
`;

export const ensureStyles = (doc: Document) => {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `${baseCss}\n${DOCK_CSS}`;
  doc.head.append(style);
};
