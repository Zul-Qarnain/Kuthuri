import SwiftUI

// Design tokens for the Kuthuri app.
//
// Palette: bottle green primary, cream background, marigold and terracotta
// accents. Elevated cards use a 20 pt corner radius. Typeface is Plus Jakarta
// Sans (register the font in the Xcode target; system font is the fallback).

enum KuthuriColors {
    static let bottleGreen = Color(hex: 0x0E4D3A)
    static let cream = Color(hex: 0xF7F1E5)
    static let marigold = Color(hex: 0xE9A13B)
    static let terracotta = Color(hex: 0xC96F4A)

    static let onPrimary = Color(.white)
    static let onSurface = bottleGreen
}

enum KuthuriLayout {
    static let cardRadius: CGFloat = 20
    static let cardPadding: CGFloat = 16
    static let sectionSpacing: CGFloat = 20
}

enum KuthuriFonts {
    static let family = "PlusJakartaSans"

    static func regular(_ size: CGFloat) -> Font {
        Font.custom(family, size: size)
            .weight(.regular)
            .fallback()
    }

    static func semibold(_ size: CGFloat) -> Font {
        Font.custom(family, size: size)
            .weight(.semibold)
            .fallback()
    }

    static func bold(_ size: CGFloat) -> Font {
        Font.custom(family, size: size)
            .weight(.bold)
            .fallback()
    }
}

// Elevated card surface used across Home, Search, and Listing views.
struct KuthuriCard<Content: View>: View {
    let content: Content

    init(@ViewBuilder content: () -> Content) {
        self.content = content()
    }

    var body: some View {
        content
            .padding(KuthuriLayout.cardPadding)
            .background(KuthuriColors.cream)
            .clipShape(RoundedRectangle(cornerRadius: KuthuriLayout.cardRadius))
            .shadow(color: KuthuriColors.bottleGreen.opacity(0.12), radius: 8, y: 4)
    }
}

private extension Font {
    // If the custom font is not registered, Font.custom falls back silently;
    // this helper documents that intent at call sites.
    func fallback() -> Font { self }
}

private extension Color {
    init(hex: UInt32) {
        let red = Double((hex >> 16) & 0xFF) / 255
        let green = Double((hex >> 8) & 0xFF) / 255
        let blue = Double(hex & 0xFF) / 255
        self.init(red: red, green: green, blue: blue)
    }
}
