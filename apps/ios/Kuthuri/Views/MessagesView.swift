import SwiftUI

// Messages screen: lists conversations with listing title and last message.
// Tapping a conversation opens the messages view.
struct MessagesView: View {
    @EnvironmentObject var session: AppSession
    @State private var conversations: [Conversation] = []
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
            } else if conversations.isEmpty {
                Text("No conversations yet")
                    .font(KuthuriFonts.semibold(16))
                    .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.7))
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
            } else {
                ForEach(conversations) { conversation in
                    NavigationLink(value: conversation) {
                        ConversationRow(conversation: conversation)
                    }
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
                }
            }
        }
        .listStyle(.plain)
        .background(KuthuriColors.cream)
        .navigationTitle("Messages")
        .navigationDestination(for: Conversation.self) { conversation in
            ChatView(conversation: conversation)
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
            conversations = try await session.api.conversations()
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}

// One conversation row showing listing title and last message preview.
struct ConversationRow: View {
    let conversation: Conversation

    var body: some View {
        KuthuriCard {
            VStack(alignment: .leading, spacing: 6) {
                Text(conversation.listingTitle ?? "Unknown listing")
                    .font(KuthuriFonts.semibold(16))
                    .foregroundStyle(KuthuriColors.bottleGreen)
                if let lastMessage = conversation.lastMessage {
                    Text(lastMessage)
                        .font(KuthuriFonts.regular(13))
                        .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.7))
                        .lineLimit(1)
                } else {
                    Text("No messages yet")
                        .font(KuthuriFonts.regular(13))
                        .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.4))
                }
                if let ownerName = conversation.ownerName {
                    Text("With \(ownerName)")
                        .font(KuthuriFonts.regular(12))
                        .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.5))
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

// Chat view for a single conversation (placeholder for message history).
struct ChatView: View {
    let conversation: Conversation

    var body: some View {
        VStack {
            HStack {
                Button(action: { /* pop */ }) {
                    Image(systemName: "chevron.left")
                        .foregroundStyle(KuthuriColors.bottleGreen)
                }
                Spacer()
                Text(conversation.listingTitle ?? "Conversation")
                    .font(KuthuriFonts.semibold(16))
                    .foregroundStyle(KuthuriColors.bottleGreen)
                Spacer()
                Button(action: { /* new message */ }) {
                    Image(systemName: "square.and.pencil")
                        .foregroundStyle(KuthuriColors.bottleGreen)
                }
            }
            .padding(.horizontal)
            .padding(.top)

            Spacer()

            Text("Chat view placeholder")
                .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.5))
        }
        .padding()
        .background(KuthuriColors.cream)
        .navigationTitle("Messages")
        .navigationBarTitleDisplayMode(.inline)
    }
}

#Preview {
    NavigationStack {
        MessagesView()
            .environmentObject(AppSession())
    }
}
