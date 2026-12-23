import { Gio, GLib, GObject } from '../dependencies/prefs/gi.js';
import { _ } from '../dependencies/prefs.js';

import { Layout, LayoutPickerLayouts } from '../common.js';
import { LayoutPickerRow } from './layoutPickerRow.js';

/**
 * This class manages the layouts of the 'Layout Picker' (the menu revealed
 * while moving a window) on the preference side. It's only instanced by
 * prefs.js. The layouts are saved in the 'layout-picker-layouts' gsetting
 * (see LayoutPickerLayouts in common.js for the format). Each layout gets a
 * LayoutPickerRow in the 'Layout Picker' preference group. New layouts are
 * added via a menu with presets and the user defined layouts from the
 * 'Layouts' page.
 */
export default class {
    /**
     * @param {import("../dependencies/prefs/gi.js").Gio.Settings} settings
     * @param {import("../dependencies/prefs/gi.js").Gtk.Builder} builder
     */
    constructor(settings, builder) {
        this._settings = settings;
        this._rows = [];

        // The AdwPreferencesGroup the rows are added to
        this._group = builder.get_object('layout_picker_group');
        // The rows are only usable, if the picker is enabled
        this._enableSwitch = builder.get_object('enable_layout_picker');

        // The menu button to add a layout
        this._addButton = builder.get_object('add_layout_picker_layout_button');
        this._addButton.connect('notify::active', () => {
            if (this._addButton.get_active())
                this._updateAddMenu();
        });
        this._updateAddMenu();

        // The button to restore the default layouts
        this._resetButton = builder.get_object('reset_layout_picker_layouts_button');
        this._resetButton.connect('clicked', () => {
            this._settings.reset(LayoutPickerLayouts.KEY);
        });

        // The action for the menu items
        const actionGroup = new Gio.SimpleActionGroup();
        const addAction = new Gio.SimpleAction({
            name: 'add',
            parameter_type: new GLib.VariantType('s')
        });
        addAction.connect('activate', (action, param) => this._onAddActivated(param.unpack()));
        actionGroup.add_action(addAction);
        this._group.insert_action_group('layout-picker', actionGroup);

        this._settings.connect(`changed::${LayoutPickerLayouts.KEY}`, () => this._loadRows());
        this._loadRows();
    }

    /**
     * @returns {{id: string, name: string, rects: object[]}[]} the layouts
     *      the user can choose from.
     */
    static getPresets() {
        const rect = (x, y, width, height) => ({ x, y, width, height });
        const third = 1 / 3;

        return [
            {
                id: 'maximize',
                // Translators: A preset layout for the Layout Picker
                name: _('Maximize'),
                rects: [rect(0, 0, 1, 1)]
            },
            {
                id: 'halves-horizontal',
                // Translators: A preset layout for the Layout Picker: the left and right half
                name: _('Left / Right'),
                rects: [rect(0, 0, 0.5, 1), rect(0.5, 0, 0.5, 1)]
            },
            {
                id: 'halves-vertical',
                // Translators: A preset layout for the Layout Picker: the top and bottom half
                name: _('Top / Bottom'),
                rects: [rect(0, 0, 1, 0.5), rect(0, 0.5, 1, 0.5)]
            },
            {
                id: 'quarters',
                // Translators: A preset layout for the Layout Picker
                name: _('Quarters'),
                rects: [
                    rect(0, 0, 0.5, 0.5),
                    rect(0.5, 0, 0.5, 0.5),
                    rect(0, 0.5, 0.5, 0.5),
                    rect(0.5, 0.5, 0.5, 0.5)
                ]
            },
            {
                id: 'thirds-columns',
                // Translators: A preset layout for the Layout Picker: 3 columns
                name: _('Thirds (Columns)'),
                rects: [rect(0, 0, third, 1), rect(third, 0, third, 1), rect(2 * third, 0, third, 1)]
            },
            {
                id: 'thirds-rows',
                // Translators: A preset layout for the Layout Picker: 3 rows
                name: _('Thirds (Rows)'),
                rects: [rect(0, 0, 1, third), rect(0, third, 1, third), rect(0, 2 * third, 1, third)]
            },
            {
                id: 'two-thirds-left',
                // Translators: A preset layout for the Layout Picker: a wide left and a narrow right column
                name: _('Two Thirds / Third'),
                rects: [rect(0, 0, 2 * third, 1), rect(2 * third, 0, third, 1)]
            },
            {
                id: 'two-thirds-right',
                // Translators: A preset layout for the Layout Picker: a narrow left and a wide right column
                name: _('Third / Two Thirds'),
                rects: [rect(0, 0, third, 1), rect(third, 0, 2 * third, 1)]
            },
            {
                id: 'sixths',
                // Translators: A preset layout for the Layout Picker: a grid of 3 columns and 2 rows
                name: _('Sixths'),
                rects: [
                    rect(0, 0, third, 0.5),
                    rect(third, 0, third, 0.5),
                    rect(2 * third, 0, third, 0.5),
                    rect(0, 0.5, third, 0.5),
                    rect(third, 0.5, third, 0.5),
                    rect(2 * third, 0.5, third, 0.5)
                ]
            },
            {
                id: 'centered',
                // Translators: A preset layout for the Layout Picker: a centered column with 2/3 of the width
                name: _('Centered'),
                rects: [rect(third / 2, 0, 2 * third, 1)]
            }
        ];
    }

    /**
     * @returns {{name: string, rects: object[]}[]} the valid layouts the user
     *      defined on the 'Layouts' page.
     */
    _getCustomLayouts() {
        const path = GLib.build_filenamev([
            GLib.get_user_config_dir(),
            'tiling-assistant',
            'layouts.json'
        ]);

        let parsed = [];

        try {
            const [success, contents] = GLib.file_get_contents(path);
            if (success && contents.length)
                parsed = JSON.parse(new TextDecoder().decode(contents));
        } catch {
            return [];
        }

        if (!Array.isArray(parsed))
            return [];

        const layouts = [];

        parsed.forEach(obj => {
            const layout = new Layout(obj);
            const [ok] = layout.validate();
            if (!ok)
                return;

            const candidate = LayoutPickerLayouts.validate({
                name: layout.getName(),
                rects: layout.getItems().map(item => item.rect)
            });

            if (candidate)
                layouts.push(candidate);
        });

        return layouts;
    }

    _updateAddMenu() {
        const menu = new Gio.Menu();
        const addItem = (section, label, target) => {
            const item = new Gio.MenuItem();
            item.set_label(label);
            item.set_action_and_target_value('layout-picker.add', new GLib.Variant('s', target));
            section.append_item(item);
        };

        const presets = new Gio.Menu();
        this.constructor.getPresets().forEach(preset => {
            addItem(presets, preset.name, `preset:${preset.id}`);
        });
        // Translators: A section in the menu to add a layout to the Layout Picker
        menu.append_section(_('Presets'), presets);

        this._customLayouts = this._getCustomLayouts();
        if (this._customLayouts.length) {
            const custom = new Gio.Menu();
            this._customLayouts.forEach((layout, idx) => {
                addItem(custom, layout.name || _('Nameless Layout'), `custom:${idx}`);
            });
            // Translators: A section in the menu to add a layout to the Layout Picker. It lists the layouts the user defined on the 'Layouts' page
            menu.append_section(_('Your Layouts'), custom);
        }

        this._addButton.set_menu_model(menu);
    }

    _onAddActivated(target) {
        const [type, id] = target.split(':');
        let layout = null;

        if (type === 'preset')
            layout = this.constructor.getPresets().find(p => p.id === id) ?? null;
        else if (type === 'custom')
            layout = this._customLayouts?.[parseInt(id)] ?? null;

        if (!layout)
            return;

        const layouts = this._getLayouts();
        layouts.push({ name: layout.name, rects: layout.rects });
        this._saveLayouts(layouts);
    }

    _getLayouts() {
        return LayoutPickerLayouts.parse(this._settings.get_strv(LayoutPickerLayouts.KEY));
    }

    _saveLayouts(layouts) {
        this._settings.set_strv(LayoutPickerLayouts.KEY, LayoutPickerLayouts.serialize(layouts));
    }

    _loadRows() {
        this._rows.forEach(row => this._group.remove(row));
        this._rows = [];

        const layouts = this._getLayouts();

        layouts.forEach((layout, idx) => {
            const row = new LayoutPickerRow(layout, idx === 0, idx === layouts.length - 1);

            row.connect('move-requested', (r, direction) => {
                const current = this._getLayouts();
                const from = this._rows.indexOf(r);
                const to = from + direction;
                if (from === -1 || to < 0 || to >= current.length)
                    return;

                [current[from], current[to]] = [current[to], current[from]];
                this._saveLayouts(current);
            });

            row.connect('remove-requested', r => {
                const current = this._getLayouts();
                const i = this._rows.indexOf(r);
                if (i === -1 || i >= current.length)
                    return;

                current.splice(i, 1);
                this._saveLayouts(current);
            });

            this._enableSwitch.bind_property('active', row, 'sensitive',
                GObject.BindingFlags.SYNC_CREATE);

            this._group.add(row);
            this._rows.push(row);
        });
    }
}
