import { ShieldOff } from 'lucide-react'
import { EmptyState } from '#/components/shared/EmptyState'
import { ErrorBanner } from '#/components/ui/error-banner'
import { ApiError } from '#/lib/api'

const KNOWN_ERRORS: Record<string, { title: string; description: string }> = {
  security_disabled: {
    title: 'No authorizer configured',
    description:
      'This cluster does not enforce ACLs. Set authorizer.class.name on the brokers (StandardAuthorizer for KRaft, AclAuthorizer for ZooKeeper) to manage ACLs.',
  },
  unauthorized: {
    title: 'Not allowed to view ACLs',
    description:
      "This connection's principal needs Describe on the cluster to list ACLs, and Alter to create or delete them. Connect as a super user or grant those operations.",
  },
}

/** Explains the API's known ACL error codes; anything else is shown as-is. */
export function AclErrorState({ error }: { error: Error }) {
  const known = error instanceof ApiError && error.code ? KNOWN_ERRORS[error.code] : undefined

  if (!known) return <ErrorBanner>{error.message}</ErrorBanner>

  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <EmptyState icon={<ShieldOff size={32} />} title={known.title} description={known.description} />
    </div>
  )
}
