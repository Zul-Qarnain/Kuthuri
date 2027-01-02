import SwiftUI

// Notifications screen: lists notifications with read/unread state.
// Tapping an unread notification marks it as read and opens the link if present.
struct NotificationsView: View {
    @EnvironmentObject var session: AppSession
    @State private var notifications: [Notification] = []
    @State private var unreadCount: Int = 0
    @State private var isLoading = false
    @State private var errorMessage: String?

    var body: some View {
        VStack {
            HStack {
                Text("Notifications")
                    .font(KuthuriFonts.bold(18))
                    .foregroundStyle(KuthuriColors.bottleGreen)
                Spacer()
                Button("Mark all read") {
                    Task { await markAllRead() }
                }
                .font(KuthuriFonts.regular(13))
                .foregroundStyle(KuthuriColors.bottleGreen)
            }
            .padding(.horizontal)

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
                } else if notifications.isEmpty {
                    Text("No notifications")
                        .font(KuthuriFonts.semibold(16))
                        .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.7))
                        .listRowSeparator(.hidden)
                        .listRowBackground(Color.clear)
                } else {
                    ForEach(notifications) { notification in
                        NavigationLink(value: notification) {
                            NotificationRow(notification: notification)
                        }
                        .listRowSeparator(.hidden)
                        .listRowBackground(Color.clear)
                    }
                }
            }
            .listStyle(.plain)
            .background(KuthuriColors.cream)
        }
        .background(KuthuriColors.cream)
        .navigationTitle("Notifications")
        .navigationDestination(for: Notification.self) { notification in
            NotificationDetailView(notification: notification)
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
            let page = try await session.api.notifications()
            notifications = page.items
            unreadCount = page.unreadCount
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func markAllRead() async {
        isLoading = true
        defer { isLoading = false }
        do {
            let result = try await session.api.markAllNotificationsRead()
            // Update local state
            notifications = notifications.map { $0.readAt == nil ? Notification(id: $0.id, userId: $0.userId, typeField: $0.typeField, title: $0.title, body: $0.body, link: $0.link, readAt: "now", createdAt: $0.createdAt) : $0 }
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}

// One notification row showing title, body, and read/unread state.
struct NotificationRow: View {
    let notification: Notification

    var body: some View {
        KuthuriCard {
            HStack(alignment: .top) {
                Circle()
                    .fill(notification.readAt == nil ? KuthuriColors.bottleGreen : KuthuriColors.bottleGreen.opacity(0.3))
                    .frame(width: 10, height: 10)
                    .padding(.top, 3)
                VStack(alignment: .leading, spacing: 4) {
                    Text(notification.title)
                        .font(KuthuriFonts.semibold(14))
                        .foregroundStyle(notification.readAt == nil ? KuthuriColors.bottleGreen : KuthuriColors.bottleGreen.opacity(0.7))
                    Text(notification.body)
                        .font(KuthuriFonts.regular(12))
                        .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.7))
                        .lineLimit(2)
                    if let readAt = notification.readAt, !readAt.isEmpty {
                        Text("Read \(formatDate(readAt))")
                            .font(KuthuriFonts.regular(11))
                            .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.5))
                    } else {
                        Text("New")
                            .font(KuthuriFonts.regular(11))
                            .foregroundStyle(KuthuriColors.bottleGreen)
                    }
                }
                Spacer()
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func formatDate(_ dateStr: String) -> String {
        // Simple date formatter - in production use a proper formatter
        dateStr.prefix(16).replacingOccurrences(of: "T", with: " ")
    }
}

// Notification detail view (placeholder).
struct NotificationDetailView: View {
    let notification: Notification

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: KuthuriLayout.sectionSpacing) {
                KuthuriCard {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Text(notification.title)
                                .font(KuthuriFonts.bold(18))
                                .foregroundStyle(KuthuriColors.bottleGreen)
                            Spacer()
                            if notification.readAt == nil {
                                Button("Mark as read") {
                                    // Mark read logic here
                                }
                                .font(KuthuriFonts.regular(13))
                                .foregroundStyle(KuthuriColors.bottleGreen)
                            }
                        }
                        Text(notification.body)
                            .font(KuthuriFonts.regular(14))
                            .foregroundStyle(KuthuriColors.bottleGreen)
                        if let link = notification.link, !link.isEmpty {
                            Text("Link: \(link)")
                                .font(KuthuriFonts.regular(13))
                                .foregroundStyle(KuthuriColors.marigold)
                                .multilineTextAlignment(.leading)
                        }
                    }
                }
            }
            .padding()
        }
        .background(KuthuriColors.cream)
        .navigationTitle("Notification")
        .navigationBarTitleDisplayMode(.inline)
    }
}

#Preview {
    NavigationStack {
        NotificationsView()
            .environmentObject(AppSession())
    }
}
