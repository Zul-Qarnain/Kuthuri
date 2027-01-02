import Foundation

// API client for the Kuthuri /api/v1 contract (apps/api).
//
// The base URL defaults to http://localhost:8080 (the API's default port) and
// is configurable via init or the defaultBaseURL constant below. On a physical
// device, replace localhost with the development machine's LAN IP.

enum ApiClientError: Error, LocalizedError {
    case invalidResponse
    case api(code: String, message: String)
    case transport(underlying: Error)

    var errorDescription: String? {
        switch self {
        case .invalidResponse:
            return "The server returned an unreadable response."
        case .api(let code, let message):
            return "\(message) (\(code))"
        case .transport(let underlying):
            return underlying.localizedDescription
        }
    }
}

struct SearchQuery {
    var q: String?
    var kind: String? // "rent" or "sale"
    var propertyType: String?
    var area: String?
    var minPrice: Int?
    var maxPrice: Int?
    var beds: Int?
    var lat: Double?
    var lng: Double?
    var radiusKm: Double?
    var page: Int = 1
    var perPage: Int = 20

    func queryItems() -> [URLQueryItem] {
        var items: [URLQueryItem] = [
            URLQueryItem(name: "page", value: String(page)),
            URLQueryItem(name: "per_page", value: String(perPage)),
        ]
        if let q { items.append(URLQueryItem(name: "q", value: q)) }
        if let kind { items.append(URLQueryItem(name: "kind", value: kind)) }
        if let propertyType { items.append(URLQueryItem(name: "property_type", value: propertyType)) }
        if let area { items.append(URLQueryItem(name: "area", value: area)) }
        if let minPrice { items.append(URLQueryItem(name: "min_price", value: String(minPrice))) }
        if let maxPrice { items.append(URLQueryItem(name: "max_price", value: String(maxPrice))) }
        if let beds { items.append(URLQueryItem(name: "beds", value: String(beds))) }
        if let lat { items.append(URLQueryItem(name: "lat", value: String(lat))) }
        if let lng { items.append(URLQueryItem(name: "lng", value: String(lng))) }
        if let radiusKm { items.append(URLQueryItem(name: "radius_km", value: String(radiusKm))) }
        return items
    }
}

final class ApiClient {
    /// Default development base URL. The API listens on port 8080 locally.
    static let defaultBaseURL = "http://localhost:8080"

    private let baseURL: URL
    private let session: URLSession

    /// Access token for authenticated endpoints (set after OTP verify).
    var accessToken: String?
    /// Refresh token kept for the refresh flow.
    var refreshToken: String?

    init(baseURL: String = ApiClient.defaultBaseURL, session: URLSession = .shared) {
        self.baseURL = URL(string: baseURL)!
        self.session = session
    }

    // MARK: - Auth (refresh already provided)

    // MARK: - Listings (already provided: listListings, listing)

    // MARK: - Favorites

    func favorites() async throws -> [Listing] {
        let response: ListingPage = try await send(.get, path: "/api/v1/favorites", authenticated: true)
        return response.items
    }

    func addFavorite(listingId: String) async throws {
        let body: [String: Any] = ["listing_id": listingId]
        _ = try await send(.post, path: "/api/v1/favorites", json: body, authenticated: true)
    }

    func removeFavorite(listingId: String) async throws {
        try await send(.delete, path: "/api/v1/favorites/\(listingId)", authenticated: true)
    }

    // MARK: - Notifications

    func notifications() async throws -> NotificationPage {
        try await send(.get, path: "/api/v1/notifications", authenticated: true)
    }

    func markNotificationRead(notificationId: String) async throws -> Notification {
        try await send(.post, path: "/api/v1/notifications/\(notificationId)/read", authenticated: true)
    }

    func markAllNotificationsRead() async throws -> (updated: Int, unreadCount: Int) {
        let response: [String: Any] = try await send(.post, path: "/api/v1/notifications/read-all", authenticated: true)
        let updated = response["updated"] as? Int ?? 0
        let unreadCount = response["unread_count"] as? Int ?? 0
        return (updated, unreadCount)
    }

    // MARK: - Conversations & Messages

    func conversations() async throws -> [Conversation] {
        let response: [Conversation] = try await send(.get, path: "/api/v1/conversations", authenticated: true)
        return response
    }

    func startConversation(listingId: String, message: String? = nil) async throws -> Conversation {
        var body: [String: Any] = ["listing_id": listingId]
        if let message { body["message"] = message }
        let response: Conversation = try await send(.post, path: "/api/v1/conversations", json: body, authenticated: true)
        return response
    }

    func messages(conversationId: String) async throws -> MessagePage {
        try await send(.get, path: "/api/v1/conversations/\(conversationId)/messages", authenticated: true)
    }

    func sendMessage(conversationId: String, body: String) async throws -> Message {
        let bodyDict: [String: Any] = ["body": body]
        let response: Message = try await send(.post, path: "/api/v1/conversations/\(conversationId)/messages", json: bodyDict, authenticated: true)
        return response
    }

    // MARK: - Payments

    func payments() async throws -> PaymentPage {
        try await send(.get, path: "/api/v1/payments", authenticated: true)
    }

    func createPromotionPayment(listingId: String, amountBdt: Int, idempotencyKey: String? = nil) async throws -> (payment: Payment, redirectUrl: String) {
        var body: [String: Any] = ["listing_id": listingId, "amount_bdt": amountBdt]
        if let idempotencyKey { body["idempotency_key"] = idempotencyKey }
        let response: [String: Any] = try await send(.post, path: "/api/v1/payments/promotions", json: body, authenticated: true)
        let payment: Payment = try JSONDecoder().decode(Payment.self, from: try JSONSerialization.data(withJSONObject: response["payment"] as! [String: Any]))
        let redirectUrl = response["redirect_url"] as? String ?? ""
        return (payment, redirectUrl)
    }

    // MARK: - Reviews

    func reviews(listingId: String) async throws -> ReviewList {
        try await send(.get, path: "/api/v1/listings/\(listingId)/reviews", authenticated: false)
    }

    func createReview(listingId: String, rating: Int, comment: String) async throws -> Review {
        let body: [String: Any] = ["rating": rating, "comment": comment]
        let response: Review = try await send(.post, path: "/api/v1/listings/\(listingId)/reviews", json: body, authenticated: true)
        return response
    }

    // MARK: - Offers

    func offers(listingId: String) async throws -> [Offer] {
        let response: OfferPage = try await send(.get, path: "/api/v1/listings/\(listingId)/offers", authenticated: true)
        return response.items
    }

    func createOffer(listingId: String, amountBdt: Int, message: String? = nil) async throws -> Offer {
        var body: [String: Any] = ["amount_bdt": amountBdt]
        if let message { body["message"] = message }
        let response: Offer = try await send(.post, path: "/api/v1/listings/\(listingId)/offers", json: body, authenticated: true)
        return response
    }

    // MARK: - Endpoints

    func requestOtp(phone: String) async throws -> OtpRequestResponse {
        let body: [String: Any] = ["phone": phone]
        // Otp request may not be authenticated, handle error shape
        let url = baseURL.appendingPathComponent("/api/v1/auth/otp/request")
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else {
            throw ApiClientError.invalidResponse
        }

        if (200..<300).contains(http.statusCode) {
            return try JSONDecoder().decode(OtpRequestResponse.self, from: data)
        }

        if let body = try? JSONDecoder().decode(ApiErrorBody.self, from: data) {
            throw ApiClientError.api(code: body.error.code, message: body.error.message)
        }
        throw ApiClientError.api(code: "http_\(http.statusCode)", message: "Request failed with status \(http.statusCode).")
    }

    func verifyOtp(phone: String, code: String, name: String? = nil, role: String? = nil) async throws -> OtpVerifyResponse {
        var body: [String: Any] = ["phone": phone, "code": code]
        if let name { body["name"] = name }
        if let role { body["role"] = role }
        let response: OtpVerifyResponse = try await send(.post, path: "/api/v1/auth/otp/verify", json: body)
        accessToken = response.accessToken
        refreshToken = response.refreshToken
        return response
    }

    func refresh() async throws -> RefreshResponse {
        guard let refreshToken else { throw ApiClientError.api(code: "missing_token", message: "No refresh token stored.") }
        let body: [String: Any] = ["refresh_token": refreshToken]
        let response: RefreshResponse = try await send(.post, path: "/api/v1/auth/refresh", json: body)
        accessToken = response.accessToken
        self.refreshToken = response.refreshToken
        return response
    }

    func me() async throws -> User {
        try await send(.get, path: "/api/v1/me", authenticated: true)
    }

    func listListings(_ query: SearchQuery = SearchQuery()) async throws -> ListingPage {
        var components = URLComponents(url: baseURL.appendingPathComponent("api/v1/listings"), resolvingAgainstBaseURL: false)!
        components.queryItems = query.queryItems()
        let url = components.url!
        return try await send(.get, url: url, authenticated: false)
    }

    func listing(id: String) async throws -> Listing {
        try await send(.get, path: "/api/v1/listings/\(id)", authenticated: false)
    }

    // MARK: - Transport

    private enum Method { case get, post, delete }

    @discardableResult
    private func send<Response: Decodable>(
        _ method: Method,
        path: String,
        json: [String: Any]? = nil,
        authenticated: Bool = false
    ) async throws -> Response {
        let url = baseURL.appendingPathComponent(path)
        return try await send(method, url: url, json: json, authenticated: authenticated)
    }

    private func send<Response: Decodable>(
        _ method: Method,
        url: URL,
        json: [String: Any]? = nil,
        authenticated: Bool = false
    ) async throws -> Response {
        var request = URLRequest(url: url)
        request.httpMethod = method == .get ? "GET" : (method == .delete ? "DELETE" : "POST")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if authenticated, let token = accessToken {
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        if let json {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: json)
        }

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw ApiClientError.transport(underlying: error)
        }

        guard let http = response as? HTTPURLResponse else {
            throw ApiClientError.invalidResponse
        }

        if (200..<300).contains(http.statusCode) {
            do {
                return try JSONDecoder().decode(Response.self, from: data)
            } catch {
                throw ApiClientError.invalidResponse
            }
        }

        // Error shape: { "error": { "code", "message" } }
        if let body = try? JSONDecoder().decode(ApiErrorBody.self, from: data) {
            throw ApiClientError.api(code: body.error.code, message: body.error.message)
        }
        throw ApiClientError.api(code: "http_\(http.statusCode)", message: "Request failed with status \(http.statusCode).")
    }
}
