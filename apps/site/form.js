// Formulário de contacto num popup, e menu do telemóvel. Sem script, os botões continuam a abrir o e-mail.
(() => {
  const nav = document.querySelector(".nav"), menu = document.querySelector(".menu-btn");
  const closeMenu = () => { nav?.classList.remove("open"); menu?.setAttribute("aria-expanded", "false"); };
  menu?.addEventListener("click", () => { const open = nav.classList.toggle("open"); menu.setAttribute("aria-expanded", String(open)); });
  document.querySelectorAll(".nav nav a").forEach((a) => a.addEventListener("click", closeMenu));
  addEventListener("keydown", (e) => e.key === "Escape" && closeMenu());
  addEventListener("click", (e) => { if (nav?.classList.contains("open") && !nav.contains(e.target)) closeMenu(); });

  const dialog = document.querySelector("#contact-dialog");
  if (!dialog?.showModal) return;
  const form = dialog.querySelector("form"), status = dialog.querySelector(".form-status");
  const done = dialog.querySelector(".form-done"), send = form.querySelector("button[type=submit]");
  const message = (code) => (dialog.querySelector(`[data-msg="${code}"]`) || dialog.querySelector('[data-msg="send"]')).textContent;
  let openedAt = 0; // o servidor ignora pedidos feitos em menos de uns segundos: não vêm de uma pessoa
  const took = Object.assign(document.createElement("input"), { type: "hidden", name: "t" });
  form.append(took);
  document.querySelectorAll("[data-open]").forEach((link) => link.addEventListener("click", (e) => {
    e.preventDefault();
    closeMenu();
    form.hidden = false; done.hidden = true; status.textContent = "";
    form.elements.interest.value = link.dataset.open;
    dialog.showModal();
    openedAt = Date.now();
    document.documentElement.classList.add("locked");
  }));
  dialog.addEventListener("close", () => document.documentElement.classList.remove("locked"));
  dialog.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => dialog.close()));
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); }); // fora da caixa
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    status.textContent = "";
    if (!form.reportValidity()) return;
    took.value = String(Date.now() - openedAt);
    send.disabled = true; dialog.classList.add("sending");
    try {
      const res = await fetch(form.action, { method: "POST", body: new URLSearchParams(new FormData(form)) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.ok) throw new Error(out.code || "send");
      form.reset(); form.hidden = true; done.hidden = false; done.querySelector("button").focus();
    } catch (err) {
      status.textContent = message(err.message);
    } finally {
      send.disabled = false; dialog.classList.remove("sending");
    }
  });
})();
