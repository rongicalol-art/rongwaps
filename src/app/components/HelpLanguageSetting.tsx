import { SettingsDropdownPicker } from '../../lib/widgets';
import { flushPendingPersist } from '../../store/useAppStore';
import { chooseHelpLanguage, helpLanguage } from '../../services/helpLanguage';
import { HELP_LANGUAGES } from '../../utils/helpText';

/** The language of the app, its dictionary and its explanations. Choosing one starts the app again in it. */
export function HelpLanguageSetting() {
  return (
    <div className="px-2">
      <SettingsDropdownPicker
        label="App language"
        ariaLabel="App language"
        value={helpLanguage}
        options={HELP_LANGUAGES.map(({ value, label }) => ({ value, label }))}
        onChange={(language) => void flushPendingPersist().finally(() => chooseHelpLanguage(language))}
      />
      <p className="mt-2 text-xs font-bold text-ui-muted-strong">Indonesian, Vietnamese: menus, dictionary, words and Book 2. Test explanations and the lessons of the other books are still in English.</p>
    </div>
  );
}
