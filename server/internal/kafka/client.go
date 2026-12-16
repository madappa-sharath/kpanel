package kafka

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"fmt"
	"os"
	"time"

	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	awssession "github.com/kpanel/kpanel/internal/aws"
	"github.com/kpanel/kpanel/internal/config"
	"github.com/kpanel/kpanel/internal/credentials"
	"github.com/twmb/franz-go/pkg/kadm"
	"github.com/twmb/franz-go/pkg/kgo"
	kaws "github.com/twmb/franz-go/pkg/sasl/aws"
	"github.com/twmb/franz-go/pkg/sasl/plain"
	"github.com/twmb/franz-go/pkg/sasl/scram"
)

// buildOpts assembles kgo.Opt for seed brokers, TLS, and SASL auth from the
// cluster config. ctx is only used for AWS credential loading.
func buildOpts(ctx context.Context, cluster *config.Cluster) ([]kgo.Opt, error) {
	opts := []kgo.Opt{
		kgo.SeedBrokers(cluster.Brokers...),
		kgo.ClientID("kpanel"),
	}

	// aws_iam always requires TLS; explicit TLS config also requires it.
	awsIAM := cluster.Auth != nil && cluster.Auth.Mechanism == "aws_iam"
	tlsNeeded := awsIAM || (cluster.TLS != nil && cluster.TLS.Enabled)

	if tlsNeeded {
		tlsCfg, err := buildTLSConfig(cluster.TLS)
		if err != nil {
			return nil, err
		}
		if tlsCfg != nil {
			opts = append(opts, kgo.DialTLSConfig(tlsCfg))
		} else {
			opts = append(opts, kgo.DialTLS())
		}
	}

	if cluster.Auth != nil {
		switch cluster.Auth.Mechanism {
		case "sasl_plain":
			cred, err := credentials.Get(cluster.Auth.CredentialRef)
			if err != nil {
				return nil, fmt.Errorf("get credential %q: %w", cluster.Auth.CredentialRef, err)
			}
			opts = append(opts, kgo.SASL(plain.Auth{
				User: cred.Username,
				Pass: cred.Password,
			}.AsMechanism()))

		case "sasl_scram_sha256":
			cred, err := credentials.Get(cluster.Auth.CredentialRef)
			if err != nil {
				return nil, fmt.Errorf("get credential %q: %w", cluster.Auth.CredentialRef, err)
			}
			opts = append(opts, kgo.SASL(scram.Auth{
				User: cred.Username,
				Pass: cred.Password,
			}.AsSha256Mechanism()))

		case "sasl_scram_sha512":
			cred, err := credentials.Get(cluster.Auth.CredentialRef)
			if err != nil {
				return nil, fmt.Errorf("get credential %q: %w", cluster.Auth.CredentialRef, err)
			}
			opts = append(opts, kgo.SASL(scram.Auth{
				User: cred.Username,
				Pass: cred.Password,
			}.AsSha512Mechanism()))

		case "aws_iam":
			awsCfg, ok := cluster.GetAWSConfig()
			if !ok {
				return nil, fmt.Errorf("cluster %q has aws_iam auth but no AWS platform config", cluster.ID)
			}
			loadOpts := []func(*awsconfig.LoadOptions) error{
				awsconfig.WithRegion(awsCfg.Region),
			}
			loadOpts = append(loadOpts, awssession.ProfileOptions(awsCfg.Profile)...)
			cfg, err := awsconfig.LoadDefaultConfig(ctx, loadOpts...)
			if err != nil {
				return nil, fmt.Errorf("load AWS config: %w", err)
			}
			creds := cfg.Credentials
			opts = append(opts, kgo.SASL(kaws.ManagedStreamingIAM(func(ctx context.Context) (kaws.Auth, error) {
				v, err := creds.Retrieve(ctx)
				if err != nil {
					return kaws.Auth{}, err
				}
				return kaws.Auth{
					AccessKey:    v.AccessKeyID,
					SecretKey:    v.SecretAccessKey,
					SessionToken: v.SessionToken,
				}, nil
			})))
			// TLS was already added above via tlsNeeded — do not add again.

		case "none", "":
			// no auth — skip

		default:
			return nil, fmt.Errorf("unknown auth mechanism: %s", cluster.Auth.Mechanism)
		}
	}

	return opts, nil
}

// buildTLSConfig returns the TLS config for a cluster's custom CA and client
// certificate, or nil when neither is set and the system defaults apply.
func buildTLSConfig(t *config.TLSConfig) (*tls.Config, error) {
	if t == nil || (t.CACertPath == "" && t.ClientCertPath == "") {
		return nil, nil
	}
	cfg := &tls.Config{MinVersion: tls.VersionTLS12}

	if t.CACertPath != "" {
		pem, err := os.ReadFile(t.CACertPath)
		if err != nil {
			return nil, fmt.Errorf("read CA cert %q: %w", t.CACertPath, err)
		}
		pool := x509.NewCertPool()
		if !pool.AppendCertsFromPEM(pem) {
			return nil, fmt.Errorf("CA cert %q: no valid PEM blocks found", t.CACertPath)
		}
		cfg.RootCAs = pool
	}

	if t.ClientCertPath != "" {
		certPEM, err := os.ReadFile(t.ClientCertPath)
		if err != nil {
			return nil, fmt.Errorf("read client cert %q: %w", t.ClientCertPath, err)
		}
		keyPEM, err := credentials.GetSecret(t.ClientKeyRef)
		if err != nil {
			return nil, fmt.Errorf("get client key: %w", err)
		}
		pair, err := tls.X509KeyPair(certPEM, []byte(keyPEM))
		if err != nil {
			return nil, fmt.Errorf("load client certificate: %w", err)
		}
		cfg.Certificates = []tls.Certificate{pair}
	}

	return cfg, nil
}

// NewClient creates a franz-go kadm admin client configured for the given cluster.
// The caller is responsible for calling Close() when done.
func NewClient(ctx context.Context, cluster *config.Cluster) (*kadm.Client, error) {
	opts, err := buildOpts(ctx, cluster)
	if err != nil {
		return nil, err
	}
	cl, err := kgo.NewClient(opts...)
	if err != nil {
		return nil, fmt.Errorf("create kafka client: %w", err)
	}
	return kadm.NewClient(cl), nil
}

// NewRawClient creates a franz-go kgo.Client with the same auth config as
// NewClient, plus any additional options (e.g. kgo.ConsumePartitions for
// message fetching). The caller is responsible for calling Close() when done.
func NewRawClient(ctx context.Context, cluster *config.Cluster, extraOpts ...kgo.Opt) (*kgo.Client, error) {
	opts, err := buildOpts(ctx, cluster)
	if err != nil {
		return nil, err
	}
	opts = append(opts, extraOpts...)
	cl, err := kgo.NewClient(opts...)
	if err != nil {
		return nil, fmt.Errorf("create kafka client: %w", err)
	}
	return cl, nil
}

type ProduceMessageInput struct {
	Topic     string
	Key       *string
	Value     string
	Headers   []ProduceHeader
	Partition *int32
}

type ProduceHeader struct {
	Key   string
	Value string
}

type ProduceMessageResult struct {
	Topic     string
	Partition int32
	Offset    int64
	Timestamp time.Time
}

func ProduceMessage(ctx context.Context, cluster *config.Cluster, input ProduceMessageInput) (ProduceMessageResult, error) {
	extraOpts := []kgo.Opt{}
	if input.Partition != nil {
		extraOpts = append(extraOpts, kgo.RecordPartitioner(kgo.ManualPartitioner()))
	}

	cl, err := NewRawClient(ctx, cluster, extraOpts...)
	if err != nil {
		return ProduceMessageResult{}, err
	}
	defer cl.Close()

	record := &kgo.Record{
		Topic: input.Topic,
		Value: []byte(input.Value),
	}
	if input.Key != nil {
		record.Key = []byte(*input.Key)
	}
	if input.Partition != nil {
		record.Partition = *input.Partition
	}
	if len(input.Headers) > 0 {
		record.Headers = make([]kgo.RecordHeader, 0, len(input.Headers))
		for _, header := range input.Headers {
			record.Headers = append(record.Headers, kgo.RecordHeader{
				Key:   header.Key,
				Value: []byte(header.Value),
			})
		}
	}

	produced, err := cl.ProduceSync(ctx, record).First()
	if err != nil {
		return ProduceMessageResult{}, fmt.Errorf("produce message: %w", err)
	}

	return ProduceMessageResult{
		Topic:     produced.Topic,
		Partition: produced.Partition,
		Offset:    produced.Offset,
		Timestamp: produced.Timestamp,
	}, nil
}
