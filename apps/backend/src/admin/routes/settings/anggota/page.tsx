import { useState } from "react"
import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Badge, Button, Input, Text, toast, usePrompt } from "@medusajs/ui"
import { LockClosedSolid } from "../../../components/icons"
import {
  ErrorNote,
  Loader,
  PageShell,
  Section,
  useApiData,
} from "../../../components/ui"
import { apiDelete, apiPost, errorMessage } from "../../../lib/api"

/**
 * Anggota & Peran.
 *
 * Medusa does not allow editing its built-in Users page, and the installed
 * admin version exposes no injection zone on /app/settings/users, so this is a
 * real settings screen instead of a widget. It is reachable from the Settings
 * sidebar and from a notice on the core Users page (see docs/ROLES.md).
 *
 * Everything here is enforced server-side by src/api/middlewares.ts; this page
 * only reflects the matrix in src/lib/permissions.ts.
 */

type Role = "superadmin" | "admin" | "editor_konten" | "staf_pesanan" | "viewer"

type StaffUser = {
  id: string
  email: string
  first_name: string | null
  last_name: string | null
  role: Role
  disabled: boolean
}

const ROLE_LABELS: Record<Role, string> = {
  superadmin: "Superadmin",
  admin: "Admin",
  editor_konten: "Editor Konten",
  staf_pesanan: "Staf Pesanan",
  viewer: "Pengamat",
}

const ROLE_HINTS: Record<Role, string> = {
  superadmin: "Semua akses, termasuk anggota, toko, dan audit.",
  admin: "Operasional harian: konten, produk, pesanan. Tidak bisa mengubah pengaturan.",
  editor_konten: "Banner, halaman, media, tema, menu. Tidak bisa pesanan/pengaturan.",
  staf_pesanan: "Pesanan, pengiriman, pelanggan. Tidak bisa konten/pengaturan.",
  viewer: "Hanya melihat konten, produk, dan pesanan.",
}

const MATRIX: { area: string; roles: Record<Role, string> }[] = [
  {
    area: "Konten (banner, halaman, media, tema, menu)",
    roles: {
      superadmin: "Ubah",
      admin: "Ubah",
      editor_konten: "Ubah",
      staf_pesanan: "-",
      viewer: "Lihat",
    },
  },
  {
    area: "Produk & katalog",
    roles: {
      superadmin: "Ubah",
      admin: "Ubah",
      editor_konten: "Lihat",
      staf_pesanan: "Lihat",
      viewer: "Lihat",
    },
  },
  {
    area: "Pesanan & pelanggan",
    roles: {
      superadmin: "Ubah",
      admin: "Ubah",
      editor_konten: "-",
      staf_pesanan: "Ubah",
      viewer: "Lihat",
    },
  },
  {
    area: "Pengaturan toko & anggota",
    roles: {
      superadmin: "Ubah",
      admin: "Lihat",
      editor_konten: "-",
      staf_pesanan: "-",
      viewer: "-",
    },
  },
  {
    area: "Riwayat perubahan (audit)",
    roles: {
      superadmin: "Ubah",
      admin: "Lihat",
      editor_konten: "-",
      staf_pesanan: "-",
      viewer: "-",
    },
  },
]

const ROLES: Role[] = ["superadmin", "admin", "editor_konten", "staf_pesanan", "viewer"]

const AnggotaPage = () => {
  const { data, loading, error, refresh } = useApiData<{ users: StaffUser[] }>(
    "/admin/rbac/users"
  )
  const groups = useApiData<{
    groups: { id: string | null; name: string }[]
    customers: { id: string; email: string; first_name: string | null }[]
  }>("/admin/rbac/customers")
  const prompt = usePrompt()

  const [form, setForm] = useState({
    email: "",
    first_name: "",
    role: "admin" as Role,
    password: "",
  })
  const [busy, setBusy] = useState(false)
  const [passwordFor, setPasswordFor] = useState<string | null>(null)
  const [newPassword, setNewPassword] = useState("")
  const [customerForm, setCustomerForm] = useState({
    email: "",
    first_name: "",
    group: "Retail",
    password: "",
  })

  const users = data?.users || []

  const createStaff = async () => {
    setBusy(true)
    try {
      await apiPost("/admin/rbac/users", form)
      toast.success("Anggota dibuat. Berikan password yang Anda isi kepada anggota tersebut.")
      setForm({ email: "", first_name: "", role: "admin", password: "" })
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const changeRole = async (user: StaffUser, role: Role) => {
    try {
      await apiPost(`/admin/rbac/users/${user.id}/role`, { role })
      toast.success(`Peran ${user.email} diubah menjadi ${ROLE_LABELS[role]}.`)
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    }
  }

  const setStatus = async (user: StaffUser) => {
    const disabled = !user.disabled
    const confirmed = await prompt({
      title: disabled ? "Nonaktifkan anggota?" : "Aktifkan kembali?",
      description: disabled
        ? "Login email/password anggota ini dihapus. Data dan riwayatnya tetap ada."
        : "Untuk mengaktifkan kembali, isi password baru di kolom yang muncul.",
      confirmText: disabled ? "Nonaktifkan" : "Lanjut",
      cancelText: "Batal",
    })
    if (!confirmed) return
    if (!disabled && newPassword.length < 12) {
      setPasswordFor(user.id)
      toast.info("Isi password baru (minimal 12 karakter) lalu klik Aktifkan.")
      return
    }
    try {
      await apiPost(`/admin/rbac/users/${user.id}/status`, {
        disabled,
        password: disabled ? undefined : newPassword,
      })
      toast.success(disabled ? "Anggota dinonaktifkan." : "Anggota diaktifkan kembali.")
      setNewPassword("")
      setPasswordFor(null)
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    }
  }

  const resetPassword = async (user: StaffUser) => {
    try {
      await apiPost(`/admin/rbac/users/${user.id}/password`, { password: newPassword })
      toast.success("Password baru disimpan. Sampaikan langsung kepada anggota tersebut.")
      setPasswordFor(null)
      setNewPassword("")
    } catch (failure) {
      toast.error(errorMessage(failure))
    }
  }

  const removeUser = async (user: StaffUser) => {
    const confirmed = await prompt({
      title: "Hapus anggota?",
      description: `Akun ${user.email} dan loginnya dihapus permanen. Riwayat audit tetap disimpan.`,
      confirmText: "Hapus",
      cancelText: "Batal",
    })
    if (!confirmed) return
    try {
      await apiDelete(`/admin/rbac/users/${user.id}`)
      toast.success("Anggota dihapus.")
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    }
  }

  const createCustomer = async () => {
    setBusy(true)
    try {
      await apiPost("/admin/rbac/customers", customerForm)
      toast.success("Pelanggan dibuat.")
      setCustomerForm({ email: "", first_name: "", group: "Retail", password: "" })
      groups.refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <PageShell
      title="Tim & Hak Akses"
      description="Tambah staf, atur peran, dan kelola pelanggan. Semua akses diperiksa di server."
    >
      {error ? <ErrorNote message={error} /> : null}
      {loading ? <Loader /> : null}

      <Section title="Tambah anggota" description="Password minimal 12 karakter.">
        <div className="grid gap-3 md:grid-cols-4">
          <Input
            placeholder="email@toko.com"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
          <Input
            placeholder="Nama"
            value={form.first_name}
            onChange={(e) => setForm({ ...form, first_name: e.target.value })}
          />
          <select
            className="h-8 rounded-md border border-ui-border-base bg-ui-bg-field px-2 text-sm"
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value as Role })}
            aria-label="Peran anggota baru"
          >
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>
          <Input
            type="password"
            placeholder="Password (min 12)"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
        </div>
        <Text size="xsmall" className="text-ui-fg-subtle">
          {ROLE_HINTS[form.role]}
        </Text>
        <div>
          <Button size="small" isLoading={busy} onClick={createStaff}>
            Tambah anggota
          </Button>
        </div>
      </Section>

      <Section title="Anggota" description={`${users.length} akun`}>
        <div className="flex flex-col divide-y rounded-lg border border-ui-border-base">
          {users.map((user) => (
            <div key={user.id} className="flex flex-wrap items-center gap-3 p-3">
              <div className="min-w-[180px] flex-1">
                <Text size="small" weight="plus">
                  {[user.first_name, user.last_name].filter(Boolean).join(" ") || user.email}
                </Text>
                <Text size="xsmall" className="text-ui-fg-subtle">
                  {user.email}
                </Text>
              </div>
              <Badge size="2xsmall" color={user.disabled ? "orange" : "green"}>
                {user.disabled ? "Nonaktif" : "Aktif"}
              </Badge>
              <select
                className="h-8 rounded-md border border-ui-border-base bg-ui-bg-field px-2 text-sm"
                value={user.role}
                onChange={(e) => changeRole(user, e.target.value as Role)}
                aria-label={`Peran ${user.email}`}
              >
                {ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
              {passwordFor === user.id ? (
                <Input
                  type="password"
                  placeholder="Password baru (min 12)"
                  value={newPassword}
                  className="max-w-[220px]"
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              ) : null}
              <Button
                size="small"
                variant="secondary"
                onClick={() =>
                  passwordFor === user.id ? resetPassword(user) : setPasswordFor(user.id)
                }
              >
                {passwordFor === user.id ? "Simpan password" : "Password"}
              </Button>
              <Button size="small" variant="secondary" onClick={() => setStatus(user)}>
                {user.disabled ? "Aktifkan" : "Nonaktifkan"}
              </Button>
              <Button size="small" variant="transparent" onClick={() => removeUser(user)}>
                Hapus
              </Button>
            </div>
          ))}
        </div>
      </Section>

      <Section
        title="Pelanggan (grup)"
        description="Pelanggan toko bukan akun admin. Grup dipakai untuk harga retail/reseller/grosir."
      >
        <div className="flex flex-wrap gap-2">
          {(groups.data?.groups || []).map((group) => (
            <Badge key={group.name} size="2xsmall" color={group.id ? "blue" : "grey"}>
              {group.name}: {group.id ? "ada" : "belum ada"}
            </Badge>
          ))}
        </div>
        <div className="grid gap-3 md:grid-cols-4">
          <Input
            placeholder="email pelanggan"
            value={customerForm.email}
            onChange={(e) => setCustomerForm({ ...customerForm, email: e.target.value })}
          />
          <Input
            placeholder="Nama"
            value={customerForm.first_name}
            onChange={(e) => setCustomerForm({ ...customerForm, first_name: e.target.value })}
          />
          <select
            className="h-8 rounded-md border border-ui-border-base bg-ui-bg-field px-2 text-sm"
            value={customerForm.group}
            onChange={(e) => setCustomerForm({ ...customerForm, group: e.target.value })}
            aria-label="Grup pelanggan"
          >
            {["Retail", "Reseller", "Grosir"].map((group) => (
              <option key={group} value={group}>
                {group}
              </option>
            ))}
          </select>
          <Input
            type="password"
            placeholder="Password (min 12)"
            value={customerForm.password}
            onChange={(e) => setCustomerForm({ ...customerForm, password: e.target.value })}
          />
        </div>
        <div>
          <Button size="small" isLoading={busy} onClick={createCustomer}>
            Tambah pelanggan
          </Button>
        </div>
      </Section>

      <Section title="Matriks peran" description="Hanya baca. Sumber tunggal: src/lib/permissions.ts">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left">
                <th className="py-2 pr-4 font-medium">Bagian</th>
                {ROLES.map((role) => (
                  <th key={role} className="py-2 pr-4 font-medium">
                    {ROLE_LABELS[role]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MATRIX.map((row) => (
                <tr key={row.area} className="border-t border-ui-border-base">
                  <td className="py-2 pr-4">{row.area}</td>
                  {ROLES.map((role) => (
                    <td key={role} className="py-2 pr-4 text-ui-fg-subtle">
                      {row.roles[role]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </PageShell>
  )
}

export const config = defineRouteConfig({
  label: "Tim & Hak Akses",
  icon: LockClosedSolid,
})

export default AnggotaPage
