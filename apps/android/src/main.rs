mod model;
mod api;

slint::include_modules!();

fn main() {
    let app = ListingsScreen::new().unwrap();
    app.run();
}
