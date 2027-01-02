import SwiftUI

// Favorites screen: lists saved homes (GET /api/v1/favorites).
// Tapping a listing opens the detail view.
struct FavoritesView: View {
    @EnvironmentObject var session: AppSession
    @State private var listings: [Listing] = []
    @State private var isLoading = false
    @State private var errorMessage: String?

    var body: some View {
        List {
            if isLoading {
                ProgressView()
                    .frame(maxWidth: .infinity)
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
            } else if let message = errorMessage {
                Text(message)
                    .font(KuthuriFonts.regular(14))
                    .foregroundStyle(KuthuriColors.terracotta)
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
            } else if listings.isEmpty {
                Text("No favorites yet")
                    .font(KuthuriFonts.semibold(16))
                    .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.7))
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
            } else {
                ForEach(listings) { listing in
                    NavigationLink(value: listing) {
                        ListingRow(listing: listing)
                    }
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
                }
            }
        }
        .listStyle(.plain)
        .background(KuthuriColors.cream)
        .navigationTitle("Favorites")
        .navigationDestination(for: Listing.self) { listing in
            ListingDetailView(listing: listing)
        }
        .task {
            await load()
        }
    }

    private func load() async {
        guard session.isSignedIn else { return }
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }
        do {
            let fetched = try await session.api.favorites()
            listings = fetched
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}

#Preview {
    NavigationStack {
        FavoritesView()
            .environmentObject(AppSession())
    }
}
