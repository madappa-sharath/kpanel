---
title: "ACLs"
seoTitle: "Manage Kafka ACLs in kpanel"
description: "List, filter, create and delete Kafka ACL bindings in kpanel, with producer and consumer presets. AWS MSK IAM connections get the matching IAM policy actions."
---

The **ACLs** page lists the cluster's ACL bindings with their principal, permission, operation, resource type, resource and host. Prefixed bindings carry a **prefix** badge.

You can search by principal or resource name, and filter by principal, resource type, and allow or deny.

## ACLs for a topic or group

Topic and consumer group pages have an **ACLs** button. It opens the ACLs page filtered to the bindings that apply to that topic or group: an exact name match, the `*` wildcard, and prefixed bindings the name starts with. Click **Clear** to show every binding.

The button appears only when the cluster lists ACLs for your connection.

## Create ACLs

Creating ACLs needs [write mode](/docs/write-mode/). Click **Create ACLs** on the ACLs page. Every tab takes a **Principal** and a **Host**. A bare name such as `alice` becomes `User:alice`. The host defaults to `*`.

- **Producer**: a topic name or prefix, and an optional transactional ID. kpanel adds Write on the topic, and Write on the transactional ID when you give one. Write includes Describe and idempotent produce.
- **Consumer**: a topic and a consumer group, by name or prefix. kpanel adds Read on both. Read includes Describe.
- **Custom**: one binding with any resource type, resource name, match, operation and permission. The operation list shows only the operations that apply to the chosen resource type. Cluster bindings always use the name `kafka-cluster`.

A `*` resource name with an exact match covers every resource of that type. A Deny binding overrides any Allow.

## Delete an ACL

Deleting needs [write mode](/docs/write-mode/). Click the delete icon on a row and confirm. kpanel deletes only that exact binding.

## Access to ACLs

The connection's principal needs Describe on the cluster to list ACLs, and Alter on the cluster to create or delete them. Super users have both.

The page shows a notice instead of the list when:

| Notice | Cause |
|---|---|
| No authorizer configured | The brokers do not enforce ACLs. Set `authorizer.class.name` on the brokers: `StandardAuthorizer` for KRaft, `AclAuthorizer` for ZooKeeper. |
| Not allowed to view ACLs | The connection's principal lacks Describe on the cluster. Connect as a super user, or grant the operation. |
| No ACLs | The cluster has an authorizer and no bindings. Only super users can access resources until you add bindings. |

## AWS MSK with IAM

MSK authorizes IAM clients with IAM policies and does not check Kafka ACLs for them. For a connection that uses AWS IAM auth, the ACLs page shows the IAM actions for a producer, a transactional producer and a consumer instead of a binding list. The resource ARNs use the connection's region and cluster name. See [IAM permissions](/docs/aws-msk/#iam-permissions).

Kafka ACLs on MSK apply to clients that use SASL/SCRAM. To manage them, add a SCRAM connection to the cluster as a principal with Describe and Alter on the cluster. MSK allows access to resources that have no ACLs unless the cluster configuration sets `allow.everyone.if.no.acl.found=false`.
