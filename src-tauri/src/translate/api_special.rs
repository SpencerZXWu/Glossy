use super::{Failure, TranslationResult};
use crate::{
    classify::Kind,
    settings::{ChatApi, Service},
};
use serde_json::{json, Value};
fn code(lang: &str) -> String {
    match lang {
        "zh-CN" => "zh-Hans".into(),
        "zh-TW" => "zh-Hant".into(),
        _ => lang.to_string(),
    }
}
pub async fn translate(
    client: &reqwest::Client,
    service: Service,
    api: &ChatApi,
    text: &str,
    source: &str,
    target: &str,
    kind: Kind,
) -> Result<TranslationResult, Failure> {
    if service == Service::ApiCaiyun && source != "auto" && source != "zh-CN" && target != "zh-CN" {
        return Err(Failure::plain(
            "Caiyun requires Chinese as the source or target language".into(),
        ));
    }
    let base = api.endpoint.trim_end_matches('/');
    let request = match service {
        Service::ApiDeepl => {
            let mut body = json!({"text":[text],"target_lang":code(target).to_uppercase()});
            if source != "auto" {
                body["source_lang"] =
                    json!(source.split('-').next().unwrap_or(source).to_uppercase());
            }
            client
                .post(if base.ends_with("/translate") {
                    base.to_string()
                } else {
                    format!("{base}/translate")
                })
                .header("Authorization", format!("DeepL-Auth-Key {}", api.api_key))
                .json(&body)
        }
        Service::ApiMicrosoft => {
            let mut req = client
                .post(if base.ends_with("/translate") {
                    base.to_string()
                } else {
                    format!("{base}/translate")
                })
                .query(&[("api-version", "3.0"), ("to", &code(target))])
                .header("Ocp-Apim-Subscription-Key", &api.api_key);
            if !api.model.is_empty() {
                req = req.header("Ocp-Apim-Subscription-Region", &api.model);
            }
            if source != "auto" {
                req = req.query(&[("from", code(source))]);
            }
            req.json(&json!([{"Text":text}]))
        }
        Service::ApiCaiyun => {
            let from = if source == "zh-CN" { "zh" } else { source };
            let to = if target == "zh-CN" { "zh" } else { target };
            client.post(base).header("X-Authorization",format!("token {}",api.api_key)).json(&json!({"source":[text],"trans_type":format!("{from}2{to}"),"detect":source=="auto","media":"text"}))
        }
        _ => return Err(Failure::plain("Unsupported translation provider".into())),
    };
    let response = request
        .timeout(std::time::Duration::from_secs(25))
        .send()
        .await
        .map_err(|_| Failure::plain("Could not reach your translation provider".into()))?;
    if !response.status().is_success() {
        return Err(Failure::plain(format!(
            "Translation provider returned HTTP {}",
            response.status().as_u16()
        )));
    }
    let value: Value = response
        .json()
        .await
        .map_err(|_| Failure::plain("Invalid translation response".into()))?;
    parse(service, &value, text, source, target, kind)
}
fn parse(
    service: Service,
    value: &Value,
    text: &str,
    source: &str,
    target: &str,
    kind: Kind,
) -> Result<TranslationResult, Failure> {
    let translated = match service {
        Service::ApiDeepl => value.pointer("/translations/0/text"),
        Service::ApiMicrosoft => value.pointer("/0/translations/0/text"),
        _ => value.pointer("/target/0"),
    }
    .and_then(Value::as_str)
    .filter(|text| !text.trim().is_empty())
    .ok_or_else(|| Failure::plain("Translation provider returned no text".into()))?;
    let mut result = TranslationResult::new(kind, service.id(), text, target);
    result.translation = translated.into();
    let detected = match service {
        Service::ApiDeepl => value.pointer("/translations/0/detected_source_language"),
        Service::ApiMicrosoft => value.pointer("/0/detectedLanguage/language"),
        _ => None,
    }
    .and_then(Value::as_str);
    result.source_lang = if source == "auto" {
        detected.unwrap_or(source).to_lowercase()
    } else {
        source.into()
    };
    Ok(result)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn native_provider_responses_preserve_lines_and_detected_language() {
        let fixtures = [
            (
                Service::ApiDeepl,
                json!({"translations":[{"text":"早上好\n世界","detected_source_language":"EN"}]}),
            ),
            (
                Service::ApiMicrosoft,
                json!([{"detectedLanguage":{"language":"en"},"translations":[{"text":"早上好\n世界"}]}]),
            ),
            (Service::ApiCaiyun, json!({"target":["早上好\n世界"]})),
        ];
        for (service, value) in fixtures {
            let result = parse(
                service,
                &value,
                "Good morning\nworld",
                "auto",
                "zh-CN",
                Kind::Sentence,
            )
            .unwrap();
            assert_eq!(result.translation, "早上好\n世界");
            assert_eq!(result.provider, service.id());
        }
        assert!(parse(
            Service::ApiDeepl,
            &json!({"translations":[]}),
            "test",
            "en",
            "zh-CN",
            Kind::Sentence
        )
        .is_err());
    }
}
