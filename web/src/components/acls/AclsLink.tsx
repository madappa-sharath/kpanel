import { Link } from '@tanstack/react-router'
import { ShieldCheck } from 'lucide-react'
import { useAcls } from '../../hooks/useAcls'
import { useClusters } from '../../hooks/useCluster'
import { sdkButtonClass } from '#/components/sdk/styles'

interface AclsLinkProps {
  clusterId: string
  /** Resource filter for the ACLs page, e.g. "topic:orders". */
  resource: string
  className?: string
}

/** Shown only after a successful ACL list request. */
export function AclsLink({ clusterId, resource, className }: AclsLinkProps) {
  const { data: clusters } = useClusters()
  const cluster = clusters?.find((c) => c.id === clusterId)
  const eligible = !!cluster && cluster.auth?.mechanism !== 'aws_iam'
  const { isSuccess } = useAcls(clusterId, eligible)
  if (!eligible || !isSuccess) return null

  return (
    <Link
      to="/clusters/$clusterId/acls"
      params={{ clusterId }}
      search={{ resource }}
      className={sdkButtonClass('outline', 'xs', className)}
    >
      <ShieldCheck className="size-3.5" aria-hidden="true" />
      ACLs
    </Link>
  )
}
