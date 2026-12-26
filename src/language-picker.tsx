import { modal, Picker } from "./dialog";
import { language, tr } from "./i18n";
export function LanguagePicker() {
  return (
    <div className="settingsLine">
      <span>{tr("Language")}</span>
      <Picker
        label={tr("Language")}
        value={language}
        choices={[
          { value: "en", label: "English" },
          { value: "pt-BR", label: "Português (Brasil)" },
        ]}
        onChange={async (value) => {
          if (value === language) return;
          if (
            !(await modal({
              title: tr("Change language?"),
              message: tr(
                "This reloads the page. Save changes and copy any drafts first.",
              ),
              action: tr("Reload"),
              cancel: true,
            }))
          )
            return;
          document.cookie =
            "forma_language=" +
            value +
            "; Path=/; Max-Age=31536000; SameSite=Lax";
          location.reload();
        }}
      />
    </div>
  );
}
