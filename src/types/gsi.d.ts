// Tipe minimal untuk Google Identity Services
export {}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string
            callback: (resp: { credential?: string }) => void
            auto_select?: boolean
          }) => void
          renderButton: (
            parent: HTMLElement,
            options: Record<string, string | number>
          ) => void
          prompt: () => void
        }
      }
    }
  }
}
