//! Bounded, process-local results and per-key request coordination.
use std::collections::VecDeque;
use std::future::Future;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

use super::TranslationResult;

type Answer = Result<TranslationResult, String>;
const TTL: Duration = Duration::from_secs(120);
const CAPACITY: usize = 64;

#[derive(Default)]
struct State {
    generation: u64,
    answer: Option<(Instant, Answer)>,
}

#[derive(Default)]
struct Entry {
    state: Mutex<State>,
    gate: tokio::sync::Mutex<()>,
}

pub(super) struct Cache {
    entries: Mutex<VecDeque<(String, Arc<Entry>)>>,
    ttl: Duration,
    capacity: usize,
}

impl Cache {
    fn new(ttl: Duration, capacity: usize) -> Self {
        Self {
            entries: Mutex::new(VecDeque::new()),
            ttl,
            capacity,
        }
    }

    fn entry(&self, key: String) -> Arc<Entry> {
        let mut entries = self.entries.lock().expect("cache lock");
        if let Some(index) = entries.iter().position(|(stored, _)| *stored == key) {
            let item = entries.remove(index).expect("existing cache entry");
            let entry = item.1.clone();
            entries.push_back(item);
            return entry;
        }
        let entry = Arc::new(Entry::default());
        if entries.len() >= self.capacity {
            if let Some(index) = entries
                .iter()
                .position(|(_, entry)| Arc::strong_count(entry) == 1)
            {
                entries.remove(index);
            } else {
                // All slots have active callers. Do not retain another key.
                return entry;
            }
        }
        entries.push_back((key, entry.clone()));
        entry
    }

    pub(super) fn clear(&self) {
        self.entries.lock().expect("cache lock").clear();
    }

    pub(super) async fn run<F, Fut>(&self, key: String, force: bool, make: F) -> Answer
    where
        F: FnOnce() -> Fut,
        Fut: Future<Output = Answer>,
    {
        let entry = self.entry(key);
        let observed = {
            let state = entry.state.lock().expect("cache state");
            if !force {
                if let Some((at, Ok(answer))) = &state.answer {
                    if at.elapsed() < self.ttl {
                        return Ok(answer.clone());
                    }
                }
            }
            state.generation
        };
        // Cancellation drops this guard, so a waiting caller can retry.
        let _guard = entry.gate.lock().await;
        {
            let state = entry.state.lock().expect("cache state");
            if let Some((at, answer)) = &state.answer {
                if state.generation != observed
                    || (!force && answer.is_ok() && at.elapsed() < self.ttl)
                {
                    return answer.clone();
                }
            }
        }
        let answer = make().await;
        let mut state = entry.state.lock().expect("cache state");
        state.generation = state.generation.wrapping_add(1);
        // A failure is shared with callers already waiting, never a cache hit
        // for a later request. Empty results are also retried.
        state.answer = Some((Instant::now(), answer.clone()));
        if answer
            .as_ref()
            .is_ok_and(|value| value.translation.trim().is_empty())
        {
            state.answer = None;
        }
        answer
    }
}

pub(super) fn shared() -> &'static Cache {
    static CACHE: OnceLock<Cache> = OnceLock::new();
    CACHE.get_or_init(|| Cache::new(TTL, CAPACITY))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    fn answer(text: &str) -> TranslationResult {
        let mut result =
            TranslationResult::new(crate::classify::Kind::Word, "test", "source", "zh-CN");
        result.translation = text.into();
        result
    }

    #[test]
    fn reuse_force_failures_expiry_and_capacity() {
        tauri::async_runtime::block_on(async {
            let cache = Cache::new(TTL, 2);
            assert_eq!(
                cache
                    .run("a".into(), false, || async { Ok(answer("one")) })
                    .await
                    .unwrap()
                    .translation,
                "one"
            );
            assert_eq!(
                cache
                    .run("a".into(), false, || async { panic!("cache miss") })
                    .await
                    .unwrap()
                    .translation,
                "one"
            );
            assert_eq!(
                cache
                    .run("a".into(), true, || async { Ok(answer("two")) })
                    .await
                    .unwrap()
                    .translation,
                "two"
            );
            cache
                .run("b".into(), false, || async { Err("failure".into()) })
                .await
                .unwrap_err();
            assert!(cache
                .run("b".into(), false, || async { Ok(answer("retry")) })
                .await
                .is_ok());
            cache
                .run("c".into(), false, || async { Ok(answer("three")) })
                .await
                .unwrap();
            assert_eq!(cache.entries.lock().unwrap().len(), 2);
            cache.clear();
            assert!(cache.entries.lock().unwrap().is_empty());
            let expired = Cache::new(Duration::ZERO, 1);
            expired
                .run("a".into(), false, || async { Ok(answer("old")) })
                .await
                .unwrap();
            assert_eq!(
                expired
                    .run("a".into(), false, || async { Ok(answer("new")) })
                    .await
                    .unwrap()
                    .translation,
                "new"
            );
        });
    }

    #[test]
    fn concurrent_identical_requests_share_one_work_item() {
        tauri::async_runtime::block_on(async {
            let cache = Arc::new(Cache::new(TTL, 4));
            let count = Arc::new(AtomicUsize::new(0));
            let mut jobs = Vec::new();
            for _ in 0..12 {
                let cache = cache.clone();
                let count = count.clone();
                jobs.push(tokio::spawn(async move {
                    cache
                        .run("same".into(), false, || async {
                            count.fetch_add(1, Ordering::SeqCst);
                            tokio::time::sleep(Duration::from_millis(20)).await;
                            Ok(answer("shared"))
                        })
                        .await
                        .unwrap()
                }));
            }
            for job in jobs {
                assert_eq!(job.await.unwrap().translation, "shared");
            }
            assert_eq!(count.load(Ordering::SeqCst), 1);
        });
    }

    #[test]
    fn cancelled_work_does_not_block_the_next_request() {
        tauri::async_runtime::block_on(async {
            let cache = Arc::new(Cache::new(TTL, 2));
            let worker = cache.clone();
            let (started, ready) = tokio::sync::oneshot::channel();
            let task = tokio::spawn(async move {
                worker
                    .run("cancel".into(), false, || async {
                        let _ = started.send(());
                        std::future::pending::<Answer>().await
                    })
                    .await
            });
            ready.await.unwrap();
            task.abort();
            let _ = task.await;
            let value = tokio::time::timeout(
                Duration::from_secs(1),
                cache.run("cancel".into(), false, || async { Ok(answer("recovered")) }),
            )
            .await
            .unwrap()
            .unwrap();
            assert_eq!(value.translation, "recovered");
        });
    }
}
