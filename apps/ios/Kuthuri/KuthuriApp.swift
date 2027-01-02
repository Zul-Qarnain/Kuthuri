import SwiftUI

@main
struct KuthuriApp: App {
    @StateObject private var session = AppSession()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(session)
                .tint(KuthuriColors.bottleGreen)
        }
    }
}

// Holds the shared API client and the signed-in user for the whole app.
final class AppSession: ObservableObject {
    let api = ApiClient()

    @Published var currentUser: User?

    var isSignedIn: Bool { currentUser != nil }

    func signOut() {
        currentUser = nil
        api.accessToken = nil
        api.refreshToken = nil
    }
}

// Chooses the entry screen based on sign-in state.
struct RootView: View {
    @EnvironmentObject var session: AppSession

    var body: some View {
        if session.isSignedIn {
            TabView {
                NavigationStack {
                    HomeView()
                }
                .tabItem {
                    Label("Home", systemImage: "house")
                }

                NavigationStack {
                    SearchView()
                }
                .tabItem {
                    Label("Search", systemImage: "magnifyingglass")
                }

                NavigationStack {
                    FavoritesView()
                }
                .tabItem {
                    Label("Favorites", systemImage: "heart")
                }

                NavigationStack {
                    MessagesView()
                }
                .tabItem {
                    Label("Messages", systemImage: "message")
                }

                NavigationStack {
                    NotificationsView()
                }
                .tabItem {
                    Label("Notifications", systemImage: "bell")
                }
            }
        } else {
            NavigationStack {
                LoginView()
            }
        }
    }
}
