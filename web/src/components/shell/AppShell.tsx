import { Outlet } from '@tanstack/react-router'
import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { UpdateBanner } from './UpdateBanner'
import { Toaster } from '#/components/sdk/Toaster'

export function AppShell() {
  return (
    <div className="relative grid h-screen grid-cols-[var(--sidebar-w)_minmax(0,1fr)] grid-rows-[var(--header-h)_1fr] overflow-hidden bg-background text-foreground">
      {/* Sidebar spans both rows */}
      <div className="row-span-full min-w-0">
        <Sidebar />
      </div>

      {/* Header */}
      <Header />

      {/* Main content — relative traps absolute .sr-only nodes inside the scroll container */}
      <main className="relative min-h-0 min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain bg-background flex flex-col">
        <UpdateBanner />
        <Outlet />
      </main>
      <Toaster />
    </div>
  )
}
