use gpui::prelude::*;
use gpui::{
    Context, Div, FocusHandle, IntoElement, KeyDownEvent, Render, Stateful, Window, div, px,
};

use crate::api::{self, Listing};
use crate::tokens::*;

pub struct HomeScreen {
    listings: Vec<Listing>,
    query: String,
    loading: bool,
    error: Option<String>,
    detail_id: Option<String>,
    detail: Option<Listing>,
    detail_loading: bool,
    detail_error: Option<String>,
    search_focus: FocusHandle,
}

impl HomeScreen {
    pub fn new(cx: &mut Context<Self>) -> Self {
        let mut this = Self {
            listings: Vec::new(),
            query: String::new(),
            loading: true,
            error: None,
            detail_id: None,
            detail: None,
            detail_loading: false,
            detail_error: None,
            search_focus: cx.focus_handle(),
        };
        this.load_listings(cx);
        this
    }

    fn load_listings(&mut self, cx: &mut Context<Self>) {
        self.loading = true;
        self.error = None;
        cx.notify();
        cx.spawn(async move |this, cx| {
            let result = cx
                .background_executor()
                .spawn(async move { api::fetch_listings() })
                .await;
            let _ = this.update(cx, |this, cx| {
                this.loading = false;
                match result {
                    Ok(listings) => {
                        this.listings = listings;
                        this.error = None;
                    }
                    Err(error) => {
                        this.listings = api::demo_listings();
                        this.error = Some(format!("{error}. Showing demo listings."));
                    }
                }
                cx.notify();
            });
        })
        .detach();
    }

    fn open_detail(&mut self, id: String, cx: &mut Context<Self>) {
        self.detail_id = Some(id.clone());
        self.detail = None;
        self.detail_loading = true;
        self.detail_error = None;
        cx.notify();

        let request_id = id.clone();
        cx.spawn(async move |this, cx| {
            let result = cx
                .background_executor()
                .spawn(async move { api::fetch_listing(&request_id) })
                .await;
            let _ = this.update(cx, |this, cx| {
                this.detail_loading = false;
                match result {
                    Ok(listing) => {
                        this.detail = Some(listing);
                        this.detail_error = None;
                    }
                    Err(error) => {
                        this.detail = api::demo_listings()
                            .into_iter()
                            .find(|listing| listing.id == id);
                        this.detail_error = Some(if this.detail.is_some() {
                            format!("{error}. Showing demo listing.")
                        } else {
                            error
                        });
                    }
                }
                cx.notify();
            });
        })
        .detach();
    }

    fn show_home(&mut self, cx: &mut Context<Self>) {
        self.detail_id = None;
        self.detail = None;
        self.detail_loading = false;
        self.detail_error = None;
        cx.notify();
    }

    fn retry_detail(&mut self, cx: &mut Context<Self>) {
        if let Some(id) = self.detail_id.clone() {
            self.open_detail(id, cx);
        }
    }

    fn search_bar(&self, cx: &mut Context<Self>) -> Stateful<Div> {
        div()
            .id("listing-search")
            .track_focus(&self.search_focus)
            .on_click(cx.listener(|this, _, window, cx| {
                window.focus(&this.search_focus, cx);
            }))
            .on_key_down(cx.listener(|this, event: &KeyDownEvent, _, cx| {
                match event.keystroke.key.as_str() {
                    "backspace" => {
                        this.query.pop();
                    }
                    "escape" => this.query.clear(),
                    _ => {
                        let modifiers = event.keystroke.modifiers;
                        if !modifiers.control && !modifiers.alt && !modifiers.platform {
                            if let Some(text) = event.keystroke.key_char.as_deref() {
                                if text.chars().all(|character| !character.is_control()) {
                                    this.query.push_str(text);
                                }
                            }
                        }
                    }
                }
                cx.notify();
            }))
            .flex()
            .items_center()
            .gap_3()
            .p_3()
            .rounded(px(CONTROL_RADIUS))
            .bg(white())
            .border_1()
            .border_color(border())
            .child(div().flex_1().child(if self.query.is_empty() {
                div()
                    .text_sm()
                    .text_color(secondary())
                    .child("Search homes, areas, or listing types")
            } else {
                div().text_sm().text_color(ink()).child(self.query.clone())
            }))
            .child(
                div()
                    .id("clear-search")
                    .cursor_pointer()
                    .p_2()
                    .on_click(cx.listener(|this, _, _, cx| {
                        this.query.clear();
                        cx.notify();
                    }))
                    .text_sm()
                    .text_color(bottle_green())
                    .child("Clear"),
            )
    }

    fn retry_listings_button(&self, cx: &mut Context<Self>) -> Stateful<Div> {
        div()
            .id("retry-listings")
            .cursor_pointer()
            .px_3()
            .py_2()
            .rounded(px(CONTROL_RADIUS))
            .bg(marigold())
            .text_sm()
            .text_color(ink())
            .on_click(cx.listener(|this, _, _, cx| this.load_listings(cx)))
            .child("Retry")
    }

    fn retry_detail_button(&self, cx: &mut Context<Self>) -> Stateful<Div> {
        div()
            .id("retry-detail")
            .cursor_pointer()
            .px_3()
            .py_2()
            .rounded(px(CONTROL_RADIUS))
            .bg(marigold())
            .text_sm()
            .text_color(ink())
            .on_click(cx.listener(|this, _, _, cx| this.retry_detail(cx)))
            .child("Retry")
    }

    fn listing_card(&self, listing: &Listing, cx: &mut Context<Self>) -> Stateful<Div> {
        let address = listing
            .address
            .clone()
            .unwrap_or_else(|| listing.area.clone());
        let id = listing.id.clone();
        div()
            .id(id.clone())
            .cursor_pointer()
            .on_click(cx.listener(move |this, _, _, cx| {
                this.open_detail(id.clone(), cx);
            }))
            .flex()
            .flex_col()
            .gap_3()
            .w_full()
            .p_4()
            .rounded(px(CARD_RADIUS))
            .bg(white())
            .border_1()
            .border_color(border())
            .shadow_sm()
            .child(
                div()
                    .w_full()
                    .h(px(120.0))
                    .rounded(px(CONTROL_RADIUS))
                    .bg(tint())
                    .p_3()
                    .text_sm()
                    .text_color(bottle_green())
                    .child("Home photo"),
            )
            .child(
                div()
                    .font_family(FONT_FAMILY)
                    .text_lg()
                    .text_color(ink())
                    .child(listing.title.clone()),
            )
            .child(div().text_sm().text_color(secondary()).child(format!(
                "{} | {} bed | {} bath",
                listing.area, listing.beds, listing.baths
            )))
            .child(div().text_sm().text_color(secondary()).child(address))
            .child(
                div()
                    .text_sm()
                    .text_color(terracotta())
                    .child(format!("BDT {}", listing.price_bdt)),
            )
            .child(
                div()
                    .text_sm()
                    .text_color(bottle_green())
                    .child(format!("{} | {}", listing.kind, listing.property_type)),
            )
    }

    fn home_view(&self, cx: &mut Context<Self>) -> Div {
        let query = self.query.trim().to_lowercase();
        let filtered: Vec<Listing> = self
            .listings
            .iter()
            .filter(|listing| {
                query.is_empty()
                    || listing.title.to_lowercase().contains(&query)
                    || listing.area.to_lowercase().contains(&query)
                    || listing.property_type.to_lowercase().contains(&query)
            })
            .cloned()
            .collect();

        let mut content = div()
            .flex()
            .flex_col()
            .gap_4()
            .p_4()
            .child(header())
            .child(hero())
            .child(self.search_bar(cx));

        if self.loading {
            content = content.child(status_card(
                "Loading homes",
                "Fetching listings from the API.",
            ));
        }

        if let Some(error) = &self.error {
            let mut error_panel = div()
                .flex()
                .flex_col()
                .items_start()
                .gap_3()
                .p_4()
                .rounded(px(CARD_RADIUS))
                .bg(tint())
                .child(status_card("Could not load homes", error));
            error_panel = error_panel.child(self.retry_listings_button(cx));
            content = content.child(error_panel);
        }

        if !self.loading {
            content = content.child(
                div()
                    .text_sm()
                    .text_color(secondary())
                    .child(format!("{} homes found", filtered.len())),
            );
            if filtered.is_empty() {
                content = content.child(status_card(
                    "No homes found",
                    "Try another area, title, or property type.",
                ));
            } else {
                let mut cards = Vec::new();
                for listing in &filtered {
                    cards.push(self.listing_card(listing, cx));
                }
                content = content.child(div().grid().grid_cols(3).gap_4().children(cards));
            }
        }

        content
    }

    fn detail_view(&self, cx: &mut Context<Self>) -> Div {
        let mut content = div().flex().flex_col().gap_4().p_4().child(header()).child(
            div()
                .id("back-to-listings")
                .cursor_pointer()
                .self_start()
                .px_3()
                .py_2()
                .rounded(px(CONTROL_RADIUS))
                .bg(tint())
                .text_sm()
                .text_color(bottle_green())
                .on_click(cx.listener(|this, _, _, cx| this.show_home(cx)))
                .child("Back to listings"),
        );

        if self.detail_loading {
            content = content.child(status_card(
                "Loading listing",
                "Fetching the listing details from the API.",
            ));
        }

        if let Some(error) = &self.detail_error {
            let mut error_panel = div()
                .flex()
                .flex_col()
                .items_start()
                .gap_3()
                .p_4()
                .rounded(px(CARD_RADIUS))
                .bg(tint())
                .child(status_card("Could not load listing", error));
            error_panel = error_panel.child(self.retry_detail_button(cx));
            content = content.child(error_panel);
        }

        if let Some(listing) = &self.detail {
            content = content.child(detail_card(listing));
        } else if !self.detail_loading && self.detail_error.is_none() {
            content = content.child(status_card(
                "Listing not found",
                "Return to the listings and choose another home.",
            ));
        }

        content
    }
}

fn header() -> Div {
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

fn hero() -> Div {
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

fn status_card(title: &str, message: &str) -> Div {
    div()
        .flex()
        .flex_col()
        .gap_2()
        .p_5()
        .rounded(px(CARD_RADIUS))
        .bg(white())
        .border_1()
        .border_color(border())
        .child(
            div()
                .font_family(FONT_FAMILY)
                .text_lg()
                .text_color(bottle_green())
                .child(title.to_string()),
        )
        .child(
            div()
                .text_sm()
                .text_color(secondary())
                .child(message.to_string()),
        )
}

fn detail_card(listing: &Listing) -> Div {
    let address = listing
        .address
        .clone()
        .unwrap_or_else(|| listing.area.clone());
    let photo_label = if listing.images.is_empty() {
        "Home photo".to_string()
    } else {
        format!("{} photo(s) available", listing.images.len())
    };
    let size_label = listing
        .size_sqft
        .map(|size| format!(" | {size} sqft"))
        .unwrap_or_default();
    let map_label = if listing.lat.is_some() && listing.lng.is_some() {
        "Map pin available"
    } else {
        "Map pin unavailable"
    };
    let verification = if listing.owner.verified {
        "verified owner"
    } else {
        "owner verification pending"
    };
    let mut card = div()
        .flex()
        .flex_col()
        .gap_4()
        .p_6()
        .rounded(px(CARD_RADIUS))
        .bg(white())
        .border_1()
        .border_color(border())
        .shadow_sm()
        .child(
            div()
                .w_full()
                .h(px(220.0))
                .rounded(px(CONTROL_RADIUS))
                .bg(tint())
                .p_4()
                .text_sm()
                .text_color(bottle_green())
                .child(photo_label),
        )
        .child(
            div()
                .font_family(FONT_FAMILY)
                .text_xl()
                .text_color(ink())
                .child(listing.title.clone()),
        )
        .child(
            div()
                .text_lg()
                .text_color(terracotta())
                .child(format!("BDT {}", listing.price_bdt)),
        )
        .child(div().text_sm().text_color(secondary()).child(format!(
            "{} | {} | {} bed | {} bath{}",
            listing.area, listing.property_type, listing.beds, listing.baths, size_label
        )))
        .child(div().text_sm().text_color(secondary()).child(address))
        .child(
            div()
                .text_sm()
                .text_color(ink())
                .child(if listing.description.is_empty() {
                    "No description provided.".to_string()
                } else {
                    listing.description.clone()
                }),
        )
        .child(div().text_sm().text_color(secondary()).child(format!(
            "Listed by {} ({}) | {} | {}",
            listing.owner.name, verification, listing.status, listing.created_at
        )))
        .child(
            div()
                .text_sm()
                .text_color(secondary())
                .child(format!("{} | Owner ID: {}", map_label, listing.owner.id)),
        );

    if !listing.amenities.is_empty() {
        card = card.child(
            div()
                .flex()
                .flex_wrap()
                .gap_2()
                .children(listing.amenities.iter().map(|amenity| {
                    div()
                        .p_2()
                        .rounded(px(CONTROL_RADIUS))
                        .bg(tint())
                        .text_sm()
                        .text_color(bottle_green())
                        .child(amenity.clone())
                })),
        );
    }

    card
}

impl Render for HomeScreen {
    fn render(&mut self, _window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let content = if self.detail_id.is_some() {
            self.detail_view(cx)
        } else {
            self.home_view(cx)
        };
        div()
            .size_full()
            .id("kuthuri-scroll")
            .overflow_y_scroll()
            .bg(cream())
            .child(content)
    }
}
