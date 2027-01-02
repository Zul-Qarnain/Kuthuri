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
