/**
 * Helper classes / enums for the settings.xml used in the extension files
 * *and* prefs files
 */

/**
 * A Singleton providing access to the settings.
 */
export class Settings {
    static _settings;
    static _extension;

    static initialize(gioSettings, extension = null) {
        this._settings = gioSettings;
        this._extension = extension;
    }

    static destroy() {
        this._settings = null;
        this._extension = null;
    }

    static getExtension() {
        return this._extension;
    }

    /**
     * @returns {import("./dependencies/gi.js").Gio.Settings} the Gio.Settings object.
     */
    static getGioObject() {
        return this._settings;
    }

    /**
     * Listens for the change of a setting.
     *
     * @param {string} key a settings key.
     * @param {*} func function to call when the setting changed.
     */
    static changed(key, func) {
        return this._settings.connect(`changed::${key}`, func);
    }

    static disconnect(id) {
        this._settings.disconnect(id);
    }

    /**
     * Getters
     */

    static getEnum(key) {
        return this._settings.get_enum(key);
    }

    static getString(key) {
        return this._settings.get_string(key);
    }

    static getStrv(key) {
        return this._settings.get_strv(key);
    }

    static getInt(key) {
        return this._settings.get_int(key);
    }

    static getBoolean(key) {
        return this._settings.get_boolean(key);
    }

    static getValue(key) {
        return this._settings.get_value(key);
    }

    static getUserValue(key) {
        return this._settings.get_user_value(key);
    }

    /**
     * Setters
     */

    static setEnum(key, value) {
        this._settings.set_enum(key, value);
    }

    static setString(key, value) {
        this._settings.set_string(key, value);
    }

    static setStrv(key, value) {
        this._settings.set_strv(key, value);
    }

    static setInt(key, value) {
        this._settings.set_int(key, value);
    }

    static setBoolean(key, value) {
        this._settings.set_boolean(key, value);
    }

    static setValue(key, value) {
        return this._settings.set_value(key, value);
    }

    static reset(key) {
        this._settings.reset(key);
    }
}

/**
 * A Singleton providing access to the shortcut keys except the
 * ones related to the Layouts.
 */
export class Shortcuts {
    /**
     * @returns {string[]} the settings keys for the shortcuts in the same
     *      order as they appear in the preference window.
     */
    static getAllKeys() {
        return [
            'toggle-tiling-popup',
            'tile-edit-mode',
            'auto-tile',
            'toggle-always-on-top',
            'tile-maximize',
            'tile-maximize-vertically',
            'tile-maximize-horizontally',
            'restore-window',
            'center-window',
            'tile-top-half',
            'tile-bottom-half',
            'tile-left-half',
            'tile-right-half',
            'tile-topleft-quarter',
            'tile-topright-quarter',
            'tile-bottomleft-quarter',
            'tile-bottomright-quarter',
            'tile-top-half-ignore-ta',
            'tile-bottom-half-ignore-ta',
            'tile-left-half-ignore-ta',
            'tile-right-half-ignore-ta',
            'tile-topleft-quarter-ignore-ta',
            'tile-topright-quarter-ignore-ta',
            'tile-bottomleft-quarter-ignore-ta',
            'tile-bottomright-quarter-ignore-ta',
            'debugging-show-tiled-rects',
            'debugging-free-rects'
        ];
    }
}

export class DynamicKeybindings {
    // Order comes from prefs
    static DISABLED = 0;
    static FOCUS = 1;
    static TILING_STATE = 2;
    static TILING_STATE_WINDOWS = 3;
    static FAVORITE_LAYOUT = 4;
}

export const FocusHint = Object.freeze({
    DISABLED: 0,
    ANIMATED_OUTLINE: 1,
    ANIMATED_UPSCALE: 2,
    STATIC_OUTLINE: 3
});

export const FocusHintOutlineStyle = Object.freeze({
    SOLID_BG: 0,
    BORDER: 1
});

export class MoveModes {
    // Order comes from prefs
    static EDGE_TILING = 0;
    static ADAPTIVE_TILING = 1;
    static FAVORITE_LAYOUT = 2;
    static IGNORE_TA = 3;
}

/**
 * Helpers for the activators of the move modes (e.g. 'Adaptive Tiling').
 * An activator is a list of tokens, which all need to be pressed while moving
 * a window to activate the mode. For example: ['ctrl', 'shift'] or ['rmb'].
 */
export class MoveModeActivator {
    /** The tokens in the order they're shown to the user. */
    static TOKENS = Object.freeze(['shift', 'ctrl', 'alt', 'super', 'rmb', 'mmb']);

    /** The gsettings keys ('as') of the activators in the order of MoveModes */
    static KEYS = Object.freeze({
        [MoveModes.ADAPTIVE_TILING]: 'move-adaptive-tiling-activator',
        [MoveModes.FAVORITE_LAYOUT]: 'move-favorite-layout-activator',
        [MoveModes.IGNORE_TA]: 'ignore-ta-activator'
    });

    /**
     * The deprecated gsettings keys ('i') of the activators. They map to the
     * new keys and are only kept around to migrate old settings.
     */
    static LEGACY_KEYS = Object.freeze({
        'move-adaptive-tiling-mod': 'move-adaptive-tiling-activator',
        'move-favorite-layout-mod': 'move-favorite-layout-activator',
        'ignore-ta-mod': 'ignore-ta-activator'
    });

    /** The meaning of the deprecated int values. 0 was 'Disabled'. */
    static LEGACY_VALUES = Object.freeze([[], ['ctrl'], ['alt'], ['rmb'], ['super']]);

    /**
     * @param {string[]} tokens
     * @returns {string[]} the unique, known tokens in the canonical order.
     */
    static sanitize(tokens) {
        return this.TOKENS.filter(t => tokens.includes(t));
    }

    /**
     * Converts the deprecated int settings to the new string array settings.
     * Only user-set values are migrated and the old keys are reset afterwards.
     *
     * @param {import("./dependencies/gi.js").Gio.Settings} settings
     */
    static migrateLegacySettings(settings) {
        for (const [oldKey, newKey] of Object.entries(this.LEGACY_KEYS)) {
            if (settings.get_user_value(oldKey) === null)
                continue;

            const tokens = this.LEGACY_VALUES[settings.get_int(oldKey)];
            if (tokens)
                settings.set_strv(newKey, tokens);

            settings.reset(oldKey);
        }
    }
}

/**
 * Helpers for the layouts shown in the 'Layout Picker' while moving a window.
 * The layouts are saved in the 'layout-picker-layouts' gsetting as an array of
 * JSON strings: { name: string, rects: { x, y, width, height }[] }. The rects
 * are relative to the work area (i.e. their values range from 0 to 1).
 */
export class LayoutPickerLayouts {
    static KEY = 'layout-picker-layouts';
    static MAX_RECTS = 16;

    /** Rects that match these shortcuts tile like the keyboard shortcuts do. */
    static TILE_SHORTCUTS = Object.freeze([
        ['tile-maximize', { x: 0, y: 0, width: 1, height: 1 }],
        ['tile-left-half', { x: 0, y: 0, width: 0.5, height: 1 }],
        ['tile-right-half', { x: 0.5, y: 0, width: 0.5, height: 1 }],
        ['tile-top-half', { x: 0, y: 0, width: 1, height: 0.5 }],
        ['tile-bottom-half', { x: 0, y: 0.5, width: 1, height: 0.5 }],
        ['tile-topleft-quarter', { x: 0, y: 0, width: 0.5, height: 0.5 }],
        ['tile-topright-quarter', { x: 0.5, y: 0, width: 0.5, height: 0.5 }],
        ['tile-bottomleft-quarter', { x: 0, y: 0.5, width: 0.5, height: 0.5 }],
        ['tile-bottomright-quarter', { x: 0.5, y: 0.5, width: 0.5, height: 0.5 }]
    ]);

    /**
     * @param {string[]} strv the raw gsetting value.
     * @returns {{name: string, rects: {x: number, y: number, width: number,
     *      height: number}[]}[]} the valid layouts.
     */
    static parse(strv) {
        const layouts = [];

        for (const str of strv) {
            let layout = null;

            try {
                layout = this.validate(JSON.parse(str));
            } catch {
                layout = null;
            }

            if (layout)
                layouts.push(layout);
        }

        return layouts;
    }

    /**
     * @param {{name: string, rects: object[]}[]} layouts
     * @returns {string[]} the value to save to the gsetting.
     */
    static serialize(layouts) {
        return layouts.map(({ name, rects }) => JSON.stringify({
            name,
            rects: rects.map(({ x, y, width, height }) => ({ x, y, width, height }))
        }));
    }

    /**
     * @param {object} layout a parsed layout.
     * @returns {{name: string, rects: object[]}|null} a cleaned up copy of
     *      the layout or null, if the layout is invalid.
     */
    static validate(layout) {
        if (!layout || typeof layout !== 'object' || !Array.isArray(layout.rects))
            return null;

        const isRatio = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
        const rects = [];

        for (const rect of layout.rects.slice(0, this.MAX_RECTS)) {
            if (!rect || typeof rect !== 'object')
                return null;

            const { x, y, width, height } = rect;
            if (!isRatio(x) || !isRatio(y) || !isRatio(width) || !isRatio(height))
                return null;

            if (width <= 0 || height <= 0 || x + width > 1.001 || y + height > 1.001)
                return null;

            rects.push({ x, y, width, height });
        }

        if (!rects.length)
            return null;

        return {
            name: typeof layout.name === 'string' ? layout.name : '',
            rects
        };
    }

    /**
     * @param {{x: number, y: number, width: number, height: number}} rect
     * @returns {string|null} the tiling shortcut the rect corresponds to.
     */
    static getTileShortcut(rect) {
        const equals = (a, b) => Math.abs(a - b) < 0.001;
        const match = this.TILE_SHORTCUTS.find(([, r]) =>
            equals(r.x, rect.x) && equals(r.y, rect.y) &&
            equals(r.width, rect.width) && equals(r.height, rect.height));

        return match ? match[0] : null;
    }
}

export class Orientation {
    static H = 1;
    static V = 2;
}

export class Direction {
    static N = 1;
    static E = 2;
    static S = 4;
    static W = 8;

    static opposite(dir) {
        let opposite = 0;
        if (dir & this.N)
            opposite |= this.S;
        if (dir & this.S)
            opposite |= this.N;
        if (dir & this.W)
            opposite |= this.E;
        if (dir & this.E)
            opposite |= this.W;

        return opposite;
    }
}

// Classes for the layouts:
// See src/prefs/layoutsPrefs.js for details on layouts.
export class Layout {
    /**
     * @param {object} layout is the parsed object from the layouts file.
     */
    constructor(layout = null) {
        this._name = layout?._name ?? '';
        this._items = layout?._items ?? [];
    }

    /**
     * @returns {string}
     */
    getName() {
        return this._name;
    }

    /**
     * @param {string} name
     */
    setName(name) {
        this._name = name;
    }

    /**
     * @param {number} index
     * @returns {LayoutItem}
     */
    getItem(index) {
        return this._items[index];
    }

    /**
     * @param {LayoutItem|null} item
     * @returns {LayoutItem} the added item.
     */
    addItem(item = null) {
        item = item ?? new LayoutItem();
        this._items.push(item);
        return item;
    }

    /**
     * @param {number} index
     * @returns {LayoutItem|null} the removed item.
     */
    removeItem(index) {
        return this._items.splice(index, 1)[0];
    }

    /**
     * @param {boolean} filterOutEmptyRects
     * @returns {LayoutItem[]}
     */
    getItems(filterOutEmptyRects = true) {
        return filterOutEmptyRects
            ? this._items.filter(i => Object.keys(i.rect).length === 4)
            : this._items;
    }

    /**
     * @param {LayoutItem[]} items
     */
    setItems(items) {
        this._items = items;
    }

    /**
     * @param {boolean} filterOutEmptyRects
     * @returns {number}
     */
    getItemCount(filterOutEmptyRects = false) {
        return filterOutEmptyRects
            ? this.getItems().length
            : this._items.length;
    }

    /**
     * @returns {[boolean, string, number]} whether the layout has valid rects and
     *      a potential error message.
     */
    validate() {
        const rects = this.getItems().map(i => i.rect);
        if (!rects.length)
            return [false, 'No valid rectangles defined.', -1];

        const getOverlapArea = (r1, r2) => {
            return Math.max(0, Math.min(r1.x + r1.width, r2.x + r2.width) - Math.max(r1.x, r2.x)) *
                    Math.max(0, Math.min(r1.y + r1.height, r2.y + r2.height) - Math.max(r1.y, r2.y));
        };

        for (let i = 0; i < rects.length; i++) {
            const rect = rects[i];

            if (rect.width <= 0 || rect.width > 1)
                return [false, `Rectangle ${i} has an invalid width.`, i];

            if (rect.height <= 0 || rect.height > 1)
                return [false, `Rectangle ${i} has an invalid height.`, i];

            if (rect.x < 0 || rect.y < 0 || rect.x + rect.width > 1 || rect.y + rect.height > 1)
                return [false, `Rectangle ${i} extends beyond the screen.`, i];

            for (let j = i + 1; j < rects.length; j++) {
                if (getOverlapArea(rect, rects[j]) !== 0)
                    return [false, `Rectangles ${i} and ${j} overlap.`, j];
            }
        }

        return [true, '', -1];
    }
}

var LayoutItem = class LayoutItem {
    constructor() {
        this.rect = {};
        this.appId = null;
        this.loopType = null;
    }
};
