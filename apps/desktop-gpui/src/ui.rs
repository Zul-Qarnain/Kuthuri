use gpui::{div, px, Context, IntoElement, Render, SharedString, Window};
use gpui::prelude::*;

use crate::api::Listing;
use crate::tokens::*;

pub struct HomeScreen {
    listings: Vec<Listing>,
    query: SharedString,
}

impl HomeScreen {
    pub fn new(listings: Vec<Listing>) -> Self {
        Self {
            listings,
            query: "Search homes, areas, or listing types".into(),
        }
    }
}

fn header() -> impl IntoElement {
    div()
        .flex()
        .items_center()
        .justify_between()
        .p_4()
        .bg(cream())
        .border_b_1()
        .border_color(border())
        .child(
            div()
                .font_family(FONT_FAMILY)
                .text_xl()
                .text_color(bottle_green())
                .child("Kuthuri"),
        )
        .child(div().text_sm().text_color(secondary()).child("Find a home"))
}

fn hero() -> impl IntoElement {
    div()
        .flex()
        .flex_col()
        .gap_2()
        .p_6()
        .rounded(px(PANEL_RADIUS))
        .bg(bottle_green())
        .child(
            div()
                .font_family(FONT_FAMILY)
                .text_xl()
                .text_color(white())
                .child("Find your next home"),
        )
        .child(
            div()
                .text_sm()
                .text_color(cream())
                .child("Rentals and homes for sale across Dhaka"),
        )
}

fn search_bar(query: SharedString) -> impl IntoElement {
    div()
        .flex()
        .items_center()
        .gap_3()
        .p_3()
        .rounded(px(CONTROL_RADIUS))
        .bg(white())
        .border_1()
        .border_color(border())
        .child(
            div()
                .flex_1()
                .text_sm()
                .text_color(secondary())
                .child(query),
        )
        .child(
            div()
                .p_2()
                .px_3()
                .rounded(px(10.0))
                .bg(marigold())
                .text_sm()
                .text_color(ink())
                .child("Search"),
        )
}

fn listing_card(listing: &Listing) -> impl IntoElement {
    let address = listing.address.clone().unwrap_or_else(|| listing.area.clone());
    div()
        .flex()
        .flex_row()
        .gap_4()
        .p_4()
        .rounded(px(CARD_RADIUS))
        .bg(white())
        .border_1()
        .border_color(border())
        .shadow_sm()
        .child(
            div()
                .w(px(120.0))
                .h(px(92.0))
                .rounded(px(CONTROL_RADIUS))
                .bg(tint())
                .p_3()
                .text_sm()
                .text_color(bottle_green())
                .child("Home photo"),
        )
        .child(
            div()
                .flex_1()
                .flex_col()
                .gap_1()
                .child(
                    div()
                        .font_family(FONT_FAMILY)
                        .text_lg()
                        .text_color(ink())
                        .child(listing.title.clone()),
                )
                .child(
                    div()
                        .text_sm()
                        .text_color(secondary())
                        .child(format!("{} | {} bed | {} bath", listing.area, listing.beds, listing.baths)),
                )
                .child(div().text_sm().text_color(secondary()).child(address))
                .child(
                    div()
                        .text_sm()
                        .text_color(terracotta())
                        .child(format!("BDT {}", listing.price_bdt)),
                ),
        )
}

impl Render for HomeScreen {
    fn render(&mut self, _window: &mut Window, _cx: &mut Context<Self>) -> impl IntoElement {
        div()
            .size_full()
            .bg(cream())
            .flex()
            .flex_col()
            .gap_4()
            .p_4()
            .child(header())
            .child(hero())
            .child(search_bar(self.query.clone()))
            .child(
                div()
                    .flex()
                    .flex_col()
                    .gap_3()
                    .children(self.listings.iter().map(|listing| listing_card(listing))),
            )
    }
}
