package credentials

import (
	"encoding/json"
	"fmt"
	"strconv"
	"strings"

	"github.com/zalando/go-keyring"
)

const service = "kpanel"

// Credential holds a username/password pair stored in the OS keychain.
type Credential struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

// Set stores cred as a JSON blob under the given ref key.
func Set(ref string, cred Credential) error {
	data, err := json.Marshal(cred)
	if err != nil {
		return fmt.Errorf("marshal credential: %w", err)
	}
	if err := keyring.Set(service, ref, string(data)); err != nil {
		return fmt.Errorf("keyring set %q: %w", ref, err)
	}
	return nil
}

// Get retrieves and unmarshals the credential stored under ref.
func Get(ref string) (Credential, error) {
	data, err := keyring.Get(service, ref)
	if err != nil {
		return Credential{}, fmt.Errorf("keyring get %q: %w", ref, err)
	}
	var cred Credential
	if err := json.Unmarshal([]byte(data), &cred); err != nil {
		return Credential{}, fmt.Errorf("unmarshal credential: %w", err)
	}
	return cred, nil
}

// Delete removes the credential stored under ref.
func Delete(ref string) error {
	if err := keyring.Delete(service, ref); err != nil {
		return fmt.Errorf("keyring delete %q: %w", ref, err)
	}
	return nil
}

// secretChunkSize keeps each keychain entry under the per-item limits of the
// macOS keychain (~4 KB per command, after base64) and Windows Credential
// Manager (2560 bytes). Larger secrets, such as an RSA 4096 private key, are
// split across several entries.
const secretChunkSize = 1800

const secretHeaderPrefix = "kpanel-chunks:"

func secretChunkRef(ref string, i int) string {
	return fmt.Sprintf("%s#%d", ref, i)
}

// SetSecret stores an arbitrary text secret under ref, replacing any previous
// value stored there.
func SetSecret(ref, value string) error {
	_ = DeleteSecret(ref)
	n := 0
	for start := 0; start < len(value); start += secretChunkSize {
		end := min(start+secretChunkSize, len(value))
		if err := keyring.Set(service, secretChunkRef(ref, n), value[start:end]); err != nil {
			_ = DeleteSecret(ref)
			return fmt.Errorf("keyring set %q: %w", ref, err)
		}
		n++
	}
	if err := keyring.Set(service, ref, fmt.Sprintf("%s%d", secretHeaderPrefix, n)); err != nil {
		_ = DeleteSecret(ref)
		return fmt.Errorf("keyring set %q: %w", ref, err)
	}
	return nil
}

// GetSecret returns the text secret stored under ref by SetSecret.
func GetSecret(ref string) (string, error) {
	header, err := keyring.Get(service, ref)
	if err != nil {
		return "", fmt.Errorf("keyring get %q: %w", ref, err)
	}
	n, err := secretChunkCount(header)
	if err != nil {
		return "", fmt.Errorf("keyring get %q: %w", ref, err)
	}
	var b strings.Builder
	for i := range n {
		part, err := keyring.Get(service, secretChunkRef(ref, i))
		if err != nil {
			return "", fmt.Errorf("keyring get %q: %w", secretChunkRef(ref, i), err)
		}
		b.WriteString(part)
	}
	return b.String(), nil
}

// DeleteSecret removes the text secret stored under ref by SetSecret.
func DeleteSecret(ref string) error {
	header, err := keyring.Get(service, ref)
	if err != nil {
		return fmt.Errorf("keyring delete %q: %w", ref, err)
	}
	if n, err := secretChunkCount(header); err == nil {
		for i := range n {
			_ = keyring.Delete(service, secretChunkRef(ref, i))
		}
	}
	if err := keyring.Delete(service, ref); err != nil {
		return fmt.Errorf("keyring delete %q: %w", ref, err)
	}
	return nil
}

func secretChunkCount(header string) (int, error) {
	raw, ok := strings.CutPrefix(header, secretHeaderPrefix)
	if !ok {
		return 0, fmt.Errorf("unexpected secret header")
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n < 0 {
		return 0, fmt.Errorf("unexpected secret header")
	}
	return n, nil
}
