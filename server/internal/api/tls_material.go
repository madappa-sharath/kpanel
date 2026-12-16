package api

import (
	"crypto/rand"
	"crypto/tls"
	"encoding/hex"
	"encoding/pem"
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strings"

	"github.com/kpanel/kpanel/internal/config"
	"github.com/kpanel/kpanel/internal/credentials"
)

// File names in certsDir. Connection IDs are slugs with no dots, so the
// names for one connection never match another connection's.
//
//	<id>.pem                       CA certificate
//	<id>.client.<generation>.pem   client certificate
const (
	caCertSuffix     = ".pem"
	clientCertInfix  = ".client."
	stagedFileSuffix = ".staged"
)

// prepareTLSRequest validates the PEM fields of req and reduces the CA and
// client certificate fields to their CERTIFICATE blocks, so a bundle that
// also holds a private key never reaches disk.
func prepareTLSRequest(req *tlsRequest) error {
	if !req.Enabled {
		return nil
	}
	if req.CACert != "" {
		certs, err := certificateBlocks(req.CACert)
		if err != nil {
			return fmt.Errorf("CA certificate: %w", err)
		}
		req.CACert = certs
	}
	if (req.ClientCert == "") != (req.ClientKey == "") {
		return errors.New("client certificate and private key must be set together")
	}
	if req.ClientCert == "" {
		return nil
	}
	certs, err := certificateBlocks(req.ClientCert)
	if err != nil {
		return fmt.Errorf("client certificate: %w", err)
	}
	req.ClientCert = certs
	if strings.Contains(req.ClientKey, "ENCRYPTED") {
		return errors.New("encrypted private keys are not supported; provide an unencrypted PEM key")
	}
	if _, err := tls.X509KeyPair([]byte(req.ClientCert), []byte(req.ClientKey)); err != nil {
		return fmt.Errorf("invalid client certificate or private key: %w", err)
	}
	return nil
}

// certificateBlocks returns only the CERTIFICATE blocks of a PEM bundle.
func certificateBlocks(bundle string) (string, error) {
	var out []byte
	rest := []byte(bundle)
	for {
		var block *pem.Block
		block, rest = pem.Decode(rest)
		if block == nil {
			break
		}
		if block.Type == "CERTIFICATE" {
			out = append(out, pem.EncodeToMemory(&pem.Block{Type: block.Type, Bytes: block.Bytes})...)
		}
	}
	if len(out) == 0 {
		return "", errors.New("no PEM CERTIFICATE block found")
	}
	return string(out), nil
}

// tlsChange is TLS material written for a connection before the config is
// saved. commit removes what the new config no longer uses; finish removes
// the new material if commit was not called.
type tlsChange struct {
	cfg       *config.TLSConfig
	committed bool
	onCommit  []func()
	onAbort   []func()
}

func (c *tlsChange) commit() {
	c.committed = true
	for _, f := range c.onCommit {
		f()
	}
}

func (c *tlsChange) finish() {
	if c.committed {
		return
	}
	for _, f := range c.onAbort {
		f()
	}
}

// stageTLS writes the TLS material in req and returns the connection's new
// TLS config. Blank PEM fields keep what existing has. Nothing that existing
// uses is changed or removed until commit, so a failed save leaves the
// connection as it was.
func (h *Handlers) stageTLS(id string, req tlsRequest, existing *config.TLSConfig) (*tlsChange, error) {
	if existing == nil {
		existing = &config.TLSConfig{}
	}
	c := &tlsChange{}
	if !req.Enabled {
		old := *existing
		c.onCommit = append(c.onCommit, func() {
			removeFile(old.CACertPath)
			removeClientKeyPair(&old)
		})
		return c, nil
	}
	c.cfg = &config.TLSConfig{
		Enabled:        true,
		CACertPath:     existing.CACertPath,
		ClientCertPath: existing.ClientCertPath,
		ClientKeyRef:   existing.ClientKeyRef,
	}

	if req.CACert != "" {
		// Stage the CA next to its final name and move it into place on
		// commit. The CA does not need to match the client key, so the
		// short gap before the rename does not break the connection.
		dest := filepath.Join(h.certsDir, id+caCertSuffix)
		staged := dest + stagedFileSuffix
		if err := h.writeCertFile(staged, req.CACert); err != nil {
			c.finish()
			return nil, fmt.Errorf("store CA cert: %w", err)
		}
		c.cfg.CACertPath = dest
		c.onAbort = append(c.onAbort, func() { removeFile(staged) })
		c.onCommit = append(c.onCommit, func() {
			if err := os.Rename(staged, dest); err != nil {
				log.Printf("warn: move CA cert into place %q: %v", dest, err)
			}
		})
	}

	if req.ClientCert != "" || req.RemoveClientCert {
		old := *existing
		c.onCommit = append(c.onCommit, func() { removeClientKeyPair(&old) })
		c.cfg.ClientCertPath, c.cfg.ClientKeyRef = "", ""
	}
	if req.ClientCert != "" {
		// A new generation gets its own file and keychain entry, so the old
		// pair keeps working until the config that points at the new one
		// is saved.
		gen, err := newGeneration()
		if err != nil {
			c.finish()
			return nil, err
		}
		certPath := filepath.Join(h.certsDir, id+clientCertInfix+gen+".pem")
		ref := id + "/tls-client-key/" + gen
		if err := h.writeCertFile(certPath, req.ClientCert); err != nil {
			c.finish()
			return nil, fmt.Errorf("store client cert: %w", err)
		}
		c.onAbort = append(c.onAbort, func() { removeFile(certPath) })
		if err := credentials.SetSecret(ref, req.ClientKey); err != nil {
			c.finish()
			return nil, fmt.Errorf("store client key: %w", err)
		}
		pair := &config.TLSConfig{ClientCertPath: certPath, ClientKeyRef: ref}
		c.onAbort = append(c.onAbort, func() { removeClientKeyPair(pair) })
		c.cfg.ClientCertPath, c.cfg.ClientKeyRef = certPath, ref
	}
	return c, nil
}

func newGeneration() (string, error) {
	b := make([]byte, 6)
	if _, err := rand.Read(b); err != nil {
		return "", fmt.Errorf("generate file name: %w", err)
	}
	return hex.EncodeToString(b), nil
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

// writeCertFile writes PEM content to path with owner-only permissions.
func (h *Handlers) writeCertFile(path, pemContent string) error {
	if err := os.MkdirAll(h.certsDir, 0o700); err != nil {
		return err
	}
	return os.WriteFile(path, []byte(pemContent), 0o600)
}
