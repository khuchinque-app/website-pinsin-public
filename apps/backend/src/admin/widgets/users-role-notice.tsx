import { defineWidgetConfig } from "@medusajs/admin-sdk"
import { Button, Container, Text } from "@medusajs/ui"

/**
 * Notice on the core Users screen. Medusa's Users page cannot be edited, so the
 * PINSIN role layer lives on our own Settings screen; this points staff there so
 * the two do not look disconnected.
 */
const UsersRoleNotice = () => (
  <Container className="mb-4 flex flex-wrap items-center justify-between gap-3 py-3">
    <div>
      <Text size="small" weight="plus">
        Peran & anggota PINSIN dikelola terpisah
      </Text>
      <Text size="xsmall" className="text-ui-fg-subtle">
        Tambah anggota, pilih peran (superadmin, admin, editor konten, staf
        pesanan, viewer), dan kelola grup pelanggan di halaman Tim & Hak Akses.
      </Text>
    </div>
    <Button size="small" variant="secondary" onClick={() => window.location.assign("/app/settings/anggota")}>
      Buka Tim & Hak Akses
    </Button>
  </Container>
)

export const config = defineWidgetConfig({
  zone: "user.list.before",
})

export default UsersRoleNotice
