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

    // MARK: - Endpoints

    func health() async throws -> HealthResponse {
        try await send(.get, path: "/api/v1/health")
    }

    func requestOtp(phone: String) async throws -> OtpRequestResponse {
        let body: [String: Any] = ["phone": phone]
        return try await send(.post, path: "/api/v1/auth/otp/request", json: body)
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

    private enum Method { case get, post }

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
        request.httpMethod = method == .get ? "GET" : "POST"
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
