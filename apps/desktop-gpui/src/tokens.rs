use gpui::{rgb, Rgba};

pub const BOTTLE_GREEN: u32 = 0x0E4D3A;
pub const CREAM: u32 = 0xF7F1E5;
pub const MARIGOLD: u32 = 0xE9A13B;
pub const TERRA_COTTA: u32 = 0xC96F4A;
pub const INK: u32 = 0x17251F;
pub const SECONDARY: u32 = 0x5C6B62;
pub const WHITE: u32 = 0xFFFFFF;
pub const TINT: u32 = 0xE3EFE8;
pub const BORDER: u32 = 0xE4DACA;

pub const CARD_RADIUS: f32 = 20.0;
pub const CONTROL_RADIUS: f32 = 14.0;
pub const PANEL_RADIUS: f32 = 28.0;
pub const FONT_FAMILY: &str = "Plus Jakarta Sans";

pub fn bottle_green() -> Rgba {
    rgb(BOTTLE_GREEN)
}

pub fn cream() -> Rgba {
    rgb(CREAM)
}

pub fn marigold() -> Rgba {
    rgb(MARIGOLD)
}

pub fn terracotta() -> Rgba {
    rgb(TERRA_COTTA)
}

pub fn ink() -> Rgba {
    rgb(INK)
}

pub fn secondary() -> Rgba {
    rgb(SECONDARY)
}

pub fn white() -> Rgba {
    rgb(WHITE)
}

pub fn tint() -> Rgba {
    rgb(TINT)
}

pub fn border() -> Rgba {
    rgb(BORDER)
}
