package api_test

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/kpanel/kpanel/internal/config"
)

func addIAMCluster(t *testing.T, store *config.Store, id string) {
	t.Helper()
	c := config.Cluster{
		ID:       id,
		Name:     id,
		Platform: "aws",
		Brokers:  []string{"b-1.example.kafka.us-east-1.amazonaws.com:9098"},
		Auth:     &config.ClusterAuth{Mechanism: "aws_iam"},
	}
	if err := c.SetAWSConfig(config.AWSPlatformConfig{Profile: "default", Region: "us-east-1"}); err != nil {
		t.Fatal(err)
	}
	if err := store.Add(c); err != nil {
		t.Fatalf("store.Add: %v", err)
	}
}

var sampleBinding = map[string]any{
	"principal": "User:alice", "host": "*", "resource_type": "topic", "resource_name": "orders",
	"pattern_type": "literal", "operation": "write", "permission": "allow",
}

func TestACLs_IAMConnectionIsReportedWithoutContactingBroker(t *testing.T) {
	h, store := testServer(t)
	addIAMCluster(t, store, "msk")

	testCases := []struct {
		name, method, path string
		body               any
	}{
		{"list", http.MethodGet, "/api/connections/msk/acls", nil},
		{"create", http.MethodPost, "/api/connections/msk/acls", map[string]any{"bindings": []any{sampleBinding}}},
		{"delete", http.MethodPost, "/api/connections/msk/acls/delete", map[string]any{"bindings": []any{sampleBinding}}},
	}
	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			w := do(t, h, tc.method, tc.path, tc.body)
			if w.Code != http.StatusConflict {
				t.Fatalf("status: got %d, want %d: %s", w.Code, http.StatusConflict, w.Body)
			}
			var body map[string]string
			decodeJSON(t, w, &body)
			if body["code"] != "iam_managed" || body["error"] == "" {
				t.Errorf("body: %v", body)
			}
		})
	}
}

func TestACLs_UnknownConnection(t *testing.T) {
	h, _ := testServer(t)
	w := do(t, h, http.MethodGet, "/api/connections/missing/acls", nil)
	if w.Code != http.StatusNotFound {
		t.Errorf("status: got %d, want %d", w.Code, http.StatusNotFound)
	}
}

func TestACLs_ValidatesBody(t *testing.T) {
	h, store := testServer(t)
	if err := store.Add(config.Cluster{ID: "c", Name: "c", Platform: "generic", Brokers: []string{"127.0.0.1:1"}}); err != nil {
		t.Fatal(err)
	}
	testCases := []struct {
		name string
		body string
	}{
		{"no bindings", `{"bindings": []}`},
		{"invalid operation", `{"bindings": [{"principal": "User:alice", "host": "*", "resource_type": "topic",
			"resource_name": "orders", "pattern_type": "literal", "operation": "any", "permission": "allow"}]}`},
		{"malformed json", `{bad json`},
	}
	for _, path := range []string{"/api/connections/c/acls", "/api/connections/c/acls/delete"} {
		for _, tc := range testCases {
			t.Run(path+" "+tc.name, func(t *testing.T) {
				req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(tc.body))
				req.Header.Set("Content-Type", "application/json")
				w := httptest.NewRecorder()
				h.ServeHTTP(w, req)
				if w.Code != http.StatusBadRequest {
					t.Errorf("status: got %d, want %d: %s", w.Code, http.StatusBadRequest, w.Body)
				}
				var resp map[string]string
				decodeJSON(t, w, &resp)
				if resp["error"] == "" {
					t.Error("error responses must have an 'error' field")
				}
			})
		}
	}
}
