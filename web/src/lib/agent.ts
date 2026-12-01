import { createAgent, registerTools } from '@ui-sdk/react/agent'

let initialized = false

export function initAgentBridge() {
  if (initialized || typeof window === 'undefined') return null
  initialized = true

  const agent = createAgent({
    allow: (step) => {
      if (!step.confirm) return true
      return window.confirm(step.confirm)
    },
  })

  registerTools(agent, { allow: () => true })
  return agent
}
