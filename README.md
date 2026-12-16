# kpanel

A Kafka GUI built for AWS MSK. It runs on your workstation and authenticates via IAM using your own AWS credentials — `aws sso login` and you're in. Works with any Kafka cluster too, but MSK with IAM auth is what it was designed for.

Website and docs: [kpanel.sharath.xyz](https://kpanel.sharath.xyz)

![Status](https://img.shields.io/badge/status-under%20development-orange)
![License](https://img.shields.io/badge/license-MIT-blue)

---

## Overview

Most Kafka GUIs run as a shared service: one deployment, one set of Kafka credentials, everyone logs into the same web UI. That model breaks down with MSK and IAM — you can't hand a central service your personal IAM credentials, and vending a shared service account means everyone gets the same access level.

kpanel runs locally instead. It reads your AWS credentials directly from the standard SDK chain (SSO, environment variables, `~/.aws/credentials`, instance profile) and authenticates to MSK as you. Each person on the team runs their own instance with their own IAM identity. Auto-discovery, IAM auth, and CloudWatch metrics all work out of the box.

The binary embeds the React frontend, so there's nothing to install separately. Run it, open a browser, add a connection.

**What you can do:**

- Browse topics — partition layout, replication state, ISR status, configs
- Inspect messages — peek the last N messages from any topic with offset display
- Consumer group lag — per-partition lag across every group
- Broker metadata — partition assignments, leader/follower status
- Cluster overview — active controller, under-replicated partitions, key configs
- ACLs — list, filter, create and delete bindings, with producer and consumer presets
- MSK auto-discovery — list clusters from your AWS account without copy-pasting broker URLs
- CloudWatch metrics — throughput, lag, and broker resource charts for MSK connections

## How it works

```
Your workstation
┌────────────────────────────────────────────────────────┐
│                                                        │
│   kpanel binary                                        │
│   ┌─────────────────────────────────────────────────┐ │
│   │  React UI  ←──→  Go HTTP server                 │ │
│   │                  │                              │ │
│   │                  ├─ franz-go (Kafka client)     │ │
│   │                  ├─ AWS SDK (MSK + CloudWatch)  │ │
│   │                  └─ your local AWS credentials  │ │
│   └─────────────────────────────────────────────────┘ │
│                  │                                     │
└──────────────────┼─────────────────────────────────────┘
                   │  direct connection
                   ▼
            AWS MSK cluster
```

The server listens on localhost. It reads your existing credentials directly — no credential sharing between teammates, no token vending machines, no IAM gymnastics to give a central service access to your clusters.

## Searching messages

Browsing and searching are separate tabs, because they are separate activities:

- **Messages** browses the topic — pick a partition and a starting point, fetch a page, optionally tail it live.
- **Search** scans the whole topic on the broker and finds messages you have not fetched. It has its own controls (query, partition scope, starting point, scan budget, max results) and none of the browser's paging controls, which would not apply. Each scan reads back from the newest message up to a scan budget (500 – 50,000 messages), so you can widen the budget or set a starting offset or timestamp to reach further back.

Both tabs have a **Filter** box above the list that narrows the rows currently on screen. It runs in your browser and takes **plain text only** — no operators, no JSON paths. The query language below belongs to Search.

For a search you don't need to know the field name. A plain query is matched as a substring, case-insensitively, anywhere in the message key or value:

```
payment declined
order-4821
```

Only a leading `$.` marks a JSON path, so a query like `$100 refund` is searched as text. Quote the query to search for text that would otherwise read as an expression — anything containing `.`, `>`, `<` or `=`:

```
"10.0.4.17"
"user@example.com"
"a > b"
```

For JSON values you can also query fields directly. Dotted paths index into nested objects:

| Query | Matches |
|---|---|
| `user.id == "abc"` | field equals a string, number, or `true` / `false` |
| `status != "done"` | field does not equal |
| `latency > 100` | numeric comparison — also `>=`, `<`, `<=` |
| `name ~= "kafka"` | field contains text |
| `$.user.premium` | field is present — the `$.` prefix is what marks it as a path |

The result summary reports how many messages were scanned out of how many were in range, and says when a scan stopped early because it hit the result limit, the scan budget, or the request deadline.

## AWS MSK

If you have AWS credentials configured, kpanel will automatically surface MSK features.

**Discovery.** The UI has a "Discover MSK Clusters" button that calls the AWS Kafka API, lists your clusters, and imports their broker endpoints. No broker URLs to look up manually.

**IAM auth.** MSK connections authenticate via `AWS_MSK_IAM` SASL, implemented natively in franz-go. Credentials — SSO, instance profile, environment variables — are resolved by the standard AWS SDK chain and refreshed automatically.

**Metrics.** MSK connections get a Metrics tab with CloudWatch charts: bytes in/out, messages per second, consumer lag, CPU, disk, memory. Same credentials, no extra config.

If no AWS credentials are present, these features are simply hidden. The core Kafka functionality works without them.

## Quick Start

**macOS / Linux:**

```bash
curl -fsSL https://raw.githubusercontent.com/madappa-sharath/kpanel/main/scripts/install.sh | sh
```

Installs to `~/.local/bin/kpanel` by default (or `$KPANEL_INSTALL_DIR` if set). No sudo required.
After install, run `kpanel`. If that fails, make sure the printed install directory is in your `PATH`.

**Windows (PowerShell):**

```powershell
irm https://raw.githubusercontent.com/madappa-sharath/kpanel/main/scripts/install.ps1 | iex
```

Installs to `%LOCALAPPDATA%\kpanel\kpanel.exe` and adds it to your user PATH. No admin rights required.

**Docker:**

```bash
mkdir -p ~/.kpanel
docker run --rm -p 127.0.0.1:8080:8080 --user "$(id -u):$(id -g)" \
  -v ~/.kpanel:/config -v ~/.aws:/home/nonroot/.aws -e AWS_PROFILE -e AWS_REGION \
  ghcr.io/madappa-sharath/kpanel:latest
```

Multi-arch (amd64/arm64), distroless, non-root. `latest` moves to a release only after the release has been public for 72 hours. To pass credentials without a mount, to verify the image, or to read the limits (SASL passwords cannot be saved in the container), see [Docker](https://kpanel.sharath.xyz/docs/docker/).

**Or download directly:**

```bash
# macOS (Apple Silicon)
curl -fLO https://github.com/madappa-sharath/kpanel/releases/latest/download/kpanel_darwin_arm64.tar.gz
tar xzf kpanel_darwin_arm64.tar.gz
install -m 0755 kpanel ~/.local/bin/kpanel
kpanel

# macOS (Intel)
curl -fLO https://github.com/madappa-sharath/kpanel/releases/latest/download/kpanel_darwin_amd64.tar.gz
tar xzf kpanel_darwin_amd64.tar.gz
install -m 0755 kpanel ~/.local/bin/kpanel
kpanel

# Linux (amd64)
curl -fLO https://github.com/madappa-sharath/kpanel/releases/latest/download/kpanel_linux_amd64.tar.gz
tar xzf kpanel_linux_amd64.tar.gz
install -m 0755 kpanel ~/.local/bin/kpanel
kpanel
```

```powershell
# Windows (PowerShell)
Invoke-WebRequest -Uri https://github.com/madappa-sharath/kpanel/releases/latest/download/kpanel_windows_amd64.zip -OutFile kpanel.zip
Expand-Archive kpanel.zip -DestinationPath .; .\kpanel.exe
```

For MSK, log in first:

```bash
aws sso login   # or aws configure, or set AWS_PROFILE / AWS_ACCESS_KEY_ID
kpanel
```

Then open `http://localhost:8080`. Add a manual connection (enter broker addresses) or click "Discover MSK Clusters" to import from your AWS account.

## Security

To report a vulnerability, see [SECURITY.md](./SECURITY.md).

The install script writes only to `~/.local/bin` (or `$KPANEL_INSTALL_DIR`) and never uses sudo. If that directory is not in your `PATH`, the installer prints exact shell commands to add it. Both scripts are in this repo — [`scripts/install.sh`](./scripts/install.sh) and [`scripts/install.ps1`](./scripts/install.ps1) — if you want to read them before running.

### Verifying releases

Every binary archive (`kpanel_*.tar.gz` and `kpanel_*.zip`) in releases published after this change has a [GitHub artifact attestation](https://docs.github.com/en/actions/security-for-github-actions/using-artifact-attestations) (SLSA build provenance). The attestation proves that the archive was built by this repo's [release workflow](./.github/workflows/release.yml) from that release's tag. A `checksums.txt` file only proves that the archive matches a file in the same release, so it cannot detect a release where both files were replaced.

The install scripts verify the archive before they extract it:

- If the [GitHub CLI](https://cli.github.com) (`gh`) is installed and has a github.com login (or `GH_TOKEN`), the script runs `gh attestation verify`. If verification fails, or the release has no attestation, the install stops.
- If `gh` is not installed or not logged in, the script prints a warning and checks only the SHA-256 checksum.
- The script always checks the SHA-256 checksum from `checksums.txt`.

Releases published before attestations were added cannot be installed with the install scripts while `gh` is logged in.

To verify an archive manually:

```bash
VERSION=vX.Y.Z   # an attested release tag
ARCHIVE=kpanel_darwin_arm64.tar.gz
curl -fLO https://github.com/madappa-sharath/kpanel/releases/download/$VERSION/$ARCHIVE
gh attestation verify "$ARCHIVE" \
  --hostname github.com \
  --repo madappa-sharath/kpanel \
  --signer-workflow madappa-sharath/kpanel/.github/workflows/release.yml \
  --source-ref "refs/tags/$VERSION"
```

You can also check the checksum:

```bash
curl -fLO https://github.com/madappa-sharath/kpanel/releases/download/$VERSION/checksums.txt
grep "$ARCHIVE" checksums.txt | sha256sum --check
```

kpanel makes no outbound connections except the ones you configure: directly to your Kafka brokers and optionally to AWS APIs. Connection configs are written to `~/.kpanel/connections.json`. Passwords and secret keys are stored in your OS keychain (macOS Keychain, Linux Secret Service, Windows Credential Manager) via `go-keyring`, not in the JSON file.

## Build from Source

Requires [Go 1.22+](https://go.dev/dl/), [Bun](https://bun.sh), and [Socket Firewall](https://docs.socket.dev/docs/socket-firewall-free) (`sfw`).

```bash
npm i -g sfw      # or install the sfw binary manually
git clone https://github.com/madappa-sharath/kpanel.git
cd kpanel
make setup        # go mod tidy + sfw bun install
make dev          # Kafka + seed data, Go on :8080, React dev server on :3000
make dev-server   # Kafka + seed data + Go API only; does not start Bun
make dev-web      # React dev server only; proxies /api to Go
make build        # production build → ./dist/kpanel
make build-linux  # cross-compile for Linux amd64
make build-darwin # cross-compile for macOS arm64
make screenshots  # regenerate docs/assets screenshots and demo (needs Docker)
```

Socket Firewall Free officially supports npm, yarn, pnpm, pip, uv, and cargo; kpanel still uses Bun for package management, so the Makefile wraps Bun installs with `sfw` as an install-time proxy. CI installs Socket Firewall near the start of every workflow, before any dependency install step. The frontend also keeps Bun's own supply-chain hardening enabled in `web/bunfig.toml`: minimum release age and ignored lifecycle scripts. If you need to bypass the firewall in a local emergency, run `make SFW= setup` or `make SFW= build`.

In development, open `http://localhost:3000`. The Bun dev server proxies `/api` to the Go server at `:8080`.

`make dev-server` automatically starts the local Docker Kafka broker and seeds it if empty. The same broker exposes unauthenticated Kafka on `localhost:9092` and SASL Kafka on `localhost:9094` with `admin/admin-secret`, `alice/alice-secret` or `bob/bob-secret`. `localhost:9095` requires a TLS client certificate, and `localhost:9096` requires a client certificate and SASL. `make kafka-up` writes the dev CA (`ca.pem`), client certificate (`client.pem`) and key (`client.key`) to `docker/tls/out`.

The broker enforces ACLs and denies anything no ACL allows. Clients on `localhost:9092`, `admin` and the dev client certificate (CN `kpanel-dev`) are super users; all ports listen on loopback only. `make kafka-up` seeds ACLs for alice and bob:

| User | Allowed | Denied |
|---|---|---|
| alice | produce and consume `orders` with group `orders-processor`; read topics prefixed `logs-` | everything else, including listing ACLs |
| bob | read any topic | reading `orders` (an explicit deny) and producing |

`make kafka-acls-verify` connects as each user and checks those rules against the broker. It reads seeded messages, so run it after `make dev` or `make kafka-dev`. To see ACL management end to end, add a connection to `localhost:9094` as `admin` (SASL/PLAIN), change a binding on the ACLs page, and run the verify target again. A connection as `alice` shows the not-authorized state, and one to `localhost:9092` lists everything without restriction.

## Configuration

Connections are stored in `~/.kpanel/connections.json` and can be added via the UI or edited directly.

| Variable | Default | Description |
|---|---|---|
| `KPANEL_PORT` | `8080` | HTTP port |
| `KPANEL_CONFIG_DIR` | `~/.kpanel` | Config directory |
| `AWS_REGION` | — | Default region for MSK discovery |
| `AWS_PROFILE` | — | AWS profile to use |

Standard AWS environment variables (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN`) work as expected.

## Dependencies

**Server (Go):**

| Package | Role |
|---|---|
| `twmb/franz-go` | Kafka client — built-in `AWS_MSK_IAM` SASL, actively maintained |
| `twmb/franz-go/pkg/kadm` | Admin API — topic/group management, offset operations |
| `go-chi/chi/v5` | HTTP router |
| `aws/aws-sdk-go-v2` | MSK cluster discovery and CloudWatch metrics |
| `zalando/go-keyring` | OS keychain integration for credential storage |
| `testcontainers-go/modules/kafka` | Integration tests against a real Kafka container |

**Frontend (JS):**

| Package | Role |
|---|---|
| `react` + `react-dom` | UI framework |
| `@tanstack/react-router` | Type-safe SPA routing |
| `@tanstack/react-query` | Server state and caching |
| `zustand` | Client state (active cluster, sidebar, theme) |
| `@radix-ui/*` | Accessible UI primitives (via shadcn/ui) |
| `recharts` | CloudWatch metrics charts |
| `lucide-react` | Icons |
| `tailwindcss` | Styling |

Bun handles the dev server, bundler, and package management — no Vite, no webpack, no PostCSS config.

## License

MIT — see [LICENSE](./LICENSE).
