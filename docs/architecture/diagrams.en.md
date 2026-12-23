# Architecture diagrams

English versions of the diagrams in [`how-it-works.md`](how-it-works.md) and [`aws.md`](aws.md), which are in Traditional Chinese. The setup guide in English is in the [main README](../../README.md#english).

## The system

The author writes in the CMS. Publishing exports the articles to a private GitHub repository, and GitHub Actions builds the public site from it. The site is static files: readers never reach the CMS or its database.

```mermaid
flowchart LR
  subgraph cms["CMS (author: container on AWS EC2; default for forks: your own computer)"]
    SPA["CMS SPA<br/>cms/ (React)<br/>/admin"]
    API["FastAPI backend<br/>backend/blog/"]
    PG[("PostgreSQL 16<br/>articles, versions, images, releases")]
  end
  CONTENT["GitHub: personal-blog-content<br/>(private)"]
  GHA["GitHub Actions<br/>deploy.yml / ci.yml"]
  PAGES["GitHub Pages<br/>public site (frontend/out)"]

  SPA -- "same-origin JSON (cookie or Cloudflare Access JWT)" --> API
  API --> PG
  API -- "Git Data API<br/>GitHub App or token" --> CONTENT
  API -- "GitHub App or CMS_GITHUB_TOKEN<br/>dispatch, read run status" --> GHA
  GHA -- "GitHub App or CONTENT_REPO_TOKEN<br/>checkout content_sha, ls-remote" --> CONTENT
  GHA -- "deploy-pages" --> PAGES
```

## From "Update website" to a live site

「更新網站」 ("Update website") exports every published article as one commit, then asks GitHub Actions to deploy that commit. The deploy goes ahead only while the commit is still the newest one.

```mermaid
sequenceDiagram
  actor A as Author
  participant SPA as CMS releases.tsx
  participant API as release.py / content_repository.py
  participant DB as PostgreSQL
  participant Git as Content repo (Git Data API)
  participant GH as GitHub Actions API
  participant WF as deploy.yml
  participant P as GitHub Pages

  A->>SPA: Press "Update website"
  SPA->>API: POST /api/release-jobs (202, a background worker takes over)
  API->>DB: pg_try_advisory_lock (409 if it is taken)
  API->>Git: Read the branch HEAD and tree. HEAD must be the last release's commit
  API->>DB: Read the published content in REPEATABLE READ
  API->>Git: Upload new blobs, create the tree and the commit "Release <ULID>" (branch unchanged)
  API->>DB: Add Release(EXPORTED), set older retryable releases to SUPERSEDED
  API->>Git: Fast-forward the branch to that commit
  API->>DB: PUSHED
  API->>GH: dispatch deploy.yml {content_sha}
  API->>DB: DISPATCHED
  SPA->>API: GET /api/release-jobs every 2 seconds while the page is open
  loop Every 15 seconds while the page is open and a release is DISPATCHED/BUILDING
    SPA->>API: POST /api/releases/refresh
    API->>GH: Find the run by its run-name, read its jobs and steps
    API->>DB: Conditional UPDATE of the status
  end
  WF->>WF: build: check out the content at content_sha, npm run build (validates the snapshot), check-links
  WF->>WF: deploy: ls-remote the content HEAD, go on only if it equals content_sha
  WF->>P: Deploy to GitHub Pages
```

## The states of a release

Each step is stored, so a failed one can be retried from where it stopped. A newer release replaces any older one that has not been dispatched yet.

```mermaid
stateDiagram-v2
  [*] --> exported: exported and committed
  exported --> pushed: push succeeded
  exported --> push_failed: push failed or timed out
  push_failed --> pushed: retry
  pushed --> dispatched: dispatch succeeded
  pushed --> dispatch_failed: no token or an API error
  dispatch_failed --> dispatched: retry
  dispatched --> building: run found, not finished
  dispatched --> deployed: already succeeded when first seen
  dispatched --> failed: no run found for 30 minutes
  building --> deployed: succeeded and the deploy step ran
  building --> superseded: run cancelled, or the deploy step was skipped
  building --> failed: run failed
  failed --> dispatched: retry (dispatches the same commit again)
  exported --> superseded: a newer release was created
  push_failed --> superseded: a newer release was created
  pushed --> superseded: a newer release was created
  dispatch_failed --> superseded: a newer release was created
  deployed --> [*]
  superseded --> [*]
```

## The cloud CMS on AWS

The host accepts no inbound connections. `cloudflared` opens a tunnel outwards, and Cloudflare Access signs the author in before a request reaches it.

```mermaid
flowchart TB
  author(["The author's browser<br/>phone or computer"])
  subgraph cf["Cloudflare"]
    access["Access<br/>GitHub sign-in, issues a JWT"] --> tunnel["Tunnel<br/>CMS subdomain"]
  end
  github["GitHub API<br/>content repo, deploy.yml"]

  subgraph aws["AWS account (ap-northeast-1, Tokyo)"]
    subgraph stack["CloudFormation stack blog-cms"]
      subgraph ec2["EC2 t3.small (public subnet, security group allows outbound only)"]
        cfd["cloudflared container"] -- "127.0.0.1:8000" --> cms["CMS container<br/>FastAPI + React"]
        cms --> pg[("PostgreSQL 16 container")]
        cron["cron<br/>daily backup at 03:30 UTC"]
      end
      hostrole["IAM role: HostRole"]
      s3[("S3 backup bucket")]
      logs["CloudWatch Logs"]
    end
    ssm["SSM Parameter Store<br/>settings and secrets"]
    cw["CloudWatch metrics"]
    budget["AWS Budgets<br/>US$30 a month"]
  end

  author -- "HTTPS" --> access
  cfd -. "outbound, keeps the tunnel open" .-> tunnel
  tunnel -- "with the Access JWT" --> cfd
  cms -- "GitHub App: publish, start builds" --> github
  hostrole -. "instance profile" .-> ec2
  ec2 -- "read during host setup" --> ssm
  cron -- "PutObject cms/*" --> s3
  cms -- "awslogs" --> logs
  cms -- "GetMetricStatistics" --> cw
  cms -- "ListObjectsV2" --> s3
  budget -. "stops the host through SSM at 100%" .-> ec2
```

## Deploying the cloud CMS

A `cms-v*` tag starts `cms-deploy.yml`. It holds no long-lived AWS key: GitHub's OIDC token buys short-lived credentials that can only run a command on this one host.

```mermaid
flowchart LR
  gha["GitHub Actions<br/>cms-deploy.yml"]
  ghcr["GHCR<br/>CMS image"]
  subgraph aws["AWS account"]
    oidc["IAM OIDC provider"] --> deployrole["IAM role: DeployRole"]
    deployrole -- "SendCommand<br/>this host only" --> run["SSM Run Command<br/>AWS-RunShellScript"]
    run -- "SSM agent runs<br/>deploy-cloud.sh" --> ec2["EC2 host<br/>backup → migration → replace container"]
  end
  gha -- "1 build the image" --> ghcr
  gha -- "2 OIDC for short-lived credentials" --> oidc
  ec2 -- "3 docker pull" --> ghcr
```
