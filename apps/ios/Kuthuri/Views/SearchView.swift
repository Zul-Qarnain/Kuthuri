import SwiftUI

// Search screen backed by GET /api/v1/listings with query filters
// (q, kind, property_type, min_price, max_price, beds, page).
struct SearchView: View {
    @EnvironmentObject var session: AppSession
    @State private var query = SearchQuery()
    @State private var searchText = ""
    @State private var kind: String? = nil
    @State private var listings: [Listing] = []
    @State private var total = 0
    @State private var isLoading = false
    @State private var errorMessage: String?

    private let kindOptions: [(label: String, value: String?)] = [
        (label: "Any", value: nil),
        (label: "Rent", value: "rent"),
        (label: "Sale", value: "sale"),
    ]

    var body: some View {
        VStack(spacing: KuthuriLayout.sectionSpacing) {
            // Search field
            HStack {
                Image(systemName: "magnifyingglass")
                    .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.6))
                TextField("Search by title, area, or keyword", text: $searchText)
                    .font(KuthuriFonts.regular(15))
                    .submitLabel(.search)
                    .onSubmit { search() }
            }
            .padding(KuthuriLayout.cardPadding)
            .background(KuthuriColors.cream)
            .clipShape(RoundedRectangle(cornerRadius: KuthuriLayout.cardRadius))

            // Kind filter
            Picker("Listing type", selection: Binding(
                get: { kind ?? "any" },
                set: { kind = $0 == "any" ? nil : $0 }
            )) {
                ForEach(kindOptions, id: \.label) { option in
                    Text(option.label).tag(option.value ?? "any")
                }
            }
            .pickerStyle(.segmented)

            if isLoading {
                ProgressView()
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else if let message = errorMessage {
                Text(message)
                    .font(KuthuriFonts.regular(14))
                    .foregroundStyle(KuthuriColors.terracotta)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                List {
                    Text("\(total) result\(total == 1 ? "" : "s")")
                        .font(KuthuriFonts.regular(13))
                        .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.7))
                        .listRowSeparator(.hidden)
                        .listRowBackground(Color.clear)

                    ForEach(listings) { listing in
                        NavigationLink(value: listing) {
                            ListingRow(listing: listing)
                        }
                        .listRowSeparator(.hidden)
                        .listRowBackground(Color.clear)
                    }
                }
                .listStyle(.plain)
                .background(KuthuriColors.cream)
            }
        }
        .padding()
        .background(KuthuriColors.cream)
        .navigationTitle("Search")
        .navigationDestination(for: Listing.self) { listing in
            ListingDetailView(listing: listing)
        }
        .task { search() }
    }

    private func search() {
        Task {
            isLoading = true
            errorMessage = nil
            defer { isLoading = false }
            query.q = searchText.isEmpty ? nil : searchText
            query.kind = kind
            do {
                let page = try await session.api.listListings(query)
                listings = page.items
                total = page.total
            } catch {
                errorMessage = error.localizedDescription
            }
        }
    }
}

#Preview {
    SearchView()
        .environmentObject(AppSession())
}
