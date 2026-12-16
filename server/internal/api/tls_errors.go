package api

import (
	"crypto/tls"
	"crypto/x509"
	"errors"
	"fmt"
	"net"
	"slices"

	"github.com/kpanel/kpanel/internal/config"
)

// clientCertAlerts are the TLS alerts a broker sends when it requires or
// rejects a client certificate, as crypto/tls describes them.
var clientCertAlerts = []string{
	"tls: bad certificate",
	"tls: unsupported certificate",
	"tls: revoked certificate",
	"tls: expired certificate",
	"tls: unknown certificate",
	"tls: unknown certificate authority",
	"tls: certificate required",
}

func isClientCertAlert(err error) bool {
	var op *net.OpError
	if !errors.As(err, &op) || op.Op != "remote error" || op.Err == nil {
		return false
	}
	return slices.Contains(clientCertAlerts, op.Err.Error())
}

// describeConnectError explains TLS handshake failures in terms of the
// connection's settings. Other errors are returned unchanged.
func describeConnectError(err error, cluster *config.Cluster) string {
	hasClientCert := cluster.TLS != nil && cluster.TLS.ClientCertPath != ""

	var (
		unknownAuthority x509.UnknownAuthorityError
		hostname         x509.HostnameError
		invalid          x509.CertificateInvalidError
		recordHeader     tls.RecordHeaderError
	)
	var msg string
	switch {
	case errors.As(err, &unknownAuthority):
		msg = "broker certificate signed by unknown authority; set the CA certificate for this connection"
	case errors.As(err, &hostname):
		msg = "broker certificate does not match the broker host name"
	case errors.As(err, &invalid):
		msg = "broker certificate is not valid"
	case errors.As(err, &recordHeader):
		msg = "broker did not answer with TLS; check the port, or turn TLS off for this connection"
	case isClientCertAlert(err) && hasClientCert:
		msg = "broker rejected the client certificate"
	case isClientCertAlert(err):
		msg = "broker requested a client certificate; add a client certificate and key to this connection"
	}
	if msg == "" {
		return err.Error()
	}
	return fmt.Sprintf("TLS: %s (%v)", msg, err)
}
