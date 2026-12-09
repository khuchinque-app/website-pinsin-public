/**
 * The production build lives in .medusa/server, but uploaded media must survive
 * rebuilds. The real folder is apps/backend/static; this script re-creates the
 * <build>/static symlink after every `medusa build` so uploaded files (and the
 * product photos shipped with the repo) keep being served at /static/... .
 *
 * Runs automatically as part of `pnpm build` / `medusa build` (see package.json).
 */
const fs = require("node:fs")
const path = require("node:path")

const buildDir = path.join(__dirname, ".medusa", "server")
const target = path.join(__dirname, "static")
const link = path.join(buildDir, "static")

if (!fs.existsSync(buildDir)) {
  console.log("[link-static] build folder missing, nothing to do")
  process.exit(0)
}

fs.mkdirSync(target, { recursive: true })

let stat = null
try {
  stat = fs.lstatSync(link)
} catch {
  stat = null
}

if (stat && stat.isSymbolicLink()) {
  const current = fs.readlinkSync(link)
  if (path.resolve(buildDir, current) === path.resolve(target)) {
    console.log("[link-static] symlink already correct")
    process.exit(0)
  }
  fs.unlinkSync(link)
} else if (stat && stat.isDirectory()) {
  // A previous build copied files here instead of linking: move them into the
  // persistent folder once, then replace the directory with the symlink.
  for (const entry of fs.readdirSync(link)) {
    const from = path.join(link, entry)
    const to = path.join(target, entry)
    if (!fs.existsSync(to)) fs.renameSync(from, to)
  }
  fs.rmSync(link, { recursive: true, force: true })
}

fs.symlinkSync(path.relative(buildDir, target), link)
console.log("[link-static] linked", link, "->", target)
