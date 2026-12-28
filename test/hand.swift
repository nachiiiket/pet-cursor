// hand move x y | down | up | click x y | scroll n | key code [ctrl-alt]   A hand on the mouse, for the Mac test.
import CoreGraphics
import Foundation
let a = CommandLine.arguments, n = { (i: Int) in Double(a[i]) ?? 0 }
let now = CGEvent(source: nil)!.location
func mouse(_ t: CGEventType, _ p: CGPoint) { CGEvent(mouseEventSource: nil, mouseType: t, mouseCursorPosition: p, mouseButton: .left)!.post(tap: .cghidEventTap) }
switch a[1] {
case "path": // path steps ms x y : glides there
  let k = Int(n(2)), to = CGPoint(x: n(4), y: n(5)); let held = a.count > 6
  for i in 1...k { let f = Double(i) / Double(k); mouse(held ? .leftMouseDragged : .mouseMoved, CGPoint(x: now.x + (to.x - now.x) * f, y: now.y + (to.y - now.y) * f)); usleep(UInt32(n(3) * 1000)) }
case "click": let p = CGPoint(x: n(2), y: n(3)); mouse(.mouseMoved, p); usleep(100000); mouse(.leftMouseDown, p); usleep(60000); mouse(.leftMouseUp, p)
case "down": mouse(.leftMouseDown, now)
case "up": mouse(.leftMouseUp, now)
case "scroll": for _ in 0..<6 { CGEvent(scrollWheelEvent2Source: nil, units: .line, wheelCount: 1, wheel1: Int32(n(2)), wheel2: 0, wheel3: 0)!.post(tap: .cghidEventTap); usleep(50000) }
case "key": for d in [true, false] { let e = CGEvent(keyboardEventSource: nil, virtualKey: CGKeyCode(n(2)), keyDown: d)!; if a.count > 3 { e.flags = [.maskControl, .maskAlternate] }; e.post(tap: .cghidEventTap); usleep(60000) }
case "windows": // every window of the app: name, layer, place
  for w in CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as! [[String: Any]] where (w["kCGWindowOwnerName"] as? String) == "Purrr-sor" { let b = w["kCGWindowBounds"] as! [String: Double]; print(w["kCGWindowLayer"]!, Int(b["X"]!), Int(b["Y"]!), Int(b["Width"]!), Int(b["Height"]!)) }
default: break
}
