import { normalizeClusterColor } from '#/lib/clusterColors'
import type {
  AddClusterRequest,
  AuthMechanism,
  Cluster,
  ClusterColor,
  Platform,
} from '#/types/cluster'

export interface ClusterFormState {
  platform: Platform
  color: ClusterColor
  name: string
  /** Comma- or newline-separated `host:port` list as typed. */
  brokers: string
  mechanism: AuthMechanism
  username: string
  password: string
  awsProfile: string
  awsRegion: string
  awsClusterName: string
  tlsEnabled: boolean
  /** PEM content of a newly chosen CA file. Empty keeps the cert already on file. */
  tlsCaCert: string
  /** PEM client certificate and key for mutual TLS. Both empty keeps the stored pair. */
  tlsClientCert: string
  tlsClientKey: string
  /** Drops the stored client certificate and key on save. */
  tlsRemoveClientCert: boolean
}

export type PatchForm = (patch: Partial<ClusterFormState>) => void

export const AUTH_MECHANISMS: { value: AuthMechanism; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'sasl_plain', label: 'SASL PLAIN' },
  { value: 'sasl_scram_sha256', label: 'SASL SCRAM-SHA-256' },
  { value: 'sasl_scram_sha512', label: 'SASL SCRAM-SHA-512' },
]

export const PLATFORMS: { value: Platform; label: string; description: string }[] = [
  {
    value: 'generic',
    label: 'Generic Kafka',
    description: 'Self-hosted, Redpanda, Aiven, or any Kafka-compatible broker',
  },
  {
    value: 'aws',
    label: 'AWS MSK',
    description: 'IAM auth + CloudWatch metrics + auto-discovery',
  },
  {
    value: 'confluent',
    label: 'Confluent Cloud',
    description: 'Confluent-managed Kafka with API key auth',
  },
]

export const EMPTY_FORM: ClusterFormState = {
  platform: 'generic',
  color: 'none',
  name: '',
  brokers: '',
  mechanism: 'none',
  username: '',
  password: '',
  awsProfile: 'default',
  awsRegion: 'us-east-1',
  awsClusterName: '',
  tlsEnabled: false,
  tlsCaCert: '',
  tlsClientCert: '',
  tlsClientKey: '',
  tlsRemoveClientCert: false,
}

/** Form values for editing `cluster`. Secrets and the CA cert are never pre-filled. */
export function formFromCluster(cluster: Cluster): ClusterFormState {
  const aws = cluster.platform === 'aws' ? cluster.platformConfig?.aws : undefined
  return {
    ...EMPTY_FORM,
    platform: cluster.platform,
    color: normalizeClusterColor(cluster.color),
    name: cluster.name,
    brokers: cluster.brokers.join(', '),
    mechanism: cluster.platform === 'aws' ? 'aws_iam' : (cluster.auth?.mechanism ?? 'none'),
    username: cluster.auth?.credentialUsername ?? '',
    awsProfile: aws?.profile ?? EMPTY_FORM.awsProfile,
    awsRegion: aws?.region ?? EMPTY_FORM.awsRegion,
    awsClusterName: aws?.clusterName ?? '',
    tlsEnabled: cluster.tls?.enabled ?? false,
  }
}

/** True when only one of the client certificate and key is filled in. */
export function clientPairIncomplete(form: ClusterFormState): boolean {
  return form.tlsEnabled && !form.tlsClientCert !== !form.tlsClientKey
}

/** Builds the API request. AWS clusters always use IAM auth; blank optional fields are omitted. */
export function toClusterRequest(form: ClusterFormState): AddClusterRequest {
  const isAWS = form.platform === 'aws'
  return {
    name: form.name,
    platform: form.platform,
    color: form.color === 'none' ? undefined : form.color,
    brokers: form.brokers
      .split(/[,\n]/)
      .map((b) => b.trim())
      .filter(Boolean),
    auth: {
      mechanism: isAWS ? 'aws_iam' : form.mechanism,
      username: form.username || undefined,
      password: form.password || undefined,
      awsProfile: isAWS ? form.awsProfile : undefined,
      awsRegion: isAWS ? form.awsRegion : undefined,
      awsClusterName: isAWS ? form.awsClusterName || undefined : undefined,
    },
    tls: form.tlsEnabled
      ? {
          enabled: true,
          caCert: form.tlsCaCert || undefined,
          clientCert: form.tlsClientCert || undefined,
          clientKey: form.tlsClientKey || undefined,
          removeClientCert: form.tlsRemoveClientCert || undefined,
        }
      : { enabled: false },
  }
}
