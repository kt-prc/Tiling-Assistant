import { Adw, Gdk, GObject, Gtk } from '../dependencies/prefs/gi.js';
import { _ } from '../dependencies/prefs.js';

import { MoveModeActivator } from '../common.js';
import { ShortcutListener } from './shortcutListener.js';

/**
 * A widget to set the activator of a move mode in the preference window. An
 * activator is any combination of the modifier keys (Shift, Ctrl, Alt, Super)
 * and the right or middle mouse button. It's an AdwActionRow with a label
 * showing the activator and a clear button. Clicking the row starts listening:
 * hold the wanted modifier keys and release one of them to save them. Pressing
 * the right or middle mouse button on the row saves the button together with
 * the modifier keys held at that moment.
 */
export const ActivatorListener = GObject.registerClass({
    GTypeName: 'ActivatorListener',
    Template: import.meta.url.replace(/prefs\/(.*)\.js$/, 'ui/$1.ui'),
    InternalChildren: ['activatorLabel', 'clearButton', 'eventKeyController']
}, class ActivatorListener extends Adw.ActionRow {
    /**
     * Only allow 1 active ActivatorListener at a time
     */
    static listener = null;

    /**
     * Starts listening for an activator.
     *
     * @param {ActivatorListener} activatorListener the new active listener.
     */
    static listen(activatorListener) {
        if (activatorListener === ActivatorListener.listener)
            return;

        ActivatorListener.stopListening();
        ShortcutListener.stopListening();

        ActivatorListener.listener = activatorListener;
        activatorListener._pending.clear();
        activatorListener._updateLabel();
    }

    /**
     * Stops listening for an activator. The keys pressed so far are saved.
     */
    static stopListening() {
        const listener = ActivatorListener.listener;
        if (!listener)
            return;

        ActivatorListener.listener = null;

        if (listener._pending.size)
            listener._setTokens([...listener._pending]);

        listener._pending.clear();
        listener._updateLabel();
    }

    /**
     * @param {number} keyval a Gdk keyval.
     * @returns {string|null} the activator token for a modifier key.
     */
    static tokenForKeyval(keyval) {
        switch (keyval) {
            case Gdk.KEY_Shift_L:
            case Gdk.KEY_Shift_R:
                return 'shift';
            case Gdk.KEY_Control_L:
            case Gdk.KEY_Control_R:
                return 'ctrl';
            case Gdk.KEY_Alt_L:
            case Gdk.KEY_Alt_R:
            case Gdk.KEY_Meta_L:
            case Gdk.KEY_Meta_R:
            case Gdk.KEY_ISO_Level3_Shift:
                return 'alt';
            case Gdk.KEY_Super_L:
            case Gdk.KEY_Super_R:
            case Gdk.KEY_Hyper_L:
            case Gdk.KEY_Hyper_R:
                return 'super';
            default:
                return null;
        }
    }

    /**
     * @param {number} state a Gdk.ModifierType state.
     * @returns {string[]} the activator tokens for the pressed modifiers.
     */
    static tokensForState(state) {
        const tokens = [];

        if (state & Gdk.ModifierType.SHIFT_MASK)
            tokens.push('shift');
        if (state & Gdk.ModifierType.CONTROL_MASK)
            tokens.push('ctrl');
        if (state & Gdk.ModifierType.ALT_MASK)
            tokens.push('alt');
        if (state & (Gdk.ModifierType.SUPER_MASK | Gdk.ModifierType.META_MASK))
            tokens.push('super');

        return tokens;
    }

    /**
     * @param {string} token an activator token.
     * @returns {string} the translated label for the token.
     */
    static getTokenLabel(token) {
        switch (token) {
            case 'shift':
                // Translators: The Shift key as part of a move mode activator
                return _('Shift');
            case 'ctrl':
                // Translators: The Ctrl key as part of a move mode activator
                return _('Ctrl');
            case 'alt':
                // Translators: The Alt key as part of a move mode activator
                return _('Alt');
            case 'super':
                // Translators: The Super key as part of a move mode activator
                return _('Super');
            case 'rmb':
                // Translators: The right mouse button as part of a move mode activator
                return _('RMB');
            case 'mmb':
                // Translators: The middle mouse button as part of a move mode activator
                return _('MMB');
            default:
                return token;
        }
    }

    _init(params) {
        super._init(params);

        this._tokens = [];
        this._pending = new Set();

        // Right or middle clicks on the row add the mouse button to the activator
        this._clickGesture = new Gtk.GestureClick({ button: 0 });
        this._clickGesture.connect('pressed', this._onButtonPressed.bind(this));
        this.add_controller(this._clickGesture);
    }

    initialize(key, settings) {
        this._key = key;
        this._settings = settings;

        this.connect('realize', () => this.get_root().add_controller(this._eventKeyController));

        this._tokens = MoveModeActivator.sanitize(this._settings.get_strv(key));
        this._settings.connect(`changed::${key}`, () => {
            this._tokens = MoveModeActivator.sanitize(this._settings.get_strv(key));
            this._updateLabel();
        });

        this._updateLabel();
    }

    /**
     * @returns {boolean} whether this row is listening for an activator.
     */
    get isListening() {
        return ActivatorListener.listener === this;
    }

    /**
     * @param {string[]} tokens
     * @returns {string} the tokens in a readable format, e.g. 'Ctrl + Shift'.
     */
    getLabelFor(tokens) {
        return MoveModeActivator.sanitize(tokens)
            .map(t => ActivatorListener.getTokenLabel(t))
            .join(' + ');
    }

    _setTokens(tokens) {
        this._tokens = MoveModeActivator.sanitize(tokens);
        this._settings.set_strv(this._key, this._tokens);
        this._updateLabel();
    }

    _updateLabel() {
        this._clearButton.set_sensitive(this._tokens.length > 0);

        if (this.isListening) {
            const pending = this.getLabelFor([...this._pending]);
            this._activatorLabel.set_label(pending
                // Translators: Shown while listening for the keys of a move mode activator. %s are the keys pressed so far
                ? _('Release to save: %s').replace('%s', pending)
                : _('Hold keys or right/middle click...')
            );
            return;
        }

        this._activatorLabel.set_label(this.getLabelFor(this._tokens) || _('Disabled'));
    }

    _onActivated() {
        this.isListening ? ActivatorListener.stopListening() : ActivatorListener.listen(this);
    }

    _onClearButtonClicked() {
        ActivatorListener.stopListening();
        this._setTokens([]);
    }

    _onButtonPressed(gesture) {
        if (!this.isListening)
            return;

        const button = gesture.get_current_button();
        const token = { 2: 'mmb', 3: 'rmb' }[button];
        if (!token)
            return;

        gesture.set_state(Gtk.EventSequenceState.CLAIMED);

        ActivatorListener.tokensForState(gesture.get_current_event_state())
            .forEach(t => this._pending.add(t));
        this._pending.add(token);

        ActivatorListener.stopListening();
    }

    _onKeyPressed(eventControllerKey, keyval) {
        if (!this.isListening)
            return Gdk.EVENT_PROPAGATE;

        const token = ActivatorListener.tokenForKeyval(keyval);
        if (token) {
            this._pending.add(token);
            this._updateLabel();
            return Gdk.EVENT_STOP;
        }

        switch (keyval) {
            case Gdk.KEY_BackSpace:
                this._pending.clear();
                ActivatorListener.stopListening();
                this._setTokens([]);
                return Gdk.EVENT_STOP;
            case Gdk.KEY_Escape:
                this._pending.clear();
                ActivatorListener.stopListening();
                return Gdk.EVENT_STOP;
        }

        // Only modifier keys can be part of an activator
        return Gdk.EVENT_STOP;
    }

    _onKeyReleased(eventControllerKey, keyval) {
        if (!this.isListening)
            return;

        if (ActivatorListener.tokenForKeyval(keyval) && this._pending.size)
            ActivatorListener.stopListening();
    }
});
