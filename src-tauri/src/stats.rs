//! What the deployment says about its own counters, for the one running it.
//!
//! The server keeps a day's counters to hold the free allowance honest;
//! `/v1/stats` is those same numbers read the other way round — how much of the
//! day is gone. The token is held only in the current Rust session.
//!
//! Nothing about the report touches the counters: it books no characters and
//! moves no allowance, which is what makes it safe to ask for as often as one
//! likes.

use crate::translate::cloud_endpoint;

/// Answers the window knows how to say.
///
/// A key rather than a sentence: the window is the only thing that knows which
/// language it is drawn in, and a report that could not be read has to read as
/// plainly as anything else on the page.
pub const NO_TOKEN: &str = "dev.noToken";
pub const REFUSED: &str = "dev.refused";
pub const CLOSED: &str = "dev.closed";
pub const UNREADABLE: &str = "dev.unreadable";

/// Asks the deployment this build translates through for its report.
///
/// The address is the one the app already talks to rather than a second field
/// to fill in: a page that could be pointed anywhere would be a page that reads
/// somebody else's counters.
pub async fn report(token: &str) -> Result<serde_json::Value, String> {
    let token = token.trim();
    if token.is_empty() {
        return Err(NO_TOKEN.to_string());
    }
    let endpoint = cloud_endpoint().map_err(|_| UNREADABLE.to_string())?;
    if !endpoint.starts_with("https://") {
        return Err(UNREADABLE.into());
    }
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(std::time::Duration::from_secs(12))
        .build()
        .map_err(|_| UNREADABLE.to_string())?;
    let response = client
        .get(format!("{endpoint}/v1/stats"))
        .header("Authorization", format!("Bearer {token}"))
        .send()
        .await
        .map_err(|error| {
            crate::log::note!("glossy: the server report could not be read: {error}");
            UNREADABLE.to_string()
        })?;

    let status = response.status();
    let body = response.text().await.map_err(|_| UNREADABLE.to_string())?;

    parse(status, &body)
}

fn parse(status: reqwest::StatusCode, body: &str) -> Result<serde_json::Value, String> {
    let value: serde_json::Value = serde_json::from_str(body).map_err(|_| UNREADABLE)?;
    if status == reqwest::StatusCode::FORBIDDEN {
        return Err(match value["code"].as_str() {
            Some("forbidden") => REFUSED,
            Some("not_configured") => CLOSED,
            _ => UNREADABLE,
        }
        .into());
    }
    if !status.is_success()
        || value["ok"] != true
        || value["service"] != "glossy-cloud"
        || !value["today"].is_object()
    {
        return Err(UNREADABLE.into());
    }
    Ok(value)
}

#[test]
fn only_explicit_denial_counts() {
    use reqwest::StatusCode as Code;
    assert_eq!(
        parse(Code::FORBIDDEN, r#"{"code":"forbidden"}"#).unwrap_err(),
        REFUSED
    );
    assert_eq!(
        parse(Code::FORBIDDEN, r#"{"code":"not_configured"}"#).unwrap_err(),
        CLOSED
    );
    assert_eq!(parse(Code::FORBIDDEN, "{}").unwrap_err(), UNREADABLE);
    assert!(parse(Code::OK, "{}").is_err());
    assert!(parse(
        Code::OK,
        r#"{"service":"glossy-cloud","ok":true,"today":{}}"#
    )
    .is_ok());
}
