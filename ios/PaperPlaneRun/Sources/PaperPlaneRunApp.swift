import SwiftUI

@main
struct PaperPlaneRunApp: App {
    var body: some Scene {
        WindowGroup {
            GameView()
                .ignoresSafeArea()
                .statusBarHidden(true)
                .persistentSystemOverlays(.hidden)
                // The slingshot is pulled down from anywhere, so a first swipe at an
                // edge belongs to the game and a second one to the system.
                .defersSystemGestures(on: .all)
        }
    }
}
