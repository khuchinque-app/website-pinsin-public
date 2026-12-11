/**
 * PINSIN admin assistant bubble.
 *
 * Injected into the admin dashboard by the Vite plugin in medusa-config.ts, so
 * it appears on every page, including core Medusa screens. Vanilla JS, no
 * dependencies, one instance per page.
 *
 * It only talks to these same-origin routes:
 *   POST   /admin/assistant/chat          - one message (+ optional image id)
 *   POST   /admin/assistant/action        - apply an approved change
 *   GET    /admin/assistant/status        - Hermes online dot
 *   GET    /admin/assistant/history       - recent conversation for this user
 *   DELETE /admin/assistant/history       - clear the conversation
 *   POST   /admin/assistant/media         - store an attached screenshot
 *   GET    /admin/assistant/media/:id     - thumbnail in the history
 *
 * The backend decides which screen to open; this file just renders and
 * navigates. Uploaded images live outside the public static folder.
 */
(function () {
  "use strict"

  if (window.__pinsinAssistantLoaded) return
  window.__pinsinAssistantLoaded = true

  var API = "/admin/assistant/chat"
  var ACTION_API = "/admin/assistant/action"
  var STATUS_API = "/admin/assistant/status"
  var HISTORY_API = "/admin/assistant/history"
  var MEDIA_API = "/admin/assistant/media"
  var MAX = 500
  var MAX_FILE = 12 * 1024 * 1024
  var state = {
    open: false,
    busy: false,
    ready: false,
    online: null,
    messages: [],
    historyLoaded: false,
    file: null,
    previewUrl: null,
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag)
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        if (key === "text") node.textContent = attrs[key]
        else if (key === "className") node.className = attrs[key]
        else node.setAttribute(key, attrs[key])
      })
    }
    ;(children || []).forEach(function (child) {
      if (child) node.appendChild(child)
    })
    return node
  }

  var styles = el("style", {
    text: [
      "#pinsin-assistant{position:fixed;right:20px;bottom:20px;z-index:9999;font-family:Inter,system-ui,-apple-system,sans-serif}",
      "#pinsin-assistant *{box-sizing:border-box}",
      "#pinsin-assistant-button{width:56px;height:56px;border-radius:50%;border:none;cursor:pointer;background:#7c3aed;color:#fff;font-size:24px;box-shadow:0 8px 24px rgba(0,0,0,.25);display:flex;align-items:center;justify-content:center}",
      "#pinsin-assistant-button:focus-visible{outline:3px solid #c4b5fd;outline-offset:2px}",
      "#pinsin-assistant-panel{position:absolute;right:0;bottom:70px;width:360px;max-width:calc(100vw - 32px);height:520px;max-height:calc(100vh - 120px);background:#fff;color:#111827;border-radius:14px;box-shadow:0 16px 48px rgba(0,0,0,.28);display:none;flex-direction:column;overflow:hidden}",
      "#pinsin-assistant-panel.open{display:flex}",
      "#pinsin-assistant-head{padding:12px 14px;background:#7c3aed;color:#fff;font-weight:600;font-size:14px;display:flex;justify-content:space-between;align-items:center;gap:8px}",
      "#pinsin-assistant-status{display:flex;align-items:center;gap:6px;font-weight:500;font-size:11px;opacity:.95}",
      "#pinsin-assistant-dot{width:8px;height:8px;border-radius:50%;background:#9ca3af;box-shadow:0 0 0 3px rgba(255,255,255,.25)}",
      "#pinsin-assistant-dot.online{background:#22c55e}",
      "#pinsin-assistant-dot.offline{background:#f59e0b}",
      ".pinsin-confirm{align-self:flex-start;max-width:92%;background:#fff;border:1px solid #ddd6fe;border-radius:12px;padding:10px;font-size:13px}",
      ".pinsin-confirm-title{font-weight:600;color:#5b21b6;margin-bottom:4px;font-size:12px}",
      ".pinsin-confirm-actions{display:flex;gap:8px;margin-top:9px}",
      ".pinsin-confirm-actions button{border-radius:8px;padding:6px 12px;font-size:12px;cursor:pointer;border:1px solid transparent}",
      ".pinsin-accept{background:#16a34a;color:#fff}",
      ".pinsin-decline{background:#fff;color:#4b5563;border-color:#d1d5db}",
      "#pinsin-assistant-head-actions{display:flex;align-items:center;gap:2px;margin-left:auto}",
      "#pinsin-assistant-clear,#pinsin-assistant-close{background:transparent;border:none;color:#fff;cursor:pointer;line-height:1;padding:3px 5px;border-radius:6px}",
      "#pinsin-assistant-clear{font-size:12px;opacity:.9}",
      "#pinsin-assistant-clear:hover,#pinsin-assistant-close:hover{background:rgba(255,255,255,.18)}",
      "#pinsin-assistant-close{font-size:18px}",
      "#pinsin-assistant-log{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px;background:#f9fafb}",
      ".pinsin-msg{max-width:85%;padding:8px 11px;border-radius:12px;font-size:13px;line-height:1.45;white-space:pre-wrap;word-break:break-word}",
      ".pinsin-msg.user{align-self:flex-end;background:#7c3aed;color:#fff;border-bottom-right-radius:4px}",
      ".pinsin-msg.bot{align-self:flex-start;background:#fff;border:1px solid #e5e7eb;border-bottom-left-radius:4px}",
      ".pinsin-msg.note{align-self:center;background:#fef3c7;color:#92400e;font-size:12px;text-align:center}",
      ".pinsin-msg img{display:block;max-width:100%;max-height:160px;border-radius:8px;margin-bottom:6px;cursor:zoom-in;background:#fff}",
      "#pinsin-assistant-attach-preview{display:none;align-items:center;gap:8px;padding:8px 10px;border-top:1px solid #e5e7eb;background:#faf5ff;font-size:12px;color:#4b5563}",
      "#pinsin-assistant-attach-preview.show{display:flex}",
      "#pinsin-assistant-attach-preview img{width:38px;height:38px;object-fit:cover;border-radius:6px;border:1px solid #ddd6fe}",
      "#pinsin-assistant-attach-name{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      "#pinsin-assistant-attach-remove{border:none;background:transparent;color:#6b7280;cursor:pointer;font-size:15px;line-height:1;padding:2px 4px}",
      "#pinsin-assistant-form{display:flex;gap:6px;padding:10px;border-top:1px solid #e5e7eb;background:#fff;align-items:flex-end}",
      "#pinsin-assistant-attach{border:none;background:transparent;color:#6b7280;cursor:pointer;font-size:17px;padding:8px 4px;line-height:1;border-radius:8px}",
      "#pinsin-assistant-attach:hover{background:#f3f4f6;color:#7c3aed}",
      "#pinsin-assistant-input{flex:1;border:1px solid #d1d5db;border-radius:10px;padding:9px 11px;font-size:13px;resize:none;height:40px;font-family:inherit}",
      "#pinsin-assistant-input:focus{outline:2px solid #c4b5fd;border-color:#7c3aed}",
      "#pinsin-assistant-send{border:none;border-radius:10px;background:#7c3aed;color:#fff;padding:0 14px;height:40px;font-size:13px;cursor:pointer}",
      "#pinsin-assistant-send:disabled{opacity:.5;cursor:default}",
      "@media (max-width:480px){#pinsin-assistant{right:12px;bottom:12px}#pinsin-assistant-panel{width:calc(100vw - 24px);height:70vh}}",
    ].join("\n"),
  })
  document.head.appendChild(styles)

  var log = el("div", { id: "pinsin-assistant-log", role: "log", "aria-live": "polite" })
  var input = el("textarea", {
    id: "pinsin-assistant-input",
    rows: "1",
    maxlength: String(MAX),
    placeholder: "Tanya apa saja, atau lampirkan screenshot…",
    "aria-label": "Pesan untuk asisten",
  })
  var fileInput = el("input", {
    id: "pinsin-assistant-file",
    type: "file",
    accept: "image/png,image/jpeg,image/webp,image/gif",
    style: "display:none",
  })
  var attach = el("button", {
    id: "pinsin-assistant-attach",
    type: "button",
    title: "Lampirkan gambar atau screenshot (maks 12 MB)",
    "aria-label": "Lampirkan gambar",
    text: "📎",
  })
  var send = el("button", { id: "pinsin-assistant-send", type: "submit", text: "Kirim" })
  var form = el("form", { id: "pinsin-assistant-form" }, [fileInput, attach, input, send])

  var attachPreview = el("div", { id: "pinsin-assistant-attach-preview" })
  var attachImage = el("img", { alt: "" })
  var attachName = el("span", { id: "pinsin-assistant-attach-name" })
  var attachRemove = el("button", {
    id: "pinsin-assistant-attach-remove",
    type: "button",
    "aria-label": "Hapus lampiran",
    text: "×",
  })
  attachPreview.appendChild(attachImage)
  attachPreview.appendChild(attachName)
  attachPreview.appendChild(attachRemove)

  var close = el("button", {
    id: "pinsin-assistant-close",
    type: "button",
    "aria-label": "Tutup asisten",
    text: "×",
  })
  var clear = el("button", {
    id: "pinsin-assistant-clear",
    type: "button",
    title: "Hapus riwayat percakapan",
    "aria-label": "Hapus riwayat percakapan",
    text: "Hapus",
  })
  var dot = el("span", { id: "pinsin-assistant-dot" })
  var statusLabel = el("span", { text: "Memeriksa…" })
  var status = el("div", { id: "pinsin-assistant-status", title: "Status Hermes" }, [
    dot,
    statusLabel,
  ])
  var panel = el("div", {
    id: "pinsin-assistant-panel",
    role: "dialog",
    "aria-label": "Asisten admin PINSIN",
    "aria-modal": "false",
  }, [
    el("div", { id: "pinsin-assistant-head" }, [
      el("span", { text: "Asisten PINSIN" }),
      el("div", { id: "pinsin-assistant-head-actions" }, [status, clear, close]),
    ]),
    log,
    attachPreview,
    form,
  ])

  function setStatus(online) {
    state.online = online
    dot.className = online ? "online" : "offline"
    statusLabel.textContent = online ? "Online" : "Mode cepat"
    status.title = online
      ? "Hermes online: pertanyaan bebas, gambar, dan usulan perubahan aktif"
      : "Hermes tidak merespons: navigasi tetap jalan lewat mode cepat"
  }

  function refreshStatus() {
    fetch(STATUS_API, { credentials: "same-origin" })
      .then(function (response) {
        return response.ok ? response.json() : { online: false }
      })
      .then(function (data) {
        setStatus(data.online === true)
      })
      .catch(function () {
        setStatus(false)
      })
  }

  var button = el("button", {
    id: "pinsin-assistant-button",
    type: "button",
    "aria-label": "Buka asisten admin",
    "aria-expanded": "false",
    text: "💬",
  })

  var root = el("div", { id: "pinsin-assistant" }, [panel, button])
  root.style.display = "none"

  var GREETING =
    "Halo! Saya bisa membuka layar admin dan membaca screenshot yang Anda lampirkan (klik 📎). Contoh: \"buka media\" atau tempel tautan toko."

  function scrollDown() {
    log.scrollTop = log.scrollHeight
  }

  /** mediaId is shown as a thumbnail; localUrl is the just-picked file. */
  function addMessage(kind, text, mediaId, localUrl) {
    var node = el("div", { className: "pinsin-msg " + kind })
    if (mediaId || localUrl) {
      var thumb = el("img", { alt: "Lampiran gambar", src: localUrl || MEDIA_API + "/" + mediaId })
      thumb.addEventListener("click", function () {
        window.open(thumb.src, "_blank", "noopener")
      })
      thumb.addEventListener("error", function () {
        thumb.remove()
      })
      node.appendChild(thumb)
    }
    if (text) {
      node.appendChild(document.createTextNode(text))
    }
    log.appendChild(node)
    scrollDown()
    state.messages.push({ kind: kind, text: text || "", media: mediaId || null })
    return node
  }

  function setOpen(open) {
    state.open = open
    panel.classList.toggle("open", open)
    button.setAttribute("aria-expanded", open ? "true" : "false")
    if (open) {
      refreshStatus()
      if (!state.historyLoaded) {
        state.historyLoaded = true
        loadHistory()
      }
      input.focus()
    }
  }

  /**
   * Renders the stored conversation once per page load. Images are fetched
   * through the authenticated media route; a file deleted by hand simply
   * disappears from the bubble.
   */
  function loadHistory() {
    fetch(HISTORY_API, { credentials: "same-origin" })
      .then(function (response) {
        return response.ok ? response.json() : { turns: [] }
      })
      .then(function (data) {
        var turns = Array.isArray(data.turns) ? data.turns : []
        if (!turns.length) {
          if (!state.messages.length) {
            addMessage("bot", GREETING)
          }
          return
        }
        turns.forEach(function (turn) {
          addMessage(
            turn.role === "assistant" ? "bot" : "user",
            typeof turn.text === "string" ? turn.text : "",
            typeof turn.media === "string" ? turn.media : null
          )
        })
        addMessage("note", "Riwayat percakapan sebelumnya.")
      })
      .catch(function () {
        if (!state.messages.length) {
          addMessage("bot", GREETING)
        }
      })
  }

  function resetLog() {
    log.textContent = ""
    state.messages = []
  }

  clear.addEventListener("click", function () {
    if (!window.confirm("Hapus riwayat percakapan asisten? Tindakan ini tidak bisa dibatalkan.")) {
      return
    }
    clear.disabled = true
    fetch(HISTORY_API, { method: "DELETE", credentials: "same-origin" })
      .then(function (response) {
        if (!response.ok) throw new Error("Gagal menghapus riwayat.")
        resetLog()
        addMessage("note", "Riwayat percakapan dihapus.")
        addMessage("bot", GREETING)
      })
      .catch(function (error) {
        addMessage("note", error.message || "Gagal menghapus riwayat.")
      })
      .finally(function () {
        clear.disabled = false
      })
  })

  button.addEventListener("click", function () {
    setOpen(!state.open)
  })
  close.addEventListener("click", function () {
    setOpen(false)
    button.focus()
  })
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && state.open) {
      setOpen(false)
      button.focus()
    }
  })

  /* ----------------------------- attachments ----------------------------- */

  function setPendingFile(file) {
    clearPendingFile()
    state.file = file
    state.previewUrl = URL.createObjectURL(file)
    attachImage.src = state.previewUrl
    attachName.textContent = file.name || "gambar"
    attachPreview.classList.add("show")
    input.focus()
  }

  function clearPendingFile() {
    state.file = null
    if (state.previewUrl) {
      URL.revokeObjectURL(state.previewUrl)
    }
    state.previewUrl = null
    attachImage.removeAttribute("src")
    attachName.textContent = ""
    attachPreview.classList.remove("show")
  }

  attach.addEventListener("click", function () {
    fileInput.click()
  })

  fileInput.addEventListener("change", function () {
    var file = fileInput.files && fileInput.files[0]
    fileInput.value = ""
    if (!file) return
    if (!/^image\//.test(file.type)) {
      addMessage("note", "Hanya berkas gambar yang bisa dilampirkan.")
      return
    }
    if (file.size > MAX_FILE) {
      addMessage("note", "Ukuran gambar maksimal 12 MB.")
      return
    }
    setPendingFile(file)
  })

  attachRemove.addEventListener("click", function () {
    clearPendingFile()
  })

  /**
   * Screenshots are large; shrink to at most 1600 px and JPEG before sending,
   * so the request stays small and the model still reads the text clearly.
   */
  function shrinkImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file)
      var image = new Image()
      image.onload = function () {
        try {
          var limit = 2000
          var scale = Math.min(1, limit / Math.max(image.width, image.height))
          var canvas = document.createElement("canvas")
          canvas.width = Math.max(1, Math.round(image.width * scale))
          canvas.height = Math.max(1, Math.round(image.height * scale))
          var context = canvas.getContext("2d")
          // JPEG has no transparency: paint white so dark screenshots stay legible.
          context.fillStyle = "#ffffff"
          context.fillRect(0, 0, canvas.width, canvas.height)
          context.drawImage(image, 0, 0, canvas.width, canvas.height)
          resolve(canvas.toDataURL("image/jpeg", 0.9))
        } catch (error) {
          reject(new Error("Gambar tidak bisa diproses."))
        } finally {
          URL.revokeObjectURL(url)
        }
      }
      image.onerror = function () {
        URL.revokeObjectURL(url)
        reject(new Error("Gambar tidak bisa dibaca."))
      }
      image.src = url
    })
  }

  function uploadImage(file) {
    return shrinkImage(file).then(function (dataUrl) {
      return fetch(MEDIA_API, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ data: dataUrl, mime_type: "image/jpeg" }),
      }).then(function (response) {
        return response.json().then(function (data) {
          if (!response.ok) throw new Error(data.message || "Gagal mengunggah gambar.")
          if (!data.media || !data.media.id) throw new Error("Gagal mengunggah gambar.")
          return data.media.id
        })
      })
    })
  }

  /* --------------------------- change approval --------------------------- */

  /**
   * A change the assistant proposes is NOT applied automatically: the staff
   * member must click "Setujui". "Tolak" drops it and nothing happens.
   */
  function renderConfirm(action) {
    var accept = el("button", {
      className: "pinsin-accept",
      type: "button",
      text: "Setujui",
    })
    var decline = el("button", {
      className: "pinsin-decline",
      type: "button",
      text: "Tolak",
    })
    var card = el("div", { className: "pinsin-confirm", role: "group", "aria-label": "Persetujuan perubahan" }, [
      el("div", { className: "pinsin-confirm-title", text: "Perlu persetujuan Anda" }),
      el("div", { text: action.preview || "Perubahan ini akan diterapkan." }),
      el("div", { className: "pinsin-confirm-actions" }, [accept, decline]),
    ])
    log.appendChild(card)
    scrollDown()

    decline.addEventListener("click", function () {
      card.remove()
      addMessage("note", "Perubahan dibatalkan.")
    })

    accept.addEventListener("click", function () {
      accept.disabled = true
      decline.disabled = true
      fetch(ACTION_API, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ target: action.target, params: action.params || {} }),
      })
        .then(function (response) {
          return response.json().then(function (data) {
            if (!response.ok) throw new Error(data.message || "Gagal menerapkan perubahan.")
            return data
          })
        })
        .then(function (data) {
          card.remove()
          addMessage("bot", data.message || "Perubahan diterapkan.")
        })
        .catch(function (error) {
          accept.disabled = false
          decline.disabled = false
          addMessage("note", error.message || "Gagal menerapkan perubahan.")
        })
    })
  }

  function navigate(action) {
    if (!action || action.type !== "navigate") return
    var params = action.params || {}
    var query = Object.keys(params)
      .map(function (key) {
        return encodeURIComponent(key) + "=" + encodeURIComponent(params[key])
      })
      .join("&")
    // The backend resolves the catalog key to a path; the browser never builds
    // one from model output.
    var path = typeof action.path === "string" ? action.path : ""
    if (!path || path.charAt(0) !== "/" || path.indexOf("//") === 0) return
    window.location.assign(path + (query ? "?" + query : ""))
  }

  /* -------------------------------- send -------------------------------- */

  form.addEventListener("submit", function (event) {
    event.preventDefault()
    if (state.busy) return
    var text = input.value.trim()
    var file = state.file
    if (!text && !file) return
    if (text.length > MAX) text = text.slice(0, MAX)

    var localUrl = state.previewUrl
    var userNode = addMessage("user", text, null, localUrl)

    input.value = ""
    clearPendingFile()
    state.busy = true
    send.disabled = true
    var pending = el("div", { className: "pinsin-msg bot", text: "Mengetik…" })
    log.appendChild(pending)
    scrollDown()

    var step = file ? uploadImage(file) : Promise.resolve(null)

    step
      .then(function (mediaId) {
        return fetch(API, {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            message: text,
            media_id: mediaId,
            page: window.location.pathname,
          }),
        })
          .then(function (response) {
            if (response.status === 401) throw new Error("Sesi berakhir. Silakan login ulang.")
            if (response.status === 429) throw new Error("Terlalu banyak pesan. Tunggu satu menit.")
            return response.json().then(function (data) {
              if (!response.ok) throw new Error(data.message || "Asisten sedang tidak tersedia.")
              if (mediaId && data.media_id) {
                // Replace the local blob URL with the stored image so the
                // thumbnail still works after a reload.
                userNode.textContent = ""
                var thumb = el("img", {
                  alt: "Lampiran gambar",
                  src: MEDIA_API + "/" + data.media_id,
                })
                thumb.addEventListener("click", function () {
                  window.open(thumb.src, "_blank", "noopener")
                })
                userNode.appendChild(thumb)
                if (text) userNode.appendChild(document.createTextNode(text))
              }
              return data
            })
          })
      })
      .then(function (data) {
        pending.remove()
        addMessage("bot", data.reply || "Maaf, saya tidak mengerti.")
        if (data.source === "fallback") {
          addMessage("note", "Hermes tidak merespons, memakai mode cepat.")
        }
        if (data.action && data.action.type === "edit") {
          renderConfirm(data.action)
        } else if (data.action) {
          setTimeout(function () {
            navigate(data.action)
          }, 500)
        }
      })
      .catch(function (error) {
        pending.remove()
        addMessage("note", error.message || "Gagal menghubungi asisten.")
      })
      .finally(function () {
        state.busy = false
        send.disabled = false
        input.focus()
      })
  })

  input.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault()
      form.dispatchEvent(new Event("submit", { cancelable: true }))
    }
  })

  // Only show the bubble to a signed-in staff member.
  fetch("/admin/users/me", { credentials: "same-origin" })
    .then(function (response) {
      if (!response.ok) return
      state.ready = true
      document.body.appendChild(root)
      root.style.display = "block"
      refreshStatus()
      setInterval(refreshStatus, 30000)
    })
    .catch(function () {
      /* not signed in: no bubble */
    })
})()
