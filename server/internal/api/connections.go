package api

import (
	"context"
	"crypto/tls"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	awssession "github.com/kpanel/kpanel/internal/aws"
	"github.com/kpanel/kpanel/internal/config"
	"github.com/kpanel/kpanel/internal/credentials"
)

// addConnectionRequest is the shape accepted by POST /api/connections.
type addConnectionRequest struct {
	ID       string   `json:"id"`
	Name     string   `json:"name"`
	Platform string   `json:"platform"` // "aws" | "confluent" | "generic"; defaults to "generic"
	Color    string   `json:"color,omitempty"`
	Brokers  []string `json:"brokers"`
	Auth     struct {
		Mechanism      string `json:"mechanism"` // "sasl_plain" | "sasl_scram_sha256" | "sasl_scram_sha512" | "aws_iam"
		Username       string `json:"username,omitempty"`
		Password       string `json:"password,omitempty"`
		AWSProfile     string `json:"awsProfile,omitempty"`
		AWSRegion      string `json:"awsRegion,omitempty"`
		AWSClusterName string `json:"awsClusterName,omitempty"`
	} `json:"auth,omitempty"`
	TLS tlsRequest `json:"tls,omitempty"`
}

// tlsRequest carries PEM content; the server writes certificates to disk and
// the client private key to the keychain.
type tlsRequest struct {
	Enabled    bool   `json:"enabled"`
	CACert     string `json:"caCert,omitempty"`
	ClientCert string `json:"clientCert,omitempty"`
	ClientKey  string `json:"clientKey,omitempty"`
	// RemoveClientCert drops a stored client certificate and key on update.
	RemoveClientCert bool `json:"removeClientCert,omitempty"`
}

var validClusterColors = map[string]bool{
	"":       true,
	"none":   true,
	"red":    true,
	"orange": true,
	"amber":  true,
	"green":  true,
	"blue":   true,
	"violet": true,
	"zinc":   true,
}

type statusResponse struct {
	Connected    bool   `json:"connected"`
	BrokerCount  int    `json:"brokerCount,omitempty"`
	ControllerID int32  `json:"controllerId,omitempty"`
	Identity     string `json:"identity,omitempty"` // AWS ARN of the principal used for auth
	Error        string `json:"error,omitempty"`
}

func normalizeClusterColor(color string) (string, bool) {
	if !validClusterColors[color] {
		return "", false
	}
	if color == "none" {
		return "", true
	}
	return color, true
}

// withCredentialUsername resolves the stored username from keychain and injects
// it into the Auth field so the frontend can pre-populate the edit form.
// The field is never persisted to config.json (it's omitempty and not set on
// writes), so this is safe to call on any cluster before marshalling to JSON.
func withCredentialUsername(c config.Cluster) config.Cluster {
	if c.Auth == nil || c.Auth.CredentialRef == "" {
		return c
	}
	cred, err := credentials.Get(c.Auth.CredentialRef)
	if err != nil || cred.Username == "" {
		return c
	}
	auth := *c.Auth
	auth.CredentialUsername = cred.Username
	c.Auth = &auth
	return c
}

// ListConnections godoc
// GET /api/connections
func (h *Handlers) ListConnections(w http.ResponseWriter, r *http.Request) {
	clusters := h.store.List()
	out := make([]config.Cluster, len(clusters))
	for i, c := range clusters {
		out[i] = withCredentialUsername(c)
	}
	writeJSON(w, http.StatusOK, out)
}

// AddConnection godoc
// POST /api/connections
func (h *Handlers) AddConnection(w http.ResponseWriter, r *http.Request) {
	var req addConnectionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if req.Name == "" || len(req.Brokers) == 0 {
		writeError(w, http.StatusBadRequest, "name and brokers are required")
		return
	}
	color, ok := normalizeClusterColor(req.Color)
	if !ok {
		writeError(w, http.StatusBadRequest, "color must be one of: none, red, orange, amber, green, blue, violet, zinc")
		return
	}
	if req.ID == "" {
		req.ID = slugify(req.Name)
	}
	if _, exists := h.store.Get(req.ID); exists {
		writeError(w, http.StatusConflict, "connection id already exists")
		return
	}
	if err := validateClientKeyPair(req.TLS); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	platform := req.Platform
	if platform == "" {
		if req.Auth.Mechanism == "aws_iam" {
			platform = "aws"
		} else {
			platform = "generic"
		}
	}
	switch platform {
	case "aws", "confluent", "generic":
	default:
		writeError(w, http.StatusBadRequest, "platform must be one of: aws, confluent, generic")
		return
	}

	cluster := config.Cluster{
		ID:       req.ID,
		Name:     req.Name,
		Platform: platform,
		Color:    color,
		Brokers:  req.Brokers,
	}

	tlsCfg, err := h.applyTLS(cluster.ID, req.TLS, nil)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	cluster.TLS = tlsCfg

	// AWS clusters always use IAM auth.
	if platform == "aws" {
		req.Auth.Mechanism = "aws_iam"
	}

	if req.Auth.Mechanism != "" && req.Auth.Mechanism != "none" {
		ref := ""
		if req.Auth.Mechanism != "aws_iam" && (req.Auth.Username != "" || req.Auth.Password != "") {
			ref = req.ID
			if err := credentials.Set(ref, credentials.Credential{
				Username: req.Auth.Username,
				Password: req.Auth.Password,
			}); err != nil {
				writeError(w, http.StatusInternalServerError, "store credential: "+err.Error())
				return
			}
		}
		cluster.Auth = &config.ClusterAuth{
			Mechanism:     req.Auth.Mechanism,
			CredentialRef: ref,
		}
	}

	if platform == "aws" {
		awsCfg := config.AWSPlatformConfig{
			Profile:     req.Auth.AWSProfile,
			Region:      req.Auth.AWSRegion,
			ClusterName: req.Auth.AWSClusterName,
		}
		if awsCfg.Profile == "" {
			awsCfg.Profile = "default"
		}
		if err := cluster.SetAWSConfig(awsCfg); err != nil {
			writeError(w, http.StatusInternalServerError, "set aws config: "+err.Error())
			return
		}
	}

	if err := h.store.Add(cluster); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusCreated, withCredentialUsername(cluster))
}

// UpdateConnection godoc
// PUT /api/connections/:id
func (h *Handlers) UpdateConnection(w http.ResponseWriter, r *http.Request) {
	existing, ok := h.getClusterOrError(w, r)
	if !ok {
		return
	}

	var req addConnectionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if req.Name == "" || len(req.Brokers) == 0 {
		writeError(w, http.StatusBadRequest, "name and brokers are required")
		return
	}
	color, ok := normalizeClusterColor(req.Color)
	if !ok {
		writeError(w, http.StatusBadRequest, "color must be one of: none, red, orange, amber, green, blue, violet, zinc")
		return
	}

	if err := validateClientKeyPair(req.TLS); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	cluster := config.Cluster{
		ID:       existing.ID,
		Name:     req.Name,
		Platform: existing.Platform,
		Color:    color,
		Brokers:  req.Brokers,
	}

	tlsCfg, err := h.applyTLS(cluster.ID, req.TLS, existing.TLS)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	cluster.TLS = tlsCfg

	// AWS clusters always use IAM auth.
	if existing.Platform == "aws" {
		req.Auth.Mechanism = "aws_iam"
	}

	mechanism := req.Auth.Mechanism
	if mechanism == "" || mechanism == "none" {
		// Remove old keychain entry if present
		if existing.Auth != nil && existing.Auth.CredentialRef != "" {
			if err := credentials.Delete(existing.Auth.CredentialRef); err != nil {
				log.Printf("warn: delete keyring entry %q: %v", existing.Auth.CredentialRef, err)
			}
		}
	} else {
		credRef := ""
		if existing.Auth != nil {
			credRef = existing.Auth.CredentialRef
		}
		if mechanism != "aws_iam" {
			if req.Auth.Password != "" {
				// Password provided → full credential upsert.
				credRef = existing.ID
				if err := credentials.Set(credRef, credentials.Credential{
					Username: req.Auth.Username,
					Password: req.Auth.Password,
				}); err != nil {
					writeError(w, http.StatusInternalServerError, "store credential: "+err.Error())
					return
				}
			} else if req.Auth.Username != "" && credRef != "" {
				// Only the username changed — fetch existing password and re-store.
				existing_cred, err := credentials.Get(credRef)
				if err != nil {
					writeError(w, http.StatusInternalServerError, "get credential: "+err.Error())
					return
				}
				if req.Auth.Username != existing_cred.Username {
					if err := credentials.Set(credRef, credentials.Credential{
						Username: req.Auth.Username,
						Password: existing_cred.Password,
					}); err != nil {
						writeError(w, http.StatusInternalServerError, "store credential: "+err.Error())
						return
					}
				}
			}
		}
		cluster.Auth = &config.ClusterAuth{
			Mechanism:     mechanism,
			CredentialRef: credRef,
		}
	}

	if existing.Platform == "aws" {
		awsCfg := config.AWSPlatformConfig{
			Profile:     req.Auth.AWSProfile,
			Region:      req.Auth.AWSRegion,
			ClusterName: req.Auth.AWSClusterName,
		}
		if awsCfg.Profile == "" {
			awsCfg.Profile = "default"
		}
		if err := cluster.SetAWSConfig(awsCfg); err != nil {
			writeError(w, http.StatusInternalServerError, "set aws config: "+err.Error())
			return
		}
	}

	h.pool.evict(existing.ID)
	if err := h.store.Add(cluster); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, withCredentialUsername(cluster))
}

// DeleteConnection godoc
// DELETE /api/connections/:id
func (h *Handlers) DeleteConnection(w http.ResponseWriter, r *http.Request) {
	cluster, ok := h.getClusterOrError(w, r)
	if !ok {
		return
	}

	// Remove keychain entry if present.
	if cluster.Auth != nil && cluster.Auth.CredentialRef != "" {
		if err := credentials.Delete(cluster.Auth.CredentialRef); err != nil {
			log.Printf("warn: delete keyring entry %q: %v", cluster.Auth.CredentialRef, err)
		}
	}

	// Remove managed TLS files and the client key.
	if cluster.TLS != nil {
		removeFile(cluster.TLS.CACertPath)
		removeClientKeyPair(cluster.TLS)
	}

	if err := h.store.Remove(cluster.ID); err != nil {
		if errors.Is(err, config.ErrNotFound) {
			writeError(w, http.StatusNotFound, "connection not found")
			return
		}
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	h.pool.evict(cluster.ID)
	h.lagStore.discardConnection(cluster.ID, time.Now())
	w.WriteHeader(http.StatusNoContent)
}

// ConnectionStatus godoc
// GET /api/connections/:id/status
func (h *Handlers) ConnectionStatus(w http.ResponseWriter, r *http.Request) {
	cluster, ok := h.getClusterOrError(w, r)
	if !ok {
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()

	// For AWS clusters, resolve caller identity concurrently with the Kafka
	// connection — don't block the connection attempt on the STS call.
	identityCh := make(chan string, 1)
	if cluster.Platform == "aws" {
		go func() {
			if awsCfg, ok := cluster.GetAWSConfig(); ok {
				if s := awssession.CheckSession(ctx, awsCfg.Profile, awsCfg.Region); s.Valid {
					identityCh <- s.UserARN
					return
				}
			}
			identityCh <- ""
		}()
	} else {
		identityCh <- ""
	}

	admClient, err := h.pool.get(cluster)
	identity := <-identityCh // STS result ready by now (Kafka is slower)

	if err != nil {
		writeJSON(w, http.StatusOK, statusResponse{Connected: false, Error: describeConnectError(err, cluster), Identity: identity})
		return
	}

	meta, err := admClient.BrokerMetadata(ctx)
	if err != nil {
		writeJSON(w, http.StatusOK, statusResponse{Connected: false, Error: describeConnectError(err, cluster), Identity: identity})
		return
	}

	writeJSON(w, http.StatusOK, statusResponse{
		Connected:    true,
		BrokerCount:  len(meta.Brokers),
		ControllerID: meta.Controller,
		Identity:     identity,
	})
}

// validateClientKeyPair checks that a client certificate and key are given
// together and form a valid pair.
func validateClientKeyPair(req tlsRequest) error {
	if !req.Enabled {
		return nil
	}
	if (req.ClientCert == "") != (req.ClientKey == "") {
		return errors.New("client certificate and private key must be set together")
	}
	if req.ClientCert == "" {
		return nil
	}
	if strings.Contains(req.ClientKey, "ENCRYPTED") {
		return errors.New("encrypted private keys are not supported; provide an unencrypted PEM key")
	}
	if _, err := tls.X509KeyPair([]byte(req.ClientCert), []byte(req.ClientKey)); err != nil {
		return fmt.Errorf("invalid client certificate or private key: %w", err)
	}
	return nil
}

func clientKeyRef(id string) string { return id + "/tls-client-key" }

// applyTLS stores the TLS material from req and returns the cluster's TLS
// config. Blank PEM fields keep what existing already has. Disabling TLS
// removes stored files and the client key.
func (h *Handlers) applyTLS(id string, req tlsRequest, existing *config.TLSConfig) (*config.TLSConfig, error) {
	if existing == nil {
		existing = &config.TLSConfig{}
	}
	if !req.Enabled {
		removeFile(existing.CACertPath)
		removeClientKeyPair(existing)
		return nil, nil
	}

	caPath, err := h.writeCertFile(id+".pem", req.CACert, existing.CACertPath)
	if err != nil {
		return nil, fmt.Errorf("store CA cert: %w", err)
	}
	out := &config.TLSConfig{Enabled: true, CACertPath: caPath}

	switch {
	case req.ClientCert != "":
		certPath, err := h.writeCertFile(id+"-client.pem", req.ClientCert, "")
		if err != nil {
			return nil, fmt.Errorf("store client cert: %w", err)
		}
		ref := clientKeyRef(id)
		if err := credentials.SetSecret(ref, req.ClientKey); err != nil {
			return nil, fmt.Errorf("store client key: %w", err)
		}
		out.ClientCertPath, out.ClientKeyRef = certPath, ref
	case req.RemoveClientCert:
		removeClientKeyPair(existing)
	default:
		out.ClientCertPath, out.ClientKeyRef = existing.ClientCertPath, existing.ClientKeyRef
	}
	return out, nil
}

func removeClientKeyPair(t *config.TLSConfig) {
	removeFile(t.ClientCertPath)
	if t.ClientKeyRef != "" {
		if err := credentials.DeleteSecret(t.ClientKeyRef); err != nil {
			log.Printf("warn: delete keyring entry %q: %v", t.ClientKeyRef, err)
		}
	}
}

func removeFile(path string) {
	if path == "" {
		return
	}
	if err := os.Remove(path); err != nil && !os.IsNotExist(err) {
		log.Printf("warn: remove %q: %v", path, err)
	}
}

// writeCertFile saves PEM content to certsDir/<name> and returns the path.
// If pemContent is empty, existingPath is returned unchanged.
func (h *Handlers) writeCertFile(name, pemContent, existingPath string) (string, error) {
	if pemContent == "" {
		return existingPath, nil // nothing new — keep whatever was there
	}
	if err := os.MkdirAll(h.certsDir, 0700); err != nil {
		return "", err
	}
	dest := filepath.Join(h.certsDir, name)
	if err := os.WriteFile(dest, []byte(pemContent), 0600); err != nil {
		return "", err
	}
	return dest, nil
}

// ConnectionSession godoc
// GET /api/connections/:id/session
func (h *Handlers) ConnectionSession(w http.ResponseWriter, r *http.Request) {
	cluster, ok := h.getClusterOrError(w, r)
	if !ok {
		return
	}

	if cluster.Platform != "aws" {
		writeError(w, http.StatusBadRequest, "session check is only available for AWS clusters")
		return
	}

	awsCfg, ok := cluster.GetAWSConfig()
	if !ok {
		writeError(w, http.StatusInternalServerError, "aws cluster is missing platform config")
		return
	}

	status := awssession.CheckSession(r.Context(), awsCfg.Profile, awsCfg.Region)
	writeJSON(w, http.StatusOK, status)
}
