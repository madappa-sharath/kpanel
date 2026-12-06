VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo "dev")
LDFLAGS  = -ldflags "-s -w -X main.version=$(VERSION)"
SFW ?= sfw
BUN_INSTALL_CMD = $(SFW) bun install
BUN_INSTALL_FROZEN_CMD = $(SFW) bun install --frozen-lockfile

# Built frontend assets live here so `go:embed all:public` can reach them.
# The directory's .gitkeep is tracked: without at least one file the embed
# pattern matches nothing and the server does not compile. So clear the
# generated assets out of the directory rather than removing the directory.
EMBED_DIR = server/cmd/kpanel/public
CLEAR_EMBED = mkdir -p $(EMBED_DIR) && find $(EMBED_DIR) -mindepth 1 ! -name .gitkeep -delete

.PHONY: site-setup site-dev site-build dev dev-api dev-server dev-simulate-v01 dev-web setup build build-web build-server build-linux build-darwin clean kafka-dev kafka-up kafka-down kafka-logs kafka-seed kafka-seed-if-empty kafka-seed-reset kafka-produce kafka-consume kafka-consume-all kafka-members kafka-seed-binary kafka-seed-sasl kafka-sasl-users kafka-acls kafka-acls-verify dev-full test test-integration create-dev-msk destroy-dev-msk kafka-sasl-up kafka-sasl-down kafka-sasl-logs dev-certs screenshots

test:
	cd server && go test ./...

# Runs integration tests against a real Kafka.
# Local:  make kafka-up && make test-integration-local   (uses compose broker)
# CI:     make test-integration                    (spins up testcontainers)
test-integration:
	cd server && go test -tags integration -timeout 120s ./internal/api/...

test-integration-local:
	cd server && TEST_KAFKA_BROKER=localhost:9092 TEST_KAFKA_MTLS_BROKER=localhost:9095 \
		TEST_KAFKA_MTLS_SASL_BROKER=localhost:9096 TEST_KAFKA_TLS_DIR=$(CURDIR)/docker/tls/out go test -tags integration -timeout 30s ./internal/api/...

setup:
	cd server && go mod tidy
	cd server/cmd/kafkaseed && go mod tidy
	cd web && $(BUN_INSTALL_CMD)

dev: kafka-dev
	@echo "Starting kpanel dev environment..."
	@trap 'kill 0' EXIT; \
	$(MAKE) dev-api & \
	$(MAKE) dev-web & \
	wait

dev-api:
	cd server && go run ./cmd/kpanel

dev-server: kafka-dev dev-api

dev-simulate-v01:
	cd server && go run -ldflags "-X main.version=v0.0.1" ./cmd/kpanel

dev-web:
	cd web && bun run dev

build: build-web build-server

build-web:
	cd web && $(BUN_INSTALL_FROZEN_CMD) && bun build.ts
	$(CLEAR_EMBED)
	cp -R web/dist/. $(EMBED_DIR)/

build-server: build-web
	cd server && CGO_ENABLED=0 go build $(LDFLAGS) -o ../dist/kpanel ./cmd/kpanel

build-linux:
	cd web && $(BUN_INSTALL_FROZEN_CMD) && bun build.ts
	$(CLEAR_EMBED) && cp -R web/dist/. $(EMBED_DIR)/
	cd server && GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build $(LDFLAGS) -o ../dist/kpanel-linux-amd64 ./cmd/kpanel

build-darwin:
	cd web && $(BUN_INSTALL_FROZEN_CMD) && bun build.ts
	$(CLEAR_EMBED) && cp -R web/dist/. $(EMBED_DIR)/
	cd server && GOOS=darwin GOARCH=arm64 CGO_ENABLED=0 go build $(LDFLAGS) -o ../dist/kpanel-darwin-arm64 ./cmd/kpanel

# Regenerates docs/assets/screenshots/*.png and docs/assets/demo.{mp4,gif}
# against a throwaway broker on :19092. See scripts/screenshots/run.sh.
screenshots:
	SFW="$(SFW)" bash scripts/screenshots/run.sh

# Website and docs (site/, Astro + Starlight).
site-setup:
	cd site && $(BUN_INSTALL_CMD)

site-dev:
	cd site && bun run dev

site-build:
	cd site && $(BUN_INSTALL_FROZEN_CMD) && bun run build

clean:
	rm -rf dist web/dist web/node_modules site/dist site/node_modules
	$(CLEAR_EMBED)

kafka-dev: kafka-up kafka-seed-if-empty

# Dev CA, broker and client certificates for the SSL and SASL_SSL listeners.
# Kept between runs; ./docker/tls/gen-certs.sh --force replaces them.
dev-certs:
	./docker/tls/gen-certs.sh

kafka-up: dev-certs
	docker compose up -d --wait
	$(MAKE) kafka-sasl-users
	$(MAKE) kafka-acls
	@echo "Kafka ready:"
	@echo "  PLAINTEXT      localhost:9092"
	@echo "  SASL_PLAINTEXT localhost:9094"
	@echo "  SSL (mTLS)     localhost:9095"
	@echo "  SASL_SSL+mTLS  localhost:9096"
	@echo "  client cert, key and CA in docker/tls/out"

kafka-down:
	docker compose down

kafka-logs:
	docker compose logs -f kafka

kafka-seed:
	cd server/cmd/kafkaseed && go run .

kafka-seed-if-empty:
	cd server/cmd/kafkaseed && go run . --if-empty

kafka-seed-reset:
	cd server/cmd/kafkaseed && go run . --reset

kafka-produce:
	cd server/cmd/kafkaseed && go run . --produce

kafka-consume:
	cd server/cmd/kafkaseed && go run . --consume

kafka-consume-all:
	cd server/cmd/kafkaseed && go run . --drain

kafka-members:
	cd server/cmd/kafkaseed && go run . --members

kafka-seed-binary:
	cd server/cmd/kafkaseed && go run . --binary

kafka-seed-sasl:
	cd server/cmd/kafkaseed && go run . --broker localhost:9094 --sasl-mechanism plain --sasl-user admin --sasl-password admin-secret --if-empty

dev-full: kafka-up
	$(MAKE) dev

create-dev-msk:
	bash .private/msk-test/create-msk.sh

destroy-dev-msk:
	bash .private/msk-test/destroy-msk.sh

# SASL test environment — same broker/data as PLAINTEXT, exposed on localhost:9094.
# Supports PLAIN (static) and SCRAM-SHA-256/512.
# Credentials: admin/admin-secret, alice/alice-secret, bob/bob-secret
# The broker enforces ACLs. admin is a super user; alice and bob get only the
# bindings from `make kafka-acls`.
kafka-sasl-users:
	@echo "Seeding SCRAM users..."
	docker exec kpanel-kafka /opt/kafka/bin/kafka-configs.sh \
		--bootstrap-server localhost:9094 \
		--command-config /etc/kafka/client.properties \
		--alter --add-config 'SCRAM-SHA-256=[password=admin-secret]' \
		--entity-type users --entity-name admin
	docker exec kpanel-kafka /opt/kafka/bin/kafka-configs.sh \
		--bootstrap-server localhost:9094 \
		--command-config /etc/kafka/client.properties \
		--alter --add-config 'SCRAM-SHA-512=[password=admin-secret]' \
		--entity-type users --entity-name admin
	docker exec kpanel-kafka /opt/kafka/bin/kafka-configs.sh \
		--bootstrap-server localhost:9094 \
		--command-config /etc/kafka/client.properties \
		--alter --add-config 'SCRAM-SHA-256=[password=alice-secret]' \
		--entity-type users --entity-name alice
	docker exec kpanel-kafka /opt/kafka/bin/kafka-configs.sh \
		--bootstrap-server localhost:9094 \
		--command-config /etc/kafka/client.properties \
		--alter --add-config 'SCRAM-SHA-512=[password=alice-secret]' \
		--entity-type users --entity-name alice
	docker exec kpanel-kafka /opt/kafka/bin/kafka-configs.sh \
		--bootstrap-server localhost:9094 \
		--command-config /etc/kafka/client.properties \
		--alter --add-config 'SCRAM-SHA-256=[password=bob-secret]' \
		--entity-type users --entity-name bob
	docker exec kpanel-kafka /opt/kafka/bin/kafka-configs.sh \
		--bootstrap-server localhost:9094 \
		--command-config /etc/kafka/client.properties \
		--alter --add-config 'SCRAM-SHA-512=[password=bob-secret]' \
		--entity-type users --entity-name bob

# Safe to rerun.
kafka-acls:
	cd server/cmd/kafkaseed && go run . --acls

kafka-acls-verify:
	cd server/cmd/kafkaseed && go run . --verify-acls

kafka-sasl-up: kafka-up
	@echo ""
	@echo "Kafka (SASL) ready at localhost:9094"
	@echo "  SASL/PLAIN:         admin/admin-secret  or  alice/alice-secret"
	@echo "  SASL/SCRAM-SHA-256: admin/admin-secret  or  alice/alice-secret"
	@echo "  SASL/SCRAM-SHA-512: admin/admin-secret  or  alice/alice-secret"
	@echo "  bob/bob-secret works for all three mechanisms"
	@echo "  ACLs enforced: admin is a super user; see make kafka-acls-verify"

kafka-sasl-down: kafka-down

kafka-sasl-logs:
	docker compose logs -f kafka
