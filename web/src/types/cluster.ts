// Mirrors server/internal/config/config.go types

export type Platform = 'aws' | 'confluent' | 'generic'

export type ClusterColor = 'none' | 'red' | 'orange' | 'amber' | 'green' | 'blue' | 'violet' | 'zinc'

export type AuthMechanism =
  | 'none'
  | 'sasl_plain'
  | 'sasl_scram_sha256'
  | 'sasl_scram_sha512'
  | 'aws_iam'

export interface ClusterAuth {
  mechanism: AuthMechanism
  credentialRef?: string        // keyring key, omitted when no creds stored
  credentialUsername?: string   // resolved at API layer; read-only, never sent back
}

export interface TLSConfig {
  enabled: boolean
  caCertPath?: string
  clientCertPath?: string // PEM client certificate for mutual TLS
  clientKeyRef?: string // keychain key holding the client private key
}

export interface AWSPlatformConfig {
  profile: string
  region: string
  clusterArn?: string
  clusterName?: string
}

export interface ConfluentPlatformConfig {
  environment: string
  clusterId: string
}

export interface Cluster {
  id: string
  name: string
  platform: Platform
  color?: ClusterColor
  brokers: string[]
  auth: ClusterAuth
  tls: TLSConfig
  platformConfig?: { aws?: AWSPlatformConfig; confluent?: ConfluentPlatformConfig }
}

export interface SessionStatus {
  valid: boolean
  profile?: string
  account?: string
  userArn?: string
  error?: string
  recovery?: string
}

export interface AWSContext {
  profile: string
  region: string
  valid: boolean
  account?: string
  userArn?: string
  error?: string
  recovery?: string
}

export interface MSKCluster {
  arn: string
  name: string
  brokers: string[]       // private VPC (port 9098)
  publicBrokers: string[] // public access (port 9198), empty if not enabled
  state: string
  region: string
}

// Request body for PUT /api/connections/:id (same shape, id omitted — locked server-side)
export type UpdateClusterRequest = Omit<AddClusterRequest, 'id'>

// Request body for POST /api/connections
export interface AddClusterRequest {
  id?: string
  name: string
  platform: Platform
  color?: ClusterColor
  brokers: string[]
  auth: {
    mechanism: AuthMechanism
    username?: string
    password?: string
    awsProfile?: string
    awsRegion?: string
    awsClusterName?: string
  }
  tls?: {
    enabled: boolean
    caCert?: string // PEM content — only sent when uploading a new cert; omit to keep existing
    clientCert?: string // PEM; sent together with clientKey; omit both to keep the stored pair
    clientKey?: string // PEM, unencrypted
    removeClientCert?: boolean // drop the stored client certificate and key
  }
}
