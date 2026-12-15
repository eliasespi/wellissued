const entries = Array.from(document.querySelectorAll(".entry"));

function setOpen(entry, open) {
  entry.classList.toggle("is-open", open);
  entry.querySelector(".cover").setAttribute("aria-expanded", String(open));
}

for (const entry of entries) {
  entry.querySelector(".cover").addEventListener("click", () => {
    const wasOpen = entry.classList.contains("is-open");
    for (const other of entries) setOpen(other, false);
    setOpen(entry, !wasOpen);
  });
  entry.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      setOpen(entry, false);
      entry.querySelector(".cover").focus();
    }
  });
}
document.addEventListener("click", event => {
  if (!event.target.closest(".entry")) {
    for (const entry of entries) setOpen(entry, false);
  }
});
