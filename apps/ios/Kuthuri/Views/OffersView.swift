import SwiftUI

// Offers view for a listing (can be embedded in ListingDetailView or standalone).
struct OffersView: View {
    let listingId: String

    @State private var offers: [Offer] = []
    @State private var isLoading = false
    @State private var errorMessage: String?

    var body: some View {
        VStack(alignment: .leading, spacing: KuthuriLayout.sectionSpacing) {
            if isLoading {
                ProgressView()
                    .frame(maxWidth: .infinity)
            } else if let message = errorMessage {
                Text(message)
                    .font(KuthuriFonts.regular(14))
                    .foregroundStyle(KuthuriColors.terracotta)
            } else if offers.isEmpty {
                Text("No offers yet")
                    .font(KuthuriFonts.semibold(16))
                    .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.7))
            } else {
                VStack(alignment: .leading, spacing: 12) {
                    ForEach(offers) { offer in
                        OfferRow(offer: offer)
                    }
                }
            }
        }
        .padding()
        .background(KuthuriColors.cream)
        .onAppear {
            Task { await load() }
        }
    }

    private func load() async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }
        do {
            offers = try await ApiClient().offers(listingId: listingId)
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}

// One offer row showing amount, status, and timestamp.
struct OfferRow: View {
    let offer: Offer

    var body: some View {
        KuthuriCard {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(formatAmount(offer.amountBdt))
                        .font(KuthuriFonts.bold(16))
                        .foregroundStyle(KuthuriColors.terracotta)
                    if let message = offer.message, !message.isEmpty {
                        Text(message)
                            .font(KuthuriFonts.regular(13))
                            .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.7))
                            .lineLimit(2)
                    }
                    Text(formatDate(offer.createdAt))
                        .font(KuthuriFonts.regular(11))
                        .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.5))
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 4) {
                    Text(statusText(offer.status))
                        .font(KuthuriFonts.semibold(12))
                        .foregroundStyle(statusColor(offer.status))
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(statusBackground(offer.status))
                        .clipShape(Capsule())
                    if let counterAmount = offer.counterAmountBdt {
                        Text("Counter: \(formatAmount(counterAmount))")
                            .font(KuthuriFonts.regular(12))
                            .foregroundStyle(KuthuriColors.marigold)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func formatAmount(_ amount: Int) -> String {
        let formatted = NumberFormatter.localizedString(from: NSNumber(value: amount), number: .decimal)
        return "BDT \(formatted)"
    }

    private func formatDate(_ dateStr: String) -> String {
        dateStr.prefix(16).replacingOccurrences(of: "T", with: " ")
    }

    private func statusText(_ status: String) -> String {
        switch status {
        case "pending": "Pending"
        case "countered": "Counter"
        case "accepted": "Accepted"
        case "declined": "Declined"
        case "withdrawn": "Withdrawn"
        default: status.capitalized
        }
    }

    private func statusColor(_ status: String) -> Color {
        switch status {
        case "accepted": KuthuriColors.bottleGreen
        case "declined", "withdrawn": KuthuriColors.terracotta
        case "countered": KuthuriColors.marigold
        default: KuthuriColors.bottleGreen
        }
    }

    private func statusBackground(_ status: String) -> Color {
        switch status {
        case "accepted": KuthuriColors.bottleGreen.opacity(0.1)
        case "declined", "withdrawn": KuthuriColors.terracotta.opacity(0.1)
        case "countered": KuthuriColors.marigold.opacity(0.1)
        default: KuthuriColors.bottleGreen.opacity(0.1)
        }
    }
}

#Preview {
    NavigationStack {
        OffersView(listingId: "1")
            .environmentObject(AppSession())
    }
}
