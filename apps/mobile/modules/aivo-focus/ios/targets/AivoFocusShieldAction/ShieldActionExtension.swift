import Foundation
import ManagedSettings

/**
 * AIVO Focus shield actions (design doc 08, audit F13):
 *  - primary "Keep going" → .close: the shielded app closes — the OS returns
 *    the learner to the Home Screen (NOT necessarily into AIVO; no shield
 *    action can launch another app). The supportive path.
 *  - secondary → .defer: the shield stays up unchanged. The ONLY real work
 *    this extension can do for "I need an adult" is record the tap durably
 *    in App Group storage; the AIVO app picks the marker up the next time it
 *    runs (reconcile) and routes a real, server-verified help/release flow.
 *    NOTHING is transmitted from here — extensions have no network — so the
 *    button copy (Localizable.strings) says "ask an adult NEARBY": physical
 *    help, not a sent message. Never label this action as if a request was
 *    delivered somewhere.
 *
 * The shield is NEVER dismissed from this extension — .none is deliberately
 * unused. Releases happen only through the app's verified release flows.
 *
 * PRIVACY: the received tokens are opaque and are not stored or logged; the
 * marker is a single timestamp with no app identity attached.
 */
class ShieldActionExtension: ShieldActionDelegate {
  private func respond(
    to action: ShieldAction,
    completionHandler: @escaping (ShieldActionResponse) -> Void
  ) {
    switch action {
    case .primaryButtonPressed:
      completionHandler(.close)
    case .secondaryButtonPressed:
      // Durable local record of the help tap (timestamp only). The app
      // surfaces it on its next run; until then the only real help is the
      // adult physically present — which is what the button copy says.
      AivoFocusAppGroup.recordAdultHelpRequested()
      completionHandler(.defer)
    @unknown default:
      completionHandler(.close)
    }
  }

  override func handle(
    action: ShieldAction,
    for application: ApplicationToken,
    completionHandler: @escaping (ShieldActionResponse) -> Void
  ) {
    respond(to: action, completionHandler: completionHandler)
  }

  override func handle(
    action: ShieldAction,
    for webDomain: WebDomainToken,
    completionHandler: @escaping (ShieldActionResponse) -> Void
  ) {
    respond(to: action, completionHandler: completionHandler)
  }

  override func handle(
    action: ShieldAction,
    for category: ActivityCategoryToken,
    completionHandler: @escaping (ShieldActionResponse) -> Void
  ) {
    respond(to: action, completionHandler: completionHandler)
  }
}
