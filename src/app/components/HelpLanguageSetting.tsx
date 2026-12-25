import { SettingsDropdownPicker } from '../../lib/widgets';
import { chooseHelpLanguage, helpLanguage } from '../../services/helpLanguage';
import { HELP_LANGUAGES } from '../../utils/helpText';

/** The language of meanings and explanations. Choosing one starts the app again in it. */
export function HelpLanguageSetting() {
  return (
    <div className="px-2">
      <SettingsDropdownPicker
        label="Meanings and explanations"
        ariaLabel="Language of meanings and explanations"
        value={helpLanguage}
        options={HELP_LANGUAGES.map(({ value, label }) => ({ value, label }))}
        onChange={chooseHelpLanguage}
      />
      <p className="mt-2 text-xs font-bold text-ui-muted-strong">Indonesian, Vietnamese: Book 2 lessons and Book 1 words. Tests and the dictionary stay in English.</p>
    </div>
  );
}
