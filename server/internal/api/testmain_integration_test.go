//go:build integration

package api_test

import (
	"bytes"
	"context"
	"crypto/x509"
	"encoding/pem"
	"log"
	"os"
	"path/filepath"
	"testing"

	"github.com/kpanel/kpanel/internal/testutil"
	"github.com/testcontainers/testcontainers-go"
	"github.com/testcontainers/testcontainers-go/modules/kafka"
	"github.com/zalando/go-keyring"
	"software.sslmate.com/src/go-pkcs12"
)

// testBroker is set by TestMain and used by all integration tests.
var testBroker string

// mtls describes an SSL listener that requires a client certificate signed
// by ClientCA. It is nil when TEST_KAFKA_BROKER is set without
// TEST_KAFKA_MTLS_BROKER.
var mtls *mtlsListener

type mtlsListener struct {
	Broker   string
	ServerCA []byte // PEM of the CA that signed the broker certificate
	ClientCA *testutil.CA
	// SASLBroker is a SASL_SSL listener that also requires a client
	// certificate, with SASL user admin/admin-secret. Only the compose
	// broker has one.
	SASLBroker string
}

// Paths and password for the SSL truststore that holds the client CA. The
// Confluent image reads both files from /etc/kafka/secrets.
const (
	truststoreFile     = "kafka.truststore.p12"
	truststoreCredFile = "truststore_creds"
	truststorePassword = "kpanel-test"
	// mtlsClientCN is the subject of client certificates the tests present.
	// It has no ACLs, which is enough for the metadata request a status check makes.
	mtlsClientCN = "kpanel-test"
)

func TestMain(m *testing.M) {
	keyring.MockInit()

	// TEST_KAFKA_BROKER=localhost:9092 → skip container, use local compose.
	// Unset (CI) → spin up confluentinc/confluent-local via testcontainers.
	// TEST_KAFKA_MTLS_BROKER and TEST_KAFKA_TLS_DIR point at the compose
	// broker's SSL listener and the dev CA from make dev-certs.
	if b := os.Getenv("TEST_KAFKA_BROKER"); b != "" {
		testBroker = b
		if tb := os.Getenv("TEST_KAFKA_MTLS_BROKER"); tb != "" {
			mtls = composeMTLS(tb, os.Getenv("TEST_KAFKA_TLS_DIR"))
		}
		os.Exit(m.Run())
	}

	ctx := context.Background()
	// Run an authorizer so ACL tests exercise create and delete. Tests on the
	// PLAINTEXT listener connect as ANONYMOUS, which is a super user.
	// The SSL listener requires a client certificate signed by clientCA.
	clientCA := testutil.NewCA("kpanel test client CA")
	truststore, err := pkcs12.Modern.EncodeTrustStore([]*x509.Certificate{clientCA.Cert}, truststorePassword)
	if err != nil {
		log.Fatalf("encode truststore: %v", err)
	}
	c, err := kafka.Run(ctx, "confluentinc/confluent-local:7.5.0",
		kafka.WithTLS(),
		testcontainers.WithEnv(map[string]string{
			"KAFKA_AUTHORIZER_CLASS_NAME":      "org.apache.kafka.metadata.authorizer.StandardAuthorizer",
			"KAFKA_SUPER_USERS":                "User:ANONYMOUS",
			"KAFKA_SSL_CLIENT_AUTH":            "required",
			"KAFKA_SSL_TRUSTSTORE_FILENAME":    truststoreFile,
			"KAFKA_SSL_TRUSTSTORE_CREDENTIALS": truststoreCredFile,
			"KAFKA_SSL_TRUSTSTORE_TYPE":        "PKCS12",
		}),
		testcontainers.WithFiles(
			testcontainers.ContainerFile{
				Reader:            bytes.NewReader(truststore),
				ContainerFilePath: "/etc/kafka/secrets/" + truststoreFile,
				FileMode:          0o644,
			},
			testcontainers.ContainerFile{
				Reader:            bytes.NewReader([]byte(truststorePassword)),
				ContainerFilePath: "/etc/kafka/secrets/" + truststoreCredFile,
				FileMode:          0o644,
			},
		),
	)
	if err != nil {
		log.Fatalf("start kafka container: %v", err)
	}

	brokers, err := c.Brokers(ctx)
	if err != nil {
		log.Fatalf("get kafka brokers: %v", err)
	}
	testBroker = brokers[0]

	tlsBrokers, err := c.BrokersTLS(ctx)
	if err != nil {
		log.Fatalf("get kafka TLS brokers: %v", err)
	}
	mtls = &mtlsListener{
		Broker:   tlsBrokers[0],
		ServerCA: serverCAFromKeystore(ctx, c),
		ClientCA: clientCA,
	}

	code := m.Run()
	c.Terminate(ctx) //nolint:errcheck
	os.Exit(code)
}

// composeMTLS describes the compose broker's SSL listeners. One dev CA in
// dir signs both the broker and client certificates.
func composeMTLS(broker, dir string) *mtlsListener {
	read := func(name string) []byte {
		b, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil {
			log.Fatalf("read dev TLS file (run make dev-certs): %v", err)
		}
		return b
	}
	ca := read("ca.pem")
	return &mtlsListener{
		Broker:     broker,
		ServerCA:   ca,
		ClientCA:   testutil.LoadCA(ca, read("ca.key")),
		SASLBroker: os.Getenv("TEST_KAFKA_MTLS_SASL_BROKER"),
	}
}

// serverCAFromKeystore reads the CA that signed the broker certificate from
// the keystore the Kafka module generated inside the container.
func serverCAFromKeystore(ctx context.Context, c *kafka.KafkaContainer) []byte {
	rc, err := c.CopyFileFromContainer(ctx, "/etc/kafka/secrets/kafka.keystore.p12")
	if err != nil {
		log.Fatalf("read kafka keystore: %v", err)
	}
	defer rc.Close()
	var buf bytes.Buffer
	if _, err := buf.ReadFrom(rc); err != nil {
		log.Fatalf("read kafka keystore: %v", err)
	}
	// "testcontainers" is the keystore password the Kafka module uses.
	_, _, chain, err := pkcs12.DecodeChain(buf.Bytes(), "testcontainers")
	if err != nil || len(chain) == 0 {
		log.Fatalf("decode kafka keystore: %v (chain: %d)", err, len(chain))
	}
	return pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: chain[len(chain)-1].Raw})
}
