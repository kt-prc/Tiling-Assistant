import { Clutter, GObject, St } from '../dependencies/gi.js';
import { Main } from '../dependencies/shell.js';

import { LayoutPickerLayouts, Settings } from '../common.js';

const LayoutPickerVisibility = {
    HIDDEN: 0,
    PEAK: 1,
    SHOWN: 2
};

// The layout icons are designed on a 64x64 grid and scaled to the actual size
const ICON_DESIGN_SIZE = 64;
const ICON_LINE_WIDTH = 3;
const ICON_OUTER_RADIUS = 8;
const ICON_FILL_INSET = 5;
const ICON_FILL_RADIUS = 3;
const ICON_RECT_GAP = 1;
const ICON_OUTLINE_ALPHA = 0.35;

/**
 * A menu at the top of the screen, which is revealed while moving a window
 * with the pointer. It shows the layouts from the 'layout-picker-layouts'
 * setting. Hovering a rect of a layout tiles the moved window to that rect.
 */
export const LayoutPicker = GObject.registerClass(
class LayoutPicker extends St.Bin {
    _init() {
        super._init({
            style_class: 'tiling-menu-container'
        });

        this._container = new St.BoxLayout({
            x_expand: true,
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'popup-menu-content'
        });

        this._visibility = LayoutPickerVisibility.HIDDEN;
        this._dragging = false;

        // The layouts from the settings and the St.DrawingArea for each layout
        this._layouts = [];
        this._areas = [];
        // The hovered rect: { layoutIdx: number, rectIdx: number } or null
        this._selection = null;

        this.set_child(this._container);

        this._addChrome();

        this._loadLayouts();
        this._settingsChangedId = Settings.changed(
            LayoutPickerLayouts.KEY,
            () => this._loadLayouts()
        );

        // e.g a dock is enabled and or disabled
        global.display.connectObject('workareas-changed', () => {
            this._updateAllocation(global.display.get_current_monitor());
        }, this);

        Main.layoutManager.connectObject('monitors-changed', () => {
            this._updateAllocation(global.display.get_current_monitor());
        }, this);

        // GNOME Shell doesn't disable extensions when shutting down, so stop
        // reacting to monitor and work-area changes as soon as it shuts down.
        global.connectObject('shutdown', () => {
            global.display.disconnectObject(this);
            Main.layoutManager.disconnectObject(this);
        }, this);

        // The picker only needs to know when the move it reacts to is over,
        // so it can hide itself without the move handler having to track it.
        global.display.connectObject('grab-op-end', () => this.onMoveFinished(), this);

        // just in case extension is enabled and disable
        this._updateAllocation(global.display.get_current_monitor());

        this.connectObject('notify::translation-y', () => {
            this.set_clip(
                0,
                this.height - this.translation_y,
                this.width,
                this.height
            );
        }, this);
    }

    /**
     * @returns {boolean} whether the picker is enabled and has layouts to show.
     */
    isAvailable() {
        return Settings.getBoolean('enable-layout-picker') && this._layouts.length > 0;
    }

    /**
     * @returns {boolean} whether a rect of a layout is currently hovered.
     */
    hasSelection() {
        return this._selection !== null;
    }

    /**
     * @returns {{x: number, y: number, width: number, height: number}|null}
     *      the hovered rect relative to the work area (values from 0 to 1).
     */
    getSelectedRect() {
        if (!this._selection)
            return null;

        const { layoutIdx, rectIdx } = this._selection;
        return this._layouts[layoutIdx]?.rects[rectIdx] ?? null;
    }

    _loadLayouts() {
        this._selection = null;
        this._container.destroy_all_children();

        this._layouts = LayoutPickerLayouts.parse(Settings.getStrv(LayoutPickerLayouts.KEY));
        this._areas = this._layouts.map(() => {
            const area = new St.DrawingArea({
                style_class: 'tiling-menu-layout',
                reactive: false
            });
            area.connect('repaint', a => this._repaintLayout(a));
            this._container.add_child(area);
            return area;
        });

        // The size of the picker probably changed
        this._updateAllocation(global.display.get_current_monitor());
    }

    _repaintLayout(area) {
        const layoutIdx = this._areas.indexOf(area);
        const layout = this._layouts[layoutIdx];
        if (!layout)
            return;

        const cr = area.get_context();
        const [width, height] = area.get_surface_size();
        const fg = area.get_theme_node().get_foreground_color();
        const setColor = alpha => cr.setSourceRGBA(
            fg.red / 255,
            fg.green / 255,
            fg.blue / 255,
            fg.alpha / 255 * alpha
        );

        const size = Math.min(width, height);
        const scale = size / ICON_DESIGN_SIZE;
        const offsetX = (width - size) / 2;
        const offsetY = (height - size) / 2;
        const lineWidth = ICON_LINE_WIDTH * scale;
        const gap = ICON_RECT_GAP * scale;
        const inset = ICON_FILL_INSET * scale;
        const isEdge = (v, edge) => Math.abs(v - edge) < 0.001;

        cr.setLineWidth(lineWidth);

        // A layout that doesn't cover the whole screen gets a frame for the
        // screen and its rects are drawn as inner rects.
        const coverage = layout.rects.reduce((sum, r) => sum + r.width * r.height, 0);
        const coversScreen = coverage > 0.999;

        if (!coversScreen) {
            const radius = Math.max(0, ICON_OUTER_RADIUS * scale - lineWidth / 2);
            this._roundedRectPath(cr,
                offsetX + lineWidth / 2,
                offsetY + lineWidth / 2,
                size - lineWidth,
                size - lineWidth,
                [radius, radius, radius, radius]
            );
            setColor(ICON_OUTLINE_ALPHA);
            cr.stroke();
        }

        layout.rects.forEach((rect, rectIdx) => {
            // Which sides of the rect touch the outer bounds of the layout.
            // Only the outer corners are rounded and only the inner sides
            // leave a gap to the neighboring rects.
            const atLeft = coversScreen && isEdge(rect.x, 0);
            const atTop = coversScreen && isEdge(rect.y, 0);
            const atRight = coversScreen && isEdge(rect.x + rect.width, 1);
            const atBottom = coversScreen && isEdge(rect.y + rect.height, 1);

            // Inside a frame, keep the rects clear of the frame's stroke
            const frameInset = coversScreen ? 0 : lineWidth;
            const frameScale = coversScreen ? 1 : (size - 2 * frameInset) / size;
            const x = offsetX + frameInset + rect.x * size * frameScale + (atLeft ? 0 : gap);
            const y = offsetY + frameInset + rect.y * size * frameScale + (atTop ? 0 : gap);
            const w = rect.width * size * frameScale - (atLeft ? 0 : gap) - (atRight ? 0 : gap);
            const h = rect.height * size * frameScale - (atTop ? 0 : gap) - (atBottom ? 0 : gap);
            const radiusFor = (r, isCorner) => isCorner ? r * scale : 0;

            // Outline of the rect
            const outlineRadii = [
                radiusFor(ICON_OUTER_RADIUS, atLeft && atTop),
                radiusFor(ICON_OUTER_RADIUS, atRight && atTop),
                radiusFor(ICON_OUTER_RADIUS, atRight && atBottom),
                radiusFor(ICON_OUTER_RADIUS, atLeft && atBottom)
            ].map(r => Math.max(0, r - lineWidth / 2));

            this._roundedRectPath(cr,
                x + lineWidth / 2,
                y + lineWidth / 2,
                w - lineWidth,
                h - lineWidth,
                outlineRadii
            );
            setColor(ICON_OUTLINE_ALPHA);
            cr.stroke();

            // Fill the hovered rect
            const isSelected = this._selection?.layoutIdx === layoutIdx &&
                this._selection?.rectIdx === rectIdx;

            if (isSelected && w > 2 * inset && h > 2 * inset) {
                this._roundedRectPath(cr,
                    x + inset,
                    y + inset,
                    w - 2 * inset,
                    h - 2 * inset,
                    [
                        radiusFor(ICON_FILL_RADIUS, atLeft && atTop),
                        radiusFor(ICON_FILL_RADIUS, atRight && atTop),
                        radiusFor(ICON_FILL_RADIUS, atRight && atBottom),
                        radiusFor(ICON_FILL_RADIUS, atLeft && atBottom)
                    ]
                );
                setColor(1);
                cr.fill();
            }
        });

        cr.$dispose();
    }

    /**
     * Adds a rectangle with (possibly) rounded corners to the current path.
     *
     * @param {object} cr the Cairo context.
     * @param {number} x
     * @param {number} y
     * @param {number} width
     * @param {number} height
     * @param {number[]} radii the corner radii: top-left, top-right,
     *      bottom-right and bottom-left.
     */
    _roundedRectPath(cr, x, y, width, height, radii) {
        const maxRadius = Math.max(0, Math.min(width, height) / 2);
        const [tl, tr, br, bl] = radii.map(r => Math.min(Math.max(0, r), maxRadius));

        cr.newSubPath();
        cr.arc(x + width - tr, y + tr, tr, -Math.PI / 2, 0);
        cr.arc(x + width - br, y + height - br, br, 0, Math.PI / 2);
        cr.arc(x + bl, y + height - bl, bl, Math.PI / 2, Math.PI);
        cr.arc(x + tl, y + tl, tl, Math.PI, 3 * Math.PI / 2);
        cr.closePath();
    }

    _setVisibility(visibility) {
        if (this._visibility === visibility)
            return;

        this._visibility = visibility;

        this.opacity = 255;
        this.reactive = true;


        let positions = [
            0,
            this._container.get_theme_node().get_padding(St.Side.BOTTOM) +
                this.get_theme_node().get_padding(St.Side.BOTTOM),
            this.height
        ];

        this.remove_all_transitions();

        this.ease({
            translation_y: positions[visibility],
            duration: 250,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onComplete: () => {
                this.opacity = this._visibility !== LayoutPickerVisibility.HIDDEN ? 255 : 0;
                this.reactive = this._visibility !== LayoutPickerVisibility.HIDDEN;

                // once picker is fully shown onMoving might not be able to update tile type
                // for situations like no cursor update after picker is fully shown.
                // this could causes incorrect tile type shown.
                if (this._visibility === LayoutPickerVisibility.SHOWN) {
                    let [curX, curY] = global.get_pointer();
                    this._updateSelection(curX, curY);
                }
            }

        });
    }

    onMoving(curX, curY, monitorIndex = global.display.get_current_monitor()) {
        if (this._dragging === false)
            return;

        this._updateAllocation(monitorIndex);

        let [w, h] = this.get_size();
        let [mx, my_] = this.get_transformed_position();

        const themeNode = this.get_theme_node();
        let paddingLeft = themeNode.get_padding(St.Side.LEFT);
        let paddingRight = themeNode.get_padding(St.Side.RIGHT);
        let paddingBottom = this.get_theme_node().get_padding(St.Side.BOTTOM);

        const monitorArea = Main.layoutManager.monitors[monitorIndex];
        const area = this._getArea(monitorIndex);

        // Use monitorArea.y as the lower bound instead of area.y so the picker
        // also reveals while the cursor is over a chrome such as the top bar.
        if (
            curY >= monitorArea.y &&
            curY <= area.y + h - paddingBottom &&
            curX >= mx + paddingLeft &&
            curX <= mx + w - paddingRight
        )
            this._setVisibility(LayoutPickerVisibility.SHOWN);
        else
            this._setVisibility(LayoutPickerVisibility.PEAK);

        if (this._visibility === LayoutPickerVisibility.SHOWN)
            this._updateSelection(curX, curY);
        else
            this._resetSelection();
    }

    onMoveStarted() {
        if (!this.isAvailable())
            return;

        this._dragging = true;
        this._resetSelection();
        this._setVisibility(LayoutPickerVisibility.PEAK);
    }

    onMoveFinished() {
        this._dragging = false;
        this._resetSelection();
        this._setVisibility(LayoutPickerVisibility.HIDDEN);
    }

    _resetSelection() {
        this._setSelection(null);
    }

    _setSelection(selection) {
        const old = this._selection;
        const same = old === selection ||
            old?.layoutIdx === selection?.layoutIdx && old?.rectIdx === selection?.rectIdx;

        if (same)
            return;

        this._selection = selection;

        this._areas[old?.layoutIdx]?.queue_repaint();
        this._areas[selection?.layoutIdx]?.queue_repaint();
    }

    _updateSelection(curX, curY) {
        let selection = null;

        for (const [layoutIdx, area] of this._areas.entries()) {
            const [x, y] = area.get_transformed_position();
            const [w, h] = area.get_size();

            if (!w || !h || curX < x || curX > x + w || curY < y || curY > y + h)
                continue;

            // Map the pointer onto the layout and pick the rect under it.
            // If the layout doesn't cover that point, pick the closest rect.
            const relX = (curX - x) / w;
            const relY = (curY - y) / h;
            const rects = this._layouts[layoutIdx].rects;
            const distance = r => Math.hypot(
                Math.max(r.x - relX, 0, relX - (r.x + r.width)),
                Math.max(r.y - relY, 0, relY - (r.y + r.height))
            );
            let rectIdx = 0;
            let minDistance = Infinity;

            rects.forEach((r, idx) => {
                const d = distance(r);
                if (d < minDistance) {
                    minDistance = d;
                    rectIdx = idx;
                }
            });

            selection = { layoutIdx, rectIdx };
            break;
        }

        this._setSelection(selection);
    }

    _getArea(monitorIndex) {
        const monitorArea = Main.layoutManager.monitors[monitorIndex];

        if (monitorArea.inFullscreen)
            return monitorArea;

        const activeWs = global.workspace_manager.get_active_workspace();
        return activeWs.get_work_area_for_monitor(monitorIndex);
    }

    _updateAllocation(monitorIndex) {
        // The current monitor can already be gone (e.g. when the last monitor
        // is removed during shutdown), so make sure it still exists before
        // asking Mutter for its work area.
        if (!Main.layoutManager.monitors[monitorIndex])
            return;

        const area = this._getArea(monitorIndex);

        if (area === null)
            return;

        const [, natWidth] = this.get_preferred_width(-1);
        const [, natHeight] = this.get_preferred_height(-1);

        const targetX = Math.round(area.x + (area.width - natWidth) / 2);
        const targetY = Math.round(area.y - natHeight);

        if (targetX === this.x && targetY === this.y)
            return;

        this.set_position(targetX, targetY);

        this.remove_all_transitions();

        this._visibility = LayoutPickerVisibility.HIDDEN;
        this.translation_y = 0;
        this.opacity = 0;
        this.reactive = false;
    }

    _addChrome() {
        Main.layoutManager.addChrome(this, {
            affectsStruts: false,
            trackFullscreen: false
        });
    }

    _untrackChrome() {
        Main.layoutManager.untrackChrome(this);
    }

    destroy() {
        this._untrackChrome();

        if (this._settingsChangedId) {
            Settings.disconnect(this._settingsChangedId);
            this._settingsChangedId = 0;
        }

        global.display.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);

        super.destroy();
    }
});
