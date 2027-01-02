import SwiftUI

// Payments screen: lists promotion payments with status.
// Tapping a payment shows details (placeholder).
struct PaymentsView: View {
    @EnvironmentObject var session: AppSession
    @State private var payments: [Payment] = []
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
            } else if payments.isEmpty {
                Text("No payments yet")
                    .font(KuthuriFonts.semibold(16))
                    .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.7))
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
            } else {
                ForEach(payments) { payment in
                    PaymentRow(payment: payment)
                        .listRowSeparator(.hidden)
                        .listRowBackground(Color.clear)
                }
            }
        }
        .listStyle(.plain)
        .background(KuthuriColors.cream)
        .navigationTitle("Payments")
    }

    private func load() async {
        guard session.isSignedIn else { return }
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }
        do {
            let page = try await session.api.payments()
            payments = page.items
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    init() {
        UITableView.appearance().backgroundColor = .clear
        UITableViewCell.appearance().backgroundColor = .clear
    }

    var bodyModified: some View {
        body.onAppear {
            Task { await load() }
        }
    }
}

// One payment row showing amount, purpose, status, and date.
struct PaymentRow: View {
    let payment: Payment

    var body: some View {
        KuthuriCard {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(formatAmount(payment.amountBdt))
                        .font(KuthuriFonts.bold(16))
                        .foregroundStyle(KuthuriColors.terracotta)
                    Text(payment.purpose)
                        .font(KuthuriFonts.semibold(13))
                        .foregroundStyle(KuthuriColors.bottleGreen)
                    Text("Payment #\(payment.id.prefix(8))")
                        .font(KuthuriFonts.regular(11))
                        .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.6))
                    Text(formatDate(payment.createdAt))
                        .font(KuthuriFonts.regular(11))
                        .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.4))
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 4) {
                    Text(statusText(payment.status))
                        .font(KuthuriFonts.semibold(12))
                        .foregroundStyle(statusColor(payment.status))
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(statusBackground(payment.status))
                        .clipShape(Capsule())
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
        case "paid": "Paid"
        case "failed": "Failed"
        case "cancelled": "Cancelled"
        default: status.capitalized
        }
    }

    private func statusColor(_ status: String) -> Color {
        switch status {
        case "paid": KuthuriColors.bottleGreen
        case "failed", "cancelled": KuthuriColors.terracotta
        default: KuthuriColors.marigold
        }
    }

    private func statusBackground(_ status: String) -> Color {
        switch status {
        case "paid": KuthuriColors.bottleGreen.opacity(0.1)
        case "failed", "cancelled": KuthuriColors.terracotta.opacity(0.1)
        default: KuthuriColors.marigold.opacity(0.1)
        }
    }
}

#Preview {
    NavigationStack {
        PaymentsView()
            .environmentObject(AppSession())
    }
}
