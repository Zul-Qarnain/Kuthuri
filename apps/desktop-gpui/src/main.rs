mod api;
mod tokens;
mod ui;

use gpui::{App, Bounds, QuitMode, WindowBounds, WindowOptions, px, size};
use gpui::prelude::*;
use gpui_platform::application;

use ui::HomeScreen;

fn main() {
    application()
        .with_quit_mode(QuitMode::LastWindowClosed)
        .run(|cx: &mut App| {
            let bounds = Bounds::centered(None, size(px(1100.0), px(800.0)), cx);
            cx.open_window(
                WindowOptions {
                    window_bounds: Some(WindowBounds::Windowed(bounds)),
                    ..Default::default()
                },
                |_, cx| cx.new(|_| HomeScreen::new(api::load_listings())),
            )
            .detach_and_log_err(cx);
            cx.activate(true);
        });
}
