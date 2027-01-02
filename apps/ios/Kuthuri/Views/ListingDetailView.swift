import SwiftUI

// Detail screen for a single listing, from GET /api/v1/listings/{id}.
struct ListingDetailView: View {
    let listing: Listing

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: KuthuriLayout.sectionSpacing) {
                KuthuriCard {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(listing.title)
                            .font(KuthuriFonts.bold(22))
                            .foregroundStyle(KuthuriColors.bottleGreen)
                        Text("\(listing.propertyType) · \(listing.kind == "rent" ? "For rent" : "For sale")")
                            .font(KuthuriFonts.regular(14))
                            .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.7))
                        Text(priceText)
                            .font(KuthuriFonts.bold(18))
                            .foregroundStyle(KuthuriColors.terracotta)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }

                KuthuriCard {
                    VStack(alignment: .leading, spacing: 8) {
                        Label("\(listing.beds) beds · \(listing.baths) baths", systemImage: "bed.double")
                        if let size = listing.sizeSqft {
                            Label("\(size) sqft", systemImage: "square.grid.2x2")
                        }
                        Label(listing.area, systemImage: "mappin")
                        if let address = listing.address {
                            Label(address, systemImage: "house")
                        }
                    }
                    .font(KuthuriFonts.regular(14))
                    .foregroundStyle(KuthuriColors.bottleGreen)
                    .frame(maxWidth: .infinity, alignment: .leading)
                }

                KuthuriCard {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("About this place")
                            .font(KuthuriFonts.semibold(16))
                            .foregroundStyle(KuthuriColors.bottleGreen)
                        Text(listing.description)
                            .font(KuthuriFonts.regular(14))
                            .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.8))
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }

                if !listing.amenities.isEmpty {
                    KuthuriCard {
                        VStack(alignment: .leading, spacing: 8) {
                            Text("Amenities")
                                .font(KuthuriFonts.semibold(16))
                                .foregroundStyle(KuthuriColors.bottleGreen)
                            ForEach(listing.amenities, id: \.self) { amenity in
                                Label(amenity, systemImage: "checkmark.circle")
                                    .font(KuthuriFonts.regular(14))
                                    .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.8))
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }

                KuthuriCard {
                    HStack {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Listed by")
                                .font(KuthuriFonts.regular(13))
                                .foregroundStyle(KuthuriColors.bottleGreen.opacity(0.7))
                            Text(listing.owner.name)
                                .font(KuthuriFonts.semibold(15))
                                .foregroundStyle(KuthuriColors.bottleGreen)
                        }
                        if listing.owner.verified {
                            Image(systemName: "checkmark.seal.fill")
                                .foregroundStyle(KuthuriColors.marigold)
                        }
                        Spacer()
                    }
                }
            }
            .padding()
        }
        .background(KuthuriColors.cream)
        .navigationTitle("Listing")
        .navigationBarTitleDisplayMode(.inline)
    }

    private var priceText: String {
        let formatted = NumberFormatter.localizedString(from: NSNumber(value: listing.priceBdt), number: .decimal)
        return listing.kind == "rent" ? "BDT \(formatted)/month" : "BDT \(formatted)"
    }
}

#Preview {
    NavigationStack {
        ListingDetailView(listing: Listing(
            id: "1",
            title: "Sample listing",
            kind: "rent",
            propertyType: "apartment",
            priceBdt: 25000,
            area: "Dhanmondi, Dhaka",
            address: nil,
            beds: 2,
            baths: 2,
            sizeSqft: 1100,
            description: "A sample listing shown in Xcode previews.",
            amenities: ["Wifi", "Parking"],
            images: [],
            lat: nil,
            lng: nil,
            status: "published",
            createdAt: "2025-01-01T00:00:00Z",
            owner: Owner(id: "o1", name: "Sample owner", verified: true)
        ))
    }
}
