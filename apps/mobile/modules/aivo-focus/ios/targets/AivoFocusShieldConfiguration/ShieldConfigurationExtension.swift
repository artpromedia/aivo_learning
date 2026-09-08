import ManagedSettings
import ManagedSettingsUI
import UIKit

/**
 * AIVO Focus shield appearance (design doc 08 / board 1e):
 *  - navy #1A1A2E background (solid brand navy, not a blur),
 *  - AIVO wordmark as the title (brand constant, identical in every locale),
 *  - supportive subtitle "Focus Mode 🎯" — supportive copy only, never
 *    punitive language,
 *  - primary button "Keep going" (.close: the shielded app closes and the
 *    learner lands on the Home Screen — no shield action can launch AIVO,
 *    so the copy promises no more than that),
 *  - secondary button "Ask an adult nearby" (.defer: the shield stays; the
 *    tap is recorded for the app to pick up later, nothing is sent anywhere
 *    — audit F13: the copy describes the real effect, physical help).
 *
 * Button/subtitle strings come from the extension bundle's localized
 * strings ({en,ja,fr,pt,de}.lproj/Localizable.strings — kept in lockstep
 * with the app's supported locales); `value:` carries the canonical English
 * so a missing catalog can never blank the shield.
 *
 * PRIVACY: this extension renders system-provided shield context only; it
 * never reads, stores, or logs which app was being opened.
 */
class ShieldConfigurationExtension: ShieldConfigurationDataSource {
  /// Brand navy #1A1A2E (design doc 08).
  private let navy = UIColor(red: 0x1A / 255.0, green: 0x1A / 255.0, blue: 0x2E / 255.0, alpha: 1.0)
  /// Brand purple #7C3AED (matches the app's notification accent).
  private let purple = UIColor(red: 0x7C / 255.0, green: 0x3A / 255.0, blue: 0xED / 255.0, alpha: 1.0)

  private func localized(_ key: String, _ englishValue: String, _ comment: String) -> String {
    NSLocalizedString(key, value: englishValue, comment: comment)
  }

  private func brandedConfiguration() -> ShieldConfiguration {
    ShieldConfiguration(
      backgroundBlurStyle: nil,
      backgroundColor: navy,
      icon: nil,
      title: ShieldConfiguration.Label(text: "AIVO", color: .white),
      subtitle: ShieldConfiguration.Label(
        text: localized("focus.shield.subtitle", "Focus Mode 🎯", "Shield subtitle while Focus is on"),
        color: .white
      ),
      primaryButtonLabel: ShieldConfiguration.Label(
        text: localized("focus.shield.primary", "Keep going", "Shield primary button: return to learning"),
        color: .white
      ),
      primaryButtonBackgroundColor: purple,
      secondaryButtonLabel: ShieldConfiguration.Label(
        text: localized(
          "focus.shield.secondary",
          "Ask an adult nearby",
          "Shield secondary button: the shield stays up; help is the adult physically present"
        ),
        color: .white
      )
    )
  }

  override func configuration(shielding application: Application) -> ShieldConfiguration {
    brandedConfiguration()
  }

  override func configuration(
    shielding application: Application,
    in category: ActivityCategory
  ) -> ShieldConfiguration {
    brandedConfiguration()
  }

  override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration {
    brandedConfiguration()
  }

  override func configuration(
    shielding webDomain: WebDomain,
    in category: ActivityCategory
  ) -> ShieldConfiguration {
    brandedConfiguration()
  }
}
