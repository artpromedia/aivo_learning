import ManagedSettings

/**
 * AIVO Focus shield actions (design doc 08):
 *  - primary "Keep going" → .close: the shielded app closes and the learner
 *    lands back where they can return to AIVO — the supportive path.
 *  - secondary "Ask an adult" → .defer: the shield stays up unchanged; the
 *    adult-release path lives in the app (server-verified), never here.
 *
 * The shield is NEVER dismissed from this extension — .none is deliberately
 * unused. Releases happen only through the app's verified release flows.
 *
 * PRIVACY: the received tokens are opaque and are not stored or logged.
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
