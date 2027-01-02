//! Semantic updates to public tag files. All REST writes target a repository bound
//! by the bundled configuration and a freshly checked installation and user grant.
use super::*;
use regex::Regex;
use rusqlite::Connection;
use std::sync::OnceLock;
use unicode_normalization::{is_nfc, UnicodeNormalization};

const MAX_TAG_BYTES: usize = 512 * 1024;
const MAX_RANGES: usize = 4096;
const MAX_ADDITIONS: usize = 128;
const CONFIG: &str = include_str!("../../../src/app-config.json");

struct Target {
    id: u64,
    owner: String,
    repo: String,
}
impl Target {
    fn configured(expected: Option<u64>) -> Result<Self> {
        let cfg: Value =
            serde_json::from_str(CONFIG).map_err(|_| "INVALID_PUBLIC_CONFIGURATION")?;
        let id = cfg["repositoryId"]
            .as_u64()
            .filter(|n| *n > 0)
            .ok_or("INVALID_PUBLIC_CONFIGURATION")?;
        let (owner, repo) = string(&cfg, "repository")?
            .split_once('/')
            .ok_or("INVALID_PUBLIC_CONFIGURATION")?;
        if [owner, repo]
            .iter()
            .any(|v| v.is_empty() || v.contains('/') || *v == "." || *v == "..")
            || expected.is_some_and(|e| e != id)
        {
            return Err("REPOSITORY_CHANGED".into());
        }
        Ok(Self {
            id,
            owner: owner.into(),
            repo: repo.into(),
        })
    }
    fn validate(&self, v: &Value) -> Result<()> {
        if super::id(v)? != self.id
            || v["owner"]["login"] != self.owner
            || v["name"] != self.repo
            || v["visibility"] != "public"
            || v["private"] != false
            || v["full_name"] != format!("{}/{}", self.owner, self.repo)
        {
            return Err("REPOSITORY_CHANGED".into());
        }
        Ok(())
    }
}
fn windows_device_name(stem: &str) -> bool {
    let upper = stem.to_ascii_uppercase();
    if matches!(upper.as_str(), "CON" | "PRN" | "AUX" | "NUL") {
        return true;
    }
    upper
        .strip_prefix("COM")
        .or_else(|| upper.strip_prefix("LPT"))
        .is_some_and(|suffix| {
            matches!(
                suffix,
                "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³"
            )
        })
}

fn tag_name(path: &str) -> Result<&str> {
    static NAME: OnceLock<Regex> = OnceLock::new();
    let pattern =
        NAME.get_or_init(|| Regex::new(r"^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]{0,79}\z").unwrap());
    path.strip_prefix("tags/")
        .and_then(|p| p.strip_suffix(".md"))
        .filter(|n| {
            is_nfc(n)
                && n.trim() == *n
                && n.len() + ".md".len() <= 255
                && pattern.is_match(n)
                && !windows_device_name(n)
        })
        .ok_or_else(|| "INVALID_TAG_PATH".into())
}
#[derive(Clone, PartialEq, Debug)]
struct Range {
    fathers: bool,
    book: String,
    chapter: u16,
    first: u16,
    last: u16,
}
impl Range {
    fn parse(value: &str) -> Result<Self> {
        static RE: OnceLock<Regex> = OnceLock::new();
        let c=RE.get_or_init(||Regex::new(r"^(?:(Ignatius)/)?(LXX-[1-4]?[\p{L}]+|[1-3]?[\p{L}]+)([0-9]{1,3}),([0-9]{1,3})(?:-([0-9]{1,3}))?\z").unwrap())
            .captures(value).ok_or("INVALID_TAG_RANGE")?;
        let chapter = c[3].parse().map_err(|_| "INVALID_TAG_RANGE")?;
        let first = c[4].parse().map_err(|_| "INVALID_TAG_RANGE")?;
        let last = c
            .get(5)
            .map(|s| s.as_str().parse())
            .transpose()
            .map_err(|_| "INVALID_TAG_RANGE")?
            .unwrap_or(first);
        let fathers = c.get(1).is_some();
        if (!fathers && chapter == 0)
            || first == 0
            || last < first
            || (fathers && c[2].starts_with("LXX-"))
        {
            return Err("INVALID_TAG_RANGE".into());
        }
        Ok(Self {
            fathers,
            book: c[2].into(),
            chapter,
            first,
            last,
        })
    }
    fn parse_single(value: &str) -> Result<Self> {
        // The LXX book namespace contains a hyphen; only the verse suffix
        // distinguishes an explicit range from a single reference.
        if value
            .rsplit_once(',')
            .is_some_and(|(_, verse)| verse.contains('-'))
        {
            return Err("INVALID_TAG_FRAGMENT".into());
        }
        Self::parse(value)
    }
    fn covers(&self, r: &Self) -> bool {
        self.fathers == r.fathers
            && self.book == r.book
            && self.chapter == r.chapter
            && self.first <= r.first
            && self.last >= r.last
    }
    fn exists(&self, db: &Connection) -> Result<()> {
        let query = if self.fathers {
            "SELECT count(*) FROM fathers_passages WHERE work_id=? AND chapter=? AND ordinal BETWEEN ? AND ?"
        } else {
            "SELECT count(DISTINCT verse) FROM verses WHERE book_id=(SELECT book_id FROM books WHERE abbr=?) AND chapter=? AND verse BETWEEN ? AND ?"
        };
        let n: u32 = db
            .prepare_cached(query)
            .and_then(|mut stmt| {
                stmt.query_row(
                    rusqlite::params![self.book, self.chapter, self.first, self.last],
                    |row| row.get(0),
                )
            })
            .map_err(|_| "SNAPSHOT_UNAVAILABLE")?;
        if n != u32::from(self.last - self.first + 1) {
            return Err("INVALID_TAG_RANGE".into());
        }
        Ok(())
    }
}
struct Document<'a> {
    raw: &'a str,
    insert: usize,
    eol: &'a str,
    ranges: Vec<Range>,
}
impl<'a> Document<'a> {
    fn parse(raw: &'a str) -> Result<Self> {
        if raw.len() > MAX_TAG_BYTES || raw.contains('\0') {
            return Err("INVALID_TAG_MARKDOWN".into());
        }
        let mut lines = raw.split_inclusive('\n');
        let line = |s: &'a str| {
            s.strip_suffix("\r\n")
                .or_else(|| s.strip_suffix('\n'))
                .unwrap_or(s)
        };
        let open = lines.next().ok_or("INVALID_TAG_MARKDOWN")?;
        let eol = match open {
            "---\r\n" => "\r\n",
            "---\n" => "\n",
            _ => return Err("INVALID_TAG_MARKDOWN".into()),
        };
        let header = lines.next().ok_or("INVALID_TAG_MARKDOWN")?;
        if line(header) != "fragments:" {
            return Err("INVALID_TAG_MARKDOWN".into());
        }
        let mut insert = open.len() + header.len();
        let mut ranges = Vec::new();
        loop {
            let s = lines.next().ok_or("INVALID_TAG_MARKDOWN")?;
            if line(s) == "---" {
                break;
            }
            let reference = line(s).strip_prefix("  - ").ok_or("INVALID_TAG_MARKDOWN")?;
            if ranges.len() >= MAX_RANGES {
                return Err("INVALID_TAG_MARKDOWN".into());
            }
            ranges.push(Range::parse(reference.trim())?);
            insert += s.len();
        }
        let title = lines
            .map(line)
            .find(|l| !l.is_empty())
            .and_then(|l| l.strip_prefix("# "));
        if ranges.is_empty() || title.is_none_or(|t| t.trim().is_empty()) {
            return Err("INVALID_TAG_MARKDOWN".into());
        }
        Ok(Self {
            raw,
            insert,
            eol,
            ranges,
        })
    }
    fn append(&self, fragments: &[String]) -> Result<String> {
        let mut ranges = self.ranges.clone();
        let mut items = String::new();
        for f in fragments {
            let range = Range::parse_single(f)?;
            if !ranges.iter().any(|r| r.covers(&range)) {
                items.push_str("  - ");
                items.push_str(f);
                items.push_str(self.eol);
                ranges.push(range);
            }
        }
        Ok(format!(
            "{}{}{}",
            &self.raw[..self.insert],
            items,
            &self.raw[self.insert..]
        ))
    }
}
fn validate_change(
    db: &Connection,
    name: &str,
    old: Option<&str>,
    proposed: &str,
    fragments: &[String],
) -> Result<()> {
    let doc = Document::parse(proposed)?;
    if fragments.len() > MAX_ADDITIONS {
        return Err("INVALID_TAG_CHANGE".into());
    }
    for fragment in fragments {
        Range::parse_single(fragment)?;
    }
    if !fragments.is_empty() {
        let expected = if let Some(raw) = old {
            Document::parse(raw)?.append(fragments)?
        } else {
            let seed = format!("---\nfragments:\n  - {}\n---\n\n# {name}\n", fragments[0]);
            Document::parse(&seed)?.append(&fragments[1..])?
        };
        if proposed != expected {
            return Err("INVALID_TAG_CHANGE".into());
        }
    }
    for range in &doc.ranges {
        range.exists(db)?;
    }
    Ok(())
}

struct Rights {
    branch: String,
    can_write: bool,
    can_propose: bool,
    protected: bool,
}
#[cfg(test)]
type Stub<'a> =
    &'a (dyn Fn(Method, &[&str], &[(&str, String)], Option<Value>) -> Result<Value> + Sync);

struct TagApi<'a> {
    app_id: u64,
    #[cfg(test)]
    stub: Option<Stub<'a>>,
    access: Access<'a>,
    target: Target,
}
impl<'a> TagApi<'a> {
    fn new(github: &'a GitHub, account: u64, expected: Option<u64>) -> Result<Self> {
        Ok(Self {
            access: Access::new(github, account)?,
            app_id: app_id()?,
            #[cfg(test)]
            stub: None,
            target: Target::configured(expected)?,
        })
    }
    async fn call(
        &self,
        method: Method,
        path: &[&str],
        args: &[(&str, String)],
        body: Option<Value>,
    ) -> Result<Value> {
        let a = &self.access;
        a.github.generation(a.credentials.generation)?;
        if a.github
            .lock()?
            .tag_retry_at
            .is_some_and(|deadline| deadline > Instant::now())
        {
            return Err("HTTP_429".into());
        }
        #[cfg(test)]
        if let Some(stub) = self.stub {
            return stub(method, path, args, body);
        }
        let mut r = request(&a.github.http, &a.credentials.token, method, path).query(args);
        if let Some(v) = body {
            r = r.json(&v);
        }
        let result = super::receive_response(r, Some(a)).await?;
        a.github.generation(a.credentials.generation)?;
        Ok(result)
    }
    async fn repo(
        &self,
        method: Method,
        tail: &[&str],
        args: &[(&str, String)],
        body: Option<Value>,
    ) -> Result<Value> {
        let mut path = vec![
            "repos",
            self.target.owner.as_str(),
            self.target.repo.as_str(),
        ];
        path.extend(tail);
        self.call(method, &path, args, body).await
    }
    async fn get(&self, tail: &[&str]) -> Result<Value> {
        self.repo(Method::GET, tail, &[], None).await
    }
    async fn find_row(
        &self,
        path: &[&str],
        key: &str,
        predicate: impl Fn(&Value) -> bool,
    ) -> Result<Option<Value>> {
        for page in 1..=100 {
            let v = self
                .call(
                    Method::GET,
                    path,
                    &[("page", page.to_string()), ("per_page", "100".into())],
                    None,
                )
                .await?;
            let rows = v[key].as_array().ok_or("INVALID_GITHUB_RESPONSE")?;
            if let Some(r) = rows.iter().find(|v| predicate(v)) {
                return Ok(Some(r.clone()));
            }
            if rows.len() < 100 {
                return Ok(None);
            }
        }
        Err("INCOMPLETE_INSTALLATION_LIST".into())
    }
    async fn rights(&self, branch: Option<&str>) -> Result<Rights> {
        let identity = self.call(Method::GET, &["user"], &[], None).await?;
        if super::id(&identity)? != self.access.credentials.user.id {
            return Err("ACCOUNT_CHANGED".into());
        }
        let metadata = self
            .call(
                Method::GET,
                &["repositories", &self.target.id.to_string()],
                &[],
                None,
            )
            .await?;
        self.target.validate(&metadata)?;
        let default = string(&metadata, "default_branch")?;
        if branch.is_some_and(|b| b != default) {
            return Err("BRANCH_CHANGED".into());
        }
        let mut rights = Rights {
            branch: default.to_owned(),
            can_write: false,
            can_propose: false,
            protected: false,
        };
        if metadata["permissions"]["push"] != true
            || metadata["archived"] != false
            || metadata["disabled"] != false
        {
            return Ok(rights);
        }
        let expected_app = self.app_id;
        let owner_id = super::id(&metadata["owner"])?;
        let install = self
            .find_row(&["user", "installations"], "installations", |i| {
                i["app_id"] == expected_app
                    && i["account"]["id"] == owner_id
                    && i["suspended_at"].is_null()
            })
            .await?;
        let Some(install) = install else {
            return Ok(rights);
        };
        if install["permissions"]["contents"] != "write" {
            return Ok(rights);
        }
        if self
            .find_row(
                &[
                    "user",
                    "installations",
                    &super::id(&install)?.to_string(),
                    "repositories",
                ],
                "repositories",
                |r| r["id"] == self.target.id,
            )
            .await?
            .is_none()
        {
            return Ok(rights);
        }
        match self
            .get(&["collaborators", string(&identity, "login")?, "permission"])
            .await
        {
            Ok(v)
                if !matches!(
                    v["permission"].as_str(),
                    Some("admin" | "maintain" | "write")
                ) =>
            {
                return Ok(rights)
            }
            Ok(_) => (),
            Err(e) if e == "HTTP_403" || e == "HTTP_404" => (),
            Err(e) => return Err(e),
        }
        let b = self.get(&["branches", default]).await?;
        if b["name"] != default {
            return Err("BRANCH_CHANGED".into());
        }
        rights.protected = b["protected"].as_bool().ok_or("INVALID_GITHUB_RESPONSE")?;
        rights.can_write = true;
        rights.can_propose = install["permissions"]["pull_requests"] == "write";
        Ok(rights)
    }
    async fn mutate(
        &self,
        branch: &str,
        proposal: bool,
        method: Method,
        tail: &[&str],
        body: Value,
    ) -> Result<Value> {
        let r = self.rights(Some(branch)).await?;
        if !r.can_write || (proposal && !r.can_propose) {
            return Err("BLOCKED_PERMISSION".into());
        }
        if !proposal && r.protected {
            return Err("REVIEW_REQUIRED".into());
        }
        self.repo(method, tail, &[], Some(body)).await.map_err(|e| {
            if e == "HTTP_403" {
                "BLOCKED_PERMISSION".into()
            } else {
                e
            }
        })
    }
}
#[tauri::command]
pub async fn github_tag_access(github: State<'_, GitHub>, account_id: u64) -> Result<Value> {
    let api = TagApi::new(&github, account_id, None)?;
    let r = api.rights(None).await?;
    Ok(
        json!({"repositoryId":api.target.id,"branch":r.branch,"canWrite":r.can_write,"canPropose":r.can_propose,"protected":r.protected}),
    )
}

struct TagFile {
    markdown: String,
    sha: String,
}
struct Revision {
    commit: String,
    tree: String,
    tag: Option<TagFile>,
}
impl Revision {
    fn json(&self) -> Value {
        self.tag.as_ref().map_or(
            Value::Null,
            |f| json!({"markdown":f.markdown,"blobSha":f.sha,"commitSha":self.commit}),
        )
    }
}
fn tree_entry(rows: &Value, name: &str, mode: &str, kind: &str) -> Result<Option<String>> {
    if rows["truncated"] != false {
        return Err("INCOMPLETE_TREE".into());
    }
    let entries = rows["tree"].as_array().ok_or("INVALID_GIT_OBJECT")?;
    if kind == "blob" {
        let name_key = name.to_lowercase().nfc().collect::<String>();
        for entry in entries {
            let sibling = string(entry, "path")?;
            if sibling != name && sibling.to_lowercase().nfc().eq(name_key.chars()) {
                return Err("TAG_PATH_COLLISION".into());
            }
        }
    }
    match entries.iter().find(|v| v["path"] == name) {
        Some(v) if v["mode"] == mode && v["type"] == kind => Ok(Some(hash(v, "sha")?.to_owned())),
        Some(_) => Err("UNSAFE_TAG_PATH".into()),
        None => Ok(None),
    }
}
impl TagApi<'_> {
    async fn revision(&self, reference: &str, path: &str) -> Result<Revision> {
        let name = tag_name(path)?;
        let commit = self.get(&["commits", reference]).await?;
        let head = hash(&commit, "sha")?.to_owned();
        let root = hash(&commit["commit"]["tree"], "sha")?.to_owned();
        let mut result = Revision {
            commit: head,
            tree: root.clone(),
            tag: None,
        };
        let mut cursor = root;
        for (segment, mode, kind) in [
            ("tags".to_owned(), "040000", "tree"),
            (format!("{name}.md"), "100644", "blob"),
        ] {
            let r = self.get(&["git", "trees", &cursor]).await?;
            if hash(&r, "sha")? != cursor {
                return Err("INVALID_GIT_OBJECT".into());
            }
            let Some(next) = tree_entry(&r, &segment, mode, kind)? else {
                return Ok(result);
            };
            cursor = next;
        }
        let v = self.get(&["git", "blobs", &cursor]).await?;
        if hash(&v, "sha")? != cursor
            || v["encoding"] != "base64"
            || v["size"].as_u64().is_none_or(|n| n > MAX_TAG_BYTES as u64)
        {
            return Err("INVALID_TAG_FILE".into());
        }
        let text = v["content"].as_str().ok_or("INVALID_GIT_OBJECT")?;
        let bytes = STANDARD
            .decode(text.replace(['\n', '\r'], ""))
            .map_err(|_| "INVALID_GIT_OBJECT")?;
        if v["size"].as_u64() != Some(bytes.len() as u64) {
            return Err("INVALID_GIT_OBJECT".into());
        }
        let markdown = String::from_utf8(bytes).map_err(|_| "INVALID_TAG_FILE")?;
        result.tag = Some(TagFile {
            markdown,
            sha: cursor,
        });
        Ok(result)
    }
}
#[tauri::command]
pub async fn github_get_tag(
    github: State<'_, GitHub>,
    account_id: u64,
    repository_id: u64,
    branch: String,
    path: String,
) -> Result<Value> {
    tag_name(&path)?;
    let api = TagApi::new(&github, account_id, Some(repository_id))?;
    api.rights(Some(&branch)).await?;
    Ok(api.revision(&branch, &path).await?.json())
}

struct Operation<'a> {
    id: &'a str,
    path: &'a str,
    branch: &'a str,
    name: String,
    account: u64,
}
impl<'a> Operation<'a> {
    fn new(account: u64, id: &'a str, path: &'a str, branch: &'a str) -> Result<Self> {
        tag_name(path)?;
        if id.len() != 36
            || !id.bytes().enumerate().all(|(i, b)| {
                if [8, 13, 18, 23].contains(&i) {
                    b == b'-'
                } else {
                    b.is_ascii_hexdigit()
                }
            })
        {
            return Err("INVALID_OPERATION_ID".into());
        }
        let name = format!("didaske/tag-{}", id.to_ascii_lowercase());
        if name == branch {
            return Err("BRANCH_CHANGED".into());
        }
        Ok(Self {
            id,
            path,
            branch,
            name,
            account,
        })
    }
    fn message(&self) -> String {
        format!(
            "Update {}\n\nDidaske-Operation: {}\nDidaske-Account: {}",
            self.path, self.id, self.account
        )
    }
    fn verify_commit(&self, v: &Value, head: &str) -> Result<String> {
        let files = v["files"].as_array().ok_or("UNEXPECTED_PROPOSAL")?;
        let parents = v["parents"].as_array().ok_or("UNEXPECTED_PROPOSAL")?;
        if hash(v, "sha")? != head
            || v["commit"]["message"] != self.message()
            || parents.len() != 1
            || files.len() != 1
            || files[0]["filename"] != self.path
            || !matches!(files[0]["status"].as_str(), Some("added" | "modified"))
        {
            return Err("UNEXPECTED_PROPOSAL".into());
        }
        Ok(hash(&parents[0], "sha")?.to_owned())
    }
    fn validate_pull(&self, v: &Value, repository: u64) -> Result<()> {
        if v["user"]["id"] != self.account
            || v["base"]["repo"]["id"] != repository
            || v["head"]["repo"]["id"] != repository
            || v["base"]["ref"] != self.branch
            || v["head"]["ref"] != self.name
        {
            return Err("UNEXPECTED_PROPOSAL".into());
        }
        hash(&v["head"], "sha")?;
        Ok(())
    }
}
impl TagApi<'_> {
    // A contents-only installation may read public PR metadata anonymously.
    // Restrict that fallback to this fixed GET; writes always require the user token.
    async fn pull_list(&self, args: &[(&str, String)]) -> Result<Value> {
        match self.repo(Method::GET, &["pulls"], args, None).await {
            Err(e) if e == "HTTP_403" => {
                let path = ["repos", &self.target.owner, &self.target.repo, "pulls"];
                let req =
                    super::public_request(&self.access.github.http, Method::GET, &path).query(args);
                let result = super::receive_response(req, Some(&self.access)).await?;
                self.access
                    .github
                    .generation(self.access.credentials.generation)?;
                Ok(result)
            }
            other => other,
        }
    }
    async fn pull(&self, op: &Operation<'_>) -> Result<Option<Value>> {
        let list = self
            .pull_list(&[
                ("head", format!("{}:{}", self.target.owner, op.name)),
                ("base", op.branch.into()),
                ("state", "all".into()),
                ("per_page", "2".into()),
            ])
            .await?;
        match list.as_array().map(Vec::as_slice) {
            Some([]) => Ok(None),
            Some([p]) => {
                op.validate_pull(p, self.target.id)?;
                Ok(Some(p.clone()))
            }
            _ => Err("UNEXPECTED_PROPOSAL".into()),
        }
    }
    async fn proposal_ref(&self, op: &Operation<'_>) -> Result<Option<String>> {
        let mut tail = vec!["git", "ref", "heads"];
        tail.extend(op.name.split('/'));
        let v = match self.get(&tail).await {
            Ok(v) => v,
            Err(e) if e == "HTTP_404" => return Ok(None),
            Err(e) => return Err(e),
        };
        if v["ref"] != format!("refs/heads/{}", op.name) || v["object"]["type"] != "commit" {
            return Err("UNEXPECTED_PROPOSAL".into());
        }
        Ok(Some(hash(&v["object"], "sha")?.into()))
    }
    async fn verified_proposal(&self, op: &Operation<'_>, head: &str) -> Result<Revision> {
        let commit = self.get(&["commits", head]).await?;
        let parent = op.verify_commit(&commit, head)?;
        let base = self.get(&["commits", op.branch]).await?;
        let base_head = hash(&base, "sha")?;
        if parent != base_head {
            let comparison = self
                .repo(
                    Method::GET,
                    &["compare", &format!("{parent}...{base_head}")],
                    &[("per_page", "1".into())],
                    None,
                )
                .await?;
            if hash(&comparison["merge_base_commit"], "sha")? != parent {
                return Err("UNEXPECTED_PROPOSAL".into());
            }
        }
        let r = self.revision(head, op.path).await?;
        if r.commit != head || r.tag.is_none() {
            return Err("UNEXPECTED_PROPOSAL".into());
        }
        Ok(r)
    }
    async fn find(&self, op: &Operation<'_>) -> Result<Option<Value>> {
        let Some(pull) = self.pull(op).await? else {
            return Ok(None);
        };
        let head = hash(&pull["head"], "sha")?;
        let state = match pull["state"].as_str() {
            Some("open") if self.proposal_ref(op).await?.as_deref() == Some(head) => {
                "awaiting-review"
            }
            Some("closed") if pull["merged_at"].is_string() => "awaiting-publication",
            Some("closed") => return Err("PROPOSAL_CLOSED".into()),
            _ => return Err("UNEXPECTED_PROPOSAL".into()),
        };
        let mut result = self.verified_proposal(op, head).await?.json();
        if state == "awaiting-publication" {
            // A merge resolution can differ from the last reviewed head.
            let merge = hash(&pull, "merge_commit_sha")?;
            let merged = self.revision(merge, op.path).await?.json();
            if merged["commitSha"] != merge || merged["blobSha"] != result["blobSha"] {
                return Err("UNEXPECTED_PROPOSAL".into());
            }
            result = merged;
        }
        let number = pull["number"]
            .as_u64()
            .filter(|n| *n > 0)
            .ok_or("INVALID_GITHUB_RESPONSE")?;
        result["state"] = json!(state);
        result["pullRequestUrl"] = json!(format!(
            "https://github.com/{}/{}/pull/{number}",
            self.target.owner, self.target.repo
        ));
        Ok(Some(result))
    }
    async fn create_commit(
        &self,
        op: &Operation<'_>,
        base: &Revision,
        markdown: &str,
        proposal: bool,
    ) -> Result<String> {
        let tree = self
            .mutate(
                op.branch,
                proposal,
                Method::POST,
                &["git", "trees"],
                json!({"base_tree":base.tree,
            "tree":[{"path":op.path,"mode":"100644","type":"blob","content":markdown}]}),
            )
            .await?;
        let commit = self
            .mutate(
                op.branch,
                proposal,
                Method::POST,
                &["git", "commits"],
                json!({
            "message":op.message(),"tree":hash(&tree,"sha")?,"parents":[base.commit]}),
            )
            .await?;
        Ok(hash(&commit, "sha")?.to_owned())
    }
    async fn submit_proposal(
        &self,
        op: &Operation<'_>,
        base: &Revision,
        markdown: &str,
    ) -> Result<Value> {
        let existing = self.proposal_ref(op).await?;
        if existing.is_none() {
            let commit = self.create_commit(op, base, markdown, true).await?;
            let r = self
                .mutate(
                    op.branch,
                    true,
                    Method::POST,
                    &["git", "refs"],
                    json!({"ref":format!("refs/heads/{}",op.name),"sha":commit}),
                )
                .await;
            if let Err(e) = r {
                if e != "HTTP_422" && e != "NETWORK_ERROR" {
                    return Err(e);
                }
            }
        }
        let head = self.proposal_ref(op).await?.ok_or("UNCONFIRMED_TAG")?;
        let rev = self.verified_proposal(op, &head).await?;
        if rev.tag.as_ref().map(|f| f.markdown.as_str()) != Some(markdown) {
            return Err("UNEXPECTED_PROPOSAL".into());
        }
        if self.pull(op).await?.is_none() {
            let r = self
                .mutate(
                    op.branch,
                    true,
                    Method::POST,
                    &["pulls"],
                    json!({
                        "title":format!("Update {}",op.path),"head":op.name,"base":op.branch,
                        "body":format!("Didaske tag proposal for {}.",op.path)
                    }),
                )
                .await;
            if let Err(e) = r {
                if e != "HTTP_422" && e != "NETWORK_ERROR" {
                    return Err(e);
                }
            }
        }
        let confirmed = self.find(op).await?.ok_or("UNCONFIRMED_TAG")?;
        if confirmed["commitSha"] != head || confirmed["markdown"] != markdown {
            return Err("UNEXPECTED_PROPOSAL".into());
        }
        Ok(confirmed)
    }
}
#[tauri::command]
pub async fn github_list_tag_submissions(
    github: State<'_, GitHub>,
    account_id: u64,
    repository_id: u64,
    branch: String,
) -> Result<Value> {
    let api = TagApi::new(&github, account_id, Some(repository_id))?;
    api.rights(Some(&branch)).await?;
    let mut receipts = Vec::new();
    for page in 1..=100 {
        let pulls = api
            .pull_list(&[
                ("state", "open".into()),
                ("base", branch.clone()),
                ("page", page.to_string()),
                ("per_page", "100".into()),
            ])
            .await?;
        let rows = pulls.as_array().ok_or("INVALID_GITHUB_RESPONSE")?;
        for pr in rows {
            if pr["user"]["id"] != account_id || pr["head"]["repo"]["id"] != repository_id {
                continue;
            }
            let Some(id) = pr["head"]["ref"]
                .as_str()
                .and_then(|r| r.strip_prefix("didaske/tag-"))
            else {
                continue;
            };
            let commit = api.get(&["commits", hash(&pr["head"], "sha")?]).await?;
            let files = commit["files"].as_array().ok_or("INVALID_GIT_OBJECT")?;
            let [file] = files.as_slice() else { continue };
            let path = string(file, "filename")?;
            let Ok(op) = Operation::new(account_id, id, path, &branch) else {
                continue;
            };
            // Readers may have created another branch with a similar name by hand.
            if op
                .verify_commit(&commit, hash(&pr["head"], "sha")?)
                .is_err()
            {
                continue;
            }
            let Some(mut proof) = api.find(&op).await? else {
                continue;
            };
            if proof["state"] != "awaiting-review" {
                continue;
            }
            let object = proof.as_object_mut().ok_or("UNCONFIRMED_TAG")?;
            object.remove("markdown");
            object.insert("operationId".into(), json!(id));
            object.insert("path".into(), json!(path));
            receipts.push(proof);
        }
        if rows.len() < 100 {
            return Ok(Value::Array(receipts));
        }
    }
    Err("INCOMPLETE_PROPOSAL_LIST".into())
}

#[tauri::command]
pub async fn github_find_tag_submission(
    github: State<'_, GitHub>,
    account_id: u64,
    repository_id: u64,
    branch: String,
    path: String,
    operation_id: String,
) -> Result<Value> {
    let op = Operation::new(account_id, &operation_id, &path, &branch)?;
    let api = TagApi::new(&github, account_id, Some(repository_id))?;
    api.rights(Some(&branch)).await?;
    Ok(api.find(&op).await?.unwrap_or(Value::Null))
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn github_put_tag(
    app: AppHandle,
    github: State<'_, GitHub>,
    account_id: u64,
    repository_id: u64,
    branch: String,
    path: String,
    operation_id: String,
    fragments: Vec<String>,
    base_sha: Option<String>,
    markdown: String,
    mode: String,
) -> Result<Value> {
    let proposal = match mode.as_str() {
        "proposal" => true,
        "direct" => false,
        _ => return Err("INVALID_TAG_MODE".into()),
    };
    let op = Operation::new(account_id, &operation_id, &path, &branch)?;
    if markdown.len() > MAX_TAG_BYTES || fragments.len() > MAX_ADDITIONS {
        return Err("INVALID_TAG_CHANGE".into());
    }
    let api = TagApi::new(&github, account_id, Some(repository_id))?;
    let rights = api.rights(Some(&branch)).await?;
    if !rights.can_write || (proposal && !rights.can_propose) {
        return Err("BLOCKED_PERMISSION".into());
    }
    if proposal {
        if let Some(prior) = api.find(&op).await? {
            return if prior["markdown"] == markdown {
                Ok(prior)
            } else {
                Err("UNEXPECTED_PROPOSAL".into())
            };
        }
    }
    let base = api.revision(&branch, &path).await?;
    if base.tag.as_ref().map(|v| v.sha.as_str()) != base_sha.as_deref() {
        return Err("CONFLICT".into());
    }
    let new_text = markdown.clone();
    let old_text = base.tag.as_ref().map(|v| v.markdown.clone());
    let name = tag_name(&path)?.to_owned();
    tauri::async_runtime::spawn_blocking(move || {
        let path = crate::snapshot_path(&app, &crate::CORE).map_err(|_| "SNAPSHOT_UNAVAILABLE")?;
        let db = crate::open_snapshot(&path).map_err(|_| "SNAPSHOT_UNAVAILABLE")?;
        validate_change(&db, &name, old_text.as_deref(), &new_text, &fragments)
    })
    .await
    .map_err(|_| "SNAPSHOT_UNAVAILABLE")??;
    if base.tag.as_ref().is_some_and(|v| v.markdown == markdown) {
        let mut receipt = base.json();
        receipt["state"] = json!("awaiting-publication");
        return Ok(receipt);
    }
    if proposal {
        return api.submit_proposal(&op, &base, &markdown).await;
    }
    if rights.protected {
        return Err("REVIEW_REQUIRED".into());
    }
    let commit = api.create_commit(&op, &base, &markdown, false).await?;
    let mut tail = vec!["git", "refs", "heads"];
    tail.extend(branch.split('/'));
    let updated = api
        .mutate(
            &branch,
            false,
            Method::PATCH,
            &tail,
            json!({"sha":commit,"force":false}),
        )
        .await?;
    if updated["object"]["sha"] != commit {
        return Err("UNCONFIRMED_TAG".into());
    }
    let rev = api.revision(&commit, &path).await?;
    if rev.commit != commit || rev.tag.as_ref().is_none_or(|f| f.markdown != markdown) {
        return Err("UNCONFIRMED_TAG".into());
    }
    let mut result = rev.json();
    result["state"] = json!("awaiting-publication");
    Ok(result)
}

#[cfg(test)]
mod tests;
