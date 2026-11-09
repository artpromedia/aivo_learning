import SwiftUI
import FamilyControls

/**
 * SwiftUI host for Apple's FamilyActivityPicker.
 *
 * The picker renders APP IDENTITIES on-device via system UI; the resulting
 * FamilyActivitySelection is opaque-token data that the module persists into
 * App Group storage (AivoFocusAppGroup.saveSelection) and summarizes as
 * counts. The identities never reach JS, logs, or the network.
 *
 * Presented modally with `isModalInPresentation` so the only exits are the
 * explicit Done / Cancel buttons — the module resolves or rejects exactly
 * once per presentation.
 */
@available(iOS 16.0, *)
struct FocusActivityPickerHost: View {
  @State var selection: FamilyActivitySelection
  let onDone: (FamilyActivitySelection) -> Void
  let onCancel: () -> Void

  var body: some View {
    NavigationView {
      FamilyActivityPicker(selection: $selection)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
          ToolbarItem(placement: .cancellationAction) {
            Button(
              NSLocalizedString(
                "focus.picker.cancel",
                value: "Cancel",
                comment: "Dismiss the app picker without saving"
              )
            ) {
              onCancel()
            }
          }
          ToolbarItem(placement: .confirmationAction) {
            Button(
              NSLocalizedString(
                "focus.picker.done",
                value: "Done",
                comment: "Save the picked apps for Focus shielding"
              )
            ) {
              onDone(selection)
            }
          }
        }
    }
    .navigationViewStyle(.stack)
  }
}
