import Foundation

// Codable models matching the /api/v1 wire format of apps/api.
// Field names are snake_case to match the API DTOs exactly.

struct ApiErrorBody: Decodable {
    let error: ApiErrorDetail
}

struct ApiErrorDetail: Decodable {
    let code: String
    let message: String
}

struct HealthResponse: Decodable {
    let status: String
    let version: String
}

struct OtpRequestResponse: Decodable {
    let sent: Bool
    let devCode: String?

    enum CodingKeys: String, CodingKey {
        case sent
        case devCode = "dev_code"
    }
}

struct OtpVerifyResponse: Decodable {
    let accessToken: String
    let refreshToken: String
    let user: User

    enum CodingKeys: String, CodingKey {
        case accessToken = "access_token"
        case refreshToken = "refresh_token"
        case user
    }
}

struct RefreshResponse: Decodable {
    let accessToken: String
    let refreshToken: String

    enum CodingKeys: String, CodingKey {
        case accessToken = "access_token"
        case refreshToken = "refresh_token"
    }
}

struct User: Decodable {
    let id: String
    let phone: String
    let name: String
    let roles: [String]
    let verified: Bool
    let createdAt: String

    enum CodingKeys: String, CodingKey {
        case id, phone, name, roles, verified
        case createdAt = "created_at"
    }
}

struct Owner: Decodable {
    let id: String
    let name: String
    let verified: Bool
}

struct Listing: Decodable, Identifiable {
    let id: String
    let title: String
    let kind: String // "rent" or "sale"
    let propertyType: String
    let priceBdt: Int
    let area: String
    let address: String?
    let beds: Int
    let baths: Int
    let sizeSqft: Int?
    let description: String
    let amenities: [String]
    let images: [String]
    let lat: Double?
    let lng: Double?
    let status: String
    let createdAt: String
    let owner: Owner

    enum CodingKeys: String, CodingKey {
        case id, title, kind, area, address, beds, baths, description
        case amenities, images, lat, lng, status, owner
        case propertyType = "property_type"
        case priceBdt = "price_bdt"
        case sizeSqft = "size_sqft"
        case createdAt = "created_at"
    }
}

struct ListingPage: Decodable {
    let items: [Listing]
    let total: Int
    let page: Int
    let perPage: Int

    enum CodingKeys: String, CodingKey {
        case items, total, page
        case perPage = "per_page"
    }
}

// MARK: - Notifications

struct Notification: Decodable, Identifiable {
    let id: String
    let userId: String
    let typeField: String
    let title: String
    let body: String
    let link: String?
    let readAt: String?
    let createdAt: String

    enum CodingKeys: String, CodingKey {
        case id, userId = "user_id", typeField = "type", title, body, link
        case readAt = "read_at", createdAt = "created_at"
    }
}

struct NotificationPage: Decodable {
    let items: [Notification]
    let unreadCount: Int

    enum CodingKeys: String, CodingKey {
        case items
        case unreadCount = "unread_count"
    }
}

// MARK: - Payments

struct Payment: Decodable, Identifiable {
    let id: String
    let userId: String
    let listingId: String
    let purpose: String
    let amountBdt: Int
    let currency: String
    let status: String
    let tranId: String
    let gatewaySessionId: String?
    let gatewayTransactionId: String?
    let idempotencyKey: String
    let metadata: [String: Any]?
    let createdAt: String
    let updatedAt: String
    let paidAt: String?

    enum CodingKeys: String, CodingKey {
        case id, userId = "user_id", listingId = "listing_id", purpose, amountBdt = "amount_bdt"
        case currency, status, tranId = "tran_id"
        case gatewaySessionId = "gateway_session_id"
        case gatewayTransactionId = "gateway_transaction_id"
        case idempotencyKey = "idempotency_key"
        case metadata, createdAt = "created_at", updatedAt = "updated_at", paidAt = "paid_at"
    }
}

struct PaymentPage: Decodable {
    let items: [Payment]
    let total: Int
    let page: Int
    let perPage: Int

    enum CodingKeys: String, CodingKey {
        case items, total, page
        case perPage = "per_page"
    }
}

// MARK: - Reviews

struct Review: Decodable, Identifiable {
    let id: String
    let listingId: String
    let customerId: String
    let rating: Int
    let comment: String
    let response: String?
    let responseAt: String?
    let hidden: Bool
    let createdAt: String
    let updatedAt: String

    enum CodingKeys: String, CodingKey {
        case id, listingId = "listing_id", customerId = "customer_id", rating, comment
        case response, responseAt = "response_at", hidden, createdAt = "created_at", updatedAt = "updated_at"
    }
}

struct ReviewList: Decodable {
    let items: [Review]
    let total: Int
    let averageRating: Double

    enum CodingKeys: String, CodingKey {
        case items, total
        case averageRating = "average_rating"
    }
}

// MARK: - Offers

struct Offer: Decodable, Identifiable {
    let id: String
    let listingId: String
    let customerId: String
    let amountBdt: Int
    let message: String?
    let status: String
    let counterAmountBdt: Int?
    let createdAt: String
    let updatedAt: String
    let decidedAt: String?

    enum CodingKeys: String, CodingKey {
        case id, listingId = "listing_id", customerId = "customer_id", amountBdt = "amount_bdt"
        case message, status, counterAmountBdt = "counter_amount_bdt"
        case createdAt = "created_at", updatedAt = "updated_at", decidedAt = "decided_at"
    }
}

struct OfferPage: Decodable {
    let items: [Offer]
    let total: Int
    let page: Int
    let perPage: Int

    enum CodingKeys: String, CodingKey {
        case items, total, page
        case perPage = "per_page"
    }
}

// MARK: - Conversations & Messages

struct Conversation: Decodable, Identifiable {
    let id: String
    let listingId: String
    let listingTitle: String?
    let ownerName: String?
    let lastMessage: String?
    let updatedAt: String?

    enum CodingKeys: String, CodingKey {
        case id, listingId = "listing_id", listingTitle = "listing_title"
        case ownerName = "owner_name", lastMessage = "last_message"
        case updatedAt = "updated_at"
    }
}

struct Message: Decodable, Identifiable {
    let id: String
    let conversationId: String
    let body: String
    let createdAt: String

    enum CodingKeys: String, CodingKey {
        case id, conversationId = "conversation_id", body, createdAt = "created_at"
    }
}

struct MessagePage: Decodable {
    let items: [Message]
    let total: Int
    let page: Int
    let perPage: Int

    enum CodingKeys: String, CodingKey {
        case items, total, page
        case perPage = "per_page"
    }
}
