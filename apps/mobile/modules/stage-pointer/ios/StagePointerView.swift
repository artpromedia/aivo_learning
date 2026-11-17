import ExpoModulesCore
import UIKit

public final class StagePointerModule: Module {
  public func definition() -> ModuleDefinition {
    Name("StagePointer")
    View(StagePointerView.self) { Events("onPointerSample") }
  }
}

final class StagePointerView: ExpoView {
  let onPointerSample = EventDispatcher()
  private var identifiers: [ObjectIdentifier: Int] = [:]
  private var serial = 0
  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    isMultipleTouchEnabled = true
    NotificationCenter.default.addObserver(self, selector: #selector(cancelAll), name: UIApplication.willResignActiveNotification, object: nil)
  }
  deinit { NotificationCenter.default.removeObserver(self) }
  @objc private func cancelAll() {
    for id in identifiers.values { onPointerSample(["phase": "cancel", "pointerId": id, "pointerType": "unknown", "samples": []]) }
    identifiers.removeAll()
  }
  override func didMoveToWindow() { super.didMoveToWindow(); if window == nil { cancelAll() } }
  private func emit(_ touches: Set<UITouch>, event: UIEvent?, phase: String) {
    for touch in touches {
      let key = ObjectIdentifier(touch)
      if phase == "down" { serial += 1; identifiers[key] = serial }
      guard let id = identifiers[key] else { continue }
      let samples = (event?.coalescedTouches(for: touch) ?? [touch]).map { sample -> [String: Any] in
        let p = sample.location(in: self)
        var result: [String: Any] = ["x": p.x, "y": p.y, "tMs": sample.timestamp * 1000]
        if sample.maximumPossibleForce > 0 { result["pressure"] = min(1, max(0, sample.force / sample.maximumPossibleForce)) }
        return result
      }
      let kind = touch.type == .pencil ? "pen" : touch.type == .direct ? "touch" : touch.type == .indirectPointer ? "mouse" : "unknown"
      // UIKit does not report an eraser tool: do not invent one from pressure/size.
      onPointerSample(["phase": phase, "pointerId": id, "pointerType": kind, "eraser": false, "samples": samples])
      if phase == "up" || phase == "cancel" { identifiers.removeValue(forKey: key) }
    }
  }
  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) { emit(touches, event: event, phase: "down") }
  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) { emit(touches, event: event, phase: "move") }
  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) { emit(touches, event: event, phase: "up") }
  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) { emit(touches, event: event, phase: "cancel") }
}
