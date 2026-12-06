package api_test

import (
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/kpanel/kpanel/internal/config"
	"github.com/kpanel/kpanel/internal/credentials"
	"github.com/kpanel/kpanel/internal/testutil"
)

func mtlsBody(name string, tls map[string]any) map[string]any {
	return map[string]any{
		"name":    name,
		"brokers": []string{"localhost:9093"},
		"tls":     tls,
	}
}

func addMTLSConnection(t *testing.T, h http.Handler, id string, pair testutil.KeyPair) config.Cluster {
	t.Helper()
	body := mtlsBody(id, map[string]any{
		"enabled":    true,
		"clientCert": string(pair.CertPEM),
		"clientKey":  string(pair.KeyPEM),
	})
	body["id"] = id
	w := do(t, h, http.MethodPost, "/api/connections/", body)
	if w.Code != http.StatusCreated {
		t.Fatalf("add: got %d (body: %s)", w.Code, w.Body.String())
	}
	var c config.Cluster
	decodeJSON(t, w, &c)
	return c
}

func TestAddConnection_ClientCertStored(t *testing.T) {
	h, store := testServer(t)
	pair := testutil.NewCA("ca").ClientCert("kpanel")

	resp := addMTLSConnection(t, h, "mtls", pair)

	if resp.TLS == nil || resp.TLS.ClientCertPath == "" || resp.TLS.ClientKeyRef == "" {
		t.Fatalf("TLS config: got %+v", resp.TLS)
	}
	if want := filepath.Join(store.Dir(), "certs", "mtls-client.pem"); resp.TLS.ClientCertPath != want {
		t.Errorf("ClientCertPath: got %q, want %q", resp.TLS.ClientCertPath, want)
	}
	cert, err := os.ReadFile(resp.TLS.ClientCertPath)
	if err != nil || string(cert) != string(pair.CertPEM) {
		t.Errorf("client cert file: %v", err)
	}
	key, err := credentials.GetSecret(resp.TLS.ClientKeyRef)
	if err != nil || key != string(pair.KeyPEM) {
		t.Errorf("client key in keychain: %v", err)
	}

	// The key is never written to the config dir.
	err = filepath.Walk(store.Dir(), func(path string, info os.FileInfo, err error) error {
		if err != nil || info.IsDir() {
			return err
		}
		data, err := os.ReadFile(path)
		if err == nil && strings.Contains(string(data), "PRIVATE KEY") {
			t.Errorf("private key found on disk in %s", path)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}

func TestAddConnection_ClientCertValidation(t *testing.T) {
	ca := testutil.NewCA("ca")
	pair := ca.ClientCert("kpanel")
	other := ca.ClientCert("other")

	cases := map[string]map[string]any{
		"cert without key": {"enabled": true, "clientCert": string(pair.CertPEM)},
		"key without cert": {"enabled": true, "clientKey": string(pair.KeyPEM)},
		"mismatched pair":  {"enabled": true, "clientCert": string(pair.CertPEM), "clientKey": string(other.KeyPEM)},
		"not PEM":          {"enabled": true, "clientCert": "nope", "clientKey": "nope"},
		"encrypted key": {
			"enabled":    true,
			"clientCert": string(pair.CertPEM),
			"clientKey":  "-----BEGIN ENCRYPTED PRIVATE KEY-----\nAAAA\n-----END ENCRYPTED PRIVATE KEY-----\n",
		},
	}
	for name, tls := range cases {
		t.Run(name, func(t *testing.T) {
			h, store := testServer(t)
			w := do(t, h, http.MethodPost, "/api/connections/", mtlsBody("bad", tls))
			if w.Code != http.StatusBadRequest {
				t.Fatalf("status: got %d, want 400 (body: %s)", w.Code, w.Body.String())
			}
			if _, ok := store.Get("bad"); ok {
				t.Error("connection saved despite invalid client certificate")
			}
		})
	}
}

func TestUpdateConnection_ClientCertKeptWhenBlank(t *testing.T) {
	h, _ := testServer(t)
	pair := testutil.NewCA("ca").ClientCert("kpanel")
	added := addMTLSConnection(t, h, "keep", pair)

	w := do(t, h, http.MethodPut, "/api/connections/keep", mtlsBody("renamed", map[string]any{"enabled": true}))
	if w.Code != http.StatusOK {
		t.Fatalf("update: got %d (body: %s)", w.Code, w.Body.String())
	}
	var resp config.Cluster
	decodeJSON(t, w, &resp)
	if resp.TLS == nil || resp.TLS.ClientCertPath != added.TLS.ClientCertPath || resp.TLS.ClientKeyRef != added.TLS.ClientKeyRef {
		t.Fatalf("client pair not kept: got %+v", resp.TLS)
	}
	if _, err := credentials.GetSecret(added.TLS.ClientKeyRef); err != nil {
		t.Errorf("client key removed: %v", err)
	}
}

func TestUpdateConnection_ClientCertReplaced(t *testing.T) {
	h, _ := testServer(t)
	ca := testutil.NewCA("ca")
	added := addMTLSConnection(t, h, "replace", ca.ClientCert("old"))
	next := ca.ClientCert("new")

	w := do(t, h, http.MethodPut, "/api/connections/replace", mtlsBody("replace", map[string]any{
		"enabled":    true,
		"clientCert": string(next.CertPEM),
		"clientKey":  string(next.KeyPEM),
	}))
	if w.Code != http.StatusOK {
		t.Fatalf("update: got %d (body: %s)", w.Code, w.Body.String())
	}
	cert, _ := os.ReadFile(added.TLS.ClientCertPath)
	if string(cert) != string(next.CertPEM) {
		t.Error("client cert file not replaced")
	}
	if key, _ := credentials.GetSecret(added.TLS.ClientKeyRef); key != string(next.KeyPEM) {
		t.Error("client key not replaced")
	}
}

func TestUpdateConnection_ClientCertRemoved(t *testing.T) {
	for name, tls := range map[string]map[string]any{
		"remove flag": {"enabled": true, "removeClientCert": true},
		"TLS off":     {"enabled": false},
	} {
		t.Run(name, func(t *testing.T) {
			h, _ := testServer(t)
			added := addMTLSConnection(t, h, "rm", testutil.NewCA("ca").ClientCert("kpanel"))

			w := do(t, h, http.MethodPut, "/api/connections/rm", mtlsBody("rm", tls))
			if w.Code != http.StatusOK {
				t.Fatalf("update: got %d (body: %s)", w.Code, w.Body.String())
			}
			var resp config.Cluster
			decodeJSON(t, w, &resp)
			if resp.TLS != nil && resp.TLS.ClientCertPath != "" {
				t.Errorf("client cert still set: %+v", resp.TLS)
			}
			if _, err := os.Stat(added.TLS.ClientCertPath); !os.IsNotExist(err) {
				t.Errorf("client cert file still present: %v", err)
			}
			if _, err := credentials.GetSecret(added.TLS.ClientKeyRef); err == nil {
				t.Error("client key still in keychain")
			}
		})
	}
}

func TestDeleteConnection_RemovesClientCert(t *testing.T) {
	h, _ := testServer(t)
	added := addMTLSConnection(t, h, "gone", testutil.NewCA("ca").ClientCert("kpanel"))

	w := do(t, h, http.MethodDelete, "/api/connections/gone", nil)
	if w.Code != http.StatusNoContent {
		t.Fatalf("delete: got %d", w.Code)
	}
	if _, err := os.Stat(added.TLS.ClientCertPath); !os.IsNotExist(err) {
		t.Errorf("client cert file still present: %v", err)
	}
	if _, err := credentials.GetSecret(added.TLS.ClientKeyRef); err == nil {
		t.Error("client key still in keychain")
	}
}
