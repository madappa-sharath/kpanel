package kafka

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/kpanel/kpanel/internal/config"
	"github.com/kpanel/kpanel/internal/credentials"
	"github.com/kpanel/kpanel/internal/testutil"
	"github.com/zalando/go-keyring"
)

func TestMain(m *testing.M) {
	keyring.MockInit()
	os.Exit(m.Run())
}

func writeFile(t *testing.T, name string, data []byte) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), name)
	if err := os.WriteFile(path, data, 0o600); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestBuildTLSConfig_NoCustomMaterial(t *testing.T) {
	for _, tc := range []*config.TLSConfig{nil, {Enabled: true}} {
		cfg, err := buildTLSConfig(tc)
		if err != nil || cfg != nil {
			t.Fatalf("buildTLSConfig(%+v) = %v, %v; want nil, nil", tc, cfg, err)
		}
	}
}

func TestBuildTLSConfig_CAAndClientCert(t *testing.T) {
	ca := testutil.NewCA("test CA")
	client := ca.ClientCert("kpanel")
	if err := credentials.SetSecret("c1/tls-client-key", string(client.KeyPEM)); err != nil {
		t.Fatal(err)
	}

	cfg, err := buildTLSConfig(&config.TLSConfig{
		Enabled:        true,
		CACertPath:     writeFile(t, "ca.pem", ca.CertPEM),
		ClientCertPath: writeFile(t, "client.pem", client.CertPEM),
		ClientKeyRef:   "c1/tls-client-key",
	})
	if err != nil {
		t.Fatalf("buildTLSConfig: %v", err)
	}
	if cfg.RootCAs == nil {
		t.Error("RootCAs not set")
	}
	if len(cfg.Certificates) != 1 {
		t.Fatalf("Certificates: got %d, want 1", len(cfg.Certificates))
	}
	if cfg.Certificates[0].Leaf == nil || cfg.Certificates[0].Leaf.Subject.CommonName != "kpanel" {
		t.Errorf("client certificate leaf not parsed from %q", client.CertPEM)
	}
}

func TestBuildTLSConfig_ClientCertWithoutCA(t *testing.T) {
	ca := testutil.NewCA("test CA")
	client := ca.ClientCert("kpanel")
	if err := credentials.SetSecret("c2/tls-client-key", string(client.KeyPEM)); err != nil {
		t.Fatal(err)
	}

	cfg, err := buildTLSConfig(&config.TLSConfig{
		Enabled:        true,
		ClientCertPath: writeFile(t, "client.pem", client.CertPEM),
		ClientKeyRef:   "c2/tls-client-key",
	})
	if err != nil {
		t.Fatalf("buildTLSConfig: %v", err)
	}
	if cfg.RootCAs != nil {
		t.Error("RootCAs set without a CA cert; want system pool")
	}
	if len(cfg.Certificates) != 1 {
		t.Fatalf("Certificates: got %d, want 1", len(cfg.Certificates))
	}
}

func TestBuildTLSConfig_MissingKey(t *testing.T) {
	ca := testutil.NewCA("test CA")
	client := ca.ClientCert("kpanel")

	_, err := buildTLSConfig(&config.TLSConfig{
		Enabled:        true,
		ClientCertPath: writeFile(t, "client.pem", client.CertPEM),
		ClientKeyRef:   "missing/tls-client-key",
	})
	if err == nil {
		t.Fatal("expected an error when the keychain entry is missing")
	}
}
