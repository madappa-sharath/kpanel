//go:build integration

package api_test

import (
	"net/http"
	"strings"
	"testing"

	"github.com/kpanel/kpanel/internal/testutil"
)

type connStatusResp struct {
	Connected   bool   `json:"connected"`
	BrokerCount int    `json:"brokerCount"`
	Error       string `json:"error"`
}

func requireMTLS(t *testing.T) {
	t.Helper()
	if mtls == nil {
		t.Skip("mTLS listener only runs in the test container; unset TEST_KAFKA_BROKER")
	}
}

// mtlsStatus adds a connection to the SSL listener with the given TLS fields
// and returns its status check.
func mtlsStatus(t *testing.T, tls map[string]any) connStatusResp {
	t.Helper()
	h, _ := testServer(t)
	tls["enabled"] = true
	w := do(t, h, http.MethodPost, "/api/connections/", map[string]any{
		"id":      "mtls",
		"name":    "mtls",
		"brokers": []string{mtls.Broker},
		"tls":     tls,
	})
	if w.Code != http.StatusCreated {
		t.Fatalf("add: got %d (body: %s)", w.Code, w.Body.String())
	}
	w = do(t, h, http.MethodGet, "/api/connections/mtls/status", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("status: got %d (body: %s)", w.Code, w.Body.String())
	}
	var resp connStatusResp
	decodeJSON(t, w, &resp)
	return resp
}

func TestMTLS_ConnectsWithClientCert(t *testing.T) {
	requireMTLS(t)
	pair := mtls.ClientCA.ClientCert(mtlsClientCN)

	resp := mtlsStatus(t, map[string]any{
		"caCert":     string(mtls.ServerCA),
		"clientCert": string(pair.CertPEM),
		"clientKey":  string(pair.KeyPEM),
	})
	if !resp.Connected || resp.BrokerCount != 1 {
		t.Fatalf("status: got %+v, want connected to 1 broker", resp)
	}
}

func TestMTLS_ReportsMissingClientCert(t *testing.T) {
	requireMTLS(t)

	resp := mtlsStatus(t, map[string]any{"caCert": string(mtls.ServerCA)})
	if resp.Connected || !strings.Contains(resp.Error, "broker requested a client certificate") {
		t.Fatalf("status: got %+v", resp)
	}
}

func TestMTLS_ReportsUntrustedClientCert(t *testing.T) {
	requireMTLS(t)
	pair := testutil.NewCA("other CA").ClientCert(mtlsClientCN)

	resp := mtlsStatus(t, map[string]any{
		"caCert":     string(mtls.ServerCA),
		"clientCert": string(pair.CertPEM),
		"clientKey":  string(pair.KeyPEM),
	})
	if resp.Connected || !strings.Contains(resp.Error, "broker rejected the client certificate") {
		t.Fatalf("status: got %+v", resp)
	}
}

func TestMTLS_ReportsUnknownServerCA(t *testing.T) {
	requireMTLS(t)
	pair := mtls.ClientCA.ClientCert(mtlsClientCN)

	resp := mtlsStatus(t, map[string]any{
		"clientCert": string(pair.CertPEM),
		"clientKey":  string(pair.KeyPEM),
	})
	if resp.Connected || !strings.Contains(resp.Error, "signed by unknown authority") {
		t.Fatalf("status: got %+v", resp)
	}
}
