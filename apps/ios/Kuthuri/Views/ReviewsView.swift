import SwiftUI

// Reviews view for a listing (can be embedded in ListingDetailView or standalone).
struct ReviewsView: View {
    let listingId: String

    @State private var reviews: [Review] = []
    @State private var averageRating: Double = 0.0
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
            } else if reviews.isEmpty {
                Text("No reviews yet")
                    .font(KuthuriFonts.semibold(16))
                    .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.7))
            } else {
                VStack(alignment: .leading, spacing: 12) {
                    HStack {
                        Text("Average rating")
                            .font(KuthuriFonts.regular(13))
                            .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.7))
                        Spacer()
                        Text(String(format: "%.1f", averageRating))
                            .font(KuthuriFonts.bold(20))
                            .foregroundStyle(KuthuriColors.bottleGreen)
                        Text("/5")
                            .font(KuthuriFonts.semibold(14))
                            .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.7))
                    }
                    ForEach(reviews) { review in
                        ReviewRow(review: review)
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
            let list = try await ApiClient().reviews(listingId: listingId)
            reviews = list.items
            averageRating = list.averageRating
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}

// One review row showing rating, comment, and timestamp.
struct ReviewRow: View {
    let review: Review

    var body: some View {
        KuthuriCard {
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text(ratingStars(review.rating))
                        .font(KuthuriFonts.semibold(14))
                        .foregroundStyle(KuthuriColors.marigold)
                    Spacer()
                    Text(formatDate(review.createdAt))
                        .font(KuthuriFonts.regular(11))
                        .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.5))
                }
                if !review.comment.isEmpty {
                    Text(review.comment)
                        .font(KuthuriFonts.regular(14))
                        .foregroundStyle(KuthuriColors.bottleGreen)
                }
                if let response = review.response, !response.isEmpty {
                    Divider()
                    Text("Owner response:")
                        .font(KuthuriFonts.semibold(13))
                        .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.7))
                    Text(response)
                        .font(KuthuriFonts.regular(13))
                        .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.8))
                    if let responseAt = review.responseAt, !responseAt.isEmpty {
                        Text(formatDate(responseAt))
                            .font(KuthuriFonts.regular(11))
                            .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.4))
                    }
                }
            }
        }
    }

    private func ratingStars(_ rating: Int) -> String {
        let full = String(repeating: "★", count: rating)
        let empty = String(repeating: "☆", count: max(0, 5 - rating))
        return full + empty
    }

    private func formatDate(_ dateStr: String) -> String {
        dateStr.prefix(16).replacingOccurrences(of: "T", with: " ")
    }
}

#Preview {
    NavigationStack {
        ReviewsView(listingId: "1")
            .environmentObject(AppSession())
    }
}
