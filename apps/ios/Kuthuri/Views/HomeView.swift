import SwiftUI

// Home feed: recently published listings plus entry points to Search and
// the sign-in flow. Data comes from GET /api/v1/listings.
struct HomeView: View {
    @EnvironmentObject var session: AppSession
    @State private var listings: [Listing] = []
    @State private var isLoading = false
    @State private var errorMessage: String?

    var body: some View {
        List {
            KuthuriCard {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Find a place in Bangladesh")
                        .font(KuthuriFonts.bold(22))
                        .foregroundStyle(KuthuriColors.bottleGreen)
                    Text("Rent a home or browse properties for sale.")
                        .font(KuthuriFonts.regular(14))
                        .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.7))
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)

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
        .navigationTitle("Kuthuri")
        .navigationDestination(for: Listing.self) { listing in
            ListingDetailView(listing: listing)
        }
        .task {
            await load()
        }
    }

    private func load() async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }
        do {
            let page = try await session.api.listListings(SearchQuery(perPage: 10))
            listings = page.items
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}

// One listing row inside a 20 pt elevated card.
struct ListingRow: View {
    let listing: Listing

    var body: some View {
        KuthuriCard {
            VStack(alignment: .leading, spacing: 6) {
                Text(listing.title)
                    .font(KuthuriFonts.semibold(16))
                    .foregroundStyle(KuthuriColors.bottleGreen)
                Text("\(listing.area) · \(listing.beds) beds \(listing.baths) baths")
                    .font(KuthuriFonts.regular(13))
                    .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.7))
                Text(formatPrice(listing.priceBdt, kind: listing.kind))
                    .font(KuthuriFonts.bold(15))
                    .foregroundStyle(KuthuriColors.terracotta)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func formatPrice(_ price: Int, kind: String) -> String {
        let formatted = NumberFormatter.localizedString(from: NSNumber(value: price), number: .decimal)
        return kind == "rent" ? "BDT \(formatted)/month" : "BDT \(formatted)"
    }
}

#Preview {
    HomeView()
        .environmentObject(AppSession())
}
