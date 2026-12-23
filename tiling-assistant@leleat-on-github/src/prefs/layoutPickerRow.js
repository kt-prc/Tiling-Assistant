import { Adw, GObject } from '../dependencies/prefs/gi.js';
import { _ } from '../dependencies/prefs.js';

/**
 * 1 LayoutPickerRow represents 1 layout of the Layout Picker in the preference
 * window. It shows a small preview of the layout's rects, its name and buttons
 * to reorder or remove the layout. It's only instanced by layoutPickerPrefs.js.
 */
export const LayoutPickerRow = GObject.registerClass({
    GTypeName: 'LayoutPickerRow',
    Template: import.meta.url.replace(/prefs\/(.*)\.js$/, 'ui/$1.ui'),
    InternalChildren: ['preview', 'upButton', 'downButton', 'removeButton'],
    Signals: {
        // The param is the direction: -1 to move up, 1 to move down
        'move-requested': { param_types: [GObject.TYPE_INT] },
        'remove-requested': {}
    }
}, class LayoutPickerRow extends Adw.ActionRow {
    /**
     * @param {{name: string, rects: {x: number, y: number, width: number,
     *      height: number}[]}} layout the layout this row represents.
     * @param {boolean} isFirst whether this is the first row.
     * @param {boolean} isLast whether this is the last row.
     */
    _init(layout, isFirst, isLast) {
        super._init();

        this._layout = layout;

        // Translators: Fallback name of a layout in the Layout Picker settings
        this.set_title(layout.name || _('Nameless Layout'));

        this._upButton.set_sensitive(!isFirst);
        this._downButton.set_sensitive(!isLast);

        this._preview.set_draw_func(this._drawPreview.bind(this));
    }

    /**
     * @returns {{name: string, rects: object[]}} the layout of this row.
     */
    getLayout() {
        return this._layout;
    }

    _onUpButtonClicked() {
        this.emit('move-requested', -1);
    }

    _onDownButtonClicked() {
        this.emit('move-requested', 1);
    }

    _onRemoveButtonClicked() {
        this.emit('remove-requested');
    }

    _drawPreview(drawingArea, cr, width, height) {
        const color = drawingArea.get_color();
        const setColor = alpha => cr.setSourceRGBA(
            color.red, color.green, color.blue, color.alpha * alpha);
        const roundedRect = (x, y, w, h, r) => {
            r = Math.min(r, w / 2, h / 2);
            cr.newSubPath();
            cr.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
            cr.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
            cr.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
            cr.arc(x + r, y + r, r, Math.PI, 3 * Math.PI / 2);
            cr.closePath();
        };

        // The outline of the screen
        cr.setLineWidth(1);
        roundedRect(0.5, 0.5, width - 1, height - 1, 3);
        setColor(0.35);
        cr.stroke();

        // The rects of the layout with a small gap in between them
        const gap = 1.5;
        this._layout.rects.forEach(rect => {
            const x = rect.x * width + gap;
            const y = rect.y * height + gap;
            const w = rect.width * width - 2 * gap;
            const h = rect.height * height - 2 * gap;

            if (w <= 0 || h <= 0)
                return;

            roundedRect(x, y, w, h, 1.5);
            setColor(0.6);
            cr.fill();
        });

        cr.$dispose();
    }
});
