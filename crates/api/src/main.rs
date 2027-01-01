use kuthuri_api::{build_app, config::Config, state::AppState};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let config = Config::from_env();
    let port = config.port;
    let state = AppState::connect(config)
        .await
        .map_err(|e| anyhow::anyhow!("failed to initialize application: {e}"))?;
    let app = build_app(state);
    let listener = tokio::net::TcpListener::bind(("0.0.0.0", port)).await?;
    println!("kuthuri-api listening on http://0.0.0.0:{port}");
    axum::serve(listener, app).await?;
    Ok(())
}
