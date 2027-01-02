use super::*;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};

const FILE: &str = "tags/Theme.md";
const OP: &str = "80a13a6d-095a-488c-aaea-26eb856d254e";
const HEAD: &str = "1111111111111111111111111111111111111111";
const PARENT: &str = "2222222222222222222222222222222222222222";
const ROOT: &str = "3333333333333333333333333333333333333333";
const TAGS: &str = "4444444444444444444444444444444444444444";
const BLOB: &str = "5555555555555555555555555555555555555555";
const TEXT: &str = "---\r\nfragments:\r\n  - J3,15-16\r\n---\r\n\r\n# Theme\r\nOriginal prose.\r\n";
fn db() -> Connection {
    let db = Connection::open_in_memory().unwrap();
    db.execute_batch("CREATE TABLE books(abbr TEXT,book_id TEXT);CREATE TABLE verses(book_id TEXT,chapter INT,verse INT);
    CREATE TABLE fathers_passages(work_id TEXT,chapter INT,ordinal INT);INSERT INTO books VALUES ('J','John');
    INSERT INTO verses VALUES ('John',3,15),('John',3,16),('John',3,16),('John',3,17),('John',3,19);
    INSERT INTO books VALUES ('LXX-Rdz','LXX-GEN'),('LXX-4Mch','LXX-4MA'),('Rdz','Gen');
    INSERT INTO verses VALUES ('LXX-GEN',1,1),('LXX-GEN',1,2),('LXX-4MA',1,1),('Gen',1,1);
    INSERT INTO fathers_passages VALUES('Ef',0,1);").unwrap();
    db
}
fn api<'a>(github: &'a GitHub, stub: Stub<'a>) -> TagApi<'a> {
    TagApi {
        access: Access {
            github,
            credentials: Credentials {
                user: User {
                    id: 7,
                    login: "tester".into(),
                },
                token: String::new(),
                generation: 0,
            },
        },
        target: Target {
            id: 73,
            owner: "fixture".into(),
            repo: "reader".into(),
        },
        app_id: 82,
        stub: Some(stub),
    }
}

#[test]
fn paths_and_range_documents_reject_wrong_targets() {
    assert_eq!(
        tag_name("tags/Życie czytelnika.md").unwrap(),
        "Życie czytelnika"
    );
    for path in [
        "tags/a\u{301}.md",
        "/tags/A.md",
        "tags/../README.md",
        "kdzj/notes/x.md",
        "tags/file%2fescape.md",
        "tags/A.md/y.md",
    ] {
        assert!(tag_name(path).is_err(), "{path}");
    }
    let db = db();
    let replace = |f: &str| validate_change(&db, "Theme", Some(TEXT), f, &[]);
    assert!(replace(TEXT).is_ok());
    for malformed in [
        TEXT.replace("15-16", "14-16"),
        TEXT.replace("15-16", "17-19"),
        TEXT.replace("15-16", "19-15"),
        TEXT.replace("J3,15-16", "NoSuchBook1,1"),
        TEXT.replace("# Theme", "no heading"),
        TEXT.replace("J3,15-16", "J0,1"),
    ] {
        assert!(replace(&malformed).is_err(), "{malformed}");
    }
    assert!(replace(&TEXT.replace("J3,15-16", "Ignatius/Ef0,1")).is_ok());
    assert!(replace(&TEXT.replace("J3,15-16", "Ignatius/Ef0,2")).is_err());
}
#[test]
fn semantic_addition_preserves_prose_and_eol() {
    let requests = vec!["J3,16".into(), "J3,17".into(), "J3,17".into()];
    let expected = TEXT.replace("16\r\n---", "16\r\n  - J3,17\r\n---");
    assert!(validate_change(&db(), "Theme", Some(TEXT), &expected, &requests).is_ok());
    assert!(validate_change(
        &db(),
        "Theme",
        Some(TEXT),
        &expected.replace("Original", "Different"),
        &requests
    )
    .is_err());
    assert!(validate_change(
        &db(),
        "Theme",
        None,
        "---\nfragments:\n  - J3,16\n---\n\n# Theme\n",
        &["J3,16".into()]
    )
    .is_ok());
}
#[test]
fn lxx_tag_references_preserve_namespace_and_allow_only_single_semantic_additions() {
    let source = "---\nfragments:\n  - Rdz1,1\n---\n\n# Theme\nOriginal prose.\n";
    let next = source.replace("Rdz1,1\n---", "Rdz1,1\n  - LXX-Rdz1,1\n  - LXX-4Mch1,1\n---");
    let additions = vec!["LXX-Rdz1,1".into(), "LXX-4Mch1,1".into()];
    assert!(validate_change(&db(), "Theme", Some(source), &next, &additions).is_ok());
    let range = next.replace("LXX-Rdz1,1", "LXX-Rdz1,1-2");
    assert!(validate_change(&db(), "Theme", Some(&next), &range, &[]).is_ok());
    assert!(validate_change(&db(), "Theme", Some(source), &range, &["LXX-Rdz1,1-2".into()]).is_err());
    let seed = "---\nfragments:\n  - LXX-4Mch1,1\n---\n\n# Theme\n";
    assert!(validate_change(&db(), "Theme", None, seed, &["LXX-4Mch1,1".into()]).is_ok());
    assert!(Range::parse_single("LXX-Rdz1,1-1").is_err());
    assert!(Range::parse("Ignatius/LXX-Rdz0,1").is_err());
    assert!(Range::parse("LXX-Rdz0,1").is_err());
}
#[test]
fn unsafe_tree_modes_and_partial_trees_never_count_as_absence() {
    let row = |mode: &str, truncated: bool| json!({"tree":[{"path":"Theme.md","mode":mode,"type":"blob","sha":BLOB}],"truncated":truncated});
    assert!(tree_entry(&row("120000", false), "Theme.md", "100644", "blob").is_err());
    assert!(tree_entry(&row("100644", true), "Other.md", "100644", "blob").is_err());
    assert!(
        tree_entry(&row("100644", false), "Other.md", "100644", "blob")
            .unwrap()
            .is_none()
    );
}
#[test]
fn permissions_and_branch_rules_are_rechecked_before_each_write() {
    let github = GitHub::new();
    let allowed = AtomicBool::new(true);
    let protected = AtomicBool::new(false);
    let selected = AtomicBool::new(true);
    let calls = AtomicUsize::new(0);
    let stub = |method: Method, path: &[&str], _: &[(&str, String)], _: Option<Value>| {
        if method != Method::GET {
            calls.fetch_add(1, Ordering::SeqCst);
            return Ok(json!({}));
        }
        match path {
            ["user"] => Ok(json!({"id":7,"login":"tester"})),
            ["repositories", "73"] => Ok(
                json!({"id":73,"owner":{"id":80,"login":"fixture"},"name":"reader","full_name":"fixture/reader","private":false,
                "visibility":"public","permissions":{"push":allowed.load(Ordering::SeqCst)},"archived":false,"disabled":false,"default_branch":"main"}),
            ),
            ["user", "installations"] => Ok(
                json!({"installations":[{"id":91,"app_id":82,"account":{"id":80},"permissions":{"contents":"write","pull_requests":"write"}}]}),
            ),
            ["user", "installations", "91", "repositories"] => {
                Ok(if selected.load(Ordering::SeqCst) {
                    json!({"repositories":[{"id":73}]})
                } else {
                    json!({"repositories":[]})
                })
            }
            ["repos", "fixture", "reader", "collaborators", "tester", "permission"] => {
                Ok(json!({"permission":"write"}))
            }
            ["repos", "fixture", "reader", "branches", "main"] => {
                Ok(json!({"name":"main","protected":protected.load(Ordering::SeqCst)}))
            }
            _ => panic!("unexpected GET {path:?}"),
        }
    };
    let api = api(&github, &stub);
    tauri::async_runtime::block_on(async {
        assert!(api.rights(Some("main")).await.unwrap().can_write);
        let send = || {
            api.mutate(
                "main",
                false,
                Method::PATCH,
                &["git", "refs", "heads", "main"],
                json!({"force":false}),
            )
        };
        allowed.store(false, Ordering::SeqCst);
        assert_eq!(send().await.unwrap_err(), "BLOCKED_PERMISSION");
        allowed.store(true, Ordering::SeqCst);
        selected.store(false, Ordering::SeqCst);
        assert_eq!(send().await.unwrap_err(), "BLOCKED_PERMISSION");
        selected.store(true, Ordering::SeqCst);
        protected.store(true, Ordering::SeqCst);
        assert_eq!(send().await.unwrap_err(), "REVIEW_REQUIRED");
        assert_eq!(calls.load(Ordering::SeqCst), 0);
        protected.store(false, Ordering::SeqCst);
        send().await.unwrap();
        assert_eq!(calls.load(Ordering::SeqCst), 1);
    });
}
#[test]
fn existing_pull_is_reconciled_without_additional_writes() {
    let github = GitHub::new();
    let op = Operation::new(7, OP, FILE, "main").unwrap();
    let state = AtomicUsize::new(0);
    let revision = json!({"sha":HEAD,"parents":[{"sha":PARENT}],
        "commit":{"message":op.message(),"tree":{"sha":ROOT}},"files":[{"filename":FILE,"status":"modified"}]});
    let stub = |method: Method, path: &[&str], args: &[(&str, String)], _: Option<Value>| {
        assert_eq!(
            method,
            Method::GET,
            "recovery must not create a second ref or PR"
        );
        match &path[3..] {
            ["pulls"] => {
                assert!(
                    args.iter()
                        .any(|(key, value)| *key == "head"
                            && value == &format!("fixture:{}", op.name))
                );
                let s = state.load(Ordering::SeqCst);
                Ok(
                    json!([{"state":if s==1 {"closed"}else{"open"},"number":5,"user":{"id":7},"base":{"ref":"main","repo":{"id":73}},
                    "head":{"ref":op.name,"sha":HEAD,"repo":{"id":if s==2{74}else{73}}}}]),
                )
            }
            ["git", "ref", "heads", "didaske", _] => Ok(
                json!({"ref":format!("refs/heads/{}",op.name),"object":{"type":"commit","sha":HEAD}}),
            ),
            ["commits", HEAD] => Ok(revision.clone()),
            ["commits", "main"] => Ok(json!({"sha":PARENT})),
            ["git", "trees", ROOT] => Ok(
                json!({"sha":ROOT,"truncated":false,"tree":[{"mode":"040000","type":"tree","path":"tags","sha":TAGS}]}),
            ),
            ["git", "trees", TAGS] => Ok(
                json!({"sha":TAGS,"truncated":false,"tree":[{"mode":"100644","type":"blob","path":"Theme.md","sha":BLOB}]}),
            ),
            ["git", "blobs", BLOB] => Ok(
                json!({"sha":BLOB,"encoding":"base64","size":TEXT.len(),"content":STANDARD.encode(TEXT)}),
            ),
            _ => panic!("unexpected GET {path:?}"),
        }
    };
    let api = api(&github, &stub);
    tauri::async_runtime::block_on(async {
        let receipt = api.find(&op).await.unwrap().unwrap();
        assert_eq!(receipt["markdown"], TEXT);
        assert_eq!(receipt["state"], "awaiting-review");
        assert_eq!(
            receipt["pullRequestUrl"],
            "https://github.com/fixture/reader/pull/5"
        );
        state.store(1, Ordering::SeqCst);
        assert_eq!(api.find(&op).await.unwrap_err(), "PROPOSAL_CLOSED");
        state.store(2, Ordering::SeqCst);
        assert_eq!(api.find(&op).await.unwrap_err(), "UNEXPECTED_PROPOSAL");
    });
}

#[test]
fn github_error_responses_use_only_local_controlled_transport() {
    use std::io::{BufRead, BufReader, Write};
    use std::net::TcpListener;
    use std::thread;

    let server = TcpListener::bind(("127.0.0.1", 0)).unwrap();
    let address = server.local_addr().unwrap();
    let thread = thread::spawn(move || {
        for (status, headers, body) in [
            (
                "403 Forbidden",
                "",
                "{\"message\":\"Protected branch update failed\"}",
            ),
            (
                "302 Found",
                "Location: http://127.0.0.1:1/redirected\r\n",
                "",
            ),
            (
                "429 Too Many Requests",
                "Retry-After: 7\r\n",
                "{\"message\":\"Please retry later\"}",
            ),
        ] {
            let (mut socket, _) = server.accept().unwrap();
            let mut request = BufReader::new(&socket);
            let mut line = String::new();
            loop {
                line.clear();
                if request.read_line(&mut line).unwrap() == 0 || line == "\r\n" {
                    break;
                }
            }
            write!(socket,"HTTP/1.1 {status}\r\nContent-Type: application/json\r\nConnection: close\r\n{headers}Content-Length: {}\r\n\r\n{body}",body.len()).unwrap();
        }
    });
    let github = GitHub::new();
    let stub = |_: Method, _: &[&str], _: &[(&str, String)], _: Option<Value>| {
        panic!("A rate-limited request escaped the local backoff")
    };
    let api = api(&github, &stub);
    let client = Client::builder()
        .no_proxy()
        .redirect(Policy::none())
        .build()
        .unwrap();
    tauri::async_runtime::block_on(async {
        for expected in ["REVIEW_REQUIRED", "HTTP_302", "HTTP_429"] {
            let request = client.get(format!("http://{address}/fixture"));
            assert_eq!(
                super::super::receive_response(request, Some(&api.access))
                    .await
                    .unwrap_err(),
                expected
            );
        }
        assert!(
            github.lock().unwrap().tag_retry_at.unwrap() > Instant::now() + Duration::from_secs(5)
        );
        assert_eq!(api.rights(None).await.err().as_deref(), Some("HTTP_429"));
    });
    thread.join().unwrap();
}

#[test]
fn tag_filenames_fit_portable_length_and_device_rules() {
    let path = |name: &str| format!("tags/{name}.md");
    for name in [
        "CON", "pRn", "auX", "Nul", "com1", "COM9", "lpt1", "LPT9", "com¹", "Com²", "COM³", "lpt¹",
        "LPT²", "lPt³",
    ] {
        assert!(tag_name(&path(name)).is_err(), "{name}");
    }
    for name in [
        "CON-text",
        "computer",
        "COM10",
        "LPT10",
        "Com 1",
        "NUL_1",
        "consolation",
    ] {
        assert!(tag_name(&path(name)).is_ok(), "{name}");
    }
    let boundary = format!("{}{}é", "𐐀".repeat(57), "x".repeat(22));
    assert_eq!(boundary.chars().count(), 80);
    assert_eq!(boundary.len() + 3, 255);
    assert!(tag_name(&path(&boundary)).is_ok());
    assert!(tag_name(&path(&boundary.replacen('x', "é", 1))).is_err());
    assert!(tag_name(&path(&"a".repeat(81))).is_err());
}

#[test]
fn existing_case_and_canonical_variants_block_tag_creation() {
    let tree = |names: &[&str]| {
        json!({"truncated":false,"tree":names.iter().map(|n|
        json!({"path":n,"mode":"100644","type":"blob","sha":BLOB})).collect::<Vec<_>>()})
    };
    for (names, requested) in [
        (vec!["Faith.md"], "faith.md"),
        (vec!["Faith.md", "faith.md"], "Faith.md"),
        (vec!["Łaska.MD"], "łaska.md"),
        (vec!["E\u{301}lan.md"], "Élan.md"),
    ] {
        assert_eq!(
            tree_entry(&tree(&names), requested, "100644", "blob").unwrap_err(),
            "TAG_PATH_COLLISION"
        );
    }
    assert_eq!(
        tree_entry(&tree(&["Faith.md"]), "Faith.md", "100644", "blob")
            .unwrap()
            .as_deref(),
        Some(BLOB)
    );
    assert!(
        tree_entry(&tree(&["Faith.md"]), "Hope.md", "100644", "blob")
            .unwrap()
            .is_none()
    );
}
